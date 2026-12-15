// Sens widget → grille sur un VRAI serveur Grist : le cadre du widget change l'adresse de la page de Grist pour y ajouter l'ancre d'une cellule
// (`#a1.s<section>.r<ligne>.c<colonne>`, le « lien vers la cellule » de Grist). Grist y porte alors le curseur, donc la grille.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node nav-serveur.mjs
import { openServer, state, ask, rest, SITE, GRIST, PANE } from './serveur.mjs';

const out = [];
const say = (title, value) => { out.push({ title, value }); process.stdout.write(`${title} : ${typeof value === 'string' ? value : JSON.stringify(value)}\n`); };
const { browser, page, doc, ids, frame } = await openServer();
const wait = ms => page.waitForTimeout(ms);
const field = colId => ids.fields.find(f => f.colId === colId);
const anchor = (colId, row = 1) => `#a1.s${ids.grid}.r${row}.c${field(colId).colRef}`;
const strip = url => url.replace(/#.*$/, '');

// 1. Ce que la page montre, et ce que le widget peut en savoir.
say('adresse à l\'ouverture depuis la liste', doc.opened);
say('adresse après la mise en place', page.url());
say('attributs du cadre', await page.evaluate(origin => { const f = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(origin)); return { sandbox: f.getAttribute('sandbox'), allow: f.getAttribute('allow'), referrerpolicy: f.getAttribute('referrerpolicy'), credentialless: f.credentialless }; }, SITE));
// 2. Page rechargée, AUCUN geste dans le cadre (et rien d'évalué dedans : Playwright y compterait comme un geste) : le navigateur laisse-t-il faire ?
const exact = strip(page.url());
let probe;
const trial = async (label, how, url, { settle = 2500, peek = true } = {}) => {
  const before = await state(page);
  await ask(page, SITE, { how, url });
  await wait(settle);
  await page.waitForSelector(PANE, { timeout: 60000 });
  let after = await state(page);
  if (after.temoin !== before.temoin) { await page.waitForSelector('text=Projet', { timeout: 60000 }).catch(() => {}); await wait(2500); after = await state(page); }
  probe = await frame();
  const note = peek ? await probe.evaluate(() => window.sonde.log.at(-1)).catch(() => null) : undefined;
  const result = { rechargée: after.temoin !== before.temoin, gauche: `${before.left} → ${after.left}`, haut: `${before.top} → ${after.top}`, curseur: after.cursor, adresse: after.url.replace(GRIST, ''), historique: `${before.history} → ${after.history}`, focus: after.focus, cadre: note };
  say(label, result);
  return { before, after, result };
};
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('text=Projet Alpha', { timeout: 60000 });
await frame();
await wait(2500);
await trial('SANS geste, replace(adresse exacte + ancre Mois_40)', 'replace', exact + anchor('Mois_40'), { peek: false });
await trial('SANS geste, href = adresse exacte + ancre Mois_30', 'href', exact + anchor('Mois_30'), { peek: false });
await trial('SANS geste, <a target=_top> vers Mois_20', 'anchor', exact + anchor('Mois_20'), { peek: false });
probe = await frame();
say('  ce que le cadre a noté (activation)', await probe.evaluate(() => window.sonde.log));

// 1 bis. Ce que le widget peut savoir de la page.
say('ce que le widget voit de la page', await probe.evaluate(async () => {
  const token = await grist.docApi.getAccessToken({ readOnly: true });
  const seen = {};
  for (const path of ['', '/tables', '/download/csv?tableId=Projets', '/download/table-schema?tableId=Projets', '/download/xlsx?tableId=Projets', '/snapshots', '/states', '/webhooks', '/usersForViewAs', '/access', '/attachments', '/timing', '/sql?q=select%201']) {
    seen[path || '(document)'] = await fetch(`${token.baseUrl}${path}${path.includes('?') ? '&' : '?'}auth=${token.token}`).then(async r => {
      const body = await r.text();
      return `${r.status} disposition=${r.headers.get('content-disposition')} nom du document dans la réponse=${/Essai[ -]d[ée]filement/.test(body)}`;
    }).catch(e => String(e).slice(0, 80));
  }
  const sections = await grist.docApi.fetchTable('_grist_Views_section');
  return { referrer: document.referrer, ancestors: [...(location.ancestorOrigins || [])], baseUrl: token.baseUrl, docName: await grist.docApi.getDocName(), views: [...new Set(sections.parentId.filter(Boolean))], rest: seen };
}));
await ask(page, SITE, { how: 'read' });
await wait(300);
say('lire l\'adresse de la page depuis le cadre', (await probe.evaluate(() => window.sonde.log.pop())));

