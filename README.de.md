# Raumplaner

Freier **2D-/3D-Raumplaner** für den Browser. Zeichne Räume, setze Türen und Fenster, stelle Möbel. Gebaut fürs Handy (zuerst Android), läuft auch am Desktop. Deutsch und Englisch. Kein Konto nötig.

[English README](README.md) · [Vergleich mit anderen Planern](docs/COMPARISON.md)

## Funktionen

- Räume als Rechteck oder als Polygon; Wandlängen in Zentimetern
- Türen und Fenster auf Wänden (Breite, Höhe, Brüstung)
- Mehrere Räume auf einem Wohnungsgrundriss
- Wechsel zwischen 2D-Plan und 3D-Ansicht
- Möbelkatalog mit Kategorien und einfachen parametrischen Modellen
- Ziehen, drehen, skalieren mit Raster, Wand-Einrasten und Kollisionshinweis
- Live-Maße und Abstände zu Wänden; Messwerkzeug und Maßstab
- Rückgängig / Wiederholen
- Speichern und Laden als JSON, automatisches Speichern im Browser
- Grundriss als PNG exportieren; Teilen per URL (oder JSON, wenn der Link zu lang wird)
- Installierbare PWA (Manifest + Service Worker), auch offline
- Deutsch und Englisch
- Hilfe und Einstiegshilfe
- Beispielplan: anonymisierter **Beispielraum** (Raum plus Flur)

## Screenshots

![2D-Plan, Desktop](docs/screenshots/desktop-2d.png)
![3D-Ansicht, Desktop](docs/screenshots/desktop-3d.png)
![2D-Plan am Handy](docs/screenshots/mobile-portrait-2d.png)
![Bearbeiten am Handy](docs/screenshots/mobile-portrait-edit.png)

Weitere Bilder: [docs/screenshots](docs/screenshots).

## Gehostete App (als App aufs Handy)

Der Planer ist als **installierbare PWA** auf Cloudflare gedacht (ein Worker namens `raumplaner`, statische Dateien, kostenlose `*.workers.dev`-Adresse — ohne weitere Domain oder DNS-Änderungen).

- Quellcode: [github.com/Cahja90/raumplaner](https://github.com/Cahja90/raumplaner)
- Live-Seite: [https://raumplaner.cahja90.workers.dev](https://raumplaner.cahja90.workers.dev)

Auf dem Handy die Live-Seite in **Chrome** (Android) oder **Safari** (iOS) öffnen. Dann:

- Android / Chrome: Menü → **App installieren** bzw. **Zum Startbildschirm hinzufügen**
- iOS / Safari: Teilen → **Zum Home-Bildschirm**

Nach dem ersten Besuch funktioniert die App auch offline. Cloudflare liefert HTTPS, das die PWA braucht.

### Auf Cloudflare veröffentlichen (nur dieses Projekt)

```bash
npm install
npm run deploy
```

Damit wird `dist/` gebaut und **nur** der Worker namens `raumplaner` veröffentlicht. Andere Worker, Pages-Projekte, Domains, DNS-Einträge oder Routen bleiben unberührt.

Die GitHub Action auf `main` führt die Tests aus und veröffentlicht denselben Worker. In diesem Repository diese Secrets setzen (nicht in anderen Repos):

- `CLOUDFLARE_API_TOKEN` — Token mit Recht, Worker zu bearbeiten
- `CLOUDFLARE_ACCOUNT_ID` — deine Account-ID

## Lokal ausprobieren

```bash
npm install
npm run dev
```

Dann [http://localhost:5173/?demo=beispielraum](http://localhost:5173/?demo=beispielraum) öffnen.

Produktionsversion:

```bash
npm run build
npm run preview
```

Die Vorschau läuft standardmäßig unter [http://localhost:4173/](http://localhost:4173/).

### Eine einzige HTML-Datei (zum Kopieren aufs Handy)

```bash
npm run build:standalone
```

Die Datei liegt unter `standalone/index.html` (eine einzige Datei, kein `type=module`). Aufs Handy kopieren und **in Chrome öffnen** — nicht in der In-App-Vorschau von Chat oder Dateien (dort erscheint oft nur ein schwarzer Bildschirm). `file://` funktioniert. Wenn der Speicher blockiert ist (manche `content://`-Ansichten), läuft der Planer trotzdem; zum Behalten die JSON-Datei speichern. Autosave und PWA brauchen http(s).

### Selbst hosten

Der Ordner `dist/` enthält nur statische Dateien (Standard `base: './'`). Du kannst ihn auf jeden statischen Webspace legen (nginx, GitHub Pages, Netlify, Caddy, …). Für eine installierbare PWA ist HTTPS nötig. Der offizielle Host ist der Cloudflare-Worker oben (`npm run deploy` oder die GitHub Action).

## Bedienung

1. **Ansehen**: 2D verschieben (ein Finger) bzw. 3D-Kamera drehen. Zoomen mit zwei Fingern oder dem Mausrad.
2. **Bearbeiten**: Die Kamera bleibt stehen, Möbel lassen sich ziehen. Am Kreis drehen, an den Ecken skalieren.
3. **Rechteck-Raum**: zwei Ecken tippen. **Raum zeichnen**: Punkte setzen und das Polygon schließen.
4. **Tür** oder **Fenster** wählen, dann eine Wand antippen. Eine Wand auswählen, um die Länge in cm zu ändern.
5. Im Katalog eine Kategorie öffnen und ein Möbelstück in den ausgewählten (oder ersten) Raum setzen.
6. Mit **Messen** zwei Punkte setzen und optional die echte Länge angeben — der ganze Plan wird skaliert.
7. Menü: neuer Plan, Beispiel laden, JSON speichern/laden, PNG exportieren, Link teilen, Sprache, Raster / Maße / Einrasten.

Tastatur (Desktop): Strg+Z / Strg+Y, Entfernen, R (90° drehen), Strg+D (duplizieren), Pfeiltasten, Esc zum Abbrechen.

## Entwicklung

```bash
npm test          # Unit-Tests (Vitest), inkl. Hosting-/PWA-Prüfungen
npm run lint      # ESLint
npm run format    # Prettier
npm run build     # Typecheck + Vite-Build
npm run deploy    # nur den Worker raumplaner veröffentlichen
```

Technik: Vite, TypeScript, three.js, normales DOM. Im Plan gelten Zentimeter, in der 3D-Ansicht Meter.

## Lizenz

[MIT](LICENSE). Copyright (c) 2026 **Cahja90**.

## Mitmachen

Siehe [CONTRIBUTING.md](CONTRIBUTING.md).
