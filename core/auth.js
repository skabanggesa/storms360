import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { auth } from "./firebase.js";
import { clearFirestoreSessionCache } from "./firestore-cache.js";

export const login = (email, password) =>
  signInWithEmailAndPassword(auth, email, password);

export const logout = () => signOut(auth);

let observedUid = null;
export const observeAuth = (callback) =>
  onAuthStateChanged(auth, user => {
    const nextUid = user?.uid || null;
    if (nextUid !== observedUid) clearFirestoreSessionCache();
    observedUid = nextUid;
    callback(user);
  });
