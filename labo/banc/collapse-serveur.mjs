// Le prototype « la grille suit la règle » de Collapse+, sur un VRAI serveur Grist (rien d'installé, Grist non modifié) : clic sur le viseur d'un groupe,
// glissé ou molette sur la règle → la grille y va, la règle s'y cale, sans recharger la page. Puis les deux cas où l'adresse reconstruite n'est pas
// celle de la page (document ouvert sans « /p/ », document renommé) : le filet doit jouer, jamais de rechargement en boucle.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node collapse-serveur.mjs
import { openServer, state, rest, SITE, GRIST, PANE } from './serveur.mjs';

let passed = 0; const failed = [];
const check = (ok, label) => { if (ok) passed++; else failed.push(label); process.stdout.write(`${ok ? 'ok ' : 'RATÉ'} ${label}\n`); };
const errors = [];
const { browser, context, page, doc, ids, frame } = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false, video: process.env.VIDEO || '' });
page.on('console', message => { if (message.type() === 'error' && message.location().url.startsWith(SITE)) errors.push(message.text()); });
const wait = ms => page.waitForTimeout(ms);
const ready = async () => { const f = await frame(); await f.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 }); return f; };
let widget = await ready();
const col = colId => ids.fields.find(f => f.colId === colId).colRef;
const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1).map(f => f.colRef);

// La personne crée ses groupes (ici par les fonctions du widget, avec son accord pour la table).
await widget.evaluate(async groups => { await createTable(); doc = await load(); for (const [label, cols] of groups) await addGroup(doc.section, label, cols); await refresh(); },
  [['Début', range('Mois_03', 'Mois_06')], ['Proche', range('Mois_08', 'Mois_10')], ['Milieu', range('Mois_25', 'Mois_30')], ['Fin', range('Mois_50', 'Mois_55')]]);
await wait(5500); // une relecture complète du widget (4 s)
widget = await ready();
const sections = (await rest(page, doc, '/tables/_grist_Views_section/records')).records;
check(sections.find(r => r.id === ids.custom).fields.linkSrcSectionRef === ids.grid, 'le widget s\'est lié lui-même à la grille (pour recevoir la ligne du curseur)');
const known = await widget.evaluate(() => ({ address, cursorRow, can: canJump(), docUrl: doc.docUrl }));
check(known.address === page.url(), `le widget a reconstruit l'adresse exacte de la page (${known.address.replace(GRIST, '')})`);
check(known.can && known.cursorRow > 0, `le saut est prêt (ligne du curseur : ${known.cursorRow})`);

// Où est un groupe dans la règle, où est sa première colonne dans la grille (en pixels de la page) ?
const iframeBox = () => page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, SITE);
const bracket = async name => { const f = await frame(); const box = await iframeBox(); return f.evaluate(([name, x]) => { const el = [...document.querySelectorAll('.cp-bracket')].find(b => b.querySelector('.cp-label').textContent === name); return el ? Math.round((el.getBoundingClientRect().left + x) * 10) / 10 : null; }, [name, box.x]); };
const header = colId => page.evaluate(colId => { const el = [...document.querySelectorAll('.gridview_data_header .column_name')].find(h => h.textContent.trim() === colId); return el ? Math.round(el.getBoundingClientRect().left * 10) / 10 : null; }, colId);
const ruler = async () => (await frame()).evaluate(() => Math.round(document.querySelector('#cp-groups').scrollLeft));
const aligned = async (name, colId, label) => {
  const [b, h, s, r] = [await bracket(name), await header(colId), await state(page), await ruler()];
  check(b !== null && h !== null && Math.abs(b - h) <= 1.5, `${label} : l'accolade « ${name} » est au-dessus de sa colonne ${colId} (règle ${b} px, grille ${h} px ; défilement règle ${r}, grille ${s.left})`);
  return s;
};
const start = await state(page);

// 1. Clic sur le viseur du groupe « Proche » (visible au départ).
const go = async name => {
  const f = await frame(); const box = await iframeBox();
  const at = await f.evaluate(name => { const el = [...document.querySelectorAll('.cp-bracket')].find(b => b.querySelector('.cp-label').textContent === name).querySelector('.cp-go'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, hidden: el.hidden }; }, name);
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await wait(1800);
};
await go('Proche');
let s = await aligned('Proche', 'Mois_08', 'clic sur le viseur');
check(s.temoin === start.temoin, 'la page n\'a pas été rechargée');
check(s.left > 0 && Math.abs((s.cursor?.x ?? -1) - 53) <= 1, `la grille a défilé (${start.left} → ${s.left}) et son curseur est sur la colonne, au bord gauche (x = ${s.cursor?.x})`);
check(s.url === start.url, 'l\'adresse de la page est revenue telle quelle (Grist retire l\'ancre)');
await wait(600);
const jumpCells = async () => (await rest(page, doc, '/tables/CollapsePlus_Groups/records')).records.map(r => r.fields.Jump).filter(Boolean);
check((await jumpCells()).length === 0, 'le filet (colonne Jump) a été vidé une fois l\'adresse prouvée');

