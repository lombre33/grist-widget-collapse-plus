// Le saut widget → grille dans un VRAI Firefox (celui de la plupart des agents), sur un vrai serveur Grist. Firefox 144 et suivants ne laisse un cadre
// d'un autre site changer l'adresse de la page que dans les secondes qui suivent un geste de la personne dans ce cadre. On mesure : la règle brute du
// navigateur (widget d'essai : sans geste, après un clic, 3 puis 7 secondes après, trois sauts d'un coup ou l'un après l'autre), puis le vrai widget
// (viseur, molette sans clic récent, clic dans la règle, molette juste après).
// Firefox : l'image Docker du projet Selenium, pilotée par le protocole WebDriver (aucune dépendance de plus). La mise en place du document est faite
// par Chromium (serveur.mjs), puis le même document est ouvert dans Firefox. `?api=local` : voir lab-server.mjs.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs &
//   docker run -d --name banc-firefox --network host --shm-size=2g selenium/standalone-firefox
//   node firefox-serveur.mjs            (FIREFOX_PREFS='{"dom.security.framebusting_intervention.enabled":false}' : un Firefox d'avant la version 144)
import { SITE, GRIST } from './serveur.mjs';
import { firefox, screen, setup, say, sleep, PREFS } from './firefox.mjs';

const OLD = PREFS['dom.security.framebusting_intervention.enabled'] === false; // comme un Firefox d'avant la version 144 : tout est accepté
let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };

// 1. La règle brute de Firefox, avec le widget d'essai.
{
  const { url, ids } = await setup(`${SITE}/labo/banc/sonde.html?api=local`, false);
  const ff = await firefox(url);
  try {
    say(`Firefox ${ff.version}, préférences ${JSON.stringify(PREFS)} ; Grist ${new URL(GRIST).host}, widget ${new URL(SITE).host}`);
    await sleep(9000);
    const anchor = colId => `${url}#a1.s${ids.grid}.r1.c${ids.fields.find(f => f.colId === colId).colRef}`;
    const box = await ff.box();
    const press = () => ff.click(box.x + 20, box.y + 14); // le bouton du widget d'essai
    const trial = async (order, before) => { if (before) await before(); const from = (await ff.top()).left; await ff.ask(order); await sleep(1800); return { from, to: (await ff.top()).left }; };
    let t = await trial({ how: 'replace', url: anchor('Mois_40') });
    check(OLD ? t.to !== t.from : t.to === t.from, `sans aucun geste dans le cadre : ${OLD ? 'accepté' : 'REFUSÉ'} (grille ${t.from} → ${t.to})`);
    if (!OLD) screen(process.env.FIREFOX_SHOT || '/tmp/firefox-sans-geste.png');
    t = await trial({ how: 'replace', url: anchor('Mois_45') }, press);
    check(t.to === 3650, `juste après un clic dans le cadre : accepté (grille ${t.from} → ${t.to})`);
    t = await trial({ how: 'many', urls: [anchor('Nom'), anchor('Mois_60'), anchor('Mois_30')] }, press);
    say(`    clic puis trois sauts d'un même élan (première colonne, dernière, Mois_30) : grille ${t.from} → ${t.to} (3000 = les trois ; 0 = le premier seul)`);
    await trial({ how: 'replace', url: anchor('Mois_45') }, press);
    t = await trial({ how: 'spaced', urls: [anchor('Nom'), anchor('Mois_60'), anchor('Mois_30')], gap: 0 }, press);
    check(t.to === 3000, `clic puis trois sauts l'un après l'autre : Mois_30 au bord gauche (grille ${t.from} → ${t.to})`);
    t = await trial({ how: 'replace', url: anchor('Mois_50') }, async () => { await press(); await sleep(3000); });
    check(t.to !== t.from, `3 secondes après le clic : encore accepté (grille ${t.from} → ${t.to})`);
    t = await trial({ how: 'replace', url: anchor('Mois_10') }, async () => { await press(); await sleep(7000); });
    check(OLD ? t.to !== t.from : t.to === t.from, `7 secondes après le clic : ${OLD ? 'accepté' : 'REFUSÉ'} (grille ${t.from} → ${t.to})`);
    say(`    notes du cadre : ${JSON.stringify((await ff.inside('return window.sonde.log;')).map(n => `${n.how} actif=${n.active} ${n.error || (n.each || []).join(',')}`))}`);
  } finally { await ff.close().catch(() => {}); }
}

// 2. Le vrai widget.
{
  const { url } = await setup(`${SITE}/index.html?api=local&language=fr`, true);
  const ff = await firefox(url);
  try {
    await sleep(10000);
    const box = await ff.box();
    const mid = box.y + box.h / 2;
    const ruler = () => ff.inside(`return { left: Math.round(document.querySelector('#cp-groups').scrollLeft), notice: document.querySelector('#cp-status').textContent, title: document.querySelector('#cp-groups').title };`);
    const both = async () => ({ grid: await ff.top(), seen: await ruler() });
    // Le viseur du premier groupe (règle au début) : trois sauts, la grille doit arriver au pixel.
    const target = await ff.inside(`const r = [...document.querySelectorAll('.cp-go:not([hidden])')].map(b => b.getBoundingClientRect()).find(r => r.left > 0 && r.right < innerWidth); return r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };`);
    await ff.click(box.x + target.x, box.y + target.y);
    await sleep(2000);
    let { grid, seen } = await both();
    say(`    info-bulle : « ${seen.title} »`);
    check(grid.left === 800 && seen.left === 800, `clic sur le viseur de « Proche » : la grille et la règle sur Mois_08 (grille ${grid.left}, règle ${seen.left}, attendu 800)`);
    await sleep(7000); // le délai de Firefox est passé
    await ff.wheel(box.x + 500, mid, 3);
    await sleep(1500);
    ({ grid, seen } = await both());
    check(OLD ? grid.left === seen.left : grid.left === 800 && seen.left > 800 && /Firefox/.test(seen.notice), OLD ? `molette sans clic récent : la grille suit (grille ${grid.left}, règle ${seen.left})` : `molette sans clic récent : la règle bouge seule (grille ${grid.left}, règle ${seen.left}) et le widget dit quoi faire : « ${seen.notice} »`);
    screen(process.env.FIREFOX_SHOT_2 || '/tmp/firefox-molette.png'); // depuis la version 17 le widget essaie une fois : Firefox affiche sa barre (voir firefox-libre-serveur.mjs)
    await ff.click(box.x + box.w - 150, mid); // un endroit vide de la règle
    await sleep(2000);
    ({ grid, seen } = await both());
    check(grid.left === seen.left && grid.left > 800 && !seen.notice, `un clic dans la règle : la grille la rejoint (grille ${grid.left}, règle ${seen.left}), le message s'efface`);
    await ff.wheel(box.x + 500, mid, 2);
    await sleep(1500);
    const soon = await both();
    check(soon.grid.left === soon.seen.left && soon.grid.left !== grid.left, `molette dans les secondes qui suivent ce clic : la grille suit seule (grille ${soon.grid.left}, règle ${soon.seen.left})`);
    check(soon.grid.temoin === grid.temoin, 'la page ne s\'est jamais rechargée');
  } finally { await ff.close().catch(() => {}); }
}
say(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ' :\n  - ' + failed.join('\n  - ') : ''}`);
process.exit(failed.length ? 1 : 0);
