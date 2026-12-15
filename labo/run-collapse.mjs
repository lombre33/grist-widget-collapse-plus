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
// Playwright cache les barres de défilement en mode sans écran : on les remet, comme chez la personne (celle de la règle ne doit pas cacher les boutons).
const browser = await chromium.launch({ args: ['--no-sandbox', '--font-render-hinting=none'], ignoreDefaultArgs: ['--hide-scrollbars'] });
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

// Où sont les en-têtes de la vraie grille, et où le widget dessine : l'accolade d'un groupe ouvert couvre ses en-têtes (à 2 px près),
// le « + » d'un groupe replié tombe sur la jonction, la case d'une colonne est au milieu de son en-tête.
const headerBoxes = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.gridview_data_header .column_name')]
  .map(e => [e.querySelector('.test-column-title-text')?.textContent || '', e.getBoundingClientRect()]).map(([k, r]) => [k, { left: r.left, right: r.right }])));
const rulerBoxes = async () => {
  const o = (await (await frame.frameElement()).boundingBox()).x;
  return frame.evaluate(origin => [...document.querySelectorAll('.cp-bracket, .cp-closed')].map(b => {
    const r = (b.classList.contains('cp-closed') ? b.querySelector('.cp-group') : b).getBoundingClientRect();
    const closed = b.classList.contains('cp-closed');
    return { label: b.querySelector('.cp-label').textContent, closed, left: r.left + origin + (closed ? 11 : 0), right: r.right + origin };
  }), o);
};
const near = (a, b) => Math.abs(a - b) <= 2;
// Rien n'est coupé en bas du cadre : la barre tient dans la hauteur que la personne lui laisse (tout contrôle visible dans le cadre).
const clipped = () => frame.evaluate(() => [...document.querySelectorAll('button, input')].filter(e => !e.closest('[hidden]') && e.getBoundingClientRect().bottom > window.innerHeight + 0.5).map(e => e.id || e.className));

// Le widget ne voit pas le défilement horizontal de la grille : la règle se mesure à défilement 0, comme la grille.
const checkAlignment = async (when, expected) => {
  await frame.evaluate(() => { document.querySelector('.cp-groups').scrollLeft = 0; });
  await page.waitForTimeout(200);
  const h = await headerBoxes();
  const r = await rulerBoxes();
  for (const [label, first, last, closedBefore] of expected) {
    const b = r.find(x => x.label === label);
    if (!b) { check(false, `${when} : groupe ${label} absent de la règle`); continue; }
    if (closedBefore) check(b.closed && near(b.left, h[closedBefore].left), `${when} : « + » de ${label} sur la jonction avant ${closedBefore} (${Math.round(b.left)} / ${Math.round(h[closedBefore].left)})`);
    else check(!b.closed && near(b.left, h[first].left) && near(b.right, h[last].right), `${when} : accolade ${label} alignée sur ${first}…${last} (${Math.round(b.left)}–${Math.round(b.right)} / ${Math.round(h[first].left)}–${Math.round(h[last].right)})`);
  }
};
const isOpen = label => frame.evaluate(l => [...document.querySelectorAll('.cp-group')].find(b => b.querySelector('.cp-label').textContent === l)?.getAttribute('aria-expanded') === 'true', label);
const waitOpen = (label, open) => frame.waitForFunction(([l, o]) => [...document.querySelectorAll('.cp-group')].find(b => b.querySelector('.cp-label').textContent === l)?.getAttribute('aria-expanded') === String(o)
  && document.querySelector('.cp-group:disabled') === null, [label, open], { timeout: 15000 });
// Les en-têtes de la grille, après un court temps de repos, comparés à ceux d'avant tout repli.
const settled = async () => { await page.waitForTimeout(800); return headers(); };
const sameAsBefore = (now, what) => {
  const same = JSON.stringify(now) === JSON.stringify(headersBefore);
  check(same, `${what}${same ? '' : ' : ' + now.join(', ')}`);
};
const groupBtn = label => frame.locator('.cp-group', { has: frame.locator('.cp-label', { hasText: new RegExp(`^${label}$`) }) });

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
  const table = tables.includes('CollapsePlus_Groups') ? await grist.docApi.fetchTable('CollapsePlus_Groups') : null;
  const hidden = table ? Object.fromEntries(table.Label.map((label, i) => [label, table.Hidden[i] ? JSON.parse(table.Hidden[i]).length : 0])) : null;
  return { grid, fields: list, tables, pages, groups: table ? table.Label : null, hidden };
});
// Ce que la grille de Grist affiche vraiment (en-têtes des colonnes de la vue table).
const headers = () => page.locator('.gridview_data_header .column_name .test-column-title-text').allInnerTexts();

