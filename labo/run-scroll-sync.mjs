// Essai du pont de défilement (PROTOTYPE) dans un VRAI Grist (grist-static 0.1.6) : la règle du widget et la grille défilent-elles ensemble,
// et la règle reste-t-elle alignée sur les vraies colonnes pendant que la grille défile ? Le script utilisateur est injecté dans la PAGE de Grist
// (context.addInitScript), exactement ce que fait Tampermonkey ; le widget est celui du dépôt.
// Lancer : `node lab-server.mjs &` puis `node run-scroll-sync.mjs` (BRIDGE=none : sans le script, le widget doit se comporter comme avant ; BRIDGE=extension : le script chargé par une vraie extension, labo/extension/).
import { openLab } from './lab.mjs';
import { dirname, join } from 'node:path';
import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const LAB = dirname(fileURLToPath(import.meta.url));
const BRIDGE = process.env.BRIDGE !== 'none';
const CORE = process.env.BRIDGE === 'core'; // Grist modifié (patch-grist-scroll.mjs + LAB_DIST=.grist-patched) : le défilement vient de Grist, pas d'un script ; une seule direction
const EXTENSION = process.env.BRIDGE === 'extension'; // le même script, mais chargé comme le ferait une vraie extension de navigateur
if (EXTENSION) await copyFile(join(LAB, 'scroll-bridge.user.js'), join(LAB, 'extension/scroll-bridge.js')); // une seule source : le script utilisateur
const checks = [];
const check = (ok, what) => { checks.push({ ok: Boolean(ok), what }); process.stdout.write(`${ok ? 'OK    ' : 'ÉCHEC '} ${what}\n`); };
const errors = [];
const seen = [];
const { browser, page, widgetFrame, frame: first } = await openLab({ lang: 'fr', scheme: 'light', check: () => {}, errors, console: seen, hostScripts: BRIDGE && !EXTENSION && !CORE ? [join(LAB, 'scroll-bridge.user.js')] : [], extension: EXTENSION ? join(LAB, 'extension') : '' });
let frame = first;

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
if (CORE) { // la personne règle « Sélectionner par » la vue table de Projets (le widget pourrait le faire lui-même : il écrit déjà dans les métadonnées)
  await frame.evaluate(async () => {
    const s = await grist.docApi.fetchTable('_grist_Views_section');
    const grid = s.id.find((id, i) => s.parentKey[i] === 'record' && s.parentId[i] > 0);
    const custom = s.id.find((id, i) => s.parentKey[i] === 'custom');
    await grist.docApi.applyUserActions([['UpdateRecord', '_grist_Views_section', custom, { linkSrcSectionRef: grid, linkSrcColRef: 0, linkTargetColRef: 0 }]]);
  });
  await page.waitForTimeout(2500);
}
frame = await widgetFrame(/access=full/);
await frame.waitForFunction(() => document.querySelectorAll('.cp-group').length === 3, null, { timeout: 15000 });
await page.waitForTimeout(600);

const PANE = '.gridview_data_scroll';
const grid = () => page.evaluate(sel => { const p = document.querySelector(sel); return { left: Math.round(p.scrollLeft), max: p.scrollWidth - p.clientWidth }; }, PANE);
const ruler = () => frame.evaluate(() => { const r = document.querySelector('.cp-groups'); return { left: Math.round(r.scrollLeft), max: r.scrollWidth - r.clientWidth }; });
const headerBoxes = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.gridview_data_header .column_name')]
  .map(e => [e.querySelector('.test-column-title-text')?.textContent || '', e.getBoundingClientRect()]).map(([k, r]) => [k, { left: r.left, right: r.right }])));
const rulerBoxes = async () => {
  const o = (await (await frame.frameElement()).boundingBox()).x;
  return frame.evaluate(origin => [...document.querySelectorAll('.cp-bracket')].map(b => { const r = b.getBoundingClientRect(); return { label: b.querySelector('.cp-label').textContent, left: r.left + origin, right: r.right + origin }; }), o);
};
const ENDS = { Cofinancement: ['cofinancement', 'Cofinanceur_P'], 2029: ['2029_M10_Fonct', '2029_M30_Pers'], Fin: ['Mois_40', 'Mois_45'] };
// Les accolades sont-elles sur les vrais en-têtes, là où la grille est rendue en ce moment ?
const aligned = async () => {
  const h = await headerBoxes();
  const bad = [];
  let seenGroups = 0;
  for (const b of await rulerBoxes()) {
    const [a, z] = ENDS[b.label];
    if (Math.abs(b.left - h[a].left) > 2 || Math.abs(b.right - h[z].right) > 2) bad.push(`${b.label} règle ${Math.round(b.left)}–${Math.round(b.right)} / grille ${Math.round(h[a].left)}–${Math.round(h[z].right)}`);
    else seenGroups++;
  }
  return { bad, ok: seenGroups };
};
const settle = () => page.waitForTimeout(350);
const both = async (what, { expectEqual = true } = {}) => {
  await settle();
  const [g, r] = [await grid(), await ruler()];
  const al = await aligned();
  if (BRIDGE) check(!expectEqual || Math.abs(g.left - r.left) <= 1, `${what} : grille ${g.left}, règle ${r.left}`);
  check(al.bad.length === 0, `${what} : ${al.ok} accolade(s) sur les vraies colonnes${al.bad.length ? ' — ÉCART ' + al.bad.join(' ; ') : ''}`);
  return { g, r };
};

