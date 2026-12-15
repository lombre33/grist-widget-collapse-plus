// Le navigateur laisse-t-il le widget mener la page de Grist SANS aucun geste dans son cadre, quand le widget et Grist sont sur deux SITES différents
// (en vrai : github.io dans gouv.fr) ? Le banc habituel ne le dit pas : tout y est sur 127.0.0.1, et Playwright coupe le bloqueur de redirections.
// Ici : un vrai Chrome, bloqueur actif, deux noms de sites servis par cette machine. Le témoin : la même demande vers un AUTRE site doit être refusée.
//   GRIST_NAME=grist-deux-sites GRIST_PORT=8585 GRIST_HOME_URL=http://grist.example.com:8585 bash ../vrai-serveur.sh ; node ../lab-server.mjs &
//   GRIST_URL=http://grist.example.com:8585 WIDGET_URL=http://widget.example.org:8911 BANC_HOTES=grist.example.com,widget.example.org \
//     BANC_CHROME=/usr/bin/google-chrome BANC_BLOQUEUR=1 node deux-sites-serveur.mjs
import { openServer, state, ask, SITE, GRIST, PANE } from './serveur.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const { browser, page, ids, frame } = await openServer();
const wait = ms => page.waitForTimeout(ms);
const messages = [];
page.on('console', message => { if (/navigat|gesture|redirect/i.test(message.text())) messages.push(message.text().slice(0, 260)); });
process.stdout.write(`navigateur : ${browser.version()} ; Grist sur ${new URL(GRIST).host}, widget sur ${new URL(SITE).host} ; bloqueur ${process.env.BANC_BLOQUEUR ? 'actif' : 'coupé (Playwright)'}\n`);
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('text=Projet Alpha', { timeout: 60000 });
await frame();
await wait(2500);
const exact = page.url().replace(/#.*$/, '');
const start = await state(page);

// Témoin : sans geste, vers un autre site que celui de la page. Un navigateur qui protège la page le refuse.
await ask(page, SITE, { how: 'replace', url: `${SITE}/labo/banc/sonde.html?ailleurs` });
await wait(2500);
const stayed = page.url().startsWith(GRIST);
check(stayed, `témoin, sans geste, vers un AUTRE site : refusé, la page reste (${page.url().slice(0, 60)})`);
if (!stayed) { await page.goto(exact, { waitUntil: 'load' }); await page.waitForSelector('text=Projet Alpha', { timeout: 60000 }); await frame(); await wait(2500); }

// La vraie question : sans geste, vers l'adresse de la page elle-même plus l'ancre d'une cellule.
const before = await state(page);
const target = ids.fields.find(f => f.colId === 'Mois_40');
await ask(page, SITE, { how: 'replace', url: `${exact}#a1.s${ids.grid}.r1.c${target.colRef}` });
await wait(2500);
await page.waitForSelector(PANE, { timeout: 60000 });
const after = await state(page);
check(after.left > before.left && after.temoin === before.temoin, `sans geste, vers l'adresse de la page + l'ancre d'une cellule : la grille y va (${before.left} → ${after.left}), sans rechargement`);
// Seulement maintenant on regarde dans le cadre : ce qu'il a noté de l'activation et des refus.
const log = await (await frame()).evaluate(() => window.sonde.log);
check(log.every(note => note.hasBeen === false), 'le cadre n\'avait reçu aucun geste au moment des deux demandes');
process.stdout.write(`    notes du cadre : ${JSON.stringify(log)}\n    console de la page : ${JSON.stringify(messages)}\n`);
process.stdout.write(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}\n`);
await browser.close();
process.exit(failed.length ? 1 : 0);
