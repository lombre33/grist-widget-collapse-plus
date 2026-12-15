// Collapse+ : une règle posée juste au-dessus de la vue table ; chaque groupe de colonnes y est une accolade avec son « − » (replier) ou son « + » (déplier).
// Les groupes sont ceux que la personne crée ici même : « Nouveau groupe », cocher les colonnes, les nommer.
import { definedGroups, groupState, rulerLayout, ROW_NUMBERS_WIDTH } from './groups.js';
import { readDocument, fieldsSignature, sectionColumns, createTables, addGroup, removeGroup, collapse, expand } from './store.js';
import { t, lang, readonly } from './i18n.js';

const $ = selector => document.querySelector(selector);
const REFRESH_MS = 4000;
// Un redimensionnement à la main s'écrit dans la largeur du champ au relâché de la souris (mesuré) : on surveille cette seule petite table de près.
const WATCH_MS = 700;
let signature = '';
let doc = null;
let targetId = null;
let busy = false;
let selectedTableId = null;
// Le groupe en cours de création : colonnes cochées (colRef), nom saisi, dernière colonne cochée (pour Maj + clic).
let draft = null;
let focusCol = null;

document.documentElement.lang = lang;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children);
  return node;
}

function setStatus(text, kind = '') {
  const status = $('#cp-status');
  status.textContent = text || '';
  status.dataset.kind = kind;
}

// Un écran de message (jamais un écran vide) : la cause et le geste.
function showMessage(...lines) {
  $('#cp-groups').replaceChildren(el('div', { class: 'cp-message' }, ...lines.map(line => el('p', {}, line))));
  $('#cp-tools').replaceChildren();
}

function chooseTarget() {
  if (doc.targets.some(s => s.id === targetId)) return;
  const tableRef = [...doc.tables.values()].find(table => table.tableId === selectedTableId)?.id;
  targetId = (doc.targets.find(s => s.tableRef === tableRef) || doc.targets[0])?.id ?? null;
}

const groupsOf = columns => definedGroups(columns, doc.groupRows.filter(row => row.section === targetId));

// Le choix de la vue table, seulement s'il y en a plusieurs sur la page : une petite liste en surimpression à droite de la ligne.
function renderTools() {
  const tools = [];
  if (doc.targets.length > 1 && !draft) {
    tools.push(el('label', { class: 'cp-target' }, el('span', {}, t('target')),
      el('select', { onchange: event => { targetId = Number(event.target.value); render(); } },
        ...doc.targets.map(s => el('option', { value: s.id, selected: s.id === targetId }, s.label)))));
  }
  $('#cp-tools').replaceChildren(...tools);
}

// Un bouton carré du coin (au-dessus des numéros de ligne) : un seul signe, son nom dans l'info-bulle et pour les lecteurs d'écran.
function cornerButton(id, sign, label, onclick, { disabled = false, slot = 0, primary = false } = {}) {
  const button = el('button', { type: 'button', id, class: `cp-corner${primary ? ' is-primary' : ''}`, 'aria-label': label, title: readonly && !disabled ? t('readonly') : label, disabled: disabled || readonly, onclick },
    el('span', { class: 'cp-sign', 'aria-hidden': 'true' }, sign));
  button.style.left = `${2 + slot * 25}px`;
  return button;
}

function startDraft() {
  draft = { picked: new Set(), name: '', last: null, step: 'pick' };
  render();
}

// La case d'une colonne : coche ou décoche ; Maj + clic coche la plage entre la dernière case cochée et celle-ci.
function pick(cells, colRef, shift) {
  const owned = new Set(groupsOf(cells.map(c => c.column)).flatMap(g => g.columns.map(c => c.colRef)));
  const free = cells.filter(c => !owned.has(c.column.colRef));
  if (shift && draft.last != null) {
    const a = free.findIndex(c => c.column.colRef === draft.last);
    const b = free.findIndex(c => c.column.colRef === colRef);
    if (a >= 0 && b >= 0) for (const c of free.slice(Math.min(a, b), Math.max(a, b) + 1)) draft.picked.add(c.column.colRef);
  } else if (draft.picked.has(colRef)) draft.picked.delete(colRef);
  else draft.picked.add(colRef);
  draft.last = colRef;
  focusCol = colRef;
  render();
}

