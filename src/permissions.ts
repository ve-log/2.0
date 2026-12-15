import type { SystemRole } from './types'

export interface Session {
  uid: string
  username: string
  displayName: string
  contactEmail: string
  department: string
  jobTitle: string
  role: SystemRole
  permissions: string[]
  demo?: boolean
}

export const isAdmin = (s: Session | null) => s?.role === 'admin' || s?.role === 'superadmin'
export const isSuperadmin = (s: Session | null) => s?.role === 'superadmin'

/** Spiegelt `can()` aus firestore.rules – die Regeln bleiben die eigentliche Absicherung. */
export function can(s: Session | null, permission: string): boolean {
  if (!s) return false
  if (isAdmin(s)) return true
  return s.role === 'employee' && s.permissions.includes(permission)
}
