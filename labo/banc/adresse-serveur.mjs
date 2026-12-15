// Le saut vers une cellule demande l'adresse EXACTE de la page. Que peut en reconstruire le widget, sans rien lire de la page ?
//   origine et organisation : le jeton d'accès (baseUrl) ; page : sa propre vue ; nom du document dans l'adresse : une formule SELF_HYPERLINK().
import { openServer, state, ask, rest, SITE, GRIST, PANE } from './serveur.mjs';

const say = (title, value) => process.stdout.write(`${title} : ${typeof value === 'string' ? value : JSON.stringify(value)}\n`);
const { browser, page, doc, ids, frame } = await openServer({ name: `Étude d'été & Cœur n°${Date.now() % 1000}` });
const wait = ms => page.waitForTimeout(ms);
let probe = await frame();

// Ce que le widget reconstruit, avec ses seuls moyens (API des widgets, accès complet).
const rebuild = () => probe.evaluate(async () => {
  const token = await grist.docApi.getAccessToken({ readOnly: true });
  await grist.docApi.applyUserActions([['AddColumn', 'Projets', 'cp_adresse', { isFormula: true, type: 'Text', formula: 'SELF_HYPERLINK()' }]]);
  const table = await grist.docApi.fetchTable('Projets');
  await grist.docApi.applyUserActions([['RemoveColumn', 'Projets', 'cp_adresse']]);
  const sections = await grist.docApi.fetchTable('_grist_Views_section');
  const pages = await grist.docApi.fetchTable('_grist_Pages');
  const view = sections.parentId[sections.parentKey.indexOf('custom')];
  const first = pages.viewRef[pages.pagePos.indexOf(Math.min(...pages.pagePos))];
  const [, home, id] = token.baseUrl.match(/^(.*)\/api\/docs\/([^/]+)$/);
  const formula = table.cp_adresse[0];
  const slug = new URL(formula).pathname.split('/').filter(Boolean).pop();
  return { baseUrl: token.baseUrl, formule: formula, vue: view, premierePage: first, adresse: `${home}/${id}/${slug}/p/${view}`, sansPage: `${home}/${id}/${slug}` };
});
const mine = await rebuild();
say('adresse de la page', page.url());
say('ce que le widget reconstruit', mine);
say('IDENTIQUES', mine.adresse === page.url());

// Le saut avec l'adresse reconstruite (clic dans le widget, comme sur un nom de groupe).
const click = async () => { const box = await (await (await frame()).$('#b')).boundingBox(); await page.mouse.click(box.x + 5, box.y + 5); await wait(150); };
const jump = async (label, url, colId, settle = 2500) => {
  const before = await state(page);
  await click();
  await ask(page, SITE, { how: 'replace', url: `${url}#a1.s${ids.grid}.r1.c${ids.fields.find(f => f.colId === colId).colRef}` });
  await wait(settle);
  await page.waitForSelector(PANE, { timeout: 60000 });
  let after = await state(page);
  if (after.temoin !== before.temoin) { await page.waitForSelector('text=Projet', { timeout: 60000 }).catch(() => {}); await wait(2500); after = await state(page); }
  say(label, { rechargée: after.temoin !== before.temoin, gauche: `${before.left} → ${after.left}`, adresse: after.url.replace(GRIST, '') });
  return after.temoin !== before.temoin;
};
await jump('saut avec l\'adresse reconstruite (Mois_40)', mine.adresse, 'Mois_40');
await jump('2e saut (Mois_10)', mine.adresse, 'Mois_10');

// La personne renomme le document dans Grist (clic sur le nom en haut) : l'adresse de la page change, la formule aussi ?
await page.locator('.test-bc-doc').click();
await page.keyboard.press('Control+A');
await page.keyboard.type('Budget 2027');
await page.keyboard.press('Enter');
await wait(2500);
say('après renommage dans Grist, adresse de la page', page.url());
probe = await frame();
const renamed = await rebuild();
say('ce que le widget reconstruit après renommage', renamed.adresse);
say('IDENTIQUES après renommage', renamed.adresse === page.url());
const reloaded = await jump('saut juste après le renommage (Mois_30)', renamed.adresse, 'Mois_30', 5000);
if (reloaded) { probe = await frame(); say('après ce rechargement, le widget reconstruit', (await rebuild()).adresse); say('adresse de la page', page.url()); }

// La page du widget est la première du document, ouvert sans cliquer de page : l'adresse n'a pas de /p/<vue>.
await rest(page, doc, '/apply', 'POST', [['RemoveTable', 'Table1']]);
await page.goto(`${GRIST}/`, { waitUntil: 'load' });
await page.getByText('Budget 2027', { exact: true }).first().click();
await page.waitForSelector('text=Projet Alpha', { timeout: 60000 });
await wait(2500);
say('document ouvert depuis la liste, widget sur la première page', page.url());
probe = await frame();
const first = await rebuild();
say('ce que le widget reconstruit', { avecPage: first.adresse, sansPage: first.sansPage, vue: first.vue, premierePage: first.premierePage });
const r1 = await jump('saut avec /p/<vue> alors que l\'adresse n\'en a pas (Mois_40)', first.adresse, 'Mois_40', 5000);
say('  rechargée', r1);
await jump('  le même saut une 2e fois (Mois_20)', first.adresse, 'Mois_20', 5000);
await jump('  et une 3e (Mois_50)', first.adresse, 'Mois_50', 3000);
await browser.close();
