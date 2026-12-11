import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export function firebaseAuth() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!projectId) throw new Error("FIREBASE_PROJECT_ID chưa được cấu hình.");
    initializeApp({ credential: clientEmail && privateKey ? cert({ projectId, clientEmail, privateKey }) : applicationDefault(), projectId });
  }
  return getAuth();
}
