// La teinte d'un groupe dans un VRAI Firefox, sur un vrai serveur Grist, à partir d'un document d'avant (table des groupes sans colonne `Color` : le
// widget l'ajoute à l'ouverture). Un clic sur la goutte d'un groupe : Firefox affiche les en-têtes de ses colonnes dans la teinte, la règle aussi ;
// la grille défile seule et le repère la suit ; un second clic retire la teinte.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; docker run -d --name banc-firefox … (voir firefox.mjs) ; node firefox-teinte-serveur.mjs
import { SITE, GRIST } from './serveur.mjs';
import { firefox, screen, setup, say, sleep } from './firefox.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const BLUE = ['rgb(207, 224, 250)', 'rgb(31, 63, 115)'];

const { url } = await setup(`${SITE}/index.html?api=local&language=fr`, true);
const ff = await firefox(url);
try {
  say(`Firefox ${ff.version} ; Grist ${new URL(GRIST).host}, widget ${new URL(SITE).host}`);
  await sleep(10000);
  const box = await ff.box();
  const head = colId => ff.run(`const h = [...document.querySelectorAll('.gridview_data_header .column_name.field')].find(h => h.querySelector('.test-column-title-text')?.textContent === arguments[0]); return h ? [getComputedStyle(h).backgroundColor, getComputedStyle(h.querySelector('.test-column-title-text')).color] : null;`, colId);
  const group = name => ff.inside(`const el = [...document.querySelectorAll('.cp-bracket')].find(b => b.querySelector('.cp-label').textContent === arguments[0]); const drop = el.querySelector('.cp-tint'); const r = drop.getBoundingClientRect(); const style = getComputedStyle(el.querySelector('.cp-group'));
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), tinted: el.classList.contains('is-tinted'), fill: style.backgroundColor, ink: style.color, pressed: drop.ariaPressed, title: drop.title, notice: document.querySelector('#cp-status').textContent, version: document.querySelector('#cp-groups').title };`, name);
  const drop = async name => { const g = await group(name); await ff.click(box.x + g.x, box.y + g.y); await sleep(2500); };

  let g = await group('Proche');
  const plain = await head('Mois_08');
  say(`    ${g.version}`);
  check(!g.tinted && g.pressed === 'false' && !g.notice, `document d'avant ouvert sans message d'erreur ; la goutte de « Proche » dit « ${g.title} » ; en-tête ordinaire ${plain[0]}`);
  await drop('Proche');
  g = await group('Proche');
  let h = await head('Mois_08');
  check(h[0] === BLUE[0] && h[1] === BLUE[1] && (await head('Mois_10'))[0] === BLUE[0], `clic sur la goutte : Firefox affiche les en-têtes du groupe dans sa teinte (Mois_08 ${h.join(' / ')})`);
  check((await head('Mois_07'))[0] === plain[0] && (await head('Mois_11'))[0] === plain[0], 'les colonnes voisines, hors du groupe, gardent leur en-tête ordinaire');
  check(g.tinted && g.fill === BLUE[0] && g.ink === BLUE[1] && g.pressed === 'true' && !g.notice, `dans la règle, le nom du groupe porte la même teinte (${g.fill} / ${g.ink})`);
  // La grille défile seule (molette dans la grille) : la règle ne le sait pas, le repère est toujours sur les colonnes.
  await ff.run(`document.querySelector('.gridview_data_scroll').scrollLeft = 500;`);
  await sleep(800);
  const ruler = await ff.inside(`return Math.round(document.querySelector('#cp-groups').scrollLeft);`);
  h = await head('Mois_09');
  check((await ff.top()).left === 500 && ruler === 0 && h[0] === BLUE[0], `la grille a défilé seule (500 px), la règle n'a pas bougé (${ruler}) : Mois_09 porte toujours la teinte de son groupe`);
  screen(process.env.FIREFOX_SHOT || '/tmp/firefox-teinte.png');
  await ff.run(`document.querySelector('.gridview_data_scroll').scrollLeft = 0;`);
  await drop('Proche');
  g = await group('Proche');
  h = await head('Mois_08');
  check(!g.tinted && h[0] === plain[0] && h[1] === plain[1] && !g.notice, `goutte de nouveau : la teinte est retirée (Mois_08 ${h[0]})`);
} finally { await ff.close().catch(() => {}); }
say(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}`);
process.exit(failed.length ? 1 : 0);
