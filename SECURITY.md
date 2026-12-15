# Sécurité

Pour signaler une faille de ce widget : utilisez le signalement privé de GitHub (onglet **Security** › **Report a vulnerability** de ce dépôt), ou le service de signalement de l'État : <https://vdp.numerique.gouv.fr/p/Send-a-report>.

Merci de ne pas ouvrir de ticket public avant correction.

## Ce que le widget fait et ne fait pas

- Accès complet au document demandé : il écrit dans `_grist_Views_section_field` (replier et déplier) et dans sa propre table `CollapsePlus_Groups`, créée seulement avec l'accord de la personne.
- Aucune donnée ne quitte le document : pas de requête vers un autre site, pas de mesure d'audience, pas de stockage du navigateur.
- Politique de sécurité (CSP) de la page : `default-src 'none'` ; scripts : le fichier du widget et le script d'API de Grist ; styles : en ligne dans la page ; `form-action 'none'`.
- Textes écrits avec `textContent` et propriétés du DOM, jamais de HTML construit à partir du contenu du document.