// 3. Après un vrai clic dans le cadre (comme la personne qui clique un nom de groupe).
const click = async () => { const box = await (await (await frame()).$('#b')).boundingBox(); await page.mouse.click(box.x + 5, box.y + 5); await wait(150); };
const reset = async () => { await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 0; }, PANE); await wait(200); };
await click();
const first = await trial('clic puis replace(adresse exacte + ancre Mois_40)', 'replace', exact + anchor('Mois_40'));
say('adresse après le saut (Grist retire-t-il l\'ancre ?)', page.url().replace(GRIST, ''));
await click();
await trial('clic puis 2e saut, vers Mois_20 (retour à gauche)', 'replace', exact + anchor('Mois_20'));
await click();
await trial('clic puis saut vers la dernière colonne', 'replace', exact + anchor('Mois_60'));
await click();
await trial('clic puis saut vers la première colonne', 'replace', exact + anchor('Nom'));
await wait(6000);
await trial('6 s après le dernier clic (activation passée), saut vers Mois_30', 'replace', exact + anchor('Mois_30'));
await click();
await trial('clic puis href (et non replace) vers Mois_50 : l\'historique grossit-il ?', 'href', exact + anchor('Mois_50'));
await click();
await trial('clic puis window.open(_top) vers Mois_10', 'open', exact + anchor('Mois_10'));
await click();
await trial('clic puis lien <a target=_top> vers Mois_45', 'anchor', exact + anchor('Mois_45'));
await click();
await trial('clic puis top.location.hash = ancre (sans connaître l\'adresse)', 'hash', anchor('Mois_15'));

// 4. La ligne : la grille est descendue, le curseur est sur une ligne du bas. Le saut garde-t-il la hauteur ?
await page.evaluate(pane => { document.querySelector(pane).scrollTop = 500; }, PANE);
await wait(300);
const cell = await page.locator('.gridview_data_pane .gridview_row .field').nth(400).boundingBox().catch(() => null);
if (cell) await page.mouse.click(cell.x + 5, cell.y + 5);
await wait(600);
probe = await frame();
const row = await probe.evaluate(() => window.sonde.row);
say('ligne du curseur vue par le widget lié', row);
await click();
await trial(`clic puis saut vers Mois_55 sur la ligne du curseur (${row})`, 'replace', exact + anchor('Mois_55', row));
await click();
await trial('clic puis saut sans ligne (#a1.s.c)', 'replace', `${exact}#a1.s${ids.grid}.c${field('Mois_05').colRef}`);
await page.evaluate(pane => { document.querySelector(pane).scrollTop = 0; }, PANE);
await wait(300);
await click();
await trial(`curseur hors de l'écran (grille remontée), saut vers Mois_25 sur la ligne ${row}`, 'replace', exact + anchor('Mois_25', row));

// 5. Précision : « dernière colonne puis cible » met-il la cible au bord gauche ?
const lefts = []; let x = 0; for (const f of ids.fields) { lefts.push({ colId: f.colId, left: x }); x += f.width || 100; }
for (const target of ['Mois_12', 'Mois_33', 'Mois_58']) {
  await reset();
  await click();
  await ask(page, SITE, { how: 'replace', url: exact + anchor('Mois_60', row) });
  await wait(700);
  await ask(page, SITE, { how: 'replace', url: exact + anchor(target, row) });
  await wait(1500);
  const s = await state(page);
  say(`dernière colonne puis ${target}`, { gauche: s.left, attendu: lefts.find(l => l.colId === target).left, max: s.max, curseur: s.cursor, rechargée: s.temoin !== first.after.temoin });
}
// Deux sauts dans la même tâche (sans attendre) : le second gagne-t-il ?
await reset(); await click();
await ask(page, SITE, { how: 'replace', url: exact + anchor('Mois_60', row) });
await ask(page, SITE, { how: 'replace', url: exact + anchor('Mois_33', row) });
await wait(1800);
say('deux sauts sans attendre (Mois_60 puis Mois_33)', (({ left, cursor }) => ({ left, cursor }))(await state(page)));

// 6. Une adresse qui n'est pas exactement celle de la page : que se passe-t-il, et où retombe-t-on ?
const forms = {
  'forme /doc/<id>/p/<vue>': `${GRIST}/o/${doc.org}/doc/${doc.id}/p/${ids.view}`,
  'forme <id court>/<autre-nom>/p/<vue>': exact.replace(/\/([^/]+)(\/p\/\d+)?$/, '/autre-nom$2'),
  'même adresse avec /p/<vue> ajouté ou retiré': /\/p\/\d+$/.test(exact) ? exact.replace(/\/p\/\d+$/, '') : `${exact}/p/${ids.view}`,
};
for (const [label, url] of Object.entries(forms)) {
  await reset(); await click();
  const t = await trial(`${label} : ${url.replace(GRIST, '')}`, 'replace', url + anchor('Mois_40'), { settle: 6000 });
  await click();
  await trial('  … puis la même adresse une 2e fois', 'replace', url + anchor('Mois_20'), { settle: 6000 });
  await click();
  await trial('  … puis l\'adresse affichée après coup', 'replace', strip(page.url()) + anchor('Mois_50'), { settle: 4000 });
}
say('adresse finale', page.url().replace(GRIST, ''));
await browser.close();
