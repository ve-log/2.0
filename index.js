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

// ---------------------------------------------------------------------------
// Konto ändern: Name, Benutzername, Login-E-Mail (und optional Passwort).
// Die Zuordnung Benutzername -> E-Mail liegt unter usernames/{name} (Punkt wird zu Komma).
// ---------------------------------------------------------------------------
const UN_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ukey = (u) => u.replace(/\./g, ',');


async function applyAccount(actorEmail, uid, data, opts) {
  const target = await admin.auth().getUser(uid).catch(() => null);
  if (!target) fail('not-found', 'Benutzer nicht gefunden.');
  const oldEmail = (target.email || '').toLowerCase();
  const stored = (await db.ref('users/' + uid).get()).val() || {};
  const oldUsername = String(stored.username || '');

  const username = String((data && data.username) || '').trim().toLowerCase();
  const email = String((data && data.email) || '').trim().toLowerCase();
  const name = opts.allowName ? String((data && data.name) || '').trim() : String(stored.name || target.displayName || '');
  const password = data && data.password ? String(data.password) : '';
  if (opts.allowName && (name.length < 2 || name.length > 80)) fail('invalid-argument', 'Bitte einen Namen (2–80 Zeichen) eingeben.');
  if (!UN_RE.test(username)) fail('invalid-argument', 'Benutzername: 3–32 Zeichen, nur a–z, 0–9, Punkt, Unterstrich, Bindestrich.');
  if (email.length > 120 || !MAIL_RE.test(email)) fail('invalid-argument', 'Bitte eine gültige E-Mail-Adresse eingeben.');
  if (password && (!opts.allowPassword || password.length < 8 || password.length > 128)) fail('invalid-argument', 'Passwort: mindestens 8 Zeichen.');

  // Benutzername darf nicht einem anderen Konto gehören.
  if (username !== oldUsername) {
    const owner = (await db.ref('usernames/' + ukey(username)).get()).val();
    if (owner && String(owner).toLowerCase() !== oldEmail) fail('already-exists', 'Dieser Benutzername ist bereits vergeben.');
  }

  const update = { email, displayName: name || undefined };
  if (password) update.password = password;
  try {
    await admin.auth().updateUser(uid, update);
  } catch (e) {
    if (e.code === 'auth/email-already-exists') fail('already-exists', 'Diese E-Mail-Adresse wird bereits von einem anderen Konto verwendet.');
    if (e.code === 'auth/invalid-email') fail('invalid-argument', 'Die E-Mail-Adresse ist ungültig.');
    if (e.code === 'auth/invalid-password') fail('invalid-argument', 'Das Passwort ist zu schwach.');
    fail('internal', 'Konto konnte nicht geändert werden.');
  }

  const upd = {};
  upd['users/' + uid + '/name'] = name;
  upd['users/' + uid + '/email'] = email;
  upd['users/' + uid + '/username'] = username;
  if (oldUsername && oldUsername !== username) upd['usernames/' + ukey(oldUsername)] = null;
  upd['usernames/' + ukey(username)] = email;
  try {
    await db.ref().update(upd);
  } catch (e) {
    // Auth-Änderung zurückrollen, damit Anmeldung und Zuordnung nicht auseinanderlaufen.
    await admin.auth().updateUser(uid, { email: oldEmail, displayName: target.displayName || null }).catch(() => undefined);
    fail('internal', 'Daten konnten nicht gespeichert werden.');
  }

  const changed = [];
  if (name !== (stored.name || target.displayName)) changed.push('Name');
  if (username !== oldUsername) changed.push('Benutzername „' + oldUsername + '“ → „' + username + '“');
  if (email !== oldEmail) changed.push('E-Mail');
  if (password) changed.push('Passwort');
  await audit(actorEmail, uid === (opts.actorUid || '') ? 'Eigenes Konto geändert' : 'Konto geändert: ' + (oldEmail || uid), changed.join(', ') || 'keine Änderung', opts.actorUid || uid);

  const relogin = email !== oldEmail || username !== oldUsername || !!password;
  if (relogin) await admin.auth().revokeRefreshTokens(uid);
  return { ok: true, relogin };
}

// Jeder aktive Benutzer: eigenen Benutzernamen und eigene Login-E-Mail ändern (Name nur Superadmin).
// Rolle: Custom Claim oder – falls keiner gesetzt ist – die Rolle unter users/{uid}.
exports.updateOwnAccount = functions.https.onCall(async (data, ctx) => {
  if (!ctx.auth) fail('unauthenticated', 'Bitte anmelden.');
  const uid = ctx.auth.uid;
  const claim = ctx.auth.token.role;
  const role = claim || (await db.ref('users/' + uid + '/role').get()).val();
  if (!ROLES.includes(role)) fail('permission-denied', 'Keine Berechtigung.');
  return applyAccount(ctx.auth.token.email, uid, data, { allowName: claim === 'superadmin', allowPassword: false, actorUid: uid });
});

// Superadmin: Name, Benutzername, E-Mail und (optional) Passwort JEDES Kontos ändern.
exports.updateUserAccount = functions.https.onCall(async (data, ctx) => {
  need(ctx, ['superadmin']);
  const uid = String((data && data.uid) || '');
  if (!uid) fail('invalid-argument', 'Benutzer fehlt.');
  return applyAccount(ctx.auth.token.email, uid, data, { allowName: true, allowPassword: true, actorUid: ctx.auth.uid });
});
