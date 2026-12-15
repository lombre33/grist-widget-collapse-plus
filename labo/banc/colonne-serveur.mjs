// Deux choses, sur un VRAI serveur Grist. 1. La règle se recale quand la personne touche une colonne de la grille (ici : sa largeur) : Grist écrit ce
// geste dans le document, le widget le lit, et cette colonne est à l'écran. 2. Quand la grille ne peut pas suivre, le widget l'écrit en clair (essai
// avec un navigateur qui se présente comme Firefox : la garde « un clic d'abord » joue, puis la grille suit une fois le cadre activé).
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node colonne-serveur.mjs
import { openServer, state, rest, SITE, PANE } from './serveur.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const groups = (ids, range) => [
  ['AddRawTable', 'CollapsePlus_Groups'],
  ...['A', 'B', 'C'].map(id => ['RemoveColumn', 'CollapsePlus_Groups', id]),
  ...[['Section', 'Int'], ['Label', 'Text'], ['Cols', 'Text'], ['Hidden', 'Text']].map(([id, type]) => ['AddColumn', 'CollapsePlus_Groups', id, { type }]),
  ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: 'Proche', Cols: JSON.stringify(range('Mois_08', 'Mois_10')) }],
  ['AddRecord', 'CollapsePlus_Groups', null, { Section: ids.grid, Label: 'Milieu', Cols: JSON.stringify(range('Mois_25', 'Mois_30')) }],
];
const open = async options => {
  const server = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false, ...options });
  const { page, doc, ids } = server;
  const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1).map(f => f.colRef);
  await rest(page, doc, '/apply', 'POST', groups(ids, range));
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(9000);
  const box = await page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, SITE);
  return { ...server, box, wait: ms => page.waitForTimeout(ms) };
};
const ruler = async frame => (await frame()).evaluate(() => ({ left: Math.round(document.querySelector('#cp-groups').scrollLeft), notice: document.querySelector('#cp-status').textContent }));
const wheel = async (page, x, y, notches) => { await page.mouse.move(x, y); await page.keyboard.down('Shift'); for (let i = 0; i < notches; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(30); } await page.keyboard.up('Shift'); };
// Tire le bord droit de la colonne dont l'en-tête est vers le milieu de l'écran ; renvoie son nom.
const resize = async (page, by) => {
  const target = await page.evaluate(() => {
    const head = [...document.querySelectorAll('.gridview_data_header .column_name.field')].find(h => { const r = h.getBoundingClientRect(); return r.left > 500 && r.left < 700; });
    const r = head.querySelector('.ui-resizable-handle').getBoundingClientRect();
    return { name: head.querySelector('.test-column-title-text').textContent, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(target.x, target.y); await page.mouse.down(); await page.mouse.move(target.x + by / 2, target.y, { steps: 4 }); await page.mouse.move(target.x + by, target.y, { steps: 4 }); await page.mouse.up();
  return target.name;
};

// 1. Le recalage quand on touche une colonne.
{
  const { browser, page, frame, box, wait } = await open();
  const pane = await page.locator(PANE).boundingBox();
  await wheel(page, pane.x + 600, pane.y + 300, 10); // la grille défile seule, à la souris : la règle n'en sait rien
  await wait(800);
  const away = await state(page);
  const stale = await ruler(frame);
  check(away.left === 2000 && stale.left === 0, `la grille a défilé à la souris (${away.left}), la règle n'a pas bougé (${stale.left}) : écart ${away.left - stale.left} px`);
  const name = await resize(page, 40);
  await wait(2500);
  const after = await state(page);
  const snapped = await ruler(frame);
  check(Math.abs(after.left - snapped.left) < away.width, `largeur de « ${name} » changée dans la grille : la règle revient à moins d'un écran (grille ${after.left}, règle ${snapped.left}, écart ${after.left - snapped.left} px)`);
  // Règle calée d'abord (molette sur la règle, la grille suit), puis une largeur changée : rien ne doit bouger.
  await wheel(page, box.x + 500, box.y + box.h / 2, 3);
  await wait(1800);
  const aligned = { grid: (await state(page)).left, ruler: (await ruler(frame)).left };
  const other = await resize(page, -30);
  await wait(2500);
  const kept = { grid: (await state(page)).left, ruler: (await ruler(frame)).left };
  check(aligned.grid === aligned.ruler && kept.grid === kept.ruler && kept.ruler === aligned.ruler, `règle déjà calée (${aligned.ruler}), largeur de « ${other} » changée : rien ne bouge (grille ${kept.grid}, règle ${kept.ruler})`);
  await browser.close();
}

// 2. Avec un navigateur qui se présente comme Firefox (le vrai Firefox : firefox-serveur.mjs) : la règle bouge seule, un clic amène la grille.
{
  const { browser, page, frame, box, wait } = await open({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0' });
  await wheel(page, box.x + 500, box.y + box.h / 2, 6);
  await wait(1200);
  const grid = (await state(page)).left;
  const seen = await ruler(frame);
  check(grid === 0 && /^Firefox : un clic/.test(seen.notice), `sans clic, la grille ne suit pas (${grid}) et le widget dit quoi faire : « ${seen.notice} »`);
  await page.mouse.click(box.x + box.w - 150, box.y + box.h / 2); // un clic sur un endroit vide de la règle
  await wait(1800);
  const joined = { grid: (await state(page)).left, ...(await ruler(frame)) };
  check(joined.grid === joined.left && joined.grid > 0 && !joined.notice, `un clic dans la règle : la grille la rejoint (grille ${joined.grid}, règle ${joined.left}), le message s'efface`);
  await wheel(page, box.x + 500, box.y + box.h / 2, 2);
  await wait(1800);
  const then = { grid: (await state(page)).left, ruler: (await ruler(frame)).left };
  check(then.grid === then.ruler && then.grid > joined.grid, `molette juste après ce clic : la grille suit seule (grille ${then.grid}, règle ${then.ruler})`);
  await browser.close();
}
process.stdout.write(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}\n`);
process.exit(failed.length ? 1 : 0);
