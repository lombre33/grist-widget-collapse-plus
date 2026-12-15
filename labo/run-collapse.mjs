// Essai dans un VRAI Grist (grist-static 0.1.6), à la vraie souris et au vrai clavier (consignes de dev Grist Factory, sections 4 et 8).
// Le widget est posé sur la page de la table Projets, à côté de sa vue table, avec l'accès complet ; on replie et déplie le groupe « 2029 »
// et on vérifie dans la vraie grille de Grist (en-têtes affichés) et dans les métadonnées (ordre, largeur, options de champ).
// Lancer : `npm install` puis `node lab-server.mjs &` puis `node run-collapse.mjs` (LAB_LANG=fr|en, LAB_SCHEME=light|dark).
import { mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openLab } from './lab.mjs';

const LAB = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(LAB, 'shots');
const LANG = process.env.LAB_LANG === 'en' ? 'en' : 'fr';
const SCHEME = process.env.LAB_SCHEME === 'dark' ? 'dark' : 'light';
const checks = [];
const check = (ok, what) => { checks.push({ ok: Boolean(ok), what }); process.stdout.write(`${ok ? 'OK    ' : 'ÉCHEC '} ${what}\n`); };
const errors = [];

await mkdir(SHOTS, { recursive: true });
const { browser, page, widgetFrame, frame: firstFrame } = await openLab({ lang: LANG, scheme: SCHEME, check, errors });
let frame = firstFrame;

// Où sont les en-têtes de la vraie grille, et où le widget dessine : l'accolade d'un groupe ouvert couvre ses en-têtes (à 2 px près),
// le « + » d'un groupe replié tombe sur la jonction, la case d'une colonne est au milieu de son en-tête.
const headerBoxes = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.gridview_data_header .column_name')]
  .map(e => [e.querySelector('.test-column-title-text')?.textContent || '', e.getBoundingClientRect()]).map(([k, r]) => [k, { left: r.left, right: r.right }])));
const rulerBoxes = async () => {
  const o = (await (await frame.frameElement()).boundingBox()).x;
  return frame.evaluate(origin => [...document.querySelectorAll('.cp-bracket, .cp-closed')].map(b => {
    const r = b.getBoundingClientRect();
    return { label: b.querySelector('.cp-label').textContent, closed: b.classList.contains('cp-closed'), left: r.left + origin, right: r.right + origin };
  }), o);
};
const near = (a, b) => Math.abs(a - b) <= 2;
// Rien n'est coupé en bas du cadre : la barre tient dans la hauteur que la personne lui laisse (tout contrôle visible dans le cadre).
const clipped = () => frame.evaluate(() => [...document.querySelectorAll('button, input')].filter(e => !e.closest('[hidden]') && e.getBoundingClientRect().bottom > window.innerHeight + 0.5).map(e => e.id || e.className));

// Rien ne recouvre un nom : les boutons de groupe et de la marge ne se chevauchent pas, restent dans le cadre, et un nom d'accolade est au-dessus de son filet.
const overlaps = () => frame.evaluate(() => {
  const boxes = [...document.querySelectorAll('.cp-group, .cp-tool, .cp-name, .cp-pick:not(:disabled)')].filter(e => !e.closest('[hidden]')).map(e => [e.className.split(' ')[0] + ' ' + (e.textContent.trim() || e.id || e.dataset.label || ''), e.getBoundingClientRect(), e]);
  const clash = [];
  for (const [i, [nameA, a, ea]] of boxes.entries()) for (const [nameB, b] of boxes.slice(i + 1)) {
    if (ea.classList.contains('cp-pick')) continue; // les cases se touchent à 2 px près, sans se chevaucher : mesuré à part
    if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) clash.push(`${nameA} / ${nameB}`);
  }
  const above = [...document.querySelectorAll('.cp-bracket:not(.is-draft)')].filter(b => b.querySelector('.cp-group').getBoundingClientRect().bottom > b.getBoundingClientRect().bottom - parseFloat(getComputedStyle(b).paddingBottom) + 0.5)
    .map(b => `${b.querySelector('.cp-label').textContent} sur son filet`);
  const outside = boxes.filter(([, r]) => r.top < -0.5 || r.bottom > window.innerHeight + 0.5).map(([name]) => `${name} hors du cadre`);
  return [...clash, ...above, ...outside];
});
const noOverlap = async what => { const found = await overlaps(); check(found.length === 0, `${what} : rien ne se recouvre${found.length ? ' (' + found.join(' ; ') + ')' : ''}`); };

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

