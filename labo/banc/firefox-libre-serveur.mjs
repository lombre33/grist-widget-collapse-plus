// Firefox : la molette sur la règle SANS AUCUN CLIC dans le widget, dans un vrai Firefox, sur un vrai serveur Grist. Firefox (144 et suivants) refuse
// à un cadre d'un autre site de changer l'adresse de la page hors des secondes qui suivent un geste dans ce cadre, SAUF si la personne a autorisé le
// site de la page. On mesure le parcours entier, avec la vraie souris (molette et clics du serveur X, barres de Firefox comprises) :
//   1. site pas autorisé : le widget essaie une fois, Firefox refuse et affiche sa barre, le widget dit quoi faire et n'essaie plus ; un clic amène la grille ;
//   2. la personne choisit « Allow pop-ups and third-party redirects for <site> » dans la barre : la molette suffit, tout de suite, sans recharger ;
//   3. la page rechargée (site déjà autorisé) : la molette suffit dès le début, sans barre ni message.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; docker run -d --name banc-firefox … (voir firefox.mjs, et python-xlib pour la souris)
//   node firefox-libre-serveur.mjs
// Sur deux sites différents (le cas réel) : les variables de deux-sites-serveur.mjs, et dans le conteneur de Firefox :
//   docker exec -u root banc-firefox sh -c 'echo "127.0.0.1 grist.example.com widget.example.org" >> /etc/hosts'
import { SITE, GRIST } from './serveur.mjs';
import { firefox, screen, setup, say, sleep, mouse } from './firefox.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const SHOTS = process.env.FIREFOX_SHOTS || '/tmp';

const { url } = await setup(`${SITE}/index.html?api=local&language=fr`, true);
const ff = await firefox(url);
try {
  say(`Firefox ${ff.version} ; Grist ${new URL(GRIST).host}, widget ${new URL(SITE).host}`);
  await sleep(10000);
  const box = await ff.box();
  const home = await ff.corner(); // le coin de la page sur l'écran : la barre de Firefox, quand elle s'affiche, pousse la page vers le bas
  const state = async () => ({
    grid: (await ff.top()).left, temoin: (await ff.top()).temoin, bar: (await ff.corner()).y > home.y,
    ...(await ff.inside(`return { ruler: Math.round(document.querySelector('#cp-groups').scrollLeft), notice: document.querySelector('#cp-status').textContent, free: window.eval('String(free)'), entries: history.length, version: document.querySelector('#cp-groups').title };`)),
  });
  const roll = async notches => { const c = await ff.corner(); mouse(c.x + box.x + 500, c.y + box.y + box.h / 2, 5, notches); await sleep(2000); return state(); };

  // 1. Site pas autorisé.
  let s = await state();
  const first = s;
  say(`    ${s.version}`);
  s = await roll(3);
  check(s.grid === 0 && s.ruler > 0 && s.free === 'false' && s.bar, `molette sans aucun clic, site pas autorisé : un essai, refusé ; la règle bouge seule (grille ${s.grid}, règle ${s.ruler}) et Firefox affiche sa barre`);
  check(/Firefox/.test(s.notice) && /autoriser/.test(s.notice), `le widget dit les deux façons de faire : « ${s.notice} »`);
  screen(`${SHOTS}/firefox-libre-1-barre.png`);
  await sleep(6000);
  s = await roll(2);
  check(s.grid === 0 && s.free === 'false' && /clic/.test(s.notice) && !/autoriser/.test(s.notice), `molette de nouveau : pas de second essai, message court « ${s.notice} »`);
  let c = await ff.corner();
  mouse(c.x + box.x + box.w - 150, c.y + box.y + box.h / 2); // un endroit vide de la règle
  await sleep(2000);
  s = await state();
  check(s.grid === s.ruler && s.grid > 0 && !s.notice, `un clic dans la règle : la grille la rejoint (grille ${s.grid}, règle ${s.ruler})`);
  await sleep(6000); // le délai de Firefox après ce clic est passé
  let before = s;
  s = await roll(2);
  check(s.grid === before.grid && s.ruler > before.ruler && s.free === 'false' && /clic/.test(s.notice), `molette après ce délai : la règle repart seule (grille ${s.grid}, règle ${s.ruler}), toujours sans nouvel essai`);

  // 2. La personne autorise le site dans la barre de Firefox.
  const bar = (home.y + c.y) / 2; // le milieu de la barre
  mouse(363, bar); // son bouton « Preferences »
  await sleep(1200);
  screen(`${SHOTS}/firefox-libre-2-menu.png`);
  mouse(525, bar + 27); // « Allow pop-ups and third-party redirects for <site> »
  await sleep(3000);
  before = s;
  s = await state();
  check(!s.bar && s.entries === first.entries + 1, `« Allow pop-ups and third-party redirects » choisi dans la barre : elle s'en va, et Firefox fait lui-même le saut refusé (historique de l'onglet ${first.entries} → ${s.entries} : le signe que le widget lit)`);
  check(s.grid === s.ruler && Math.abs(s.ruler - before.ruler) < 60 && s.free === 'true' && !s.notice, `sans aucun autre geste, la grille due rejoint la règle, qui se cale sur la colonne la plus proche (grille ${before.grid} → ${s.grid}, règle ${before.ruler} → ${s.ruler}) et le message s'efface`);
  before = s;
  s = await roll(2);
  check(s.grid === s.ruler && s.grid !== before.grid && !s.notice && !s.bar, `molette sans clic : la grille suit (grille ${before.grid} → ${s.grid}, règle ${s.ruler}), sans barre ni message`);
  await sleep(7000);
  before = s;
  s = await roll(2);
  check(s.grid === s.ruler && s.grid !== before.grid && !s.bar, `7 secondes plus tard, toujours sans clic : la grille suit (grille ${before.grid} → ${s.grid}, règle ${s.ruler})`);
  check(s.temoin === first.temoin, 'la page ne s\'est jamais rechargée');
  screen(`${SHOTS}/firefox-libre-3-suit.png`);

  // 3. La page rechargée : le site est déjà autorisé.
  await ff.run('location.reload();');
  await sleep(12000);
  s = await roll(3);
  check(s.grid === s.ruler && s.grid > 0 && s.free === 'true' && !s.notice && !s.bar, `page rechargée, site déjà autorisé, molette sans aucun clic : la grille suit dès le début (grille ${s.grid}, règle ${s.ruler}), sans barre ni message`);
} finally { await ff.close().catch(() => {}); }
say(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}`);
process.exit(failed.length ? 1 : 0);