// Au départ : AUCUN groupe deviné (ni par préfixe, ni autrement) ; un bouton « Nouveau groupe » et une phrase.
check(await frame.locator('.cp-group').count() === 0, 'au départ : aucun groupe n’est deviné (pas de nom de colonne imposé)');
check(await frame.locator('#cp-new').isVisible() && /Nouveau groupe|New group/.test(await frame.locator('#cp-new').innerText()), 'au départ : un seul bouton « Nouveau groupe »');

// Une largeur et une option de champ propres à la vue, pour vérifier qu'elles reviennent.
const before0 = await meta();
const m20 = before0.fields.find(f => f.label === '2029_M20_Inv');
await frame.evaluate(id => grist.docApi.applyUserActions([['UpdateRecord', '_grist_Views_section_field', id, { width: 173, widgetOptions: JSON.stringify({ alignment: 'center' }) }]]), m20.id);
await page.waitForTimeout(500);
const before = await meta();
const headersBefore = await headers();
await page.waitForTimeout(4500); // la relecture du widget (4 s) voit la nouvelle largeur
// Pas de barre de défilement qui recouvre les noms : la native est masquée ; un trait de 2 px, au-dessus des boutons, n'apparaît qu'au survol.
const thin = await frame.evaluate(() => {
  const scroller = document.querySelector('.cp-groups');
  const thumb = document.querySelector('#cp-thumb').getBoundingClientRect();
  const top = Math.min(...[...document.querySelectorAll('button')].map(b => b.getBoundingClientRect().top));
  return { bar: scroller.offsetHeight - scroller.clientHeight, overflow: scroller.scrollWidth > scroller.clientWidth + 1, hidden: document.querySelector('#cp-thumb').hidden, thumbHeight: thumb.height, thumbBottom: thumb.bottom, top, rest: getComputedStyle(document.querySelector('#cp-thumb')).opacity, width: scroller.clientWidth, scrollWidth: scroller.scrollWidth };
});
check(thin.bar === 0 && thin.thumbHeight === 2 && thin.thumbBottom <= thin.top, `aucune barre native (${thin.bar} px) ; le repère fait ${thin.thumbHeight} px et reste au-dessus des boutons`);
check(thin.hidden === !thin.overflow, `le repère n'existe que si la règle déborde (${thin.scrollWidth} px de contenu pour ${thin.width} px de cadre)`);
check(thin.rest === '0', 'au repos le repère est invisible (opacité 0)');
await frame.locator('main').hover();
await page.waitForTimeout(400);
check(thin.hidden || Number(await frame.evaluate(() => getComputedStyle(document.querySelector('#cp-thumb')).opacity)) > 0.2, 'au survol le repère apparaît (fin et transparent)');
if (thin.overflow) {
  const frameBox = await (await frame.frameElement()).boundingBox();
  await page.mouse.move(frameBox.x + 200, frameBox.y + frameBox.height - 8);
  await page.mouse.wheel(0, 150);
  await page.waitForTimeout(300);
  check(await frame.evaluate(() => document.querySelector('.cp-groups').scrollLeft) > 0, 'la molette fait défiler la règle (sans barre à saisir)');
  await frame.evaluate(() => { document.querySelector('.cp-groups').scrollLeft = 0; });
}
const bandHeight = Math.round((await (await frame.frameElement()).boundingBox()).height);
check(bandHeight <= 30 && (await clipped()).length === 0, `un bandeau fin d'une seule ligne : ${bandHeight} px de haut, rien de coupé`);
await page.screenshot({ path: join(SHOTS, `collapse-0-depart-${LANG}-${SCHEME}.png`) });

