// Collapse+ : une règle au-dessus de la vue table. Un groupe de colonnes y est une accolade avec son « − » (replier) ou son « + » (déplier).
// Un seul fichier, sans import : il se colle tel quel dans le « constructeur de widget » de Grist. Sections : textes · calcul · Grist · interface.

// ── 1. Textes : français et anglais dans le même lot (la langue vient de l'adresse du cadre, `language`).
const MESSAGES = {
  fr: {
    noAccess: 'Accès complet au document requis : panneau de droite › Widget personnalisé › Accès.',
    noTable: 'Aucune vue table sur cette page.',
    newGroup: 'Nouveau groupe',
    groupName: 'Nom du groupe',
    cancel: 'Annuler',
    next: 'Continuer : nommer le groupe',
    create: 'Créer',
    pickHint: 'Colonnes du groupe :',
    pick: '{label} · Maj + clic : jusqu’ici',
    taken: '« {label} » est déjà dans le groupe « {group} ».',
    expand: 'Déplier « {label} »',
    collapse: 'Replier « {label} »',
    expandAll: 'Tout déplier',
    collapseAll: 'Tout replier',
    remove: 'Supprimer le groupe « {label} »',
    askTitle: 'Créer la table du widget dans ce document ?',
    askBody: 'La table « CollapsePlus_Groups » garde vos groupes et, pour les colonnes repliées, leur place, largeur et options.',
    askYes: 'Créer la table',
    askNo: 'Ne pas créer',
    failed: 'Grist a refusé le changement : {error}',
    goTo: 'Amener la grille sur « {label} »',
    tint: 'Colorer les en-têtes de « {label} » dans la grille',
    untint: 'Retirer la couleur des en-têtes de « {label} »',
    jumpOff: 'Le saut vers la grille est coupé : l’adresse de cette page n’est plus celle que le widget connaît (document renommé ?).',
    jumpReady: 'saut vers la grille prêt',
    jumpReadonly: 'lecture seule, pas de saut vers la grille',
    jumpNoGroup: 'le saut vers la grille attend un premier groupe',
    jumpNoDoc: 'pas de saut vers la grille : la colonne Doc de la table CollapsePlus_Groups est absente ou vide',
    jumpNoAddress: 'pas de saut vers la grille : adresse du document non reconnue',
    jumpNoRow: 'pas de saut vers la grille : ligne du curseur inconnue',
    jumpClick: 'Firefox : un clic dans la règle amène la grille ici',
    jumpAllow: 'Firefox : un clic dans la règle amène la grille ici. Pour qu’elle suive seule : autoriser ce site dans la barre de Firefox.',
    jumpRefused: 'le navigateur a refusé de déplacer la grille (cliquer une fois dans le widget, puis réessayer)',
  },
  en: {
    noAccess: 'Full document access required: right panel › Custom widget › Access.',
    noTable: 'No table view on this page.',
    newGroup: 'New group',
    groupName: 'Group name',
    cancel: 'Cancel',
    next: 'Continue: name the group',
    create: 'Create',
    pickHint: 'Group columns:',
    pick: '{label} · Shift + click: up to here',
    taken: '“{label}” is already in the group “{group}”.',
    expand: 'Expand “{label}”',
    collapse: 'Collapse “{label}”',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    remove: 'Delete the group “{label}”',
    askTitle: 'Create the widget table in this document?',
    askBody: 'The “CollapsePlus_Groups” table keeps your groups and, for collapsed columns, their position, width and options.',
    askYes: 'Create the table',
    askNo: 'Do not create',
    failed: 'Grist refused the change: {error}',
    goTo: 'Bring the grid to “{label}”',
    tint: 'Colour the headers of “{label}” in the grid',
    untint: 'Remove the header colour of “{label}”',
    jumpOff: 'Jumping to the grid is off: this page address is no longer the one the widget knows (document renamed?).',
    jumpReady: 'jump to the grid ready',
    jumpReadonly: 'read-only, no jump to the grid',
    jumpNoGroup: 'jumping to the grid waits for a first group',
    jumpNoDoc: 'no jump to the grid: the Doc column of the CollapsePlus_Groups table is missing or empty',
    jumpNoAddress: 'no jump to the grid: document address not recognised',
    jumpNoRow: 'no jump to the grid: cursor row unknown',
    jumpClick: 'Firefox: click in the ruler to bring the grid here',
    jumpAllow: 'Firefox: click in the ruler to bring the grid here. To have it follow on its own: allow this site in Firefox’s bar.',
    jumpRefused: 'the browser refused to move the grid (click once in the widget, then try again)',
  },
};
const VERSION = 18; // le numéro de `collapse-plus.js?v=` dans index.html (test/hygiene.test.mjs vérifie qu'ils sont égaux) : à augmenter à chaque changement
const params = new URLSearchParams(location.search);
const language = /^en/i.test(params.get('language') || navigator.language) ? 'en' : 'fr';
const readonly = params.get('readonly') === 'true';
const text = (key, values = {}) => MESSAGES[language][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);

// ── 2. Calcul : où dessiner (pur, sans Grist ; testé par test/layout.test.mjs).
const ROW_NUMBERS = 53; // px avant la première colonne (colonne des numéros de ligne, mesurée dans Grist)
const ADD_COLUMN = 40; // px après la dernière colonne : la case « + » (ajouter une colonne) qui termine la grille, mesurée dans Grist
const DEFAULT_WIDTH = 100; // largeur d'une colonne dont aucune largeur n'est enregistrée

// columns : { colRef, label, pos, width, hidden } ; groups : { id, label, cols, hidden }.
// Rend les colonnes avec leur place (left, width) et, par groupe, l'étendue de ses colonnes visibles (ou sa jonction s'il est replié).
function layout(columns, groups) {
  let left = ROW_NUMBERS;
  const cells = [...columns].sort((a, b) => a.pos - b.pos).map(column => {
    const width = column.hidden ? 0 : column.width || DEFAULT_WIDTH;
    const cell = { ...column, left, width };
    left += width;
    return cell;
  });
  const spans = groups.flatMap(group => {
    const own = cells.filter(cell => group.cols.includes(cell.colRef));
    if (!own.length) return [];
    const start = Math.min(...own.map(cell => cell.left));
    const end = Math.max(start, ...own.map(cell => cell.left + cell.width));
    return [{ group, left: start, width: end - start, closed: group.hidden.length > 0 }];
  });
  return { cells, spans, total: left };
}

