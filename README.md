# VE-Log 2.0

## Aufbau
- public/index.html: die App (Login, Dashboard, alle Module)
- functions/: Cloud Functions (Konto-Anlage, Rollen, Benutzerliste, Audit-Protokoll)
- database.rules.json: Realtime-Database-Regeln
- functions/setSuperadmin.js: macht ein bestehendes Konto zum Superadmin (ohne Schlüsseldatei)

## Einrichtung
1. Firebase Console: Authentication → Anmeldemethode → E-Mail/Passwort aktivieren.
2. Firebase Console: Tarif auf Blaze stellen (Cloud Functions brauchen ihn).
3. functions/.env.example nach functions/.env kopieren und SUPERADMIN_EMAIL eintragen.
4. Terminal im Projektordner:
     npm install -g firebase-tools
     firebase login
     cd functions && npm install && cd ..
     firebase deploy
   (deployt Regeln, Functions und die Webseite)
5. Bestehendes Konto zum Superadmin machen:
     gcloud auth application-default login
     cd functions && npm install && node setSuperadmin.js DEINE@MAIL.DE
6. In der App abmelden und neu anmelden.

## Rollen
superadmin, admin, employee (Mitarbeiter, Rechte unter userPermissions), guest.
