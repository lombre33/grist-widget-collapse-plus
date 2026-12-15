import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prefixOf, autoGroups, configGroups, groupState } from '../js/groups.js';

const col = (colRef, colId, pos, visible = true, label = colId) => ({ colRef, colId, label, pos, visible });
// Les colonnes de la capture d'Antoine (table Projets).
const projets = [
  col(1, 'Total_investissement', 1, true, 'Total investissement'), col(2, 'Total_Personnel', 2, true, 'Total Personnel'), col(3, 'Part_Idex', 3), col(4, 'cofinancement', 4),
  col(5, 'Cofinanceur_1', 5), col(6, 'cofinanceur_E', 6), col(7, 'Cofinanceur_P', 7),
  col(8, 'c2029_M10_Fonct', 8, true, '2029_M10_Fonct'), col(9, 'c2029_M20_Inv', 9, true, '2029_M20_Inv'), col(10, 'c2029_M30_Pers', 10, true, '2029_M30_Pers'),
  col(11, 'Convention_d', 11), col(12, 'Convention_', 12),
];

test('prefixOf : ce qui précède le premier « _ »', () => {
  assert.equal(prefixOf('2029_M10_Fonct'), '2029');
  assert.equal(prefixOf('cofinancement'), null);
  assert.equal(prefixOf('Convention_'), null);
});

test('autoGroups : préfixes communs du libellé (Grist préfixe « c » un identifiant qui commence par un chiffre), sans casse, dès deux colonnes, dans l’ordre de la vue', () => {
  const groups = autoGroups(projets);
  assert.deepEqual(groups.map(g => [g.label, g.columns.map(c => c.colRef)]), [
    ['Cofinanceur', [5, 6, 7]], ['2029', [8, 9, 10]],
  ]);
});

test('configGroups : un préfixe déclaré prend aussi le libellé et la colonne sans « _ »', () => {
  const groups = configGroups(projets, [{ label: 'Cofinancement', prefix: 'cofinanc' }, { label: '2029', prefix: '2029' }, { label: '', prefix: '' }]);
  assert.deepEqual(groups.map(g => [g.label, g.columns.map(c => c.colRef)]), [
    ['Cofinancement', [4, 5, 6, 7]], ['2029', [8, 9, 10]],
  ]);
});

test('groupState : ouvert, replié, mélangé', () => {
  assert.equal(groupState({ columns: [col(1, 'a', 1), col(2, 'b', 2)] }), 'open');
  assert.equal(groupState({ columns: [col(1, 'a', 1, false), col(2, 'b', 2, false)] }), 'closed');
  assert.equal(groupState({ columns: [col(1, 'a', 1, false), col(2, 'b', 2)] }), 'mixed');
});