// Contraste (charte : 4,5:1 au moins pour tout texte, clair et sombre) : la couleur calculée du texte contre le pixel réellement affiché à côté, fond composé avec celui de Grist.
const probe = await page.context().newPage();
const pixel = async (x, y) => {
  const png = (await page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 } })).toString('base64');
  return probe.evaluate(async data => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, 1, 1).data];
  }, png);
};
const luminance = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + .05) / (lo + .05); };
// Le texte de `selector` (sa couleur calculée) contre le fond relevé à `dx, dy` du coin haut gauche de `ground` (par défaut l'élément lui-même).
const contrastOf = async (selector, ground = selector, [dx, dy] = [1, 1]) => {
  const o = await (await frame.frameElement()).boundingBox();
  const { color, box } = await frame.evaluate(([text, back]) => ({ color: getComputedStyle(document.querySelector(text)).color, box: (() => { const r = document.querySelector(back).getBoundingClientRect(); return [r.left, r.top]; })() }), [selector, ground]);
  const fg = color.match(/\d+/g).slice(0, 3).map(Number);
  return ratio(fg, (await pixel(o.x + box[0] + dx, o.y + box[1] + dy)).slice(0, 3));
};
const contrastCheck = async (what, selector, ...rest) => { const value = await contrastOf(selector, ...rest); check(value >= 4.5, `contraste ${what} : ${value.toFixed(2)}:1 (4,5:1 au moins)`); };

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
// Pas de barre de défilement, ni native ni dessinée : la règle se fait glisser à la main sur un endroit vide, ou à la molette ; elle ne cache aucun nom.
const bar = await frame.evaluate(() => { const s = document.querySelector('.cp-groups'); return { native: s.offsetHeight - s.clientHeight, overflow: s.scrollWidth > s.clientWidth + 1, cursor: getComputedStyle(s).cursor, thumb: document.querySelector('#cp-thumb') !== null }; });
check(bar.native === 0 && !bar.thumb, `aucune barre de défilement (native : ${bar.native} px, dessinée : ${bar.thumb ? 'oui' : 'non'})`);
check(bar.overflow && bar.cursor === 'grab', `la règle déborde du cadre : le curseur annonce qu'on peut la saisir (${bar.cursor})`);
{
  const frameBox = await (await frame.frameElement()).boundingBox();
  await frame.evaluate(() => { document.querySelector('.cp-groups').scrollLeft = 0; });
  const [x, y] = [frameBox.x + 500, frameBox.y + frameBox.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y, { steps: 4 });
  const during = await frame.evaluate(() => ({ scroll: document.querySelector('.cp-groups').scrollLeft, cursor: getComputedStyle(document.querySelector('.cp-groups')).cursor }));
  await page.mouse.move(x - 120, y, { steps: 4 });
  await page.mouse.up();
  const dragged = await frame.evaluate(() => ({ scroll: document.querySelector('.cp-groups').scrollLeft, panning: document.querySelector('.cp-groups').classList.contains('is-panning') }));
  check(Math.abs(dragged.scroll - 120) <= 2 && during.cursor === 'grabbing' && !dragged.panning, `glisser un endroit vide fait défiler la règle d'autant (${Math.round(dragged.scroll)} px pour 120 px de glissé) ; relâché, elle n'est plus saisie`);
  await frame.evaluate(() => { document.querySelector('.cp-groups').scrollLeft = 0; });
  await page.mouse.move(frameBox.x + 200, frameBox.y + frameBox.height - 8);
  await page.mouse.wheel(0, 150);
  await page.waitForTimeout(300);
  check(await frame.evaluate(() => document.querySelector('.cp-groups').scrollLeft) > 0, 'la molette fait aussi défiler la règle');
  await frame.evaluate(() => { document.querySelector('.cp-groups').scrollLeft = 0; });
}
const bandHeight = Math.round((await (await frame.frameElement()).boundingBox()).height);
check(bandHeight <= 30 && (await clipped()).length === 0, `un bandeau fin d'une seule ligne : ${bandHeight} px de haut, rien de coupé`);
await noOverlap('au départ');
await contrastCheck('du bouton « Nouveau groupe »', '#cp-new');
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
{
  // Une case est aussi large que sa colonne (à 2 px près de marge) : on peut cliquer n'importe où sur la colonne.
  const wide = await frame.evaluate(() => [...document.querySelectorAll('.cp-pick')].map(b => { const r = b.getBoundingClientRect(); return [b.dataset.label, r.left, r.right]; }));
  const o = (await (await frame.frameElement()).boundingBox()).x;
  check(wide.every(([label, left, right]) => near(left + o, h0[label].left + 1) && near(right + o, h0[label].right - 1)), 'chaque case couvre toute la largeur de son en-tête');
}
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
await noOverlap('création, nom du groupe');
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
await noOverlap('groupes créés');
await contrastCheck('du nom d’un groupe ouvert', '.cp-bracket .cp-label', '.cp-bracket .cp-label');
await page.screenshot({ path: join(SHOTS, `collapse-3-groupes-${LANG}-${SCHEME}.png`) });
// Un groupe qui dépasse à gauche de la règle garde son nom visible (collant) : on rétrécit la règle à 420 px et on la fait défiler 150 px au-delà du début du groupe.
const sticky = await frame.evaluate(async () => {
  const bar = document.querySelector('.cp-bar');
  const scroller = document.querySelector('.cp-groups');
  const group = document.querySelector('.cp-bracket');
  bar.style.width = '420px';
  scroller.scrollLeft = group.offsetLeft + 150;
  await new Promise(done => setTimeout(done, 100));
  const label = group.querySelector('.cp-group').getBoundingClientRect();
  const edge = scroller.getBoundingClientRect();
  const result = { shift: label.left - edge.left, inside: label.right <= group.getBoundingClientRect().right + 0.5 };
  bar.style.width = '';
  scroller.scrollLeft = 0;
  return result;
});
check(Math.abs(sticky.shift) <= 1 && sticky.inside, `un groupe qui dépasse à gauche garde son nom au bord de la règle (écart ${sticky.shift.toFixed(1)} px)`);