// ── 3. Grist : tout ce qui lit ou écrit le document.
// Replier un groupe = retirer ses champs de la vue table (`_grist_Views_section_field`), comme « Masquer la colonne » ;
// la place, la largeur et les options de chaque champ retiré sont gardées dans la ligne du groupe (`Hidden`) pour le remettre à l'identique.
const FIELDS = '_grist_Views_section_field';
const COLUMNS = '_grist_Tables_column';
const GROUPS = 'CollapsePlus_Groups';
const OLD_STATE = 'CollapsePlus_State'; // la 2e table des versions d'avant le 15/12/2026
// `Doc` est une formule : l'adresse du document telle que Grist l'écrit (avec son nom), que le widget ne peut lire nulle part ailleurs. `Jump` garde
// le saut en cours, le temps de savoir si la page s'est rechargée (voir « Aller à un groupe »). `Color` : le numéro de la teinte du groupe (0 : aucune).
const GROUP_COLUMNS = [['Section', 'Int'], ['Label', 'Text'], ['Cols', 'Text'], ['Hidden', 'Text'], ['Doc', 'Text', 'SELF_HYPERLINK()'], ['Jump', 'Text'], ['Color', 'Int']];
const addColumn = (table, [id, type, formula]) => ['AddColumn', table, id, formula ? { type, isFormula: true, formula } : { type }];

const apply = actions => grist.docApi.applyUserActions(actions);
const fetchTable = name => grist.docApi.fetchTable(name);
const parseList = json => { try { return JSON.parse(json) || []; } catch { return []; } };
const parseNote = json => { try { return JSON.parse(json) || {}; } catch { return {}; } };
// Une table de Grist arrive en colonnes ({ id: [...], Nom: [...] }) : on la lit en lignes.
const rows = table => table.id.map((id, i) => Object.fromEntries(Object.entries(table).map(([name, values]) => [name, values[i]])));

// Un document touché par une version d'avant le 15/12/2026 a deux tables : il manque la colonne `Hidden` aux groupes, et les colonnes repliées sont
// notées dans CollapsePlus_State. Une seule fois, à l'ouverture : la colonne est ajoutée et chaque état passe dans la ligne de son groupe
// (la table d'état reste là, vidée, et peut être supprimée à la main).
async function migrate() {
  const tableIds = await grist.docApi.listTables();
  if (!tableIds.includes(GROUPS)) return;
  const groups = await fetchTable(GROUPS);
  const state = tableIds.includes(OLD_STATE) ? rows(await fetchTable(OLD_STATE)) : [];
  const actions = GROUP_COLUMNS.filter(([id]) => !(id in groups)).map(column => addColumn(GROUPS, column)); // `Hidden` (15/12/2026), `Doc` et `Jump` (le saut), `Color` (la teinte)
  const moved = [];
  for (const group of rows(groups)) {
    const own = state.filter(row => row.Section === group.Section && parseList(group.Cols).includes(row.Col));
    if (!own.length) continue;
    const saved = own.map(row => ({ col: row.Col, pos: row.Pos, width: row.Width, options: row.Options }));
    actions.push(['UpdateRecord', GROUPS, group.id, { Hidden: JSON.stringify(saved) }]);
    moved.push(...own.map(row => row.id));
  }
  if (moved.length) actions.push(['BulkRemoveRecord', OLD_STATE, moved]);
  if (actions.length) await apply(actions);
}

// Le document vu du widget : la vue table voisine, ses colonnes (visibles ou repliées) et les groupes de cette vue.
async function load() {
  const [sections, fields, columns, tables, pages, tableIds, tableId] = await Promise.all([
    fetchTable('_grist_Views_section'), fetchTable(FIELDS), fetchTable(COLUMNS), fetchTable('_grist_Tables'), fetchTable('_grist_Pages'),
    grist.docApi.listTables(), grist.selectedTable.getTableId(),
  ]);
  const hasTable = tableIds.includes(GROUPS);
  // Notre vue : celle de la page qui porte ce widget, reconnu par son adresse (page hébergée) ou par son code (constructeur de widget).
  const marks = [location.pathname, GROUPS].filter(mark => mark.length > 1);
  const customs = rows(sections).filter(s => s.parentKey === 'custom' && marks.some(mark => s.options.includes(mark)));
  const grids = rows(sections).filter(s => s.parentKey === 'record' && customs.some(custom => custom.parentId === s.parentId));
  const tableRef = rows(tables).find(table => table.tableId === tableId)?.id;
  const grid = grids.find(s => s.tableRef === tableRef) || grids[0];
  const section = grid?.id;
  const own = customs.find(custom => custom.parentId === grid?.parentId); // notre propre section, sur la même page
  const labels = new Map(rows(columns).map(column => [column.id, column.label]));
  const meta = new Map(rows(columns).map(column => [column.id, column]));
  const saved = hasTable ? rows(await fetchTable(GROUPS)) : [];
  const groups = saved.filter(row => row.Section === section)
    .map(row => ({ id: row.id, label: row.Label, cols: parseList(row.Cols), hidden: parseList(row.Hidden), jump: parseNote(row.Jump), color: row.Color || 0 }));
  const shown = rows(fields).filter(field => field.parentId === section && labels.has(field.colRef))
    .map(field => ({ colRef: field.colRef, label: labels.get(field.colRef), pos: field.parentPos, width: field.width, options: field.widgetOptions, fieldId: field.id,
      colId: meta.get(field.colRef).colId, colOptions: meta.get(field.colRef).widgetOptions, computed: Boolean(meta.get(field.colRef).formula) })); // calculée : formule, ou valeur posée par une formule de déclenchement
  // Un champ replié que la personne a remis elle-même dans la vue n'est plus « replié ».
  const hidden = groups.flatMap(group => group.hidden).filter(h => !shown.some(field => field.colRef === h.col))
    .map(h => ({ colRef: h.col, pos: h.pos, hidden: true }));
  return { section, hasTable, groups, columns: [...shown, ...hidden], fieldsJson: JSON.stringify(fields),
    view: grid?.parentId, own: own?.id, linked: own?.tableRef !== grid?.tableRef || own?.linkSrcSectionRef === section, docUrl: saved.map(row => row.Doc).find(Boolean),
    firstPage: rows(pages).sort((a, b) => a.pagePos - b.pagePos)[0]?.viewRef === grid?.parentId }; // la page que Grist ouvre sans « /p/ » dans l'adresse
}

