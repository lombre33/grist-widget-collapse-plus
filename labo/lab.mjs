// Ouvre un VRAI Grist (grist-static 0.1.6) dans Chromium, ajoute le widget à la page de la table Projets, lui donne l'accès complet et le réduit
// en barre au-dessus de la vue table : le point de départ commun de run-collapse.mjs (les vérifications) et de capture-readme.mjs (les images).
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = dirname(fileURLToPath(import.meta.url));

export async function openLab({ lang = 'fr', scheme = 'light', scale = 1, width = 1280, check = () => {}, errors = [] } = {}) {
  const widget = `http://127.0.0.1:8911/index.html?language=${lang}`;
  // Playwright cache les barres de défilement en mode sans écran : on les remet, comme chez la personne (celle de la règle ne doit pas cacher les boutons).
  const browser = await chromium.launch({ args: ['--no-sandbox', '--font-render-hinting=none'], ignoreDefaultArgs: ['--hide-scrollbars'] });
  const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme, deviceScaleFactor: scale });
  const page = await context.newPage();
  // Le script d'API des widgets : celui de grist-static, enveloppé dans un eval(…) comme celui de docs.getgrist.com (faits vérifiés 27 de GFS).
  const pluginApi = await readFile(join(LAB, 'node_modules/grist-static/dist/grist-plugin-api.js'), 'utf8');
  await page.route(/^https:\/\/docs\.getgrist\.com\/grist-plugin-api\.js/, route => route.fulfill({
    status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'Access-Control-Allow-Origin': '*' },
    body: `var grist;\neval(${JSON.stringify(pluginApi)});`,
  }));
  page.on('console', m => { if (m.type() === 'error' && m.location().url.includes(':8911/')) errors.push(m.text()); });

  // La personne ouvre le document et ajoute le widget à la page de Projets, par son adresse.
  await page.goto('http://127.0.0.1:8910/lab.html', { waitUntil: 'load' });
  await page.waitForSelector('text=Projet Alpha', { timeout: 60000 });
  await page.locator('.test-dp-add-new').first().click();
  await page.locator('.test-dp-add-widget-to-page').click();
  await page.waitForTimeout(500);
  await page.locator('.test-wselect-type').filter({ hasText: /^Custom$/ }).click();
  await page.locator('.test-wselect-table-label').filter({ hasText: /^Projets$/i }).first().click();
  await page.getByText('Add to page', { exact: true }).click();
  await page.waitForTimeout(1500);
  await page.locator('.test-custom-widget-gallery-widget-name').filter({ hasText: 'Custom URL' }).click();
  await page.getByPlaceholder('Widget URL').click();
  await page.getByPlaceholder('Widget URL').pressSequentially(widget, { delay: 5 });
  await page.locator('.test-custom-widget-gallery-save').click();
  await page.waitForTimeout(800);
  await page.getByText('I confirm that I understand these warnings and accept the risks').click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.waitForTimeout(1500);

  const widgetFrame = async (re) => {
    for (let i = 0; i < 80; i++) {
      const f = page.frames().find(f => f.url().startsWith('http://127.0.0.1:8911/') && re.test(f.url()));
      if (f) return f;
      await page.waitForTimeout(250);
    }
    throw new Error('cadre du widget introuvable');
  };

  // Sans accès : le widget le dit (jamais un écran vide).
  let frame = await widgetFrame(/access=none/);
  await frame.waitForFunction(() => document.body.dataset.cp === 'no-access', null, { timeout: 20000 }).catch(() => {});
  check(await frame.evaluate(() => document.body.dataset.cp === 'no-access' && /accès complet|full document access/i.test(document.body.innerText)), 'sans accès : le widget dit quel accès donner');

  // La personne donne l'accès complet dans le panneau de droite.
  await page.locator('.test-right-opener').click().catch(() => {});
  await page.waitForTimeout(800);
  await page.locator('.test-right-panel').getByText('No document access', { exact: true }).first().click();
  await page.waitForTimeout(400);
  await page.getByText('Full document access', { exact: true }).last().click();
  await page.waitForTimeout(500);
  await page.locator('.test-right-opener').click().catch(() => {});
  frame = await widgetFrame(/access=full/);
  await frame.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 });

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
  return { browser, page, widgetFrame, frame };
}
