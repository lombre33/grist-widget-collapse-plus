// Le recalage à la saisie, sur un VRAI serveur Grist : la règle ne sait ni où la grille a défilé ni la colonne du curseur, mais elle apprend la
// colonne qu'on vient de MODIFIER. Mesure de ce que ça vaut : au clavier (Tab, Entrée, Début) depuis une règle calée, puis après un défilement à
// la souris. À chaque saisie : défilement de la grille, défilement de la règle, écart.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node saisie-serveur.mjs
import { openServer, state, SITE, PANE } from './serveur.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const errors = [];
const { browser, page, ids, frame } = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false });
page.on('console', message => { if (message.type() === 'error' && message.location().url.startsWith(SITE)) errors.push(message.text()); });
const wait = ms => page.waitForTimeout(ms);
const ready = async () => { const f = await frame(); await f.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 }); return f; };
let widget = await ready();
const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1).map(f => f.colRef);
await widget.evaluate(async groups => { await createTable(); doc = await load(); for (const [label, cols] of groups) await addGroup(doc.section, label, cols); await refresh(); },
  [['Début', range('Mois_03', 'Mois_06')], ['Proche', range('Mois_08', 'Mois_10')], ['Milieu', range('Mois_25', 'Mois_30')], ['Fin', range('Mois_50', 'Mois_55')]]);
await wait(5500);
widget = await ready();

const ruler = async () => (await frame()).evaluate(() => Math.round(document.querySelector('#cp-groups').scrollLeft));
const head = await page.locator('.gridview_data_header').first().boundingBox();
const pane = await page.locator(PANE).boundingBox();
const name = index => (index ? `Mois_${String(index).padStart(2, '0')}` : 'Nom'); // les colonnes du banc font toutes 100 px, après 53 px de numéros de ligne
const lineY = line => head.y + head.height + 23 * (line - 1) + 11;
const cursorCol = async () => { const s = await state(page); return s.cursor ? name(Math.floor((s.cursor.x - 53 + s.left + 4) / 100)) : null; };
const measure = async label => {
  await wait(900);
  const [s, r, col] = [await state(page), await ruler(), await cursorCol()];
  process.stdout.write(`    ${label} : grille ${s.left}, règle ${r}, écart ${r - s.left} px (curseur sur ${col})\n`);
  return { grid: s.left, ruler: r, gap: r - s.left, col, s };
};
const iframeBox = () => page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, SITE);
const box = await iframeBox();