// Grist ne prévient pas le widget d'un changement de la vue voisine : l'empreinte des champs (place, largeur) dit s'il faut relire.
async function changed(doc) {
  return JSON.stringify(await fetchTable(FIELDS)) !== doc.fieldsJson;
}

// Crée la table des groupes (données seulement, sans page). Grist y pose trois colonnes vides A, B, C (mesuré) : on les retire.
async function createTable() {
  const { retValues: [{ table_id: table }] } = await apply([['AddRawTable', GROUPS]]);
  const spare = Object.keys(await fetchTable(table)).filter(name => ['A', 'B', 'C'].includes(name));
  await apply([...GROUP_COLUMNS.map(column => addColumn(table, column)), ...spare.map(id => ['RemoveColumn', table, id])]);
}

// La teinte d'un groupe : un fond et un texte posés sur les en-têtes de ses colonnes DANS LA GRILLE. Ce repère-là défile avec la grille, ce que la
// règle ne sait pas faire (Grist ne montre pas son défilement au widget) ; le nom du groupe prend la même teinte dans la règle, qui en est la légende.
const PALETTE = [['#CFE0FA', '#1F3F73'], ['#D5ECD0', '#27562A'], ['#F9E2C4', '#6B4310'], ['#EBD5F0', '#5B2A66'], ['#CDEBE8', '#1E5754'], ['#F8D5DE', '#7A2140']]; // [fond, texte] : 6,5:1 au moins
// La teinte la moins portée (la première en cas d'égalité) : deux groupes n'ont la même que s'ils sont plus nombreux que les teintes.
const spare = groups => {
  const worn = n => groups.filter(group => group.color === n).length;
  return PALETTE.map((_, index) => index + 1).reduce((best, n) => (worn(n) < worn(best) ? n : best));
};
// Les écritures qui posent la teinte `pair` sur les en-têtes des colonnes `cols` (sans `pair` : qui la retirent). Là où Grist la lit : dans les
// options du champ s'il a ses propres réglages, sinon dans celles de la colonne (l'en-tête est alors coloré dans toutes les vues de cette table, comme
// quand on le colore à la main). Les autres options sont gardées, et un en-tête que la personne a coloré elle-même n'est jamais touché.
function paint(doc, cols, pair) {
  return doc.columns.filter(column => cols.includes(column.colRef) && !column.hidden).flatMap(column => {
    const [table, id, json] = column.options ? [FIELDS, column.fieldId, column.options] : [COLUMNS, column.colRef, column.colOptions];
    const { headerFillColor: fill, headerTextColor: ink, ...rest } = parseNote(json);
    const mine = PALETTE.some(([ourFill, ourInk]) => ourFill === fill && ourInk === ink);
    if (fill || ink ? !mine : !pair) return []; // la couleur de la personne, ou rien à retirer
    return [['UpdateRecord', table, id, { widgetOptions: JSON.stringify(pair ? { ...rest, headerFillColor: pair[0], headerTextColor: pair[1] } : rest) }]];
  });
}
// Colorer ou décolorer un groupe : son numéro de teinte et ses en-têtes, d'une seule écriture (un seul Ctrl + Z dans Grist la défait en entier).
function tint(doc, group) {
  const color = group.color ? 0 : spare(doc.groups);
  return apply([['UpdateRecord', GROUPS, group.id, { Color: color }], ...paint(doc, group.cols, PALETTE[color - 1])]);
}

// Un nouveau groupe prend une teinte si un groupe de la vue en porte déjà une : colorer la grille est un choix de la personne (le bouton « goutte »).
function addGroup(doc, label, cols) {
  const color = doc.groups.some(group => group.color) ? spare(doc.groups) : 0;
  return apply([['AddRecord', GROUPS, null, { Section: doc.section, Label: label, Cols: JSON.stringify(cols), ...(color ? { Color: color } : {}) }], ...(color ? paint(doc, cols, PALETTE[color - 1]) : [])]);
}

async function removeGroup(doc, group) {
  if (group.hidden.length) await expand(doc, group); // jamais une colonne perdue : on la remet avant
  const now = group.hidden.length ? await load() : doc; // ses champs viennent d'être recréés
  await apply([...paint(now, group.cols), ['RemoveRecord', GROUPS, group.id]]); // ses en-têtes rendent sa teinte
}

function collapse(doc, group) {
  const own = doc.columns.filter(column => group.cols.includes(column.colRef) && !column.hidden);
  const saved = own.map(column => ({ col: column.colRef, pos: column.pos, width: column.width, options: column.options }));
  return apply([['UpdateRecord', GROUPS, group.id, { Hidden: JSON.stringify(saved) }], ['BulkRemoveRecord', FIELDS, own.map(column => column.fieldId)]]);
}

async function expand(doc, group) {
  const back = group.hidden.filter(h => doc.columns.some(column => column.colRef === h.col && column.hidden));
  const clear = ['UpdateRecord', GROUPS, group.id, { Hidden: '' }];
  if (!back.length) return apply([clear]);
  const { retValues: [ids] } = await apply([['BulkAddRecord', FIELDS, back.map(() => null), {
    parentId: back.map(() => doc.section), colRef: back.map(h => h.col), parentPos: back.map(h => h.pos), width: back.map(h => h.width || 0), widgetOptions: back.map(h => h.options || ''),
  }], clear]);
  // Grist répartit lui-même les champs ajoutés entre leurs voisins : sans cette seconde écriture, l'ordre d'origine ne revient pas (mesuré).
  return apply([['BulkUpdateRecord', FIELDS, ids, { parentPos: back.map(h => h.pos) }]]);
}

