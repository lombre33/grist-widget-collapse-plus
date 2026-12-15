// La cellule active : que reçoit un widget lié à la grille quand la personne change de cellule ? Sur un VRAI serveur Grist, geste par geste,
// tout ce que Grist pousse au widget (message de type 4) et la ligne que `onRecord` lui donne. La question : la colonne du curseur arrive-t-elle ?
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node cellule-serveur.mjs
import { openServer, state, PANE } from './serveur.mjs';

const { browser, page, ids, frame } = await openServer({ link: true });
const wait = ms => page.waitForTimeout(ms);
const seen = async () => (await frame()).evaluate(() => ({ pushed: window.sonde.pushed.splice(0), row: window.sonde.row }));
const pane = await page.locator(PANE).boundingBox();
const head = await page.locator('.gridview_data_header').first().boundingBox();
// Le centre d'une cellule à l'écran : colonne par son nom d'en-tête, ligne par son rang visible.
const cell = async (colId, line) => {
  const x = await page.evaluate(colId => { const el = [...document.querySelectorAll('.gridview_data_header .column_name')].find(h => h.textContent.trim() === colId); const r = el.getBoundingClientRect(); return r.left + r.width / 2; }, colId);
  return { x, y: head.y + head.height + 23 * (line - 1) + 11 };
};
const click = async (colId, line) => { const at = await cell(colId, line); await page.mouse.click(at.x, at.y); };
const cursor = () => page.evaluate(() => {
  const c = document.querySelector('.gridview_data_pane .selected_cursor.active_cursor') || document.querySelector('.gridview_data_pane .selected_cursor');
  const heads = [...document.querySelectorAll('.gridview_data_header .column_name')];
  const box = c?.getBoundingClientRect();
  const over = box && heads.find(h => { const r = h.getBoundingClientRect(); return r.left <= box.left + 4 && box.left + 4 < r.right; });
  return over?.textContent.trim() || null;
});

await click('Mois_01', 1); await wait(600); await seen(); // point de départ, journal vidé
const rows = [];
const gesture = async (label, action) => {
  const before = { col: await cursor(), s: await state(page) };
  await action();
  await wait(700);
  const after = { col: await cursor(), s: await state(page) };
  const got = await seen();
  rows.push({ label, colonne: `${before.col} → ${after.col}`, defilement: `${before.s.left} → ${after.s.left}`, ligne: got.row, messages: got.pushed });
  process.stdout.write(`${label}\n    grille : colonne ${before.col} → ${after.col}, défilement ${before.s.left} → ${after.s.left}\n    widget : ${got.pushed.length ? got.pushed.map(m => JSON.stringify(m)).join(' ; ') : 'rien'}\n`);
};

await gesture('clic sur une autre colonne, même ligne', () => click('Mois_04', 1));
await gesture('clic sur une autre ligne, même colonne', () => click('Mois_04', 5));
await gesture('clic sur une autre ligne et une autre colonne', () => click('Mois_07', 9));
await gesture('flèche droite, trois fois', async () => { for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight'); });
await gesture('flèche bas', () => page.keyboard.press('ArrowDown'));
await gesture('Tab', () => page.keyboard.press('Tab'));
await gesture('touche Fin (dernière colonne : la grille défile jusqu\'au bout)', () => page.keyboard.press('End'));
await gesture('touche Début (retour à la première colonne)', () => page.keyboard.press('Home'));
await gesture('Maj + clic (plage de cellules)', async () => { const at = await cell('Mois_05', 12); await page.keyboard.down('Shift'); await page.mouse.click(at.x, at.y); await page.keyboard.up('Shift'); });
await gesture('clic sur un en-tête de colonne (colonne sélectionnée)', async () => { const at = await cell('Mois_06', 1); await page.mouse.click(at.x, head.y + head.height / 2); });
await gesture('Maj + molette sur la grille (défilement seul)', async () => { await page.mouse.move(pane.x + 400, pane.y + 200); await page.keyboard.down('Shift'); await page.mouse.wheel(0, 900); await page.keyboard.up('Shift'); });
await gesture('clic sur une cellule après ce défilement, même ligne que le curseur', async () => { const row = (await page.evaluate(() => document.querySelector('.gridview_data_pane .selected_cursor')?.getBoundingClientRect().top)) || pane.y + 60; await page.mouse.click(pane.x + 500, row + 8); });
await gesture('clic sur une cellule d\'une autre ligne après ce défilement', () => page.mouse.click(pane.x + 600, pane.y + 300));
await gesture('saisie dans la cellule active (« 42 », Entrée)', async () => { await page.keyboard.type('42'); await page.keyboard.press('Enter'); });
await gesture('clic droit sur une cellule (menu), puis Échap', async () => { await page.mouse.click(pane.x + 350, pane.y + 160, { button: 'right' }); await wait(300); await page.keyboard.press('Escape'); });
await gesture('double clic (cellule en édition), puis Échap', async () => { await page.mouse.dblclick(pane.x + 450, pane.y + 200); await wait(300); await page.keyboard.press('Escape'); });

const keys = [...new Set(rows.flatMap(r => r.messages.flatMap(m => Object.keys(m || {}))))];
const columnSeen = rows.some(r => r.messages.some(m => /col|field|scroll|left/i.test(JSON.stringify(m))));
process.stdout.write(`\n${rows.length} gestes. Champs reçus par le widget, tous messages confondus : ${keys.join(', ') || 'aucun'}.\n`);
process.stdout.write(columnSeen ? 'UN MESSAGE PARLE DE COLONNE OU DE DÉFILEMENT : à regarder.\n' : 'Aucun message ne porte la colonne du curseur ni le défilement : seulement la table et la ligne.\n');
process.stdout.write(`Gestes qui changent la colonne sans changer de ligne et ne donnent rien au widget : ${rows.filter(r => r.colonne.split(' → ')[0] !== r.colonne.split(' → ')[1] && !r.messages.length).map(r => r.label).join(' ; ') || 'aucun'}.\n`);
await browser.close();
