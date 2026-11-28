# Contributing

Thanks for helping improve Raumplaner.

## How to work on the code

1. Fork or clone the repository.
2. Install Node.js 22+ and run `npm install`.
3. Start the dev server with `npm run dev`.
4. Run `npm test`, `npm run lint`, and `npm run build` before you open a pull request.

Please keep changes focused. The planner should stay usable on a phone (Android Chrome first) and on a desktop browser.

## Language

User-visible strings live in `src/i18n/index.ts`. Add every new key in **German and English** in the same change.

## Privacy

Do not commit personal data: real names, emails, phone numbers, home photos, GPS traces, API tokens, or local filesystem paths. The bundled sample plan (`Beispielraum`) must stay anonymous.

## Code style

- TypeScript, ES modules, Vite.
- `npm run format` uses Prettier.
- Units in the plan are centimetres. In the 3D scene they are converted to metres.
- Prefer small, testable functions in `src/model/` for geometry and serialization.

## Pull requests

Describe what you changed and how you tested it (desktop and a 393×851 mobile viewport are a good minimum).
