# Collapse+

**Repliez et dépliez des groupes de colonnes dans Grist, comme dans Google Sheets.**

Un petit widget d'une seule ligne, posé au-dessus d'une vue table. Vous regroupez des colonnes, un clic sur « − » les range, un clic sur « + » les remet exactement comme elles étaient.

![Replier et déplier des groupes de colonnes, un par un ou tous d'un coup](docs/collapse-plus.gif)

*English summary at the [bottom](#english).*

## À quoi ça sert

Une table aux nombreuses colonnes, avec des familles entières (les colonnes de cofinancement, celles d'une année…) dont vous n'avez besoin que de temps en temps : Grist sait masquer des colonnes une à une, pas par paquets (la demande est ouverte depuis 2022 : [grist-core #320](https://github.com/gristlabs/grist-core/issues/320)). Collapse+ comble ce manque :

- **Vous décidez des groupes.** Rien n'est deviné : vous cochez les colonnes par leur nom, vous nommez le groupe.
- **Calé sur la vraie grille.** Chaque groupe est un nom posé sur un filet qui couvre ses colonnes, aligné sur leurs largeurs réelles, même quand vous les élargissez ou les rétrécissez à la main.
- **Rien ne se perd.** Replier retire les colonnes de la vue (comme « Masquer la colonne » de Grist) ; déplier les remet à leur place, avec leur largeur et leurs options d'affichage.
- **Discret.** Une seule ligne fine, fond transparent, sans barre de défilement, clair ou sombre, en français ou en anglais selon votre Grist. Les noms ne sont jamais recouverts : ni par le filet, ni par une pastille voisine.

| Groupes ouverts | Groupes repliés |
| :---: | :---: |
| ![Deux groupes ouverts au-dessus de la vue table](docs/ouvert.png) | ![Les deux groupes repliés : les colonnes ont quitté la vue](docs/replie.png) |

<details>
<summary>Voir aussi : le mode sombre</summary>

![Groupes ouverts, mode sombre](docs/ouvert-sombre.png)

</details>

## Installation et configuration

![L'installation, de « Add widget to page » à la barre au-dessus de la vue table](docs/installation.gif)

*Ci-dessus, dans un Grist en anglais : l'adresse du widget, l'accès complet, puis la section réduite en barre.*

1. Sur la page de votre table : **Ajouter** › **Ajouter un widget à la page** (*Add widget to page*) › **Personnalisé** (*Custom*), choisissez la même table, puis **Ajouter à la page**.
2. Dans la galerie : **URL personnalisée** (*Custom URL*), collez `https://lombre33.github.io/grist-widget-collapse-plus/`, puis confirmez l'avertissement de Grist sur les widgets inconnus.
3. **Accès : accès complet au document** (*Full document access*), dans le panneau de droite. C'est indispensable : replier un groupe, c'est retirer des champs de la vue voisine, et Grist ne le permet qu'avec cet accès. Sans lui, le widget vous l'explique et vous dit où le donner.
4. Réduisez la hauteur de la section du widget à **environ 26 px** (de 22 à 44 px, tout tient : les boutons se resserrent) et glissez-la au-dessus de la vue table.

Vous préférez ne rien héberger ? Le widget tient en deux fichiers et se colle dans le **constructeur de widget** de Grist : voir [plus bas](#dans-le-constructeur-de-widget-de-grist).

## Utilisation

- **Créer un groupe** : le « + » en pointillés dans la marge, à gauche. Chaque colonne devient une pastille portant son nom, dans l'ordre de la grille, où que la grille ait défilé : cliquez-les (Maj + clic ou Maj + flèche pour une plage), puis « → », tapez le nom du groupe à côté du résumé « première → dernière » des colonnes choisies, Entrée. Échap revient en arrière, puis annule. Une colonne ne peut être que dans un groupe.
  ![Création d'un groupe : une pastille nommée par colonne, Maj + clic pour une plage](docs/creation.png)
- **Replier / déplier** : le « − » (ou le nom) d'un groupe. Un groupe replié devient une pastille bleue « + Nom 4 » à l'endroit où ses colonnes étaient ; le nombre dit combien de colonnes sont rangées.
- **Tout replier / tout déplier** : le bouton à deux chevrons de la marge, à côté du « + ».
- **Colorer un groupe** : la goutte à côté de son nom. Les en-têtes de ses colonnes prennent une teinte dans la grille, et son nom la même dans la règle : quand la grille défile seule, la couleur dit toujours à quel groupe appartient une colonne. Un second clic la retire. Six teintes, données automatiquement ; dès qu'un groupe en porte une, un nouveau groupe prend la suivante.
  ![Deux groupes colorés : leurs en-têtes portent la teinte dans la grille, leur nom la même dans la règle](docs/couleurs.png)
- **Supprimer un groupe** : le × qui apparaît quand on le survole (sur une pastille, il remplace le nombre ; un groupe replié est d'abord déplié : aucune colonne perdue).
- **Faire défiler la règle** : si la grille déborde, saisissez la règle sur un endroit vide (le curseur devient une main) et glissez-la, ou utilisez la molette. La marge de gauche reste en place, comme les numéros de ligne, et le nom d'un groupe qui dépasse à gauche reste visible.

## À savoir

- **Le repli vaut pour tout le monde** : c'est la vue enregistrée du document qui change, pas un affichage personnel.
- **Une table est créée dans votre document, avec votre accord.** Au premier groupe, une question vous est posée : « Créer la table du widget ? ». Elle s'appelle `CollapsePlus_Groups`, sans page, et garde vos groupes et, pour les colonnes repliées, leur place, largeur et options. Un refus n'écrit rien.
- **Défilement horizontal** : Grist ne montre pas au widget le défilement de la grille (le widget vit dans un cadre d'un autre site). C'est donc la grille qui suit la règle : faites défiler la règle (glissé ou molette) et la grille vient se placer dessous ; la petite cible à côté du nom d'un groupe ouvert amène la grille sur ce groupe. Si vous faites défiler la grille elle-même, la règle ne le sait pas : elle se recale quand vous saisissez une valeur ou touchez une colonne (largeur, place, nom), et la couleur d'un groupe, elle, reste sur ses colonnes. **Sous Firefox** (144 et suivants), le navigateur ne laisse le widget déplacer la grille que dans les secondes qui suivent un clic dans le widget, sauf si vous autorisez le site de Grist. À la première molette sans clic, le widget essaie une fois : Firefox affiche sa barre « redirection bloquée », dont le bouton propose d'autoriser le site (en anglais : « Allow pop-ups and third-party redirects for … »). Si vous l'autorisez, la grille suit la molette sans aucun clic, tout de suite et aux ouvertures suivantes. Si vous ne l'autorisez pas, un clic dans la règle amène la grille (le widget le rappelle) et il n'essaie plus. À savoir avant d'autoriser : ce réglage de Firefox vaut pour tout le site de Grist (tous ses documents et leurs widgets), pas seulement pour Collapse+.
- **La couleur d'un groupe s'écrit dans les options d'affichage de Grist**, comme quand vous colorez un en-tête à la main : dans celles de la colonne (l'en-tête est alors coloré dans toutes les vues de cette table, et pour tout le monde), ou dans celles du champ s'il a ses propres réglages dans cette vue. Les autres options sont gardées. Un en-tête que vous avez coloré vous-même n'est jamais modifié, et un Ctrl + Z dans Grist défait la couleur d'un groupe en entier. Rien n'est coloré tant que vous n'avez pas cliqué une goutte.
- **En lecture seule**, les boutons sont grisés.
- **Limites** : les règles de style conditionnel propres à un champ ne sont pas gardées ; un groupe ne se renomme pas (supprimer puis recréer) ; mesuré dans Chrome 158 et Firefox 162 sur un serveur Grist 1.7.23, pas encore sous Safari.
- Vous venez d'une version d'avant le 15/12/2026 (deux tables) ? Au premier chargement, le widget ajoute la colonne manquante et reprend vos colonnes repliées. La table `CollapsePlus_State` est alors vidée et peut être supprimée.

## Dans le constructeur de widget de Grist

Le constructeur a deux onglets, HTML et JavaScript. Collez-y :

- **HTML** : le contenu de [`index.html`](index.html), de la feuille de style jusqu'à la fin du bloc principal ;
- **JavaScript** : le contenu de [`collapse-plus.js`](collapse-plus.js) (un script classique, sans `import`, fait pour ça).

*Non testé dans le constructeur lui-même à ce jour.*

## Dépendances

**Aucune.** Ni bibliothèque, ni CDN, ni police externe : un fichier HTML (avec sa feuille de style), un fichier JavaScript, et le script d'API que Grist fournit à tous ses widgets (`https://docs.getgrist.com/grist-plugin-api.js`). Le dossier `labo/` (tests) a ses propres dépendances de développement (`grist-static`, `playwright`), que le widget ne charge jamais.

## Ce que le widget lit et écrit

| | Tables | Pourquoi |
| --- | --- | --- |
| Lit | `_grist_Views_section`, `_grist_Views_section_field`, `_grist_Tables_column`, `_grist_Tables`, `_grist_Pages` | retrouver la vue voisine, ses colonnes et leurs largeurs, sa page |
| Lit | la ligne du curseur de la table | savoir quelle colonne vient d'être modifiée, pour recaler la règle |
| Écrit | `_grist_Views_section_field` | retirer et remettre les champs d'une vue (replier, déplier) ; la couleur d'un en-tête, pour un champ qui a ses propres réglages |
| Écrit | `_grist_Tables_column` | la couleur d'un en-tête (options d'affichage de la colonne), seulement quand vous colorez un groupe |
| Écrit | `_grist_Views_section` | lier le widget à la vue table, une fois, pour recevoir la ligne du curseur |
| Écrit | `CollapsePlus_Groups` | vos groupes, créée avec votre accord |

Pour amener la grille sous la règle, le widget ajoute à l'adresse de la page une ancre de cellule de ce même document (rien d'autre n'y change).

Rien ne quitte le document : aucune requête vers un autre site, aucun stockage dans le navigateur. Voir [SECURITY.md](SECURITY.md).

## Pour les curieux

- **Tests** : `npm test` (le calcul de la règle et des gardes de code, sans navigateur).
- **Labo « vrai Grist »** : `grist-static` dans Chromium, à la vraie souris et au vrai clavier. Les animations ci-dessus en viennent aussi. Il mesure l'alignement des filets sur les en-têtes de la vraie grille (à 2 px près), le suivi d'un redimensionnement à la main, le repli et le dépli à l'identique, la migration d'un ancien document, le défilement de la règle et la console sans erreur.

  ```bash
  cd labo
  npm install
  node lab-server.mjs &       # Grist sur 8910, le widget sur 8911
  node run-collapse.mjs       # les vérifications (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
  node run-migration.mjs      # un document de l'ancienne version
  node capture-readme.mjs     # refait les images et animations de ce README (ffmpeg requis)
  ```
- Licence : GPL-3.0.

---

## English

**Collapse and expand groups of columns in Grist, Google Sheets-style.** A one-line widget placed above a table view: you group columns yourself (tick them, name the group), click − to collapse a group and + to bring it back exactly as it was (position, width, display options). Aligned on the real column widths, light and dark, French and English. A droplet button next to a group's name tints its column headers in the grid (and its name in the ruler), so a column's group stays recognisable when the grid scrolls on its own.

Setup: add a *Custom* widget on the table's page, URL `https://lombre33.github.io/grist-widget-collapse-plus/`, **full document access** (it removes and restores fields of the neighbouring view in `_grist_Views_section_field`), and shrink the section to about 26 px above the table. One table, `CollapsePlus_Groups`, is created only with your consent. **No dependency** besides Grist's own plugin API script. The widget is two files, `index.html` and `collapse-plus.js`, which can also be pasted into Grist's custom widget builder (HTML and JavaScript tabs; not tested there yet). The change applies to the saved view, so to everyone who opens the document.
