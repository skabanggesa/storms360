import { auth, db } from "../core/firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { collection, doc, getDoc, getDocs, setDoc } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const SCHOOL = "SK_ABANG_GESA";
const SOURCE = "KOT-2027";
const TARGET = "kot-2027";
const EXPECTED_HOUSES = ["biru", "kuning", "merah"];
const $ = id => document.getElementById(id);
let currentUser = null;
let adminReady = false;
let previewReady = false;
let busy = false;

function log(message) { $("log").textContent += `\n${message}`; }
function resetLog(message) { $("log").textContent = message; }
function root(id) { return ["schools", SCHOOL, "tournaments", id]; }
function collectionRef(id, name) { return collection(db, ...root(id), name); }
function documentRef(id, name, docId) { return doc(db, ...root(id), name, docId); }

async function requireAdmin() {
  if (!currentUser) throw new Error("Sila log masuk dahulu melalui index.html.");
  const profile = await getDoc(doc(db, "schools", SCHOOL, "members", currentUser.uid));
  if (!profile.exists() || profile.data().role !== "admin" || profile.data().status !== "active") {
    throw new Error("Akaun semasa bukan profil Admin aktif. Tiada data diubah.");
  }
  adminReady = true;
  return profile.data();
}

async function collectPlan() {
  await requireAdmin();
  const targetRoot = await getDoc(doc(db, ...root(TARGET)));
  if (!targetRoot.exists()) throw new Error(`Dokumen induk destinasi ${TARGET} tidak wujud. Tiada data diubah.`);
  const targetData = targetRoot.data();
  if (targetData.tournamentId !== TARGET) throw new Error("Medan tournamentId pada destinasi tidak sepadan. Tiada data diubah.");

  const sourceHouseSnap = await getDocs(collectionRef(SOURCE, "houses"));
  const sourceAssignmentSnap = await getDocs(collectionRef(SOURCE, "houseAssignments"));
  const sourceSettings = await getDoc(documentRef(SOURCE, "settings", "houses"));
  const sourceAccess = [];
  for (const [uid, houseId] of [
    ["Ysj6cGucRkXcmRYEICr6Q389YZr1", "biru"],
    ["bePQKgfm4kcftIvjvCbI88bWSIJ3", "kuning"],
    ["LZ2CYmW2f5VBW3amOSyx184af4r1", "merah"]
  ]) {
    const snap = await getDoc(doc(db, "schools", SCHOOL, "members", uid, "tournamentAccess", SOURCE));
    if (!snap.exists()) throw new Error(`Dokumen akses sumber tidak ditemui untuk ${uid}. Tiada data diubah.`);
    const data = snap.data();
    if (data.assignedHouseId !== houseId || data.tournamentId !== SOURCE) {
      throw new Error(`Data akses sumber tidak sepadan untuk rumah ${houseId}. Tiada data diubah.`);
    }
    sourceAccess.push({ uid, houseId, data });
  }

  const houseIds = sourceHouseSnap.docs.map(d => d.id).sort();
  const assignmentIds = sourceAssignmentSnap.docs.map(d => d.id).sort();
  if (JSON.stringify(houseIds) !== JSON.stringify([...EXPECTED_HOUSES].sort())) {
    throw new Error(`Dokumen rumah sumber tidak seperti dijangka: ${houseIds.join(", ")}. Tiada data diubah.`);
  }
  if (JSON.stringify(assignmentIds) !== JSON.stringify([...EXPECTED_HOUSES].sort())) {
    throw new Error(`Dokumen penugasan sumber tidak seperti dijangka: ${assignmentIds.join(", ")}. Tiada data diubah.`);
  }
  const assignmentByHouse = new Map(sourceAssignmentSnap.docs.map(d => [d.id, d.data()]));
  for (const a of sourceAccess) {
    if (assignmentByHouse.get(a.houseId)?.teacherUid !== a.uid) {
      throw new Error(`Penugasan dan akses guru tidak sepadan untuk ${a.houseId}. Tiada data diubah.`);
    }
  }
  if (!sourceSettings.exists()) throw new Error("Tetapan settings/houses sumber tidak ditemui. Tiada data diubah.");

  const items = [];
  for (const d of sourceHouseSnap.docs) items.push({ type: "house", id: d.id, data: d.data(), ref: documentRef(TARGET, "houses", d.id) });
  for (const d of sourceAssignmentSnap.docs) items.push({ type: "assignment", id: d.id, data: d.data(), ref: documentRef(TARGET, "houseAssignments", d.id) });
  items.push({ type: "houseSettings", id: "houses", data: sourceSettings.data(), ref: documentRef(TARGET, "settings", "houses") });
  for (const a of sourceAccess) {
    items.push({ type: "teacherAccess", id: `${a.uid}/${TARGET}`, data: { ...a.data, tournamentId: TARGET }, ref: doc(db, "schools", SCHOOL, "members", a.uid, "tournamentAccess", TARGET) });
  }

  const checked = [];
  for (const item of items) {
    const existing = await getDoc(item.ref);
    checked.push({ ...item, exists: existing.exists(), existingData: existing.exists() ? existing.data() : null });
  }
  return { items: checked, sourceHouseCount: houseIds.length, sourceAssignmentCount: assignmentIds.length, targetData };
}