// La règle : chaque groupe ouvert est une accolade qui couvre ses colonnes (largeurs réelles des champs) ; chaque groupe replié, un « + » à la jonction
// où ses colonnes étaient (côte à côte s'il y en a plusieurs au même endroit). Le coin, au-dessus des numéros de ligne, replie ou déplie tout.
function render() {
  chooseTarget();
  if (targetId == null) return showMessage(t('noTarget'));
  const columns = sectionColumns(doc, targetId);
  const groups = groupsOf(columns);
  renderTools();
  const layout = rulerLayout(columns, groups);
  const disabled = readonly || busy;
  const ruler = el('div', { class: 'cp-ruler' });
  // La règle garde son défilement d'une relecture à l'autre (la personne la cale sur la grille à la main : le widget ne voit pas le défilement de la grille).
  const scrolled = $('#cp-groups').scrollLeft;
  const place = () => { $('#cp-groups').scrollLeft = scrolled; };
  ruler.style.width = `${Math.max(layout.total, 120)}px`;
  if (draft && draft.step === 'pick') {
    // 1. Une case au milieu de l'en-tête de chaque colonne ; le coin : annuler, continuer.
    const owner = new Map(groups.flatMap(g => g.columns.map(c => [c.colRef, g.label])));
    ruler.append(
      cornerButton('cp-cancel', '✕', t('cancel'), () => { draft = null; render(); }, { slot: 0 }),
      cornerButton('cp-next', '→', t('next'), () => { draft.step = 'name'; render(); }, { slot: 1, disabled: draft.picked.size < 2, primary: true }));
    for (const { column, left, width } of layout.cells) {
      const taken = owner.get(column.colRef);
      const box = el('input', {
        type: 'checkbox', class: 'cp-pick', 'data-col': String(column.colRef), 'data-label': column.label, checked: draft.picked.has(column.colRef), disabled: Boolean(taken),
        'aria-label': taken ? t('taken', { label: column.label, group: taken }) : t('pick', { label: column.label }), title: taken ? t('taken', { label: column.label, group: taken }) : t('pickTip', { label: column.label }),
        onclick: event => pick(layout.cells, column.colRef, event.shiftKey),
        onkeydown: event => { if (event.key === 'Enter' && draft.picked.size >= 2) { event.preventDefault(); draft.step = 'name'; render(); } },
      });
      box.style.left = `${left + width / 2 - 8}px`;
      ruler.append(box);
    }
    $('#cp-groups').replaceChildren(ruler);
    place();
    if (focusCol != null) $(`.cp-pick[data-col="${focusCol}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (draft) {
    // 2. Le nom se tape dans l'accolade du futur groupe, sur ses colonnes ; le coin : annuler, créer.
    const chosen = layout.cells.filter(c => draft.picked.has(c.column.colRef));
    const left = Math.min(...chosen.map(c => c.left));
    const right = Math.max(...chosen.map(c => c.left + c.width));
    const input = el('input', {
      type: 'text', class: 'cp-name', 'data-fk': 'name', placeholder: t('groupName'), 'aria-label': t('groupName'), maxlength: '60', value: draft.name, disabled: busy,
      oninput: event => { draft.name = event.target.value; $('#cp-create').disabled = !draft.name.trim(); },
      onkeydown: event => {
        if (event.key === 'Enter') { event.preventDefault(); createGroup(); }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); draft.step = 'pick'; render(); }
      },
    });
    const bracket = el('div', { class: 'cp-bracket is-draft' }, input);
    bracket.style.left = `${left}px`;
    bracket.style.width = `${right - left}px`;
    ruler.append(
      cornerButton('cp-cancel', '✕', t('cancel'), () => { draft = null; render(); }, { slot: 0 }),
      cornerButton('cp-create', '✓', t('create'), createGroup, { slot: 1, disabled: busy || !draft.name.trim(), primary: true }),
      bracket);
    $('#cp-groups').replaceChildren(ruler);
    place();
    input.focus({ preventScroll: true });
    return;
  }
  if (!groups.length) {
    ruler.append(el('button', { type: 'button', id: 'cp-new', class: 'cp-btn cp-first', disabled, title: readonly ? t('readonly') : false, onclick: startDraft }, '+ ' + t('newGroup')));
    $('#cp-groups').replaceChildren(ruler);
    place();
    return;
  }
  ruler.append(cornerButton('cp-new', '+', t('newGroup'), startDraft, { slot: 0, disabled: busy }));
  if (groups.length > 1) {
    const anyOpen = groups.some(g => groupState(g) !== 'closed');
    ruler.append(cornerButton('cp-all', anyOpen ? '−' : '+', anyOpen ? t('collapseAll') : t('expandAll'), () => run(anyOpen ? 'collapse' : 'expand', groups), { slot: 1, disabled: busy }));
  }
  const junctions = new Map();
  for (const { group, left, width } of layout.groups) {
    const state = groupState(group);
    const closed = state === 'closed';
    const label = closed ? t('expand', { label: group.label }) : t('collapse', { label: group.label });
    const button = el('button', {
      type: 'button', class: `cp-group is-${state}`, 'data-group': group.key, 'aria-expanded': String(!closed), 'aria-label': label, disabled,
      title: readonly ? t('readonly') : `${label} · ${t('columns', { n: group.columns.length })}`,
      onclick: () => run(closed ? 'expand' : 'collapse', [group]),
    }, el('span', { class: 'cp-sign', 'aria-hidden': 'true' }, closed ? '+' : '−'), el('span', { class: 'cp-label' }, group.label));
    const del = el('button', { type: 'button', class: 'cp-del', 'data-del': group.key, disabled, 'aria-label': t('remove', { label: group.label }), title: t('remove', { label: group.label }), onclick: () => dropGroup(group) }, '×');
    if (closed) {
      if (!junctions.has(left)) junctions.set(left, []);
      junctions.get(left).push(el('span', { class: 'cp-closed', 'data-group': group.key }, button, del));
      continue;
    }
    const bracket = el('div', { class: `cp-bracket is-${state}`, 'data-group': group.key }, button, del);
    bracket.style.left = `${left}px`;
    bracket.style.width = `${width}px`;
    ruler.append(bracket);
  }
  for (const [left, items] of junctions) {
    const junction = el('div', { class: 'cp-junction' }, ...items);
    junction.style.left = `${left}px`;
    ruler.append(junction);
  }
  $('#cp-groups').replaceChildren(ruler);
  place();
}

// La question des tables : « Créer les tables » a le focus ; « Ne pas créer » et Échap refusent. Le refus n'est pas retenu.
function askCreateTables() {
  return new Promise(resolve => {
    const dialog = $('#cp-ask');
    const finish = answer => { dialog.hidden = true; dialog.removeEventListener('keydown', onKey); resolve(answer); };
    const onKey = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(false); } };
    $('#cp-ask-title').textContent = t('askTitle');
    $('#cp-ask-title').title = t('askBody');
    $('#cp-ask-body').textContent = t('askBody');
    $('#cp-ask-yes').textContent = t('askYes');
    $('#cp-ask-no').textContent = t('askNo');
    $('#cp-ask-yes').onclick = () => finish(true);
    $('#cp-ask-no').onclick = () => finish(false);
    dialog.addEventListener('keydown', onKey);
    dialog.hidden = false;
    $('#cp-ask-yes').focus();
  });
}

// Une écriture à la fois : le widget est « occupé » pendant qu'elle part, puis relit le document.
async function guarded(work) {
  if (busy || readonly) return;
  busy = true;
  render();
  try {
    await work();
    setStatus('');
  } catch (error) {
    setStatus(t('failed', { error: error?.message || String(error) }), 'error');
  } finally {
    busy = false;
    doc = await readDocument().catch(() => doc);
    render();
    document.body.dataset.cp = 'ready';
  }
}

// Les tables du widget manquent : une seule question, et un refus n'écrit rien.
async function ensureTables() {
  if (doc.hasState && doc.hasConfig) return true;
  if (!(await askCreateTables())) return false;
  await createTables(doc);
  doc = await readDocument();
  return true;
}

const run = (action, groups) => guarded(async () => {
  if (action === 'collapse' && !(await ensureTables())) return;
  // Les colonnes des groupes demandés, relues juste avant d'écrire, en un seul lot (« Tout déplier » remet tout d'un coup, dans l'ordre).
  const keys = new Set(groups.map(g => g.key));
  const columns = groupsOf(sectionColumns(doc, targetId)).filter(g => keys.has(g.key)).flatMap(g => g.columns);
  await (action === 'collapse' ? collapse(doc, targetId, columns) : expand(targetId, columns));
});

const createGroup = () => {
  if (!draft || draft.picked.size < 2 || !draft.name.trim()) return;
  const { name, picked } = draft;
  const sectionId = targetId;
  const order = sectionColumns(doc, sectionId).filter(c => picked.has(c.colRef)).map(c => c.colRef);
  return guarded(async () => {
    if (!(await ensureTables())) return;
    await addGroup(sectionId, name.trim(), order);
    draft = null;
    focusCol = null;
  });
};

// Supprimer un groupe replié le déplie d'abord : jamais une colonne perdue sans retour.
const dropGroup = group => guarded(async () => {
  const fresh = groupsOf(sectionColumns(doc, targetId)).find(g => g.key === group.key);
  if (fresh && groupState(fresh) !== 'open') {
    await expand(targetId, fresh.columns);
    doc = await readDocument();
  }
  await removeGroup(group.id);
});

// Pas de relecture pendant qu'on tape le nom d'un groupe (le champ serait recréé) ni pendant une écriture.
const quiet = () => busy || document.hidden || draft?.step === 'name';

async function refresh() {
  if (quiet()) return;
  try {
    doc = await readDocument();
    signature = fieldsSignature(doc.fields, targetId);
    render();
  } catch (e) { /* un raté de relecture se rattrape au tour suivant */ }
}

// Les champs de la vue voisine (ordre, largeur) changent sans prévenir le widget : si leur signature bouge, on relit tout de suite.
async function watch() {
  if (quiet() || targetId == null) return;
  try {
    const now = fieldsSignature(await grist.docApi.fetchTable('_grist_Views_section_field'), targetId);
    if (now !== signature) await refresh();
  } catch (e) { /* idem */ }
}

// Sans accès, certains appels de l'API ne répondent jamais : on n'attend pas plus de quelques secondes.
const withTimeout = (promise, ms = 5000) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && draft && $('#cp-ask').hidden) { draft = null; render(); }
});

async function start() {
  setStatus(t('connecting'));
  grist.ready({ requiredAccess: 'full' });
  try {
    selectedTableId = await withTimeout(grist.selectedTable.getTableId(), 2000);
  } catch (e) { selectedTableId = null; }
  try {
    doc = await withTimeout(readDocument());
  } catch (e) {
    setStatus('');
    showMessage(t('noAccess'), t('noAccessHow'));
    document.body.dataset.cp = 'no-access';
    return;
  }
  setStatus(readonly ? t('readonly') : '');
  render();
  document.body.dataset.cp = 'ready';
  // Grist ne prévient pas le widget d'un changement de la vue voisine : relecture des métadonnées (petites) à intervalle, et au retour sur l'onglet.
  signature = fieldsSignature(doc.fields, targetId);
  setInterval(refresh, REFRESH_MS);
  setInterval(watch, WATCH_MS);
  document.addEventListener('visibilitychange', refresh);
}

start();
