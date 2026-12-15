// Exploration (15/12/2026), 2e passe : le widget peut-il VOIR la grille autrement que par les messages de Grist (molette, souris, focus, clic dans une cellule) ?
// Et peut-il la faire bouger (adresse d'une cellule dans la page, navigation du cadre parent) ? Mesures dans le vrai Grist (grist-static).
import { openLab } from './lab.mjs';

const say = (what, value) => process.stdout.write(`${what}${value === undefined ? '' : ' : ' + JSON.stringify(value)}\n`);
const { browser, page, widgetFrame, frame: first } = await openLab({ lang: 'fr', scheme: 'light', width: 1280, height: 800 });
let frame = first;
await frame.evaluate(n => grist.docApi.applyUserActions(Array.from({ length: n }, (_, i) => ['AddVisibleColumn', 'Projets', `Mois_${String(i + 1).padStart(2, '0')}`, { type: 'Numeric' }])), 60);
await page.waitForTimeout(1500);
frame = await widgetFrame(/access=full/);
const PANE = '.gridview_data_scroll';
const grid = () => page.evaluate(sel => Math.round(document.querySelector(sel).scrollLeft), PANE);

// ── 1. Tous les événements du DOM que le cadre du widget peut recevoir, pendant qu'on agit sur la GRILLE.
await frame.evaluate(() => {
  window.__ev = {};
  for (const type of ['wheel', 'scroll', 'mousemove', 'mouseenter', 'mouseleave', 'pointermove', 'pointerdown', 'pointerenter', 'pointerleave', 'click', 'keydown', 'focus', 'blur', 'focusin', 'focusout', 'resize', 'visibilitychange', 'touchstart'])
    window.addEventListener(type, () => { window.__ev[type] = (window.__ev[type] || 0) + 1; }, true);
  document.addEventListener('visibilitychange', () => { window.__ev.visibilitychange = (window.__ev.visibilitychange || 0) + 1; });
});
const events = async what => { await page.waitForTimeout(500); const e = await frame.evaluate(() => { const r = window.__ev; window.__ev = {}; return { ...r, hasFocus: document.hasFocus() }; }); say(`${what}`, e); return e; };
await frame.evaluate(() => { document.body.click(); window.focus(); });
await events('(remise à zéro, clic dans le widget)');
const pane = await page.locator(PANE).boundingBox();
await page.mouse.move(pane.x + 500, pane.y + 150);
await page.mouse.wheel(900, 0);
await events('molette horizontale sur la GRILLE (+900)');
say('  grille', await grid());
await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 2500; }, PANE);
await events('grille défilée par son code (2500)');
await page.mouse.click(pane.x + 700, pane.y + 60); // un clic dans une cellule de la grille
await events('CLIC dans une cellule de la grille');
for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
await events('10 × flèche droite dans la grille');
const f = await (await frame.frameElement()).boundingBox();
await page.mouse.move(pane.x + 600, f.y + f.height + 40);
await page.mouse.move(pane.x + 600, f.y + f.height - 6, { steps: 4 });
await events('la souris passe de la grille au widget (par le bas)');
await page.mouse.click(f.x + 300, f.y + 15);
await events('clic dans le widget (retour du focus)');

// ── 2. Ce que le cadre sait de sa page.
say('referrer / origine de la page parente', await frame.evaluate(() => ({ referrer: document.referrer, ancestors: [...(location.ancestorOrigins || [])] })));
say('adresse de la page de Grist (vue de la page)', page.url());

// ── 3. Le widget fait bouger la grille : adresse de cellule (« lien vers cette cellule ») par la navigation du cadre parent, sur un clic de la personne.
const ids = await frame.evaluate(async () => {
  const s = await grist.docApi.fetchTable('_grist_Views_section');
  const c = await grist.docApi.fetchTable('_grist_Tables_column');
  return { section: s.id.find((id, i) => s.parentKey[i] === 'record' && s.parentId[i] > 0), cols: Object.fromEntries(c.label.map((l, i) => [l, c.id[i]])) };
});
const base = page.url().split('#')[0];
await page.evaluate(sel => { document.querySelector(sel).scrollLeft = 0; window.__marker = 'alive'; }, PANE);
await page.locator(`${PANE} .field`).first().click();
await page.waitForTimeout(400);
// Deux navigations de suite, avec l'adresse de départ (la seule que le widget pourrait connaître) : la 1re va à la colonne, la 2e recharge-t-elle la page ?
for (const [n, col] of [[1, 'Mois_40'], [2, 'Mois_20']]) {
  const target = `${base}#a1.s${ids.section}.r1.c${ids.cols[col]}`;
  const live = page.frames().find(x => /access=full/.test(x.url()));
  if (!live) { say(`navigation ${n} : plus de cadre de widget (la page se recharge)`); break; }
  await live.evaluate(u => { document.body.addEventListener('click', () => window.top.location.replace(u), { once: true }); }, target);
  await page.mouse.click(f.x + 300, f.y + 15); // un clic de la personne dans le widget
  await page.waitForTimeout(2500);
  say(`navigation ${n} vers ${col} : défilement de la grille, la page est-elle la même (marqueur gardé), adresse`, await page.evaluate(sel => [Math.round(document.querySelector(sel)?.scrollLeft ?? -1), window.__marker === 'alive', location.href], PANE));
}
await browser.close();
