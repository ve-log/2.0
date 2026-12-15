// Benutzername -> interne Auth-Adresse. Muss zu functions/src/index.ts passen.
const EMAIL_DOMAIN = 've-log.local';
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;
export const normalizeUsername = (v) => v.trim().toLowerCase();
export const usernameToEmail = (v) => `${normalizeUsername(v)}@${EMAIL_DOMAIN}`;
/** Zufälliges, gut tippbares Passwort (ohne verwechselbare Zeichen). */
export function generatePassword(length = 14) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = crypto.getRandomValues(new Uint32Array(length));
    return Array.from(bytes, b => chars[b % chars.length]).join('');
}
export function formatDate(ts) {
    if (!ts)
        return '–';
    return ts.toDate().toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
}
