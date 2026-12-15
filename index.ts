import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { setGlobalOptions } from 'firebase-functions/v2'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

// Region muss zu VITE_FUNCTIONS_REGION im Frontend passen.
setGlobalOptions({ region: 'europe-west3', maxInstances: 10 })

initializeApp()
const auth = getAuth()
const db = getFirestore()

// ---------------------------------------------------------------------------
// Konstanten (müssen mit src/types.ts im Frontend übereinstimmen)
// ---------------------------------------------------------------------------
const ROLES = ['superadmin', 'admin', 'employee', 'guest'] as const
type Role = (typeof ROLES)[number]

const PERMISSIONS = [
  'machines.view', 'machines.create', 'machines.edit', 'machines.archive', 'machines.notes', 'machines.checklist',
  'rentals.view', 'rentals.issue', 'rentals.return',
  'workshop.view', 'workshop.manage',
  'yard.view', 'yard.manage',
  'documents.view', 'documents.upload', 'documents.delete',
  'users.view', 'reports.view', 'reports.export', 'settings.view'
] as const

const DEPARTMENTS = ['Werkstatt', 'Büro', 'Lagerplatzverwaltung', 'Sonstige']
const EMAIL_DOMAIN = 've-log.local' // interne Auth-Adresse, es werden keine Mails verschickt
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/

const usernameToEmail = (username: string) => `${username}@${EMAIL_DOMAIN}`

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------
interface Caller { uid: string; role: Role; name: string }

/** Prüft den Aufrufer anhand des *aktuellen* Auth-Datensatzes (nicht nur des Tokens). */
async function requireAdmin(request: CallableRequest): Promise<Caller> {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Bitte anmelden.')
  const record = await auth.getUser(request.auth.uid)
  const role = String(record.customClaims?.role ?? '') as Role
  if (record.disabled || !['admin', 'superadmin'].includes(role)) {
    throw new HttpsError('permission-denied', 'Keine Berechtigung.')
  }
  return { uid: record.uid, role, name: record.displayName ?? record.uid }
}

/** Jeder angemeldete, nicht gesperrte Benutzer mit gültiger Rolle (für Änderungen am EIGENEN Konto). */
async function requireUser(request: CallableRequest): Promise<Caller> {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Bitte anmelden.')
  const record = await auth.getUser(request.auth.uid)
  const role = String(record.customClaims?.role ?? '') as Role
  if (record.disabled || !ROLES.includes(role)) throw new HttpsError('permission-denied', 'Keine Berechtigung.')
  return { uid: record.uid, role, name: record.displayName ?? record.uid }
}

function text(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new HttpsError('invalid-argument', `${label} fehlt.`)
  const v = value.trim()
  if (v.length < min || v.length > max) {
    throw new HttpsError('invalid-argument', `${label}: ${min}–${max} Zeichen erforderlich.`)
  }
  return v
}

function parseUsername(value: unknown): string {
  const v = text(value, 'Benutzername', 3, 32).toLowerCase()
  if (!USERNAME_RE.test(v)) {
    throw new HttpsError('invalid-argument', 'Benutzername: 3–32 Zeichen, nur a–z, 0–9, Punkt, Unterstrich, Bindestrich.')
  }
  return v
}

function parsePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128) {
    throw new HttpsError('invalid-argument', 'Passwort: mindestens 10 Zeichen.')
  }
  return value
}

/** Hinterlegte Kontakt-E-Mail (optional). Leerer String = E-Mail entfernen. */
function parseContactEmail(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new HttpsError('invalid-argument', 'E-Mail ist ungültig.')
  const v = value.trim().toLowerCase()
  if (v === '') return ''
  if (v.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
    throw new HttpsError('invalid-argument', 'Bitte eine gültige E-Mail-Adresse eingeben.')
  }
  return v
}

function parseRole(value: unknown): Role {
  if (typeof value !== 'string' || !ROLES.includes(value as Role)) {
    throw new HttpsError('invalid-argument', 'Ungültige Rolle.')
  }
  return value as Role
}

function parseDepartment(value: unknown): string {
  if (typeof value !== 'string' || !DEPARTMENTS.includes(value)) {
    throw new HttpsError('invalid-argument', 'Ungültige Abteilung.')
  }
  return value
}

/** Nur bekannte Rechte, keine Duplikate. Gäste haben nie Rechte; Admins brauchen keine Einzelrechte. */
function parsePermissions(value: unknown, role: Role): string[] {
  if (role === 'guest' || role === 'admin' || role === 'superadmin') return []
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((p): p is string => typeof p === 'string' && (PERMISSIONS as readonly string[]).includes(p)))]
}

