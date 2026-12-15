// Sens widget → grille, en force, par les écritures : tout ce que le widget peut écrire dans le document (champs de la vue, section, mise en page, liens,
// données) et ce que la grille voisine en fait de son défilement et de son curseur. Grille partie à 2500 px, curseur dans une cellule visible.
//   node ../lab-server.mjs & ; node leviers.mjs
import { openLab } from '../lab.mjs';

const { browser, page, widgetFrame } = await openLab({});
let frame = await widgetFrame(/access=full/);
await frame.evaluate(n => grist.docApi.applyUserActions(Array.from({ length: n }, (_, i) => ['AddVisibleColumn', 'Projets', `Mois_${String(i + 1).padStart(2, '0')}`, { type: 'Numeric' }])), 60);
await frame.evaluate(() => grist.docApi.applyUserActions([['BulkAddRecord', 'Projets', Array(10).fill(null), {}]])); // la table du labo n'a que 2 lignes : il en faut pour cliquer plus bas
await page.waitForTimeout(2500);
const PANE = '.gridview_data_scroll';
const wait = ms => page.waitForTimeout(ms);
const look = () => page.evaluate(pane => {
  const el = document.querySelector(pane);
  const cursor = document.querySelector('.gridview_data_pane .selected_cursor.active_cursor, .gridview_data_pane .active_cursor')?.getBoundingClientRect();
  return { gauche: Math.round(el.scrollLeft), haut: Math.round(el.scrollTop), max: el.scrollWidth - el.clientWidth, curseur: cursor ? Math.round(cursor.left) : null };
}, PANE);
const box = await page.locator(PANE).boundingBox();
const park = async () => {
  await page.keyboard.press('Escape');
  await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 2500; }, PANE);
  await wait(200);
  await page.mouse.click(box.x + 400, box.y + 30 + 3 * 23 + 10); // le curseur dans une cellule visible, ligne 4
  await wait(250);
};
const ids = await frame.evaluate(async () => {
  const sections = await grist.docApi.fetchTable('_grist_Views_section');
  const own = sections.id[sections.parentKey.indexOf('custom')];
  const view = sections.parentId[sections.id.indexOf(own)];
  const grid = sections.id.find((id, i) => sections.parentKey[i] === 'record' && sections.parentId[i] === view);
  const f = await grist.docApi.fetchTable('_grist_Views_section_field');
  const fields = f.id.map((id, i) => ({ id, parentId: f.parentId[i], colRef: f.colRef[i], pos: f.parentPos[i], width: f.width[i] })).filter(x => x.parentId === grid).sort((a, b) => a.pos - b.pos);
  const data = await grist.docApi.fetchTable('Projets');
  return { own, view, grid, fields, rows: data.id.slice(0, 8) };
});
const F = '_grist_Views_section_field'; const S = '_grist_Views_section';
const act = async actions => {
  const answer = await frame.evaluate(actions => grist.docApi.applyUserActions(actions).then(() => 'écrit', error => `refus : ${String(error?.message || JSON.stringify(error)).slice(0, 90)}`), actions).catch(error => `cadre reconstruit par Grist (${String(error.message).slice(0, 40)})`);
  await wait(700);
  frame = await widgetFrame(/access=full/); // certaines écritures (mise en page, lien) font reconstruire le cadre du widget
  return answer;
};
const call = code => frame.evaluate(code => Promise.race([(0, eval)(code).then(value => `rend ${JSON.stringify(value)?.slice(0, 40)}`, error => `refus : ${String(error.message || error).slice(0, 70)}`), new Promise(done => setTimeout(() => done('sans réponse'), 1500))]), code);
const first = ids.fields[0]; const last = ids.fields.at(-1); const mid = ids.fields[28]; const far = ids.fields[50];
const readd = field => [['AddRecord', F, null, { parentId: ids.grid, colRef: field.colRef, parentPos: field.pos, width: field.width }]];
const levers = [
  ['élargir de 60 px une colonne à gauche de l\'écran', () => act([['UpdateRecord', F, ids.fields[3].id, { width: (ids.fields[3].width || 100) + 60 }]]), () => act([['UpdateRecord', F, ids.fields[3].id, { width: ids.fields[3].width }]])],
  ['élargir de 60 px une colonne à droite de l\'écran', () => act([['UpdateRecord', F, far.id, { width: (far.width || 100) + 60 }]]), () => act([['UpdateRecord', F, far.id, { width: far.width }]])],
  ['retirer la première colonne de la vue', () => act([['RemoveRecord', F, first.id]]), () => act(readd(first))],
  ['retirer la dernière colonne de la vue', () => act([['RemoveRecord', F, last.id]]), () => act(readd(last))],
  ['retirer 10 colonnes à gauche de l\'écran', async () => act([['BulkRemoveRecord', F, (await fieldsNow()).slice(2, 12).map(f => f.id)]]), null],
  ['retirer toutes les colonnes à droite de l\'écran (la grille ne peut plus défiler aussi loin)', async () => act([['BulkRemoveRecord', F, (await fieldsNow()).slice(22).map(f => f.id)]]), null],
  ['ne garder que 5 colonnes (la table tient dans l\'écran)', async () => act([['BulkRemoveRecord', F, (await fieldsNow()).slice(5).map(f => f.id)]]), null],
  ['remettre 40 colonnes', () => act([['BulkAddRecord', F, ids.fields.slice(20, 60).map(() => null), { parentId: ids.fields.slice(20, 60).map(() => ids.grid), colRef: ids.fields.slice(20, 60).map(f => f.colRef) }]]), null],
  ['déplacer une colonne de la gauche vers la droite', async () => { const now = await fieldsNow(); return act([['UpdateRecord', F, now[1].id, { parentPos: now.at(-1).pos + 1 }]]); }, null],
  ['figer 2 colonnes (numFrozen)', () => act([['UpdateRecord', S, ids.grid, { options: JSON.stringify({ numFrozen: 2 }) }]]), () => act([['UpdateRecord', S, ids.grid, { options: '' }]])],
  ['trier la vue', async () => { const now = await fieldsNow(); return act([['UpdateRecord', S, ids.grid, { sortColRefs: JSON.stringify([now[0].colRef]) }]]); }, () => act([['UpdateRecord', S, ids.grid, { sortColRefs: '[]' }]])],
  ['renommer la section', () => act([['UpdateRecord', S, ids.grid, { title: 'Essai' }]]), () => act([['UpdateRecord', S, ids.grid, { title: '' }]])],
  ['changer la mise en page (la grille rétrécit en hauteur)', () => act([['UpdateRecord', '_grist_Views', ids.view, { layoutSpec: JSON.stringify({ children: [{ leaf: ids.own, size: 0.4 }, { leaf: ids.grid, size: 0.6 }] }) }]]), () => act([['UpdateRecord', '_grist_Views', ids.view, { layoutSpec: JSON.stringify({ children: [{ leaf: ids.own, size: 0.112 }, { leaf: ids.grid, size: 0.888 }] }) }]])],
  ['mettre la grille côte à côte avec le widget (elle rétrécit en largeur)', () => act([['UpdateRecord', '_grist_Views', ids.view, { layoutSpec: JSON.stringify({ children: [{ children: [{ leaf: ids.own, size: 0.5 }, { leaf: ids.grid, size: 0.5 }] }] }) }]]), () => act([['UpdateRecord', '_grist_Views', ids.view, { layoutSpec: JSON.stringify({ children: [{ leaf: ids.own, size: 0.112 }, { leaf: ids.grid, size: 0.888 }] }) }]])],
  ['écrire une valeur dans la ligne du curseur', () => act([['UpdateRecord', 'Projets', ids.rows[3], { Mois_30: 7 }]]), null],
  ['écrire une valeur dans une autre ligne', () => act([['UpdateRecord', 'Projets', ids.rows[6], { Mois_02: 7 }]]), null],
  ['ajouter une ligne', () => act([['AddRecord', 'Projets', null, {}]]), null],
  ['renommer une colonne', () => act([['ModifyColumn', 'Projets', 'Mois_02', { label: 'Mois 02 bis' }]]), null],
  ['ajouter une colonne à la vue', () => act([['AddVisibleColumn', 'Projets', 'Essai_colonne', { type: 'Text' }]]), () => act([['RemoveColumn', 'Projets', 'Essai_colonne']])],
  ['lier le widget à la grille puis setCursorPos (autre ligne)', async () => { await act([['UpdateRecord', S, ids.own, { linkSrcSectionRef: ids.grid, linkSrcColRef: 0, linkTargetColRef: 0 }]]); await wait(1500); frame = await widgetFrame(/access=full/); return call(`grist.setCursorPos({ rowId: ${ids.rows[6]} })`); }, null],
  ['… setCursorPos avec une colonne (fieldIndex 45)', () => call(`grist.setCursorPos({ rowId: ${ids.rows[2]}, fieldIndex: 45 })`), null],
  ['… setSelectedRows', () => call(`grist.setSelectedRows([${ids.rows[1]}, ${ids.rows[2]}])`), () => call('grist.setSelectedRows(null)')],
  ['délier, puis lier la GRILLE au widget, puis setCursorPos', async () => { await act([['UpdateRecord', S, ids.own, { linkSrcSectionRef: 0 }], ['UpdateRecord', S, ids.grid, { linkSrcSectionRef: ids.own, linkSrcColRef: 0, linkTargetColRef: 0 }]]); await wait(1500); frame = await widgetFrame(/access=full/); return call(`grist.setCursorPos({ rowId: ${ids.rows[5]}, fieldIndex: 45 })`); }, async () => { await act([['UpdateRecord', S, ids.grid, { linkSrcSectionRef: 0 }]]); await wait(1000); frame = await widgetFrame(/access=full/); }],
  ['commande « annuler » (la dernière écriture était celle du widget)', () => call('grist.commandApi.run("undo")'), () => call('grist.commandApi.run("redo")')],
];
const fieldsNow = () => frame.evaluate(async grid => { const f = await grist.docApi.fetchTable('_grist_Views_section_field'); return f.id.map((id, i) => ({ id, parentId: f.parentId[i], colRef: f.colRef[i], pos: f.parentPos[i] })).filter(x => x.parentId === grid).sort((a, b) => a.pos - b.pos); }, ids.grid);
const show = s => `gauche ${s.gauche} (max ${s.max}), haut ${s.haut}, curseur x=${s.curseur}`;
for (const [label, lever, back] of levers) {
  await park();
  const before = await look();
  const answer = await lever();
  await wait(900);
  const after = await look();
  process.stdout.write(`${label} [${answer}]\n    avant : ${show(before)}\n    après : ${show(after)}${after.gauche !== before.gauche ? '   ← LA GRILLE A BOUGÉ' : ''}\n`);
  if (back) { await back(); await wait(600); }
}
// La personne a saisi une valeur loin à droite, puis est revenue au début : « annuler » lancé par le widget ramène-t-il la grille là-bas ?
await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 99999; }, PANE);
await wait(300);
await page.mouse.click(box.x + 400, box.y + 30 + 2 * 23 + 10);
await page.keyboard.type('5'); await page.keyboard.press('Enter');
await wait(500);
await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 0; }, PANE);
await wait(300);
const b = await look();
const answer = await call('grist.commandApi.run("undo")');
await wait(900);
process.stdout.write(`saisie de la personne tout à droite, retour au début, puis « annuler » par le widget [${answer}]\n    avant : ${show(b)}\n    après : ${show(await look())}\n`);
const b2 = await look();
await call('grist.commandApi.run("redo")');
await wait(900);
process.stdout.write(`… puis « rétablir »\n    avant : ${show(b2)}\n    après : ${show(await look())}\n`);
await browser.close();
