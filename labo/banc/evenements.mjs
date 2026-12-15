// Sens grille → widget, en force : TOUS les événements que le navigateur sait émettre, écoutés dans le cadre du widget (fenêtre et document), plus les
// observateurs et l'état lisible à chaque image, pendant que la personne agit sur la grille voisine. Vrai Grist (grist-static), widget non lié puis lié.
//   node ../lab-server.mjs & ; node evenements.mjs
import { openLab } from '../lab.mjs';

const { browser, page, widgetFrame } = await openLab({});
let frame = await widgetFrame(/access=full/);
await frame.evaluate(n => grist.docApi.applyUserActions(Array.from({ length: n }, (_, i) => ['AddVisibleColumn', 'Projets', `Mois_${String(i + 1).padStart(2, '0')}`, { type: 'Numeric' }])), 60);
await frame.evaluate(() => grist.docApi.applyUserActions([['BulkAddRecord', 'Projets', Array(10).fill(null), {}]])); // la table du labo n'a que 2 lignes : il en faut pour cliquer plus bas
await page.waitForTimeout(2500);
const PANE = '.gridview_data_scroll';
const wait = ms => page.waitForTimeout(ms);
const box = await page.locator(PANE).boundingBox();

const listen = () => frame.evaluate(() => {
  const seen = window.banc = {};
  const note = kind => { seen[kind] = (seen[kind] || 0) + 1; };
  const names = new Set(['scrollend', 'focusin', 'focusout', 'visibilitychange', 'pageshow', 'pagehide', 'freeze', 'resume', 'storage', 'messageerror', 'deviceorientation', 'devicemotion', 'overscroll', 'gesturestart', 'gesturechange', 'mousewheel', 'DOMMouseScroll', 'fullscreenchange', 'pointerrawupdate', 'beforeinput', 'selectionchange', 'securitypolicyviolation']);
  for (const target of [window, document, document.documentElement, HTMLElement.prototype]) for (const key in target) if (key.startsWith('on')) names.add(key.slice(2));
  names.delete('message'); // les réponses de Grist aux appels du widget passent par là : on ne garde que ce que Grist POUSSE de lui-même (mtype 4)
  for (const name of names) window.addEventListener(name, () => note(name), { capture: true, passive: true });
  for (const name of names) document.addEventListener(name, () => note(name), { capture: true, passive: true });
  window.addEventListener('message', event => { if (event.data?.mtype === 4) note(`Grist pousse ${JSON.stringify(event.data.data).slice(0, 80)}`); else if (!event.data?.mtype) note('message hors API'); });
  new ResizeObserver(() => note('ResizeObserver')).observe(document.documentElement);
  new IntersectionObserver(() => note('IntersectionObserver'), { threshold: [0, 0.25, 0.5, 0.75, 1] }).observe(document.body);
  try { new PerformanceObserver(list => { for (const entry of list.getEntries()) note(`PerformanceObserver ${entry.entryType}`); }).observe({ entryTypes: PerformanceObserver.supportedEntryTypes.filter(type => !/resource|paint|navigation|long-animation-frame|longtask/.test(type)) }); } catch { /* sans objet */ }
  for (const name of ['scroll', 'resize', 'scrollend']) window.visualViewport?.addEventListener(name, () => note(`visualViewport ${name}`));
  for (const query of ['(hover: hover)', '(pointer: fine)', '(prefers-color-scheme: dark)', '(min-width: 600px)']) matchMedia(query).addEventListener('change', () => note(`media ${query}`));
  const snapshot = () => JSON.stringify({ focus: document.hasFocus(), visible: document.visibilityState, w: innerWidth, h: innerHeight, sx: screenX, sy: screenY, dpr: devicePixelRatio, frames: window.parent.length, active: navigator.userActivation.isActive, el: document.activeElement?.tagName, x: scrollX, y: scrollY });
  let state = snapshot();
  const loop = () => { const now = snapshot(); if (now !== state) { note(`état ${now}`); state = now; } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  return names.size;
});
const collect = () => frame.evaluate(() => { const copy = { ...window.banc }; for (const key of Object.keys(window.banc)) delete window.banc[key]; return copy; });
const grid = () => page.evaluate(pane => Math.round(document.querySelector(pane).scrollLeft), PANE);
const cell = (column, row = 3) => page.mouse.click(box.x + 60 + column * 100 + 40, box.y + 30 + row * 23 + 10);

const actions = [
  ['rien pendant 1,5 s (témoin)', async () => { await wait(1500); }],
  ['la souris entre dans le widget (témoin : doit être vu)', async () => { const f = await page.locator('iframe').first().boundingBox(); await page.mouse.move(f.x + 300, f.y + 12); await page.mouse.move(f.x + 320, f.y + 14); }],
  ['la fenêtre change de taille (témoin : doit être vu)', async () => { await page.setViewportSize({ width: 1200, height: 800 }); await wait(400); await page.setViewportSize({ width: 1280, height: 800 }); }],
  ['molette horizontale sur la grille', async () => { await page.mouse.move(box.x + 500, box.y + 200); for (let i = 0; i < 8; i++) { await page.mouse.wheel(150, 0); await wait(40); } }],
  ['molette verticale sur la grille', async () => { await page.mouse.move(box.x + 500, box.y + 200); for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 120); await wait(40); } await page.mouse.wheel(0, -600); }],
  ['glisser la barre de défilement horizontale de la grille', async () => { const y = box.y + box.height - 6; await page.mouse.move(box.x + 120, y); await page.mouse.down(); await page.mouse.move(box.x + 420, y, { steps: 12 }); await page.mouse.up(); }],
  ['défilement de la grille par programme (scrollLeft)', async () => { await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 2500; }, PANE); }],
  ['clic dans le widget (il prend le focus) puis clic dans une cellule de la grille', async () => { const f = await page.locator('iframe').first().boundingBox(); await page.mouse.click(f.x + 500, f.y + 14); await wait(300); await cell(4); }],
  ['clic dans une autre cellule, même ligne', async () => { await cell(7); }],
  ['clic dans une cellule d\'une autre ligne', async () => { await cell(5, 6); }],
  ['flèche droite × 15 dans la grille', async () => { for (let i = 0; i < 15; i++) await page.keyboard.press('ArrowRight'); }],
  ['Fin puis Début (clavier)', async () => { await page.keyboard.press('End'); await wait(300); await page.keyboard.press('Home'); }],
  ['Tab × 6', async () => { for (let i = 0; i < 6; i++) await page.keyboard.press('Tab'); }],
  ['clic sur un en-tête de colonne (sélection de la colonne)', async () => { await page.mouse.click(box.x + 60 + 3 * 100 + 40, box.y + 10); }],
  ['sélection d\'une plage à la souris', async () => { await page.mouse.move(box.x + 160, box.y + 60); await page.mouse.down(); await page.mouse.move(box.x + 560, box.y + 130, { steps: 8 }); await page.mouse.up(); }],
  ['la personne élargit une colonne (écrit dans le document)', async () => { const x = box.x + 53 + 3 * 100; await page.mouse.move(x, box.y + 10); await page.mouse.down(); await page.mouse.move(x + 40, box.y + 10, { steps: 6 }); await page.mouse.up(); }],
  ['la personne saisit une valeur dans une cellule (écrit dans le document)', async () => { await cell(5, 4); await page.keyboard.type('12'); await page.keyboard.press('Enter'); }],
  ['copier une cellule (Ctrl+C)', async () => { await cell(5, 4); await page.keyboard.press('Control+C'); }],
  ['menu contextuel sur une cellule puis Échap', async () => { await page.mouse.click(box.x + 60 + 4 * 100 + 40, box.y + 30 + 5 * 23 + 10, { button: 'right' }); await wait(300); await page.keyboard.press('Escape'); }],
];

