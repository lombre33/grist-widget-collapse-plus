// Sens widget → grille et grille → widget, en force, par l'API des widgets : toutes les commandes de Grist (lues dans ses sources) tentées par
// `CommandAPI.run`, et tous les noms de méthode plausibles tentés sur chaque interface que Grist expose au cadre (l'enveloppe de Grist ne filtre pas les noms).
//   node ../lab-server.mjs & ; node commandes.mjs
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openLab } from '../lab.mjs';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '../node_modules/grist-static/dist');
let commands = [];
for (const file of (await readdir(DIST)).filter(name => name.endsWith('.map'))) {
  const map = JSON.parse(await readFile(join(DIST, file), 'utf8'));
  const index = map.sources.findIndex(source => /components\/commandList\.ts/.test(source));
  if (index >= 0) { commands = [...map.sourcesContent[index].matchAll(/name:\s*["'](\w+)["']/g)].map(match => match[1]); break; }
}
const { browser, page, widgetFrame } = await openLab({});
let frame = await widgetFrame(/access=full/);
await frame.evaluate(n => grist.docApi.applyUserActions(Array.from({ length: n }, (_, i) => ['AddVisibleColumn', 'Projets', `Mois_${String(i + 1).padStart(2, '0')}`, { type: 'Numeric' }])), 60);
await page.waitForTimeout(2500);
const PANE = '.gridview_data_scroll';
const look = () => page.evaluate(pane => {
  const el = document.querySelector(pane);
  const cursor = document.querySelector('.gridview_data_pane .selected_cursor.active_cursor, .gridview_data_pane .active_cursor')?.getBoundingClientRect();
  return `${Math.round(el.scrollLeft)}/${Math.round(el.scrollTop)}/${cursor ? Math.round(cursor.left) : '-'}/${document.querySelectorAll('.test-modal-dialog, .test-record-card-popup-overlay, .grist-floating-menu').length}`;
}, PANE);
const park = async () => { await page.keyboard.press('Escape'); await page.evaluate(pane => { document.querySelector(pane).scrollLeft = 1500; }, PANE); await page.waitForTimeout(120); };

// 1. Les commandes.
const moved = []; const answers = {};
for (const name of commands) {
  await park();
  const before = await look();
  const answer = await frame.evaluate(name => Promise.race([grist.rpc.getStub('CommandAPI').run(name).then(value => `rend ${JSON.stringify(value)}`, error => `refus : ${String(error.message || error).slice(0, 60)}`), new Promise(done => setTimeout(() => done('sans réponse'), 1500))]), name);
  await page.waitForTimeout(250);
  const after = await look();
  answers[answer] = (answers[answer] || 0) + 1;
  if (after !== before) moved.push(`${name} : ${before} → ${after}`);
}
process.stdout.write(`${commands.length} commandes tentées par le widget. Réponses : ${JSON.stringify(answers)}\n`);
process.stdout.write(`Commandes qui ont changé quelque chose à la grille (défilement/hauteur/curseur/fenêtres) : ${moved.length ? `\n  ${moved.join('\n  ')}` : 'AUCUNE'}\n`);

// 2. Les méthodes, par interface.
const methods = ['getCursorPos', 'getCursor', 'cursorPos', 'getScroll', 'getScrollPos', 'getScrollLeft', 'scrollTo', 'scrollToCursor', 'setScroll', 'setScrollPos', 'scrollIntoView', 'getViewState', 'getState', 'getSection', 'getLayout',
  'getColumns', 'getFields', 'getVisibleColumns', 'getSelection', 'getSelectedRange', 'getFilters', 'getSort', 'getLinks', 'getLinkingState', 'getUrl', 'getHref', 'getLocation', 'getPage', 'getView', 'getTheme', 'getWidth',
  'moveToCursorPos', 'setCursor', 'setCursorPos', 'activate', 'focus', 'navigate', 'setUrl', 'pushUrl', 'openPopup', 'copy', 'run', 'undo', 'redo',
  'fetchSelectedTable', 'fetchSelectedRecord', 'allowSelectBy', 'setSelectedRows', 'mappings', 'configure', 'getOptions', 'setOptions', 'getOption', 'setOption', 'clearOptions',
  'getDocName', 'listTables', 'fetchTable', 'applyUserActions', 'getAccessToken', 'dispose', 'isDisposed', 'onDispose', 'autoDispose', 'toString', 'valueOf', 'constructor', 'hasOwnProperty'];
const interfaces = ['GristDocAPI', 'GristView', 'CustomSectionAPI', 'CommandAPI', 'WidgetAPI', 'ThemeNotifier', 'storage', 'grist', 'BaseView', 'GridView', 'ViewSection', 'GristDoc'];
await park();
const found = await frame.evaluate(async ({ interfaces, methods }) => {
  const out = {};
  for (const name of interfaces) {
    const stub = grist.rpc.getStub(name);
    for (const method of methods) {
      const answer = await Promise.race([Promise.resolve().then(() => stub[method]()).then(value => { try { return `EXISTE, rend ${JSON.stringify(value)?.slice(0, 50)}`; } catch { return 'EXISTE, rend un objet local (pas une réponse de Grist)'; } }, error => String(error.message || error)), new Promise(done => setTimeout(() => done('sans réponse'), 1200))]);
      const kind = /is not a function|Unknown (interface|method)|not a function/i.test(answer) ? 'absente' : answer.slice(0, 90);
      if (kind !== 'absente') (out[name] ||= []).push(`${method} → ${kind}`);
    }
    out[name] ||= ['rien'];
  }
  return out;
}, { interfaces, methods: methods.filter(method => !['dispose'].includes(method)) });
process.stdout.write(`\n${interfaces.length} interfaces × ${methods.length - 1} noms de méthode tentés. Ce qui répond autre chose que « absente » :\n`);
for (const [name, list] of Object.entries(found)) process.stdout.write(`  ${name} : ${list.join(' ; ')}\n`);
process.stdout.write(`grille après coup : ${await look()}\n`);
await browser.close();
