const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
admin.initializeApp();
const db = admin.database();
const TS = admin.database.ServerValue.TIMESTAMP;
const ROLES = ['superadmin', 'admin', 'employee', 'guest'];
const fail = (c, m) => { throw new functions.https.HttpsError(c, m); };
const need = (ctx, roles) => { if (!ctx.auth || !roles.includes(ctx.auth.token.role)) fail('permission-denied', 'Keine Berechtigung.'); };
const audit = (email, action, detail, uid) => db.ref('auditLogs').push({ uid: uid || null, email: email || '', action, detail: detail || '', ts: TS });

// Neues Konto: Eintrag unter users/{uid} mit Status "pending". Die Superadmin-E-Mail wird sofort freigeschaltet.
exports.onUserCreate = functions.auth.user().onCreate(async (u) => {
  const boss = process.env.SUPERADMIN_EMAIL && u.email && u.email.toLowerCase() === process.env.SUPERADMIN_EMAIL.toLowerCase();
  if (boss) await admin.auth().setCustomUserClaims(u.uid, { role: 'superadmin' });
  await db.ref('users/' + u.uid).set({ email: u.email || '', name: u.displayName || u.email || '', role: boss ? 'superadmin' : 'guest', status: boss ? 'active' : 'pending', createdAt: TS });
  await audit(u.email, 'Konto erstellt', boss ? 'Superadmin' : 'wartet auf Freischaltung', u.uid);
});

// Name nach der Registrierung nachtragen (nur solange das Konto wartet).
exports.completeProfile = functions.https.onCall(async (data, ctx) => {
  if (!ctx.auth) fail('unauthenticated', 'Bitte anmelden.');
  const ref = db.ref('users/' + ctx.auth.uid);
  const s = (await ref.get()).val();
  if (s && s.status === 'pending') await ref.update({ name: String(data.name || '').slice(0, 80) });
  return { ok: true };
});

// Benutzerliste: alle Konten aus Authentication (auch solche ohne Eintrag unter /users).
// Rolle und Status kommen aus dem Custom Claim, das ist die verlässliche Quelle.
exports.listUsers = functions.https.onCall(async (data, ctx) => {
  need(ctx, ['superadmin', 'admin']);
  const stored = (await db.ref('users').get()).val() || {};
  const out = {};
  let token;
  do {
    const page = await admin.auth().listUsers(1000, token);
    page.users.forEach((u) => {
      const role = u.customClaims && u.customClaims.role;
      const st = stored[u.uid] || {};
      out[u.uid] = {
        email: u.email || st.email || '',
        name: st.name || u.displayName || u.email || '',
        role: role || st.role || 'guest',
        status: u.disabled ? 'blocked' : role ? 'active' : 'pending'
      };
    });
    token = page.pageToken;
  } while (token);
  return out;
});

// Rolle und Status setzen = Custom Claim vergeben. Nur Superadmin.
exports.setUserRole = functions.https.onCall(async (data, ctx) => {
  need(ctx, ['superadmin']);
  const { uid, role, status } = data;
  if (!uid || !ROLES.includes(role) || !['active', 'blocked'].includes(status)) fail('invalid-argument', 'Ungültige Eingabe.');
  if (uid === ctx.auth.uid) fail('failed-precondition', 'Du kannst dein eigenes Konto nicht ändern.');
  const active = status === 'active';
  await admin.auth().setCustomUserClaims(uid, active ? { role } : { role: null });
  await admin.auth().updateUser(uid, { disabled: !active });
  await admin.auth().revokeRefreshTokens(uid);
  await db.ref('users/' + uid).update({ role, status });
  await audit(ctx.auth.token.email, active ? 'Benutzer freigeschaltet' : 'Benutzer gesperrt', uid + ' → ' + role, ctx.auth.uid);
  return { ok: true };
});

// Audit-Eintrag aus der App (die Rules verbieten direktes Schreiben).
exports.logAudit = functions.https.onCall(async (data, ctx) => {
  need(ctx, ROLES);
  await audit(ctx.auth.token.email, String(data.action || '').slice(0, 80), String(data.detail || '').slice(0, 200), ctx.auth.uid);
  return { ok: true };
});
