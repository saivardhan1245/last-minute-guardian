import { initializeApp, getApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAM1ho4KsPuQ4dgnXoiJQqwlHANfBBsxAA",
  authDomain: "deadline-guardian-ai-7a8f9.firebaseapp.com",
  projectId: "deadline-guardian-ai-7a8f9",
  storageBucket: "deadline-guardian-ai-7a8f9.firebasestorage.app",
  messagingSenderId: "266187059081",
  appId: "1:266187059081:web:43c77b9d6652beadfabb58",
  measurementId: "G-BHHP8C1WL7"
};

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
