// La teinte d'un groupe, sur un VRAI serveur Grist : le bouton « goutte » d'un groupe colore les en-têtes de ses colonnes DANS LA GRILLE (le repère
// défile donc avec elle), et son nom prend la même teinte dans la règle. On mesure ce que la personne voit (les couleurs affichées par Grist) et ce
// qui est écrit (où, et ce qui est gardé) : une colonne qui a ses options, un champ qui a ses propres réglages, un en-tête déjà coloré par la personne.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node teinte-serveur.mjs
import { openServer, state, rest, SITE, PANE } from './serveur.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const errors = [];
const { browser, page, doc, ids, frame } = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false });
page.on('console', message => { if (message.type() === 'error' && message.location().url.startsWith(SITE)) errors.push(message.text()); });
const wait = ms => page.waitForTimeout(ms);
const ready = async () => { const f = await frame(); await f.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 }); return f; };
let widget = await ready();
const field = colId => ids.fields.find(f => f.colId === colId);
const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1).map(f => f.colRef);
const BLUE = ['rgb(207, 224, 250)', 'rgb(31, 63, 115)']; const GREEN = ['rgb(213, 236, 208)', 'rgb(39, 86, 42)']; const RED = 'rgb(255, 0, 0)';

// Avant toute teinte : une colonne avec ses options (2 décimales), un champ avec ses propres réglages, un en-tête que la personne a coloré en rouge.
await rest(page, doc, '/apply', 'POST', [
  ['UpdateRecord', '_grist_Tables_column', field('Mois_02').colRef, { widgetOptions: JSON.stringify({ decimals: 2 }) }],
  ['UpdateRecord', '_grist_Tables_column', field('Mois_03').colRef, { widgetOptions: JSON.stringify({ headerFillColor: '#FF0000', headerTextColor: '#FFFFFF' }) }],
  ['UpdateRecord', '_grist_Views_section_field', field('Mois_04').id, { widgetOptions: JSON.stringify({ alignment: 'left', decimals: 1 }) }],
]);
await widget.evaluate(async groups => { await createTable(); doc = await load(); for (const [label, cols] of groups) await addGroup(doc, label, cols); await refresh(); },
  [['Début', range('Mois_02', 'Mois_04')], ['Proche', range('Mois_05', 'Mois_06')]]);
await wait(5500);
widget = await ready();

