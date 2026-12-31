import type { Lang } from '../model/store';

const de = [
  'Ansehen: In der 2D-Ansicht mit einem Finger verschieben, mit zwei Fingern zoomen. In 3D dreht ein Finger die Kamera.',
  'Bearbeiten: Die Kamera bleibt stehen. Möbel antippen und ziehen, am Kreis drehen, an den Ecken skalieren. Einrasten und Maße helfen beim genauen Platzieren.',
  'Räume: „Rechteck-Raum“ — zwei Ecken tippen. „Raum zeichnen“ — Punkte setzen und das Polygon schließen. Wandlängen kannst du in Zentimetern ändern.',
  'Türen und Fenster sitzen auf Wänden. Tippe die Wand, nachdem du das Werkzeug gewählt hast.',
  'Mehrere Räume ergeben einen Wohnungsgrundriss. Über „Räume“ wählst du einen Raum und änderst Breite, Tiefe, Höhe oder Wandlängen in cm.',
  'Fläche steht in m² am Raum. Wände eines Rechtecks lassen sich ziehen, Ecken ebenfalls. Türen und Fenster schiebst du auf der Wand.',
  'Vorlagen für Wohnen, Schlafen, Küche, Bad, Büro und eine kleine Wohnung helfen beim Start. Eigenes Möbel bekommt deine Maße.',
  'Speichern legt eine JSON-Datei ab; mehrere Pläne bleiben im Browser. PNG, PDF, Link teilen. In 3D gibt es einen Rundgang.',
  'Zum Installieren im Browser „Zum Startbildschirm“ nutzen. Die App funktioniert danach auch offline.',
];

const en = [
  'View: in 2D, pan with one finger and pinch to zoom. In 3D, one finger orbits the camera.',
  'Edit: the camera stays put. Tap and drag furniture, use the circle to rotate and the corners to resize. Snap and dimensions help you place items precisely.',
  'Rooms: “Rectangle room” — tap two corners. “Draw room” — tap points and close the polygon. You can edit wall lengths in centimetres.',
  'Doors and windows sit on walls. Choose the tool, then tap a wall.',
  'Several rooms make an apartment floor plan. Use “Rooms” to select a room and edit its width, depth, height or wall lengths in centimetres.',
  'Each room shows its area in m². Drag rectangle walls or corners to resize. Slide doors and windows along the wall.',
  'Templates for living, sleeping, kitchen, bath, office and a small flat help you start. Custom furniture uses your own sizes.',
  'Save downloads JSON; several plans stay in the browser. Export PNG or PDF, or share a link. 3D includes a walkthrough.',
  'Use “Add to Home Screen” in the browser to install it. After that it also works offline.',
];

export function helpItems(lang: Lang): string[] {
  return lang === 'de' ? de : en;
}
