# Raumplaner

Open-source **2D / 3D room planner** for the web. You can design rooms to your own needs: set the size, add doors and windows, choose floor and wall colours, and place furniture. It is built for phones (Android first) and also works on a desktop. German and English. No account required.

[Deutsch](README.de.md) · [Feature comparison](docs/COMPARISON.md)

## Features

- Room wizard: width, depth, height, door, window, wall colour and floor covering
- Templates for living room, bedroom, kitchen, bath, office, children's room and a small flat
- Create rooms as a rectangle or as a custom wall polygon; drag walls and corners; edit lengths in centimetres
- Room area and total area in m²
- Place doors and windows on walls, slide them along the wall, flip the door swing
- Several rooms on one apartment floor plan
- Toggle between a 2D plan, a 3D view and a walkthrough
- Furniture catalog with search, bathroom items and custom furniture in your own sizes
- Drag, rotate, mirror and resize with grid snap, flush-to-wall snap and collision hints
- Live dimensions and distances to walls; measure tool and scale
- Undo / redo
- Several plans stay in the browser; save and load JSON
- Export a PNG or PDF of the plan; share via URL (or JSON if the link gets too long)
- Installable PWA (manifest + service worker), works offline
- German and English
- Help and first-run onboarding
- Sample plan: anonymized **Beispielraum** (a room plus a hallway)

## Screenshots

![2D plan, desktop](docs/screenshots/desktop-2d.png)
![3D view, desktop](docs/screenshots/desktop-3d.png)
![Start screen on a phone](docs/screenshots/mobile-start.png)
![2D plan on a phone](docs/screenshots/mobile-portrait-2d.png)
![Edit mode on a phone](docs/screenshots/mobile-portrait-edit.png)
![Walkthrough on a phone](docs/screenshots/mobile-portrait-3d.png)

More images: [docs/screenshots](docs/screenshots).

## Install on your phone

The planner is meant to be used as an **installable PWA** on Cloudflare (a Worker named `raumplaner`, static assets, free `*.workers.dev` URL — no extra domain or DNS changes).

- Source: [github.com/Cahja90/raumplaner](https://github.com/Cahja90/raumplaner)

On your phone, open your deployed site in **Chrome** (Android) or **Safari** (iOS). Then:

- Android / Chrome: menu → **Install app** or **Add to Home screen**
- iOS / Safari: Share → **Add to Home Screen**

After the first visit the app works offline. Cloudflare serves it over HTTPS, which the PWA needs.

### Deploy to Cloudflare (this project only)

```bash
npm install
npm run deploy
```

This builds `dist/` and deploys **only** the Worker named `raumplaner`. It does not change other Workers, Pages projects, domains, DNS records, or routes.

CI (GitHub Actions on `main`) runs the tests, then deploys the same Worker. Add these repository secrets (never to other repos):

- `CLOUDFLARE_API_TOKEN` — a token that can edit Workers
- `CLOUDFLARE_ACCOUNT_ID` — your account ID

## Try it locally

```bash
npm install
npm run dev
```

Then open [http://localhost:5173/?demo=beispielraum](http://localhost:5173/?demo=beispielraum).

Production build of the web app:

```bash
npm run build
npm run preview
```

The preview server defaults to [http://localhost:4173/](http://localhost:4173/).

### Single-file build (easy to copy to a phone)

```bash
npm run build:standalone
```

This writes one self-contained HTML file to `standalone/index.html` (classic IIFE, no `type=module`, no extra files). Copy it to your phone and **open it in Chrome** (not in a chat or Files in-app preview — those often show a black screen). `file://` works. If storage is blocked (some `content://` viewers), the planner still runs; use Save to keep a JSON copy. Autosave and the PWA need http(s).

### Self-hosting

The contents of `dist/` are static files (default `base: './'`). Upload them to any static host (nginx, GitHub Pages, Netlify, Caddy, etc.). HTTPS is required for a fully installable PWA. The official host is the Cloudflare Worker described above (`npm run deploy` or the GitHub Action).

## Usage

1. **View** pans the 2D plan (one finger) or orbits the 3D camera. Pinch or use the mouse wheel to zoom.
2. **Edit** locks the camera so you can drag furniture. Use the circle handle to rotate and the corners to resize.
3. **Rectangle room**: tap two corners. **Draw room**: tap points, then close the polygon.
4. Choose **Door** or **Window**, then tap a wall. Select a wall to change its length in cm.
5. Open a catalog category and tap an item to drop it into the selected (or first) room.
6. **Measure** two points, then optionally set the real-world length to scale the whole plan.
7. Menu: new plan, load the sample, save / load JSON, export PNG, share a link, language, grid / dimensions / snap.

Keyboard (desktop): Ctrl+Z / Ctrl+Y or Shift+Ctrl+Z, Delete, R (rotate 90°), Ctrl+D (duplicate), arrow keys to nudge, Esc to cancel.

## Development

```bash
npm test          # unit tests (Vitest), including hosting/PWA config checks
npm run lint      # ESLint
npm run format    # Prettier
npm run build     # typecheck + Vite production build
npm run deploy    # build and publish the raumplaner Worker only
```

Stack: Vite, TypeScript, three.js, vanilla DOM. Plan units are centimetres. The 3D view converts them to metres.

## Licence

[MIT](LICENSE). Copyright (c) 2026 **Cahja90**.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