/** Admins dürfen nur Mitarbeiter/Gäste verwalten, Superadmins alles. */
function assertCanManage(caller: Caller, targetRole: Role) {
  if (caller.role === 'superadmin') return
  if (targetRole === 'admin' || targetRole === 'superadmin') {
    throw new HttpsError('permission-denied', 'Nur Superadmins dürfen Admins und Superadmins verwalten.')
  }
}

async function audit(caller: Caller, action: string, targetUid: string, summary: string) {
  await db.collection('auditLogs').add({
    action, actorUid: caller.uid, actorName: caller.name, targetUid, summary,
    createdAt: FieldValue.serverTimestamp()
  })
}

// ---------------------------------------------------------------------------
// Callable Functions
// ---------------------------------------------------------------------------
export const createUser = onCall(async (request) => {
  const caller = await requireAdmin(request)
  const d = request.data ?? {}

  const username = parseUsername(d.username)
  const password = parsePassword(d.password)
  const displayName = text(d.displayName, 'Name', 2, 80)
  const jobTitle = text(d.jobTitle, 'Funktion', 2, 80)
  const department = parseDepartment(d.department)
  const role = parseRole(d.role)
  assertCanManage(caller, role)
  const permissions = parsePermissions(d.permissions, role)
  const contactEmail = parseContactEmail(d.contactEmail)

  let uid: string
  try {
    const user = await auth.createUser({ email: usernameToEmail(username), password, displayName, disabled: false })
    uid = user.uid
  } catch (e: any) {
    if (e?.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'Dieser Benutzername ist bereits vergeben.')
    if (e?.code === 'auth/invalid-password') throw new HttpsError('invalid-argument', 'Passwort ist zu schwach.')
    throw new HttpsError('internal', 'Benutzer konnte nicht angelegt werden.')
  }

  try {
    await auth.setCustomUserClaims(uid, { role, permissions })
    await db.doc(`users/${uid}`).set({
      uid, username, displayName, department, jobTitle, role, permissions, contactEmail,
      active: true, createdAt: FieldValue.serverTimestamp(), createdBy: caller.uid
    })
  } catch {
    await auth.deleteUser(uid).catch(() => undefined) // halb angelegte Konten aufräumen
    throw new HttpsError('internal', 'Benutzer konnte nicht gespeichert werden.')
  }

  await audit(caller, 'user.create', uid, `Benutzer „${username}“ (${role}) angelegt`)
  return { uid }
})

export const updateUser = onCall(async (request) => {
  const caller = await requireAdmin(request)
  const d = request.data ?? {}
  const uid = text(d.uid, 'Benutzer', 1, 128)
  if (uid === caller.uid) throw new HttpsError('failed-precondition', 'Das eigene Konto kann hier nicht geändert werden.')

  const target = await auth.getUser(uid).catch(() => null)
  if (!target) throw new HttpsError('not-found', 'Benutzer nicht gefunden.')
  const currentRole = String(target.customClaims?.role ?? 'employee') as Role
  assertCanManage(caller, currentRole)

  const displayName = text(d.displayName, 'Name', 2, 80)
  const jobTitle = text(d.jobTitle, 'Funktion', 2, 80)
  const department = parseDepartment(d.department)
  const role = parseRole(d.role)
  assertCanManage(caller, role)
  const permissions = parsePermissions(d.permissions, role)
  const contactEmail = parseContactEmail(d.contactEmail)

  // Benutzername ändern: nur Superadmin (ändert die interne Anmelde-Adresse).
  const currentUsername = String((await db.doc(`users/${uid}`).get()).data()?.username ?? '')
  let newUsername: string | undefined
  if (d.username !== undefined && d.username !== null && String(d.username).trim() !== '') {
    const u = parseUsername(d.username)
    if (u !== currentUsername) {
      if (caller.role !== 'superadmin') throw new HttpsError('permission-denied', 'Nur Superadmins dürfen Benutzernamen ändern.')
      newUsername = u
    }
  }

  try {
    await auth.updateUser(uid, newUsername ? { displayName, email: usernameToEmail(newUsername) } : { displayName })
  } catch (e: any) {
    if (e?.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'Dieser Benutzername ist bereits vergeben.')
    throw new HttpsError('internal', 'Benutzer konnte nicht geändert werden.')
  }
  await auth.setCustomUserClaims(uid, { role, permissions })
  await auth.revokeRefreshTokens(uid) // neue Rechte gelten sofort nach dem nächsten Login/Token-Refresh
  await db.doc(`users/${uid}`).update({
    displayName, jobTitle, department, role, permissions, contactEmail,
    ...(newUsername ? { username: newUsername } : {}),
    updatedAt: FieldValue.serverTimestamp(), updatedBy: caller.uid
  })

  await audit(caller, 'user.update', uid,
    `Benutzer „${displayName}“ geändert (Rolle: ${role})` + (newUsername ? `, Benutzername „${currentUsername}“ → „${newUsername}“` : ''))
  return { success: true }
})

