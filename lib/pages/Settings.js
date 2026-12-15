import { useMemo, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { collection, limit, orderBy, query } from 'firebase/firestore';
import { auth, callFn, db } from '../firebase';
import { useAuth } from '../auth';
import { useLiveQuery } from '../hooks';
import { isSuperadmin } from '../permissions';
import { formatDate, normalizeUsername, USERNAME_RE } from '../lib/username';
import { roleNames } from '../types';
import { DemoBanner, ErrorBox, Field, useToast } from '../components/ui';
const MIN_PASSWORD = 10;
function passwordError(code) {
    switch (code) {
        case 'auth/wrong-password':
        case 'auth/invalid-credential': return 'Das aktuelle Passwort ist falsch.';
        case 'auth/weak-password': return `Das neue Passwort ist zu schwach (mindestens ${MIN_PASSWORD} Zeichen).`;
        case 'auth/too-many-requests': return 'Zu viele Versuche. Bitte kurz warten und erneut probieren.';
        case 'auth/requires-recent-login': return 'Bitte melde dich neu an und versuche es erneut.';
        case 'auth/network-request-failed': return 'Keine Verbindung zum Server.';
        default: return 'Passwort konnte nicht geändert werden.';
    }
}
/** Für jeden angemeldeten Benutzer: eigenes Passwort ändern. */
function PasswordPanel({ session }) {
    const toast = useToast();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [repeat, setRepeat] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    async function submit(e) {
        e.preventDefault();
        if (session.demo || !auth?.currentUser?.email)
            return;
        if (!current) {
            setErr('Bitte das aktuelle Passwort eingeben.');
            return;
        }
        if (next.length < MIN_PASSWORD) {
            setErr(`Das neue Passwort braucht mindestens ${MIN_PASSWORD} Zeichen.`);
            return;
        }
        if (next === current) {
            setErr('Das neue Passwort muss sich vom aktuellen unterscheiden.');
            return;
        }
        if (next !== repeat) {
            setErr('Die beiden neuen Passwörter stimmen nicht überein.');
            return;
        }
        setBusy(true);
        setErr('');
        try {
            const user = auth.currentUser;
            await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
            await updatePassword(user, next);
            setCurrent('');
            setNext('');
            setRepeat('');
            toast('Passwort geändert.');
        }
        catch (e) {
            setErr(passwordError(e.code ?? ''));
        }
        finally {
            setBusy(false);
        }
    }
    return (<section className="panel">
      <div className="panel-head"><div><span className="eyebrow">MEIN KONTO</span><h2>Passwort ändern</h2></div></div>
      <div className="mini-list" style={{ margin: '14px 0 18px' }}>
        <div className="mini-row"><b>{session.displayName}</b><small>{session.username}</small><span className="role-tag">{roleNames[session.role]}</span></div>
      </div>
      <form className="form-grid" onSubmit={submit} style={{ maxWidth: 460 }}>
        <Field label="Aktuelles Passwort"><input type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} disabled={session.demo}/></Field>
        <Field label="Neues Passwort"><input type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} disabled={session.demo}/></Field>
        <Field label="Neues Passwort wiederholen"><input type="password" autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} disabled={session.demo}/></Field>
        <div className="full-row"><ErrorBox message={err}/></div>
        <div className="form-actions full-row">
          <button type="submit" className="primary" disabled={busy || session.demo}>{busy ? 'Speichert …' : 'Passwort ändern'}</button>
        </div>
      </form>
    </section>);
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Für jeden angemeldeten Benutzer: eigenen Benutzernamen und hinterlegte E-Mail ändern (Name nur Superadmin). */
function AccountPanel({ session }) {
    const toast = useToast();
    const { refresh, logout } = useAuth();
    const [username, setUsername] = useState(session.username);
    const [displayName, setDisplayName] = useState(session.displayName);
    const [email, setEmail] = useState(session.contactEmail);
    const [current, setCurrent] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const nameEditable = session.role === 'superadmin';
    async function submit(e) {
        e.preventDefault();
        if (session.demo || !auth?.currentUser?.email)
            return;
        const uname = normalizeUsername(username);
        const mail = email.trim().toLowerCase();
        if (nameEditable && displayName.trim().length < 2) {
            setErr('Bitte einen Namen eingeben.');
            return;
        }
        if (!USERNAME_RE.test(uname)) {
            setErr('Benutzername: 3–32 Zeichen, nur a–z, 0–9, Punkt, Unterstrich, Bindestrich.');
            return;
        }
        if (mail && !EMAIL_RE.test(mail)) {
            setErr('Bitte eine gültige E-Mail-Adresse eingeben.');
            return;
        }
        if (!current) {
            setErr('Zur Bestätigung bitte das aktuelle Passwort eingeben.');
            return;
        }
        setBusy(true);
        setErr('');
        try {
            const user = auth.currentUser;
            await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
            const res = await callFn('updateOwnAccount', { username: uname, displayName: nameEditable ? displayName.trim() : session.displayName, contactEmail: mail });
            setCurrent('');
            if (res.usernameChanged) {
                toast('Benutzername geändert. Bitte mit dem neuen Benutzernamen neu anmelden.');
                await logout();
            }
            else {
                await refresh();
                toast('Kontodaten gespeichert.');
            }
        }
        catch (e) {
            const code = e.code;
            setErr(code ? passwordError(code) : e.message);
        }
        finally {
            setBusy(false);
        }
    }
    return (<section className="panel">
      <div className="panel-head"><div><span className="eyebrow">MEIN KONTO</span><h2>Kontodaten ändern</h2></div></div>
      <form className="form-grid" onSubmit={submit} style={{ maxWidth: 460, marginTop: 14 }}>
        <Field label="Name"><input value={displayName} onChange={e => setDisplayName(e.target.value)} disabled={session.demo || !nameEditable}/></Field>
        <Field label="Benutzername (für die Anmeldung)"><input value={username} onChange={e => setUsername(e.target.value)} autoCapitalize="none" disabled={session.demo}/></Field>
        <Field label="Hinterlegte E-Mail-Adresse (optional)"><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@firma.de" disabled={session.demo}/></Field>
        <Field label="Aktuelles Passwort (zur Bestätigung)"><input type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} disabled={session.demo}/></Field>
        <p className="muted full-row">Die E-Mail dient nur als hinterlegte Kontaktadresse. Angemeldet wird weiterhin mit dem Benutzernamen. Nach einer Änderung des Benutzernamens musst du dich neu anmelden.</p>
        <div className="full-row"><ErrorBox message={err}/></div>
        <div className="form-actions full-row">
          <button type="submit" className="primary" disabled={busy || session.demo}>{busy ? 'Speichert …' : 'Speichern'}</button>
        </div>
      </form>
    </section>);
}
/** Nur Superadmin: Überblick über Konten nach Rolle. */
function AccountsPanel({ session }) {
    const users = useLiveQuery(() => (!session.demo && db ? query(collection(db, 'users'), orderBy('displayName')) : null), [session.demo]);
    const roles = ['superadmin', 'admin', 'employee', 'guest'];
    const locked = users.data.filter(u => !u.active).length;
    return (<section className="panel">
      <div className="panel-head"><div><span className="eyebrow">NUR SUPERADMIN</span><h2>Konten-Übersicht</h2></div></div>
      <ErrorBox message={users.error}/>
      <div className="mini-list" style={{ marginTop: 14 }}>
        {roles.map(r => (<div className="mini-row" key={r}><b>{roleNames[r]}</b><small>{users.data.filter(u => u.role === r).length} Konten</small></div>))}
        <div className="mini-row"><b>Gesperrt</b><small>{locked} Konten</small></div>
      </div>
    </section>);
}
/** Nur Superadmin: vollständiges Audit-Protokoll (zusätzlich durch Firestore-Regeln abgesichert). */
function AuditPanel({ session }) {
    const logs = useLiveQuery(() => (!session.demo && db ? query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(200)) : null), [session.demo]);
    const [filter, setFilter] = useState('');
    const rows = useMemo(() => {
        const q = filter.trim().toLowerCase();
        return q ? logs.data.filter(l => `${l.summary} ${l.actorName} ${l.action}`.toLowerCase().includes(q)) : logs.data;
    }, [logs.data, filter]);
    return (<section className="panel table-panel">
      <div className="panel-head">
        <div><span className="eyebrow">NUR SUPERADMIN</span><h2>Audit-Protokoll</h2></div>
        <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Suchen …" aria-label="Protokoll durchsuchen" style={{ height: 34, border: '1px solid #e5e7ea', borderRadius: 7, padding: '0 11px', fontSize: 11 }}/>
      </div>
      <ErrorBox message={logs.error}/>
      {logs.loading ? <p className="muted">Lädt …</p> : rows.length === 0 ? <p className="muted">{filter ? 'Keine Treffer.' : 'Noch keine Einträge.'}</p> : (<table className="table">
          <thead><tr><th>Zeitpunkt</th><th>Benutzer</th><th>Vorgang</th></tr></thead>
          <tbody>
            {rows.map(l => <tr key={l.id}><td>{formatDate(l.createdAt)}</td><td>{l.actorName}</td><td>{l.summary}</td></tr>)}
          </tbody>
        </table>)}
      {!logs.loading && logs.data.length >= 200 && <p className="muted">Angezeigt werden die letzten 200 Einträge.</p>}
    </section>);
}
export default function Settings({ session }) {
    const superadmin = isSuperadmin(session);
    return (<>
      {session.demo && <DemoBanner />}
      <div className="welcome-row">
        <div><span className="eyebrow">KONTO</span><h1>Einstellungen<span className="title-dot">.</span></h1>
          <p>{superadmin ? 'Deine Kontodaten, Passwort, Konten-Übersicht und Audit-Protokoll.' : 'Verwalte hier deinen Benutzernamen, deine E-Mail und dein Passwort.'}</p></div>
      </div>
      <div style={{ display: 'grid', gap: 15 }}>
        <AccountPanel session={session}/>
        <PasswordPanel session={session}/>
        {superadmin && <AccountsPanel session={session}/>}
        {superadmin && <AuditPanel session={session}/>}
      </div>
    </>);
}
