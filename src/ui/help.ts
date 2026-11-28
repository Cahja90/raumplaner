import type { Lang } from '../model/store';

const de = [
  'Ansehen: In der 2D-Ansicht mit einem Finger verschieben, mit zwei Fingern zoomen. In 3D dreht ein Finger die Kamera.',
  'Bearbeiten: Die Kamera bleibt stehen. Möbel antippen und ziehen, am Kreis drehen, an den Ecken skalieren. Einrasten und Maße helfen beim genauen Platzieren.',
  'Räume: „Rechteck-Raum“ — zwei Ecken tippen. „Raum zeichnen“ — Punkte setzen und das Polygon schließen. Wandlängen kannst du in Zentimetern ändern.',
  'Türen und Fenster sitzen auf Wänden. Tippe die Wand, nachdem du das Werkzeug gewählt hast.',
  'Mehrere Räume ergeben einen Wohnungsgrundriss. Wechsle jederzeit zwischen 2D-Plan und 3D-Ansicht.',
  'Speichern legt eine JSON-Datei ab; Automatisch speichern sichert im Browser. Du kannst einen Link teilen oder den Grundriss als PNG exportieren.',
  'Zum Installieren im Browser „Zum Startbildschirm“ nutzen. Die App funktioniert danach auch offline.',
];

const en = [
  'View: in 2D, pan with one finger and pinch to zoom. In 3D, one finger orbits the camera.',
  'Edit: the camera stays put. Tap and drag furniture, use the circle to rotate and the corners to resize. Snap and dimensions help you place items precisely.',
  'Rooms: “Rectangle room” — tap two corners. “Draw room” — tap points and close the polygon. You can edit wall lengths in centimetres.',
  'Doors and windows sit on walls. Choose the tool, then tap a wall.',
  'Several rooms make an apartment floor plan. Switch between the 2D plan and the 3D view at any time.',
  'Save downloads a JSON file; autosave keeps a copy in the browser. You can share a link or export the plan as a PNG.',
  'Use “Add to Home Screen” in the browser to install it. After that it also works offline.',
];

export function helpItems(lang: Lang): string[] {
  return lang === 'de' ? de : en;
}
