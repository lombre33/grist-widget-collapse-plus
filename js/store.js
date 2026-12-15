// Tout ce qui parle à Grist : lire la structure du document, replier et déplier un groupe.
// Replier = retirer les champs de la vue table (`_grist_Views_section_field`), comme « Masquer la colonne » de Grist ;
// leur place, leur largeur et leurs options de champ sont notées dans `CollapsePlus_State` pour les remettre à l'identique.
export const STATE_TABLE = 'CollapsePlus_State';
export const CONFIG_TABLE = 'CollapsePlus_Groups';
const GROUP_COLUMNS = [
  { id: 'Section', type: 'Int' },
  { id: 'Label', type: 'Text' },
  { id: 'Cols', type: 'Text' },
];
const STATE_COLUMNS = [
  { id: 'Section', type: 'Int' },
  { id: 'Col', type: 'Int' },
  { id: 'Pos', type: 'Numeric' },
  { id: 'Width', type: 'Int' },
  { id: 'Options', type: 'Text' },
];

const rows = table => (table.id || []).map((id, i) => Object.fromEntries(Object.keys(table).map(key => [key, table[key][i]])));

function parseJson(text) {
  try { return JSON.parse(text || '{}') || {}; } catch (e) { return {}; }
}

function parseList(text) {
  try { const list = JSON.parse(text || '[]'); return Array.isArray(list) ? list.filter(Number.isInteger) : []; } catch (e) { return []; }
}