for (const linked of [false, true]) {
  if (linked) {
    await frame.evaluate(async () => {
      const sections = await grist.docApi.fetchTable('_grist_Views_section');
      const own = sections.id[sections.parentKey.indexOf('custom')];
      const grid = sections.id.find((id, i) => sections.parentKey[i] === 'record' && sections.parentId[i] === sections.parentId[sections.id.indexOf(own)]);
      await grist.docApi.applyUserActions([['UpdateRecord', '_grist_Views_section', own, { linkSrcSectionRef: grid, linkSrcColRef: 0, linkTargetColRef: 0 }]]);
    });
    await wait(2000);
    frame = await widgetFrame(/access=full/);
  }
  const count = await listen();
  process.stdout.write(`\n=== widget ${linked ? 'LIÉ à la grille (« sélectionner par »)' : 'non lié'} : ${count} types d'événements écoutés, sur la fenêtre et le document ===\n`);
  await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 0; }, PANE);
  await wait(800);
  await collect();
  for (const [label, act] of actions) {
    const before = await grid();
    await act();
    await wait(700);
    const seen = await collect();
    const list = Object.entries(seen).map(([kind, n]) => `${kind}${n > 1 ? ` ×${n}` : ''}`);
    process.stdout.write(`${label} [grille ${before} → ${await grid()}] : ${list.length ? list.join(' | ') : 'RIEN'}\n`);
  }
}
await browser.close();
