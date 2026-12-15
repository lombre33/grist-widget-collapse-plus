// La molette sur la règle SANS aucun clic préalable dans le widget, sur un VRAI serveur Grist : la grille suit-elle ? C'est le geste de quelqu'un qui
// fait défiler « juste avec la position de la souris ». Rien n'est évalué dans le cadre du widget avant la mesure (Playwright y compterait un geste).
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node sans-clic-serveur.mjs
import { openServer, state, rest, SITE } from './serveur.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const { browser, page, doc, ids, frame } = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false });
const wait = ms => page.waitForTimeout(ms);
const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1).map(f => f.colRef);
// Les groupes existent déjà (posés par l'API, comme dans un document d'hier) : aucun geste dans le widget pour les créer.
await rest(page, doc, '/apply', 'POST', [
  ['AddRawTable', 'CollapsePlus_Groups'],
  ...['A', 'B', 'C'].map(id => ['RemoveColumn', 'CollapsePlus_Groups', id]),
  ...[['Section', 'Int'], ['Label', 'Text'], ['Cols', 'Text'], ['Hidden', 'Text']].map(([id, type]) => ['AddColumn', 'CollapsePlus_Groups', id, { type }]),
  ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: 'Proche', Cols: JSON.stringify(range('Mois_08', 'Mois_10')) }],
  ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: 'Milieu', Cols: JSON.stringify(range('Mois_25', 'Mois_30')) }],
]);
await page.reload({ waitUntil: 'load' });
await wait(9000); // le widget démarre, migre, se lie, relit : sans qu'on le regarde
const box = await page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, SITE);
const start = await state(page);

// La souris vient sur la règle, sans cliquer, et la molette tourne (Maj + molette, puis molette seule).
await page.mouse.move(box.x + 500, box.y + box.h / 2);
await page.keyboard.down('Shift'); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 200); await wait(30); } await page.keyboard.up('Shift');
await wait(1800);
let s = await state(page);
check(s.left > 0 && s.temoin === start.temoin, `Maj + molette sur la règle, sans aucun clic dans le widget : la grille suit (${start.left} → ${s.left}), sans rechargement`);
for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 200); await wait(30); }
await wait(1800);
const s2 = await state(page);
check(s2.left > s.left, `molette seule, toujours sans clic : la grille suit encore (${s.left} → ${s2.left})`);
// Seulement maintenant on regarde dans le cadre.
const seen = await (await frame()).evaluate(() => ({ ruler: Math.round(document.querySelector('#cp-groups').scrollLeft), title: document.querySelector('#cp-groups').title, active: navigator.userActivation?.hasBeenActive }));
check(Math.abs(seen.ruler - s2.left) <= 1, `la règle et la grille sont au même endroit (règle ${seen.ruler}, grille ${s2.left})`);
process.stdout.write(`    info-bulle : « ${seen.title} »\n`);
process.stdout.write(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}\n`);
await browser.close();
process.exit(failed.length ? 1 : 0);
