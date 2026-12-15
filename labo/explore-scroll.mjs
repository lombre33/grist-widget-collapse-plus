// Exploration (15/12/2026) : que voit le widget du défilement de la grille, et que peut-il en faire ? Mesures dans le vrai Grist (grist-static).
// Lancer : `node lab-server.mjs &` puis `node explore-scroll.mjs`. Rien n'est vérifié contre un faux Grist : les messages relevés sont ceux que Grist envoie au cadre.
import { openLab } from './lab.mjs';

const say = (what, value) => process.stdout.write(`${what}${value === undefined ? '' : ' : ' + JSON.stringify(value)}\n`);
const errors = [];
const { browser, page, widgetFrame, frame: first } = await openLab({ lang: 'fr', scheme: 'light', errors, width: 1280, height: 800 });
let frame = first;

// Une table large (60 colonnes de plus) : la grille défile à l'horizontale ; deux groupes proches du début, un tout au bout.
await frame.evaluate(n => grist.docApi.applyUserActions(Array.from({ length: n }, (_, i) => ['AddVisibleColumn', 'Projets', `Mois_${String(i + 1).padStart(2, '0')}`, { type: 'Numeric' }])), 60);
await page.waitForTimeout(1500);
await frame.evaluate(async () => {
  await createTable();
  const d = await load();
  const range = (a, b) => { const cols = [...d.columns].sort((x, y) => x.pos - y.pos); const i = cols.findIndex(c => c.label === a), j = cols.findIndex(c => c.label === b); return cols.slice(i, j + 1).map(c => c.colRef); };
  await addGroup(d.section, 'Cofinancement', range('cofinancement', 'Cofinanceur_P'));
  await addGroup(d.section, '2029', range('2029_M10_Fonct', '2029_M30_Pers'));
  await addGroup(d.section, 'Fin', range('Mois_40', 'Mois_45'));
  await refresh();
});
await page.waitForTimeout(1500);
frame = await widgetFrame(/access=full/);

const scrollPane = '.gridview_data_scroll';
// Où est le curseur de la vraie grille (ligne, colonne) : la cellule qui porte le cadre du curseur.
const cursorCell = () => page.evaluate(() => {
  const c = document.querySelector('.gridview_data_scroll .selected_cursor.active_cursor, .gridview_data_scroll .active_cursor');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const header = [...document.querySelectorAll('.gridview_data_header .column_name')].find(h => { const b = h.getBoundingClientRect(); return b.left <= r.left + 5 && r.left + 5 < b.right; });
  const rows = [...document.querySelectorAll('.gridview_data_row_num .record-row, .gridview_data_row_num .gridview_row')];
  return { column: header?.querySelector('.test-column-title-text')?.textContent || null, top: Math.round(r.top) };
});
const gridInfo = () => page.evaluate(sel => { const p = document.querySelector(sel); return { left: Math.round(p.scrollLeft), max: p.scrollWidth - p.clientWidth, client: p.clientWidth }; }, scrollPane);
say('grille au départ', await gridInfo());

// ── Sonde : TOUT message reçu par le cadre du widget (ce que Grist lui envoie), avec son type d'appel.
const probe = () => frame.evaluate(() => {
  window.__msgs = [];
  // mtype 2 = réponses aux demandes du widget lui-même (sa relecture toutes les 4 s) : du bruit. Les événements que Grist POUSSE (curseur, données) sont mtype 4.
  window.addEventListener('message', event => { const d = event.data || {}; if (d.mtype !== 2) window.__msgs.push({ mtype: d.mtype, data: JSON.stringify(d.data ?? d).slice(0, 120) }); });
});
await probe();
const drain = () => frame.evaluate(() => { const l = window.__msgs; window.__msgs = []; return l; });
const quiet = async what => { await page.waitForTimeout(600); const m = await drain(); say(`${what} → ${m.length} événement(s) poussé(s) par Grist au widget`, m.slice(0, 2).map(x => x.data)); return m; };

