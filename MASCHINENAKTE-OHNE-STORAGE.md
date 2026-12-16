# VE-LOG – Maschinenakte ohne Firebase Storage

## Änderungen in dieser Projektversion

- Maschinen-Dokumente (PDF/JPEG/PNG/WebP) werden als Data-URL direkt im Firestore-Dokument `machineFiles` gespeichert.
- Upload und Ersetzen sind auf 512 KiB Originaldateigröße begrenzt.
- Dokument-Metadaten bleiben mit der Maschinen-ID verknüpft.
- Prüf-/Ausstellungsdatum und nächster Prüftermin werden gespeichert.
- Interne/öffentliche Freigabe über `isPublic` bleibt erhalten.
- Die QR-Maschinenseite öffnet freigegebene Dokumente direkt aus `dataUrl`.
- Löschen bleibt an `documents.delete` gebunden.
- Firebase Storage wird nur initialisiert, wenn `VITE_FIREBASE_STORAGE_BUCKET` gesetzt ist.
- Deploy-Skript veröffentlicht keine Storage-Regeln.

## Wichtig: bestehende Vermietungsfotos

Die bisherige Fotodokumentation für Übergabe/Rückgabe verwendet weiterhin Firebase Storage (`rentalPhotos`). Ohne Storage-Bucket funktionieren diese Foto-Uploads und das Anzeigen der dort gespeicherten Fotos nicht. Der Maschinenakten-Upload ist davon getrennt und benötigt keinen Storage-Bucket.

## Firebase-Konfiguration

- Für den Betrieb der Maschinenakte ohne Storage ist kein `VITE_FIREBASE_STORAGE_BUCKET` erforderlich.
- Firebase Authentication und Firestore müssen eingerichtet sein.
- Die Firestore-Regeln aus `firestore.rules` müssen vor dem Testen veröffentlicht werden.
- Die Regeln müssen mit den im Projekt tatsächlich verwendeten Custom Claims/Berechtigungen übereinstimmen.

## Größenhinweis

Base64 vergrößert Binärdateien um ungefähr ein Drittel. 512 KiB Originaldatei ergeben ungefähr 683 KiB Base64 plus Metadaten. Die Begrenzung ist deshalb bewusst niedrig. Für größere PDFs/Bilder später Firebase Storage oder einen eigenen Dateidienst ergänzen.

## Build / Bereitstellung

```bash
npm ci
npm run build
npm run deploy
```

Vor dem produktiven Einsatz die Firestore-Regeln mit dem Firebase Emulator bzw. Rules Playground testen und eine Sicherung der bestehenden Daten erstellen.