// Plus bas ou plus haut que prévu (la personne règle la hauteur de la section à la main) : les contrôles se resserrent, rien n'est coupé ni recouvert.
{
  const holder = await frame.frameElement();
  for (const height of [22, 24, 26, 28, 44]) {
    await holder.evaluate((element, h) => { element.style.height = `${h}px`; }, height);
    await page.waitForTimeout(150);
    const found = [...await overlaps(), ...await clipped()];
    check(found.length === 0, `cadre de ${height} px de haut : rien de coupé ni de recouvert${found.length ? ' (' + found.join(' ; ') + ')' : ''}`);
    if (height === 24) await page.screenshot({ path: join(SHOTS, `collapse-3c-bas-${LANG}-${SCHEME}.png`) });
  }
  await holder.evaluate(element => { element.style.height = ''; });
  await page.waitForTimeout(200);
}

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

// 5 bis. Le cas qui recouvrait : « Cofinancement » replié pendant que « 2029 », juste à sa droite, reste ouvert (leur jonction est au même endroit).
const toggle = async (label, open) => { await groupBtn(label).click(); await waitOpen(label, open); };
await toggle('Cofinancement', false);
await page.waitForTimeout(500);
{
  const side = await frame.evaluate(() => ({
    chip: document.querySelector('.cp-closed').getBoundingClientRect().right,
    name: document.querySelector('.cp-bracket .cp-group').getBoundingClientRect().left,
    count: document.querySelector('.cp-closed .cp-count').textContent,
  }));
  check(side.chip <= side.name, `« Cofinancement » replié, « 2029 » ouvert : la pastille finit (${Math.round(side.chip)}) avant le nom de 2029 (${Math.round(side.name)})`);
  check(side.count === '4', `la pastille dit combien de colonnes sont cachées (${side.count})`);
}
await noOverlap('« Cofinancement » replié à côté de « 2029 » ouvert');
await checkAlignment('« Cofinancement » replié, « 2029 » ouvert', [['Cofinancement', null, null, '2029_M10_Fonct'], ['2029', '2029_M10_Fonct', '2029_M30_Pers']]);
await contrastCheck('du nom d’un groupe replié', '.cp-closed .cp-label', '.cp-closed .cp-label');
await contrastCheck('du nombre de colonnes cachées', '.cp-closed .cp-count', '.cp-closed .cp-label');
await toggle('2029', false); // un vrai clic sur le nom de 2029 : rien ne l'intercepte
await page.screenshot({ path: join(SHOTS, `collapse-5b-voisins-${LANG}-${SCHEME}.png`) });
await toggle('2029', true);
await toggle('Cofinancement', true);
sameAsBefore(await settled(), 'replier « Cofinancement » à côté d’un voisin ouvert, puis tout déplier : même ordre');

// 6. Deux groupes voisins repliés, dépliés un par un dans l'ordre inverse : l'ordre d'origine revient.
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
