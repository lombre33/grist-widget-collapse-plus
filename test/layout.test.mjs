import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Le script est classique (sans import) pour se coller tel quel dans le constructeur de widget : on le charge avec un navigateur factice, sans Grist.
const noop = () => {};
const never = () => new Promise(noop); // Grist ne répond jamais : le script démarre et reste en attente
const context = vm.createContext({
  URLSearchParams, document: { querySelector: () => ({ addEventListener: noop }), addEventListener: noop }, location: { search: '', pathname: '/' }, navigator: { language: 'fr' },
  grist: { ready: noop, on: noop, docApi: { fetchTable: never, listTables: never }, selectedTable: { getTableId: never } }, setTimeout: noop, setInterval: noop,
});
vm.runInContext(readFileSync(new URL('../collapse-plus.js', import.meta.url), 'utf8'), context);
const layout = (...args) => JSON.parse(JSON.stringify(context.layout(...args))); // recopié pour sortir du contexte (sinon deepEqual refuse les prototypes)
const ROW_NUMBERS = vm.runInContext('ROW_NUMBERS', context); // les const du script ne sont pas des propriétés du contexte

const column = (colRef, pos, width = 0, hidden = false) => ({ colRef, label: `c${colRef}`, pos, width, hidden });
const group = (id, cols, hidden = []) => ({ id, label: `g${id}`, cols, hidden });

test('les colonnes se suivent dans l’ordre de la vue, avec leur largeur (100 px par défaut)', () => {
  const { cells, total } = layout([column(2, 2, 173), column(1, 1), column(3, 3)], []);
  assert.deepEqual(cells.map(cell => [cell.colRef, cell.left, cell.width]), [[1, ROW_NUMBERS, 100], [2, 153, 173], [3, 326, 100]]);
  assert.equal(total, 426);
});

test('un groupe ouvert couvre ses colonnes', () => {
  const { spans } = layout([column(1, 1), column(2, 2), column(3, 3, 173), column(4, 4)], [group(1, [2, 3])]);
  assert.deepEqual(spans.map(span => [span.left, span.width, span.closed]), [[153, 273, false]]);
});

test('un groupe replié tient à la jonction où ses colonnes étaient, sans largeur', () => {
  const columns = [column(1, 1), column(2, 2, 0, true), column(3, 3, 0, true), column(4, 4)];
  const { spans } = layout(columns, [group(1, [2, 3], [{ col: 2 }, { col: 3 }])]);
  assert.deepEqual(spans.map(span => [span.left, span.width, span.closed]), [[153, 0, true]]);
});

test('un groupe dont toutes les colonnes ont disparu du document n’est pas dessiné', () => {
  assert.deepEqual(layout([column(1, 1)], [group(1, [9])]).spans, []);
});

// La teinte d'un groupe : les écritures que `paint` prépare (aucun Grist ici : on regarde seulement où elle écrit, et ce qu'elle garde).
const paint = (...args) => JSON.parse(JSON.stringify(context.paint(...args)));
const [PALETTE, spare] = [vm.runInContext('PALETTE', context), vm.runInContext('spare', context)];
const [fill, ink] = PALETTE[0];
const shown = (colRef, options = '', colOptions = '') => ({ colRef, fieldId: colRef * 10, options, colOptions });
const written = action => [action[1], action[2], JSON.parse(action[3].widgetOptions)];

test('la teinte s’écrit dans les options de la colonne, ou dans celles du champ s’il a ses propres réglages ; le reste est gardé', () => {
  const actions = paint({ columns: [shown(1, '', '{"decimals":2}'), shown(2, '{"alignment":"left"}', '{"decimals":2}'), shown(3)] }, [1, 2], PALETTE[0]);
  assert.deepEqual(actions.map(written), [
    ['_grist_Tables_column', 1, { decimals: 2, headerFillColor: fill, headerTextColor: ink }],
    ['_grist_Views_section_field', 20, { alignment: 'left', headerFillColor: fill, headerTextColor: ink }],
  ]);
});

test('un en-tête que la personne a coloré elle-même n’est ni recouvert ni effacé', () => {
  const columns = [shown(1, '', '{"headerFillColor":"#FF0000"}'), shown(2, '{"headerTextColor":"#00FF00"}')];
  assert.deepEqual(paint({ columns }, [1, 2], PALETTE[0]), []);
  assert.deepEqual(paint({ columns }, [1, 2]), []);
});

test('retirer une teinte ne retire que la nôtre, et n’écrit rien là où il n’y en a pas', () => {
  const ours = JSON.stringify({ decimals: 2, headerFillColor: fill, headerTextColor: ink });
  const actions = paint({ columns: [shown(1, '', ours), shown(2, ours), shown(3, '', '{"decimals":2}'), shown(4)] }, [1, 2, 3, 4]);
  assert.deepEqual(actions.map(written), [['_grist_Tables_column', 1, { decimals: 2 }], ['_grist_Views_section_field', 20, { decimals: 2 }]]);
});

test('un groupe prend la teinte la moins portée, la première en cas d’égalité', () => {
  assert.equal(spare([]), 1);
  assert.equal(spare([{ color: 1 }, { color: 2 }, { color: 0 }]), 3);
  assert.equal(spare(PALETTE.map((_, index) => ({ color: index + 1 }))), 1);
  assert.equal(spare([...PALETTE.map((_, index) => ({ color: index + 1 })), { color: 1 }]), 2);
});

