import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

initializeApp()
const auth = getAuth()
const db = getFirestore()

// Callable function: only an Admin/Superadmin can provision accounts.
// The caller's role is read from a server-controlled custom claim, never from client input.
export const createUser = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Bitte anmelden.')
  const caller = await auth.getUser(request.auth.uid)
  const callerRole = caller.customClaims?.role
  if (!['admin', 'superadmin'].includes(String(callerRole))) {
    throw new HttpsError('permission-denied', 'Keine Berechtigung.')
  }
  const { email, password, username, displayName, department, jobTitle, role, permissions } = request.data ?? {}
  if (!email || !password || !username || !displayName || !department || !jobTitle) {
    throw new HttpsError('invalid-argument', 'Pflichtfelder fehlen.')
  }
  if (role === 'superadmin' && callerRole !== 'superadmin') {
    throw new HttpsError('permission-denied', 'Nur Superadmins dürfen Superadmins anlegen.')
  }
  if (!['admin', 'employee', 'guest', 'superadmin'].includes(role)) {
    throw new HttpsError('invalid-argument', 'Ungültige Rolle.')
  }
  const user = await auth.createUser({ email, password, displayName, disabled: false })
  const safePermissions = Array.isArray(permissions) ? permissions.filter((p: unknown) => typeof p === 'string') : []
  await auth.setCustomUserClaims(user.uid, { role, permissions: safePermissions })
  await db.doc(`users/${user.uid}`).set({
    uid: user.uid, email, username, displayName, department, jobTitle,
    role, permissions: safePermissions, active: true, createdAt: FieldValue.serverTimestamp()
  })
  return { uid: user.uid }
})

export const setUserActive = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Bitte anmelden.')
  const caller = await auth.getUser(request.auth.uid)
  if (!['admin', 'superadmin'].includes(String(caller.customClaims?.role))) {
    throw new HttpsError('permission-denied', 'Keine Berechtigung.')
  }
  const { uid, active } = request.data ?? {}
  if (typeof uid !== 'string' || typeof active !== 'boolean') throw new HttpsError('invalid-argument', 'Ungültige Angaben.')
  const target = await auth.getUser(uid)
  if (target.customClaims?.role === 'superadmin' && caller.customClaims?.role !== 'superadmin') {
    throw new HttpsError('permission-denied', 'Admins dürfen Superadmins nicht sperren.')
  }
  await auth.updateUser(uid, { disabled: !active })
  await db.doc(`users/${uid}`).update({ active })
  return { success: true }
})