// Ce que Grist affiche : le fond et le texte de l'en-tête d'une colonne. Ce qui est écrit : les options de la colonne et celles du champ.
const heads = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.gridview_data_header .column_name.field')].map(h => [h, h.querySelector('.test-column-title-text')]).filter(([, title]) => title).map(([h, title]) => [title.textContent, [getComputedStyle(h).backgroundColor, getComputedStyle(title).color]])));
const options = async colId => {
  const column = (await rest(page, doc, '/tables/_grist_Tables_column/records')).records.find(r => r.id === field(colId).colRef).fields.widgetOptions;
  const own = (await rest(page, doc, '/tables/_grist_Views_section_field/records')).records.find(r => r.fields.parentId === ids.grid && r.fields.colRef === field(colId).colRef)?.fields.widgetOptions;
  return { column: column ? JSON.parse(column) : {}, field: own ? JSON.parse(own) : own };
};
const groups = async () => Object.fromEntries((await rest(page, doc, '/tables/CollapsePlus_Groups/records')).records.map(r => [r.fields.Label, r.fields]));
const iframeBox = () => page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, SITE);
// Un vrai clic de souris sur un bouton d'un groupe de la règle.
const press = async (name, button) => {
  const f = await frame(); const box = await iframeBox();
  const at = await f.evaluate(([name, button]) => { const el = [...document.querySelectorAll('.cp-bracket, .cp-closed')].find(b => b.querySelector('.cp-label').textContent === name).querySelector(button); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, [name, button]);
  if (at.x < 0 || at.x > box.w) throw new Error(`« ${name} » ${button} est hors du cadre (x = ${at.x}, largeur ${box.w}) : le clic ne l'atteindrait pas`);
  await page.mouse.move(box.x + at.x, box.y + at.y);
  await wait(150);
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await wait(1800);
};
const chip = async name => (await frame()).evaluate(name => {
  const el = [...document.querySelectorAll('.cp-bracket, .cp-closed')].find(b => b.querySelector('.cp-label').textContent === name);
  const style = getComputedStyle(el.classList.contains('cp-closed') ? el : el.querySelector('.cp-group'));
  return { tinted: el.classList.contains('is-tinted'), closed: el.classList.contains('cp-closed'), fill: style.backgroundColor, ink: style.color, pressed: el.querySelector('.cp-tint')?.ariaPressed, title: el.querySelector('.cp-tint')?.title };
}, name);
const same = (a, b) => a && a[0] === b[0] && a[1] === b[1];

const plain = (await heads()).Mois_02;
check((await groups())['Début'].Color === 0 && !(await chip('Début')).tinted, `au départ : aucun groupe n'est coloré, en-tête ordinaire ${plain[0]} ; le bouton dit « ${(await chip('Début')).title} »`);

// 1. La goutte de « Début ».
await press('Début', '.cp-tint');
let h = await heads(); let c = await chip('Début');
check((await groups())['Début'].Color === 1, 'clic sur la goutte de « Début » : le groupe note sa teinte (Color = 1)');
check(same(h.Mois_02, BLUE) && same(h.Mois_04, BLUE), `Grist affiche ses en-têtes dans cette teinte (Mois_02 ${h.Mois_02.join(' / ')}, Mois_04 ${h.Mois_04.join(' / ')})`);
check(h.Mois_03[0] === RED, `l'en-tête que la personne avait coloré garde sa couleur (Mois_03 ${h.Mois_03[0]})`);
check(c.tinted && c.fill === BLUE[0] && c.ink === BLUE[1] && c.pressed === 'true', `dans la règle, le nom du groupe porte la même teinte (${c.fill} / ${c.ink}) ; le bouton dit « ${c.title} »`);
let o2 = await options('Mois_02'); let o4 = await options('Mois_04');
check(o2.column.decimals === 2 && o2.column.headerFillColor === '#CFE0FA' && !o2.field, `colonne sans réglage propre à la vue : la teinte est dans les options de la colonne, ses 2 décimales gardées (${JSON.stringify(o2.column)})`);
check(o4.field.alignment === 'left' && o4.field.decimals === 1 && o4.field.headerFillColor === '#CFE0FA' && !o4.column.headerFillColor, `champ avec ses propres réglages : la teinte est dans les options du champ, le reste gardé (${JSON.stringify(o4.field)})`);
const pane = await page.locator(PANE).boundingBox();
const widgetBox = await iframeBox();
await page.screenshot({ path: process.env.TEINTE_SHOT || '/tmp/teinte-1.png', clip: { x: widgetBox.x - 6, y: widgetBox.y - 30, width: widgetBox.w + 12, height: 260 } });

// 2. La grille défile seule : la règle ne le sait pas, le repère est toujours sur les colonnes.
await page.mouse.move(pane.x + 600, pane.y + 300);
await page.keyboard.down('Shift'); for (let i = 0; i < 2; i++) { await page.mouse.wheel(0, 150); await wait(30); } await page.keyboard.up('Shift');
await wait(800);
const moved = await state(page); const still = await (await frame()).evaluate(() => Math.round(document.querySelector('#cp-groups').scrollLeft));
h = await heads();
check(moved.left > 0 && still === 0 && same(h.Mois_04, BLUE), `la grille a défilé seule (${moved.left} px), la règle n'a pas bougé (${still}) : Mois_04 porte toujours la teinte de son groupe`);
await page.screenshot({ path: process.env.TEINTE_SHOT_2 || '/tmp/teinte-2.png', clip: { x: widgetBox.x - 6, y: widgetBox.y - 30, width: widgetBox.w + 12, height: 260 } });
await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 0; }, PANE);

