// Le film du prototype sur le vrai serveur (pour le montrer) : clic sur le viseur d'un groupe, molette puis glissé sur la règle, la grille suit.
//   bash ../vrai-serveur.sh ; node ../lab-server.mjs & ; node film.mjs <dossier>   (puis ffmpeg pour le GIF : voir la fin)
import { readdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { openServer, rest, SITE } from './serveur.mjs';

const out = process.argv[2] || '/tmp/film';
const t0 = Date.now();
const { browser, context, page, doc, ids, frame } = await openServer({ widget: `${SITE}/index.html?language=fr`, link: false, video: out, width: 1180, height: 800, name: 'Budget des projets' });
const wait = ms => page.waitForTimeout(ms);
const ready = async () => { const f = await frame(); await f.waitForFunction(() => document.body.dataset.cp === 'ready', null, { timeout: 30000 }); return f; };
let widget = await ready();
const range = (from, to) => ids.fields.slice(ids.fields.findIndex(f => f.colId === from), ids.fields.findIndex(f => f.colId === to) + 1).map(f => f.colRef);
await widget.evaluate(async groups => { await createTable(); doc = await load(); for (const [label, cols] of groups) await addGroup(doc.section, label, cols); await refresh(); },
  [['Trimestre 1', range('Mois_01', 'Mois_03')], ['Trimestre 2', range('Mois_04', 'Mois_06')], ['Trimestre 3', range('Mois_07', 'Mois_09')], ['Trimestre 4', range('Mois_10', 'Mois_12')], ['Année 2', range('Mois_13', 'Mois_24')], ['Année 3', range('Mois_25', 'Mois_36')]]);
await wait(5500);
widget = await ready();
// Un faux pointeur dessiné dans la page et dans le widget : la vidéo de Playwright ne montre pas la souris.
const dot = () => { const el = document.createElement('div'); el.style.cssText = 'position:fixed;z-index:99;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:rgba(220,40,40,.75);pointer-events:none;left:-50px;top:-50px'; document.documentElement.append(el); addEventListener('mousemove', e => { el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px`; }, true); addEventListener('mouseout', e => { if (!e.relatedTarget) el.style.left = '-50px'; }, true); };
await page.evaluate(dot); await widget.evaluate(dot);
const box = await page.evaluate(site => { const r = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(site)).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, SITE);
const viseur = async name => { const at = await widget.evaluate(name => { const r = [...document.querySelectorAll('.cp-bracket')].find(b => b.querySelector('.cp-label').textContent === name).querySelector('.cp-go').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, name); await page.mouse.move(box.x + at.x, box.y + at.y, { steps: 25 }); await wait(500); await page.mouse.click(box.x + at.x, box.y + at.y); await wait(1800); };
const start = (Date.now() - t0) / 1000;
await page.mouse.move(box.x + 200, box.y + 300);
await wait(1200);
await viseur('Trimestre 3');
await viseur('Trimestre 4');
await page.mouse.move(box.x + 600, box.y + box.h / 2, { steps: 20 });
for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 120); await wait(60); } // molette sur la règle
await wait(1800);
await page.mouse.move(box.x + 300, box.y + box.h / 2, { steps: 15 });
await page.mouse.down();
await page.mouse.move(box.x + 1000, box.y + box.h / 2, { steps: 40 }); // glissé de la règle
await page.mouse.up();
await wait(2200);
await viseur('Trimestre 1');
const end = (Date.now() - t0) / 1000;
await context.close();
await browser.close();
const video = (await readdir(out)).find(name => name.endsWith('.webm'));
await rename(join(out, video), join(out, 'saut.webm'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(start), '-t', String(end - start), '-i', join(out, 'saut.webm'), '-vf', 'crop=1180:500:0:0,fps=10,scale=944:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', join(out, 'la-grille-suit-la-regle.gif')]);
process.stdout.write(`film : ${join(out, 'la-grille-suit-la-regle.gif')} (${(end - start).toFixed(1)} s)\n`);
