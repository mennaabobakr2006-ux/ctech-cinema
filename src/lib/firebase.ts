
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "",
};

export const firebaseEnabled = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

let authInstance: Auth | null = null;

if (firebaseEnabled) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
}

export const auth = authInstance;

export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGooglePopup = () => {
  if (!authInstance) {
    throw new Error("Firebase is not configured.");
  }

  return signInWithPopup(authInstance, googleAuthProvider);
};

export const signOutFirebase = () => {
  if (!authInstance) return Promise.resolve();

  return signOut(authInstance);
};