await drain();
await quiet('repos (rien ne bouge, 600 ms)');
await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 1500; }, scrollPane);
await quiet('défilement horizontal de la grille (scrollLeft = 1500)');
say('grille', await gridInfo());
await page.mouse.move(640, 560);
await page.mouse.wheel(600, 0);
await quiet('molette horizontale sur la grille (600)');
say('grille', await gridInfo());
await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 0; }, scrollPane);
await page.waitForTimeout(300);
await drain();

// Le curseur : cliquer une cellule, puis flèche droite jusqu'au bout de la table (la grille défile pour garder la cellule visible).
await page.locator(`${scrollPane} .field`).nth(2).click();
await quiet('clic sur une cellule (ligne 1)');
for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowRight');
const afterArrows = await quiet('25 × flèche droite (le curseur change de COLONNE, la grille défile)');
say('grille après les flèches', await gridInfo());
await page.keyboard.press('ArrowDown');
await quiet('flèche bas (le curseur change de LIGNE)');

// ── Le curseur lié : la section du widget suit la grille (« Sélectionner par » la vue table de Projets).
const ids = await frame.evaluate(async () => {
  const s = await grist.docApi.fetchTable('_grist_Views_section');
  const grid = s.id.find((id, i) => s.parentKey[i] === 'record' && s.parentId[i] > 0);
  const custom = s.id.find((id, i) => s.parentKey[i] === 'custom');
  return { grid, custom };
});
say('sections', ids);
await frame.evaluate(({ grid, custom }) => grist.docApi.applyUserActions([['UpdateRecord', '_grist_Views_section', custom, { linkSrcSectionRef: grid, linkSrcColRef: 0, linkTargetColRef: 0 }]]), ids);
await page.waitForTimeout(2000);
frame = await widgetFrame(/access=full/);
await frame.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 }).catch(() => {});
await probe();
await drain();
await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 0; }, scrollPane);
await page.locator(`${scrollPane} .field`).nth(2).click();
await quiet('LIEN ACTIF : clic sur une cellule');
await page.locator(`${scrollPane} .field`).nth(2 + 70).click().catch(() => {});
await quiet('LIEN ACTIF : clic sur une cellule d’une autre ligne');
for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
await quiet('LIEN ACTIF : 12 × flèche droite (même ligne, autre colonne)');
await page.keyboard.press('ArrowDown');
await quiet('LIEN ACTIF : flèche bas (autre ligne)');

// ── Dans l'autre sens : le widget pose son curseur (rowId + fieldIndex) ; la grille, elle, suit-elle ?
await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 0; }, scrollPane);
await page.waitForTimeout(300);
const before = await gridInfo();
const cursorBefore = await page.evaluate(() => document.querySelector('.field.has_cursor, .field.cursor_active, .selected_cursor')?.className || null);
await frame.evaluate(() => grist.setCursorPos({ rowIndex: 1, fieldIndex: 40 }));
await page.waitForTimeout(800);
say('LIEN ACTIF : setCursorPos({ rowIndex: 1, fieldIndex: 40 }) depuis le widget → grille avant / après', [before, await gridInfo()]);
say('curseur de la grille après (colonne visible sous le curseur, haut)', await cursorCell());
// Même essai avec le lien dans l'autre sens (la grille « sélectionne par » le widget).
await frame.evaluate(({ grid, custom }) => grist.docApi.applyUserActions([
  ['UpdateRecord', '_grist_Views_section', custom, { linkSrcSectionRef: 0 }],
  ['UpdateRecord', '_grist_Views_section', grid, { linkSrcSectionRef: custom, linkSrcColRef: 0, linkTargetColRef: 0 }]]), ids);
await page.waitForTimeout(2000);
frame = await widgetFrame(/access=full/);
await frame.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 }).catch(() => {});
await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 0; }, scrollPane);
await page.waitForTimeout(300);
const before2 = await gridInfo();
say('curseur de la grille avant', await cursorCell());
await frame.evaluate(() => grist.setCursorPos({ rowIndex: 2, fieldIndex: 40 }));
await page.waitForTimeout(800);
say('LIEN INVERSE (la grille suit le widget) : setCursorPos({ rowIndex: 2, fieldIndex: 40 }) → grille avant / après', [before2, await gridInfo()]);
say('curseur de la grille après', await cursorCell());
say('erreurs console du widget', errors);
await browser.close();
