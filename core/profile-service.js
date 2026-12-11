import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID, isBootstrapAdmin } from "./constants.js";

const membersCollection = () => collection(db, "schools", SCHOOL_ID, "members");
const memberRef = (uid) => doc(db, "schools", SCHOOL_ID, "members", uid);

export async function getMemberProfile(uid) {
  const snapshot = await getDoc(memberRef(uid));
  return snapshot.exists() ? snapshot.data() : null;
}

export async function listMemberProfiles() {
  const snapshot = await getDocs(membersCollection());
  return snapshot.docs.map(item => item.data());
}

export async function createBootstrapAdminProfile(user, displayName) {
  if (!user?.uid || !isBootstrapAdmin(user.uid)) {
    throw new Error("Akaun ini tidak dibenarkan menjalankan First-Time Setup Admin.");
  }
  const cleanName = String(displayName || "").trim().toLocaleUpperCase("ms-MY");
  if (!cleanName) throw new Error("Nama Admin diperlukan.");
  await setDoc(memberRef(user.uid), {
    uid: user.uid, role: "admin", status: "active",
    displayName: cleanName, assignedHouseIds: [],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
}

export async function createTeacherProfile(uid, displayName) {
  const cleanUid = String(uid || "").trim();
  const cleanName = String(displayName || "").trim().toLocaleUpperCase("ms-MY");
  if (!cleanUid) throw new Error("UID Guru Sukan diperlukan.");
  if (!cleanName) throw new Error("Nama paparan Guru Sukan diperlukan.");
  if (cleanUid.length < 20) throw new Error("UID kelihatan tidak lengkap. Semak semula UID Firebase Authentication.");
  await setDoc(memberRef(cleanUid), {
    uid: cleanUid, role: "teacher", status: "active",
    displayName: cleanName, assignedHouseIds: [],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
}

export async function updateTeacherProfile(uid, changes) {
  const allowed = {};
  if (typeof changes.displayName === "string") allowed.displayName = changes.displayName.trim().toLocaleUpperCase("ms-MY");
  if (["active", "disabled"].includes(changes.status)) allowed.status = changes.status;
  allowed.updatedAt = serverTimestamp();
  await updateDoc(memberRef(uid), allowed);
}
