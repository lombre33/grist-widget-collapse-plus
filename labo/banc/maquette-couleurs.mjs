// MAQUETTE (pas le widget publié) : à quoi ressemblerait « les groupes marqués par la couleur dans la grille, le widget en légende », dans le vrai Grist.
// Les en-têtes sont colorés par l'API comme le widget le ferait ; la teinte des groupes dans la règle est posée ici par le banc, pour l'image seulement.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node maquette-couleurs.mjs [dossier]
import { openServer, state, rest, SITE, PANE } from './serveur.mjs';

const out = process.argv[2] || '/tmp';
const { browser, page, doc, ids, frame } = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false });
const wait = ms => page.waitForTimeout(ms);
const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1);
const groups = [['Trimestre 1', 'Mois_01', 'Mois_03', '#DDE7F7', '#1F3F73'], ['Trimestre 2', 'Mois_04', 'Mois_06', '#E3F1E0', '#27562A'], ['Trimestre 3', 'Mois_07', 'Mois_09', '#F7E9D7', '#6B4310'], ['Trimestre 4', 'Mois_10', 'Mois_12', '#F1E1F3', '#5B2A66'], ['Année suivante', 'Mois_13', 'Mois_24', '#DFF1F0', '#1E5754']];
await rest(page, doc, '/apply', 'POST', [
  ['AddRawTable', 'CollapsePlus_Groups'], ...['A', 'B', 'C'].map(id => ['RemoveColumn', 'CollapsePlus_Groups', id]),
  ...[['Section', 'Int'], ['Label', 'Text'], ['Cols', 'Text'], ['Hidden', 'Text']].map(([id, type]) => ['AddColumn', 'CollapsePlus_Groups', id, { type }]),
  ...groups.map(([label, from, to]) => ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: label, Cols: JSON.stringify(range(from, to).map(f => f.colRef)) }]),
  ...groups.flatMap(([, from, to, fill, ink]) => range(from, to).map(field => ['UpdateRecord', '_grist_Views_section_field', field.id, { widgetOptions: JSON.stringify({ headerFillColor: fill, headerTextColor: ink, headerFontBold: true }) }])),
]);
await page.reload({ waitUntil: 'load' });
await wait(9000);
const tint = async () => (await frame()).evaluate(groups => {
  for (const bracket of document.querySelectorAll('.cp-bracket')) {
    const found = groups.find(([label]) => bracket.textContent.includes(label));
    if (!found) continue;
    const [, , , fill, ink] = found;
    bracket.style.setProperty('--border-strong', ink);
    const name = bracket.querySelector('.cp-group');
    Object.assign(name.style, { background: fill, color: ink, borderRadius: '4px', paddingRight: '8px' });
  }
}, groups);
await (await frame()).evaluate(() => { for (let id = 1; id < 20000; id++) clearInterval(id); }); // la maquette fige le widget : sa relecture périodique effacerait la teinte
const pane = await page.locator(PANE).boundingBox();
const box = await page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, SITE);
const shot = name => page.screenshot({ path: `${out}/${name}`, clip: { x: box.x - 8, y: box.y - 30, width: box.w + 16, height: pane.y - box.y + 190 } });
await tint();
await shot('couleurs-1-debut.png');
// La personne fait défiler la GRILLE seule (souris sur la grille) : la règle ne le sait pas, mais chaque colonne garde la couleur de son groupe.
await page.mouse.move(pane.x + 600, pane.y + 150);
await page.keyboard.down('Shift'); for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 200); await wait(30); } await page.keyboard.up('Shift');
await wait(800);
await tint();
await shot('couleurs-2-grille-defilee.png');
// Variante « légende » : tous les groupes en pastilles, toujours visibles, quelle que soit la position de la grille.
await (await frame()).evaluate(groups => {
  const strip = document.querySelector('.cp-ruler');
  const row = Object.assign(document.createElement('div'), { style: 'display:flex;align-items:center;gap:10px;height:100%;padding:0 6px' });
  for (const bracket of document.querySelectorAll('.cp-bracket')) {
    const [, , , fill, ink] = groups.find(([label]) => bracket.textContent.includes(label));
    const chip = Object.assign(document.createElement('span'), { style: `display:inline-flex;align-items:center;gap:2px;border-radius:5px;background:${fill};color:${ink};padding-right:2px;white-space:nowrap` });
    const name = bracket.querySelector('.cp-group'), go = bracket.querySelector('.cp-go');
    Object.assign(name.style, { position: 'static', background: 'none', color: ink });
    if (go) { go.hidden = false; Object.assign(go.style, { color: ink, opacity: '.8' }); }
    chip.append(name, ...(go ? [go] : []));
    row.append(chip);
  }
  strip.style.width = '100%';
  strip.replaceChildren(row);
}, groups);
await shot('couleurs-3-legende.png');
process.stdout.write(`grille ${(await state(page)).left} px, images dans ${out}\n`);
// La planche : les trois images l'une sous l'autre, avec leur légende.
const fs = await import('node:fs');
const data = name => `data:image/png;base64,${fs.readFileSync(`${out}/${name}`).toString('base64')}`;
const sheet = await browser.newPage({ viewport: { width: 1060, height: 900 }, deviceScaleFactor: 2 });
await sheet.setContent(`<body style="margin:0;padding:24px 28px;font:14px/1.45 system-ui,sans-serif;color:#1c1f24;background:#fff;width:1004px">
  <h1 style="font-size:19px;margin:0 0 4px">Maquette : les groupes marqués par la couleur, dans la grille elle-même</h1>
  <p style="margin:0 0 18px;color:#5a6270">Rendu dans un vrai Grist 1.7.23. Les en-têtes colorés sont un réglage de Grist ; la teinte dans le widget est posée pour l'image.</p>
  ${[['couleurs-1-debut.png', '1. Au début : chaque groupe a sa couleur, dans la règle et sur les en-têtes de ses colonnes.'],
     ['couleurs-2-grille-defilee.png', '2. La grille a défilé seule (molette sur la grille). La règle ne le sait pas, mais chaque colonne garde la couleur de son groupe : aucun alignement à refaire pour savoir où l\'on est.'],
     ['couleurs-3-legende.png', '3. Variante « légende » : le widget montre tous les groupes en pastilles, toujours visibles. Le « − » replie, la cible amène la grille sur le groupe.']]
    .map(([name, caption]) => `<p style="margin:14px 0 6px;font-weight:600">${caption}</p><img src="${data(name)}" style="width:1000px;border:1px solid #d9dde3;border-radius:6px;display:block">`).join('')}
</body>`);
await sheet.screenshot({ path: `${out}/planche-couleurs.png`, fullPage: true });
await browser.close();
