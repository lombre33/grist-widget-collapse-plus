// Trois idées passées au banc, sur un VRAI serveur Grist : (1) cookies et stockage du navigateur, (2) pixels invisibles (une image dans une cellule,
// dont le chargement dirait quelle colonne est à l'écran), (3) ce qu'un cadre d'un autre site peut lire de la page. La question est toujours la même :
// le défilement de la grille ou la colonne du curseur arrivent-ils quelque part où le widget peut les lire ?
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node idees-serveur.mjs
import http from 'node:http';
import { openServer, state, rest, PANE } from './serveur.mjs';

const say = line => process.stdout.write(`${line}\n`);
// Un serveur qui note chaque image demandée : le « pixel invisible ».
const hits = [];
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const pixels = http.createServer((request, response) => { hits.push(request.url); response.writeHead(200, { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(GIF); }).listen(8912, '127.0.0.1');

const { browser, context, page, doc, ids, frame } = await openServer({ link: true });
const wait = ms => page.waitForTimeout(ms);
const pane = await page.locator(PANE).boundingBox();
const head = await page.locator('.gridview_data_header').first().boundingBox();

// ── 1. Cookies et stockage : ce que la page de Grist y écrit quand le curseur bouge et quand la grille défile.
say('1. COOKIES ET STOCKAGE DU NAVIGATEUR');
const stored = () => page.evaluate(() => ({ local: Object.fromEntries(Object.entries(localStorage)), session: Object.fromEntries(Object.entries(sessionStorage)), cookie: document.cookie }));
const position = s => { const key = Object.keys({ ...s.local, ...s.session }).find(k => k.startsWith('grist-last-position')); return key ? JSON.stringify(JSON.parse(s.local[key] || s.session[key]).position) : 'rien'; };
const steps = [];
const step = async (label, action) => { await action(); await wait(700); const s = await stored(); const g = await state(page); steps.push({ label, s, left: g.left }); say(`   ${label} : défilement ${g.left} ; position notée par Grist : ${position(s)}`); };
await step('départ', async () => {});
await step('clic sur une cellule (5e colonne, ligne 3)', () => page.mouse.click(pane.x + 53 + 450, head.y + head.height + 23 * 2 + 11));
await step('flèche droite × 2', async () => { await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); });
await step('Maj + molette sur la grille (défilement seul)', async () => { await page.mouse.move(pane.x + 400, pane.y + 200); await page.keyboard.down('Shift'); await page.mouse.wheel(0, 1200); await page.keyboard.up('Shift'); });
const last = steps.at(-1).s;
say(`   clés du stockage local de Grist : ${Object.keys(last.local).join(', ') || 'aucune'}`);
say(`   clés du stockage de session de Grist : ${Object.keys(last.session).join(', ') || 'aucune'}`);
say(`   cookies de Grist : ${(await context.cookies()).map(c => `${c.name}${c.httpOnly ? ' (illisible même par la page)' : ''}`).join(', ') || 'aucun'}`);
const anywhere = JSON.stringify(last).match(/scroll(Left|Pos|X)?[^,}]{0,40}/gi);
say(`   le défilement est-il noté quelque part dans ce stockage ? ${anywhere ? anywhere.join(' | ') : 'non, nulle part'}`);

// Ce que le widget (cadre d'un autre site) peut en lire.
const widget = await frame();
const tries = await widget.evaluate(async () => {
  const out = {};
  const attempt = async (name, read) => { try { out[name] = `lu : ${JSON.stringify(await read())}`.slice(0, 160); } catch (error) { out[name] = `refusé (${error.name})`; } };
  await attempt('stockage local de la page de Grist (window.top.localStorage)', () => window.top.localStorage.length);
  await attempt('stockage de session de la page de Grist', () => window.top.sessionStorage.length);
  await attempt('cookies de la page de Grist (window.top.document.cookie)', () => window.top.document.cookie);
  await attempt('document de la page de Grist (window.top.document)', () => window.top.document.title);
  await attempt('défilement de la page de Grist (window.top.scrollX)', () => window.top.scrollX);
  await attempt('stockage local du widget lui-même', () => Object.keys(localStorage));
  await attempt('cookies du widget lui-même', () => document.cookie);
  await attempt('bases IndexedDB vues du widget', async () => (await indexedDB.databases()).map(d => d.name));
  await attempt('nombre de cadres de la page (window.top.length)', () => window.top.length);
  return out;
});
for (const [name, result] of Object.entries(tries)) say(`   widget → ${name} : ${result}`);
// L'événement « storage » : prévient-il le widget quand Grist écrit sa position ?
await widget.evaluate(() => { window.storageEvents = 0; addEventListener('storage', () => { window.storageEvents++; }); });
await page.mouse.click(pane.x + 53 + 250, head.y + head.height + 23 * 4 + 11);
await page.keyboard.press('ArrowRight');
await wait(800);
say(`   widget → événements « storage » reçus pendant que Grist réécrit sa position : ${await widget.evaluate(() => window.storageEvents)}`);

// ── 2. Pixels invisibles : une image dans une cellule. Grist la charge-t-il, et seulement quand la colonne arrive à l'écran ?
say('\n2. PIXELS INVISIBLES');
const rowIds = (await rest(page, doc, '/tables/Projets/records')).records.slice(0, 12).map(r => r.id);
await rest(page, doc, '/apply', 'POST', [
  ['AddVisibleColumn', 'Projets', 'PixelMarkdown', { type: 'Text', widgetOptions: JSON.stringify({ widget: 'Markdown' }) }],
  ['AddVisibleColumn', 'Projets', 'PixelHtml', { type: 'Text', widgetOptions: JSON.stringify({ widget: 'Markdown' }) }],
  ['AddVisibleColumn', 'Projets', 'PixelLien', { type: 'Text', widgetOptions: JSON.stringify({ widget: 'HyperLink' }) }],
  ['BulkUpdateRecord', 'Projets', rowIds, {
    PixelMarkdown: rowIds.map(id => `![p](http://127.0.0.1:8912/markdown.gif?ligne=${id})`),
    PixelHtml: rowIds.map(id => `<img src="http://127.0.0.1:8912/html.gif?ligne=${id}">`),
    PixelLien: rowIds.map(id => `http://127.0.0.1:8912/lien.gif?ligne=${id}`),
  }],
]);
await page.reload({ waitUntil: 'load' });
await wait(4000);
say(`   images demandées au chargement de la page (colonnes en bout de table, hors écran) : ${hits.length}`);
await page.keyboard.press('Escape');
await page.mouse.click(pane.x + 53 + 250, head.y + head.height + 23 * 2 + 11);
await page.keyboard.press('End');
await wait(2500);
const shown = await page.evaluate(() => ({ imgs: document.querySelectorAll('.gridview_data_pane img').length, texte: [...document.querySelectorAll('.gridview_data_pane .field_clip')].map(e => e.textContent).filter(t => t.includes('8912')).slice(0, 3) }));
say(`   après être allé au bout de la grille (les trois colonnes à l'écran) : ${hits.length} image(s) demandée(s), ${shown.imgs} balise(s) image dans la grille`);
say(`   ce que les cellules affichent à la place : ${shown.texte.map(t => `« ${t.slice(0, 60)} »`).join(' ; ')}`);

await browser.close();
pixels.close();