// 3. Replier puis déplier : la teinte tient.
await press('Début', '.cp-group');
c = await chip('Début');
check(c.closed && c.tinted && c.fill === BLUE[0] && c.ink === BLUE[1], `groupe replié : sa pastille porte la teinte (${c.fill} / ${c.ink})`);
await press('Début', '.cp-group');
h = await heads(); o4 = await options('Mois_04');
check(same(h.Mois_02, BLUE) && same(h.Mois_04, BLUE) && o4.field.alignment === 'left', `déplié : les en-têtes reviennent dans leur teinte (Mois_02 ${h.Mois_02[0]}, Mois_04 ${h.Mois_04[0]}), réglages du champ gardés`);

// 4. Un nouveau groupe, quand la vue porte déjà une teinte, prend la suivante.
await (await frame()).evaluate(async cols => { await act(() => addGroup(doc, 'Nouveau', cols)); }, range('Mois_07', 'Mois_08'));
await wait(800);
h = await heads();
check((await groups()).Nouveau.Color === 2 && same(h.Mois_07, GREEN) && same(h.Mois_08, GREEN), `nouveau groupe : il prend la teinte suivante (Color = ${(await groups()).Nouveau.Color}, Mois_07 ${h.Mois_07.join(' / ')})`);
check((await groups()).Proche.Color === 0 && same(h.Mois_06, plain), 'le groupe « Proche », jamais coloré, reste sans teinte');

// 5. Un seul Ctrl + Z dans Grist défait la teinte en entier.
await press('Proche', '.cp-tint');
h = await heads();
const tinted = (await groups()).Proche.Color;
await page.mouse.click(pane.x + 300, pane.y + 200); // une cellule de la grille
await page.keyboard.press('Control+z');
await wait(5000); // le widget relit tout (4 s)
h = await heads(); c = await chip('Proche');
check(tinted === 3 && (await groups()).Proche.Color === 0 && same(h.Mois_06, plain) && !c.tinted, `Ctrl + Z dans Grist après la goutte de « Proche » (Color ${tinted}) : numéro, en-têtes et règle reviennent d'un coup`);

// 6. La goutte de nouveau : la teinte s'en va, le reste est gardé.
await press('Début', '.cp-tint');
h = await heads(); o2 = await options('Mois_02'); o4 = await options('Mois_04'); c = await chip('Début');
check((await groups())['Début'].Color === 0 && same(h.Mois_02, plain) && same(h.Mois_04, plain) && !c.tinted, `goutte de nouveau : teinte retirée (Mois_02 ${h.Mois_02[0]}), règle sans teinte`);
check(o2.column.decimals === 2 && !('headerFillColor' in o2.column) && o4.field.alignment === 'left' && o4.field.decimals === 1 && !('headerFillColor' in o4.field), `les autres options sont gardées (colonne ${JSON.stringify(o2.column)}, champ ${JSON.stringify(o4.field)})`);
check((await heads()).Mois_03[0] === RED, 'l\'en-tête coloré par la personne n\'a jamais été touché');

// 7. Supprimer un groupe coloré, replié : ses colonnes reviennent, sans la teinte.
await press('Nouveau', '.cp-group');
await press('Nouveau', '.cp-del');
h = await heads();
const left = await groups();
check(!left.Nouveau && same(h.Mois_07, plain) && same(h.Mois_08, plain), `groupe coloré supprimé alors qu'il était replié : ses colonnes reviennent sans teinte (groupes : ${Object.keys(left).join(', ')} ; Mois_07 ${h.Mois_07?.[0]} ; message « ${await (await frame()).evaluate(() => document.querySelector('#cp-status').textContent)} »)`);
check(errors.length === 0, `aucune erreur dans la console ${errors.join(' | ').slice(0, 300)}`);
process.stdout.write(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}\n`);
await browser.close();
process.exit(failed.length ? 1 : 0);
