// VE-Log Admin-Tool: Benutzerverwaltung nur lokal auf deinem Rechner (http://localhost:3000).
// Nutzt dein Google-Login (gcloud auth application-default login), keine Schlüsseldatei.
const http = require('http'), fs = require('fs'), path = require('path');
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase, ServerValue } = require('firebase-admin/database');

const PROJECT = 'baumaschinenvermietung-fcd94', PORT = 3000;
initializeApp({ credential: applicationDefault(), projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
const auth = getAuth(), db = getDatabase();
const ROLES = ['superadmin', 'admin', 'employee', 'guest'];
const audit = (action, detail) => db.ref('auditLogs').push({ uid: null, email: 'Admin-Tool (lokal)', action, detail: detail || '', ts: ServerValue.TIMESTAMP });

async function list() {
  const stored = (await db.ref('users').get()).val() || {};
  const perms = (await db.ref('userPermissions').get()).val() || {};
  const out = []; let tok;
  do {
    const pg = await auth.listUsers(1000, tok);
    pg.users.forEach(u => {
      const role = u.customClaims && u.customClaims.role, st = stored[u.uid] || {};
      out.push({ uid: u.uid, email: u.email || '', name: st.name || u.displayName || u.email || '', role: role || st.role || 'guest',
        status: u.disabled ? 'blocked' : role ? 'active' : 'pending', perms: perms[u.uid] || {} });
    });
    tok = pg.pageToken;
  } while (tok);
  return out;
}
async function setRole(uid, role, status) {
  if (!ROLES.includes(role) || !['active', 'blocked'].includes(status)) throw new Error('Ungültige Eingabe.');
  const active = status === 'active', u = await auth.getUser(uid);
  await auth.setCustomUserClaims(uid, active ? { role } : null);
  await auth.updateUser(uid, { disabled: !active });
  await auth.revokeRefreshTokens(uid);
  const st = (await db.ref('users/' + uid).get()).val() || {};
  await db.ref('users/' + uid).update({ email: u.email || '', name: st.name || u.displayName || u.email || '', role, status });
  await audit(active ? 'Benutzer freigeschaltet' : 'Benutzer gesperrt', u.email + ' → ' + role);
}

const routes = {
  '/api/users': () => list(),
  '/api/role': async d => { await setRole(d.uid, d.role, d.status); return { ok: 1 }; },
  '/api/perms': async d => {
    await db.ref('userPermissions/' + d.uid).set(d.perms && Object.keys(d.perms).length ? d.perms : null);
    await audit('Rechte geändert', d.uid); return { ok: 1 };
  },
  '/api/create': async d => {
    if (!d.email || !d.password || d.password.length < 8) throw new Error('E-Mail und Passwort (mindestens 8 Zeichen) angeben.');
    const u = await auth.createUser({ email: d.email, password: d.password, displayName: d.name || d.email });
    await setRole(u.uid, d.role, 'active');
    await audit('Benutzer angelegt', d.email); return { uid: u.uid };
  },
  '/api/reset': async d => ({ link: await auth.generatePasswordResetLink(d.email) }),
  '/api/delete': async d => {
    const u = await auth.getUser(d.uid);
    await auth.deleteUser(d.uid);
    await db.ref('users/' + d.uid).remove(); await db.ref('userPermissions/' + d.uid).remove();
    await audit('Benutzer gelöscht', u.email); return { ok: 1 };
  }
};

http.createServer(async (req, res) => {
  const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  try {
    const host = req.headers.host || '';   // Schutz gegen fremde Webseiten (DNS-Rebinding / CSRF)
    if (host !== `localhost:${PORT}` && host !== `127.0.0.1:${PORT}`) { res.writeHead(403); return res.end('Forbidden'); }
    if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(__dirname, 'index.html'))); }
    if (req.method !== 'POST' || req.headers['x-ve'] !== '1' || !routes[req.url]) { res.writeHead(403); return res.end('Forbidden'); }
    let body = ''; for await (const c of req) body += c;
    json(await routes[req.url](body ? JSON.parse(body) : {}));
  } catch (e) { json({ error: e.message }, 500); }
}).listen(PORT, '127.0.0.1', () => console.log(`VE-Log Admin-Tool läuft: http://localhost:${PORT}  (Beenden mit Strg+C)`));
