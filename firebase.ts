import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

import firebaseConfigImport from './firebase-applet-config.json';

// Helper to get environment variables safely in both Vite (browser) and Node.js (server)
const getEnv = (key: string): string | undefined => {
  // Check process.env (Node.js)
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return process.env[key];
  }
  // Check import.meta.env (Vite)
  // @ts-ignore
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
    // @ts-ignore
    return import.meta.env[key];
  }
  return undefined;
};

// Validate that an env var doesn't contain an accidentally injected API key for non-key fields
const isValidValue = (val: string | undefined, isKey = false): boolean => {
  if (!val || typeof val !== 'string' || val.trim() === '') return false;
  if (!isKey && val.startsWith('AIza')) return false; // Prevent API key from overwriting db/project/app IDs
  return true;
};

const LEGACY_FIRESTORE_CONFIG = {
  projectId: 'gen-lang-client-0051272399',
  appId: '1:940779665989:web:3c2ac1e7c5c1215851412c',
  apiKey: 'AIzaSyC0EyN7owB4w2bh8v8v1Sc1eAuQFxR_zLs',
  authDomain: 'gen-lang-client-0051272399.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-buenisima-d1f2a944-e5ae-45fb-8e0a-86510d6c153a',
  storageBucket: 'gen-lang-client-0051272399.firebasestorage.app',
  messagingSenderId: '940779665989'
};

const resolvedDatabaseId = 
  isValidValue(getEnv('VITE_FIREBASE_DATABASE_ID')) 
    ? getEnv('VITE_FIREBASE_DATABASE_ID')!
    : (firebaseConfigImport as { firestoreDatabaseId?: string }).firestoreDatabaseId;

const selectedConfig = {
  apiKey: isValidValue(getEnv('VITE_FIREBASE_API_KEY'), true) ? getEnv('VITE_FIREBASE_API_KEY')! : firebaseConfigImport.apiKey,
  authDomain: isValidValue(getEnv('VITE_FIREBASE_AUTH_DOMAIN')) ? getEnv('VITE_FIREBASE_AUTH_DOMAIN')! : firebaseConfigImport.authDomain,
  projectId: isValidValue(getEnv('VITE_FIREBASE_PROJECT_ID')) ? getEnv('VITE_FIREBASE_PROJECT_ID')! : firebaseConfigImport.projectId,
  storageBucket: isValidValue(getEnv('VITE_FIREBASE_STORAGE_BUCKET')) ? getEnv('VITE_FIREBASE_STORAGE_BUCKET')! : firebaseConfigImport.storageBucket,
  messagingSenderId: isValidValue(getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID')) ? getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID')! : firebaseConfigImport.messagingSenderId,
  appId: isValidValue(getEnv('VITE_FIREBASE_APP_ID')) ? getEnv('VITE_FIREBASE_APP_ID')! : firebaseConfigImport.appId,
  firestoreDatabaseId: resolvedDatabaseId
};

const hasFirebaseKeys = !!(selectedConfig.apiKey && selectedConfig.projectId && selectedConfig.appId);

// Primary Firebase App (keeps configured Google Drive OAuth project for Auth)
export const app = hasFirebaseKeys 
  ? (getApps().find(a => a.name === '[DEFAULT]') || initializeApp(selectedConfig))
  : null;

// Preserve existing Firestore database & Storage bucket when OAuth config targets a different GCP project
const useLegacyDataApp = !resolvedDatabaseId;
const dataApp = useLegacyDataApp
  ? (getApps().find(a => a.name === 'buenisimaData') || initializeApp(LEGACY_FIRESTORE_CONFIG, 'buenisimaData'))
  : app;
const activeDatabaseId = useLegacyDataApp
  ? LEGACY_FIRESTORE_CONFIG.firestoreDatabaseId
  : resolvedDatabaseId;

export const db = dataApp 
  ? (activeDatabaseId && activeDatabaseId !== "(default)"
      ? getFirestore(dataApp, activeDatabaseId) 
      : getFirestore(dataApp)) 
  : (null as any); 

export const auth = app ? getAuth(app) : (null as any);
export const storage = dataApp ? getStorage(dataApp) : (null as any);

async function testConnection() {
  if (!db || typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export { hasFirebaseKeys };