// ── 4. Interface : à gauche la marge des numéros de ligne (fixe, comme dans la grille), puis la règle, qui défile.
const gutter = document.querySelector('#cp-gutter');
const ruler = document.querySelector('#cp-groups');
const notice = document.querySelector('#cp-status');
let doc; // le document vu de Grist (load)
let busy = false; // une écriture est en cours
let onScreen = 'groups'; // l'écran affiché dans la règle : groups, pick ou name
let draft = null; // le groupe en cours de création : { picked: Set(colRef), name, step: 'pick' | 'name', last }

const node = (tag, { data, ...props } = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  Object.assign(element.dataset, data);
  element.append(...children);
  return element;
};
// Pose un élément dans la règle : `left` est compté depuis le bord du cadre, la règle commence après la marge des numéros de ligne.
const at = (element, left, width) => {
  element.style.left = `${left - ROW_NUMBERS}px`;
  if (width !== undefined) element.style.width = `${width}px`;
  return element;
};
const locked = () => busy || readonly;
// Largeur de la barre de défilement verticale de la grille, qui y perd cette largeur quand le tableau est long. Chrome, Edge et Safari : Grist la
// dessine lui-même, 12 px (`--scroll-bar-width`, mesuré). Firefox : celle du système, mesurée ici (0 si elle se superpose). Le widget ne sait pas si
// la grille en a une : un peu de blanc en fin de règle vaut mieux que des dernières colonnes hors d'atteinte.
let scrollbar;
const scrollbarWidth = () => {
  if (scrollbar === undefined && CSS.supports('selector(::-webkit-scrollbar)')) scrollbar = 12;
  if (scrollbar === undefined) {
    const probe = node('div');
    probe.style.cssText = 'position: absolute; width: 60px; height: 60px; overflow: scroll; visibility: hidden';
    document.body.append(probe);
    scrollbar = probe.offsetWidth - probe.clientWidth;
    probe.remove();
  }
  return scrollbar;
};
const icon = name => { // les icônes (traits de 12 px) sont dans index.html
  const svg = document.querySelector(`#cp-i-${name}`).cloneNode(true);
  svg.removeAttribute('id');
  return svg;
};

// Un bouton carré de la marge : une icône, son nom dans l'info-bulle.
const tool = (id, name, label, onclick, disabled = false) =>
  node('button', { id, className: 'cp-tool', type: 'button', ariaLabel: label, title: label, onclick, disabled: disabled || locked() }, icon(name));

const startDraft = () => { draft = { picked: new Set(), name: '', step: 'pick', last: null }; render(); };
const goTo = step => { draft = step ? { ...draft, step } : null; render(); };

function groupsStep({ cells, spans, total }) {
  const add = tool('cp-new', 'plus', text('newGroup'), startDraft);
  if (!spans.length) { add.classList.add('is-wide'); add.append(text('newGroup')); } // pas encore de groupe : le bouton dit ce qu'il fait
  const tools = [add];
  if (spans.length > 1) {
    const open = spans.some(span => !span.closed);
    tools.push(tool('cp-all', open ? 'fold' : 'unfold', text(open ? 'collapseAll' : 'expandAll'), () => run(open ? collapse : expand, spans.map(span => span.group))));
  }
  // De gauche à droite. Les groupes repliés au même endroit se suivent dans une jonction, juste avant le groupe ouvert qui y commence éventuellement.
  const parts = [...new Set(spans.map(span => span.left))].sort((a, b) => a - b).flatMap(left => {
    const here = spans.filter(span => span.left === left);
    const closed = here.filter(span => span.closed).map(span => groupNode(span));
    return [...closed.length ? [at(node('div', { className: 'cp-junction' }, ...closed), left)] : [], ...here.filter(span => !span.closed).map(span => groupNode(span, cells))];
  });
  return { tools, parts, width: `${Math.max(total - ROW_NUMBERS + ADD_COLUMN + scrollbarWidth(), 120)}px` }; // la règle a la largeur de la grille (case « + » et barre verticale comprises) : elle défile jusqu'au même bout
}

function groupNode({ group, left, width, closed }, cells) {
  const label = text(closed ? 'expand' : 'collapse', { label: group.label });
  const toggle = node('button', { className: 'cp-group', type: 'button', ariaLabel: label, ariaExpanded: String(!closed), title: label, disabled: locked(), onclick: () => run(closed ? expand : collapse, [group]) },
    node('span', { className: 'cp-sign' }, icon(closed ? 'plus' : 'minus')), node('span', { className: 'cp-label', textContent: group.label }),
    ...closed ? [node('span', { className: 'cp-count', textContent: group.hidden.length })] : []);
  const removeLabel = text('remove', { label: group.label });
  const remove = node('button', { className: 'cp-del', type: 'button', ariaLabel: removeLabel, title: removeLabel, disabled: locked(), onclick: () => act(() => removeGroup(doc, group)) }, icon('close'));
  const pair = PALETTE[group.color - 1];
  const dress = element => { // un groupe coloré porte, dans la règle, le fond et le texte de ses en-têtes dans la grille
    if (pair) { element.classList.add('is-tinted'); element.style.setProperty('--tint', pair[0]); element.style.setProperty('--ink', pair[1]); }
    return element;
  };
  if (closed) return dress(node('span', { className: 'cp-closed' }, toggle, remove));
  const head = cells.find(cell => !cell.hidden && group.cols.includes(cell.colRef)); // sa première colonne visible : là où la grille ira
  const goLabel = text('goTo', { label: group.label });
  const go = node('button', { className: 'cp-go', type: 'button', ariaLabel: goLabel, title: goLabel, hidden: !canJump(), onclick: () => { jump(head); } }, icon('goto'));
  const tintLabel = text(pair ? 'untint' : 'tint', { label: group.label });
  const drop = node('button', { className: 'cp-tint', type: 'button', ariaLabel: tintLabel, ariaPressed: String(Boolean(pair)), title: tintLabel, hidden: readonly, disabled: locked(), onclick: () => run(tint, [group]) }, icon('tint'));
  return at(dress(node('div', { className: 'cp-bracket' }, toggle, go, drop, remove)), left, width);
}

