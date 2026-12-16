// Le banc Firefox, partagé : un VRAI Firefox (l'image Docker du projet Selenium) piloté par le protocole WebDriver, à la main (aucune dépendance de
// plus). La mise en place du document est faite par Chromium (serveur.mjs), puis le même document est ouvert dans Firefox.
//   docker run -d --name banc-firefox --network host --shm-size=2g selenium/standalone-firefox
import { execFileSync } from 'node:child_process';
import { openServer, rest, SITE, GRIST } from './serveur.mjs';

export const WD = process.env.WEBDRIVER_URL || 'http://127.0.0.1:4444';
export const PREFS = JSON.parse(process.env.FIREFOX_PREFS || '{}');
export const say = line => process.stdout.write(`${line}\n`);
export const sleep = ms => new Promise(done => setTimeout(done, ms));

// Le protocole WebDriver, à la main.
const wd = async (method, path, body) => {
  const answer = await (await fetch(`${WD}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).json();
  if (answer.value?.error) throw new Error(`${answer.value.error} : ${String(answer.value.message).slice(0, 200)}`);
  return answer.value;
};
export async function firefox(url) {
  const { sessionId, capabilities } = await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'firefox', 'moz:firefoxOptions': { prefs: PREFS } } } });
  const S = `/session/${sessionId}`;
  await wd('POST', `${S}/window/rect`, { x: 0, y: 0, width: 1296, height: 880 });
  await wd('POST', `${S}/url`, { url });
  const run = (script, ...args) => wd('POST', `${S}/execute/sync`, { script, args });
  const top = () => run(`const el = document.querySelector('.gridview_data_scroll'); window.temoin ??= Math.random().toString(36).slice(2, 8); return { left: el && Math.round(el.scrollLeft), temoin: window.temoin, url: location.href };`);
  const box = () => run(`const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(arguments[0])).getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };`, SITE);
  // Lire dans le cadre du widget (on y entre, on en ressort).
  const inside = async (script, ...args) => {
    const frame = await wd('POST', `${S}/element`, { using: 'css selector', value: `iframe[src^="${SITE}"]` });
    await wd('POST', `${S}/frame`, { id: frame });
    try { return await run(script, ...args); } finally { await wd('POST', `${S}/frame`, { id: null }); }
  };
  const act = actions => wd('POST', `${S}/actions`, { actions });
  const wheel = async (x, y, notches) => { for (let i = 0; i < notches; i++) { await act([{ type: 'wheel', id: 'molette', actions: [{ type: 'scroll', x, y, deltaX: 0, deltaY: 200, duration: 0, origin: 'viewport' }] }]); await sleep(40); } };
  const click = (x, y) => act([{ type: 'pointer', id: 'souris', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', x, y, duration: 60, origin: 'viewport' }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 40 }, { type: 'pointerUp', button: 0 }] }]);
  const ask = order => run(`[...document.querySelectorAll('iframe')].find(f => f.src.startsWith(arguments[0])).contentWindow.postMessage({ sonde: arguments[1] }, '*');`, SITE, order);
  const corner = () => run('return { x: window.mozInnerScreenX, y: window.mozInnerScreenY };'); // le coin de la page sur l'écran (propre à Firefox)
  return { version: capabilities.browserVersion, run, top, box, inside, wheel, click, ask, corner, close: () => wd('DELETE', S) };
}
// L'écran entier de Firefox (la page ET ses barres : la page seule ne montre pas ce que Firefox affiche à la personne).
export const screen = file => { try { execFileSync('docker', ['exec', 'banc-firefox', 'ffmpeg', '-y', '-loglevel', 'error', '-f', 'x11grab', '-video_size', '1300x900', '-i', ':99.0', '-frames:v', '1', '/tmp/ecran.png']); execFileSync('docker', ['cp', 'banc-firefox:/tmp/ecran.png', file]); } catch (error) { say(`    (pas de capture : ${String(error).slice(0, 120)})`); } };

// La souris du serveur X, pour ce que WebDriver ne sait pas faire : cliquer dans les barres de Firefox (il ne touche que la page), et donner la molette
// à un cadre d'un autre site (il vit dans un autre processus, la molette de WebDriver ne lui arrive pas). Coordonnées de l'ÉCRAN : `ff.screen()` donne
// celles du coin de la page. Bouton 1 : clic ; bouton 5 : un cran de molette vers le bas. Par python-xlib, à installer une fois dans le conteneur :
//   docker exec banc-firefox /home/seluser/venv/bin/pip install python-xlib
const SOURIS = `import sys, time
from Xlib import X, display
from Xlib.ext import xtest
d = display.Display(':99.0')
x, y, button, times = (int(a) for a in sys.argv[1:5])
xtest.fake_input(d, X.MotionNotify, x=x, y=y); d.sync(); time.sleep(0.2)
for _ in range(times):
    xtest.fake_input(d, X.ButtonPress, button); d.sync(); time.sleep(0.05)
    xtest.fake_input(d, X.ButtonRelease, button); d.sync(); time.sleep(0.05)`;
export const mouse = (x, y, button = 1, times = 1) => execFileSync('docker', ['exec', 'banc-firefox', '/home/seluser/venv/bin/python3', '-c', SOURIS, ...[x, y, button, times].map(n => String(Math.round(n)))]);

// Mise en place par Chromium : un document avec le widget d'essai, un autre avec le vrai widget et deux groupes.
export const setup = async (widget, groups) => {
  const { browser, page, doc, ids } = await openServer({ widget, link: !groups });
  if (groups) {
    const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1).map(f => f.colRef);
    await rest(page, doc, '/apply', 'POST', [
      ['AddRawTable', 'CollapsePlus_Groups'], ...['A', 'B', 'C'].map(id => ['RemoveColumn', 'CollapsePlus_Groups', id]),
      ...[['Section', 'Int'], ['Label', 'Text'], ['Cols', 'Text'], ['Hidden', 'Text']].map(([id, type]) => ['AddColumn', 'CollapsePlus_Groups', id, { type }]),
      ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: 'Proche', Cols: JSON.stringify(range('Mois_08', 'Mois_10')) }],
      ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: 'Milieu', Cols: JSON.stringify(range('Mois_25', 'Mois_30')) }],
    ]);
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(9000); // le widget migre, se lie, calcule l'adresse
  }
  const url = page.url().replace(/#.*$/, '');
  await browser.close();
  return { url, ids };
};
