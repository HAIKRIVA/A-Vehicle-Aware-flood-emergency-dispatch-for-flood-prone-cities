// src/lib/firebase.ts
// Firebase initialization and Firestore helper functions.
// Configuration is loaded from the .env file via Vite's import.meta.env.

import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  setDoc,
} from "firebase/firestore";

// Values are injected at build time from the .env file.
// Never hard-code secrets directly in source files.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Initialize Firebase app and Firestore instance.
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

/**
 * Add a new screenshot‑match record to the "matches" collection.
 * @param imageHash - A unique hash representing the screenshot.
 * @param description - Human‑readable description of the match.
 */
export async function addMatch(imageHash: string, description: string) {
  const docRef = await addDoc(collection(db, "matches"), {
    imageHash,
    description,
    createdAt: new Date(),
  });
  console.log("Firestore document written with ID:", docRef.id);
  return docRef.id;
}

/**
 * Retrieve all match documents from Firestore.
 * Returns an array of plain objects with the document ID merged in.
 */
export async function getAllMatches() {
  const snapshot = await getDocs(collection(db, "matches"));
  const matches = snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
  return matches;
}

/**
 * Example: update a specific match document.
 * @param id - Firestore document ID.
 * @param updates - Partial fields to update.
 */
export async function updateMatch(id: string, updates: Partial<Record<string, any>>) {
  const matchRef = doc(db, "matches", id);
  await updateDoc(matchRef, updates);
}

// ------------------------------------------------------------------
// You can now import these helpers wherever you need to persist data.
// Example usage (in a React component or utility file):
//
//   import { addMatch, getAllMatches } from "./firebase";
//   await addMatch(hash, "Found similar area");
//   const matches = await getAllMatches();
// ------------------------------------------------------------------
