# Bibliothek TEST

Lokale App für die Heimbibliothek: Bücher per ISBN oder Foto erfassen, Räume, Regale und Fächer verwalten, Gelesenes eintragen, Backups erstellen.

- Alle Daten liegen in IndexedDB (`bibliothek-test`) auf dem Gerät. Es gibt keinen Server.
- An die Deutsche Nationalbibliothek und Open Library gehen nur ISBN oder Suchwörter.
- Fotos von Räumen, Schränken und Fächern liegen am Ort (`fotos` mit Datum und Lage der Namen), siehe `js/orte.js`.
- Beim Veröffentlichen `VERSION` in `sw.js` und `APP_VERSION` in `js/app.js` gemeinsam erhöhen.
- `vendor/tesseract`: Tesseract.js, Apache-2.0. Strichcode-Leser zxing über barcode-detector 3.2.6 (MIT) von jsdelivr.
