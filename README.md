# VE-Log 2.0

Baumaschinenverwaltung mit React + Vite + Firebase (Auth, Firestore, Storage, Cloud Functions).

## Was funktioniert
- Echter Login mit **Benutzername + Passwort** (intern wird `benutzername@ve-log.local` als Auth-Adresse genutzt, es werden keine Mails verschickt)
- Rollen: Superadmin, Admin, Mitarbeiter (mit Einzelrechten), Gast – als **Custom Claims**, serverseitig gesetzt
- Maschinen: anlegen, bearbeiten, suchen, filtern, archivieren (live aus Firestore)
- Benutzerverwaltung (nur Admin/Superadmin): anlegen, Rechte ändern, sperren, Passwort zurücksetzen
- Dashboard mit Live-Zahlen und Aktivitätsprotokoll
- Vermietungen / Werkstatt / Lagerplatz / Dokumente: Regeln sind fertig, die Oberflächen folgen als nächste Ausbaustufe

## Einrichtung (einmalig)

1. **Firebase-Projekt** in der Konsole anlegen. Aktivieren: Authentication (**E-Mail/Passwort**), Firestore, Storage.
   Für Cloud Functions ist der **Blaze-Tarif** nötig.
2. **Web-App** im Projekt registrieren, Konfiguration in `.env` eintragen (Vorlage `.env.example`).
3. `.firebaserc` öffnen und `DEINE-FIREBASE-PROJEKT-ID` ersetzen.
4. Abhängigkeiten installieren und deployen:
   ```bash
   npm install
   npm --prefix functions install
   npm install -g firebase-tools && firebase login
   firebase deploy --only firestore:rules,storage,functions
   ```
5. **Ersten Superadmin anlegen** (einmalig, lokal):
   ```bash
   gcloud auth application-default login
   cd functions
   GCLOUD_PROJECT=deine-projekt-id SUPERADMIN_PASSWORD='mindestens-10-zeichen' \
     node scripts/create-superadmin.mjs dein.benutzername "Dein Name"
   ```
6. App starten: `npm run dev` – oder live: `npm run deploy` (Hosting).

## Wichtige Hinweise
- Änderungen an Rollen/Rechten gelten erst nach neuer Anmeldung des Benutzers (Tokens werden dabei widerrufen).
- Admins dürfen nur Mitarbeiter und Gäste verwalten; Admins/Superadmins verwaltet nur ein Superadmin.
- Benutzerprofile (`users`), Audit-Log und Berichte können **nur** von Cloud Functions geschrieben werden.
- Functions laufen in `europe-west3` (Frankfurt) mit Node.js 22. Wird die Region geändert, müssen `functions/src/index.ts` und `VITE_FUNCTIONS_REGION` angepasst werden.
- Regeln vor dem Livebetrieb im Firebase-Emulator bzw. der Regel-Konsole („Regel-Playground“) testen.

## Speicherlayout Fahrzeugakte (Storage)
`machines/{machineId}/01_Fahrzeugdaten | 02_TUEV | 03_UVV | 04_Bescheinigungen | 05_Bilder | 06_Vermietungen/{rentalId}_{Datum}/Ausgabe|Ruecknahme | 07_Wartung_Reparaturen | 08_Sonstige_Dokumente`

Erlaubt: Bilder, PDF, Office, Text/CSV bis 50 MB.

## Veröffentlichen über GitHub Pages
1. **Ordner richtig hochladen:** Zip entpacken, im Repo „Add file → Upload files“, dann den **Inhalt des Ordners `ve-log-2`** (inkl. der Ordner `src`, `functions`, `.github`) per Drag & Drop ins Fenster ziehen – nicht die Zip-Datei selbst. Besser: GitHub Desktop oder `git push`. `package.json` muss danach direkt im Hauptordner des Repos liegen.
2. Repo → **Settings → Pages → Source: „GitHub Actions“**.
3. Repo → **Settings → Secrets and variables → Actions**: sechs Secrets anlegen (Namen wie in `.env.example`, Werte aus der Firebase-Webkonfiguration).
4. Firebase → Authentication → Einstellungen → **Autorisierte Domains**: `DEIN-NAME.github.io` hinzufügen.
5. Nach jedem Push baut GitHub die Seite automatisch (Reiter „Actions“). Adresse: `https://DEIN-NAME.github.io/REPO-NAME/`
