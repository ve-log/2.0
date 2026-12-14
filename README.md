# VE-Log Baumaschinenvermietung – GitHub-Uploadpaket

Dieses Repository ist für die Veröffentlichung der React-/Vite-App unter
**https://ve-log.github.io/2.0/** vorbereitet.

## Ordnerstruktur

```text
2.0/
├── .github/workflows/deploy.yml   # automatischer GitHub-Pages-Deploy
├── functions/                     # Firebase Cloud Functions
│   ├── src/index.ts
│   ├── scripts/create-superadmin.mjs
│   ├── package.json
│   └── package-lock.json
├── public/                        # öffentliche Dateien (Logo usw.)
├── src/                           # React-Anwendung
│   ├── main.tsx
│   ├── App.tsx
│   ├── pages/
│   ├── components/
│   └── ...
├── index.html
├── package.json
├── package-lock.json
├── vite.config.ts
├── firebase.json
└── Firestore-/Storage-/Realtime-Database-Regeln
```

## 1. Dateien auf GitHub hochladen

1. ZIP-Datei auf dem PC vollständig entpacken.
2. Repository **https://github.com/ve-log/2.0** öffnen.
3. Im geklonten Repository die alten Projektdateien und Ordner entfernen. Den versteckten Ordner **`.git`** unbedingt behalten – er verbindet den Ordner mit deinem GitHub-Repository.
4. Den kompletten Inhalt dieses entpackten Pakets in den geklonten Repository-Ordner kopieren. Auch den Ordner **`.github`** übernehmen.
5. Änderungen auf dem Branch **`main`** speichern/committen und zu GitHub pushen.

Am zuverlässigsten geht das mit GitHub Desktop: Repository klonen, den geklonten Projektordner öffnen, alle bisherigen Projektdateien außer **`.git`** entfernen, anschließend den kompletten Inhalt dieses Pakets hineinkopieren und in GitHub Desktop committen und pushen. Dadurch bleiben keine alten, falsch platzierten Dateien zurück.

## 2. GitHub Pages aktivieren

Im Repository auf GitHub:

1. **Settings → Pages** öffnen.
2. Unter **Build and deployment → Source** die Option **GitHub Actions** auswählen.
3. Den Branch `main` verwenden.

Bei jedem Push auf `main` startet danach automatisch der Workflow unter `.github/workflows/deploy.yml`.

## 3. Firebase-Werte als GitHub-Secrets hinterlegen

Vor dem erfolgreichen Pages-Build müssen diese sechs Werte in GitHub eingetragen werden:

Repository → **Settings → Secrets and variables → Actions → New repository secret**.

| Secret-Name | Wert aus Firebase Console |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |

Die Konfiguration muss zur Firebase-Web-App des Projekts `baumaschinenvermietung-fcd94` gehören. Die Functions-Region ist bereits auf `europe-west3` eingestellt.

Der Workflow bricht mit einer verständlichen Fehlermeldung ab, wenn einer dieser Werte fehlt. So wird nicht versehentlich eine nicht konfigurierte Website veröffentlicht.

## 4. Ergebnis prüfen

Nach dem Upload GitHub → **Actions** öffnen. Der Workflow **„VE-Log auf GitHub Pages veröffentlichen“** muss grün abgeschlossen sein.

Danach lautet die Projektadresse:

**https://ve-log.github.io/2.0/**

Die Adresse `https://ve-log.github.io/` ist die separate Hauptseite der Organisation und muss für dieses Repository nicht funktionieren.

## 5. Lokal unter Windows testen (optional)

PowerShell im entpackten Projekt-Hauptordner öffnen:

```powershell
npm ci
Copy-Item .env.example .env
```

Anschließend die sechs Firebase-Werte in `.env` eintragen und starten:

```powershell
npm run dev
```

## 6. Firebase Cloud Functions separat bereitstellen

GitHub Pages veröffentlicht nur die Website. Die Benutzerverwaltung benötigt zusätzlich die Firebase Cloud Functions.

```powershell
cd functions
npm ci
npm run build
cd ..
firebase login
firebase use baumaschinenvermietung-fcd94
firebase deploy --only functions
```

Für die Functions muss im Firebase-Projekt die Abrechnung (Blaze) aktiviert sein. Die Functions verwenden `europe-west3`.

## 7. Daten und Sicherheit

- Die React-Anwendung verwendet **Cloud Firestore** für Benutzerprofile und Anwendungsdaten.
- `database.rules.json` enthält zusätzlich die Realtime-Database-Regeln; sie ersetzen nicht `firestore.rules`.
- Benutzerprofile werden durch die Cloud Functions geschrieben; Client-Schreibzugriff auf `users/{uid}` ist gesperrt.
- Keine echte `.env`-Datei und keine Passwörter in GitHub hochladen. `.env` ist in `.gitignore` eingetragen.

## Hinweis zum Teststatus

Die Ordnerstruktur, Workflow-Datei und Lockdateien sind vorbereitet. Ein vollständiger Build wurde in dieser Umgebung nicht bestätigt. Nach dem Hochladen zeigt GitHub Actions den tatsächlichen Build-Status an. Bei einem Fehler bitte den roten Workflow öffnen und die Fehlermeldung aus dem Schritt „Firebase-Konfiguration prüfen und App bauen“ oder „Abhängigkeiten installieren“ senden.
