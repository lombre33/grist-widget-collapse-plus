// Collapse+ : une barre de boutons, un par groupe de colonnes, qui replie ou déplie le groupe dans la vue table voisine.
import { autoGroups, configGroups, groupState } from './groups.js';
import { readDocument, sectionColumns, createStateTable, collapse, expand } from './store.js';
import { t, lang, readonly } from './i18n.js';

const $ = selector => document.querySelector(selector);
const REFRESH_MS = 4000;
let doc = null;
let targetId = null;
let busy = false;
let selectedTableId = null;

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

function groupsOf(columns) {
  return doc.rules.length ? configGroups(columns, doc.rules) : autoGroups(columns);
}

function chooseTarget() {
  if (doc.targets.some(s => s.id === targetId)) return;
  const tableRef = [...doc.tables.values()].find(table => table.tableId === selectedTableId)?.id;
  targetId = (doc.targets.find(s => s.tableRef === tableRef) || doc.targets[0])?.id ?? null;
}

function render() {
  chooseTarget();
  if (targetId == null) return showMessage(t('noTarget'));
  const columns = sectionColumns(doc, targetId);
  const groups = groupsOf(columns);
  const disabled = readonly || busy;
  const tools = [];
  if (doc.targets.length > 1) {
    tools.push(el('label', { class: 'cp-target' }, el('span', {}, t('target')),
      el('select', { onchange: event => { targetId = Number(event.target.value); render(); } },
        ...doc.targets.map(s => el('option', { value: s.id, selected: s.id === targetId }, s.label)))));
  }
  if (groups.length > 1) {
    const anyOpen = groups.some(g => groupState(g) !== 'closed');
    tools.push(el('button', { type: 'button', class: 'cp-all', disabled, title: readonly ? t('readonly') : false, onclick: () => run(anyOpen ? 'collapse' : 'expand', groups) },
      anyOpen ? t('collapseAll') : t('expandAll')));
  }
  $('#cp-tools').replaceChildren(...tools);
  if (!groups.length) return showMessage(t('noGroups'));
  $('#cp-groups').replaceChildren(...groups.map(group => {
    const state = groupState(group);
    const closed = state === 'closed';
    const label = closed ? t('expand', { label: group.label }) : t('collapse', { label: group.label });
    return el('button', {
      type: 'button', class: `cp-group is-${state}`, 'data-group': group.key, 'aria-expanded': String(!closed), disabled,
      title: readonly ? t('readonly') : `${label} · ${t('columns', { n: group.columns.length })}`,
      onclick: () => run(closed ? 'expand' : 'collapse', [group]),
    }, el('span', { class: 'cp-sign', 'aria-hidden': 'true' }, closed ? '+' : '−'), el('span', { class: 'cp-label' }, group.label), el('span', { class: 'cp-count' }, String(group.columns.length)));
  }));
}

// La question de la table d'état : « Créer la table » a le focus ; « Ne pas créer » et Échap refusent. Le refus n'est pas retenu.
function askCreateTable() {
  return new Promise(resolve => {
    const dialog = $('#cp-ask');
    const finish = answer => { dialog.hidden = true; dialog.removeEventListener('keydown', onKey); resolve(answer); };
    const onKey = event => { if (event.key === 'Escape') { event.preventDefault(); finish(false); } };
    $('#cp-ask-title').textContent = t('askTitle');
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

async function run(action, groups) {
  if (busy || readonly) return;
  busy = true;
  render();
  try {
    if (action === 'collapse' && !doc.hasState) {
      if (!(await askCreateTable())) return;
      await createStateTable();
      doc = await readDocument();
    }
    // Les colonnes des groupes demandés, relues juste avant d'écrire, en un seul lot (« Tout déplier » remet tout d'un coup, dans l'ordre).
    const keys = new Set(groups.map(g => g.key));
    const columns = groupsOf(sectionColumns(doc, targetId)).filter(g => keys.has(g.key)).flatMap(g => g.columns);
    await (action === 'collapse' ? collapse(doc, targetId, columns) : expand(targetId, columns));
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

async function refresh() {
  if (busy || document.hidden) return;
  try {
    doc = await readDocument();
    render();
  } catch (e) { /* un raté de relecture se rattrape au tour suivant */ }
}

// Sans accès, certains appels de l'API ne répondent jamais : on n'attend pas plus de quelques secondes.
const withTimeout = (promise, ms = 5000) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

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
  setInterval(refresh, REFRESH_MS);
  document.addEventListener('visibilitychange', refresh);
}

start();
