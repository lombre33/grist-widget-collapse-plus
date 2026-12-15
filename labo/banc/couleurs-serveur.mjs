// Une option « macro » : au lieu d'aligner une règle sur la grille, marquer le groupe DANS la grille, là où il défile tout seul. Grist sait colorer
// l'en-tête d'une colonne (réglage du champ dans la vue, pas une donnée). On colore les en-têtes de chaque groupe et on regarde, grille défilée.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node couleurs-serveur.mjs
import { openServer, state, rest, PANE } from './serveur.mjs';

const { browser, page, doc, ids } = await openServer({ widget: '' });
const wait = ms => page.waitForTimeout(ms);
const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1);
const tints = [['Mois_08', 'Mois_13', '#DDE7F7', '#1F3F73'], ['Mois_14', 'Mois_19', '#E3F1E0', '#27562A'], ['Mois_25', 'Mois_30', '#F7E9D7', '#6B4310']];
await rest(page, doc, '/apply', 'POST', tints.flatMap(([from, to, fill, ink]) => range(from, to).map(field =>
  ['UpdateRecord', '_grist_Views_section_field', field.id, { widgetOptions: JSON.stringify({ headerFillColor: fill, headerTextColor: ink, headerFontBold: true }) }])));
await wait(1500);
const pane = await page.locator(PANE).boundingBox();
await page.mouse.move(pane.x + 600, pane.y + 300);
await page.keyboard.down('Shift'); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 200); await wait(30); } await page.keyboard.up('Shift');
await wait(800);
const heads = await page.evaluate(() => [...document.querySelectorAll('.gridview_data_header .column_name.field')].map(h => ({ name: h.querySelector('.test-column-title-text')?.textContent, fill: getComputedStyle(h).backgroundColor, x: Math.round(h.getBoundingClientRect().left) })).filter(h => h.x > 250 && h.x < 1300));
process.stdout.write(`grille défilée de ${(await state(page)).left} px ; en-têtes à l'écran :\n${heads.map(h => `  ${h.name} ${h.fill}`).join('\n')}\n`);
await page.screenshot({ path: process.env.COULEURS_SHOT || '/tmp/couleurs-grille.png', clip: { x: pane.x - 6, y: pane.y - 40, width: pane.width + 12, height: 260 } });
await browser.close();