// 1. Créer « Cofinancement » à la souris, sur la même ligne : « Nouveau groupe », cocher la première colonne puis Maj + clic sur la dernière,
// « → » : le nom se tape dans l'accolade, sur les colonnes choisies.
const pickBox = label => frame.locator(`.cp-pick[data-label="${label}"]`);
await frame.locator('#cp-new').click();
await frame.locator('.cp-pick').first().waitFor();
const h0 = await headerBoxes();
const o0 = (await (await frame.frameElement()).boundingBox()).x;
const boxes = await frame.evaluate(() => [...document.querySelectorAll('.cp-pick')].map(b => { const r = b.getBoundingClientRect(); return [b.dataset.label, r.left + r.width / 2]; }));
check(boxes.length === 13 && boxes.every(([label, x]) => h0[label] && x + o0 > h0[label].left && x + o0 < h0[label].right), `une case au milieu de chaque en-tête de la grille (${boxes.length} cases)`);
check(await frame.locator('#cp-next').isDisabled(), '« → » grisé tant que deux colonnes ne sont pas cochées');
check((await clipped()).length === 0, 'création d’un groupe : cases et boutons tiennent dans la ligne');
await page.screenshot({ path: join(SHOTS, `collapse-1-nouveau-groupe-${LANG}-${SCHEME}.png`) });
await pickBox('cofinancement').click();
await page.keyboard.down('Shift');
await pickBox('Cofinanceur_P').click();
await page.keyboard.up('Shift');
check(await frame.locator('.cp-pick:checked').count() === 4, 'Maj + clic : les 4 colonnes de « cofinancement » à « Cofinanceur_P » sont cochées');
await frame.locator('#cp-next').click();
await frame.locator('.cp-name').waitFor();
check(await frame.evaluate(() => document.activeElement?.classList.contains('cp-name')), 'le champ du nom a le focus');
{
  const h = await headerBoxes();
  const o = (await (await frame.frameElement()).boundingBox()).x;
  const r = await frame.evaluate(() => { const b = document.querySelector('.cp-bracket.is-draft').getBoundingClientRect(); return [b.left, b.right]; });
  check(near(r[0] + o, h['cofinancement'].left) && near(r[1] + o, h['Cofinanceur_P'].right), 'le nom se tape dans l’accolade, sur les 4 colonnes choisies');
}
check(await frame.locator('#cp-create').isDisabled(), '« ✓ » grisé tant qu’il n’y a pas de nom');
await page.keyboard.press('Escape');
check(await frame.locator('.cp-pick:checked').count() === 4, 'Échap dans le nom : retour aux cases, colonnes toujours cochées');
await frame.locator('#cp-next').click();
await frame.locator('.cp-name').fill('Cofinancement');
check(await frame.locator('#cp-create').isEnabled(), '« ✓ » s’active avec le nom');
await frame.locator('#cp-create').click();
await frame.locator('dialog[open]').waitFor({ timeout: 5000 });
check(await frame.evaluate(() => document.activeElement?.value === 'yes'), 'la question de la table a le focus sur « Créer la table »');
check((await clipped()).length === 0, 'la question de la table tient dans la ligne');
await page.screenshot({ path: join(SHOTS, `collapse-2-question-${LANG}-${SCHEME}.png`) });
await page.keyboard.press('Escape');
await page.waitForTimeout(800);
const refused = await meta();
check(refused.groups === null, 'Échap : aucune table créée');
check(await frame.locator('.cp-name').inputValue() === 'Cofinancement', 'le refus garde le nom tapé (rien à ressaisir)');
await frame.locator('#cp-create').click();
await frame.locator('dialog button[value=yes]').click();
await frame.waitForFunction(() => document.querySelector('.cp-group') !== null, null, { timeout: 15000 });
const created = await meta();
check(created.groups?.length === 1 && created.groups[0] === 'Cofinancement' && !created.tables.includes('CollapsePlus_State'), 'une seule table créée, une ligne de groupe');
check(created.pages === before.pages, `la table du widget n’ajoute aucune page (${before.pages} → ${created.pages})`);

