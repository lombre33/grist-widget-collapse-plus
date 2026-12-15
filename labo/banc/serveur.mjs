// Ce que les essais sur un VRAI serveur Grist ont en commun (l'image officielle, lancée par `bash ../vrai-serveur.sh`) : une personne d'essai, un document
// avec une table « Projets » large, un widget personnalisé ajouté à la main comme la personne le fait, avec l'accès complet, posé au-dessus de la grille.
// Repris de lombre33/grist-widget-GFS, prototype/labo/lab-serveur.mjs. Ce que grist-static ne dit pas : les vraies adresses de page, les jetons, le rechargement.
import { chromium } from 'playwright';

export const GRIST = process.env.GRIST_URL || 'http://127.0.0.1:8484';
export const SITE = process.env.WIDGET_URL || 'http://127.0.0.1:8911';
// Le banc « deux sites » : Grist et le widget sous deux noms de sites différents (comme en vrai : gouv.fr et github.io), tous deux servis par cette
// machine. BANC_HOTES=grist.example.com,widget.example.org fait répondre 127.0.0.1 à ces noms, dans le navigateur seulement. BANC_CHROME : un autre
// navigateur que celui de Playwright. BANC_BLOQUEUR=1 : le bloqueur de fenêtres et de redirections reste actif (Playwright le coupe d'office).
const HOSTS = (process.env.BANC_HOTES || '').split(',').filter(Boolean);
const LOCAL = HOSTS.length ? `http://127.0.0.1:${new URL(GRIST).port}` : GRIST; // pour Node, qui ne connaît pas ces noms
export const PANE = '.gridview_data_scroll';