// Création, 1re étape : les colonnes visibles, dans l'ordre de la grille, en pastilles nommées. Le widget ne sait pas où la grille a défilé (cadre d'un autre
// site) : un nom se lit où que la personne soit, au contraire d'une case posée sur la colonne. Maj + clic (ou Maj + flèche) coche la plage.
function pickStep({ cells, spans }) {
  const owner = new Map(spans.flatMap(({ group }) => group.cols.map(col => [col, group.label])));
  const shown = cells.filter(cell => !cell.hidden);
  const free = shown.filter(cell => !owner.has(cell.colRef));
  const toggle = (index, shift) => {
    const [from, to] = shift && draft.last !== null ? [draft.last, index].sort((a, b) => a - b) : [index, index];
    const on = shift || !draft.picked.has(free[index].colRef);
    for (const { colRef } of free.slice(from, to + 1)) draft.picked[on ? 'add' : 'delete'](colRef);
    draft.last = index;
    render();
  };
  const next = () => draft.picked.size > 1 && goTo('name');
  const arrows = (event, index) => { // flèches : d'une pastille libre à l'autre ; avec Maj, elles cochent aussi
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (event.key === 'Enter') return next();
    if (!step || !free[index + step]) return;
    event.preventDefault();
    if (!event.shiftKey) { draft.last = index + step; return render(); }
    draft.last ??= index;
    toggle(index + step, true);
  };
  const chips = shown.map(cell => {
    const index = free.indexOf(cell);
    const taken = owner.get(cell.colRef);
    const on = draft.picked.has(cell.colRef);
    const title = taken ? text('taken', { label: cell.label, group: taken }) : text('pick', { label: cell.label });
    const box = node('input', {
      className: 'cp-pick', type: 'checkbox', checked: on, disabled: Boolean(taken), ariaLabel: title, title, tabIndex: index === (draft.last ?? 0) ? 0 : -1,
      data: { label: cell.label, index }, onclick: event => toggle(index, event.shiftKey), onkeydown: event => arrows(event, index),
    });
    return node('label', { className: `cp-chip${on ? ' is-on' : ''}${taken ? ' is-taken' : ''}` }, box, node('span', { className: 'cp-box' }, icon('check')), node('span', { className: 'cp-label', textContent: cell.label }));
  });
  const hint = node('span', { className: 'cp-hint', textContent: text('pickHint') });
  return { tools: [tool('cp-cancel', 'close', text('cancel'), () => goTo(null)), tool('cp-next', 'next', text('next'), next, draft.picked.size < 2)], parts: [hint, ...chips], width: 'max-content', form: true };
}

// Création, 2e étape : un résumé des colonnes cochées (première → dernière, leur nombre), puis le champ du nom.
function nameStep({ cells }) {
  const chosen = cells.filter(cell => draft.picked.has(cell.colRef));
  const ends = [chosen[0], chosen[chosen.length - 1]].map(cell => node('span', { className: 'cp-label', textContent: cell.label }));
  const summary = node('span', { className: 'cp-summary', title: chosen.map(cell => cell.label).join(', ') },
    ends[0], icon('next'), ends[1], node('span', { className: 'cp-count', textContent: chosen.length }));
  const input = node('input', {
    className: 'cp-name', placeholder: text('groupName'), ariaLabel: text('groupName'), maxLength: 60, value: draft.name, disabled: busy,
    oninput: () => { draft.name = input.value; document.querySelector('#cp-create').disabled = !draft.name.trim(); },
    onkeydown: event => { if (event.key === 'Enter') create(); }, // pas `… && create()` : un gestionnaire `on…` qui renvoie false annule la frappe
  });
  return { tools: [tool('cp-cancel', 'close', text('cancel'), () => goTo(null)), tool('cp-create', 'check', text('create'), create, !draft.name.trim())], parts: [summary, input], width: '100%', form: true };
}

// Pas de barre de défilement : la règle se fait glisser à la main (n'importe où, sauf dans le champ du nom), ou à la molette. Elle ne suit pas le
// défilement de la grille (cadre d'un autre site : Grist ne le montre pas au widget), mais la grille la suit au relâché (voir « Aller à un groupe »). Un glissé ne clique pas.
let wheeling; // la molette n'a pas de « relâché » : la grille suit un quart de seconde après le dernier cran
ruler.addEventListener('wheel', event => {
  if (!event.deltaX) ruler.scrollLeft += event.deltaY;
  clearTimeout(wheeling);
  wheeling = setTimeout(follow, 250);
}, { passive: true });
ruler.addEventListener('pointerdown', event => {
  if (event.button || event.target.closest('.cp-name')) return;
  const from = { x: event.clientX, left: ruler.scrollLeft };
  let dragged = false;
  ruler.onpointermove = move => {
    if (!dragged && Math.abs(move.clientX - from.x) < 5) return; // un clic qui tremble reste un clic
    if (!dragged) { dragged = true; ruler.setPointerCapture(move.pointerId); ruler.classList.add('is-panning'); }
    ruler.scrollLeft = from.left - (move.clientX - from.x);
  };
  ruler.onpointerup = ruler.onpointercancel = () => {
    ruler.classList.remove('is-panning');
    ruler.onpointermove = ruler.onpointerup = ruler.onpointercancel = null;
    if (!dragged) return;
    const swallow = click => click.stopPropagation(); // le clic qui suit le relâchement n'atteint ni pastille ni bouton
    ruler.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => ruler.removeEventListener('click', swallow, true));
    follow();
  };
});

