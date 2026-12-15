# Collapse+ (preuve de concept)

Un widget Grist qui se pose **au-dessus d'une vue table** et y ajoute le repli de groupes de colonnes de Google Sheets : un bouton par groupe, « − » pour replier, « + » pour déplier, en direct.

*English below.*

## Ce qu'il fait

- Il se place **juste au-dessus de la vue table** (même page), **sur une seule ligne fine (≈ 28 px)** : chaque groupe est une accolade qui couvre ses colonnes, avec son « − » (replier) ou son « + » (déplier), calée sur les **largeurs réelles** des colonnes, **y compris celles que vous élargissez ou rétrécissez à la main** (Grist enregistre la largeur au relâché de la souris ; le widget la voit en moins d'une seconde). Un groupe replié devient un « + » à la jonction où ses colonnes étaient (plusieurs « + » côte à côte s'il y en a plusieurs au même endroit).
- **Créer un groupe, sans rien deviner à votre place**, toujours sur la même ligne : « Nouveau groupe » (le « + » en pointillés dans le coin au-dessus des numéros de ligne), cochez les colonnes (Maj + clic pour une plage), « → », tapez le nom **dans l'accolade** du futur groupe, Entrée (ou « ✓ »). Échap revient en arrière, puis annule. Une colonne n'est que dans un groupe. Le × qui apparaît au survol d'un groupe le supprime (un groupe replié est d'abord déplié : aucune colonne perdue).
- **Replier** retire les colonnes de la vue table, exactement comme « Masquer la colonne » de Grist. **Déplier** les remet à leur place, avec leur largeur et leurs options d'affichage propres à la vue.
- Dans le coin : « + » (nouveau groupe) et « − »/« + » qui replie ou déplie **tout**.

## À savoir

- **Hauteur** : une seule ligne d'environ **28 px** suffit ; réglez la section du widget à cette hauteur.
- **Défilement horizontal** : le widget ne voit pas le défilement de la grille ; si la grille défile, faites défiler la règle du widget du même geste (barre de défilement fine de la règle).
- **Accès complet au document** demandé : c'est ce qui permet de modifier la vue voisine (`_grist_Views_section_field`). Sans lui, le widget le dit et explique où le donner.
- **Le repli vaut pour tout le monde** : c'est la vue enregistrée du document qui change, pas un affichage personnel.
- **Deux tables, créées avec votre accord** (une seule question, « Créer les tables » / « Ne pas créer », Échap = refus ; un refus n'efface rien et la question revient au prochain geste) et sans page : `CollapsePlus_Groups` (une ligne par groupe : vue, nom, colonnes) et `CollapsePlus_State` (une ligne par colonne repliée : place, largeur, options).
- Grist ne prévient pas un widget d'un changement d'une autre vue : le widget surveille les champs de la vue (place, largeur) toutes les 0,7 s et relit toute la structure toutes les 4 s (quelques petites tables de métadonnées). La colonne des numéros de ligne garde sa largeur, même avec 21 500 lignes (mesuré).
- En lecture seule, les boutons sont grisés.

## Installer

Dans Grist : sur la page de la table, « Ajouter » › « Ajouter un widget à la page » › « Personnalisé », même table, puis « URL personnalisée » avec l'adresse du widget publié (GitHub Pages : `https://lombre33.github.io/grist-widget-collapse-plus/`), et donner l'**accès complet au document**. Réduire la hauteur de la section pour en faire une barre au-dessus de la table.

## Tester

- `npm test` : le calcul des groupes (Node, sans navigateur).
- Le labo « vrai Grist » (consignes de dev Grist Factory, sections 4 et 8) : grist-static 0.1.6 dans Chromium, à la vraie souris et au vrai clavier.

```bash
cd labo
npm install
node lab-server.mjs &          # Grist sur 8910, le widget sur 8911
node run-collapse.mjs          # LAB_LANG=fr|en, LAB_SCHEME=light|dark ; captures dans labo/shots/
```

`run-collapse.mjs` (47 vérifications) : le message sans accès ; aucun groupe deviné au départ ; une case au milieu de chaque en-tête de la **vraie grille** ; Maj + clic ; la question des tables (focus, Échap refuse sans rien écrire et garde le brouillon) ; la création de deux groupes ; **l'alignement des accolades et des « + » sur les en-têtes de la vraie grille, à 2 px près**, groupes ouverts, repliés et dépliés, avec une colonne élargie ; le bandeau tient sur une ligne de 27 px, rien n'est coupé ; **un redimensionnement à la souris** (élargir, rétrécir) est suivi en moins de 2 s ; 1 500 lignes sans décalage ; le repli lu dans la grille, la table d'état sans page ; le dépli dans le même ordre avec la même largeur et les mêmes options ; « Tout replier / Tout déplier » au clavier, deux « + » voisins sans recouvrement ; deux groupes dépliés un par un ; groupes et état relus après un rechargement du cadre ; suppression d'un groupe replié ; Échap annule la création ; console sans erreur.

## Limites connues de la POC

- Une colonne de référence dont l'affichage a été réglé **dans la vue** (et non dans la colonne) reprend l'affichage de la colonne au dépli : non mesuré.
- Les règles de style conditionnel propres à un champ ne sont pas gardées.
- Pas de renommage ni de modification des colonnes d'un groupe existant : supprimer puis recréer.
- Pas encore mesuré sur un serveur Grist réel (Docker) ni sous Firefox ; pas d'empreinte de version (`?v=`) au-delà de 1.

---

## English

Collapse+ is a Grist custom widget placed above a table view that adds Google Sheets-style column-group collapse: one button per group, hiding or showing that group's fields in the table view next to it, live. The widget draws one bracket per group right above the table, aligned on the real column widths, with a − / + button. Groups are created in the widget itself: “New group”, tick the columns, name it. Needs full document access; the change applies to the saved view, so to everyone. Two tables, `CollapsePlus_Groups` and `CollapsePlus_State` (created only with your consent, no page), keep the groups and each hidden field's position, width and options to restore it exactly. Licence: GPL-3.0.
