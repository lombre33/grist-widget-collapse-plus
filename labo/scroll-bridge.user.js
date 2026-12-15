// ==UserScript==
// @name         Collapse+ : la règle et la grille défilent ensemble
// @description  PROTOTYPE. Tourne dans la PAGE de Grist (pas dans le widget) : seul endroit qui voit le défilement de la grille. Messages : widget → page { collapsePlus: { hello | ruler } }, page → widget { collapsePlus: { grid } }.
// @match        https://*.getgrist.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(() => {
  const widgets = new Set(); // les fenêtres des widgets Collapse+ qui se sont annoncés
  const frameOf = win => [...document.querySelectorAll('iframe')].find(frame => frame.contentWindow === win);
  // La vue table voisine : le défilement horizontal de la grille que le cadre surplombe (même colonne de la page, la plus proche).
  const gridOf = frame => {
    if (!frame) return null;
    const box = frame.getBoundingClientRect();
    const overlap = r => Math.min(r.right, box.right) - Math.max(r.left, box.left);
    return [...document.querySelectorAll('.gridview_data_scroll')]
      .map(pane => ({ pane, rect: pane.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width && overlap(rect) > box.width / 2)
      .sort((a, b) => Math.abs(a.rect.top - box.bottom) - Math.abs(b.rect.top - box.bottom))[0]?.pane || null;
  };
  const tell = win => {
    const grid = gridOf(frameOf(win));
    if (grid) win.postMessage({ collapsePlus: { grid: Math.round(grid.scrollLeft), max: grid.scrollWidth - grid.clientWidth } }, '*');
  };
  window.addEventListener('message', event => {
    const note = event.data?.collapsePlus;
    const frame = note && frameOf(event.source);
    if (!frame) return;
    if (note.hello) { widgets.add(event.source); tell(event.source); return; }
    const grid = Number.isFinite(note.ruler) ? gridOf(frame) : null;
    if (grid && Math.abs(grid.scrollLeft - note.ruler) > 1) grid.scrollLeft = note.ruler;
  });
  // Un défilement ne remonte pas, mais il se capte dès le document : une seule écoute, même quand Grist refait la grille.
  document.addEventListener('scroll', event => {
    if (!event.target.classList?.contains('gridview_data_scroll')) return;
    for (const win of widgets) { if (!frameOf(win)) widgets.delete(win); else if (gridOf(frameOf(win)) === event.target) tell(win); }
  }, true);
})();
