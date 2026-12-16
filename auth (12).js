import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, firebaseConfigured } from './firebase';
import { usernameToEmail } from './lib/username';
const Ctx = createContext(null);
export const useAuth = () => {
    const v = useContext(Ctx);
    if (!v)
        throw new Error('useAuth außerhalb von AuthProvider');
    return v;
};
const ROLES = ['superadmin', 'admin', 'employee', 'guest'];
function loginError(code) {
    switch (code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
        case 'auth/invalid-email': return 'Benutzername oder Passwort ist falsch.';
        case 'auth/user-disabled': return 'Dieses Konto ist gesperrt. Bitte an einen Administrator wenden.';
        case 'auth/too-many-requests': return 'Zu viele Versuche. Bitte kurz warten und erneut probieren.';
        case 'auth/network-request-failed': return 'Keine Verbindung zum Server.';
        default: return 'Anmeldung fehlgeschlagen.';
    }
}
export function AuthProvider({ children }) {
    const [status, setStatus] = useState(firebaseConfigured ? 'loading' : 'signedOut');
    const [session, setSession] = useState(null);
    const [notice, setNotice] = useState('');
    useEffect(() => {
        if (!auth || !db)
            return;
        const firestore = db;
        return onAuthStateChanged(auth, async (user) => {
            if (!user) {
                setSession(null);
                setStatus('signedOut');
                return;
            }
            try {
                // Rolle & Rechte kommen aus den Custom Claims (serverseitig gesetzt) – immer frisch holen.
                const token = await user.getIdTokenResult(true);
                const role = token.claims.role;
                if (!role || !ROLES.includes(role)) {
                    setSession(null);
                    setStatus('noAccess');
                    return;
                }
                let profile = {};
                try {
                    const snap = await getDoc(doc(firestore, 'users', user.uid));
                    if (snap.exists())
                        profile = snap.data();
                }
                catch { /* Profil nur für Anzeige – Claims sind maßgeblich */ }
                if (profile.active === false) {
                    setNotice('Dieses Konto ist gesperrt.');
                    await signOut(auth);
                    return;
                }
                const permissions = Array.isArray(token.claims.permissions) ? token.claims.permissions : [];
                setSession({
                    uid: user.uid,
                    role,
                    permissions,
                    username: String(profile.username ?? user.email?.split('@')[0] ?? ''),
                    displayName: String(profile.displayName ?? user.displayName ?? 'Benutzer'),
                    contactEmail: String(profile.contactEmail ?? ''),
                    department: String(profile.department ?? ''),
                    jobTitle: String(profile.jobTitle ?? '')
                });
                setNotice('');
                setStatus('ready');
            }
            catch {
                setNotice('Benutzerdaten konnten nicht geladen werden.');
                setSession(null);
                setStatus('signedOut');
            }
        });
    }, []);
    const value = {
        status, session, notice,
        async login(username, password) {
            if (!auth)
                throw new Error('Firebase ist nicht konfiguriert.');
            setNotice('');
            try {
                await signInWithEmailAndPassword(auth, usernameToEmail(username), password);
            }
            catch (e) {
                throw new Error(loginError(e.code ?? ''));
            }
        },
        async logout() {
            if (auth)
                await signOut(auth);
            setSession(null);
            setStatus('signedOut');
        },
        async refresh() {
            if (!db || !auth?.currentUser)
                return;
            const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
            if (!snap.exists())
                return;
            const p = snap.data();
            setSession(s => s && ({
                ...s,
                username: String(p.username ?? s.username),
                displayName: String(p.displayName ?? s.displayName),
                contactEmail: String(p.contactEmail ?? '')
            }));
        },
        startDemo() {
            setSession({ uid: 'demo', username: 'demo', displayName: 'Demo-Administrator', contactEmail: '', department: 'Büro',
                jobTitle: 'Vorschau', role: 'superadmin', permissions: [], demo: true });
            setStatus('ready');
        }
    };
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
