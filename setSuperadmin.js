// Ohne Schlüsseldatei, nutzt deine Google-Anmeldung (gcloud auth application-default login).
// Ausführen:  node setSuperadmin.js deine@mail.de
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase } = require('firebase-admin/database');

initializeApp({
  credential: applicationDefault(),
  projectId: 'baumaschinenvermietung-fcd94',
  databaseURL: 'https://baumaschinenvermietung-fcd94-default-rtdb.firebaseio.com'
});

(async () => {
  const email = process.argv[2];
  if (!email) throw new Error('Bitte E-Mail angeben: node setSuperadmin.js deine@mail.de');
  const u = await getAuth().getUserByEmail(email);
  await getAuth().updateUser(u.uid, { disabled: false });
  await getAuth().setCustomUserClaims(u.uid, { role: 'superadmin' });
  await getDatabase().ref('users/' + u.uid).update({
    email, name: u.displayName || email, role: 'superadmin', status: 'active'
  });
  console.log('Fertig: ' + email + ' ist jetzt Superadmin (' + u.uid + ').');
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