export async function openServer({ widget = `${SITE}/labo/banc/sonde.html`, columns = 60, rows = 40, width = 1280, height = 800, name = `Essai défilement ${Date.now() % 100000}`, access = 'full', link = true, video = '', userAgent } = {}) {
  const status = await fetch(`${LOCAL}/status`).catch(() => null);
  if (!status?.ok) { process.stderr.write(`Le serveur Grist ne répond pas sur ${GRIST} : lancer « bash vrai-serveur.sh ».\n`); process.exit(2); }
  const api = await (await fetch(`${LOCAL}/grist-plugin-api.js`)).text();
  const browser = await chromium.launch({
    args: ['--no-sandbox', ...(HOSTS.length ? [`--host-resolver-rules=${HOSTS.map(host => `MAP ${host} 127.0.0.1`).join(', ')}`, `--proxy-bypass-list=${HOSTS.join(';')}`] : [])],
    ignoreDefaultArgs: ['--hide-scrollbars', ...(process.env.BANC_BLOQUEUR ? ['--disable-popup-blocking'] : [])],
    ...(process.env.BANC_CHROME ? { executablePath: process.env.BANC_CHROME } : {}), headless: !process.env.BANC_ECRAN,
  });
  const context = await browser.newContext({ viewport: { width, height }, ...(userAgent ? { userAgent } : {}), ...(video ? { recordVideo: { dir: video, size: { width, height } } } : {}) });
  // Le cloud n'atteint pas docs.getgrist.com : le script de l'API des widgets vient du serveur local.
  await context.route(/^https:\/\/docs\.getgrist\.com\/grist-plugin-api\.js/, route => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'Access-Control-Allow-Origin': '*' }, body: `var grist;\neval(${JSON.stringify(api)});` }));
  await context.route(/^https:\/\/gristlabs\.github\.io\//, route => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '[]' }));
  const page = await context.newPage();
  await page.goto(`${GRIST}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const doc = await page.evaluate(async ({ name, columns, rows }) => {
    const call = async (path, method = 'GET', body) => (await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).json();
    const [org] = await call('/api/orgs');
    const spaces = await call(`/api/orgs/${org.id}/workspaces`);
    const space = spaces.length ? spaces[0].id : await call(`/api/orgs/${org.id}/workspaces`, 'POST', { name: 'Essais' });
    const id = await call(`/api/workspaces/${space}/docs`, 'POST', { name });
    const cols = [{ id: 'Nom', type: 'Text' }, ...Array.from({ length: columns }, (_, i) => ({ id: `Mois_${String(i + 1).padStart(2, '0')}`, type: 'Numeric' }))];
    const names = Array.from({ length: rows }, (_, i) => (i ? `Projet ${i + 1}` : 'Projet Alpha'));
    await call(`/api/docs/${id}/apply`, 'POST', [['AddTable', 'Projets', cols], ['BulkAddRecord', 'Projets', names.map(() => null), { Nom: names }]]);
    return { id, org: org.domain, name };
  }, { name, columns, rows });

  // La personne ouvre le document depuis sa liste, comme d'habitude : l'adresse est celle que Grist donne.
  await page.reload({ waitUntil: 'load' });
  await page.getByText(name, { exact: true }).first().click();
  await page.locator('.test-onboarding-popup').first().waitFor({ timeout: 6000 }).catch(() => {});
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  doc.opened = page.url();
  await page.getByText('Projets', { exact: true }).first().click(); // un document neuf s'ouvre sur « Table1 » : la personne va sur la page de sa table
  await page.waitForSelector('text=Projet Alpha', { timeout: 60000 });
  if (widget) {
    await page.locator('.test-dp-add-new').first().click();
    await page.locator('.test-dp-add-widget-to-page').click();
    await page.waitForTimeout(500);
    await page.locator('.test-wselect-type').filter({ hasText: /^Custom$/ }).click();
    await page.locator('.test-wselect-table-label').filter({ hasText: /^Projets$/i }).first().click();
    await page.getByText('Add to page', { exact: true }).click();
    await page.waitForTimeout(1500);
    await page.locator('.test-custom-widget-gallery-widget-name').filter({ hasText: 'Custom URL' }).click();
    await page.getByPlaceholder('Widget URL').click();
    await page.getByPlaceholder('Widget URL').pressSequentially(widget, { delay: 2 });
    await page.locator('.test-custom-widget-gallery-save').click();
    await page.waitForTimeout(800);
    await page.getByText('I confirm that I understand these warnings and accept the risks').click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await page.waitForTimeout(1500);
    if (access === 'full') {
      const level = page.locator('.test-right-panel').getByText('No document access', { exact: true }).first();
      if (!await level.isVisible().catch(() => false)) await page.locator('.test-right-opener').click().catch(() => {}); // sur un Grist tout neuf, le panneau est déjà ouvert
      await page.waitForTimeout(800);
      await level.click();
      await page.waitForTimeout(400);
      await page.getByText('Full document access', { exact: true }).last().click();
      await page.waitForTimeout(800);
      await page.locator('.test-right-opener').click().catch(() => {});
    }
  }
  // Le widget en barre au-dessus de la grille (la mise en page que fait le glisser de Grist), et lié à la grille : il reçoit la ligne du curseur.
  const records = async table => (await rest(page, doc, `/tables/${table}/records`)).records;
  const table = (await records('_grist_Tables')).find(r => r.fields.tableId === 'Projets').id;
  const sections = (await records('_grist_Views_section')).filter(r => r.fields.parentId > 0 && r.fields.tableRef === table);
  const grid = sections.find(r => r.fields.parentKey === 'record');
  const custom = sections.find(r => r.fields.parentKey === 'custom');
  const columnsMeta = await records('_grist_Tables_column');
  const fields = (await records('_grist_Views_section_field')).filter(r => r.fields.parentId === grid.id).sort((a, b) => a.fields.parentPos - b.fields.parentPos);
  const ids = { view: grid.fields.parentId, grid: grid.id, custom: custom?.id, fields: fields.map(f => ({ id: f.id, colRef: f.fields.colRef, width: f.fields.width, colId: columnsMeta.find(c => c.id === f.fields.colRef).fields.colId })) };
  if (custom) await rest(page, doc, '/apply', 'POST', [
    ['UpdateRecord', '_grist_Views', ids.view, { layoutSpec: JSON.stringify({ children: [{ leaf: custom.id, size: 0.112 }, { leaf: grid.id, size: 0.888 }] }) }],
    ...(link ? [['UpdateRecord', '_grist_Views_section', custom.id, { linkSrcSectionRef: grid.id, linkSrcColRef: 0, linkTargetColRef: 0 }]] : []), // `link: false` : au widget de se lier lui-même
  ]);
  await page.waitForTimeout(1500);
  const origin = widget && new URL(widget).origin;
  const frame = async () => {
    for (let i = 0; i < 80; i++) {
      const found = page.frames().find(f => f.url().startsWith(`${origin}/`));
      if (found) { await found.waitForLoadState('load'); return found; } // sans rien évaluer dans le cadre : un evaluate de Playwright y compte comme un geste
      await page.waitForTimeout(250);
    }
    throw new Error('cadre du widget introuvable');
  };
  return { browser, context, page, doc, ids, frame };
}

// Un appel à l'API REST du document depuis la page de Grist (la session de la personne d'essai) : la mise en place, pas ce que le widget sait faire.
export const rest = (page, doc, path, method = 'GET', data) => page.evaluate(async ({ id, path, method, data }) => (await fetch(`/api/docs/${id}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: data ? JSON.stringify(data) : undefined })).json(), { id: doc.id, path, method, data });

// L'état de la page de Grist : où en est la grille, l'adresse, et un témoin qui disparaît si la page se recharge.
export const state = page => page.evaluate(pane => {
  const el = document.querySelector(pane);
  window.temoin ??= Math.random().toString(36).slice(2, 8);
  const cursor = document.querySelector('.gridview_data_pane .selected_cursor.active_cursor') || document.querySelector('.gridview_data_pane .selected_cursor'); // le curseur de la grille, que sa section soit active ou non
  const box = cursor?.getBoundingClientRect();
  return { left: el?.scrollLeft, top: el?.scrollTop, max: el ? el.scrollWidth - el.clientWidth : null, width: el?.clientWidth, url: location.href, temoin: window.temoin, history: history.length,
    cursor: box ? { x: Math.round(box.left - el.getBoundingClientRect().left), w: Math.round(box.width), y: Math.round(box.top) } : null, focus: document.activeElement?.tagName };
}, PANE);

// Demande au widget d'essai (par message, sans geste simulé dans son cadre) de faire quelque chose.
export const ask = (page, origin, order) => page.evaluate(({ origin, order }) => {
  const el = [...document.querySelectorAll('iframe')].find(f => f.src.startsWith(origin));
  el.contentWindow.postMessage({ sonde: order }, '*');
}, { origin, order });
