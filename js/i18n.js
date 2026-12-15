// Textes de l'interface, en français et en anglais (même lot). La langue vient de l'adresse que Grist donne au cadre (`language`).
const TEXTS = {
  fr: {
    connecting: 'Connexion à Grist…',
    noAccess: 'Ce widget a besoin de l’accès complet au document pour masquer et réafficher les colonnes de la table voisine.',
    noAccessHow: 'Panneau de droite › Widget personnalisé › Accès : « Accès complet au document ».',
    noTarget: 'Aucune vue table sur cette page. Ajoutez une vue table de la même table, puis rechargez.',
    noGroups: 'Aucun groupe de colonnes trouvé : nommez les colonnes avec un préfixe commun (« 2029_M10 », « 2029_M20 ») ou remplissez la table CollapsePlus_Groups.',
    target: 'Vue',
    expand: 'Déplier « {label} »',
    collapse: 'Replier « {label} »',
    columns: '{n} colonnes',
    collapseAll: 'Tout replier',
    expandAll: 'Tout déplier',
    readonly: 'Lecture seule : vos droits ne permettent pas de modifier la vue.',
    askTitle: 'Créer la table du widget dans ce document ?',
    askBody: 'Pour réafficher une colonne à sa place et à sa largeur, le widget les note dans une table « CollapsePlus_State » (une ligne par colonne repliée). Sans elle, rien n’est replié ; vous pourrez répondre plus tard.',
    askYes: 'Créer la table',
    askNo: 'Ne pas créer',
    failed: 'Grist a refusé le changement : {error}',
  },
  en: {
    connecting: 'Connecting to Grist…',
    noAccess: 'This widget needs full document access to hide and show the columns of the table next to it.',
    noAccessHow: 'Right panel › Custom widget › Access: “Full document access”.',
    noTarget: 'No table view on this page. Add a table view of the same table, then reload.',
    noGroups: 'No column group found: name columns with a shared prefix (“2029_M10”, “2029_M20”) or fill the CollapsePlus_Groups table.',
    target: 'View',
    expand: 'Expand “{label}”',
    collapse: 'Collapse “{label}”',
    columns: '{n} columns',
    collapseAll: 'Collapse all',
    expandAll: 'Expand all',
    readonly: 'Read only: your rights do not allow changing the view.',
    askTitle: 'Create the widget table in this document?',
    askBody: 'To put a column back at its place and width, the widget notes them in a “CollapsePlus_State” table (one row per collapsed column). Without it nothing is collapsed; you can answer later.',
    askYes: 'Create the table',
    askNo: 'Do not create',
    failed: 'Grist refused the change: {error}',
  },
};

const params = new URLSearchParams(location.search);
export const lang = /^en/i.test(params.get('language') || navigator.language || 'fr') ? 'en' : 'fr';
export const readonly = params.get('readonly') === 'true';

export function t(key, values = {}) {
  return TEXTS[lang][key].replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}
