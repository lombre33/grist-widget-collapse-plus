// Les images du README, prises dans le VRAI Grist du labo (mêmes gestes que run-collapse.mjs) : captures docs/*.png et animation docs/collapse-plus.gif.
// Lancer : `node lab-server.mjs &` puis `node capture-readme.mjs` (ffmpeg requis pour le GIF).
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openLab } from './lab.mjs';

const DOCS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const TMP = '/tmp/collapse-plus-frames';
const CLIP = { x: 250, y: 77, width: 1145, height: 213 }; // la section du widget et la vue table, sans le menu de Grist
await mkdir(DOCS, { recursive: true });
await mkdir(TMP, { recursive: true });

// Un curseur dessiné par-dessus la page (Playwright n'en montre pas) : il glisse vers la cible, puis « clique ».
const CURSOR = `
  const dot = Object.assign(document.createElement('div'), { id: 'demo-cursor' });
  dot.style.cssText = 'position:fixed;left:-40px;top:-40px;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:rgba(47,111,237,.35);border:2px solid #2f6fed;z-index:99999;pointer-events:none;transition:left .3s,top .3s,transform .15s';
  document.body.append(dot);`;

async function run(scheme, withFrames) {
  const { browser, page, frame } = await openLab({ scheme, scale: 2, width: 1400 });
  // Une démonstration plus lisible : on retire de la vue les trois premières colonnes de total (la table garde tout).
  await frame.evaluate(async () => {
    const [sections, fields, columns] = await Promise.all(['_grist_Views_section', '_grist_Views_section_field', '_grist_Tables_column'].map(name => grist.docApi.fetchTable(name)));
    const grid = sections.id.find((id, i) => sections.parentKey[i] === 'record' && sections.parentId[i] > 0);
    const drop = fields.id.filter((id, i) => fields.parentId[i] === grid && /^(Total investissement|Total Personnel|Part Idex)$/.test(columns.label[columns.id.indexOf(fields.colRef[i])]));
    await grist.docApi.applyUserActions([['BulkRemoveRecord', '_grist_Views_section_field', drop]]);
  });
  await page.waitForTimeout(1500);
  await page.mouse.move(700, 600); // loin de tout : pas d’info-bulle de Grist dans l’image
  await page.waitForTimeout(3500);
  await page.evaluate(CURSOR);

  const frames = [];
  const suffix = scheme === 'dark' ? '-sombre' : '';
  const snap = async (ms, name) => {
    await page.waitForTimeout(250);
    if (withFrames) {
      const file = join(TMP, `f${String(frames.length).padStart(3, '0')}.png`);
      await page.screenshot({ path: file, clip: CLIP });
      frames.push([file, ms]);
    }
    if (name && (scheme === 'light' || name === 'ouvert')) { // la capture fixe se passe de curseur ; en sombre, une seule suffit
      await page.evaluate(() => { document.querySelector('#demo-cursor').style.display = 'none'; });
      await page.screenshot({ path: join(DOCS, `${name}${suffix}.png`), clip: CLIP });
      await page.evaluate(() => { document.querySelector('#demo-cursor').style.display = ''; });
    }
  };
  const click = async (locator, { shift = false } = {}) => {
    const box = await locator.boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.evaluate(([x, y]) => { const d = document.querySelector('#demo-cursor'); d.style.left = `${x}px`; d.style.top = `${y}px`; d.style.transform = 'scale(1)'; }, [x, y]);
    await page.waitForTimeout(350);
    await page.evaluate(() => { document.querySelector('#demo-cursor').style.transform = 'scale(.7)'; });
    await locator.click({ modifiers: shift ? ['Shift'] : [] });
    await page.evaluate(() => { document.querySelector('#demo-cursor').style.transform = 'scale(1)'; });
  };
  const pick = label => frame.locator(`.cp-pick[data-label="${label}"]`);
  const group = label => frame.locator('.cp-group', { has: frame.locator('.cp-label', { hasText: new RegExp(`^${label}$`) }) });
  const settled = async (label, open) => {
    await frame.waitForFunction(([l, o]) => [...document.querySelectorAll('.cp-group')].find(b => b.querySelector('.cp-label').textContent === l)?.getAttribute('aria-expanded') === String(o)
      && !document.querySelector('.cp-group:disabled'), [label, open], { timeout: 15000 }).catch(async error => { await page.screenshot({ path: '/tmp/capture-debug.png', clip: CLIP }); process.stdout.write(`${await frame.evaluate(() => document.querySelector('#cp-status').textContent + ' | ' + [...document.querySelectorAll('.cp-group')].map(b => b.getAttribute('aria-expanded') + b.disabled + b.textContent).join(';'))}\n`); throw error; });
    await page.waitForTimeout(900);
  };

  // Un groupe : « Nouveau groupe », la première colonne, Maj + clic sur la dernière, « → », le nom, « ✓ ».
  const createGroup = async (name, first, last, { slow }) => {
    await click(frame.locator('#cp-new'));
    await pick(first).waitFor();
    if (slow) await snap(900);
    await click(pick(first));
    await click(pick(last), { shift: true });
    await snap(slow ? 1100 : 600, slow && 'creation');
    await click(frame.locator('#cp-next'));
    const field = frame.locator('.cp-name');
    for (const length of slow ? [Math.ceil(name.length / 3), Math.ceil(name.length * 2 / 3)] : []) { await field.fill(name.slice(0, length)); await snap(160); } // la frappe, en trois temps
    await field.fill(name);
    if (slow) await snap(900);
    await click(frame.locator('#cp-create'));
  };

  await snap(1400); // au départ : un seul bouton
  await createGroup('Cofinancement', 'cofinancement', 'Cofinanceur_P', { slow: true });
  await frame.locator('dialog[open]').waitFor({ timeout: 8000 }).catch(async error => { await page.screenshot({ path: '/tmp/capture-debug.png' }); throw error; }); // la table du widget : créée seulement avec l'accord de la personne
  await snap(1800);
  await click(frame.locator('dialog button[value=yes]'));
  await frame.locator('.cp-bracket .cp-label', { hasText: 'Cofinancement' }).waitFor();
  await page.waitForTimeout(900);
  await snap(900);
  await createGroup('2029', '2029_M10_Fonct', '2029_M30_Pers', { slow: false });
  await frame.locator('.cp-bracket .cp-label', { hasText: '2029' }).waitFor();
  await page.waitForTimeout(900);
  await page.mouse.move(700, 118); // le repère de défilement apparaît au survol de la règle (s'il y a de quoi défiler)
  await snap(1500, 'ouvert');
  await click(group('2029'));
  await settled('2029', false);
  await snap(1500);
  await click(group('Cofinancement'));
  await settled('Cofinancement', false);
  await snap(1800, 'replie');
  await click(frame.locator('#cp-all'));
  await settled('2029', true);
  await settled('Cofinancement', true);
  await snap(2200);

  await browser.close();
  return frames;
}

const frames = await run('light', true);
await run('dark', false);

// L'animation : chaque image reste le temps voulu, palette calculée sur l'ensemble.
const list = frames.map(([file, ms]) => `file '${file}'\nduration ${ms / 1000}`).join('\n') + `\nfile '${frames.at(-1)[0]}'\n`;
await writeFile(join(TMP, 'list.txt'), list);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(TMP, 'list.txt'),
  '-vf', 'scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
  '-loop', '0', join(DOCS, 'collapse-plus.gif')]);
process.stdout.write(`${frames.length} images → docs/collapse-plus.gif\n`);