// 2. Molette sur la règle : la grille suit au bout d'un quart de seconde, par cran de colonne.
const box = await iframeBox();
await page.mouse.move(box.x + 500, box.y + box.h / 2);
for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 210); await wait(30); }
await wait(1800);
s = await state(page);
const r2 = await ruler();
check(Math.abs(s.left - r2) <= 1 && s.left > 2000, `molette sur la règle : la grille a suivi (règle ${r2}, grille ${s.left})`);
await aligned('Milieu', 'Mois_25', 'après la molette');

// 3. Glissé de la règle : la grille suit au relâché.
await page.mouse.move(box.x + 300, box.y + box.h / 2);
await page.mouse.down();
await page.mouse.move(box.x + 900, box.y + box.h / 2, { steps: 10 }); // la règle recule de 600 px
await page.mouse.up();
await wait(1800);
s = await state(page);
const r3 = await ruler();
check(Math.abs(s.left - r3) <= 1 && s.left < 2000, `glissé de la règle : la grille a suivi au relâché (règle ${r3}, grille ${s.left})`);

// 3 bis. Le curseur est sur la dernière colonne mais la personne a ramené la grille au début à la molette : Grist ne défile que si le curseur change.
await page.keyboard.press('Escape');
const paneBox = await page.locator(PANE).boundingBox();
await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 99999; }, PANE);
await wait(300);
await page.mouse.click(paneBox.x + paneBox.width - 120, paneBox.y + 60);
await wait(500);
await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 0; }, PANE);
await wait(300);
await page.mouse.move(box.x + 500, box.y + box.h / 2);
await page.mouse.wheel(0, -5000);
await wait(1500);
await go('Proche');
await aligned('Proche', 'Mois_08', 'curseur resté sur la dernière colonne, grille ramenée au début à la main');

// 3 ter. Tout au bout : la règle se cale sur le dernier cran de colonne que la grille peut mettre au bord gauche (à moins d'une colonne de sa butée).
await page.mouse.move(box.x + 500, box.y + box.h / 2);
for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 800); await wait(30); }
await wait(1800);
s = await state(page);
const r3t = await ruler();
check(s.max - s.left < 100 && Math.abs(r3t - s.left) <= 1, `molette jusqu'au bout : la grille s'arrête au dernier cran de colonne (${s.left} sur ${s.max}) et la règle au même endroit (${r3t})`);
await aligned('Fin', 'Mois_50', 'en bout de grille');
await page.mouse.wheel(0, -9000);
await wait(1800);

// 4. La hauteur : la personne est descendue et a cliqué une cellule du bas. Le saut garde sa ligne, donc la hauteur de la grille.
await page.evaluate(pane => { document.querySelector(pane).scrollTop = 400; }, PANE);
await wait(400);
const pane = await page.locator(PANE).boundingBox();
await page.mouse.click(pane.x + 300, pane.y + 300);
await wait(700);
const down = await state(page);
await page.mouse.move(box.x + 500, box.y + box.h / 2);
for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 250); await wait(30); }
await wait(1800);
s = await state(page);
check(s.top === down.top && s.left !== down.left, `curseur sur une ligne du bas : la grille suit sans changer de hauteur (haut ${down.top} → ${s.top}, gauche ${down.left} → ${s.left})`);
check(s.temoin === start.temoin, 'toujours aucun rechargement après 4 sauts');
check(errors.length === 0, `aucune erreur dans la console du widget ${errors.join(' | ').slice(0, 200)}`);

