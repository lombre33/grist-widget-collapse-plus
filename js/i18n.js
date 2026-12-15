// Textes de l'interface, en français et en anglais (même lot). La langue vient de l'adresse que Grist donne au cadre (`language`).
const TEXTS = {
  fr: {
    connecting: 'Connexion à Grist…',
    noAccess: 'Ce widget a besoin de l’accès complet au document pour masquer et réafficher les colonnes de la table voisine.',
    noAccessHow: 'Panneau de droite › Widget personnalisé › Accès : « Accès complet au document ».',
    noTarget: 'Aucune vue table sur cette page. Ajoutez une vue table de la même table, puis rechargez.',
    noGroups: 'Aucun groupe pour l’instant.',
    target: 'Vue',
    expand: 'Déplier « {label} »',
    collapse: 'Replier « {label} »',
    columns: '{n} colonnes',
    collapseAll: 'Tout replier',
    expandAll: 'Tout déplier',
    readonly: 'Lecture seule : vos droits ne permettent pas de modifier la vue.',
    newGroup: 'Nouveau groupe',
    groupName: 'Nom du groupe',
    pickHint: 'Cochez les colonnes du groupe (Maj + clic pour une plage).',
    create: 'Créer',
    cancel: 'Annuler',
    pick: 'Ajouter « {label} » au groupe',
    taken: '« {label} » est déjà dans le groupe « {group} ».',
    remove: 'Supprimer le groupe « {label} »',
    askTitle: 'Créer les tables du widget dans ce document ?',
    askBody: 'Le widget garde vos groupes dans une table « CollapsePlus_Groups » (une ligne par groupe) et, pour réafficher une colonne à sa place et à sa largeur, dans « CollapsePlus_State » (une ligne par colonne repliée). Sans elles, rien n’est créé ; vous pourrez répondre plus tard.',
    askYes: 'Créer les tables',
    askNo: 'Ne pas créer',
    failed: 'Grist a refusé le changement : {error}',
  },
  en: {
    connecting: 'Connecting to Grist…',
    noAccess: 'This widget needs full document access to hide and show the columns of the table next to it.',
    noAccessHow: 'Right panel › Custom widget › Access: “Full document access”.',
    noTarget: 'No table view on this page. Add a table view of the same table, then reload.',
    noGroups: 'No group yet.',
    target: 'View',
    expand: 'Expand “{label}”',
    collapse: 'Collapse “{label}”',
    columns: '{n} columns',
    collapseAll: 'Collapse all',
    expandAll: 'Expand all',
    readonly: 'Read only: your rights do not allow changing the view.',
    newGroup: 'New group',
    groupName: 'Group name',
    pickHint: 'Tick the columns of the group (Shift + click for a range).',
    create: 'Create',
    cancel: 'Cancel',
    pick: 'Add “{label}” to the group',
    taken: '“{label}” is already in the group “{group}”.',
    remove: 'Delete the group “{label}”',
    askTitle: 'Create the widget tables in this document?',
    askBody: 'The widget keeps your groups in a “CollapsePlus_Groups” table (one row per group) and, to put a column back at its place and width, in “CollapsePlus_State” (one row per collapsed column). Without them nothing is created; you can answer later.',
    askYes: 'Create the tables',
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
