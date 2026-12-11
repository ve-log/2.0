# VE-Log 2.0 – technischer Start

Dies ist das **erste Entwicklungsgrundgerüst** der neuen VE-Log-Webanwendung. Es enthält eine moderne Login-/Dashboard-Oberfläche, Datenmodelle, Firebase-Anbindung als Konfigurationsbasis sowie erste Firestore-/Storage-Regeln und Cloud Functions für Benutzeranlage.

## Wichtig
- Die Login-Seite ist aktuell eine **Design-Vorschau**. Das Formular meldet noch nicht echt an.
- Noch keine produktive Nutzung und keine echten Kundendaten eintragen.
- Vor dem Livebetrieb müssen Firebase-Projekt, Authentifizierung, Custom Claims, Regeln, Hosting, Tests, Backup und Datenschutz fertig eingerichtet und geprüft werden.
- Die Oberfläche zeigt einen Demo-Superadmin. Das ist kein echter Benutzer und kein echter Login.
- Die angehängten Regeln allein erzeugen keine Rollen. Der erste Superadmin muss kontrolliert serverseitig eingerichtet werden.

## Voraussetzungen
- Node.js 20 oder neuer
- Firebase-Projekt
- Firebase Authentication: E-Mail/Passwort aktivieren (Benutzername wird als Profilname geführt; Auth-E-Mail bleibt internes Anmeldeattribut)
- Firestore und Firebase Storage aktivieren
- Firebase CLI installieren und anmelden

## Lokal starten
1. `npm install`
2. `.env.example` nach `.env` kopieren und Firebase-Webkonfiguration eintragen.
3. `npm run dev`

## Firebase Functions
1. `cd functions`
2. `npm install`
3. `npm run build`
4. Functions mit Firebase CLI deployen, nachdem das Projekt korrekt eingerichtet wurde.

## Sicherheitsarchitektur
- Systemrolle und Berechtigungen müssen als Firebase Custom Claims serverseitig gesetzt werden.
- Nie zulassen, dass ein Client seine eigene Rolle oder Rechte ändern kann.
- Nur Admin/Superadmin dürfen Maschinen-Stammdaten anlegen/bearbeiten/löschen; zusätzlich serverseitige Regeln bzw. Functions verwenden.
- Admin darf keinen Superadmin erstellen oder dessen Konto sperren.
- Produktionsreif fehlen u.a. vollständiger Auth-Flow, Passwort-Reset, Audit-Log, fein abgestimmte Berechtigungsprüfung, Tests und sichere Erst-Superadmin-Provisionierung.

## Fahrzeugakte / Dokumente
Geplantes Speicherlayout:
`machines/{machineId}/01_Fahrzeugdaten/...`
`machines/{machineId}/02_TUEV/...`
`machines/{machineId}/03_UVV/...`
`machines/{machineId}/04_Bescheinigungen/...`
`machines/{machineId}/05_Bilder/...`
`machines/{machineId}/06_Vermietungen/{rentalId}_{YYYY-MM-DD}/Ausgabe/...`
`machines/{machineId}/06_Vermietungen/{rentalId}_{YYYY-MM-DD}/Ruecknahme/...`
`machines/{machineId}/07_Wartung_Reparaturen/...`
`machines/{machineId}/08_Sonstige_Dokumente/...`

Die tatsächlichen Dateien liegen im Storage; Metadaten und Zuordnungen liegen in Firestore. Dadurch lässt sich später ein SQL-Server-Backend mit separatem Dateispeicher anbinden, ohne die fachliche Struktur zu ändern.

## Nächste Entwicklungsphasen
1. Firebase-Projekt und echte Authentifizierung + kontrollierte Superadmin-Ersteinrichtung.
2. Benutzerverwaltung mit Rollen, Titeln und granularen Rechten.
3. Maschinen-Stammdaten + automatische Fahrzeugakte.
4. Dokumentenupload, Suchfunktion und Vermietungsordner.
5. Ausgabe/Rücknahme, Fotos, Signatur, Zählerstände.
6. Offline-PWA und Synchronisierung.
7. SQL-Server-Migrationsadapter und Serverbetrieb im Firmennetz.