// Aller à un groupe (PROTOTYPE). Grist ne montre pas au widget où la grille a défilé (cadre d'un autre site), mais le widget peut l'y ENVOYER : il ajoute
// à l'adresse de la page l'ancre d'une cellule (`#a1.s<section>.r<ligne>.c<colonne>`, le « lien vers la cellule » de Grist). Grist y porte son curseur,
// donc la grille, sans recharger la page SI l'adresse est exactement la sienne (mesuré sur un vrai serveur : labo/banc/nav-serveur.mjs). Elle se
// reconstruit sans rien lire de la page : l'origine et le document par le jeton d'accès, le nom dans l'adresse par la formule de la colonne `Doc`,
// la page par notre propre vue. La ligne est celle du curseur de la grille : le widget se lie à elle (« sélectionner par ») pour la recevoir.
// Le filet : si l'adresse reconstruite n'est pas la bonne (document ouvert sans « /p/ », document renommé), la page se RECHARGE et le widget repart de
// zéro. Il lui faut une mémoire qui survive : pas celle du navigateur (les consignes l'interdisent), donc le document. Le saut en cours est noté dans la
// colonne `Jump` du premier groupe, le temps du premier saut de chaque ouverture de page (deux écritures), puis plus rien une fois l'adresse prouvée.
let address = ''; // l'adresse exacte de la page de Grist, sans ancre
let cursorRow = 0; // la ligne du curseur de la grille
let proven = false; // un saut a réussi depuis l'ouverture de la page : l'adresse est la bonne
let lastTry = false; // le saut précédent a rechargé la page : si le prochain recharge encore, le saut est coupé
let resumed = false; // la note d'un saut en cours n'est relue qu'une fois, à l'ouverture
const noted = () => doc.groups[0]?.jump || {}; // { at, last } : saut en cours ; { off } : adresse qui recharge la page, à ne plus tenter
const note = jump => apply([['UpdateRecord', GROUPS, doc.groups[0].id, { Jump: jump ? JSON.stringify(jump) : '' }]]);

async function findAddress() {
  const { baseUrl } = await grist.docApi.getAccessToken({ readOnly: true });
  const [, home, id] = baseUrl.match(/^(.*)\/api\/docs\/([^/~]+)$/) || []; // une copie de travail (« ~ ») a une autre adresse : pas de saut
  const tail = id && new URL(doc.docUrl).pathname.match(new RegExp(`/(doc/${id}|${id}/[^/]+)/?$`))?.[1];
  address = tail && doc.view ? `${home}/${tail}/p/${doc.view}` : '';
}
const canJump = () => Boolean(address && cursorRow && doc.section && doc.groups.length) && noted().off !== address;
// Pourquoi le saut est offert ou non : dit dans l'info-bulle de la règle, avec la version du script (pour savoir d'un survol ce qui tourne chez quelqu'un).
let broken = ''; // la migration a été refusée par Grist : son message
const jumpKey = () => (readonly ? 'jumpReadonly' : !doc.groups.length ? 'jumpNoGroup' : !doc.docUrl ? 'jumpNoDoc' : !address ? 'jumpNoAddress' : !cursorRow ? 'jumpNoRow' : noted().off === address ? 'jumpOff' : 'jumpReady');
const jumpState = () => (broken ? text('failed', { error: broken }) : text(jumpKey()));

// Grist ne fait défiler que si son curseur change de colonne, et « au plus court » : une colonne visée depuis la gauche s'arrête au bord droit. Trois
// sauts, la première colonne, la dernière, puis la cible : où que soient le curseur et la grille, la cible arrive par la droite, donc au bord gauche,
// et la règle se pose au même endroit (mesuré : au pixel près).
async function jump(cell) {
  if (!cell || !canJump()) return;
  owe(false);
  let proving;
  if (!proven) {
    try { await note({ at: Date.now(), last: lastTry }); } catch { return; } // sans filet (document en lecture seule) : pas de saut
    proving = setTimeout(() => { proven = true; lastTry = false; note(null).catch(() => {}); }, 1500); // le widget est toujours là : la page ne s'est pas rechargée
  }
  const shown = layout(doc.columns, doc.groups).cells.filter(other => !other.hidden);
  const blind = mustClick(); // Firefox, sans geste récent : cet essai dira si la personne a autorisé le site (voir « follow »)
  try {
    for (const { colRef } of [shown[0], shown.at(-1), cell]) {
      window.top.location.replace(`${address}#a1.s${doc.section}.r${cursorRow}.c${colRef}`);
      await new Promise(done => setTimeout(done)); // un saut à la fois : de trois sauts lancés d'un même élan, Firefox ne garde que le premier (mesuré)
    }
  } catch { // le navigateur refuse à ce cadre de changer l'adresse de la page : rien n'est prouvé, la règle reste où elle est, et la personne le lit
    clearTimeout(proving);
    note(null).catch(() => {});
    if (blind) { free = false; entries = history.length; owe(true, true); } else tell('jumpRefused');
    return;
  }
  if (blind) free = true;
  ruler.scrollLeft = cell.left - ROW_NUMBERS;
}

// Une molette qui ne fait rien ne dit pas pourquoi : la raison s'écrit dans le widget, avec la version qui tourne, une fois par raison et quelques secondes.
const told = new Set();
function tell(reason) {
  if (told.has(reason)) return;
  told.add(reason);
  const message = `Collapse+ ${VERSION} : ${text(reason)}`;
  notice.textContent = message;
  setTimeout(() => { if (notice.textContent === message) notice.textContent = ''; }, 8000);
}

