import {
  collection, doc, getDocs, getDoc, setDoc, serverTimestamp, updateDoc
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";

const tournamentsRef = collection(db, "schools", SCHOOL_ID, "tournaments");

export async function listTournaments() {
  const snap = await getDocs(tournamentsRef);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => Number(b.year || 0) - Number(a.year || 0) || String(a.name || "").localeCompare(String(b.name || "")));
}

export async function createTournament(data, uid) {
  const id = String(data.id || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  const name = String(data.name || "").trim().toLocaleUpperCase("ms-MY");
  const year = Number(data.year);
  const location = String(data.location || "").trim().toLocaleUpperCase("ms-MY");
  const startDate = String(data.startDate || "").trim();
  const endDate = String(data.endDate || "").trim();
  if (!id || !/^[a-z0-9_-]{3,60}$/.test(id)) throw new Error("ID kejohanan mesti 3–60 aksara: huruf kecil, nombor, sengkang atau garis bawah.");
  if (!name) throw new Error("Nama kejohanan diperlukan.");
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error("Tahun kejohanan tidak sah.");
  if (startDate && endDate && endDate < startDate) throw new Error("Tarikh tamat tidak boleh lebih awal daripada tarikh mula.");
  const ref = doc(tournamentsRef, id);
  if ((await getDoc(ref)).exists()) throw new Error("ID kejohanan ini sudah digunakan.");
  await setDoc(ref, {
    tournamentId: id, name, year, startDate, endDate, location,
    status: "draft", createdBy: uid,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  return id;
}

export async function updateTournament(id, patch) {
  const ref = doc(tournamentsRef, id);
  const allowed = {
    name: String(patch.name || "").trim().toLocaleUpperCase("ms-MY"),
    startDate: String(patch.startDate || "").trim(),
    endDate: String(patch.endDate || "").trim(),
    location: String(patch.location || "").trim().toLocaleUpperCase("ms-MY"),
    status: String(patch.status || "")
  };
  if (!allowed.name) throw new Error("Nama kejohanan diperlukan.");
  if (allowed.startDate && allowed.endDate && allowed.endDate < allowed.startDate) {
    throw new Error("Tarikh tamat tidak boleh lebih awal daripada tarikh mula.");
  }
  if (!["draft", "active", "completed", "archived"].includes(allowed.status)) {
    throw new Error("Status kejohanan tidak sah.");
  }
  await updateDoc(ref, { ...allowed, updatedAt: serverTimestamp() });
}
