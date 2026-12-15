// Groupes de colonnes : calcul pur (aucun appel à Grist), gardé par test/groups.test.mjs.
// Une colonne : { colRef, colId, label, pos, visible }.

const byPos = (a, b) => a.pos - b.pos;

// Les groupes que la personne a créés : une ligne de CollapsePlus_Groups = { id, label, cols: [colRef…] } pour la vue table. Les colonnes disparues du document
// sont ignorées ; un groupe sans colonne n'est pas montré. Dans l'ordre où le premier champ de chaque groupe apparaît dans la vue.
export function definedGroups(columns, rows) {
  const byRef = new Map(columns.map(column => [column.colRef, column]));
  return rows
    .map(row => ({ key: `g${row.id}`, id: row.id, label: String(row.label || '').trim(), columns: row.cols.map(ref => byRef.get(ref)).filter(Boolean).sort(byPos) }))
    .filter(group => group.columns.length > 0)
    .sort((a, b) => a.columns[0].pos - b.columns[0].pos);
}

// L'état d'un groupe : « open » (tout visible), « closed » (tout replié), « mixed ».
export function groupState(group) {
  const shown = group.columns.filter(column => column.visible).length;
  if (shown === group.columns.length) return 'open';
  return shown === 0 ? 'closed' : 'mixed';
}

// La règle au-dessus de la grille : où dessiner chaque groupe, en pixels depuis le bord gauche de la vue table.
// Mesuré dans grist-static 0.1.6 (labo/run-collapse.mjs) : la première colonne commence 53 px après le bord gauche (numéros de ligne 52 px + 1 px de trait)
// et un champ de largeur 0 (jamais redimensionné) fait 100 px.
export const ROW_NUMBERS_WIDTH = 53;
export const DEFAULT_COLUMN_WIDTH = 100;

export function rulerLayout(columns, groups) {
  const at = new Map();
  const cells = [];
  let x = ROW_NUMBERS_WIDTH;
  for (const column of [...columns].sort(byPos)) {
    const width = column.visible ? (column.width || DEFAULT_COLUMN_WIDTH) : 0;
    at.set(column.colRef, { left: x, width });
    if (column.visible) cells.push({ column, left: x, width });
    x += width;
  }
  return {
    total: x,
    cells,
    groups: groups.map(group => {
      const shown = group.columns.filter(c => c.visible).map(c => at.get(c.colRef));
      if (!shown.length) return { group, left: at.get(group.columns[0].colRef).left, width: 0 };
      const left = Math.min(...shown.map(s => s.left));
      const right = Math.max(...shown.map(s => s.left + s.width));
      return { group, left, width: right - left };
    }),
  };
}
