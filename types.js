// Muss mit functions/src/index.ts und den Regeln übereinstimmen.
export const PERMISSION_GROUPS = [
    { title: 'Maschinen', items: [
            { key: 'machines.view', label: 'Ansehen' }, { key: 'machines.create', label: 'Anlegen' },
            { key: 'machines.edit', label: 'Bearbeiten' }, { key: 'machines.archive', label: 'Archivieren' },
            { key: 'machines.notes', label: 'Notizen bearbeiten' }, { key: 'machines.checklist', label: 'Checklisten nutzen' }
        ] },
    { title: 'Vermietungen', items: [
            { key: 'rentals.view', label: 'Ansehen' }, { key: 'rentals.issue', label: 'Ausgabe' }, { key: 'rentals.return', label: 'Rücknahme' }
        ] },
    { title: 'Werkstatt', items: [{ key: 'workshop.view', label: 'Ansehen' }, { key: 'workshop.manage', label: 'Verwalten' }] },
    { title: 'Lagerplatz', items: [{ key: 'yard.view', label: 'Ansehen' }, { key: 'yard.manage', label: 'Verwalten' }] },
    { title: 'Dokumente', items: [
            { key: 'documents.view', label: 'Ansehen' }, { key: 'documents.upload', label: 'Hochladen' }, { key: 'documents.delete', label: 'Löschen' }
        ] },
    { title: 'Sonstiges', items: [
            { key: 'users.view', label: 'Benutzerliste sehen' }, { key: 'reports.view', label: 'Berichte sehen' },
            { key: 'reports.export', label: 'Berichte exportieren' }, { key: 'settings.view', label: 'Einstellungen sehen' }
        ] }
];
export const DEPARTMENTS = ['Werkstatt', 'Büro', 'Lagerplatzverwaltung', 'Sonstige'];
export const roleNames = {
    superadmin: 'Superadmin', admin: 'Admin', employee: 'Mitarbeiter', guest: 'Gast'
};
export const statusNames = {
    available: 'Verfügbar', rented: 'Vermietet', workshop: 'In der Werkstatt', archived: 'Archiviert'
};