// 2. Créer « 2029 » : la question ne revient pas ; Entrée dans le nom valide.
await frame.locator('#cp-new').click();
await frame.locator('.cp-pick').first().waitFor();
check(await pickBox('Cofinanceur_1').isDisabled(), 'une colonne déjà dans un groupe est grisée (une colonne, un groupe)');
await pickBox('2029_M10_Fonct').click();
await page.keyboard.down('Shift');
await pickBox('2029_M30_Pers').click();
await page.keyboard.up('Shift');
await frame.locator('#cp-next').click();
await frame.locator('.cp-name').fill('2029');
await page.keyboard.press('Enter');
await frame.waitForFunction(() => document.querySelectorAll('.cp-group').length === 2, null, { timeout: 15000 });
check(await frame.locator('dialog[open]').count() === 0, 'la question ne revient pas une fois la table créée');
await page.waitForTimeout(500);
await checkAlignment('départ (une colonne élargie à 173 px)', [['Cofinancement', 'cofinancement', 'Cofinanceur_P'], ['2029', '2029_M10_Fonct', '2029_M30_Pers']]);
check(JSON.stringify(await headers()) === JSON.stringify(headersBefore), 'créer des groupes ne change pas la grille');
check((await clipped()).length === 0, 'groupes créés : accolades et boutons tiennent dans la ligne');
await page.screenshot({ path: join(SHOTS, `collapse-3-groupes-${LANG}-${SCHEME}.png`) });

// 2 bis. Redimensionner à la main, à la vraie souris (poignée de l'en-tête) : la règle suit sans rien toucher, en moins de 2 s (le widget surveille les largeurs).
const dragWidth = async (label, dx) => {
  const handle = page.locator('.gridview_data_header .column_name', { has: page.locator('.test-column-title-text', { hasText: new RegExp(`^${label}`) }) }).locator('.ui-resizable-handle');
  const hb = await handle.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + dx / 2, hb.y + 5, { steps: 4 });
  await page.mouse.move(hb.x + hb.width / 2 + dx, hb.y + 5, { steps: 4 });
  await page.mouse.up();
  const started = Date.now();
  for (;;) {
    await frame.evaluate(() => { document.querySelector('.cp-groups').scrollLeft = 0; });
    const h = await headerBoxes();
    const r = await rulerBoxes();
    const group = r.find(x => x.label === 'Cofinancement');
    const done = group && near(group.left, h['cofinancement'].left) && near(group.right, h['Cofinanceur_P'].right);
    if (done || Date.now() - started > 4000) return { ms: Date.now() - started, done };
  }
};
const widen = await dragWidth('Cofinanceur_1', 60);
check(widen.done && widen.ms < 2000, `colonne élargie à la main (+60 px) : l’accolade suit en ${widen.ms} ms`);
const narrow = await dragWidth('Cofinanceur_P', -30);
check(narrow.done && narrow.ms < 2000, `colonne rétrécie à la main (−30 px) : l’accolade suit en ${narrow.ms} ms`);
await checkAlignment('après redimensionnement à la main', [['Cofinancement', 'cofinancement', 'Cofinanceur_P'], ['2029', '2029_M10_Fonct', '2029_M30_Pers']]);
await page.screenshot({ path: join(SHOTS, `collapse-3b-redimensionne-${LANG}-${SCHEME}.png`) });

// 3. Replier « 2029 » : plus de question ; les colonnes partent de la vraie grille.
await groupBtn('2029').click();
await waitOpen('2029', false);
await page.waitForTimeout(800);
const collapsed = await meta();
const headersCollapsed = await headers();
check(!headersCollapsed.some(h => h.startsWith('2029_')), 'replié : la grille de Grist ne montre plus les colonnes 2029');
check(headersCollapsed.includes('Cofinanceur_1') && headersCollapsed.includes('Convention_d'), 'replié : les autres colonnes restent');
check(collapsed.hidden['2029'] === 3, `replié : la ligne du groupe garde ses 3 colonnes (${collapsed.hidden['2029']})`);
await checkAlignment('2029 replié', [['Cofinancement', 'cofinancement', 'Cofinanceur_P'], ['2029', null, null, 'Convention_d']]);
await page.screenshot({ path: join(SHOTS, `collapse-4-replie-${LANG}-${SCHEME}.png`) });

// 4. Déplier : ordre, largeur et options reviennent.
await groupBtn('2029').click();
await waitOpen('2029', true);
await page.waitForTimeout(800);
const expanded = await meta();
check(JSON.stringify(await headers()) === JSON.stringify(headersBefore), 'déplié : la grille montre les mêmes en-têtes dans le même ordre');
const back = expanded.fields.find(f => f.label === '2029_M20_Inv');
check(back.width === 173 && JSON.parse(back.options || '{}').alignment === 'center', `déplié : largeur (${back.width}) et options de champ (${back.options}) reviennent`);
check(expanded.hidden['2029'] === 0, 'déplié : plus rien de gardé dans la ligne du groupe');
await checkAlignment('déplié', [['2029', '2029_M10_Fonct', '2029_M30_Pers']]);