function describe(plan) {
  const counts = { new: 0, existing: 0 };
  for (const item of plan.items) counts[item.exists ? "existing" : "new"]++;
  resetLog(`SEMAKAN SELESAI — TIADA DATA DIUBAH.\n\nRumah sumber: ${plan.sourceHouseCount}\nPenugasan sumber: ${plan.sourceAssignmentCount}\nDokumen yang perlu disalin: ${counts.new}\nDokumen destinasi yang sudah wujud (akan dilangkau): ${counts.existing}\n\nButiran:`);
  for (const item of plan.items) log(`${item.exists ? "LANGKAU (sudah wujud)" : "AKAN SALIN"} — ${item.type}: ${item.id}`);
  if (counts.existing) log("\nNota: Dokumen destinasi sedia ada tidak akan ditindih. Semak kandungannya jika laporan menunjukkan dokumen sedia ada.");
  $("run").disabled = false;
  previewReady = true;
}

async function preview() {
  if (busy) return;
  busy = true; $("preview").disabled = true; $("run").disabled = true;
  resetLog("Sedang menyemak sumber, destinasi dan padanan guru…");
  try { const plan = await collectPlan(); describe(plan); }
  catch (e) { resetLog(`SEMAKAN GAGAL — TIADA DATA DIUBAH.\n${e.message}`); previewReady = false; }
  finally { busy = false; $("preview").disabled = false; }
}

async function migrate() {
  if (busy || !previewReady) return;
  if (!confirm("Teruskan salinan data KOT-2027 ke kot-2027? Data sumber tidak akan dipadam dan dokumen destinasi sedia ada tidak akan ditindih.")) return;
  busy = true; $("run").disabled = true; $("preview").disabled = true;
  try {
    const plan = await collectPlan();
    resetLog("MIGRASI BERMULA…");
    // Houses first: access rules validate that the assigned house exists at the target path.
    for (const item of plan.items.filter(x => x.type === "house")) {
      if (item.exists) { log(`LANGKAU rumah/${item.id}: dokumen sudah wujud.`); continue; }
      await setDoc(item.ref, item.data);
      log(`DISALIN rumah/${item.id}`);
    }
    for (const item of plan.items.filter(x => x.type === "assignment" || x.type === "houseSettings")) {
      if (item.exists) { log(`LANGKAU ${item.type}/${item.id}: dokumen sudah wujud.`); continue; }
      await setDoc(item.ref, item.data);
      log(`DISALIN ${item.type}/${item.id}`);
    }
    for (const item of plan.items.filter(x => x.type === "teacherAccess")) {
      if (item.exists) { log(`LANGKAU akses/${item.id}: dokumen sudah wujud.`); continue; }
      await setDoc(item.ref, item.data);
      log(`DISALIN akses/${item.id}`);
    }
    // Verify all required destination documents and their key identifiers.
    const verify = await collectPlan();
    const missing = verify.items.filter(x => !x.exists);
    if (missing.length) throw new Error("Pengesahan akhir mendapati dokumen belum wujud: " + missing.map(x => `${x.type}/${x.id}`).join(", "));
    for (const item of verify.items) {
      const data = item.existingData;
      if (item.type === "house" && (data.houseId !== item.id || !data.name || !data.color)) throw new Error(`Pengesahan rumah gagal: ${item.id}`);
      if (item.type === "assignment" && (data.houseId !== item.id || !data.teacherUid)) throw new Error(`Pengesahan penugasan gagal: ${item.id}`);
      if (item.type === "teacherAccess" && (data.tournamentId !== TARGET || !data.assignedHouseId)) throw new Error(`Pengesahan akses guru gagal: ${item.id}`);
      if (item.type === "houseSettings" && data.setupStatus !== "confirmed") throw new Error("Pengesahan tetapan rumah gagal.");
    }
    log("\nBERJAYA: semua dokumen sasaran wujud dan pemeriksaan asas lulus.");
    log("Dokumen sumber KOT-2027 tidak diubah atau dipadam.");
    log("Seterusnya: log keluar/masuk akaun Guru Sukan dan uji dropdown kejohanan.");
    previewReady = false;
  } catch (e) {
    log(`\nMIGRASI TIDAK LENGKAP / PERLU SEMAKAN: ${e.message}`);
    log("Jangan padam data sumber. Jalankan Semak Dahulu untuk melihat dokumen yang masih belum disalin.");
    previewReady = false;
  } finally { busy = false; $("preview").disabled = false; $("run").disabled = true; }
}

onAuthStateChanged(auth, async user => {
  currentUser = user;
  adminReady = false; previewReady = false; $("run").disabled = true;
  if (!user) { $("identity").textContent = "Tiada sesi log masuk. Log masuk sebagai Admin melalui index.html dahulu."; return; }
  try {
    const profile = await requireAdmin();
    $("identity").textContent = `Log masuk sebagai Admin: ${profile.displayName || user.uid} (${user.uid})`;
  } catch (e) { $("identity").textContent = e.message; }
});
$("preview").addEventListener("click", preview);
$("run").addEventListener("click", migrate);
