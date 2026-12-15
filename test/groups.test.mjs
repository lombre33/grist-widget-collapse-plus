import { test } from 'node:test';
import assert from 'node:assert/strict';
import { definedGroups, groupState } from '../js/groups.js';

const col = (colRef, colId, pos, visible = true, label = colId) => ({ colRef, colId, label, pos, visible });
// Les colonnes de la capture d'Antoine (table Projets).
const projets = [
  col(1, 'Total_investissement', 1, true, 'Total investissement'), col(2, 'Total_Personnel', 2, true, 'Total Personnel'), col(3, 'Part_Idex', 3), col(4, 'cofinancement', 4),
  col(5, 'Cofinanceur_1', 5), col(6, 'cofinanceur_E', 6), col(7, 'Cofinanceur_P', 7),
  col(8, 'c2029_M10_Fonct', 8, true, '2029_M10_Fonct'), col(9, 'c2029_M20_Inv', 9, true, '2029_M20_Inv'), col(10, 'c2029_M30_Pers', 10, true, '2029_M30_Pers'),
  col(11, 'Convention_d', 11), col(12, 'Convention_', 12),
];

test('definedGroups : les colonnes choisies, dans l’ordre de la vue ; les colonnes disparues et les groupes vides sont ignorés', () => {
  const groups = definedGroups(projets, [
    { id: 2, label: '2029', cols: [10, 9, 8] },
    { id: 1, label: 'Cofinancement', cols: [4, 5, 6, 7, 999] },
    { id: 3, label: 'Vide', cols: [999] },
  ]);
  assert.deepEqual(groups.map(g => [g.key, g.label, g.columns.map(c => c.colRef)]), [
    ['g1', 'Cofinancement', [4, 5, 6, 7]], ['g2', '2029', [8, 9, 10]],
  ]);
});

test('groupState : ouvert, replié, mélangé', () => {
  assert.equal(groupState({ columns: [col(1, 'a', 1), col(2, 'b', 2)] }), 'open');
  assert.equal(groupState({ columns: [col(1, 'a', 1, false), col(2, 'b', 2, false)] }), 'closed');
  assert.equal(groupState({ columns: [col(1, 'a', 1, false), col(2, 'b', 2)] }), 'mixed');
});

test('rulerLayout : un groupe ouvert couvre ses colonnes, un groupe replié se place à la jonction', async () => {
  const { rulerLayout } = await import('../js/groups.js');
  const cols = [col(1, 'Nom', 1), col(2, 'a_1', 2), col(3, 'a_2', 3), col(4, 'b_1', 4, false), col(5, 'b_2', 5, false), col(6, 'Fin', 6)];
  cols[2].width = 173;
  const groups = definedGroups(cols, [{ id: 1, label: 'a', cols: [2, 3] }, { id: 2, label: 'b', cols: [4, 5] }]);
  const layout = rulerLayout(cols, groups);
  assert.deepEqual(layout.groups.map(g => [g.group.label, g.left, g.width]), [['a', 153, 273], ['b', 426, 0]]);
  assert.equal(layout.total, 526);
});
