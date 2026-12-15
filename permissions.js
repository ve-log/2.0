export const isAdmin = (s) => s?.role === 'admin' || s?.role === 'superadmin';
export const isSuperadmin = (s) => s?.role === 'superadmin';
/** Spiegelt `can()` aus firestore.rules – die Regeln bleiben die eigentliche Absicherung. */
export function can(s, permission) {
    if (!s)
        return false;
    if (isAdmin(s))
        return true;
    return s.role === 'employee' && s.permissions.includes(permission);
}
