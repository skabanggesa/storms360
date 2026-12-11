// STORMS360 — Firebase initialization
// Firebase Web config is not an Admin SDK credential.
// Never place service-account keys or private credentials in frontend files.

import { initializeApp, getApps, getApp } from
  "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth } from
  "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getFirestore } from
  "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCB7chcycI4dJElG0XutbAp3xB8WaSOxcA",
  authDomain: "presentslot.firebaseapp.com",
  projectId: "presentslot",
  messagingSenderId: "212975995541",
  appId: "1:212975995541:web:a1e75061deb4a68f04e99c"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export { app };