// 5. Le document est ouvert depuis la liste et la page du widget est la première : l'adresse n'a pas de « /p/ ». Un rechargement, un seul.
await rest(page, doc, '/apply', 'POST', [['RemoveTable', 'Table1']]);
const reopen = async name => {
  await page.goto(`${GRIST}/`, { waitUntil: 'load' });
  await page.getByText(name, { exact: true }).first().click();
  await page.waitForSelector('text=Projet Alpha', { timeout: 60000 });
  widget = await ready();
  await wait(5500);
};
const reloaded = async () => { await wait(2500); await page.waitForSelector('text=Projet Alpha', { timeout: 60000 }); widget = await ready(); await wait(6000); };
const jumpCell = async () => (await jumpCells()).join(' ');
await reopen(doc.name);
check(!/\/p\/\d+/.test(page.url()), `document rouvert depuis la liste : adresse sans « /p/ » (${page.url().replace(GRIST, '')})`);
let before = await state(page);
await go('Proche');
await reloaded();
s = await state(page);
check(s.temoin !== before.temoin && /\/p\/\d+$/.test(s.url), `premier saut : la page s'est rechargée une fois, Grist a pris l'adresse avec « /p/ » (${s.url.replace(GRIST, '')})`);
check(!/off/.test(await jumpCell()) && (await widget.evaluate(() => canJump())), 'le saut reste offert après ce rechargement (première page du document)');
before = await state(page);
await go('Proche');
s = await aligned('Proche', 'Mois_08', 'deuxième clic');
check(s.temoin === before.temoin && s.left === 800, `deuxième clic : la grille y va, sans rechargement (grille ${s.left})`);
const b5 = await iframeBox();
await page.mouse.move(b5.x + 500, b5.y + b5.h / 2);
await page.mouse.wheel(0, -900); // la règle revient au début : la grille suit
await wait(1800);
s = await state(page);
check(s.left === 0 && (await ruler()) === 0 && s.temoin === before.temoin, `molette vers le début : la grille est revenue avec la règle (grille ${s.left})`);
check((await jumpCell()) === '', 'le filet est de nouveau vide');

// 6. Le document est renommé pendant que la page est ouverte : l'adresse de la page change, la formule de Grist garde l'ancien nom tant que le
// document reste ouvert côté serveur. Ici la page du widget est la première du document : le widget laisse une seconde chance (cas du « /p/ »).
const renameTo = async name => { await page.locator('.test-bc-doc').click(); await page.keyboard.press('Control+A'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await wait(2500); };
await renameTo('Budget renommé');
let loads = 0;
for (let i = 0; i < 3; i++) { before = await state(page); await go('Proche'); await reloaded(); if ((await state(page)).temoin !== before.temoin) loads++; }
let off = await widget.evaluate(() => ({ off: noted().off, notice: document.querySelector('#cp-status').textContent, buttons: [...document.querySelectorAll('.cp-go')].filter(b => !b.hidden).length, can: canJump() }));
check(loads === 3 && Boolean(off.off) && !off.can && off.buttons === 0, `document renommé en cours de route, première page : ${loads} rechargements puis le saut se coupe et les viseurs disparaissent (« ${off.notice.slice(0, 50)}… »)`);
before = await state(page);
const b6 = await iframeBox();
await page.mouse.move(b6.x + 500, b6.y + b6.h / 2);
for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 250); await wait(30); }
await wait(2500);
check((await state(page)).temoin === before.temoin, 'saut coupé : la molette sur la règle ne recharge plus la page');
check(errors.length === 0, `aucune erreur dans la console du widget ${errors.join(' | ').slice(0, 200)}`);
await context.close();
await browser.close();

// 7. Même renommage, mais sur une page qui n'est pas la première (le cas courant) et avant l'ouverture : un seul rechargement, puis le saut se coupe.
{
  const { browser, context, page, doc, ids, frame } = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false });
  const wait = ms => page.waitForTimeout(ms);
  const ready = async () => { const f = await frame(); await f.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 }); return f; };
  let widget = await ready();
  await widget.evaluate(async cols => { await createTable(); doc = await load(); await addGroup(doc.section, 'Proche', cols); await refresh(); }, ids.fields.slice(8, 11).map(f => f.colRef));
  await page.locator('.test-bc-doc').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('Autre nom'); await page.keyboard.press('Enter');
  await wait(6000);
  widget = await ready();
  let loads = 0;
  for (let i = 0; i < 2; i++) {
    const before = await state(page);
    const box = await page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top }; }, SITE);
    const at = await widget.evaluate(() => { const el = document.querySelector('.cp-go'); const r = el.getBoundingClientRect(); return el.hidden ? null : { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    if (at) await page.mouse.click(box.x + at.x, box.y + at.y);
    await wait(2500); await page.waitForSelector('text=Projet Alpha', { timeout: 60000 }); widget = await ready(); await wait(6000);
    if ((await state(page)).temoin !== before.temoin) loads++;
  }
  const off = await widget.evaluate(() => ({ off: noted().off, can: canJump(), buttons: [...document.querySelectorAll('.cp-go')].filter(b => !b.hidden).length }));
  check(loads === 1 && Boolean(off.off) && !off.can && off.buttons === 0, `document renommé, page ordinaire : ${loads} rechargement, puis le saut est coupé (plus de viseur à cliquer)`);
  await context.close();
  await browser.close();
}

process.stdout.write(`\n${passed} vérifications passées, ${failed.length} ratée(s)${failed.length ? ` :\n  - ${failed.join('\n  - ')}` : ''}\n`);
process.exit(failed.length ? 1 : 0);
