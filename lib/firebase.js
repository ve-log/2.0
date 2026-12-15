import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getFunctions, httpsCallable } from 'firebase/functions';
const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID
};
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);
const app = firebaseConfigured ? initializeApp(config) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const storage = app ? getStorage(app) : null;
const functions = app ? getFunctions(app, import.meta.env.VITE_FUNCTIONS_REGION || 'europe-west3') : null;
/** Ruft eine Cloud Function auf. Fehlertexte kommen bereits auf Deutsch vom Server. */
export async function callFn(name, data) {
    if (!functions)
        throw new Error('Firebase ist nicht konfiguriert.');
    try {
        const res = await httpsCallable(functions, name)(data);
        return res.data;
    }
    catch (e) {
        const err = e;
        if (err.code === 'functions/unauthenticated')
            throw new Error('Sitzung abgelaufen – bitte neu anmelden.');
        if (err.code === 'functions/unavailable' || err.code === 'functions/not-found') {
            throw new Error('Server nicht erreichbar. Sind die Cloud Functions deployt?');
        }
        throw new Error(err.message || 'Unbekannter Fehler.');
    }
}
