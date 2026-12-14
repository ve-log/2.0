# VE-Log Baumaschinenvermietung – Komplettpaket

Dieses Paket setzt die im Upload enthaltene React-/Vite-Version wieder in eine vollständige Projektstruktur.
Es enthält die Frontend-Quelldateien, Firebase-Cloud-Functions, Firestore-/Storage-Regeln,
die korrigierten Realtime-Database-Regeln und die ursprüngliche ZIP-Datei als Sicherung.

## Wichtig: Welche Datenbank verwendet die aktuelle React-App?
Die enthaltene React-App (`src/firebase.ts`, `src/auth.tsx`, `src/pages/Users.tsx`) verwendet
**Cloud Firestore** für Benutzerprofile und Anwendungsdaten. Die Datei `database.rules.json`
enthält zusätzlich deine korrigierten **Realtime Database**-Regeln. Diese Regeln greifen nur,
wenn ein Teil der Anwendung tatsächlich Realtime Database verwendet; sie ersetzen nicht
die Firestore-Regeln.

## 1. Voraussetzungen
- Node.js 22 (LTS)
- Firebase CLI
- Firebase-Projekt `baumaschinenvermietung-fcd94`
- Firebase Authentication: E-Mail/Passwort aktivieren
- Cloud Functions: Blaze-Tarif/Abrechnung aktivieren
- Firebase Console: Firestore Database und Storage einrichten

## 2. Firebase-Konfiguration
1. Kopiere `.env.example` nach `.env`.
2. Trage die Web-App-Werte aus Firebase Console → Projekteinstellungen → Deine Apps ein.
3. Prüfe, dass `VITE_FUNCTIONS_REGION=europe-west3` bleibt.
4. Prüfe `.firebaserc`, falls du ein anderes Firebase-Projekt verwenden willst.

## 3. Installation und lokaler Test (Windows PowerShell)
Im Projekt-Hauptordner:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Vor dem Start müssen die Werte in `.env` eingetragen sein.

## 4. Cloud Functions installieren und bereitstellen
In einem zweiten Terminal im Projekt-Hauptordner:

```powershell
cd functions
npm install
npm run build
cd ..
firebase login
firebase use baumaschinenvermietung-fcd94
firebase deploy --only functions
```

Die Functions exportieren `createUser`, `updateUser`, `setUserActive` und
`resetUserPassword`. Sie verwenden dieselbe Region `europe-west3`, die das Frontend aufruft.
Benutzeranlage, Profiländerung, Aktivierung/Sperrung und Passwort-Reset laufen serverseitig.
Die Funktion `requireAdmin` prüft die tatsächliche Rolle des Aufrufers beim Auth-Dienst.

## 5. Firestore-/Storage-Regeln und Website deployen
Zuerst Frontend bauen:

```powershell
npm run build
```

Dann die gesamte Firebase-Konfiguration deployen:

```powershell
firebase deploy
```

Achtung: `firebase deploy` veröffentlicht Website, Functions und die in `firebase.json`
eingetragenen Regeln. Nur ausführen, wenn die Firestore-, Storage- und RTDB-Regeln geprüft sind.
Für ausschließlich Functions: `firebase deploy --only functions`.

## 6. Ersten Superadmin anlegen
Wenn noch kein Superadmin existiert, in PowerShell mit Google Cloud CLI angemeldet sein:

```powershell
gcloud auth application-default login
cd functions
$env:GCLOUD_PROJECT="baumaschinenvermietung-fcd94"
$env:SUPERADMIN_PASSWORD="HIER_EIN_LANGES_SICHERES_PASSWORT"
node scripts/create-superadmin.mjs veadmin "VE-Log Superadmin"
```

Das Passwort wird nur als lokale Umgebungsvariable übergeben. Wähle ein eigenes starkes Passwort.
Danach App öffnen und mit Benutzername `veadmin` anmelden.

## 7. Benutzerliste / Rollen
- Superadmin und Admin dürfen Benutzerprofile lesen.
- Nur Cloud Functions schreiben Benutzerprofile.
- Admin darf Mitarbeiter/Gäste verwalten, aber keine Admin- oder Superadmin-Konten.
- Nur Superadmin darf Admin-/Superadmin-Rollen vergeben.
- Mitarbeiterrechte kommen aus Custom Claims.
- Benutzerprofile werden in Firestore unter `users/{uid}` gespeichert.

## 8. Realtime Database-Regeln
`database.rules.json` wurde so angepasst, dass Admin und Superadmin die gesamte
`/users`-Liste lesen können. Clientseitiges Schreiben in `/users/{uid}` bleibt gesperrt.
Die aktuelle React-App verwendet jedoch Firestore; die aktive Benutzerliste liest daher
Firestore und wird durch `firestore.rules` geschützt.

## 9. Originaldateien
Die ursprüngliche hochgeladene Datei liegt unverändert unter `original-upload/2.0-main-original.zip`.
