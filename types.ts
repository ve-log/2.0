export type SystemRole = 'superadmin' | 'admin' | 'employee' | 'guest'
export type Department = 'Werkstatt' | 'Büro' | 'Lagerplatzverwaltung' | 'Sonstige'
export type Permission =
  | 'machines.view' | 'machines.create' | 'machines.edit' | 'machines.archive'
  | 'rentals.view' | 'rentals.issue' | 'rentals.return'
  | 'workshop.view' | 'workshop.manage'
  | 'yard.view' | 'yard.manage'
  | 'documents.view' | 'documents.upload' | 'documents.delete'
  | 'users.view' | 'users.manage' | 'reports.view' | 'reports.export'
export interface UserProfile {
  uid: string
  username: string
  displayName: string
  department: Department
  jobTitle: string
  role: SystemRole
  active: boolean
  permissions: Permission[]
}
export interface Machine {
  id: string
  inventoryNumber: string
  name: string
  manufacturer: string
  model: string
  serialNumber: string
  status: 'available' | 'rented' | 'workshop' | 'archived'
  createdAt: string
}
export const roleNames: Record<SystemRole, string> = {
  superadmin: 'Superadmin', admin: 'Admin', employee: 'Mitarbeiter', guest: 'Gast'
}