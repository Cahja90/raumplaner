# Comparison with other room planners

Research date: 31 December 2026. Feature claims are from public product pages and documentation and can change with pricing plans.

The core use case for this project is: **plan a room and move furniture on a phone**, Android first, also on a desktop, without creating an account.

| Product | Rooms / walls | Doors / windows | Furniture catalog | 2D / 3D | Snap + dimensions | Undo | Export / share | Multiple rooms | Mobile drawing | AR / scan | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Raumplaner (this project)** | Wizard, templates, rectangle + polygon, drag walls, lengths in cm, area in m² | Place on walls, slide, flip swing, editable size / sill | Catalog with search, bath items, custom sizes | 2D plan, 3D and walkthrough | Grid snap, flush-to-wall, live distances, measure + scale | Undo / redo | JSON, local plans, PNG, PDF, URL hash share, PWA offline | Yes, apartment floor plan | Android-first touch, big controls | No | MIT, no account, DE + EN |
| [Sweet Home 3D](http://www.sweethome3d.com/) | Strong wall / room editor | Yes | Large library, community models | 2D + 3D | Excellent snap and dimensions | Yes | SH3D, SVG, PNG, PDF, OBJ | Yes | Official mobile apps are paid; online version needs an account to save | No official room scan | Best free **desktop** planner (GPL). Web is secondary. |
| [Planner 5D](https://planner5d.com/) | Yes | Yes | Very large (partly paid) | 2D + 3D | Yes | Yes | Images, 4K / CAD on paid plans, share / collab | Yes | Good iOS / Android apps | iPhone room scan, AI features | Polished, freemium. |
| [Floorplanner](https://floorplanner.com/) | Yes | Yes | 150k+ items | 2D + 3D | Yes | Yes | Exports often use credits; team features | Yes | Browser first; iPhone LiDAR app | LiDAR (Apple) | Strong in browser, commercial. |
| [RoomSketcher](https://www.roomsketcher.com/) | Yes | Yes | Large | 2D + 3D | Yes | Yes | Credit-based exports, AI convert | Yes | Tablet-oriented; phone drawing is limited | Some capture / AI | Better on larger screens. |
| [Homestyler](https://www.homestyler.com/) | Yes | Yes | Large brand catalog | 2D + 3D + renders | Yes | Yes | Cloud projects, render export | Yes | Mobile more for viewing / upload | Limited | Strong styling and photoreal renders. |
| [IKEA Kreativ](https://www.ikea.com/) / Home Planner | Yes, within the IKEA flow | Yes | IKEA-only | 2D + 3D | Yes | Yes | Share an IKEA plan | Yes | Mobile apps; Kreativ is strongest on Apple LiDAR | LiDAR on supported Apple devices | Free, but catalog is IKEA only. |
| [Roomle](https://www.roomle.com/) | Configurators / rooms | Yes (context-dependent) | Partner / retail catalogs | 3D, some 2D | Yes | Varies | Embed, AR, retail share | Varies | Apps for viewing products | AR placement (esp. iOS) | Great for product AR, not a general apartment editor. |
| [magicplan](https://www.magicplan.app/) | From captured spaces | Yes | Trade-oriented | 2D + 3D | Yes, report-grade | Yes | PDF / estimates, exports | Yes | Built around capture | AR / LiDAR; Android scan support is limited | Excellent for as-built capture, not a casual furniture sandbox. |
| [blueprint3d](https://github.com/furnishup/blueprint3d) and community TypeScript forks (often named blueprint3d-modern) | Wall drawing, snap | Yes | Catalog | 2D + 3D (three.js) | Snap drawing | Often missing or incomplete | JSON / IndexedDB in forks | Yes | Not Android-first | No | Closest open-source cousin. Unmaintained original; modern fork is Next.js / TS. |

## What commercial tools still do better

- Photoreal materials, huge manufacturer catalogs, and cloud collaboration (Planner 5D, Floorplanner, Homestyler).
- LiDAR / AR capture (IKEA Kreativ, magicplan, Floorplanner on iPhone).
- CAD / DWG / print-ready construction documents.
- Brand shopping and checkout (IKEA).

## Where Raumplaner aims to be as good (or better) for the core use case

- Draw a room on a phone, set wall lengths in cm, place doors and windows.
- Move, rotate and resize furniture with snap, collision hints and live distances.
- Switch 2D and 3D without an account.
- Undo / redo, measure and scale, save / load JSON, autosave, PNG export, share via URL.
- Installable PWA that works offline.
- German and English, MIT licence, can be self-hosted or run from a single HTML file.

## Open-source landscape

The well-known web ancestor is **blueprint3d** (MIT, largely unmaintained) and TypeScript forks such as **blueprint3d-modern**. They already offer 2D/3D, snap drawing and a catalog, but typically not a phone-first PWA, German as a first-class language, URL sharing, or a complete undo stack. Sweet Home 3D remains the reference **desktop** open-source planner; it is not a no-account Android web app.
