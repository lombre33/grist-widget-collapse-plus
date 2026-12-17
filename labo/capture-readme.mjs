// Les images du README, prises dans le VRAI Grist du labo (mêmes gestes que run-collapse.mjs) :
//   docs/collapse-plus.gif  l'usage : replier et déplier des groupes ;   docs/ouvert.png, replie.png, creation.png, couleurs.png, ouvert-sombre.png  des captures ;
//   docs/installation.gif   la mise en place, de « Ajouter un widget » à la barre au-dessus de la vue table.
// Lancer : `node lab-server.mjs &` puis `node capture-readme.mjs` (ffmpeg requis pour les GIF).
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openLab } from './lab.mjs';

const DOCS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const TMP = '/tmp/collapse-plus-frames';
const STRIP = { x: 250, y: 77, width: 1145, height: 213 }; // la section du widget et la vue table, sans le menu de Grist
const PUBLIC_URL = 'https://lombre33.github.io/grist-widget-collapse-plus/'; // l'adresse du README : le labo la sert avec les fichiers du dépôt
await mkdir(DOCS, { recursive: true });
await mkdir(TMP, { recursive: true });

// Un curseur dessiné par-dessus la page (Playwright n'en montre pas) : il glisse vers la cible, puis « clique ».
const CURSOR = `
  const dot = Object.assign(document.createElement('div'), { id: 'demo-cursor' });
  dot.style.cssText = 'position:fixed;left:-40px;top:-40px;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:rgba(47,111,237,.35);border:2px solid #2f6fed;z-index:99999;pointer-events:none;transition:left .3s,top .3s,transform .15s';
  document.body.append(dot);`;
const moveCursor = async (page, locator) => {
  const box = await locator.boundingBox({ timeout: 2000 }).catch(() => null);
  if (!box) return;
  await page.evaluate(([x, y]) => { const dot = document.querySelector('#demo-cursor'); dot.style.left = `${x}px`; dot.style.top = `${y}px`; }, [box.x + box.width / 2, box.y + box.height / 2]);
  await page.waitForTimeout(350);
};

