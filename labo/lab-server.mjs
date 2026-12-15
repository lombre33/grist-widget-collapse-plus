// Le labo « vrai Grist » (repris de lombre33/grist-widget-GFS, prototype/labo/lab-server.mjs) : grist-static 0.1.6 sur 8910, le widget sur 8911.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const LAB = dirname(fileURLToPath(import.meta.url));
const DIST = join(LAB, 'node_modules/grist-static/dist');
const REPO = join(LAB, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.csv': 'text/csv; charset=utf-8', '.map': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
// `?api=local` (banc Firefox, sans interception de requêtes) : la page reçoit l'API des widgets du serveur Grist local au lieu de docs.getgrist.com.
const GRIST = process.env.GRIST_LOCAL || 'http://127.0.0.1:8484';
const API = 'https://docs.getgrist.com/grist-plugin-api.js';
function serve(root, mapPrefix) {
  return async (req, res) => {
    try {
      let p = decodeURIComponent(req.url.split('?')[0]);
      const head = type => ({ 'Content-Type': type, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      if (p === '/grist-plugin-api.js') { res.writeHead(200, head(MIME['.js'])); res.end(`var grist;\neval(${JSON.stringify(await (await fetch(`${GRIST}/grist-plugin-api.js`)).text())});`); return; }
      if (p.endsWith('.html') && /[?&]api=local\b/.test(req.url)) { res.writeHead(200, head(MIME['.html'])); res.end((await readFile(join(root, normalize(p)), 'utf8')).replaceAll(API, '/grist-plugin-api.js')); return; }
      let base = root;
      if (mapPrefix && p.startsWith(mapPrefix.prefix)) { p = p.slice(mapPrefix.prefix.length - 1); base = mapPrefix.root; }
      const f = join(base, normalize(p).replace(/^(\.\.[/\\])+/, ''));
      const info = await stat(f);
      const t = info.isDirectory() ? join(f, 'index.html') : f;
      res.writeHead(200, { 'Content-Type': MIME[extname(t)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      res.end(await readFile(t));
    } catch { res.writeHead(404).end('not found'); }
  };
}
createServer(serve(join(LAB, 'site'), { prefix: '/dist/', root: DIST })).listen(8910, '127.0.0.1');
createServer(serve(REPO)).listen(8911, '127.0.0.1');
process.stdout.write('lab server up: 8910 (grist-static), 8911 (widget)\n');
