# Raumplaner

Freier **2D-/3D-Raumplaner** für den Browser. Du kannst jetzt selbst Räume nach deinem Bedarf planen: Maße eingeben, Türen und Fenster setzen, Boden und Wandfarbe wählen und Möbel stellen. Gebaut fürs Handy (zuerst Android), läuft auch am Desktop. Deutsch und Englisch. Kein Konto nötig.

[English README](README.md) · [Vergleich mit anderen Planern](docs/COMPARISON.md)

## Funktionen

- Raum nach Maß: Breite, Tiefe, Höhe, Tür, Fenster, Wandfarbe und Bodenbelag
- Vorlagen für Wohnzimmer, Schlafzimmer, Küche, Bad, Büro, Kinderzimmer und eine kleine Wohnung
- Räume als Rechteck oder als Polygon; Wände und Ecken ziehen, Wandlängen in Zentimetern
- Fläche jedes Raums und Gesamtfläche in m²
- Türen und Fenster auf Wänden, entlang der Wand schieben, Türanschlag wechseln
- Mehrere Räume auf einem Wohnungsgrundriss
- Wechsel zwischen 2D-Plan, 3D-Ansicht und Rundgang
- Möbelkatalog mit Suche, Bad-Objekten und eigenem Möbel in freien Maßen
- Ziehen, drehen, spiegeln, skalieren mit Raster, Wand-Einrasten und Kollisionshinweis
- Live-Maße und Abstände zu Wänden; Messwerkzeug und Maßstab
- Rückgängig / Wiederholen
- Mehrere Pläne bleiben im Browser; JSON speichern und laden
- Grundriss als PNG oder PDF; Teilen per Link
- Installierbare PWA (Manifest + Service Worker), auch offline
- Deutsch und Englisch
- Hilfe und Einstiegshilfe
- Beispielplan: anonymisierter **Beispielraum** (Raum plus Flur)

Die Bedienung orientiert sich an gängigen Planern wie IKEA Kreativ, Planner 5D, Floorplanner und RoomSketcher: erst den Raum festlegen, dann einrichten, Maße und Fläche immer sichtbar, Katalog und Eigenschaften in einer Leiste, die am Handy mit dem Daumen erreichbar bleibt.

## Screenshots

![2D-Plan, Desktop](docs/screenshots/desktop-2d.png)
![3D-Ansicht, Desktop](docs/screenshots/desktop-3d.png)
![Startbildschirm am Handy](docs/screenshots/mobile-start.png)
![2D-Plan am Handy](docs/screenshots/mobile-portrait-2d.png)
![Katalog am Handy](docs/screenshots/mobile-portrait-edit.png)
![Rundgang am Handy](docs/screenshots/mobile-portrait-3d.png)

Weitere Bilder: [docs/screenshots](docs/screenshots).

## Auf dem Handy installieren

Der Planer ist als **installierbare PWA** auf Cloudflare gedacht (ein Worker namens `raumplaner`, statische Dateien, kostenlose `*.workers.dev`-Adresse — ohne weitere Domain oder DNS-Änderungen).

- Quellcode: [github.com/Cahja90/raumplaner](https://github.com/Cahja90/raumplaner)

Auf dem Android-Handy die Seite in **Chrome** öffnen. Dann:

- Menü → **App installieren** bzw. **Zum Startbildschirm hinzufügen**
- Danach startet der Raumplaner wie eine App, auch offline nach dem ersten Besuch

iPhone / Safari: Teilen → **Zum Home-Bildschirm**.

Cloudflare liefert HTTPS, das die PWA braucht.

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

1. Beim Start **Raum nach Maß**, eine **Vorlage** oder den Beispielraum wählen.
2. **Ansehen**: 2D verschieben (ein Finger) bzw. 3D-Kamera drehen. Zoomen mit zwei Fingern, den Tasten +/− oder dem Mausrad.
3. **Bearbeiten**: Die Kamera bleibt stehen. Möbel ziehen, am Kreis drehen, an den Ecken skalieren. Lange drücken wechselt vom Ansehen ins Bearbeiten.
4. **Rechteck-Raum**: zwei Ecken tippen. **Raum zeichnen**: Punkte setzen und das Polygon schließen. Bei einem Rechteck die Wand ziehen, um die Größe zu ändern.
5. **Tür** oder **Fenster** wählen, dann eine Wand antippen. Die Öffnung lässt sich auf der Wand verschieben.
6. Im Katalog suchen oder eine Kategorie öffnen und ein Möbelstück setzen. **Eigenes Möbel** nimmt deine Maße.
7. Unter **Räume** Breite, Tiefe, Höhe, Wandfarbe und Bodenbelag ändern. Die Fläche steht in m².
8. In 3D **Rundgang**: ziehen zum Umschauen, Steuerkreuz zum Gehen.
9. Menü: Pläne behalten, JSON, PNG, PDF, Link teilen, Sprache, Raster / Maße / Einrasten.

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
