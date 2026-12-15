// Ouvre un VRAI Grist (grist-static 0.1.6) dans Chromium, ajoute le widget à la page de la table Projets, lui donne l'accès complet et le réduit
// en barre au-dessus de la vue table : le point de départ commun de run-collapse.mjs (les vérifications) et de capture-readme.mjs (les images).
import { chromium } from 'playwright';
import { readFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

// `publicUrl` : l'adresse publiée du widget, tapée telle quelle dans Grist (les images du README la montrent) mais servie par les fichiers du dépôt.
// `hooks` : { ready(page), before(locator), shot(ms) } pour les images ; appelés autour de chaque geste de la mise en place.
export async function openLab({ lang = 'fr', scheme = 'light', scale = 1, width = 1280, height = 800, publicUrl = '', hooks = {}, check = () => {}, errors = [], hostScripts = [], extension = '', console: seen } = {}) {
  const widget = publicUrl || `http://127.0.0.1:8911/index.html?language=${lang}`;
  const origin = new URL(widget).origin;
  // Playwright cache les barres de défilement en mode sans écran : on les remet, comme chez la personne (celle de la règle ne doit pas cacher les boutons).
  const args = ['--no-sandbox', '--font-render-hinting=none'];
  let browser, context;
  if (extension) { // une VRAIE extension (script de contenu, monde isolé), comme celle qu'installerait la personne : seul Chromium « nouveau mode sans écran » les charge
    context = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), 'collapse-lab-')), { channel: 'chromium', args: [...args, `--disable-extensions-except=${extension}`, `--load-extension=${extension}`], ignoreDefaultArgs: ['--hide-scrollbars'], viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: scale });
    browser = { close: () => context.close() };
  } else {
    browser = await chromium.launch({ args, ignoreDefaultArgs: ['--hide-scrollbars'] });
    context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: scale });
  }
  for (const path of hostScripts) await context.addInitScript({ path }); // un script utilisateur (Tampermonkey…) : il tourne dans la page de Grist, pas dans le widget
  const page = await context.newPage();
  // Le script d'API des widgets : celui de grist-static, enveloppé dans un eval(…) comme celui de docs.getgrist.com (faits vérifiés 27 de GFS).
  const pluginApi = await readFile(join(LAB, 'node_modules/grist-static/dist/grist-plugin-api.js'), 'utf8');
  await page.route(/^https:\/\/docs\.getgrist\.com\/grist-plugin-api\.js/, route => route.fulfill({
    status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'Access-Control-Allow-Origin': '*' },
    body: `var grist;\neval(${JSON.stringify(pluginApi)});`,
  }));
  // La galerie de widgets de Grist (hôte bloqué ici, et sans intérêt pour l'essai) : une galerie vide, sans message d'erreur.
  await page.route(/^https:\/\/gristlabs\.github\.io\//, route => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '[]' }));
  if (publicUrl) {
    const root = new URL(publicUrl).pathname;
    await page.route(url => url.href.startsWith(publicUrl), async route => {
      const file = new URL(route.request().url()).pathname.slice(root.length) || 'index.html';
      await route.fulfill({ status: 200, contentType: TYPES[file.slice(file.lastIndexOf('.'))] || 'text/plain', body: await readFile(join(LAB, '..', file)) });
    });
  }
  page.on('console', m => { seen?.push(`${m.type()} ${m.location().url.slice(0, 40)} ${m.text().slice(0, 140)}`); });
  page.on('console', m => { if (m.type() === 'error' && m.location().url.startsWith(origin)) errors.push(m.text()); });
  const tap = async locator => { await hooks.before?.(locator); await locator.click(); await hooks.shot?.(); };

  // La personne ouvre le document et ajoute le widget à la page de Projets, par son adresse.
  await page.goto('http://127.0.0.1:8910/lab.html', { waitUntil: 'load' });
  await page.waitForSelector('text=Projet Alpha', { timeout: 60000 });
  await hooks.ready?.(page);
  await tap(page.locator('.test-dp-add-new').first());
  await tap(page.locator('.test-dp-add-widget-to-page'));
  await page.waitForTimeout(500);
  await tap(page.locator('.test-wselect-type').filter({ hasText: /^Custom$/ }));
  await tap(page.locator('.test-wselect-table-label').filter({ hasText: /^Projets$/i }).first());
  await tap(page.getByText('Add to page', { exact: true }));
  await page.waitForTimeout(1500);
  await hooks.shot?.(1000);
  await tap(page.locator('.test-custom-widget-gallery-widget-name').filter({ hasText: 'Custom URL' }));
  await tap(page.getByPlaceholder('Widget URL'));
  await page.getByPlaceholder('Widget URL').pressSequentially(widget, { delay: 5 });
  await hooks.shot?.(1600);
  await tap(page.locator('.test-custom-widget-gallery-save'));
  await page.waitForTimeout(800);
  await tap(page.getByText('I confirm that I understand these warnings and accept the risks'));
  await tap(page.getByRole('button', { name: 'Confirm' }));
  await page.waitForTimeout(1500);

  const widgetFrame = async (re) => {
    for (let i = 0; i < 80; i++) {
      const f = page.frames().find(f => f.url().startsWith(`${origin}/`) && re.test(f.url()));
      if (f) return f;
      await page.waitForTimeout(250);
    }
    throw new Error('cadre du widget introuvable');
  };

  // Sans accès : le widget le dit (jamais un écran vide).
  let frame = await widgetFrame(/access=none/);
  await frame.waitForFunction(() => document.body.dataset.cp === 'no-access', null, { timeout: 20000 }).catch(() => {});
  check(await frame.evaluate(() => document.body.dataset.cp === 'no-access' && /accès complet|full document access/i.test(document.body.innerText)), 'sans accès : le widget dit quel accès donner');
  await hooks.shot?.(2200);

  // La personne donne l'accès complet dans le panneau de droite.
  await tap(page.locator('.test-right-opener')).catch(() => {});
  await page.waitForTimeout(800);
  await tap(page.locator('.test-right-panel').getByText('No document access', { exact: true }).first());
  await page.waitForTimeout(400);
  await tap(page.getByText('Full document access', { exact: true }).last());
  await page.waitForTimeout(500);
  frame = await widgetFrame(/access=full/);
  await frame.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 });
  await hooks.shot?.(1800);
  await page.locator('.test-right-opener').click().catch(() => {});

  // La personne glisse la section du widget au-dessus de la vue table et la réduit en barre (ici par la mise en page de la vue, ce que fait le glisser
  // de Grist). Grist reconstruit alors le cadre.
  await frame.evaluate(async () => {
    const s = await grist.docApi.fetchTable('_grist_Views_section');
    const v = await grist.docApi.fetchTable('_grist_Views');
    const grid = s.id.find((id, i) => s.parentKey[i] === 'record' && s.parentId[i] > 0);
    const custom = s.id.find((id, i) => s.parentKey[i] === 'custom');
    await grist.docApi.applyUserActions([['UpdateRecord', '_grist_Views', v.id[0], { layoutSpec: JSON.stringify({ children: [{ leaf: custom, size: 0.112 }, { leaf: grid, size: 0.888 }] }) }]]);
  }).catch(() => {});
  await page.waitForTimeout(1500);
  frame = await widgetFrame(/access=full/);
  await frame.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.mouse.move(width / 2, height - 60); // loin de tout : pas d'info-bulle de Grist dans l'image
  await hooks.shot?.(2400);
  return { browser, page, widgetFrame, frame };
}
