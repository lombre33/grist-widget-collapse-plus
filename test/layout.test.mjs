import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Le script est classique (sans import) pour se coller tel quel dans le constructeur de widget : on le charge avec un navigateur factice, sans Grist.
const noop = () => {};
const never = () => new Promise(noop); // Grist ne répond jamais : le script démarre et reste en attente
const context = vm.createContext({
  URLSearchParams, document: { querySelector: () => ({ addEventListener: noop }), addEventListener: noop }, location: { search: '', pathname: '/' }, window: { addEventListener: noop, parent: { postMessage: noop } }, navigator: { language: 'fr' },
  grist: { ready: noop, docApi: { fetchTable: never, listTables: never }, selectedTable: { getTableId: never } }, setTimeout: noop, setInterval: noop,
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
