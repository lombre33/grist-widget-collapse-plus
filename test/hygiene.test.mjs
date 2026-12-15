// Gardes de code (consignes de dev Grist Factory, 6.7) : les sources ne doivent contenir aucune de ces choses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Deux fichiers : index.html (page + feuille de style) et collapse-plus.js. Seule adresse permise : le script d'API de Grist, nommé dans la CSP et la page.
const sources = ['index.html', 'collapse-plus.js'].map(file => [file, readFileSync(file, 'utf8').replaceAll('https://docs.getgrist.com/grist-plugin-api.js', '')]);
const forbidden = [
  [/console\.\w+\(/, 'appel à console'],
  [/window\.onmessage\s*=/, 'window.onmessage ='],
  [/\b(prompt|confirm|alert)\(/, 'fenêtre native du navigateur'],
  [/z-index:\s*\d{3,}/, 'z-index de 100 ou plus en dur'],
  [/innerHTML|outerHTML|insertAdjacentHTML|document\.write/, 'HTML injecté'],
  [/localStorage|sessionStorage|document\.cookie/, 'stockage du navigateur'],
  [/https?:\/\//, 'adresse en dur (rien ne sort du document)'],
  [/@import|font-face/, 'police ou feuille d’un autre site'],
];

for (const [pattern, what] of forbidden) {
  test(`aucune source ne contient : ${what}`, () => {
    for (const [file, content] of sources) assert.doesNotMatch(content, pattern, file);
  });
}

test('le script se colle tel quel dans le constructeur de widget : ni import ni export', () => {
  assert.doesNotMatch(sources[1][1], /^\s*(import|export)\b/m);
});

// Un gestionnaire `onkeydown: event => event.key === 'Enter' && go()` renvoie false à chaque autre touche, et un gestionnaire `on…` qui renvoie false annule
// l'événement : on ne pouvait plus rien taper dans le champ (le labo remplissait le champ sans frapper). Le corps d'un gestionnaire ne doit pas être un `&&`.
test('aucun gestionnaire on… ne renvoie un booléen (return false annule la frappe, le clic…)', () => {
  assert.doesNotMatch(sources[1][1], /\bon[a-z]+\s*[:=]\s*(?:\w+|\([^)]*\))\s*=>\s*[^{\n]*(?:&&|\|\|)/);
});

test('le numéro de version du script est le même dans index.html et dans collapse-plus.js', () => {
  const page = readFileSync('index.html', 'utf8').match(/collapse-plus\.js\?v=(\d+)/)[1];
  const script = readFileSync('collapse-plus.js', 'utf8').match(/const VERSION = (\d+);/)[1];
  assert.equal(page, script, 'augmenter les deux à chaque changement du script : sinon le navigateur garde l’ancien');
});