// 0. Règle calée : un clic sur le viseur de « Proche ».
{
  const f = await frame();
  const at = await f.evaluate(() => { const el = [...document.querySelectorAll('.cp-bracket')].find(b => b.querySelector('.cp-label').textContent === 'Proche').querySelector('.cp-go'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await wait(1800);
}
let m = await measure('départ, règle calée par le viseur');
check(m.gap === 0 && m.grid === 800, `départ : règle et grille calées (${m.grid})`);

// 1. Saisie au clavier vers la droite : Tab après chaque valeur. La grille défile toute seule d'une colonne chaque fois que le curseur sort par la droite.
await page.mouse.click(pane.x + 53 + 100 * 7 + 50, lineY(3)); // la 8e colonne visible (Mois_15) : déjà à l'écran, le clic ne fait pas défiler
await wait(400);
const from = await measure('clic sur une cellule visible');
let worst = 0;
for (let i = 0; i < 8; i++) {
  await page.keyboard.type(String(100 + i));
  await page.keyboard.press('Tab');
  m = await measure(`valeur ${i + 1} puis Tab`);
  worst = Math.max(worst, Math.abs(m.gap));
}
check(from.col === 'Mois_15' && m.grid >= from.grid + 500, `la grille a défilé toute seule pendant la saisie (${from.grid} → ${m.grid}, curseur de ${from.col} à ${m.col})`);
check(worst <= 1, `saisie avec Tab, 8 valeurs : la règle a suivi la grille à chaque valeur (pire écart ${worst} px)`);

// 2. Saisie vers le bas : Entrée après chaque valeur, la grille ne bouge pas en largeur, la règle non plus.
for (let i = 0; i < 3; i++) { await page.keyboard.type(String(200 + i)); await page.keyboard.press('Enter'); await wait(250); }
m = await measure('3 valeurs puis Entrée');
check(Math.abs(m.gap) <= 1, `saisie avec Entrée : la règle reste calée (écart ${m.gap} px)`);

// 3. Retour au début au clavier (touche Début) : la grille revient à 0 et la règle ne le sait pas, jusqu'à la saisie suivante.
await page.keyboard.press('Home');
m = await measure('touche Début, avant toute saisie');
const lost = m.gap;
await page.keyboard.type('Retour');
await page.keyboard.press('Enter');
m = await measure('saisie dans la première colonne');
check(lost > 500 && m.grid === 0 && Math.abs(m.gap) <= 1, `touche Début : la règle reste en arrière (écart ${lost} px) jusqu'à la saisie, qui la recale (écart ${m.gap} px)`);

// 4. Flèches vers la droite jusqu'à sortir de l'écran, puis une saisie.
for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowRight');
await wait(300);
await page.keyboard.type('7');
await page.keyboard.press('Enter');
m = await measure('14 flèches à droite puis une saisie');
check(m.grid > 0 && Math.abs(m.gap) <= 1, `flèches puis saisie : recalée (grille ${m.grid}, écart ${m.gap} px)`);

// 5. Défilement à la souris (Maj + molette sur la grille), clic sur une cellule, saisie. Le widget ne peut pas savoir où la colonne est à l'écran :
// elle revient sous la règle, pas au bon endroit. Trois endroits de l'écran : à gauche, au milieu, à droite.
const mouse = [];
for (const [where, x] of [['à gauche de l\'écran', 53 + 150], ['au milieu de l\'écran', 53 + 450], ['à droite de l\'écran', 53 + 850]]) {
  await page.mouse.move(pane.x + 400, pane.y + 200);
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, 1300); await page.keyboard.up('Shift');
  await wait(400);
  await page.mouse.click(pane.x + x, lineY(6));
  await wait(300);
  await page.keyboard.type('9');
  await page.keyboard.press('Enter');
  m = await measure(`Maj + molette de 1300 px, clic ${where}, saisie`);
  const cell = { left: 53 + 100 * Number(m.col.slice(5)) }; // où la colonne saisie commence dans la table
  mouse.push({ where, gap: m.gap, visible: cell.left - 53 >= m.ruler && cell.left + 100 <= m.ruler + m.s.width });
}
check(mouse.every(one => one.visible), `après la souris : la colonne saisie est chaque fois revenue sous la règle (${mouse.map(one => `${one.where} ${one.visible ? 'oui' : 'NON'}`).join(', ')})`);
check(mouse.every(one => Math.abs(one.gap) < m.s.width), `après la souris : la règle n'est pas calée, écart ${mouse.map(one => `${one.gap} px ${one.where}`).join(', ')} (toujours moins d'un écran de ${m.s.width} px)`);

// 6. Un cran de molette sur la règle : la grille vient se caler sur elle, au pixel.
await page.mouse.move(box.x + 500, box.y + box.h / 2);
await page.mouse.wheel(0, 100);
await wait(1800);
m = await measure('un cran de molette sur la règle');
check(m.gap === 0, `un cran de molette sur la règle recale tout (écart ${m.gap} px)`);

// 7. Le bout de la règle est celui de la grille.
for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 800); await wait(30); }
await wait(200);
const end = { ruler: await (await frame()).evaluate(() => { const el = document.querySelector('#cp-groups'); return el.scrollWidth - el.clientWidth; }), grid: (await state(page)).max };
check(end.ruler === end.grid, `la règle va jusqu'au même bout que la grille (règle ${end.ruler}, grille ${end.grid})`);
check(errors.length === 0, `aucune erreur dans la console du widget ${errors.join(' | ').slice(0, 200)}`);

process.stdout.write(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}\n`);
await browser.close();
process.exit(failed.length ? 1 : 0);