// 5. Tout replier puis tout déplier, au clavier : deux « + » voisins ne se recouvrent pas.
await frame.locator('#cp-all').focus();
await page.keyboard.press('Enter');
await waitOpen('2029', false);
await waitOpen('Cofinancement', false);
await page.waitForTimeout(500);
const allClosed = await headers();
check(!allClosed.some(h => /^(2029_|Cofinanceur_|cofinanceur_|cofinancement)/.test(h)), 'Tout replier (clavier) : les deux groupes partent de la grille');
const plus = await frame.evaluate(() => [...document.querySelectorAll('.cp-closed .cp-group')].map(b => { const r = b.getBoundingClientRect(); return [b.querySelector('.cp-label').textContent, r.left, r.right]; }));
check(plus.length === 2 && (plus[0][2] <= plus[1][1] || plus[1][2] <= plus[0][1]), `deux groupes repliés au même endroit : leurs « + » se suivent sans se recouvrir (${plus.map(p => p[0]).join(', ')})`);
await page.screenshot({ path: join(SHOTS, `collapse-5-tout-replie-${LANG}-${SCHEME}.png`) });
await frame.locator('#cp-all').focus();
await page.keyboard.press('Enter');
await waitOpen('2029', true);
await waitOpen('Cofinancement', true);
sameAsBefore(await settled(), 'Tout déplier : la grille revient à l’identique');

// 6. Deux groupes voisins repliés, dépliés un par un dans l'ordre inverse : l'ordre d'origine revient.
const toggle = async (label, open) => { await groupBtn(label).click(); await waitOpen(label, open); };
await toggle('2029', false);
await toggle('Cofinancement', false);
await toggle('Cofinancement', true);
await toggle('2029', true);
sameAsBefore(await settled(), 'deux groupes voisins dépliés un par un : même ordre');

// 7. Rechargement du cadre (Grist le fait à chaque changement d'accès) : groupes et état replié relus depuis le document.
await toggle('2029', false);
await frame.evaluate(() => location.reload());
await page.waitForTimeout(500);
frame = await widgetFrame(/access=full/);
await frame.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 });
check(!(await isOpen('2029')) && await isOpen('Cofinancement'), 'après rechargement : les groupes sont là et « 2029 » est toujours replié');

// 8. Supprimer un groupe replié : il se déplie d'abord, aucune colonne perdue.
await frame.locator('.cp-closed', { has: frame.locator('.cp-label', { hasText: /^2029$/ }) }).hover();
await frame.locator('.cp-closed .cp-del').click();
await frame.waitForFunction(() => document.querySelectorAll('.cp-group').length === 1, null, { timeout: 15000 });
await page.waitForTimeout(800);
const deleted = await meta();
check(JSON.stringify(await headers()) === JSON.stringify(headersBefore) && deleted.groups.length === 1, 'supprimer « 2029 » replié : ses colonnes reviennent, la ligne de groupe part');

// 9. Échap pendant la création annule sans rien écrire.
await frame.locator('#cp-new').click();
await pickBox('Part Idex').click();
await page.keyboard.press('Escape');
await frame.locator('#cp-new').waitFor();
check(await frame.locator('.cp-pick').count() === 0 && (await meta()).groups.length === 1, 'Échap pendant « Nouveau groupe » : annulé, rien d’écrit');

// 10. Beaucoup de lignes : la colonne des numéros de ligne ne bouge pas (mesuré aussi avec 21 500 lignes), la règle reste alignée.
await frame.evaluate(async () => { const n = 1500; await grist.docApi.applyUserActions([['BulkAddRecord', 'Projets', Array(n).fill(null), { Nom: Array(n).fill('x') }]]); });
await page.waitForTimeout(2500);
await checkAlignment('1 500 lignes', [['Cofinancement', 'cofinancement', 'Cofinanceur_P']]);

check(errors.length === 0, `console du widget sans erreur${errors.length ? ' : ' + errors.join(' / ') : ''}`);
await browser.close();
const failed = checks.filter(c => !c.ok).length;
process.stdout.write(`\n${failed ? 'ÉCHEC' : 'OK'} : ${checks.length - failed}/${checks.length} vérifications (${LANG}, ${SCHEME})\n`);
process.exit(failed ? 1 : 0);
