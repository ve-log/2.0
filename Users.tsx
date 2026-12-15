import { useState, type FormEvent } from 'react'
import { KeyRound, Pencil, Plus, ShieldOff, ShieldCheck, Dices } from 'lucide-react'
import { collection, orderBy, query } from 'firebase/firestore'
import { callFn, db } from '../firebase'
import { useLiveQuery } from '../hooks'
import { isAdmin, type Session } from '../permissions'
import { DEPARTMENTS, PERMISSION_GROUPS, roleNames, type Department, type SystemRole, type UserProfile } from '../types'
import { generatePassword, normalizeUsername, USERNAME_RE } from '../lib/username'
import { DemoBanner, ErrorBox, Field, Modal, useToast } from '../components/ui'

export default function Users({ session }: { session: Session }) {
  const toast = useToast()
  const { data, loading, error } = useLiveQuery<UserProfile>(
    () => (isAdmin(session) && !session.demo && db ? query(collection(db, 'users'), orderBy('displayName')) : null), [session.role, session.demo])
  const [dialog, setDialog] = useState<{ kind: 'create' } | { kind: 'edit' | 'password'; user: UserProfile } | null>(null)

  if (!isAdmin(session)) return <div className="panel"><p className="muted">Nur Administratoren dürfen Benutzer verwalten.</p></div>

  // Admins dürfen Admins/Superadmins weder ändern noch sperren (wird zusätzlich serverseitig geprüft).
  const manageable = (u: UserProfile) => u.uid !== session.uid && (session.role === 'superadmin' || (u.role !== 'admin' && u.role !== 'superadmin'))

  async function toggle(u: UserProfile) {
    try {
      await callFn('setUserActive', { uid: u.uid, active: !u.active })
      toast(u.active ? 'Benutzer gesperrt.' : 'Benutzer entsperrt.')
    } catch (e) { toast((e as Error).message, 'err') }
  }

  return (
    <>
      {session.demo && <DemoBanner />}
      <div className="welcome-row">
        <div><span className="eyebrow">ADMINISTRATION</span><h1>Benutzer<span className="title-dot">.</span></h1><p>{data.length} Konten</p></div>
        <button className="primary" onClick={() => setDialog({ kind: 'create' })} disabled={session.demo}><Plus size={17} /> Benutzer anlegen</button>
      </div>
      <ErrorBox message={error} />
      <section className="panel table-panel">
        {loading ? <p className="muted">Lädt …</p> : data.length === 0 ? <p className="muted">Noch keine Benutzer.</p> : (
          <table className="table">
            <thead><tr><th>Name</th><th>Benutzername</th><th>E-Mail</th><th>Abteilung / Funktion</th><th>Rolle</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.map(u => (
                <tr key={u.uid} className={u.active ? '' : 'inactive'}>
                  <td><b>{u.displayName}</b></td>
                  <td>{u.username}</td>
                  <td>{u.contactEmail || '–'}</td>
                  <td>{u.department} · {u.jobTitle}</td>
                  <td><span className="role-tag">{roleNames[u.role]}</span></td>
                  <td>{u.active ? 'Aktiv' : 'Gesperrt'}</td>
                  <td className="row-actions">
                    {manageable(u) && <>
                      <button className="icon-btn" title="Bearbeiten" onClick={() => setDialog({ kind: 'edit', user: u })}><Pencil size={16} /></button>
                      <button className="icon-btn" title="Passwort zurücksetzen" onClick={() => setDialog({ kind: 'password', user: u })}><KeyRound size={16} /></button>
                      <button className="icon-btn" title={u.active ? 'Sperren' : 'Entsperren'} onClick={() => void toggle(u)}>{u.active ? <ShieldOff size={16} /> : <ShieldCheck size={16} />}</button>
                    </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {dialog?.kind === 'create' && <UserForm session={session} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <UserForm session={session} user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'password' && <PasswordForm user={dialog.user} onClose={() => setDialog(null)} />}
    </>
  )
}

function PermissionPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter(x => x !== k) : [...value, k])
  return (
    <div className="perm-grid">
      {PERMISSION_GROUPS.map(g => (
        <fieldset key={g.title}><legend>{g.title}</legend>
          {g.items.map(i => <label key={i.key} className="check"><input type="checkbox" checked={value.includes(i.key)} onChange={() => toggle(i.key)} />{i.label}</label>)}
        </fieldset>
      ))}
    </div>
  )
}

function UserForm({ session, user, onClose }: { session: Session; user?: UserProfile; onClose: () => void }) {
  const toast = useToast()
  const [username, setUsername] = useState(user?.username ?? '')
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [contactEmail, setContactEmail] = useState(user?.contactEmail ?? '')
  const [jobTitle, setJobTitle] = useState(user?.jobTitle ?? '')
  const [department, setDepartment] = useState<Department>(user?.department ?? 'Werkstatt')
  const [role, setRole] = useState<SystemRole>(user?.role ?? 'employee')
  const [permissions, setPermissions] = useState<string[]>(user?.permissions ?? ['machines.view'])
  const [password, setPassword] = useState(user ? '' : generatePassword())
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(false)

  const roles: SystemRole[] = session.role === 'superadmin' ? ['employee', 'guest', 'admin', 'superadmin'] : ['employee', 'guest']

  async function submit(e: FormEvent) {
    e.preventDefault()
    const uname = normalizeUsername(username)
    if ((!user || session.role === 'superadmin') && !USERNAME_RE.test(uname)) { setErr('Benutzername: 3–32 Zeichen, nur a–z, 0–9, Punkt, Unterstrich, Bindestrich.'); return }
    if (!user && password.length < 10) { setErr('Passwort: mindestens 10 Zeichen.'); return }
    setBusy(true); setErr('')
    try {
      if (user) await callFn('updateUser', { uid: user.uid, ...(session.role === 'superadmin' ? { username: uname } : {}), displayName, contactEmail, jobTitle, department, role, permissions })
      else { await callFn('createUser', { username: uname, password, displayName, contactEmail, jobTitle, department, role, permissions }); setCreated(true); return }
      toast('Benutzer gespeichert. Änderungen gelten ab der nächsten Anmeldung.')
      onClose()
    } catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }

  if (created) {
    return (
      <Modal title="Benutzer angelegt" onClose={onClose}>
        <p>Gib diese Zugangsdaten persönlich weiter. Das Passwort wird nur jetzt angezeigt.</p>
        <div className="cred"><span>Benutzername</span><b>{normalizeUsername(username)}</b><span>Passwort</span><b>{password}</b></div>
        <div className="form-actions"><button className="primary" onClick={onClose}>Fertig</button></div>
      </Modal>
    )
  }

  return (
    <Modal title={user ? 'Benutzer bearbeiten' : 'Neuer Benutzer'} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Name *"><input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Vorname Nachname" autoFocus /></Field>
        <Field label="Benutzername *"><input value={username} onChange={e => setUsername(e.target.value)} disabled={!!user && session.role !== 'superadmin'} placeholder="vorname.nachname" autoCapitalize="none" /></Field>
        <Field label="E-Mail (optional)"><input type="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} placeholder="name@firma.de" /></Field>
        <Field label="Funktion *"><input value={jobTitle} onChange={e => setJobTitle(e.target.value)} placeholder="z. B. Werkstattmeister" /></Field>
        <Field label="Abteilung">
          <select value={department} onChange={e => setDepartment(e.target.value as Department)}>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select>
        </Field>
        <Field label="Rolle">
          <select value={role} onChange={e => setRole(e.target.value as SystemRole)}>{roles.map(r => <option key={r} value={r}>{roleNames[r]}</option>)}</select>
        </Field>
        {!user && (
          <Field label="Start-Passwort *">
            <div className="pw-row"><input value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" className="icon-btn" title="Neu erzeugen" onClick={() => setPassword(generatePassword())}><Dices size={18} /></button></div>
          </Field>
        )}
        {role === 'employee' && <div className="full-row"><span className="field-label">Berechtigungen</span><PermissionPicker value={permissions} onChange={setPermissions} /></div>}
        {(role === 'admin' || role === 'superadmin') && <p className="muted full-row">Admins und Superadmins haben alle fachlichen Rechte.</p>}
        {role === 'guest' && <p className="muted full-row">Gäste sehen nur Inhalte, die ihnen gezielt freigegeben wurden.</p>}
        <div className="full-row"><ErrorBox message={err} /></div>
        <div className="form-actions full-row">
          <button type="button" className="secondary" onClick={onClose}>Abbrechen</button>
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
        </div>
      </form>
    </Modal>
  )
}

function PasswordForm({ user, onClose }: { user: UserProfile; onClose: () => void }) {
  const toast = useToast()
  const [password, setPassword] = useState(generatePassword())
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 10) { setErr('Mindestens 10 Zeichen.'); return }
    setBusy(true); setErr('')
    try { await callFn('resetUserPassword', { uid: user.uid, password }); setDone(true); toast('Passwort zurückgesetzt.') }
    catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <Modal title={`Passwort für ${user.displayName}`} onClose={onClose}>
      {done ? (
        <>
          <p>Neues Passwort (nur jetzt sichtbar):</p>
          <div className="cred"><b>{password}</b></div>
          <div className="form-actions"><button className="primary" onClick={onClose}>Fertig</button></div>
        </>
      ) : (
        <form className="form-grid" onSubmit={submit}>
          <Field label="Neues Passwort">
            <div className="pw-row"><input value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" className="icon-btn" title="Neu erzeugen" onClick={() => setPassword(generatePassword())}><Dices size={18} /></button></div>
          </Field>
          <div className="full-row"><ErrorBox message={err} /></div>
          <div className="form-actions full-row">
            <button type="button" className="secondary" onClick={onClose}>Abbrechen</button>
            <button type="submit" className="primary" disabled={busy}>Zurücksetzen</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
