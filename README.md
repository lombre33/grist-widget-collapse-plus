# Collapse+ (preuve de concept)

Un widget Grist qui se pose **au-dessus d'une vue table** et y ajoute le repli de groupes de colonnes de Google Sheets : un bouton par groupe, « − » pour replier, « + » pour déplier, en direct.

*English below.*

## Ce qu'il fait

- Il trouve la vue table de la même page (s'il y en a plusieurs, une liste « Vue » permet de choisir).
- Il forme les groupes :
  - **automatiquement**, par le préfixe de l'en-tête avant le premier « _ » (`2029_M10_Fonct`, `2029_M20_Inv`, `2029_M30_Pers` → groupe « 2029 »), dès deux colonnes ;
  - **ou** par une table `CollapsePlus_Groups` que vous créez vous-même, colonnes `Label` et `Prefix` (texte) : une ligne par groupe ; une colonne entre dans le premier groupe dont le préfixe commence son en-tête ou son identifiant, sans tenir compte de la casse (par exemple `Prefix = cofinanc` prend `cofinancement` et `Cofinanceur_1`, `cofinanceur_E`, `Cofinanceur_P`).
- **Replier** retire les colonnes de la vue table, exactement comme « Masquer la colonne » de Grist. **Déplier** les remet à leur place, avec leur largeur et leurs options d'affichage propres à la vue.
- « Tout replier » / « Tout déplier ».

## À savoir

- **Accès complet au document** demandé : c'est ce qui permet de modifier la vue voisine (`_grist_Views_section_field`). Sans lui, le widget le dit et explique où le donner.
- **Le repli vaut pour tout le monde** : c'est la vue enregistrée du document qui change, pas un affichage personnel.
- **Une table `CollapsePlus_State`** garde, pour chaque colonne repliée, sa place, sa largeur et ses options, pour la remettre à l'identique. Elle n'est créée qu'avec votre accord, au premier repli (« Créer la table » / « Ne pas créer », Échap = refus), et sans page.
- Grist ne prévient pas un widget d'un changement d'une autre vue : le widget relit la structure toutes les 4 secondes (quelques petites tables de métadonnées).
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

`run-collapse.mjs` vérifie : le message sans accès, les groupes trouvés, la question de la table (focus, Échap refuse sans rien écrire), le repli lu dans la **vraie grille** de Grist, la table d'état sans page, le dépli dans le même ordre avec la même largeur et les mêmes options, « Tout replier / Tout déplier » au clavier, deux groupes voisins dépliés un par un, l'état relu après un rechargement du cadre, et une console sans erreur.

## Limites connues de la POC

- Une colonne de référence dont l'affichage a été réglé **dans la vue** (et non dans la colonne) reprend l'affichage de la colonne au dépli : non mesuré.
- Les règles de style conditionnel propres à un champ ne sont pas gardées.
- Pas encore mesuré sur un serveur Grist réel (Docker) ni sous Firefox ; pas d'empreinte de version (`?v=`) au-delà de 1.

---

## English

Collapse+ is a Grist custom widget placed above a table view that adds Google Sheets-style column-group collapse: one button per group, hiding or showing that group's fields in the table view next to it, live. Groups come from a shared header prefix (before the first `_`) or from a `CollapsePlus_Groups` table (`Label`, `Prefix`). Needs full document access; the change applies to the saved view, so to everyone. A `CollapsePlus_State` table (created only with your consent, no page) keeps each hidden field's position, width and options to restore it exactly. Licence: GPL-3.0.
