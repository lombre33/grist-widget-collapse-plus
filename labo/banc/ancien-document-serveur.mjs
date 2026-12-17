// Un document qui avait déjà ses groupes AVANT « la grille suit la règle » (table CollapsePlus_Groups à quatre colonnes : Section, Label, Cols, Hidden),
// rouvert avec le widget d'aujourd'hui, sur un VRAI serveur Grist : les colonnes `Doc`, `Jump` et `Color` s'ajoutent-elles, le saut marche-t-il ?
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node ancien-document-serveur.mjs
import { openServer, state, rest, SITE } from './serveur.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const errors = [];
const { browser, page, doc, ids, frame } = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false });
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const wait = ms => page.waitForTimeout(ms);
const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1).map(f => f.colRef);

// La table telle que la version d'avant la créait, avec deux groupes.
await rest(page, doc, '/apply', 'POST', [
  ['AddRawTable', 'CollapsePlus_Groups'],
  ...['A', 'B', 'C'].map(id => ['RemoveColumn', 'CollapsePlus_Groups', id]),
  ...[['Section', 'Int'], ['Label', 'Text'], ['Cols', 'Text'], ['Hidden', 'Text']].map(([id, type]) => ['AddColumn', 'CollapsePlus_Groups', id, { type }]),
  ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: 'Proche', Cols: JSON.stringify(range('Mois_08', 'Mois_10')) }],
  ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: 'Milieu', Cols: JSON.stringify(range('Mois_25', 'Mois_30')) }],
]);
const columns = async () => Object.keys((await rest(page, doc, '/tables/CollapsePlus_Groups/records')).records[0].fields);
check((await columns()).sort().join() === 'Cols,Hidden,Label,Section', `document d'avant : la table a ses quatre colonnes (${(await columns()).join(', ')})`);

// La personne recharge la page : le widget d'aujourd'hui démarre sur ce document.
await page.reload({ waitUntil: 'load' });
await wait(1000);
const ready = async () => { const f = await frame(); await f.waitForFunction(() => ['ready', 'no-access'].includes(document.body.dataset.cp), null, { timeout: 30000 }); return f; };
let widget = await ready();
await wait(5500);
widget = await ready();
const after = await columns();
check(after.includes('Doc') && after.includes('Jump') && after.includes('Color'), `après ouverture : les colonnes Doc, Jump et Color sont ajoutées (${after.join(', ')})`);
const known = await widget.evaluate(() => ({ bulle: document.querySelector('#cp-groups').title, cp: document.body.dataset.cp, notice: document.querySelector('#cp-status').textContent, address, cursorRow, can: canJump(), docUrl: doc.docUrl, own: doc.own, linked: doc.linked, groups: doc.groups.length, viseurs: [...document.querySelectorAll('.cp-go')].filter(b => !b.hidden).length }));
process.stdout.write(`    ${JSON.stringify(known)}\n`);
check(known.notice === '', `aucun message d'erreur dans le widget (« ${known.notice} »)`);
check(known.address === page.url(), `adresse reconstruite = adresse de la page (${known.address} / ${page.url()})`);
check(known.can && known.viseurs === 2, `le saut est prêt, ${known.viseurs} viseurs affichés`);
check(/^Collapse\+ \d+ · saut vers la grille prêt$/.test(known.bulle), `l'info-bulle de la règle dit la version et l'état du saut (« ${known.bulle} »)`);

const before = await state(page);
const box = await page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top }; }, SITE);
const at = await widget.evaluate(() => { const el = [...document.querySelectorAll('.cp-bracket')].find(b => b.querySelector('.cp-label').textContent === 'Proche').querySelector('.cp-go'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await page.mouse.click(box.x + at.x, box.y + at.y);
await wait(2000);
const s = await state(page);
check(s.left === 800 && s.temoin === before.temoin, `clic sur le viseur de « Proche » : la grille y va sans rechargement (${before.left} → ${s.left})`);
check(errors.length === 0, `aucune erreur dans la console ${errors.join(' | ').slice(0, 300)}`);
process.stdout.write(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}\n`);
await browser.close();
process.exit(failed.length ? 1 : 0);
