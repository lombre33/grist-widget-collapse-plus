# Collapse+

Widget Grist qui se pose **au-dessus d'une vue table** et y ajoute le repli de groupes de colonnes de Google Sheets : un « − » pour replier, un « + » pour déplier, en direct. *English below.*

Deux fichiers seulement : [`index.html`](index.html) (page + feuille de style) et [`collapse-plus.js`](collapse-plus.js) (un script classique, sans import, sans outil de construction).

## Description : ce que fait le widget

- **Une règle d'une seule ligne (≈ 27 px)** juste au-dessus de la vue table : chaque groupe est un filet qui couvre ses colonnes, avec son nom et son « − » (replier) ou son « + » (déplier), calé sur les **largeurs réelles** des colonnes, y compris celles que vous élargissez ou rétrécissez à la main (suivi en moins d'une seconde).
- **Créer un groupe, sans rien deviner à votre place** : « + » en pointillés dans le coin › cochez les colonnes (Maj + clic pour une plage) › « → » › tapez le nom dans le filet du futur groupe › Entrée. Échap revient en arrière, puis annule. Le × au survol d'un groupe le supprime (replié, il est d'abord déplié : aucune colonne perdue).
- **Replier** retire les colonnes de la vue table, comme « Masquer la colonne » de Grist. **Déplier** les remet à leur place, avec leur largeur et leurs options d'affichage propres à la vue. Dans le coin : « − »/« + » replie ou déplie **tout**.
- **Discret** : fond transparent, boutons sans fond, pas de barre de défilement ; si la règle déborde, un trait de 2 px apparaît au survol et la molette la fait défiler.

## Installation et configuration

1. Page de la table › « Ajouter un widget à la page » › « Personnalisé » › même table › **URL personnalisée** : `https://lombre33.github.io/grist-widget-collapse-plus/`.
2. **Accès : accès complet au document** (`requiredAccess: 'full'`). Justification : replier = retirer des champs de la vue voisine, ce que seule l'écriture dans les tables de métadonnées de Grist permet. Sans cet accès, le widget le dit et indique où le donner.
3. Régler la hauteur de la section à **≈ 28 px**.

Ou, **dans le constructeur de widget de Grist** : onglet HTML = le contenu de `index.html` de `<style>` à `</main>` ; onglet JavaScript = `collapse-plus.js`. *(Non testé dans le constructeur lui-même : l'hôte qui le sert est bloqué dans l'environnement de développement.)*

**Lu et écrit** : `_grist_Views_section`, `_grist_Views_section_field`, `_grist_Tables_column`, `_grist_Tables` (lecture) ; `_grist_Views_section_field` (retrait et remise des champs) ; et **une seule table**, `CollapsePlus_Groups` (une ligne par groupe : vue, nom, colonnes, et pour les colonnes repliées leur place, largeur et options), **créée uniquement avec votre accord** (« Créer la table » / « Ne pas créer », Échap = refus, rien n'est écrit en cas de refus), sans page. Aucune donnée ne quitte le document, aucun stockage du navigateur.

## Dépendances

**Aucune au chargement** hors le script d'API de Grist (`https://docs.getgrist.com/grist-plugin-api.js`, nommé dans la CSP de la page). Aucune bibliothèque, aucun CDN, aucune police externe. Le dossier `labo/` (tests) a ses propres dépendances de développement (`grist-static`, `playwright`), jamais chargées par le widget.

## À savoir

- **Le repli vaut pour tout le monde** : c'est la vue enregistrée du document qui change.
- **Défilement horizontal** : Grist ne le montre pas au widget (cadre d'un autre site). Si la grille défile, faites défiler la règle d'autant (molette sur la règle).
- Grist ne prévient pas un widget d'un changement d'une autre vue : les champs de la vue sont relus toutes les 0,7 s (place, largeur) et la structure toutes les 4 s.
- En lecture seule, les boutons sont grisés. Interface en français et en anglais.
- Limites : les règles de style conditionnel propres à un champ ne sont pas gardées ; pas de renommage d'un groupe existant (supprimer puis recréer) ; pas encore mesuré sous Firefox ni sur un Grist auto-hébergé.

## Tester

- `npm test` : le calcul de la règle et des gardes de code (Node, sans navigateur).
- Le labo « vrai Grist » (grist-static 0.1.6 dans Chromium, vraie souris, vrai clavier) : alignement des filets sur les en-têtes de la vraie grille à 2 px près, redimensionnement à la souris, repli et dépli à l'identique, création des groupes, question de la table, relecture après rechargement, console sans erreur.

```bash
cd labo
npm install
node lab-server.mjs &          # Grist sur 8910, le widget sur 8911
node run-collapse.mjs          # LAB_LANG=fr|en, LAB_SCHEME=light|dark ; captures dans labo/shots/
```

Sécurité : voir [SECURITY.md](SECURITY.md). Licence : GPL-3.0.

---

## English

Collapse+ is a Grist custom widget placed above a table view that adds Google Sheets-style column-group collapse (− to collapse, + to expand, live). One thin line (~27 px), aligned on the real column widths, with a bracket per group. Groups are created in the widget: “+”, tick the columns, name it. Needs **full document access** (it removes and restores fields of the neighbouring view in `_grist_Views_section_field`); the change applies to the saved view, so to everyone. One table, `CollapsePlus_Groups`, is created only with your consent. **No dependency** besides Grist's own plugin API script; two files, `index.html` and `collapse-plus.js`, which can also be pasted into Grist's custom widget builder (HTML and JavaScript tabs; not tested in the builder itself yet). Licence: GPL-3.0.
