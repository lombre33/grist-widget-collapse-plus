// Ce qu'une formule de la grille peut savoir, sur un VRAI serveur Grist. Une formule ordinaire, une formule de déclenchement (qui tourne quand la
// personne modifie la ligne), les fonctions de tableur qui parlent de position (CELL, COLUMN). Trois questions : une formule se recalcule-t-elle
// quand le curseur bouge ou que la grille défile ? Que sait-elle au moment d'une saisie ? En combien de temps le widget lit-il ce qui a changé ?
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node formules-serveur.mjs
import { openServer, state, rest, PANE } from './serveur.mjs';

const say = line => process.stdout.write(`${line}\n`);
const { browser, page, doc, frame } = await openServer({ link: true });
const wait = ms => page.waitForTimeout(ms);
const pane = await page.locator(PANE).boundingBox();
const head = await page.locator('.gridview_data_header').first().boundingBox();
const FORMULAS = {
  F_Maintenant: { type: 'Text', isFormula: true, formula: 'NOW().strftime("%H:%M:%S")' },
  F_Qui: { type: 'Text', isFormula: true, formula: 'user.Name' },
  F_Cellule: { type: 'Text', isFormula: true, formula: 'CELL("col", $Nom)' },
  F_Colonne: { type: 'Text', isFormula: true, formula: 'COLUMN()' },
  F_Trace: { type: 'Text', isFormula: false, formula: '"%s (%s) à %s" % (user.Name, user.Access, NOW().strftime("%H:%M:%S"))', recalcWhen: 2 }, // à chaque modification de la ligne
};
await rest(page, doc, '/apply', 'POST', Object.entries(FORMULAS).map(([id, info]) => ['AddColumn', 'Projets', id, info]));
await wait(1500);
const cells = async () => (await rest(page, doc, '/tables/Projets/records')).records.slice(0, 6).map(r => Object.fromEntries(Object.keys(FORMULAS).map(id => [id, r.fields[id]])));
const pushed = async () => (await frame()).evaluate(() => window.sonde.pushed.splice(0));

say('1. CE QUE CHAQUE FORMULE DONNE (ligne 1)');
const start = await cells();
for (const [id, value] of Object.entries(start[0])) say(`   ${id} = ${FORMULAS[id].formula}  →  ${JSON.stringify(value)}`);

say('\n2. LE CURSEUR BOUGE, LA GRILLE DÉFILE : une formule se recalcule-t-elle ?');
await page.mouse.click(pane.x + 53 + 250, head.y + head.height + 23 * 2 + 11);
await wait(400);
await pushed();
const before = await cells();
for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'End', 'Home', 'ArrowDown', 'ArrowRight']) { await page.keyboard.press(key); await wait(120); }
await page.mouse.move(pane.x + 400, pane.y + 200);
await page.keyboard.down('Shift'); await page.mouse.wheel(0, 2000); await page.keyboard.up('Shift');
await wait(1200);
const moved = await pushed();
const after = await cells();
say(`   10 déplacements du curseur et un défilement de ${(await state(page)).left} px`);
say(`   messages reçus par le widget : ${moved.length}, dont changements de données : ${moved.filter(m => m.dataChange).length}`);
say(`   valeurs des formules avant et après : ${JSON.stringify(before) === JSON.stringify(after) ? 'IDENTIQUES, aucune formule ne s\'est recalculée' : 'DIFFÉRENTES'}`);

say('\n3. LA PERSONNE SAISIT UNE VALEUR : ce que la formule de déclenchement apprend, et en combien de temps le widget le lit');
await page.keyboard.press('Home');
await page.mouse.click(pane.x + 53 + 250, head.y + head.height + 23 * 3 + 11);
await wait(500);
await pushed();
await page.keyboard.type('77');
const t0 = Date.now();
await page.keyboard.press('Enter');
let delay = null;
const widget = await frame();
for (let i = 0; i < 200 && delay === null; i++) { if (await widget.evaluate(() => window.sonde.pushed.some(m => m.dataChange))) delay = Date.now() - t0; else await wait(10); }
await wait(600);
const written = await cells();
const changed = written.flatMap((row, i) => Object.keys(row).filter(id => JSON.stringify(row[id]) !== JSON.stringify(after[i][id])).map(id => `ligne ${i + 1}, ${id} : ${JSON.stringify(after[i][id])} → ${JSON.stringify(row[id])}`));
say(`   le widget est prévenu ${delay} ms après la touche Entrée (serveur sur la même machine)`);
say(`   formules qui ont changé : ${changed.join(' ; ') || 'aucune'}`);
const whole = await widget.evaluate(async () => { const t = performance.now(); const table = await grist.docApi.fetchTable('Projets'); return { ms: Math.round(performance.now() - t), columns: Object.keys(table).length, rows: table.id.length }; });
say(`   le widget relit toute la table (${whole.columns} colonnes × ${whole.rows} lignes) en ${whole.ms} ms`);
await browser.close();