// La grille suit la règle : au relâché d'un glissé, ou après la molette, elle va à la colonne la plus proche du bord gauche de la règle (qui s'y cale).
// La molette suffit, sans aucun clic dans le widget : Chrome laisse un cadre d'un autre site mener la page vers une adresse du site de la page, même
// sans geste (mesuré, bloqueur de redirections actif : labo/banc/deux-sites-serveur.mjs et sans-clic-serveur.mjs).
// Firefox (144 et suivants), lui, ne le permet que dans les cinq secondes qui suivent un clic ou une touche dans le widget, et affiche sinon une barre
// « redirection bloquée ». Sauf si la personne a autorisé le site de Grist : par cette barre (« Autoriser les fenêtres popup et les redirections
// pour ce site ») ou dans les paramètres de Firefox. Alors tout passe sans geste (mesuré dans Firefox 162 : labo/banc/firefox-serveur.mjs et
// firefox-libre-serveur.mjs). Le widget ne peut pas le savoir sans essayer : hors délai il essaie UNE fois (`free`). Accepté : la molette est libre.
// Refusé : il n'essaie plus, la molette déplace la règle seule, la grille lui est « due » (`owed`) et le prochain clic dans le widget l'amène.
// Il n'essaie de nouveau que si quelque chose a pu changer : la personne a répondu à la barre (Firefox fait alors lui-même le saut refusé, ce qui
// ajoute une page à l'historique de l'onglet, seul signe que le cadre en voit), ou elle revient sur l'onglet (elle est peut-être passée par les paramètres).
let owed = false;
let free; // Firefox, sans geste récent : pas encore essayé (undefined), accepté (true), refusé (false)
let entries = 0; // la longueur de l'historique de l'onglet au moment du refus
const mustClick = () => free !== true && Number(navigator.userAgent.match(/Firefox\/(\d+)/)?.[1]) >= 144 && navigator.userActivation?.isActive === false;
function owe(due, first) {
  if (due) notice.textContent = text(first ? 'jumpAllow' : 'jumpClick');
  else if (owed) notice.textContent = '';
  owed = due;
}
document.addEventListener('click', () => { if (owed) follow(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && free === false) free = undefined; });
function follow() {
  if (draft) return;
  if (!canJump()) { if (doc?.groups.length) tell(jumpKey()); return; }
  if (free === false && history.length !== entries) free = undefined;
  if (free === false && mustClick()) { owe(true); return; }
  const x = ruler.scrollLeft + ROW_NUMBERS;
  const shown = layout(doc.columns, doc.groups).cells.filter(cell => !cell.hidden);
  jump(shown.reduce((best, cell) => (Math.abs(cell.left - x) < Math.abs(best.left - x) ? cell : best), shown[0]));
}

// À l'ouverture : une note de saut toute fraîche veut dire que ce saut a rechargé la page. Sur la première page du document, c'est peut-être l'adresse
// sans « /p/ » : Grist vient de prendre la nôtre, le prochain saut dira. Sinon (ou si ce prochain saut recharge encore), c'est le nom du document qui
// a changé (la formule de Grist garde l'ancien) : l'adresse est notée et le saut coupé, plutôt que de recharger la page à chaque clic. Il reprend seul
// quand l'adresse reconstruite change.
async function resume() {
  if (resumed || !address) return;
  resumed = true;
  const { at, last } = noted();
  if (!at || Date.now() - at > 30000) return;
  lastTry = doc.firstPage && !last;
  if (lastTry) return;
  await note({ off: address }).catch(() => {});
  notice.textContent = text('jumpOff');
  await refresh();
}
// Recalage à la saisie (PROTOTYPE). Grist ne dit au widget ni où la grille a défilé ni la colonne de son curseur : seulement la ligne (mesuré :
// labo/banc/cellule-serveur.mjs). Le seul moment où une colonne arrive, c'est quand la personne ÉCRIT dans une cellule. Le widget garde les deux
// dernières lignes du curseur telles qu'il les a vues, les relit quand Grist annonce un changement de données, et sait ainsi quelle colonne vient
// d'être modifiée : elle était donc à l'écran. Il applique alors à la règle la règle de défilement de Grist (au plus court, voir « jump »). C'est
// juste si la personne est arrivée là au clavier depuis une règle calée ; si elle a défilé à la souris, la colonne revient sous la règle, à un
// écran près. La grille, elle, ne bouge pas : un saut à ce moment-là déplacerait le curseur en pleine saisie.
const RECORD = { includeColumns: 'normal', expandRefs: false, keepEncoded: true };
const seen = new Map(); // ligne → ses valeurs, pour les deux dernières lignes du curseur
let watching = Promise.resolve(); // un message de Grist à la fois
const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);

async function watch({ tableId, rowId, dataChange }) {
  if (!tableId) return;
  const written = []; // { colId, stayed } : `stayed` si la ligne modifiée porte encore le curseur (Tab), pas si le curseur est descendu (Entrée)
  if (dataChange) {
    for (const [id, before] of seen) {
      const now = await grist.docApi.fetchSelectedRecord(id, RECORD);
      written.push(...Object.keys(now).filter(colId => differs(now[colId], before[colId])).map(colId => ({ colId, stayed: id === rowId })));
      seen.set(id, now);
    }
  }
  if (typeof rowId === 'number') { // pas la ligne d'ajout (« new »)
    const first = !cursorRow;
    cursorRow = rowId;
    if (first && doc) render(); // la première ligne reçue rend le saut possible : les viseurs apparaissent
    const values = seen.get(rowId) || await grist.docApi.fetchSelectedRecord(rowId, RECORD);
    seen.delete(rowId);
    seen.set(rowId, values); // la plus récente en dernier
    if (seen.size > 2) seen.delete(seen.keys().next().value);
  }
  if (written.length && doc?.section && !draft) snap(written);
}
grist.on('message', message => { watching = watching.then(() => watch(message)).catch(() => {}); });

// La règle de Grist, appliquée à la règle : une colonne à gauche de l'écran vient au bord gauche, une colonne à droite vient au bord droit, une
// colonne déjà à l'écran ne fait rien bouger. La largeur visible de la grille est celle du cadre, moins la barre verticale (supposée présente).
function snap(written) {
  const cells = layout(doc.columns, doc.groups).cells.filter(cell => !cell.hidden);
  const hits = written.map(({ colId, stayed }) => ({ stayed, index: cells.findIndex(cell => cell.colId === colId && !cell.computed) })).filter(hit => hit.index >= 0);
  if (!hits.length) return;
  const { index, stayed } = hits.reduce((first, hit) => (hit.index < first.index ? hit : first));
  reveal([cells[index], stayed && cells[index + 1]]); // après Tab, le curseur est sur la colonne suivante : Grist la montre aussi
}
function reveal(cells) {
  const width = gutter.offsetWidth + ruler.clientWidth - scrollbarWidth();
  let left = ruler.scrollLeft;
  for (const cell of cells) {
    if (cell) left = Math.min(Math.max(left, cell.left + cell.width - width), cell.left - ROW_NUMBERS);
  }
  ruler.scrollLeft = left;
}

