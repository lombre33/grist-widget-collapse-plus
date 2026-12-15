// Essai dans un VRAI Grist (grist-static 0.1.6), à la vraie souris et au vrai clavier (consignes de dev Grist Factory, sections 4 et 8).
// Le widget est posé sur la page de la table Projets, à côté de sa vue table, avec l'accès complet ; on replie et déplie le groupe « 2029 »
// et on vérifie dans la vraie grille de Grist (en-têtes affichés) et dans les métadonnées (ordre, largeur, options de champ).
// Lancer : `npm install` puis `node lab-server.mjs &` puis `node run-collapse.mjs` (LAB_LANG=fr|en, LAB_SCHEME=light|dark).
import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(LAB, 'shots');
const LANG = process.env.LAB_LANG === 'en' ? 'en' : 'fr';
const SCHEME = process.env.LAB_SCHEME === 'dark' ? 'dark' : 'light';
const WIDGET = `http://127.0.0.1:8911/index.html?language=${LANG}`;
const checks = [];
const check = (ok, what) => { checks.push({ ok: Boolean(ok), what }); process.stdout.write(`${ok ? 'OK    ' : 'ÉCHEC '} ${what}\n`); };
const errors = [];

await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox', '--font-render-hinting=none'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: SCHEME });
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
await page.getByPlaceholder('Widget URL').pressSequentially(WIDGET, { delay: 5 });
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

const meta = () => frame.evaluate(async () => {
  const sections = await grist.docApi.fetchTable('_grist_Views_section');
  const fields = await grist.docApi.fetchTable('_grist_Views_section_field');
  const cols = await grist.docApi.fetchTable('_grist_Tables_column');
  const tables = await grist.docApi.listTables();
  const pages = (await grist.docApi.fetchTable('_grist_Pages')).id.length;
  const grid = sections.id.find((id, i) => sections.parentKey[i] === 'record' && sections.parentId[i] > 0);
  const label = ref => cols.label[cols.id.indexOf(ref)];
  const list = fields.id.map((id, i) => ({ id, parentId: fields.parentId[i], label: label(fields.colRef[i]), pos: fields.parentPos[i], width: fields.width[i], options: fields.widgetOptions[i] }))
    .filter(f => f.parentId === grid).sort((a, b) => a.pos - b.pos);
  const state = tables.includes('CollapsePlus_State') ? (await grist.docApi.fetchTable('CollapsePlus_State')).id.length : null;
  return { grid, fields: list, tables, pages, state };
});
// Ce que la grille de Grist affiche vraiment (en-têtes des colonnes de la vue table).
const headers = () => page.locator('.gridview_data_header .column_name .test-column-title-text').allInnerTexts();

const buttons = await frame.locator('.cp-group').allInnerTexts();
check(buttons.length === 2 && /Cofinanceur/.test(buttons[0]) && /2029/.test(buttons[1]), `deux groupes trouvés : ${buttons.map(b => b.replace(/\s+/g, ' ')).join(' | ')}`);

// Une largeur et une option de champ propres à la vue, pour vérifier qu'elles reviennent.
const before0 = await meta();
const m20 = before0.fields.find(f => f.label === '2029_M20_Inv');
await frame.evaluate(id => grist.docApi.applyUserActions([['UpdateRecord', '_grist_Views_section_field', id, { width: 173, widgetOptions: JSON.stringify({ alignment: 'center' }) }]]), m20.id);
await page.waitForTimeout(500);
const before = await meta();
const headersBefore = await headers();
check(headersBefore.includes('2029_M10_Fonct'), `la grille montre les colonnes 2029 au départ (${headersBefore.length} en-têtes)`);
await page.screenshot({ path: join(SHOTS, `collapse-0-depart-${LANG}-${SCHEME}.png`) });

// 1. Replier « 2029 » : la question de la table ; Échap refuse, rien n'est écrit.
const btn2029 = frame.locator('.cp-group', { hasText: '2029' });
await btn2029.click();
await frame.locator('#cp-ask:not([hidden])').waitFor({ timeout: 5000 });
check(await frame.evaluate(() => document.activeElement?.id === 'cp-ask-yes'), 'la question a le focus sur « Créer la table »');
await page.screenshot({ path: join(SHOTS, `collapse-1-question-${LANG}-${SCHEME}.png`) });
await page.keyboard.press('Escape');
await page.waitForTimeout(800);
const refused = await meta();
check(refused.state === null && refused.fields.length === before.fields.length, 'Échap : aucune table créée, aucune colonne repliée');

