// Piste « repère natif » : la couleur d'en-tête propre à la vue (widgetOptions du champ : headerFillColor / headerTextColor) marque les colonnes d'un groupe
// DANS la grille, donc défile avec elle sans aucun message. Mesuré dans le vrai Grist, avec le pont de défilement pour l'image.
import { openLab } from './lab.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] || join(LAB, 'shots');
const say = (what, value) => process.stdout.write(`${what}${value === undefined ? '' : ' : ' + JSON.stringify(value)}\n`);
const { browser, page, widgetFrame, frame: first } = await openLab({ lang: 'fr', scheme: 'light', hostScripts: [join(LAB, 'scroll-bridge.user.js')], width: 1280, height: 800 });
let frame = first;
await frame.evaluate(n => grist.docApi.applyUserActions(Array.from({ length: n }, (_, i) => ['AddVisibleColumn', 'Projets', `Mois_${String(i + 1).padStart(2, '0')}`, { type: 'Numeric' }])), 20);
await page.waitForTimeout(1200);
await frame.evaluate(async () => {
  await createTable();
  const d = await load();
  const range = (a, b) => { const cols = [...d.columns].sort((x, y) => x.pos - y.pos); const i = cols.findIndex(c => c.label === a), j = cols.findIndex(c => c.label === b); return cols.slice(i, j + 1); };
  const groups = [['Cofinancement', 'cofinancement', 'Cofinanceur_P', '#DCEBFF', '#1B3A6B'], ['2029', '2029_M10_Fonct', '2029_M30_Pers', '#E4F4E0', '#22521B'], ['Mois', 'Mois_05', 'Mois_09', '#FFF0D6', '#6B4A0B']];
  for (const [label, a, z, fill, text] of groups) {
    const cols = range(a, z);
    await addGroup(d.section, label, cols.map(c => c.colRef));
    await grist.docApi.applyUserActions([['BulkUpdateRecord', '_grist_Views_section_field', cols.map(c => c.fieldId), { widgetOptions: cols.map(() => JSON.stringify({ headerFillColor: fill, headerTextColor: text })) }]]);
  }
  await refresh();
});
await page.waitForTimeout(2000);
frame = await widgetFrame(/access=full/);
await frame.waitForFunction(() => document.querySelectorAll('.cp-group').length === 3, null, { timeout: 15000 });
const heads = () => page.evaluate(() => [...document.querySelectorAll('.gridview_data_header .column_name')].slice(3, 12).map(e => [e.querySelector('.test-column-title-text')?.textContent, getComputedStyle(e).getPropertyValue('--grist-header-background-color') || getComputedStyle(e).backgroundColor]));
say('en-têtes colorés par la vue (nom, fond)', await heads());
await page.mouse.move(640, 700);
await page.screenshot({ path: join(OUT, 'defilement-1-entetes-colores-debut.png') });
await page.evaluate(() => { document.querySelector('.gridview_data_scroll').scrollLeft = 330; });
await page.waitForTimeout(600);
await page.screenshot({ path: join(OUT, 'defilement-2-grille-et-regle-decalees.png') });
await page.evaluate(() => { document.querySelector('.gridview_data_scroll').scrollLeft = 1180; });
await page.waitForTimeout(600);
await page.screenshot({ path: join(OUT, 'defilement-3-groupe-lointain.png') });
// Replier puis déplier « Cofinancement » : les couleurs (options du champ) reviennent-elles ?
const btn = frame.locator('.cp-group', { has: frame.locator('.cp-label', { hasText: /^Cofinancement$/ }) });
await btn.click(); await page.waitForTimeout(2500);
frame = await widgetFrame(/access=full/);
await frame.locator('.cp-group', { has: frame.locator('.cp-label', { hasText: /^Cofinancement$/ }) }).click(); await page.waitForTimeout(3000);
const after = await frame.evaluate(async () => { const f = await grist.docApi.fetchTable('_grist_Views_section_field'); return f.widgetOptions.filter(o => o.includes('headerFillColor')).length; });
say('champs qui gardent leur couleur d’en-tête après repli puis dépli', after);
await browser.close();