function render() {
  gutter.style.width = `${ROW_NUMBERS}px`;
  ruler.title = `Collapse+ ${VERSION} · ${jumpState()}`;
  if (!doc.section) {
    gutter.replaceChildren();
    ruler.textContent = text('noTable');
    return;
  }
  const view = layout(doc.columns, doc.groups);
  const { tools, parts, width, form } = !draft ? groupsStep(view) : draft.step === 'pick' ? pickStep(view) : nameStep(view);
  const strip = node('div', { className: form ? 'cp-ruler is-form' : 'cp-ruler' }, ...parts);
  strip.style.width = width;
  const screen = draft?.step || 'groups'; // la personne cale la règle sur la grille à la main : elle garde sa position, sauf quand l'écran change
  const scrolled = screen === onScreen ? ruler.scrollLeft : 0;
  onScreen = screen;
  gutter.replaceChildren(...tools);
  ruler.replaceChildren(strip);
  ruler.scrollLeft = scrolled;
  ruler.classList.toggle('is-wide', ruler.scrollWidth > ruler.clientWidth + 1);
  // Un groupe replié et un groupe ouvert qui commencent au même endroit : le nom du groupe ouvert se range après la pastille (mesurée ici, une fois posée).
  for (const junction of strip.querySelectorAll('.cp-junction')) {
    const next = junction.nextElementSibling;
    if (next?.classList.contains('cp-bracket') && next.style.left === junction.style.left) next.style.paddingLeft = `${junction.offsetWidth + 4}px`;
  }
  strip.querySelector(draft?.step === 'name' ? '.cp-name' : `.cp-pick[data-index="${draft?.last}"]`)?.focus();
}

async function refresh() {
  doc = await load();
  if (!address && doc.docUrl) await findAddress().catch(() => {}); // dès qu'un groupe existe (la formule a une ligne où se calculer)
  render();
  await resume();
}

// Une écriture à la fois : le widget est « occupé » pendant qu'elle part, puis relit le document.
async function act(work) {
  if (locked()) return;
  busy = true;
  render();
  try {
    await work();
    notice.textContent = '';
  } catch (error) {
    notice.textContent = text('failed', { error: error.message });
  }
  busy = false;
  await refresh();
}

const run = (change, groups) => act(async () => {
  for (const group of groups) {
    await change(doc, group);
    doc = await load(); // chaque groupe part de l'état que Grist vient d'écrire
  }
});

// La table des groupes est créée avec l'accord de la personne ; un refus n'écrit rien et garde le brouillon.
const askTable = () => new Promise(done => {
  const yes = node('button', { value: 'yes', textContent: text('askYes'), className: 'cp-primary' });
  const dialog = node('dialog', { title: text('askBody'), onclose: () => { dialog.remove(); done(dialog.returnValue === 'yes'); } },
    node('form', { method: 'dialog' }, node('strong', { textContent: text('askTitle') }), node('button', { value: 'no', textContent: text('askNo') }), yes));
  document.body.append(dialog);
  dialog.showModal();
  yes.focus(); // pas d'attribut `autofocus` : un cadre d'un autre site le refuse (message d'erreur dans la console)
});

const create = () => draft.picked.size > 1 && draft.name.trim() && act(async () => {
  if (!doc.hasTable) {
    if (!(await askTable())) return;
    await createTable();
    doc = await load();
  }
  await addGroup(doc, draft.name.trim(), [...draft.picked]);
  draft = null;
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && draft && !document.querySelector('dialog[open]')) goTo(draft.step === 'name' ? 'pick' : null);
});

// Pas de relecture pendant qu'on tape un nom (le champ serait recréé) ni pendant une écriture.
const idle = () => !busy && !document.hidden && draft?.step !== 'name';
const tick = async full => {
  try {
    if (owed && free === false && history.length !== entries) follow(); // la personne vient de répondre à la barre de Firefox : la grille due arrive seule
    if (!idle() || !(full || await changed(doc))) return;
    const before = doc.columns;
    await refresh();
    touched(before);
  } catch { /* un raté de relecture se rattrape au tour suivant */ }
};

// Recalage quand la personne touche UNE colonne de la grille (largeur, place, nom, ajout) : Grist l'écrit dans le document, le widget le lit au tour
// suivant, et cette colonne est à l'écran de qui vient de la toucher. La règle s'y recale, au plus court. Plusieurs colonnes d'un coup : un repli ou
// un dépli, rien à en déduire. Limite : dans un document partagé, le geste d'une autre personne recale aussi la règle.
function touched(before) {
  const old = new Map(before.filter(column => !column.hidden).map(column => [column.colRef, column]));
  const same = (was, now) => was && was.width === now.width && was.pos === now.pos && was.label === now.label;
  const hits = doc.columns.filter(column => !column.hidden && !same(old.get(column.colRef), column));
  if (hits.length === 1 && !draft) reveal(layout(doc.columns, doc.groups).cells.filter(cell => cell.colRef === hits[0].colRef));
}

grist.ready({ requiredAccess: 'full' });
// Sans accès complet, certains appels de l'API ne répondent jamais : on n'attend pas plus de 5 secondes.
const start = async () => {
  try {
    if (!readonly) await migrate();
  } catch (error) {
    broken = error.message;
    notice.textContent = text('failed', { error: error.message });
  }
  await refresh();
  // Le saut a besoin de la ligne du curseur de la grille : le widget se lie à elle, une fois (comme « sélectionner par » dans le panneau de droite).
  // Seulement s'il montre la même table qu'elle (`linked` est vrai sinon) : Grist ne lie pas ainsi deux tables différentes.
  if (!readonly && doc.own && doc.section && !doc.linked) await apply([['UpdateRecord', '_grist_Views_section', doc.own, { linkSrcSectionRef: doc.section, linkSrcColRef: 0, linkTargetColRef: 0 }]]).catch(() => {});
};
Promise.race([start(), new Promise((_, reject) => setTimeout(reject, 5000))]).then(() => {
  document.body.dataset.cp = 'ready';
  setInterval(() => tick(false), 700); // un redimensionnement à la main s'écrit au relâché de la souris
  setInterval(() => tick(true), 4000);
}, () => {
  gutter.replaceChildren();
  ruler.textContent = text('noAccess');
  document.body.dataset.cp = 'no-access';
});
