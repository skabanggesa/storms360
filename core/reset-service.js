import { collection, doc, getDocs, writeBatch, setDoc, deleteDoc, Timestamp, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db, auth } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";

const schoolRef = doc(db, "schools", SCHOOL_ID);
const tournamentsRef = collection(schoolRef, "tournaments");
const tournamentRef = id => doc(tournamentsRef, id);
const childCol = (id, name) => collection(tournamentRef(id), name);

function jsonSafe(value) {
  if (value == null) return value;
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (typeof value === "object") {
    if (typeof value.toDate === "function") return value.toDate().toISOString();
    const out = {};
    for (const [key, val] of Object.entries(value)) out[key] = jsonSafe(val);
    return out;
  }
  return value;
}

async function readDocs(ref, label) {
  try {
    return await getDocs(ref);
  } catch (error) {
    const detail = error?.code ? `${error.code}: ` : "";
    throw new Error(`Gagal membaca laluan Firestore "${label}" (${ref.path}). ${detail}${error?.message || "Missing or insufficient permissions."}`);
  }
}

async function collectCollection(ref, label, items, counts) {
  const snap = await readDocs(ref, label);
  counts[label] = (counts[label] || 0) + snap.size;
  for (const entry of snap.docs) {
    items.push({ path: `${ref.path}/${entry.id}`, id: entry.id, data: jsonSafe(entry.data()) });
  }
  return snap.docs;
}

export async function listResetTournaments() {
  const snap = await readDocs(tournamentsRef, "senarai kejohanan");
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => Number(b.year||0)-Number(a.year||0));
}

/**
 * Scans only known operational collections. Tournament configuration and
 * official championship records/history are intentionally excluded.
 * Firestore Web SDK cannot enumerate arbitrary subcollections, so every
 * operational subcollection used by this application is listed explicitly.
 */
export async function previewDummyDataReset() {
  const tournamentSnap = await readDocs(tournamentsRef, "senarai kejohanan");
  const tournaments = tournamentSnap.docs.map(d => ({ id: d.id, name: d.data().name || d.id, year: d.data().year || "" }));
  const items = [], counts = {};

  for (const tournament of tournaments) {
    const id = tournament.id;
    for (const name of ["participants", "relayTeams", "ageExceptionRequests", "finalEventGenerations"]) {
      const docs = await collectCollection(childCol(id, name), `${id}/${name}`, items, counts);
      if (name === "finalEventGenerations") {
        for (const finalDoc of docs) {
          await collectCollection(collection(finalDoc.ref, "history"), `${id}/finalEventGenerations/${finalDoc.id}/history`, items, counts);
          await collectCollection(collection(finalDoc.ref, "decisionSessions"), `${id}/finalEventGenerations/${finalDoc.id}/decisionSessions`, items, counts);
        }
      }
    }

    const events = await readDocs(childCol(id, "events"), `${id}/events`);
    for (const eventDoc of events.docs) {
      await collectCollection(collection(eventDoc.ref, "stages"), `${id}/events/${eventDoc.id}/stages`, items, counts);
      await collectCollection(collection(eventDoc.ref, "results"), `${id}/events/${eventDoc.id}/results`, items, counts);
    }
  }

  // recordProposals is a school-level collection shared by all tournaments.
  // Only include proposals whose tournamentId belongs to a tournament in this reset preview.
  // Proposals without a matching tournamentId are intentionally preserved.
  const tournamentIds = new Set(tournaments.map(t => t.id));
  const proposalSnap = await readDocs(collection(schoolRef, "recordProposals"), "recordProposals");
  const scopedProposals = proposalSnap.docs.filter(entry =>
    typeof entry.data().tournamentId === "string" && tournamentIds.has(entry.data().tournamentId)
  );
  counts.recordProposals = scopedProposals.length;
  for (const entry of scopedProposals) {
    items.push({
      path: `schools/${SCHOOL_ID}/recordProposals/${entry.id}`,
      id: entry.id,
      data: jsonSafe(entry.data())
    });
  }
  return {
    scope: "ALL_DUMMY_OPERATIONAL_DATA",
    schoolId: SCHOOL_ID,
    tournaments,
    items,
    counts,
    totalDocuments: items.length,
    createdAt: new Date().toISOString()
  };
}

export function downloadResetBackup(preview) {
  const payload = {
    format: "STORMS360_DUMMY_RESET_BACKUP_V2",
    description: "Snapshot dokumen operasi dummy sebelum pembersihan. Fail ini untuk rujukan/arkib dan belum mempunyai fungsi Restore automatik.",
    ...preview
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url;
  a.download = `STORMS360_DUMMY_BACKUP_${new Date().toISOString().replace(/[:.]/g,"-")}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function executeDummyDataReset(preview) {
  if (!preview || preview.scope !== "ALL_DUMMY_OPERATIONAL_DATA" || !Array.isArray(preview.items)) {
    throw new Error("Pratonton tidak sah. Sila imbas semula sebelum reset.");
  }
  // Re-scan immediately before deletion to reject stale previews.
  const fresh = await previewDummyDataReset();
  const oldPaths = preview.items.map(x => x.path).sort();
  const newPaths = fresh.items.map(x => x.path).sort();
  if (oldPaths.length !== newPaths.length || oldPaths.some((p,i) => p !== newPaths[i])) {
    throw new Error("Data berubah selepas imbasan. Tiada dokumen dipadam. Sila imbas semula.");
  }
  let deleted = 0;
  const authorizedTournamentIds = [];
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error("Sesi Admin tidak aktif. Log masuk semula sebelum reset.");
  try {
    // Create one short-lived authorization per tournament represented in the fresh scan.
    // Firestore Rules limit each permit to the signed-in Admin and a maximum 10-minute window.
    for (const tournament of fresh.tournaments) {
      const permitRef = doc(schoolRef, "resetAuthorizations", tournament.id);
      await setDoc(permitRef, {
        tournamentId: tournament.id,
        authorizedBy: adminUid,
        scope: "dummy-reset",
        expiresAt: Timestamp.fromDate(new Date(Date.now() + 5 * 60 * 1000)),
        createdAt: serverTimestamp()
      });
      authorizedTournamentIds.push(tournament.id);
    }

    // The current preview is capped well below Firestore's 500-write batch limit.
    // A single atomic batch prevents a partial deletion when any rule rejects a write.
    for (let i = 0; i < fresh.items.length; i += 400) {
      const batch = writeBatch(db);
      for (const item of fresh.items.slice(i, i + 400)) {
        const parts = item.path.split("/");
        batch.delete(doc(db, ...parts));
      }
      await batch.commit();
      deleted += Math.min(400, fresh.items.length - i);
    }
  } finally {
    // Revoke every permit immediately, including after a failed batch.
    await Promise.allSettled(authorizedTournamentIds.map(id =>
      deleteDoc(doc(schoolRef, "resetAuthorizations", id))
    ));
  }
  const verification = await previewDummyDataReset();
  return { deleted, remaining: verification.totalDocuments, verification };
}
