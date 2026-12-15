// Deux idées « plus larges », mesurées sur un vrai serveur Grist, Grist et le widget sous deux noms de sites différents (comme en vrai).
// 1. Afficher la grille de Grist DANS le widget (un cadre Grist dans le cadre du widget, aussi large que toutes les colonnes : il n'y aurait plus
//    qu'un défilement, celui du widget). Grist se laisse-t-il encadrer, et la personne y est-elle reconnue (son cookie de session est-il envoyé) ?
// 2. Ce que le navigateur autorise au cadre du widget : capture de l'onglet, plein écran, verrouillage du pointeur, fenêtre flottante.
//   GRIST_NAME=grist-deux-sites GRIST_PORT=8585 GRIST_HOME_URL=http://grist.example.com:8585 bash ../vrai-serveur.sh ; node ../lab-server.mjs &
//   GRIST_URL=http://grist.example.com:8585 WIDGET_URL=http://widget.example.org:8911 BANC_HOTES=grist.example.com,widget.example.org \
//     BANC_CHROME=/usr/bin/google-chrome BANC_BLOQUEUR=1 node macro-serveur.mjs
import { openServer, ask, SITE, GRIST } from './serveur.mjs';

const say = line => process.stdout.write(`${line}\n`);
const { browser, context, page, frame } = await openServer();
const wait = ms => page.waitForTimeout(ms);
say(`navigateur ${browser.version()} ; Grist sur ${new URL(GRIST).host}, widget sur ${new URL(SITE).host}`);
const cookies = (await context.cookies(GRIST)).map(c => `${c.name} (SameSite=${c.sameSite}, httpOnly=${c.httpOnly})`);
say(`cookies du site de Grist : ${cookies.join(' ; ')}`);

// 1. Grist dans le widget.
const seen = [];
page.on('request', request => { if (request.isNavigationRequest() && request.frame().parentFrame()?.url().startsWith(SITE)) seen.push(request); });
const url = `${page.url().replace(/#.*$/, '')}?embed=true`;
await ask(page, SITE, { how: 'nest', url });
await wait(7000);
for (const request of seen.slice(0, 2)) { // en cas de boucle de redirections, les deux premières suffisent
  const headers = await request.allHeaders();
  const response = await request.response();
  say(`cadre intérieur : ${request.url().replace(GRIST, '').slice(0, 70)} → ${response?.status()} ; cookie de session envoyé : ${/grist_(core|sid)=/.test(headers.cookie || '')} ; X-Frame-Options : ${response?.headers()['x-frame-options'] || 'aucun'}`);
}
const widget = await frame();
const inner = widget.childFrames()[0];
say(`cadre intérieur, adresse finale : ${inner?.url().replace(GRIST, '').slice(0, 90)}`);
say(`cadre intérieur, ce qu'il montre : ${JSON.stringify(await inner?.evaluate(() => ({ grille: Boolean(document.querySelector('.gridview_data_pane')), texte: document.body.innerText.replace(/\s+/g, ' ').slice(0, 160) })).catch(error => String(error).slice(0, 120)))}`);
await page.screenshot({ path: process.env.MACRO_SHOT || '/tmp/grist-dans-widget.png' });

// 2. Ce que le navigateur autorise au cadre.
say(`attributs du cadre du widget : ${JSON.stringify(await page.evaluate(site => { const f = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)); return { allow: f.getAttribute('allow'), sandbox: f.getAttribute('sandbox'), allowfullscreen: f.getAttribute('allowfullscreen') }; }, SITE))}`);
await page.mouse.click(...await page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return [r.left + 20, r.top + 14]; }, SITE)); // un vrai clic d'abord : ces demandes en exigent un
await ask(page, SITE, { how: 'powers' });
await wait(2500);
const note = await widget.evaluate(() => window.sonde.log.at(-1));
say(`fonctions permises au cadre : ${note.allowed}`);
for (const [name, result] of Object.entries(note.tries)) say(`  ${name} : ${result}`);
await browser.close();
