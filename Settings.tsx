import { useMemo, useState, type FormEvent } from 'react'
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth'
import { collection, limit, orderBy, query } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { useLiveQuery } from '../hooks'
import { isSuperadmin, type Session } from '../permissions'
import { formatDate } from '../lib/username'
import { roleNames, type AuditLog, type SystemRole, type UserProfile } from '../types'
import { DemoBanner, ErrorBox, Field, useToast } from '../components/ui'

const MIN_PASSWORD = 10

function passwordError(code: string): string {
  switch (code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential': return 'Das aktuelle Passwort ist falsch.'
    case 'auth/weak-password': return `Das neue Passwort ist zu schwach (mindestens ${MIN_PASSWORD} Zeichen).`
    case 'auth/too-many-requests': return 'Zu viele Versuche. Bitte kurz warten und erneut probieren.'
    case 'auth/requires-recent-login': return 'Bitte melde dich neu an und versuche es erneut.'
    case 'auth/network-request-failed': return 'Keine Verbindung zum Server.'
    default: return 'Passwort konnte nicht geändert werden.'
  }
}

/** Für jeden angemeldeten Benutzer: eigenes Passwort ändern. */
function PasswordPanel({ session }: { session: Session }) {
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (session.demo || !auth?.currentUser?.email) return
    if (!current) { setErr('Bitte das aktuelle Passwort eingeben.'); return }
    if (next.length < MIN_PASSWORD) { setErr(`Das neue Passwort braucht mindestens ${MIN_PASSWORD} Zeichen.`); return }
    if (next === current) { setErr('Das neue Passwort muss sich vom aktuellen unterscheiden.'); return }
    if (next !== repeat) { setErr('Die beiden neuen Passwörter stimmen nicht überein.'); return }
    setBusy(true); setErr('')
    try {
      const user = auth.currentUser
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, current))
      await updatePassword(user, next)
      setCurrent(''); setNext(''); setRepeat('')
      toast('Passwort geändert.')
    } catch (e) {
      setErr(passwordError((e as { code?: string }).code ?? ''))
    } finally { setBusy(false) }
  }

  return (
    <section className="panel">
      <div className="panel-head"><div><span className="eyebrow">MEIN KONTO</span><h2>Passwort ändern</h2></div></div>
      <div className="mini-list" style={{ margin: '14px 0 18px' }}>
        <div className="mini-row"><b>{session.displayName}</b><small>{session.username}</small><span className="role-tag">{roleNames[session.role]}</span></div>
      </div>
      <form className="form-grid" onSubmit={submit} style={{ maxWidth: 460 }}>
        <Field label="Aktuelles Passwort"><input type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} disabled={session.demo} /></Field>
        <Field label="Neues Passwort"><input type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} disabled={session.demo} /></Field>
        <Field label="Neues Passwort wiederholen"><input type="password" autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} disabled={session.demo} /></Field>
        <div className="full-row"><ErrorBox message={err} /></div>
        <div className="form-actions full-row">
          <button type="submit" className="primary" disabled={busy || session.demo}>{busy ? 'Speichert …' : 'Passwort ändern'}</button>
        </div>
      </form>
    </section>
  )
}

/** Nur Superadmin: Überblick über Konten nach Rolle. */
function AccountsPanel({ session }: { session: Session }) {
  const users = useLiveQuery<UserProfile>(
    () => (!session.demo && db ? query(collection(db, 'users'), orderBy('displayName')) : null), [session.demo])
  const roles: SystemRole[] = ['superadmin', 'admin', 'employee', 'guest']
  const locked = users.data.filter(u => !u.active).length
  return (
    <section className="panel">
      <div className="panel-head"><div><span className="eyebrow">NUR SUPERADMIN</span><h2>Konten-Übersicht</h2></div></div>
      <ErrorBox message={users.error} />
      <div className="mini-list" style={{ marginTop: 14 }}>
        {roles.map(r => (
          <div className="mini-row" key={r}><b>{roleNames[r]}</b><small>{users.data.filter(u => u.role === r).length} Konten</small></div>
        ))}
        <div className="mini-row"><b>Gesperrt</b><small>{locked} Konten</small></div>
      </div>
    </section>
  )
}

/** Nur Superadmin: vollständiges Audit-Protokoll (zusätzlich durch Firestore-Regeln abgesichert). */
function AuditPanel({ session }: { session: Session }) {
  const logs = useLiveQuery<AuditLog>(
    () => (!session.demo && db ? query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(200)) : null), [session.demo])
  const [filter, setFilter] = useState('')
  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return q ? logs.data.filter(l => `${l.summary} ${l.actorName} ${l.action}`.toLowerCase().includes(q)) : logs.data
  }, [logs.data, filter])

  return (
    <section className="panel table-panel">
      <div className="panel-head">
        <div><span className="eyebrow">NUR SUPERADMIN</span><h2>Audit-Protokoll</h2></div>
        <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Suchen …" aria-label="Protokoll durchsuchen"
          style={{ height: 34, border: '1px solid #e5e7ea', borderRadius: 7, padding: '0 11px', fontSize: 11 }} />
      </div>
      <ErrorBox message={logs.error} />
      {logs.loading ? <p className="muted">Lädt …</p> : rows.length === 0 ? <p className="muted">{filter ? 'Keine Treffer.' : 'Noch keine Einträge.'}</p> : (
        <table className="table">
          <thead><tr><th>Zeitpunkt</th><th>Benutzer</th><th>Vorgang</th></tr></thead>
          <tbody>
            {rows.map(l => <tr key={l.id}><td>{formatDate(l.createdAt)}</td><td>{l.actorName}</td><td>{l.summary}</td></tr>)}
          </tbody>
        </table>
      )}
      {!logs.loading && logs.data.length >= 200 && <p className="muted">Angezeigt werden die letzten 200 Einträge.</p>}
    </section>
  )
}

export default function Settings({ session }: { session: Session }) {
  const superadmin = isSuperadmin(session)
  return (
    <>
      {session.demo && <DemoBanner />}
      <div className="welcome-row">
        <div><span className="eyebrow">KONTO</span><h1>Einstellungen<span className="title-dot">.</span></h1>
          <p>{superadmin ? 'Dein Konto, Konten-Übersicht und Audit-Protokoll.' : 'Verwalte hier dein Passwort.'}</p></div>
      </div>
      <div style={{ display: 'grid', gap: 15 }}>
        <PasswordPanel session={session} />
        {superadmin && <AccountsPanel session={session} />}
        {superadmin && <AuditPanel session={session} />}
      </div>
    </>
  )
}
