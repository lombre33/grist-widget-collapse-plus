// PROTOTYPE d'un changement de Grist lui-même (pas de script dans la page) : une copie de grist-static où une section « Personnalisé » LIÉE à une vue table
// reçoit son défilement horizontal, comme elle reçoit déjà la ligne du curseur (onRecord). C'est ce qu'il faudrait proposer à grist-core (voir docs de l'essai).
// Le code compilé est modifié dans une COPIE (labo/.grist-patched/, des liens vers les fichiers d'origine sauf le paquet touché) : rien dans node_modules.
// Lancer : `node patch-grist-scroll.mjs` puis `LAB_DIST=.grist-patched node lab-server.mjs`.
import { mkdir, readdir, symlink, readFile, writeFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = dirname(fileURLToPath(import.meta.url));
const DIST = join(LAB, 'node_modules/grist-static/dist');
const OUT = join(LAB, '.grist-patched');
const BUNDLES = ['GristDoc.bundle.js', '715.bundle.js']; // ceux qui contiennent CustomView + WidgetFrame (RecordNotifier, TableNotifier…) ; les noms compilés changent d'un paquet à l'autre

// Un « notifier » de plus : l'équivalent de RecordNotifier, mais pour le défilement horizontal de la vue table à laquelle la section est liée (« Sélectionner par »).
const notifier = base => `class CPScroll extends ${base}{constructor(e){super(),this._view=e,this._pane=null,
this._send=()=>{const p=this._pane;p&&!this.isDisposed()&&this._notify({scroll:{left:Math.round(p.scrollLeft),max:p.scrollWidth-p.clientWidth}})},
this._attach=()=>{const s=this._view.viewSection.linkSrcSection(),i=s&&s.getRowId()&&s.viewInstance(),p=i&&i.scrollPane||null;
if(p===this._pane)return;this._pane&&this._pane.removeEventListener("scroll",this._send);this._pane=p;p&&(p.addEventListener("scroll",this._send,{passive:!0}),this._send())},
this._timer=setInterval(this._attach,400),this.onDispose((()=>{clearInterval(this._timer),this._pane&&this._pane.removeEventListener("scroll",this._send)}))}
_ready(){this._attach(),this._send()}}`.replace(/\n/g, '');

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const name of await readdir(DIST)) await symlink(join(DIST, name), join(OUT, name));
let patched = 0;
for (const name of BUNDLES) {
  const path = join(DIST, name);
  let code = await readFile(path, 'utf8');
  const record = code.match(/class ([\w$]+) extends ([\w$]+)\{constructor\(e\)\{super\(\),this\._baseView=e,this\._debounced=/); // RecordNotifier
  const use = record && code.match(new RegExp(`e\\.useEvents\\(${record[1].replace(/\$/g, '\\$')}\\.create\\(e,t\\),new ([\\w$]+)\\(([\\w$.]+read_table)\\)\\),e\\.useEvents\\([\\w$]+\\.create\\(e,t\\),new \\1\\(\\2\\)\\),`));
  if (!record || !use) continue;
  code = code.replace(record[0], `${notifier(record[2])}${record[0]}`).replace(use[0], `${use[0]}e.useEvents(CPScroll.create(e,t),new ${use[1]}(${use[2]})),`);
  await rm(join(OUT, name), { force: true });
  await writeFile(join(OUT, name), code);
  patched++;
  process.stdout.write(`  ${name} : notifier de défilement ajouté (classe de base ${record[2]})\n`);
}
if (!patched) throw new Error('aucun paquet compilé n’a la forme attendue (autre version de grist-static ?)');
process.stdout.write(`grist-static copié dans ${OUT}, ${patched} paquet(s) modifié(s)\n`);
