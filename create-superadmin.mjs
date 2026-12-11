// Legt den ERSTEN Superadmin an (einmalig, lokal ausführen).
//
// Voraussetzung: Zugriff auf das Firebase-Projekt über Application Default Credentials:
//   gcloud auth application-default login      (oder GOOGLE_APPLICATION_CREDENTIALS=<Service-Account.json>)
//
// Aufruf (im Ordner functions/):
//   GCLOUD_PROJECT=deine-projekt-id SUPERADMIN_PASSWORD='mind-10-zeichen' \
//     node scripts/create-superadmin.mjs benutzername "Vorname Nachname"
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

const [, , usernameArg, nameArg] = process.argv
const password = process.env.SUPERADMIN_PASSWORD
const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT

if (!usernameArg || !nameArg || !password || !projectId) {
  console.error('Aufruf: GCLOUD_PROJECT=<id> SUPERADMIN_PASSWORD=<pw> node scripts/create-superadmin.mjs <benutzername> "<Anzeigename>"')
  process.exit(1)
}
const username = usernameArg.toLowerCase()
if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
  console.error('Ungültiger Benutzername (3–32 Zeichen: a–z, 0–9, . _ -).')
  process.exit(1)
}
if (password.length < 10) {
  console.error('Passwort muss mindestens 10 Zeichen haben.')
  process.exit(1)
}

initializeApp({ credential: applicationDefault(), projectId })
const auth = getAuth()
const db = getFirestore()
const email = `${username}@ve-log.local`

let user
try {
  user = await auth.getUserByEmail(email)
  await auth.updateUser(user.uid, { password, displayName: nameArg, disabled: false })
  console.log('Benutzer existiert bereits – wird zum Superadmin hochgestuft.')
} catch (e) {
  if (e.code !== 'auth/user-not-found') throw e
  user = await auth.createUser({ email, password, displayName: nameArg })
}

await auth.setCustomUserClaims(user.uid, { role: 'superadmin', permissions: [] })
await db.doc(`users/${user.uid}`).set({
  uid: user.uid, username, displayName: nameArg, department: 'Büro', jobTitle: 'Superadmin',
  role: 'superadmin', permissions: [], active: true, createdAt: FieldValue.serverTimestamp()
}, { merge: true })

console.log(`Fertig. Superadmin „${username}“ (UID ${user.uid}) ist angelegt. Jetzt in der App anmelden.`)
