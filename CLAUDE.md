# Collapse+ : consignes pour Claude

Widget Grist (Grist Factory). Les règles qui font foi sont dans le kit privé `lombre33/grist-factory-com-kit` :
`widgets/consignes-dev/consignes-dev-widget-grist.md` (sections 4 « Vérifier », 8 « Le labo vrai Grist », 11 « Liste avant push ») et
`widgets/consignes-securite/consignes-securite-widget-grist.md`. Le labo complet d'origine est dans `lombre33/grist-widget-GFS`, `prototype/labo/`.

- Deux fichiers seulement : `index.html` (page + feuille de style) et `collapse-plus.js` (script classique, **sans import/export** : il doit rester collable dans le constructeur de widget de Grist). Sans framework ni construction. Interface en français et en anglais dans le même lot.
- Mesurer dans un vrai Grist (`labo/run-collapse.mjs`), jamais contre un faux Grist écrit par nous. Une passe ciblée avant chaque push ; la page complète démarrée, console sans erreur.
- Aucune table créée sans l'accord de la personne ; écrire dans `_grist_Views_section_field` est la raison d'être du widget (accès complet).
- À chaque changement de `collapse-plus.js`, augmenter le numéro dans `index.html` (`collapse-plus.js?v=N`) et `VERSION` dans le script (un test vérifie qu'ils sont égaux) : sans ça, le navigateur de la personne garde l'ancien script (arrivé le 15/12/2026). L'info-bulle de la règle donne la version qui tourne.
- Pas de `console.log`, pas de secret, pas de prénom dans le code publié.
