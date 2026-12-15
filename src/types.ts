import type { Timestamp } from 'firebase/firestore'

export type SystemRole = 'superadmin' | 'admin' | 'employee' | 'guest'
export type Department = 'Werkstatt' | 'Büro' | 'Lagerplatzverwaltung' | 'Sonstige'

// Muss mit functions/src/index.ts und den Regeln übereinstimmen.
export const PERMISSION_GROUPS: { title: string; items: { key: string; label: string }[] }[] = [
  { title: 'Maschinen', items: [
    { key: 'machines.view', label: 'Ansehen' }, { key: 'machines.create', label: 'Anlegen' },
    { key: 'machines.edit', label: 'Bearbeiten' }, { key: 'machines.archive', label: 'Archivieren' },
    { key: 'machines.notes', label: 'Notizen bearbeiten' }, { key: 'machines.checklist', label: 'Checklisten nutzen' } ] },
  { title: 'Vermietungen', items: [
    { key: 'rentals.view', label: 'Ansehen' }, { key: 'rentals.issue', label: 'Ausgabe' }, { key: 'rentals.return', label: 'Rücknahme' } ] },
  { title: 'Werkstatt', items: [{ key: 'workshop.view', label: 'Ansehen' }, { key: 'workshop.manage', label: 'Verwalten' }] },
  { title: 'Lagerplatz', items: [{ key: 'yard.view', label: 'Ansehen' }, { key: 'yard.manage', label: 'Verwalten' }] },
  { title: 'Dokumente', items: [
    { key: 'documents.view', label: 'Ansehen' }, { key: 'documents.upload', label: 'Hochladen' }, { key: 'documents.delete', label: 'Löschen' } ] },
  { title: 'Sonstiges', items: [
    { key: 'users.view', label: 'Benutzerliste sehen' }, { key: 'reports.view', label: 'Berichte sehen' },
    { key: 'reports.export', label: 'Berichte exportieren' }, { key: 'settings.view', label: 'Einstellungen sehen' } ] }
]

export const DEPARTMENTS: Department[] = ['Werkstatt', 'Büro', 'Lagerplatzverwaltung', 'Sonstige']

export type MachineStatus = 'available' | 'rented' | 'workshop' | 'archived'

export interface UserProfile {
  uid: string
  username: string
  displayName: string
  contactEmail?: string
  department: Department
  jobTitle: string
  role: SystemRole
  active: boolean
  permissions: string[]
}

export interface Machine {
  id: string
  inventoryNumber: string
  name: string
  manufacturer?: string
  model?: string
  serialNumber?: string
  status: MachineStatus
  createdAt?: Timestamp | null
}

export type RentalStatus = 'active' | 'returned'

export interface Rental {
  id: string
  machineId: string
  machineName: string
  inventoryNumber: string
  customerName: string
  customerPhone?: string
  startDate: string        // YYYY-MM-DD
  plannedEnd?: string      // YYYY-MM-DD
  note?: string
  status: RentalStatus
  createdAt?: Timestamp | null
  createdBy: string
  createdByName?: string
  returnedAt?: Timestamp | null
  returnedBy?: string
  returnedByName?: string
  // Übergabe-Protokoll
  contractNumber?: string
  customerNumber?: string
  contactPerson?: string
  customerAddress?: string
  site?: string            // Baustelle
  orderRef?: string
  serialNumber?: string
  hours?: string
  serviceDueHours?: string
  fuelFull?: string
  checks?: Record<string, string>
  accessories?: Record<string, string>
  preDamages?: string
  uploadToken?: string     // geheimer QR-Token für Übergabe-Fotos
  returnUploadToken?: string // eigener geheimer QR-Token für Rückgabe-Fotos
  returnedHours?: string
  returnedKilometers?: string
  returnedFuel?: string
  returnDamages?: string
}

export interface AuditLog {
  id: string
  action: string
  actorName: string
  summary: string
  createdAt?: Timestamp | null
}

export const roleNames: Record<SystemRole, string> = {
  superadmin: 'Superadmin', admin: 'Admin', employee: 'Mitarbeiter', guest: 'Gast'
}

export const statusNames: Record<MachineStatus, string> = {
  available: 'Verfügbar', rented: 'Vermietet', workshop: 'In der Werkstatt', archived: 'Archiviert'
}