// Les images d'une animation : chacune reste le temps voulu ; la palette est calculée sur l'ensemble.
function makeGif(frames, name, width) {
  const list = frames.map(([file, ms]) => `file '${file}'\nduration ${ms / 1000}`).join('\n') + `\nfile '${frames.at(-1)[0]}'\n`;
  const listFile = join(TMP, `${name}.txt`);
  return writeFile(listFile, list).then(() => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
    '-vf', `scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
    '-loop', '0', join(DOCS, `${name}.gif`)]));
}
const recorder = (page, prefix, clip) => {
  const frames = [];
  const snap = async (ms = 700) => {
    await page.waitForTimeout(250);
    const file = join(TMP, `${prefix}${String(frames.length).padStart(3, '0')}.png`);
    await page.screenshot({ path: file, ...(clip && { clip }) });
    frames.push([file, ms]);
  };
  return { frames, snap };
};

// ── L'usage : deux groupes déjà créés (sans image), puis replier et déplier.
async function usage(scheme) {
  const { browser, page, frame } = await openLab({ scheme, scale: 2, width: 1400 });
  // Une démonstration plus lisible : on retire de la vue les trois premières colonnes de total (la table garde tout).
  await frame.evaluate(async () => {
    const [sections, fields, columns] = await Promise.all(['_grist_Views_section', '_grist_Views_section_field', '_grist_Tables_column'].map(name => grist.docApi.fetchTable(name)));
    const grid = sections.id.find((id, i) => sections.parentKey[i] === 'record' && sections.parentId[i] > 0);
    const drop = fields.id.filter((id, i) => fields.parentId[i] === grid && /^(Total investissement|Total Personnel|Part Idex)$/.test(columns.label[columns.id.indexOf(fields.colRef[i])]));
    await grist.docApi.applyUserActions([['BulkRemoveRecord', '_grist_Views_section_field', drop]]);
  });
  await page.waitForTimeout(1500);
  await page.mouse.move(700, 600); // loin de tout : pas d'info-bulle de Grist dans l'image
  await page.waitForTimeout(3500);
  await page.evaluate(CURSOR);

  const { frames, snap } = recorder(page, `usage-${scheme}-`, STRIP);
  let recording = false;
  const still = async (name) => { // la capture fixe se passe de curseur ; en sombre, une seule suffit
    if (scheme === 'dark' && name !== 'ouvert') return;
    await page.mouse.move(700, 600); // la vraie souris s'écarte aussi : aucune case ni pastille en survol sur l'image fixe
    await page.waitForTimeout(250);
    await page.evaluate(() => { document.querySelector('#demo-cursor').style.display = 'none'; });
    await page.screenshot({ path: join(DOCS, `${name}${scheme === 'dark' ? '-sombre' : ''}.png`), clip: STRIP });
    await page.evaluate(() => { document.querySelector('#demo-cursor').style.display = ''; });
  };
  const click = async (locator, { shift = false } = {}) => {
    await moveCursor(page, locator);
    await page.evaluate(() => { document.querySelector('#demo-cursor').style.transform = 'scale(.7)'; });
    await locator.click({ modifiers: shift ? ['Shift'] : [] });
    await page.evaluate(() => { document.querySelector('#demo-cursor').style.transform = 'scale(1)'; });
  };
  const pick = label => frame.locator(`.cp-pick[data-label="${label}"]`);
  const group = label => frame.locator('.cp-group', { has: frame.locator('.cp-label', { hasText: new RegExp(`^${label}$`) }) });
  const settled = async (label, open) => {
    await frame.waitForFunction(([l, o]) => [...document.querySelectorAll('.cp-group')].find(b => b.querySelector('.cp-label').textContent === l)?.getAttribute('aria-expanded') === String(o)
      && !document.querySelector('.cp-group:disabled'), [label, open], { timeout: 15000 });
    await page.waitForTimeout(900);
  };
  const step = async (action, ms) => { await action(); if (recording) await snap(ms); };

  // Un groupe : « Nouveau groupe », la première colonne, Maj + clic sur la dernière, « → », le nom, « ✓ ».
  const createGroup = async (name, first, last, { shot }) => {
    await click(frame.locator('#cp-new'));
    await pick(first).waitFor();
    await click(pick(first));
    await click(pick(last), { shift: true });
    if (shot) { await page.waitForTimeout(250); await still('creation'); }
    await click(frame.locator('#cp-next'));
    await frame.locator('.cp-name').fill(name);
    await click(frame.locator('#cp-create'));
  };
  await createGroup('Cofinancement', 'cofinancement', 'Cofinanceur_P', { shot: true });
  await frame.locator('dialog[open]').waitFor(); // la table du widget : créée seulement avec l'accord de la personne
  await click(frame.locator('dialog button[value=yes]'));
  await frame.locator('.cp-bracket .cp-label', { hasText: 'Cofinancement' }).waitFor();
  await page.waitForTimeout(900);
  await createGroup('2029', '2029_M10_Fonct', '2029_M30_Pers', { shot: false });
  await frame.locator('.cp-bracket .cp-label', { hasText: '2029' }).waitFor();
  await page.waitForTimeout(900);
  await still('ouvert');

  // L'animation commence ici : tout est en place, on replie et on déplie.
  recording = true;
  await snap(1300);
  await step(async () => { await click(group('2029')); await settled('2029', false); }, 1000);
  await step(async () => { await click(group('Cofinancement')); await settled('Cofinancement', false); }, 1400);
  await still('replie');
  await step(async () => { await click(group('Cofinancement')); await settled('Cofinancement', true); }, 1000); // un « + » ouvre un groupe…
  await step(async () => { await click(group('2029')); await settled('2029', true); }, 1200);
  await step(async () => { await click(frame.locator('#cp-all')); await settled('2029', false); await settled('Cofinancement', false); }, 1400); // … le coin referme tout
  await step(async () => { await click(frame.locator('#cp-all')); await settled('2029', true); await settled('Cofinancement', true); }, 1800); // … et rouvre tout

  // Hors animation : la goutte de chaque groupe colore ses en-têtes dans la grille (une capture fixe, en clair).
  recording = false;
  if (scheme === 'light') {
    for (const [index, label] of ['Cofinancement', '2029'].entries()) {
      await click(frame.locator('.cp-bracket', { has: frame.locator('.cp-label', { hasText: new RegExp(`^${label}$`) }) }).locator('.cp-tint'));
      await frame.waitForFunction(count => document.querySelectorAll('.cp-bracket.is-tinted').length === count && !document.querySelector('.cp-group:disabled'), index + 1, { timeout: 15000 });
      await page.waitForTimeout(900);
    }
    await still('couleurs');
  }

  await browser.close();
  return frames;
}

// ── La mise en place : de « Ajouter un widget » à la barre au-dessus de la vue table (Grist du labo, en anglais), avec l'adresse publiée du widget.
async function installation() {
  let page, rec;
  const { browser } = await openLab({ scale: 2, width: 1100, height: 800, publicUrl: PUBLIC_URL, hooks: {
    ready: async opened => { page = opened; await page.evaluate(CURSOR); rec = recorder(page, 'installation-', { x: 0, y: 0, width: 1100, height: 800 }); await rec.snap(1200); },
    before: locator => moveCursor(page, locator),
    shot: ms => rec.snap(ms),
  } });
  await browser.close();
  return rec.frames;
}

const frames = await usage('light');
await usage('dark');
await makeGif(frames, 'collapse-plus', 1000);
const setup = await installation();
await makeGif(setup, 'installation', 1000);
process.stdout.write(`${frames.length} images → docs/collapse-plus.gif ; ${setup.length} images → docs/installation.gif\n`);
