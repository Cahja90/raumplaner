/**
 * Build a single classic (non-module) HTML file that runs on file://,
 * content://, opaque origins, and http(s).
 */
import * as esbuild from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'standalone');
const outFile = path.join(outDir, 'index.html');

const cssInject = {
  name: 'css-inject',
  setup(build) {
    build.onLoad({ filter: /\.css$/ }, async (args) => {
      const css = await readFile(args.path, 'utf8');
      return {
        contents: `(function(){var s=document.createElement("style");s.textContent=${JSON.stringify(css)};document.head.appendChild(s);})();`,
        loader: 'js',
      };
    });
  },
};

const result = await esbuild.build({
  absWorkingDir: root,
  entryPoints: [path.join(root, 'src/main.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2017',
  minify: true,
  write: false,
  legalComments: 'none',
  logLevel: 'info',
  define: {
    'import.meta.env.VITE_STANDALONE': '"1"',
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
    'import.meta.env.MODE': '"production"',
    'import.meta.env.BASE_URL': '"./"',
  },
  plugins: [cssInject],
});

const js = result.outputFiles.map((f) => f.text).join('\n');
if (/\bimport\s*\(/.test(js) || /(?:^|\n)\s*import\s+["'`{*]/.test(js) || /\bexport\s+(default|function|class|const|let|var|\*|\{)/.test(js)) {
  throw new Error('Standalone bundle still contains ESM import/export — would fail on file://');
}
if (js.includes('import.meta')) {
  throw new Error('Standalone bundle still contains import.meta');
}

const favicon =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#121417"/><path d="M10 44V18h28v26z" fill="none" stroke="#5aa0ff" stroke-width="4"/><path d="M38 26h16v20H22" fill="none" stroke="#7cbcff" stroke-width="4"/><rect x="16" y="30" width="10" height="14" fill="#3dbe7a"/><rect x="42" y="32" width="8" height="10" fill="#c8a26b"/></svg>',
  );

const guard = `(function(){
  function show(msg, extra){
    var el=document.getElementById("rp-error");
    if(!el){el=document.createElement("div");el.id="rp-error";el.setAttribute("role","alert");document.body.appendChild(el);}
    el.style.cssText="position:fixed;inset:0;z-index:2147483647;background:#1a1010;color:#ffe8e8;padding:24px;font:16px/1.45 system-ui,sans-serif;overflow:auto;white-space:pre-wrap;box-sizing:border-box";
    el.textContent="Raumplaner / error\\n\\n"+msg+(extra?"\\n\\n"+extra:"")+"\\n\\nOpen this file in Chrome if you used an in-app preview.\\nÖffnen Sie die Datei in Chrome, falls eine In-App-Vorschau genutzt wurde.";
    var boot=document.getElementById("rp-boot"); if(boot) boot.remove();
  }
  window.addEventListener("error",function(e){
    show(e.message||String(e.error||"Script error"),(e.filename||"")+":"+e.lineno);
  });
  window.addEventListener("unhandledrejection",function(e){
    var r=e.reason; show(r&&r.message?r.message:String(r), r&&r.stack?r.stack:"");
  });
  setTimeout(function(){
    if(!document.querySelector("#app .app") && !document.getElementById("rp-error")){
      show("Die App konnte nicht starten. Öffnen Sie die Datei direkt in Chrome (nicht in einer In-App-Vorschau).");
    }
  },8000);
})();`;

const html = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
    <meta name="theme-color" content="#f3efe8" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="description" content="Open-source 2D/3D room planner. Draw rooms, place furniture. Works offline, no account." />
    <link rel="icon" href="${favicon}" />
    <title>Raumplaner</title>
    <style>
      html,body{margin:0;background:#f3efe8;color:#1c1915;font-family:Inter,system-ui,sans-serif;height:100%;}
      #rp-boot{position:fixed;inset:0;display:grid;place-items:center;text-align:center;padding:24px;z-index:20;}
    </style>
  </head>
  <body>
    <script>${guard}</script>
    <div id="rp-boot">Raumplaner wird geladen… / Loading…</div>
    <noscript>Bitte JavaScript einschalten. / Please enable JavaScript.</noscript>
    <div id="app"></div>
    <script>${js}</script>
  </body>
</html>
`;

if (/type=["']module["']/.test(html) || /<script[^>]*src=/.test(html)) {
  throw new Error('Standalone HTML must not use type=module or external script src');
}

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await writeFile(outFile, html, 'utf8');
console.log('Wrote', outFile, `(${html.length} bytes, classic IIFE, es2017)`);