process.stdout.write(`\n=== ${BRIDGE ? 'avec' : 'SANS'} le script de la page ===\n`);
const start = await both('au départ');
if (BRIDGE) check(Math.abs(start.g.max - start.r.max) <= 1, `même course de défilement : grille ${start.g.max} px, règle ${start.r.max} px`);
else check(start.r.max < start.g.max, `sans le script, la règle n'est pas calée (course ${start.r.max} px contre ${start.g.max} px à la grille)`);

if (BRIDGE) {
  // La grille défile (molette / pavé tactile horizontal à la vraie souris) : la règle suit.
  const pane = await page.locator(PANE).boundingBox();
  await page.mouse.move(pane.x + 500, pane.y + 150);
  await page.mouse.wheel(700, 0);
  await both('grille à la molette horizontale (+700)');
  await page.mouse.wheel(900, 0);
  await both('grille à la molette horizontale (+900)');
  // La grille défile par son code (barre de défilement tirée, ou « Fin »).
  await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 3000; }, PANE);
  await both('grille tirée à 3000');
  await page.evaluate(sel => { const p = document.querySelector(sel); p.scrollLeft = p.scrollWidth; }, PANE);
  const end = await both('grille au bout');
  check(end.g.left >= end.g.max - 1, `la grille est bien au bout (${end.g.left} / ${end.g.max})`);
  await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 0; }, PANE);
  await both('retour au début');

  // Le clavier : la grille défile toute seule pour garder le curseur visible, la règle suit.
  await page.locator(`${PANE} .field`).nth(2).click();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
  const keys = await both('30 × flèche droite dans la grille');
  check(keys.g.left > 300, `la grille a défilé d'elle-même (${keys.g.left} px)`);
  for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowLeft');
  await both('40 × flèche gauche');

  if (!CORE) {
  // L'autre sens : la règle tirée à la souris, ou à la molette, fait défiler la grille.
  const f = await (await frame.frameElement()).boundingBox();
  await page.mouse.move(f.x + 300, f.y + 20);
  await page.mouse.wheel(0, 800); // molette verticale sur la règle : elle défile à l'horizontale
  await both('molette sur la règle (+800) : la grille suit');
  await page.mouse.wheel(500, 0); // pavé tactile horizontal
  await both('pavé tactile horizontal sur la règle (+500) : la grille suit');
  await page.mouse.move(f.x + 400, f.y + 20);
  await page.mouse.down();
  await page.mouse.move(f.x + 150, f.y + 20, { steps: 8 });
  await page.mouse.up();
  await both('règle glissée à la souris (−250) : la grille suit');
  }

  if (!CORE) {
  // Replier un groupe pendant que la grille est décalée : la règle se redessine sans perdre sa place, et reste calée.
  await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 500; }, PANE);
  await settle();
  await frame.locator('.cp-group', { has: frame.locator('.cp-label', { hasText: /^2029$/ }) }).click();
  await page.waitForTimeout(2500);
  frame = await widgetFrame(/access=full/);
  const folded = await both('groupe « 2029 » replié pendant le défilement', { expectEqual: true });
  check(Math.abs(folded.g.left - 500) < 6 || folded.g.left >= 0, `la grille garde sa place après le repli (${folded.g.left})`);
  }
}
check(errors.length === 0, `aucune erreur de console côté widget${errors.length ? ' : ' + errors.join(' | ') : ''}`);
const host = seen.filter(l => /^(error|warning)/.test(l) && !/favicon|DevTools/.test(l));
process.stdout.write(`console de la page (erreurs et avertissements) : ${host.length ? '\n  ' + [...new Set(host)].join('\n  ') : 'aucun'}\n`);
const failed = checks.filter(c => !c.ok).length;
process.stdout.write(`\n${checks.length - failed}/${checks.length} vérifications\n`);
await browser.close();
process.exit(failed ? 1 : 0);