// L'adresse d'un widget sans requête ni « index.html », pour reconnaître nos propres sections.
const baseUrl = url => String(url || '').split(/[?#]/)[0].replace(/index\.html$/, '');

// Les sections de widget personnalisé qui portent cette page : elles disent sur quelle(s) page(s) le widget est posé.
function ownViews(sections) {
  const me = baseUrl(location.href);
  return new Set(sections
    .filter(s => s.parentKey === 'custom' && baseUrl(parseJson(parseJson(s.options).customView).url) === me)
    .map(s => s.parentId));
}

export async function readDocument() {
  const api = grist.docApi;
  const [tableIds, sectionsT, fieldsT, columnsT, tablesT, viewsT] = await Promise.all([
    api.listTables(),
    api.fetchTable('_grist_Views_section'),
    api.fetchTable('_grist_Views_section_field'),
    api.fetchTable('_grist_Tables_column'),
    api.fetchTable('_grist_Tables'),
    api.fetchTable('_grist_Views'),
  ]);
  const hasState = tableIds.includes(STATE_TABLE);
  const hasConfig = tableIds.includes(CONFIG_TABLE);
  const [stateT, configT] = await Promise.all([
    hasState ? api.fetchTable(STATE_TABLE) : null,
    hasConfig ? api.fetchTable(CONFIG_TABLE) : null,
  ]);
  const sections = rows(sectionsT);
  const tables = new Map(rows(tablesT).map(r => [r.id, r]));
  const views = new Map(rows(viewsT).map(r => [r.id, r]));
  const mine = ownViews(sections);
  // Les vues table candidates : celles de la page du widget ; à défaut (widget pas encore retrouvé), toutes les vues table des pages.
  const record = sections.filter(s => s.parentKey === 'record' && s.parentId > 0 && views.has(s.parentId));
  const near = record.filter(s => mine.has(s.parentId));
  const targets = (near.length ? near : record).map(s => ({
    id: s.id,
    tableRef: s.tableRef,
    label: `${views.get(s.parentId)?.name || ''} › ${s.title || tables.get(s.tableRef)?.tableId || s.id}`,
  }));
  return {
    targets,
    hasState,
    fields: rows(fieldsT),
    columns: new Map(rows(columnsT).map(r => [r.id, r])),
    tables,
    state: stateT ? rows(stateT) : [],
    hasConfig,
    groupRows: configT ? rows(configT).map(r => ({ id: r.id, section: r.Section, label: r.Label, cols: parseList(r.Cols) })) : [],
  };
}

// Une empreinte des champs d'une vue (colonne, place, largeur), de la table brute des champs ou de sa liste de lignes : change dès qu'on déplace ou redimensionne une colonne.
export function fieldsSignature(fields, sectionId) {
  const list = Array.isArray(fields) ? fields.map(f => [f.id, f.parentId, f.colRef, f.parentPos, f.width]) : (fields.id || []).map((id, i) => [id, fields.parentId[i], fields.colRef[i], fields.parentPos[i], fields.width[i]]);
  return list.filter(f => f[1] === sectionId).map(f => f.join(':')).join('|');
}

// Les colonnes de la vue `sectionId` : visibles (un champ) ou repliées par le widget (une ligne d'état).
export function sectionColumns(doc, sectionId) {
  const byCol = new Map();
  for (const field of doc.fields.filter(f => f.parentId === sectionId)) {
    byCol.set(field.colRef, { colRef: field.colRef, pos: field.parentPos, visible: true, fieldId: field.id, width: field.width });
  }
  for (const row of doc.state.filter(r => r.Section === sectionId)) {
    // Une ligne d'état dont la colonne est revenue (Grist, « Afficher la colonne ») ne compte plus : la colonne est visible.
    if (byCol.has(row.Col)) continue;
    byCol.set(row.Col, { colRef: row.Col, pos: row.Pos, visible: false, stateId: row.id, width: row.Width, options: row.Options });
  }
  return [...byCol.values()]
    .filter(c => doc.columns.has(c.colRef))
    .map(c => ({ ...c, colId: doc.columns.get(c.colRef).colId, label: doc.columns.get(c.colRef).label }))
    .filter(c => !/^gristHelper_|^manualSort$/.test(c.colId))
    .sort((a, b) => a.pos - b.pos);
}

// Crée les tables du widget qui manquent (données seulement, sans page) et rend leurs identifiants réels.
async function createTable(name, columns) {
  const result = await grist.docApi.applyUserActions([['AddRawTable', name]]);
  const tableId = result?.retValues?.[0]?.table_id || name;
  const existing = Object.keys(await grist.docApi.fetchTable(tableId));
  const missing = columns.filter(c => !existing.includes(c.id));
  // AddRawTable pose trois colonnes vides A, B, C (mesuré) : elles ne servent pas, on les retire dans le même lot.
  const extra = ['A', 'B', 'C'].filter(id => existing.includes(id));
  await grist.docApi.applyUserActions([
    ...missing.map(c => ['AddColumn', tableId, c.id, { type: c.type, isFormula: false }]),
    ...extra.map(id => ['RemoveColumn', tableId, id]),
  ]);
  return tableId;
}

export async function createTables(doc) {
  if (!doc.hasState) await createTable(STATE_TABLE, STATE_COLUMNS);
  if (!doc.hasConfig) await createTable(CONFIG_TABLE, GROUP_COLUMNS);
}

export function addGroup(sectionId, label, colRefs) {
  return grist.docApi.applyUserActions([['AddRecord', CONFIG_TABLE, null, { Section: sectionId, Label: label, Cols: JSON.stringify(colRefs) }]]);
}

export function removeGroup(groupId) {
  return grist.docApi.applyUserActions([['RemoveRecord', CONFIG_TABLE, groupId]]);
}

// Replie : une ligne d'état par champ, puis les champs retirés, dans un seul lot (tout ou rien).
export function collapse(doc, sectionId, columns) {
  const fields = new Map(doc.fields.map(f => [f.id, f]));
  const hidden = columns.filter(c => c.visible).map(c => fields.get(c.fieldId));
  if (!hidden.length) return null;
  return grist.docApi.applyUserActions([
    ['BulkAddRecord', STATE_TABLE, hidden.map(() => null), {
      Section: hidden.map(() => sectionId),
      Col: hidden.map(f => f.colRef),
      Pos: hidden.map(f => f.parentPos),
      Width: hidden.map(f => f.width || 0),
      Options: hidden.map(f => f.widgetOptions || ''),
    }],
    ['BulkRemoveRecord', '_grist_Views_section_field', hidden.map(f => f.id)],
  ]);
}

// Déplie : les champs remis avec leur largeur et leurs options, puis les lignes d'état retirées, dans un seul lot ; puis leur place exacte.
// Grist ne garde pas tel quel le `parentPos` donné : il répartit les champs ajoutés entre leurs voisins visibles. Sans la seconde écriture, déplier un
// groupe puis un autre groupe replié dans le même intervalle les entremêlait (mesuré, labo/run-collapse.mjs, « Tout déplier ») ; avec elle, l'ordre d'origine revient.
export async function expand(sectionId, columns) {
  const shown = columns.filter(c => !c.visible).sort((a, b) => a.pos - b.pos);
  if (!shown.length) return null;
  const result = await grist.docApi.applyUserActions([
    ['BulkAddRecord', '_grist_Views_section_field', shown.map(() => null), {
      parentId: shown.map(() => sectionId),
      colRef: shown.map(c => c.colRef),
      parentPos: shown.map(c => c.pos),
      width: shown.map(c => c.width || 0),
      widgetOptions: shown.map(c => c.options || ''),
    }],
    ['BulkRemoveRecord', STATE_TABLE, shown.map(c => c.stateId)],
  ]);
  const ids = result?.retValues?.[0];
  if (!Array.isArray(ids) || ids.length !== shown.length) return result;
  return grist.docApi.applyUserActions([
    ['BulkUpdateRecord', '_grist_Views_section_field', ids, { parentPos: shown.map(c => c.pos) }],
  ]);
}
