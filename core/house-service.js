import {
  collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc,
  serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";
import { getCachedDocs, getCachedDoc, invalidateFirestoreCache } from "./firestore-cache.js";

const tournamentRef = (tournamentId) =>
  doc(db, "schools", SCHOOL_ID, "tournaments", tournamentId);
const housesRef = (tournamentId) =>
  collection(tournamentRef(tournamentId), "houses");
const assignmentsRef = (tournamentId) =>
  collection(tournamentRef(tournamentId), "houseAssignments");

export async function listHouses(tournamentId) {
  const snap = await getCachedDocs(housesRef(tournamentId));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function listAssignments(tournamentId) {
  const snap = await getCachedDocs(assignmentsRef(tournamentId));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function listTeachers() {
  const ref = collection(db, "schools", SCHOOL_ID, "members");
  const snap = await getCachedDocs(ref);
  return snap.docs.map(d => d.data()).filter(p =>
    p.role === "teacher" && p.status === "active"
  );
}

export async function saveHouse(tournamentId, house) {
  const id = String(house.id || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  const name = String(house.name || "").trim().toLocaleUpperCase("ms-MY");
  const color = String(house.color || "").trim();
  if (!id || !name || !/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error("ID, nama rumah dan warna HEX yang sah diperlukan.");
  }
  const ref = doc(housesRef(tournamentId), id);
  const existing = await getCachedDoc(ref);
  const payload = {
    houseId: id, name, color,
    status: house.status || "active",
    updatedAt: serverTimestamp()
  };
  if (!existing.exists()) payload.createdAt = serverTimestamp();
  await setDoc(ref, payload, { merge: true });
  invalidateFirestoreCache(ref.path, housesRef(tournamentId).path);
}

export async function deleteHouse(tournamentId, houseId) {
  const assignments = await listAssignments(tournamentId);
  if (assignments.some(a => a.houseId === houseId)) {
    throw new Error("Rumah ini masih mempunyai Guru Sukan. Nyah-tugaskan guru dahulu.");
  }
  await deleteDoc(doc(housesRef(tournamentId), houseId));
  invalidateFirestoreCache(housesRef(tournamentId).path);
}

// Assignment is tournament-specific. A teacher may have only one assignment
// per tournament, and a house may have only one teacher.
export async function assignTeacher(tournamentId, houseId, teacherUid) {
  const [houses, assignments, teachers] = await Promise.all([
    listHouses(tournamentId), listAssignments(tournamentId), listTeachers()
  ]);
  if (!houses.some(h => h.id === houseId && h.status !== "disabled")) {
    throw new Error("Rumah sukan tidak ditemui atau tidak aktif.");
  }
  if (!teachers.some(t => t.uid === teacherUid)) {
    throw new Error("Guru tidak ditemui atau akaun guru tidak aktif.");
  }
  const teacherExisting = assignments.find(a => a.teacherUid === teacherUid);
  const houseExisting = assignments.find(a => a.houseId === houseId);
  if (teacherExisting && teacherExisting.houseId !== houseId) {
    throw new Error("Guru ini sudah ditugaskan kepada rumah sukan lain dalam kejohanan ini.");
  }
  if (houseExisting && houseExisting.teacherUid !== teacherUid) {
    throw new Error("Rumah sukan ini sudah mempunyai Guru Sukan.");
  }

  const batch = writeBatch(db);
  const assignmentId = houseId;
  batch.set(doc(assignmentsRef(tournamentId), assignmentId), {
    houseId, teacherUid, updatedAt: serverTimestamp(),
    ...(houseExisting ? {} : { createdAt: serverTimestamp() })
  });
  const accessRef = doc(db, "schools", SCHOOL_ID, "members", teacherUid,
    "tournamentAccess", tournamentId);
  batch.set(accessRef, {
    tournamentId, assignedHouseId: houseId, updatedAt: serverTimestamp()
  }, { merge: true });
  await batch.commit();
  invalidateFirestoreCache(assignmentsRef(tournamentId).path, `schools/${SCHOOL_ID}/members/${teacherUid}/tournamentAccess`);
}

export async function unassignTeacher(tournamentId, houseId, teacherUid) {
  const batch = writeBatch(db);
  batch.delete(doc(assignmentsRef(tournamentId), houseId));
  const accessRef = doc(db, "schools", SCHOOL_ID, "members", teacherUid,
    "tournamentAccess", tournamentId);
  batch.set(accessRef, {
    tournamentId, assignedHouseId: null, updatedAt: serverTimestamp()
  }, { merge: true });
  await batch.commit();
  invalidateFirestoreCache(assignmentsRef(tournamentId).path, `schools/${SCHOOL_ID}/members/${teacherUid}/tournamentAccess`);
}

export async function confirmHouseSetup(tournamentId) {
  const [houses, assignments] = await Promise.all([
    listHouses(tournamentId), listAssignments(tournamentId)
  ]);
  const activeHouses = houses.filter(h => h.status !== "disabled");
  const missing = activeHouses.filter(h => !assignments.some(a => a.houseId === h.id));
  if (activeHouses.length === 0) throw new Error("Tambah sekurang-kurangnya satu rumah sukan.");
  if (missing.length) {
    throw new Error("Belum lengkap. Rumah tanpa Guru Sukan: " + missing.map(h => h.name).join(", "));
  }
  const ref = doc(tournamentRef(tournamentId), "settings", "houses");
  await setDoc(ref, {
    setupStatus: "confirmed",
    activeHouseCount: activeHouses.length,
    confirmedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }, { merge: true });
  return activeHouses.length;
}
