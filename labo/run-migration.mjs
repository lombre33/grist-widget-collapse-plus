// Un document touché par la version d'avant le 15/12/2026 (deux tables : CollapsePlus_Groups sans colonne Hidden, CollapsePlus_State) s'ouvre,
// affiche son groupe replié et se déplie à l'identique : rien n'est perdu, aucune erreur « KeyError 'Hidden' ».
// Lancer : `node lab-server.mjs &` puis `node run-migration.mjs`.
import { openLab } from './lab.mjs';

const checks = [];
const check = (ok, what) => { checks.push(ok); process.stdout.write(`${ok ? 'OK    ' : 'ÉCHEC '} ${what}\n`); };
const errors = [];
const { browser, page, widgetFrame, frame: first } = await openLab({ errors });
let frame = first;

// Le document « d'avant », écrit comme le faisait l'ancienne version : deux tables, le groupe « 2029 » replié (ses champs ôtés de la vue, leur état noté).
const legacy = await frame.evaluate(async () => {
  const api = grist.docApi;
  const make = async (name, columns) => {
    const { retValues: [{ table_id: id }] } = await api.applyUserActions([['AddRawTable', name]]);
    const spare = Object.keys(await api.fetchTable(id)).filter(column => ['A', 'B', 'C'].includes(column));
    await api.applyUserActions([...columns.map(([column, type]) => ['AddColumn', id, column, { type }]), ...spare.map(column => ['RemoveColumn', id, column])]);
  };
  await make('CollapsePlus_Groups', [['Section', 'Int'], ['Label', 'Text'], ['Cols', 'Text']]);
  await make('CollapsePlus_State', [['Section', 'Int'], ['Col', 'Int'], ['Pos', 'Numeric'], ['Width', 'Int'], ['Options', 'Text']]);
  const [sections, fields, columns] = await Promise.all(['_grist_Views_section', '_grist_Views_section_field', '_grist_Tables_column'].map(name => api.fetchTable(name)));
  const grid = sections.id.find((id, i) => sections.parentKey[i] === 'record' && sections.parentId[i] > 0);
  const own = fields.id.map((id, i) => ({ id, colRef: fields.colRef[i], pos: fields.parentPos[i], label: columns.label[columns.id.indexOf(fields.colRef[i])] }))
    .filter((field, i) => fields.parentId[i] === grid && field.label.startsWith('2029_')).sort((a, b) => a.pos - b.pos);
  const options = JSON.stringify({ alignment: 'center' });
  await api.applyUserActions([
    ['BulkAddRecord', 'CollapsePlus_State', own.map(() => null), { Section: own.map(() => grid), Col: own.map(field => field.colRef), Pos: own.map(field => field.pos), Width: own.map(() => 173), Options: own.map(() => options) }],
    ['AddRecord', 'CollapsePlus_Groups', null, { Section: grid, Label: '2029', Cols: JSON.stringify(own.map(field => field.colRef)) }],
    ['BulkRemoveRecord', '_grist_Views_section_field', own.map(field => field.id)],
  ]);
  return { grid, labels: own.map(field => field.label) };
});
const headers = () => page.evaluate(() => [...document.querySelectorAll('.gridview_data_header .test-column-title-text')].map(e => e.textContent));
check(legacy.labels.length === 3, `document d'avant préparé : groupe « 2029 » replié (${legacy.labels.join(', ')})`);

// La personne rouvre le document avec la nouvelle version du widget.
await frame.evaluate(() => location.reload());
frame = await widgetFrame(/access=full/);
await frame.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 });
await page.waitForTimeout(1500);
const after = await frame.evaluate(async () => {
  const groups = await grist.docApi.fetchTable('CollapsePlus_Groups');
  const state = await grist.docApi.fetchTable('CollapsePlus_State');
  return { hasHidden: 'Hidden' in groups, hidden: JSON.parse(groups.Hidden?.[0] || '[]'), stateRows: state.id.length, notice: document.querySelector('#cp-status').textContent };
});
check(after.hasHidden && after.hidden.length === 3, `la colonne Hidden est ajoutée et reprend les 3 colonnes repliées (${after.hidden.length})`);
check(after.stateRows === 0, 'l’ancienne table d’état est vidée (déplacée, rien de perdu)');
check(after.notice === '', 'aucune erreur affichée');
check(await frame.locator('.cp-closed .cp-label').allInnerTexts().then(labels => labels.join() === '2029'), 'le groupe « 2029 » apparaît replié (un « + »)');
check(!(await headers()).some(label => label.startsWith('2029_')), 'la grille ne montre pas les colonnes 2029');

// Un geste d'écriture (déplier) marche : les colonnes reviennent avec leur largeur et leurs options.
await frame.locator('.cp-group').click();
await frame.waitForFunction(() => document.querySelector('.cp-group')?.getAttribute('aria-expanded') === 'true' && !document.querySelector('.cp-group:disabled'), null, { timeout: 15000 });
await page.waitForTimeout(1000);
const back = await frame.evaluate(async () => {
  const [sections, fields] = await Promise.all(['_grist_Views_section', '_grist_Views_section_field'].map(name => grist.docApi.fetchTable(name)));
  const grid = sections.id.find((id, i) => sections.parentKey[i] === 'record' && sections.parentId[i] > 0);
  const own = fields.id.map((id, i) => ({ parentId: fields.parentId[i], width: fields.width[i], options: fields.widgetOptions[i], pos: fields.parentPos[i] })).filter(field => field.parentId === grid && field.width === 173);
  return { widened: own.length, aligned: own.filter(field => field.options.includes('center')).length, notice: document.querySelector('#cp-status').textContent };
});
check(back.widened === 3 && back.aligned === 3, `déplié : les 3 colonnes reviennent avec leur largeur (173 px) et leurs options (${back.widened}, ${back.aligned})`);
check((await headers()).filter(label => label.startsWith('2029_')).join() === legacy.labels.join(), 'déplié : les colonnes 2029 reviennent dans leur ordre');
check(back.notice === '', 'aucune erreur après le dépli');
check(errors.length === 0, `console du widget sans erreur${errors.length ? ' : ' + errors.join(' / ') : ''}`);

await browser.close();
const failed = checks.filter(ok => !ok).length;
process.stdout.write(`\n${failed ? 'ÉCHEC' : 'OK'} : ${checks.length - failed}/${checks.length} vérifications (migration)\n`);
process.exit(failed ? 1 : 0);