export const setUserActive = onCall(async (request) => {
  const caller = await requireAdmin(request)
  const { uid, active } = request.data ?? {}
  if (typeof uid !== 'string' || typeof active !== 'boolean') throw new HttpsError('invalid-argument', 'Ungültige Angaben.')
  if (uid === caller.uid) throw new HttpsError('failed-precondition', 'Das eigene Konto kann nicht gesperrt werden.')

  const target = await auth.getUser(uid).catch(() => null)
  if (!target) throw new HttpsError('not-found', 'Benutzer nicht gefunden.')
  assertCanManage(caller, String(target.customClaims?.role ?? 'employee') as Role)

  await auth.updateUser(uid, { disabled: !active })
  if (!active) await auth.revokeRefreshTokens(uid)
  await db.doc(`users/${uid}`).update({ active, updatedAt: FieldValue.serverTimestamp(), updatedBy: caller.uid })

  await audit(caller, active ? 'user.activate' : 'user.deactivate', uid, `Benutzer ${active ? 'entsperrt' : 'gesperrt'}`)
  return { success: true }
})

export const resetUserPassword = onCall(async (request) => {
  const caller = await requireAdmin(request)
  const d = request.data ?? {}
  const uid = text(d.uid, 'Benutzer', 1, 128)
  const password = parsePassword(d.password)

  const target = await auth.getUser(uid).catch(() => null)
  if (!target) throw new HttpsError('not-found', 'Benutzer nicht gefunden.')
  if (uid !== caller.uid) assertCanManage(caller, String(target.customClaims?.role ?? 'employee') as Role)

  await auth.updateUser(uid, { password })
  await auth.revokeRefreshTokens(uid)

  await audit(caller, 'user.passwordReset', uid, 'Passwort zurückgesetzt')
  return { success: true }
})

/**
 * Jeder Benutzer ändert sein EIGENES Konto: Benutzername und hinterlegte E-Mail
 * (der Name nur als Superadmin). Das Passwort wird im Client nach erneuter
 * Anmeldung geändert (Settings.tsx). Bei geändertem Benutzernamen werden alle
 * Sitzungen widerrufen -> neu anmelden.
 */
export const updateOwnAccount = onCall(async (request) => {
  const caller = await requireUser(request)
  const d = request.data ?? {}

  const record = await auth.getUser(caller.uid)
  const snap = await db.doc(`users/${caller.uid}`).get()
  const oldUsername = String(snap.data()?.username ?? record.email?.split('@')[0] ?? '')

  const displayName = caller.role === 'superadmin'
    ? text(d.displayName, 'Name', 2, 80)
    : String(snap.data()?.displayName ?? record.displayName ?? 'Benutzer')
  const username = parseUsername(d.username)
  const contactEmail = parseContactEmail(d.contactEmail)
  const usernameChanged = username !== oldUsername

  try {
    await auth.updateUser(caller.uid, usernameChanged
      ? { email: usernameToEmail(username), displayName }
      : { displayName })
  } catch (e: any) {
    if (e?.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'Dieser Benutzername ist bereits vergeben.')
    throw new HttpsError('internal', 'Konto konnte nicht geändert werden.')
  }

  await db.doc(`users/${caller.uid}`).set({
    username, displayName, contactEmail,
    updatedAt: FieldValue.serverTimestamp(), updatedBy: caller.uid
  }, { merge: true })

  if (usernameChanged) await auth.revokeRefreshTokens(caller.uid)

  await audit(caller, 'user.updateOwn', caller.uid,
    usernameChanged ? `Eigenes Konto geändert (Benutzername „${oldUsername}“ → „${username}“)` : 'Eigenes Konto geändert (Name/E-Mail)')
  return { success: true, usernameChanged }
})
