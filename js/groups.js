// Groupes de colonnes : calcul pur (aucun appel à Grist), gardé par test/groups.test.mjs.
// Une colonne : { colRef, colId, label, pos, visible }.

// Le préfixe d'une colonne : ce qui précède le premier « _ » de son identifiant (« 2029_M10_Fonct » → « 2029 »).
export function prefixOf(colId) {
  const match = /^([^_]+)_./.exec(String(colId || ''));
  return match ? match[1] : null;
}

const byPos = (a, b) => a.pos - b.pos;

// Groupes automatiques : les colonnes dont le libellé (l'en-tête affiché ; à défaut l'identifiant) partage un préfixe, sans tenir compte
// de la casse, dès deux colonnes. Le libellé d'abord : Grist change l'identifiant d'une colonne qui commence par un chiffre (« 2029_M10 » → « c2029_M10 »).
export function autoGroups(columns) {
  const map = new Map();
  for (const column of [...columns].sort(byPos)) {
    const prefix = prefixOf(column.label || column.colId);
    if (!prefix) continue;
    const key = prefix.toLowerCase();
    if (!map.has(key)) map.set(key, { key, label: prefix, columns: [] });
    map.get(key).columns.push(column);
  }
  return [...map.values()].filter(group => group.columns.length >= 2);
}

// Groupes déclarés dans la table de réglage : { label, prefix }. Une colonne dont l'identifiant ou le libellé commence par le préfixe
// (sans tenir compte de la casse) va au premier groupe qui la prend.
export function configGroups(columns, rules) {
  const groups = rules
    .filter(rule => String(rule.prefix || '').trim())
    .map((rule, index) => ({ key: `cfg${index}`, label: String(rule.label || rule.prefix).trim(), prefix: String(rule.prefix).trim().toLowerCase(), columns: [] }));
  for (const column of [...columns].sort(byPos)) {
    const names = [column.colId, column.label].map(name => String(name || '').toLowerCase());
    const group = groups.find(g => names.some(name => name.startsWith(g.prefix)));
    if (group) group.columns.push(column);
  }
  return groups.filter(group => group.columns.length > 0).map(({ prefix, ...group }) => group);
}

// L'état d'un groupe : « open » (tout visible), « closed » (tout replié), « mixed ».
export function groupState(group) {
  const shown = group.columns.filter(column => column.visible).length;
  if (shown === group.columns.length) return 'open';
  return shown === 0 ? 'closed' : 'mixed';
}