// 2. Replier « 2029 » et accepter.
await btn2029.click();
await frame.locator('#cp-ask-yes').click();
await frame.waitForFunction(() => document.querySelector('.cp-group[data-group="2029"]')?.getAttribute('aria-expanded') === 'false', null, { timeout: 15000 });
await page.waitForTimeout(800);
const collapsed = await meta();
const headersCollapsed = await headers();
check(!headersCollapsed.some(h => h.startsWith('2029_')), 'replié : la grille de Grist ne montre plus les colonnes 2029');
check(headersCollapsed.includes('Cofinanceur_1') && headersCollapsed.includes('Convention_d'), 'replié : les autres colonnes restent');
check(collapsed.state === 3, `replié : 3 lignes dans CollapsePlus_State (${collapsed.state})`);
check(collapsed.pages === before.pages, `la table d'état n'ajoute aucune page (${before.pages} → ${collapsed.pages})`);
await page.screenshot({ path: join(SHOTS, `collapse-2-replie-${LANG}-${SCHEME}.png`) });

// 3. Déplier : ordre, largeur et options reviennent.
await btn2029.click();
await frame.waitForFunction(() => document.querySelector('.cp-group[data-group="2029"]')?.getAttribute('aria-expanded') === 'true', null, { timeout: 15000 });
await page.waitForTimeout(800);
const expanded = await meta();
const headersExpanded = await headers();
check(JSON.stringify(headersExpanded) === JSON.stringify(headersBefore), 'déplié : la grille montre les mêmes en-têtes dans le même ordre');
check(JSON.stringify(expanded.fields.map(f => f.label)) === JSON.stringify(before.fields.map(f => f.label)), 'déplié : même ordre des champs');
const back = expanded.fields.find(f => f.label === '2029_M20_Inv');
check(back.width === 173 && JSON.parse(back.options || '{}').alignment === 'center', `déplié : largeur (${back.width}) et options de champ (${back.options}) reviennent`);
check(expanded.state === 0, 'déplié : CollapsePlus_State vide');

// 4. Tout replier puis tout déplier, au clavier.
await frame.locator('.cp-all').focus();
await page.keyboard.press('Enter');
await frame.waitForFunction(() => [...document.querySelectorAll('.cp-group')].every(b => b.getAttribute('aria-expanded') === 'false'), null, { timeout: 15000 });
const allClosed = await headers();
check(!allClosed.some(h => /^(2029_|Cofinanceur_|cofinanceur_)/.test(h)), 'Tout replier (clavier) : les deux groupes partent de la grille');
await page.screenshot({ path: join(SHOTS, `collapse-3-tout-replie-${LANG}-${SCHEME}.png`) });
await frame.locator('.cp-all').focus();
await page.keyboard.press('Enter');
await frame.waitForFunction(() => [...document.querySelectorAll('.cp-group')].every(b => b.getAttribute('aria-expanded') === 'true'), null, { timeout: 15000 });
await page.waitForTimeout(800);
const headersAll = await headers();
check(JSON.stringify(headersAll) === JSON.stringify(headersBefore), `Tout déplier : la grille revient à l’identique${JSON.stringify(headersAll) === JSON.stringify(headersBefore) ? '' : ' : ' + headersAll.join(', ')}`);

// 4 bis. Deux groupes voisins repliés, dépliés un par un dans l'ordre inverse : l'ordre d'origine revient.
const toggle = async (key, expanded) => {
  await frame.locator(`.cp-group[data-group="${key}"]`).click();
  await frame.waitForFunction(([k, e]) => document.querySelector(`.cp-group[data-group="${k}"]`)?.getAttribute('aria-expanded') === e && document.querySelector('.cp-group:disabled') === null, [key, String(expanded)], { timeout: 15000 });
};
await toggle('2029', false);
await toggle('cofinanceur', false);
await toggle('cofinanceur', true);
await toggle('2029', true);
await page.waitForTimeout(800);
const oneByOne = await headers();
check(JSON.stringify(oneByOne) === JSON.stringify(headersBefore), `deux groupes voisins dépliés un par un : même ordre${JSON.stringify(oneByOne) === JSON.stringify(headersBefore) ? '' : ' : ' + oneByOne.join(', ')}`);

// 5. Rechargement du cadre (Grist le fait à chaque changement d'accès) : l'état replié est relu depuis le document.
await btn2029.click();
await frame.waitForFunction(() => document.querySelector('.cp-group[data-group="2029"]')?.getAttribute('aria-expanded') === 'false', null, { timeout: 15000 });
await frame.evaluate(() => location.reload());
await page.waitForTimeout(500);
frame = await widgetFrame(/access=full/);
await frame.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 });
check(await frame.locator('.cp-group[data-group="2029"]').getAttribute('aria-expanded') === 'false', 'après rechargement : « 2029 » est toujours replié');
await frame.locator('.cp-group[data-group="2029"]').click();
await frame.waitForFunction(() => document.querySelector('.cp-group[data-group="2029"]')?.getAttribute('aria-expanded') === 'true', null, { timeout: 15000 });

check(errors.length === 0, `console du widget sans erreur${errors.length ? ' : ' + errors.join(' / ') : ''}`);
await browser.close();
const failed = checks.filter(c => !c.ok).length;
process.stdout.write(`\n${failed ? 'ÉCHEC' : 'OK'} : ${checks.length - failed}/${checks.length} vérifications (${LANG}, ${SCHEME})\n`);
process.exit(failed ? 1 : 0);
