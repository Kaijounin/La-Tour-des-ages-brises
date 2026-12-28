// Éditeur de la carte de l'étage 1 (editeur.html) : terrain, lieux, récoltes et décor vivant.
// Écrit le même format que src/data/monde1.json ; « Tester dans le jeu » le garde dans ce navigateur (clé tour_map1).
import { checkWorld, decoCells, decoSolid, objCells, objWidth, type WorldData, type WorldDeco, type WorldObjType } from '../core/world';
import MONDE1 from '../data/monde1.json';
import { NODES, WRES } from '../data';
import tsManifest from '../game/ts.generated.json';
import { buildingScale, FOOT, NODE_SCALE, PLACE_DEFAULT, placeKey } from '../game/placeArt';

// ------------------------------------------------------------------ images

interface Sheet { w: number; h: number; n?: number; foot?: number; scale?: number }
const UNITS: Record<string, Sheet & { src: string }> = {};
const BUILD: Record<string, { w: number; h: number; src: string }> = {};
const DECO: Record<string, Sheet & { src: string; frame?: number }> = {};
const PLACE: Record<string, string> = { ...PLACE_DEFAULT };
for (const [k, u] of Object.entries((tsManifest as unknown as { units: Record<string, Sheet> }).units)) UNITS[k] = { ...u, src: `assets/ts/units/${k}.png` };
for (const [k, b] of Object.entries((tsManifest as unknown as { buildings: Record<string, { w: number; h: number }> }).buildings)) BUILD[k] = { ...b, src: `assets/ts/buildings/${k}.png` };
for (let i = 0; i < 15; i++) DECO[`cc${i}`] = { w: 64, h: 64, src: 'assets/ts/deco.png', frame: i };
for (const k of ['sign1', 'sign2', 'scarecrow']) DECO[k] = { w: 0, h: 0, src: `assets/ts/props/${k}.png` };

const imgs = new Map<string, HTMLImageElement>();
function img(src: string) {
  let im = imgs.get(src);
  if (!im) { im = new Image(); im.onload = () => draw(); im.src = src; imgs.set(src, im); }
  return im.complete && im.naturalWidth ? im : null;
}

/** Images privées (site publié) : personnages, bâtiments et décors en plus. */
async function loadPrivate() {
  try {
    const r = await fetch('assets/private/manifest.json', { cache: 'no-cache' });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return;
    const m = await r.json();
    for (const [k, u] of Object.entries(m.units ?? {}) as [string, Sheet][]) UNITS[k] = { ...u, src: `assets/private/units/${k}.png` };
    for (const [k, b] of Object.entries(m.buildings ?? {}) as [string, { w: number; h: number }][]) BUILD[k] = { ...b, src: `assets/private/buildings/${k}.png` };
    for (const [k, d] of Object.entries(m.deco ?? {}) as [string, Sheet][]) DECO[k] = { ...d, src: `assets/private/deco/${k}.png` };
    Object.assign(PLACE, m.places ?? {});
    for (const c of (m.catalog ?? []) as CatItem[]) if (!CATALOG.some(x => x.k === c.k && x.t === c.t)) CATALOG.push(c);
  } catch { /* pas d'images privées */ }
}

// ------------------------------------------------------------------ catalogue des outils

const TERRAIN: [string, string, string][] = [
  ['g', 'Herbe', '#6f9c3e'], ['d', 'Chemin', '#d9b56a'], ['w', 'Eau', '#3f9bb5'], ['m', 'Marais', '#5d6b35'],
  ['p', 'Flaque de poison', '#7a3f8f'], ['t', 'Arbre', '#2f6b3a'], ['X', 'Arbre mort', '#4b4030'], ['r', 'Rocher', '#8a9aa0'],
  ['s', 'Escalier', '#8a7a68'], ['b', 'Pont de bois', '#9a6a3a']
];
const PLACES: [string, string, string][] = [
  ['alch', "Alchimiste", '⚗️'], ['smith', 'Armurerie', '🔨'], ['chest', 'Coffre', '📦'], ['board', 'Tableau des exploits', '📜'], ['altar', 'Autel des Échos', '✨'],
  ['dummy', 'Mannequin', '🎯'], ['pigeon', 'Pigeonnier', '🕊️'], ['portal:foret', 'Portail : Forêt', '🌲'], ['portal:marais', 'Portail : Marais', '🐸'], ['portal:grotte', 'Entrée : Grotte du Minotaure', '🐂'], ['rift', 'La Faille', '🌀'],
  ['house:a', 'Maison 1', '🏠'], ['house:b', 'Maison 2', '🏠'], ['house:c', 'Maison 3', '🏠'], ['house:d', 'Maison 4', '🏠'], ['house:e', 'Maison 5', '🏠'], ['house:f', 'Maison 6', '🏠']
];
const UNIQUE = new Set(['alch', 'smith', 'barracks', 'chest', 'board', 'altar', 'dummy', 'pigeon', 'portal:foret', 'portal:marais', 'portal:grotte', 'rift']);
const UNIT_NAME: Record<string, string> = {
  sheep: 'Mouton', pig: 'Cochon', pawn_plain: 'Villageois', pawn_hammer: 'Forgeron (marteau)', pawn_axe: 'Bûcheron (hache)', pawn_pick: 'Mineur (pioche)',
  pawn_wood: 'Porteur de bois', pawn_meat: 'Porteur de viande', pawn_gold: "Porteur d'or", pawn_blue: 'Paysan', warrior_blue: 'Soldat bleu', warrior_yellow: 'Soldat jaune',
  warrior_purple: 'Soldat violet', archer_blue: 'Archer', torch_red: 'Gobelin', torch_purple: 'Gobelin violet', tnt_red: 'Gobelin dynamiteur',
  bear: 'Ours', monk_blue: 'Moine', lancer_blue: 'Lancier', warrior2_blue: 'Guerrier', archer2_blue: 'Archer (bleu)'
};
const DECO_NAME: Record<string, string> = {
  cc0: 'Petit champignon', cc1: 'Champignon', cc2: 'Gros champignon', cc3: 'Caillou', cc4: 'Pierre', cc5: 'Gros rocher', cc6: 'Touffe', cc7: 'Buisson', cc8: 'Gros buisson',
  cc9: 'Herbe', cc10: 'Fougère', cc11: 'Citrouille', cc12: 'Grosse citrouille', cc13: 'Os', cc14: 'Petit os', sign1: 'Panneau tête de mort', sign2: 'Panneau flèche', scarecrow: 'Épouvantail',
  bush1: 'Buisson (vent)', bush2: 'Petit buisson (vent)', bush3: 'Fougères (vent)', bush4: 'Herbes hautes (vent)', gold: "Filon d'or", woodpile: 'Bûches', meatpile: 'Viande',
  stump: 'Souche', fence: 'Enclos', fishhut: 'Cabane de pêcheur', deadtree: 'Arbre creux'
};
const DECO_SCALE: Record<string, number> = { fence: 0.75, fishhut: 0.55, deadtree: 0.42, stump: 0.32, gold: 0.5, woodpile: 0.6, meatpile: 0.6, scarecrow: 0.5 };

/** Catalogue du décor, rangé par catégories et sous-catégories (le pack privé ajoute le sien, voir build_private.py). */
interface CatItem { k: string; t: 'unit' | 'img' | 'tree'; cat: string; sub: string; n: string; s?: number }
const CATS = ['Personnages', 'Bâtiments', 'Nature', 'Ressources', 'Effets', 'Ciel', 'Divers'];
const CATALOG: CatItem[] = [
  { k: 'tree', t: 'tree', cat: 'Nature', sub: 'Arbres', n: 'Sapin' },
  ...[['cc0', 'Petit champignon'], ['cc1', 'Champignon'], ['cc2', 'Gros champignon']].map(([k, n]) => ({ k, t: 'img' as const, cat: 'Nature', sub: 'Champignons et citrouilles', n })),
  ...[['cc11', 'Citrouille'], ['cc12', 'Grosse citrouille']].map(([k, n]) => ({ k, t: 'img' as const, cat: 'Nature', sub: 'Champignons et citrouilles', n })),
  ...[['cc3', 'Caillou'], ['cc4', 'Pierre'], ['cc5', 'Gros rocher']].map(([k, n]) => ({ k, t: 'img' as const, cat: 'Nature', sub: 'Rochers', n })),
  ...[['cc6', 'Touffe'], ['cc7', 'Buisson (fixe)'], ['cc8', 'Gros buisson (fixe)'], ['cc9', 'Herbe'], ['cc10', 'Fougère']].map(([k, n]) => ({ k, t: 'img' as const, cat: 'Nature', sub: 'Buissons', n })),
  ...[['cc13', 'Os'], ['cc14', 'Petit os'], ['sign1', 'Panneau tête de mort'], ['sign2', 'Panneau flèche'], ['scarecrow', 'Épouvantail']].map(([k, n]) => ({ k, t: 'img' as const, cat: 'Divers', sub: 'Divers', n, s: k === 'scarecrow' ? 0.5 : undefined })),
  ...[['warrior_blue', 'Soldat bleu'], ['warrior_yellow', 'Soldat jaune'], ['warrior_purple', 'Soldat violet'], ['archer_blue', 'Archer'], ['pawn_blue', 'Paysan']].map(([k, n]) => ({ k, t: 'unit' as const, cat: 'Personnages', sub: 'Ancien pack', n }))
];
const catItem = (k: string) => CATALOG.find(c => c.k === k && c.t !== 'tree');
const nameOf = (k: string) => catItem(k)?.n ?? UNIT_NAME[k] ?? DECO_NAME[k] ?? k;
const scaleOf = (k: string) => catItem(k)?.s ?? DECO_SCALE[k] ?? 0.6;
let decoCat = 'Personnages', decoSub = '', decoQuery = '', walkMode = false;

// ------------------------------------------------------------------ état

const SAVE_KEY = 'tour_map_editeur';
let data: WorldData = load();
let undo: string[] = [], redo: string[] = [];
let tool = 'select', brush = 1, CS = 40, showGrid = true;
type Sel = { k: 'obj'; i: number } | { k: 'deco'; i: number; pt?: number } | { k: 'spawn' } | null;
let sel: Sel = null;
let hover: { x: number; y: number; fx: number; fy: number } | null = null;
let walkDraft: number | null = null;   // trajet en cours de tracé (index dans data.deco)

function load(): WorldData {
  try { const s = localStorage.getItem(SAVE_KEY); if (s) { const d = JSON.parse(s); if (d?.rows?.length) return d; } } catch { /* rien */ }
  return structuredClone(MONDE1 as unknown as WorldData);
}
function saveLocal() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* plein */ } }
function snapshot() { undo.push(JSON.stringify(data)); if (undo.length > 200) undo.shift(); redo = []; }
function commit() { saveLocal(); draw(); refreshChecks(); refreshProps(); refreshButtons(); }
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function toast(msg: string) { const t = $('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout((toast as unknown as { h: number }).h); (toast as unknown as { h: number }).h = window.setTimeout(() => (t.style.display = 'none'), 3200); }

// ------------------------------------------------------------------ dessin

const cv = $<HTMLCanvasElement>('cv'), ctx = cv.getContext('2d')!;
const K = () => CS / 64;                                   // échelle du jeu (64 px par case) vers l'écran
const px = (x: number) => (x + 0.5) * CS, py = (y: number) => (y + 0.5) * CS;

function resize() { cv.width = cv.height = data.size * CS; draw(); }

function vOf(x: number, y: number) { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); }

function drawTerrain() {
  const n = data.size;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ch = data.rows[y][x], v = vOf(x, y), base = ch === 'X' ? 'm' : ch === 't' || ch === 'r' ? 'g' : ch;
    const col = base === 'g' ? `hsl(88,44%,${31 + v * 6}%)` : base === 'd' ? `hsl(42,58%,${60 + v * 5}%)` : base === 'w' ? `hsl(194,48%,${44 + v * 4}%)`
      : base === 'm' ? `hsl(70,30%,${26 + v * 5}%)` : base === 'p' ? `hsl(285,38%,${36 + v * 5}%)` : '#555';
    ctx.fillStyle = col; ctx.fillRect(x * CS, y * CS, CS + 0.5, CS + 0.5);
  }
  // relief : pierre du plateau, herbe dessus (bord de pierre visible), falaise ou escalier juste au sud
  const elev = img('assets/ts/elevation.png'), maxH = Math.max(0, ...(data.height ?? []).flatMap(r => Array.from(r, Number)));
  if (elev) for (let L = 1; L <= maxH; L++) {
    const inL = (x: number, y: number) => hOf(x, y) >= L, col = (a: boolean, b: boolean) => (a && b ? 1 : b ? 0 : a ? 2 : 3);
    const tile = (f: number, x: number, y: number) => ctx.drawImage(elev, (f % 4) * 64, Math.floor(f / 4) * 64, 64, 64, x * CS, y * CS, CS + 0.5, CS + 0.5);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (inL(x, y)) {
        const U = inL(x, y - 1), D = inL(x, y + 1), row = U && D ? 1 : D ? 0 : U ? 2 : 4;
        tile(row * 4 + col(inL(x - 1, y), inL(x + 1, y)), x, y);
        // dessus du plateau : la couleur du terrain, en retrait côté pierre
        const m = CS * 0.12, l = inL(x - 1, y) ? 0 : m, r = inL(x + 1, y) ? 0 : m, t = U ? 0 : m, bb = D ? 0 : m * 1.6;
        const ch = data.rows[y][x], v = vOf(x, y), base = ch === 'X' ? 'm' : ch === 't' || ch === 'r' ? 'g' : ch;
        ctx.fillStyle = base === 'd' ? `hsl(42,58%,${60 + v * 5}%)` : base === 'w' ? `hsl(194,48%,${44 + v * 4}%)` : base === 'm' ? `hsl(70,30%,${26 + v * 5}%)` : `hsl(88,46%,${36 + v * 6}%)`;
        ctx.fillRect(x * CS + l, y * CS + t, CS - l - r + 0.5, CS - t - bb + 0.5);
      } else if (inL(x, y - 1) && hOf(x, y) === L - 1) {
        const edge = (a: number) => inL(a, y - 1) && !inL(a, y), st = (a: number) => edge(a) && data.rows[y][a] === 's';
        tile(data.rows[y][x] === 's' ? 7 * 4 + col(st(x - 1), st(x + 1)) : (inL(x, y - 2) ? 3 : 5) * 4 + col(edge(x - 1) && !st(x - 1), edge(x + 1) && !st(x + 1)), x, y);
      }
    }
  }
  // arbres et rochers du terrain
  const tree = img('assets/ts/tree.png'), deco = img('assets/ts/deco.png');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ch = data.rows[y][x];
    if ((ch === 't' || ch === 'X') && tree) {
      const s = K() * 0.62; ctx.save(); if (ch === 'X') ctx.filter = 'grayscale(.7) brightness(.65) sepia(.4)';
      ctx.drawImage(tree, 0, 0, 192, 192, px(x) - 96 * s, py(y) + 22 * K() - 165 * s, 192 * s, 192 * s); ctx.restore();
    } else if (ch === 'r' && deco) {
      const f = vOf(x, y) > 0.6 ? 5 : 4, s = K() * 0.9;
      ctx.drawImage(deco, f * 64, 0, 64, 64, px(x) - 32 * s, py(y) - 34 * s, 64 * s, 64 * s);
    }
  }
  if (showGrid) {
    ctx.strokeStyle = '#00000030'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i <= n; i++) { ctx.moveTo(i * CS + 0.5, 0); ctx.lineTo(i * CS + 0.5, n * CS); ctx.moveTo(0, i * CS + 0.5); ctx.lineTo(n * CS, i * CS + 0.5); }
    ctx.stroke();
    ctx.fillStyle = '#ffffff70'; ctx.font = `${Math.max(9, CS * 0.22)}px system-ui`;
    for (let i = 0; i < n; i += 2) { ctx.fillText(String(i), i * CS + 3, 11); ctx.fillText(String(i), 2, i * CS + CS - 3); }
  }
}

/** Ce qui se dessine debout (bâtiments, récoltes, décor), trié du fond vers l'avant. */
interface Drawn { y: number; box: [number, number, number, number]; paint: () => void; sel: Sel }
function standing(): Drawn[] {
  const out: Drawn[] = [], k = K();
  data.objs.forEach((o, i) => {
    const cx = px(o.x + (objWidth(o) - 1) / 2), cy = py(o.y);   // grands bâtiments : centrés sur leurs 2 cases
    let paint: () => void, box: [number, number, number, number] = [o.x * CS, o.y * CS, CS, CS];
    if (o.type === 'node') {
      const im = img(`assets/ts/nodes/${o.kind}.png`), s = NODE_SCALE * k;
      paint = () => {
        ctx.fillStyle = '#fff3c040'; ctx.strokeStyle = '#fff3c0c0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy + 14 * k, 28 * k, 12 * k, 0, 0, 7); ctx.fill(); ctx.stroke();
        if (im) ctx.drawImage(im, cx - (im.width * s) / 2, cy + FOOT.node * k - im.height * s, im.width * s, im.height * s); else emoji(WRES[NODES[o.kind!]?.res]?.i ?? '•', cx, cy);
      };
    } else {
      const bk = PLACE[placeKey(o)], b = bk && BUILD[bk], im = b && img(b.src);
      if (im && b) {
        const s = buildingScale(o.type, bk) * k, w = b.w * s, h = b.h * s;
        box = [cx - w / 2, cy + FOOT.building * k - h, w, h];
        paint = () => ctx.drawImage(im, cx - w / 2, cy + FOOT.building * k - h, w, h);
      } else paint = () => emoji(PLACES.find(p => p[0] === placeKey(o))?.[2] ?? '❔', cx, cy);
      const name = PLACES.find(p => p[0] === placeKey(o))?.[1];
      const p0 = paint;
      if (name && o.type !== 'house') paint = () => { p0(); lateLabels.push(() => label(name, cx, cy + FOOT.building * k + 2)); };
    }
    out.push({ y: o.y + 0.3, box, paint, sel: { k: 'obj', i } });
  });
  data.deco.forEach((d, i) => {
    if (d.t === 'walk') {
      const [x0, y0] = d.pts[0] ?? [0, 0], r = unitRect(d.k, x0, y0);
      out.push({ y: y0, box: r.box, paint: r.paint, sel: { k: 'deco', i } });
      return;
    }
    const r = d.t === 'unit' ? unitRect(d.k, d.x, d.y, d.flip, d.s) : d.t === 'tree' ? treeRect(d.x, d.y, d.s) : imgRect(d.k, d.x, d.y, d.s);
    out.push({ y: d.y + (d.t === 'img' ? -0.01 : 0), box: r.box, paint: r.paint, sel: { k: 'deco', i } });
  });
  return out.sort((a, b) => a.y - b.y);
}
function unitRect(key: string, x: number, y: number, flip = false, sc?: number) {
  const u = UNITS[key], im = u && img(u.src), k = K(), fx = px(x), fy = py(y) + FOOT.unit * k;
  if (!u || !im) return { box: [fx - 12, fy - 24, 24, 24] as [number, number, number, number], paint: () => emoji('🧍', fx, fy - 6) };
  const s = (sc ?? u.scale ?? 1) * k, w = u.w * s, h = u.h * s, oy = ((u.foot ?? u.h) / u.h) * h;
  return {
    box: [fx - w / 2, fy - oy, w, h] as [number, number, number, number], paint: () => {
      ctx.save(); ctx.translate(fx, fy); if (flip) ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, u.w, u.h, -w / 2, -oy, w, h); ctx.restore();
    }
  };
}
function imgRect(key: string, x: number, y: number, sc: number) {
  const d = DECO[key], im = d && img(d.src), k = K(), fx = px(x), fy = py(y) + FOOT.unit * k;
  if (!d || !im) return { box: [fx - 12, fy - 24, 24, 24] as [number, number, number, number], paint: () => emoji('🌿', fx, fy - 6) };
  // image animée : on montre une image du milieu de l'animation (la première est souvent vide : feu qui s'allume, explosion…)
  const mid = (d.n ?? 1) > 1 ? Math.floor((d.n ?? 1) / 2) : 0;
  const fw = d.frame != null ? 64 : d.w || im.width, fh = d.frame != null ? 64 : d.h || im.height, sx = d.frame != null ? d.frame * 64 : mid * fw;
  const s = sc * k, w = fw * s, h = fh * s;
  return { box: [fx - w / 2, fy - h, w, h] as [number, number, number, number], paint: () => ctx.drawImage(im, sx, 0, fw, fh, fx - w / 2, fy - h, w, h) };
}
function treeRect(x: number, y: number, sc: number) {
  const im = img('assets/ts/tree.png'), k = K(), fx = px(x), fy = py(y) + FOOT.unit * k, s = sc * k, w = 192 * s, h = 192 * s;
  return { box: [fx - w / 2, fy - 0.86 * h, w, h] as [number, number, number, number], paint: () => { if (im) ctx.drawImage(im, 0, 0, 192, 192, fx - w / 2, fy - 0.86 * h, w, h); } };
}
function emoji(e: string, x: number, y: number) { ctx.font = `${CS * 0.62}px system-ui, "Segoe UI Emoji", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, x, y); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic'; }
let lateLabels: (() => void)[] = [];
function label(t: string, x: number, y: number) {
  ctx.font = `bold ${Math.max(10, CS * 0.27)}px system-ui`; const w = ctx.measureText(t).width + 8, h = Math.max(13, CS * 0.34);
  ctx.fillStyle = '#1a120bcc'; ctx.fillRect(x - w / 2, y, w, h); ctx.fillStyle = '#fff3d6'; ctx.textAlign = 'center'; ctx.fillText(t, x, y + h - 3); ctx.textAlign = 'start';
}

function draw() {
  if (!data) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cv.width, cv.height);
  drawTerrain();
  const items = standing();
  lateLabels = [];
  for (const it of items) it.paint();
  for (const f of lateLabels) f();   // écriteaux par-dessus tous les bâtiments
  // cases bloquées par un décor solide (barrières…) : hachures rouges
  ctx.save(); ctx.strokeStyle = '#ff5a4ab0'; ctx.lineWidth = 1.5;
  for (const d of data.deco) if (decoSolid(d)) for (const [x, y] of decoCells(d, data.size)) {
    ctx.strokeRect(x * CS + 2, y * CS + 2, CS - 4, CS - 4);
    ctx.beginPath(); for (let k = 6; k < CS * 2; k += 8) { ctx.moveTo(x * CS + Math.max(0, k - CS), y * CS + Math.min(k, CS)); ctx.lineTo(x * CS + Math.min(k, CS), y * CS + Math.max(0, k - CS)); } ctx.stroke();
  }
  ctx.restore();
  // trajets des personnages qui marchent
  data.deco.forEach((d, i) => {
    if (d.t !== 'walk' || !d.pts.length) return;
    const on = sel?.k === 'deco' && sel.i === i;
    ctx.strokeStyle = on ? '#ffd27a' : '#ffffff70'; ctx.lineWidth = on ? 2.5 : 1.5; ctx.setLineDash([6, 4]); ctx.beginPath();
    d.pts.forEach(([x, y], j) => { const X = px(x), Y = py(y) + FOOT.unit * K(); if (j) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
    ctx.stroke(); ctx.setLineDash([]);
    d.pts.forEach(([x, y], j) => { const X = px(x), Y = py(y) + FOOT.unit * K(); ctx.fillStyle = on ? '#ffd27a' : '#ffffffa0'; ctx.beginPath(); ctx.arc(X, Y, on ? 9 : 6, 0, 7); ctx.fill(); ctx.strokeStyle = '#000a'; ctx.lineWidth = 1.5; ctx.stroke(); if (on) { ctx.fillStyle = '#000'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(String(j + 1), X, Y + 4); ctx.textAlign = 'start'; } });
  });
  // départ du héros
  const [sx, sy] = data.spawn; emoji('🚩', px(sx), py(sy));
  if (sel?.k === 'spawn') ring(sx * CS, sy * CS, CS, CS);
  // sélection
  if (sel && sel.k !== 'spawn') { const it = items.find(i => sameSel(i.sel, sel)); if (it) ring(...it.box); }
  // case survolée
  if (hover && tool !== 'select') {
    const r = tool.startsWith('t:') ? brush : 1, o = Math.floor((r - 1) / 2);
    ctx.strokeStyle = '#ffffffc0'; ctx.lineWidth = 2;
    if (isDecoTool()) { ctx.beginPath(); ctx.arc(px(hover.fx), py(hover.fy) + FOOT.unit * K(), 5, 0, 7); ctx.stroke(); }
    else ctx.strokeRect((hover.x - o) * CS + 1, (hover.y - o) * CS + 1, r * CS - 2, r * CS - 2);
  }
}
function ring(x: number, y: number, w: number, h: number) { ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.strokeRect(x - 2, y - 2, w + 4, h + 4); ctx.setLineDash([]); }
const sameSel = (a: Sel, b: Sel) => !!a && !!b && a.k === b.k && (a.k === 'spawn' || (a as { i: number }).i === (b as { i: number }).i);
const isDecoTool = () => /^(u|i|tree|w):?/.test(tool) && !tool.startsWith('t:');

// ------------------------------------------------------------------ édition

function setCell(x: number, y: number, ch: string) {
  if (x < 0 || y < 0 || x >= data.size || y >= data.size) return false;
  const r = data.rows[y]; if (r[x] === ch) return false;
  data.rows[y] = r.slice(0, x) + ch + r.slice(x + 1); return true;
}
const hOf = (x: number, y: number) => (x < 0 || y < 0 || x >= data.size || y >= data.size ? -1 : +(data.height?.[y]?.[x] ?? 0) || 0);
function setH(x: number, y: number, h: number) {
  if (x < 0 || y < 0 || x >= data.size || y >= data.size || hOf(x, y) === h) return false;
  data.height ??= Array.from({ length: data.size }, () => '0'.repeat(data.size));
  const r = data.height[y] ?? '0'.repeat(data.size); data.height[y] = r.slice(0, x) + h + r.slice(x + 1); return true;
}
const objAt = (x: number, y: number) => data.objs.findIndex(o => objCells(o).some(([a, b]) => a === x && b === y));
/** Objets qui gênent un objet de largeur w posé en (x, y). */
const objsUnder = (x: number, y: number, w: number) => data.objs.map((_, i) => i).filter(i => objCells(data.objs[i]).some(([a, b]) => b === y && a >= x && a < x + w));
function nextNodeId() { let m = -1; for (const o of data.objs) { const k = /^[ne](\d+)$/.exec(o.id ?? ''); if (k) m = Math.max(m, +k[1]); } return 'n' + (m + 1); }

function placeObj(code: string, x: number, y: number) {
  const [type, v] = code.split(':') as [WorldObjType, string?];
  const o: WorldData['objs'][number] = type === 'portal' ? { type, x, y, dg: v } : type === 'house' ? { type, x, y, kind: v } : type === 'rift' ? { type, x, y, fl: 1 } : { type, x, y };
  const w = objWidth(o);
  if (x + w > data.size) return;
  if (UNIQUE.has(code)) {   // lieu unique : on le déplace au lieu d'en créer un deuxième
    const j = data.objs.findIndex(q => placeKey(q) === code);
    if (j >= 0) {
      const me = data.objs[j];
      for (const i of objsUnder(x, y, w).filter(i => i !== j).sort((a, b) => b - a)) data.objs.splice(i, 1);
      me.x = x; me.y = y; sel = { k: 'obj', i: data.objs.indexOf(me) }; return;
    }
  }
  for (const i of objsUnder(x, y, w).sort((a, b) => b - a)) data.objs.splice(i, 1);
  data.objs.push(o); sel = { k: 'obj', i: data.objs.length - 1 };
}
function placeNode(kind: string, x: number, y: number) {
  const at = objAt(x, y);
  if (at >= 0 && data.objs[at].type === 'node') { data.objs[at].kind = kind; sel = { k: 'obj', i: at }; return; }
  if (at >= 0) data.objs.splice(at, 1);
  data.objs.push({ type: 'node', kind, x, y, id: nextNodeId() }); sel = { k: 'obj', i: data.objs.length - 1 };
}
const snap = (v: number) => Math.round(v * 20) / 20;

/** Élément sous le pointeur (décor d'abord, du plus en avant au plus au fond), sinon objet de la case. */
function pick(mx: number, my: number, cx: number, cy: number): Sel {
  // points d'un trajet choisi
  // points des trajets (celui choisi d'abord, puis tous les autres) : grosse zone de prise, au doigt aussi
  const R = matchMedia('(pointer: coarse)').matches ? 24 : 15;
  const walks = data.deco.map((_, i) => i).filter(i => data.deco[i].t === 'walk').sort((a, b) => (sel?.k === 'deco' && sel.i === b ? 1 : 0) - (sel?.k === 'deco' && sel.i === a ? 1 : 0));
  for (const i of walks) { const d = data.deco[i] as Extract<WorldDeco, { t: 'walk' }>; const j = d.pts.findIndex(([x, y]) => Math.hypot(px(x) - mx, py(y) + FOOT.unit * K() - my) < R); if (j >= 0) return { k: 'deco', i, pt: j }; }
  const items = standing().reverse();
  for (const it of items) if (it.sel?.k === 'deco') { const [x, y, w, h] = it.box; if (mx >= x && mx <= x + w && my >= y && my <= y + h) return it.sel; }
  if (data.spawn[0] === cx && data.spawn[1] === cy) return { k: 'spawn' };
  const oi = objAt(cx, cy); if (oi >= 0) return { k: 'obj', i: oi };
  for (const it of items) if (it.sel?.k === 'obj') { const [x, y, w, h] = it.box; if (mx >= x && mx <= x + w && my >= y && my <= y + h) return it.sel; }
  return null;
}
function erase(mx: number, my: number, cx: number, cy: number) {
  const s = pick(mx, my, cx, cy);
  if (s?.k === 'deco') { data.deco.splice(s.i, 1); sel = null; return true; }
  if (s?.k === 'obj') { data.objs.splice(s.i, 1); sel = null; return true; }
  return false;
}

// pointeur
let drag: { mode: 'paint' | 'move' | 'none'; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null;
function evPos(e: PointerEvent) {
  const r = cv.getBoundingClientRect(), mx = ((e.clientX - r.left) * cv.width) / r.width, my = ((e.clientY - r.top) * cv.height) / r.height;
  return { mx, my, cx: Math.floor(mx / CS), cy: Math.floor(my / CS), fx: snap(mx / CS - 0.5), fy: snap((my - FOOT.unit * K()) / CS - 0.5) };
}
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  const p = evPos(e); cv.setPointerCapture(e.pointerId);
  const t = e.button === 2 ? 'erase' : tool;
  if (t === 'erase') { snapshot(); if (!erase(p.mx, p.my, p.cx, p.cy)) undo.pop(); drag = { mode: 'paint', sx: p.mx, sy: p.my, ox: 0, oy: 0, moved: false }; commit(); return; }
  if (t.startsWith('t:')) { snapshot(); paint(p.cx, p.cy, t.slice(2)); drag = { mode: 'paint', sx: 0, sy: 0, ox: 0, oy: 0, moved: false }; commit(); return; }
  if (t === 'spawn') { snapshot(); data.spawn = [p.cx, p.cy]; sel = { k: 'spawn' }; commit(); return; }
  if (t.startsWith('o:')) { snapshot(); placeObj(t.slice(2), p.cx, p.cy); commit(); return; }
  if (t.startsWith('n:')) { snapshot(); placeNode(t.slice(2), p.cx, p.cy); commit(); return; }
  if (t.startsWith('u:') || t.startsWith('i:') || t === 'tree') {
    snapshot();
    const k = t.slice(2), d: WorldDeco = t === 'tree' ? { t: 'tree', x: p.fx, y: p.fy, s: 0.75 } : t.startsWith('u:') ? { t: 'unit', k, x: p.fx, y: p.fy } : { t: 'img', k, x: p.fx, y: p.fy, s: scaleOf(k) };
    data.deco.push(d); sel = { k: 'deco', i: data.deco.length - 1 }; commit(); return;
  }
  if (t.startsWith('w:')) {
    snapshot();
    if (walkDraft == null || data.deco[walkDraft]?.t !== 'walk') { data.deco.push({ t: 'walk', k: t.slice(2), pts: [[p.fx, p.fy]], speed: 1.4, pause: 1600 }); walkDraft = data.deco.length - 1; }
    else (data.deco[walkDraft] as Extract<WorldDeco, { t: 'walk' }>).pts.push([p.fx, p.fy]);
    sel = { k: 'deco', i: walkDraft }; commit(); help(); return;
  }
  // sélection / déplacement
  sel = pick(p.mx, p.my, p.cx, p.cy);
  drag = { mode: sel ? 'move' : 'none', sx: p.mx, sy: p.my, ox: p.fx, oy: p.fy, moved: false };
  if (sel) snapshot();
  commit();
});
cv.addEventListener('pointermove', e => {
  const p = evPos(e);
  hover = p.cx >= 0 && p.cy >= 0 && p.cx < data.size && p.cy < data.size ? { x: p.cx, y: p.cy, fx: p.fx, fy: p.fy } : null;
  if (drag?.mode === 'paint' && e.buttons) {
    if (tool.startsWith('t:') && e.button !== 2 && !(e.buttons & 2)) { if (paint(p.cx, p.cy, tool.slice(2))) commit(); }
    else if (tool === 'erase' || e.buttons & 2) { if (erase(p.mx, p.my, p.cx, p.cy)) commit(); }
  } else if (drag?.mode === 'move' && e.buttons && sel) {
    drag.moved = true;
    if (sel.k === 'spawn') data.spawn = [p.cx, p.cy];
    else if (sel.k === 'obj') {   // glisser : la case visée (et la suivante pour un grand bâtiment) doit être libre
      const o = data.objs[sel.i], w = objWidth(o), nx = Math.max(0, Math.min(data.size - w, p.cx)), ny = Math.max(0, Math.min(data.size - 1, p.cy));
      const si = sel.i; if (objsUnder(nx, ny, w).every(i => i === si)) { o.x = nx; o.y = ny; }
    }
    else {
      const d = data.deco[sel.i], dx = p.fx - drag.ox, dy = p.fy - drag.oy;
      if (d.t === 'walk') { if (sel.pt != null) d.pts[sel.pt] = [p.fx, p.fy]; else d.pts = d.pts.map(([x, y]) => [snap(x + dx), snap(y + dy)]); }
      else { d.x = snap(d.x + dx); d.y = snap(d.y + dy); }
      drag.ox = p.fx; drag.oy = p.fy;
    }
    draw();
  } else draw();
});
cv.addEventListener('pointerup', () => { if (drag?.mode === 'move') { if (!drag.moved) undo.pop(); commit(); } drag = null; });
cv.addEventListener('pointerleave', () => { hover = null; draw(); });
function paint(cx: number, cy: number, ch: string) {
  let did = false; const o = Math.floor((brush - 1) / 2);
  for (let y = cy - o; y < cy - o + brush; y++) for (let x = cx - o; x < cx - o + brush; x++) did = (ch.startsWith('h') ? setH(x, y, +ch[1]) : setCell(x, y, ch)) || did;
  return did;
}
$('wrap').addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
function zoom(f: number) { CS = Math.max(18, Math.min(96, Math.round(CS * f))); resize(); }

window.addEventListener('keydown', e => {
  if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') delSel();
  else if (e.key === 'Enter' || e.key === 'Escape') { if (walkDraft != null) { walkDraft = null; setTool('select'); } }
});
function doUndo() { const s = undo.pop(); if (!s) return; redo.push(JSON.stringify(data)); data = JSON.parse(s); sel = null; walkDraft = null; commit(); }
function doRedo() { const s = redo.pop(); if (!s) return; undo.push(JSON.stringify(data)); data = JSON.parse(s); sel = null; commit(); }
function delSel() {
  if (!sel || sel.k === 'spawn') return;
  snapshot();
  if (sel.k === 'obj') data.objs.splice(sel.i, 1);
  else { const d = data.deco[sel.i]; if (d.t === 'walk' && sel.pt != null && d.pts.length > 1) d.pts.splice(sel.pt, 1); else data.deco.splice(sel.i, 1); }
  sel = null; commit();
}

// ------------------------------------------------------------------ panneaux

function btn(label: string, code: string, icon: string) {
  return `<button data-tool="${code}" title="${label}">${icon}<span>${label}</span></button>`;
}
function unitIcon(k: string) {
  const u = UNITS[k]; if (!u) return '🧍';
  const sc = 26 / Math.max(u.w, u.h), n = u.n ?? 1, cols = Math.max(1, Math.min(n, Math.floor(4096 / u.w))), rows = Math.ceil(n / cols);
  return `<span class="sw" style="border:0;background:url('${u.src}') 0 0/${Math.round(u.w * cols * sc)}px ${Math.round(u.h * rows * sc)}px no-repeat;width:${Math.round(u.w * sc)}px"></span>`;
}
function decoIcon(k: string) {
  const d = DECO[k]; if (!d) return '🌿';
  if (d.frame != null) return `<span class="sw" style="border:0;background:url('${d.src}') -${d.frame * 26}px 0/${18 * 26}px 26px no-repeat"></span>`;
  const n = d.n ?? 1, mid = n > 1 ? Math.floor(n / 2) : 0;
  return `<span class="sw" style="border:0;background:url('${d.src}') ${n > 1 ? (mid / (n - 1)) * 100 : 0}% 0/${n * 100}% 100% no-repeat"></span>`;
}
/** Palette du décor : catégories, sous-catégories et recherche, pour ne pas avoir à faire défiler des centaines d'éléments. */
function decoPalette() {
  const avail = (c: CatItem) => c.t === 'tree' || (c.t === 'unit' ? !!UNITS[c.k] : !!DECO[c.k]);
  const items = CATALOG.filter(avail), norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = norm(decoQuery.trim());
  const shown = q ? items.filter(c => norm(`${c.n} ${c.sub} ${c.cat}`).includes(q)) : items.filter(c => c.cat === decoCat && (!decoSub || c.sub === decoSub));
  const subs = [...new Set(items.filter(c => c.cat === decoCat).map(c => c.sub))];
  const icon = (c: CatItem) => c.t === 'tree' ? `<span class="sw" style="border:0;background:url('assets/ts/tree.png') 0 0/400% 100% no-repeat"></span>` : c.t === 'unit' ? unitIcon(c.k) : decoIcon(c.k);
  const code = (c: CatItem) => c.t === 'tree' ? 'tree' : c.t === 'unit' ? (walkMode ? 'w:' : 'u:') + c.k : 'i:' + c.k;
  return `<input id="dSearch" class="dsearch" placeholder="🔎 Chercher (feu, rocher, rouge…)" value="${decoQuery.replace(/"/g, '&quot;')}">
    ${q ? `<p class="muted">${shown.length} résultat${shown.length > 1 ? 's' : ''}</p>` : `<div class="tabs">${CATS.filter(c => items.some(i => i.cat === c)).map(c => `<button data-dcat="${c}" class="${c === decoCat ? 'on' : ''}">${c}</button>`).join('')}</div>
    ${subs.length > 1 ? `<div class="tabs sub"><button data-dsub="" class="${decoSub ? '' : 'on'}">Tout</button>${subs.map(s => `<button data-dsub="${s}" class="${s === decoSub ? 'on' : ''}">${s}</button>`).join('')}</div>` : ''}`}
    ${decoCat === 'Personnages' || q ? `<label class="muted" style="display:flex;gap:6px;align-items:center;margin:4px 0"><input type="checkbox" id="dWalk" ${walkMode ? 'checked' : ''}> 🚶 Qui se promène (touchez la carte point par point, puis « ✔ Terminer le trajet »)</label>` : ''}
    <div class="grid">${shown.map(c => btn(c.n, code(c), icon(c))).join('') || '<p class="muted">Rien ici.</p>'}</div>`;
}
function buildTools() {
  $('tools').innerHTML = `
    <h2>Outils</h2><div class="grid">${btn('Choisir / déplacer', 'select', '✋')}${btn('Gomme', 'erase', '🧽')}${btn('Départ du héros', 'spawn', '🚩')}</div>
    <h2>Terrain</h2><div class="row">Pinceau : ${[1, 2, 3].map(b => `<button data-brush="${b}" class="${b === brush ? 'on' : ''}">${b}×${b}</button>`).join('')}</div>
    <div class="grid">${TERRAIN.map(([c, n, col]) => btn(n, 't:' + c, `<span class="sw" style="background:${col}"></span>`)).join('')}</div>
    <h2>Relief</h2><p class="muted">Peignez la hauteur. Une falaise apparaît sous chaque bord sud ; posez un <b>Escalier</b> (terrain) au pied de la falaise pour monter.</p>
    <div class="grid">${btn('Sol (0)', 't:h0', '<span class="sw" style="background:#6f9c3e"></span>')}${btn('Plateau (1)', 't:h1', '<span class="sw" style="background:#8fbf5a;box-shadow:inset 0 -6px #7a9aa0"></span>')}${btn('Haut plateau (2)', 't:h2', '<span class="sw" style="background:#a8d070;box-shadow:inset 0 -9px #7a9aa0"></span>')}</div>
    <h2>Lieux</h2><div class="grid">${PLACES.map(([c, n, e]) => { const b = BUILD[PLACE[c]]; return btn(n, 'o:' + c, b ? `<img src="${b.src}">` : e); }).join('')}</div>
    <h2>Récoltes</h2><div class="grid">${Object.entries(NODES).map(([k, N]) => btn(N.n, 'n:' + k, `<img src="assets/ts/nodes/${k}.png">`)).join('')}</div>
    <h2>Décor</h2>${decoPalette()}
    ${Object.keys(UNITS).some(k => k.startsWith('pawn_')) ? '' : '<p class="muted">Les villageois, cochons, buissons animés et maisons de couleur viennent des images privées : ils apparaissent ici sur le site publié.</p>'}`;
  // sections repliables (titre touché) : on garde ouvertes celles qui servent, pour moins défiler
  const closed: string[] = JSON.parse(localStorage.getItem('tour_editeur_replis') ?? '["Relief","Récoltes"]');
  $('tools').querySelectorAll<HTMLElement>('h2').forEach(h => {
    const name = h.textContent ?? '', body: HTMLElement[] = [];
    for (let el = h.nextElementSibling as HTMLElement | null; el && el.tagName !== 'H2'; el = el.nextElementSibling as HTMLElement | null) body.push(el);
    const set = (shut: boolean) => { h.classList.toggle('shut', shut); for (const el of body) el.style.display = shut ? 'none' : ''; };
    set(closed.includes(name));
    h.onclick = () => { const i = closed.indexOf(name); if (i >= 0) closed.splice(i, 1); else closed.push(name); localStorage.setItem('tour_editeur_replis', JSON.stringify(closed)); set(i < 0); };
  });
  $('tools').querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool!));
  $('tools').querySelectorAll<HTMLButtonElement>('[data-brush]').forEach(b => b.onclick = () => { brush = +b.dataset.brush!; buildTools(); setTool(tool); });
  $('tools').querySelectorAll<HTMLButtonElement>('[data-dcat]').forEach(b => b.onclick = () => { decoCat = b.dataset.dcat!; decoSub = ''; decoQuery = ''; buildTools(); });
  $('tools').querySelectorAll<HTMLButtonElement>('[data-dsub]').forEach(b => b.onclick = () => { decoSub = b.dataset.dsub!; buildTools(); });
  const q = $('tools').querySelector<HTMLInputElement>('#dSearch');
  if (q) q.oninput = () => { decoQuery = q.value; const pos = q.selectionStart; buildTools(); const q2 = $('tools').querySelector<HTMLInputElement>('#dSearch')!; q2.focus(); q2.setSelectionRange(pos, pos); };
  const wm = $('tools').querySelector<HTMLInputElement>('#dWalk');
  if (wm) wm.onchange = () => { walkMode = wm.checked; if (tool.startsWith('u:') || tool.startsWith('w:')) tool = (walkMode ? 'w:' : 'u:') + tool.slice(2); buildTools(); };
  setTool(tool);
}
function setTool(t: string) {
  if (walkDraft != null && t !== tool) walkDraft = null;
  tool = t;
  $('tools').querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  cv.style.cursor = t === 'select' ? 'pointer' : 'crosshair';
  help(); draw();
}
function help() {
  const h = $('help');
  h.textContent = tool === 'select' ? 'Touchez un élément pour le régler, glissez pour le déplacer. Suppr : effacer.'
    : tool === 'erase' ? 'Touchez ou glissez pour effacer décor et lieux (le terrain reste).'
    : tool === 'spawn' ? 'Touchez la case où le héros arrive.'
    : tool.startsWith('t:h') ? 'Maintenez et glissez pour monter ou descendre le terrain. N\'oubliez pas un escalier pour accéder au plateau.'
    : tool.startsWith('t:') ? 'Maintenez et glissez pour peindre. Clic droit : effacer.'
    : tool.startsWith('w:') ? (walkDraft == null ? 'Touchez le point de départ du trajet.' : `Trajet : ${(data.deco[walkDraft] as Extract<WorldDeco, { t: 'walk' }>).pts.length} point(s). Touchez le suivant ; pour finir : « ✔ Terminer le trajet » (à droite) ou Entrée.`)
    : 'Touchez la carte pour poser. Avec ✋ vous pourrez le déplacer et le régler.';
}

function refreshProps() {
  const el = $('props');
  if (!sel) { el.innerHTML = '<p class="muted">Rien de choisi. Avec l\'outil ✋, touchez un élément pour le régler ou le déplacer.</p>'; return; }
  if (sel.k === 'spawn') { el.innerHTML = `<p>🚩 <b>Départ du héros</b> : case ${data.spawn.join(', ')}.</p>`; return; }
  let h = '';
  if (sel.k === 'obj') {
    const o = data.objs[sel.i]; if (!o) { sel = null; return refreshProps(); }
    const name = o.type === 'node' ? `Récolte : ${NODES[o.kind!]?.n}` : PLACES.find(p => p[0] === placeKey(o))?.[1] ?? o.type;
    h = `<p><b>${name}</b><br><span class="muted">case ${o.x}, ${o.y}</span></p>`;
    if (o.type === 'node') h += `<label>Ressource</label><select id="pKind">${Object.entries(NODES).map(([k, N]) => `<option value="${k}" ${k === o.kind ? 'selected' : ''}>${N.n}</option>`).join('')}</select>`;
    if (o.type === 'house') h += `<label>Modèle</label><select id="pKind">${'abcdef'.split('').map((k, i) => `<option value="${k}" ${k === o.kind ? 'selected' : ''}>Maison ${i + 1}</option>`).join('')}</select>`;
  } else {
    const d = data.deco[sel.i]; if (!d) { sel = null; return refreshProps(); }
    const kname = d.t === 'tree' ? 'Sapin' : nameOf(d.k);
    h = `<p><b>${kname}</b>${d.t === 'walk' ? ' (se promène)' : ''}</p>`;
    if (d.t === 'unit' || d.t === 'walk') h += `<label>Personnage</label><select id="pKind">${Object.keys(UNITS).filter(k => catItem(k) || UNIT_NAME[k]).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr')).map(k => `<option value="${k}" ${k === d.k ? 'selected' : ''}>${nameOf(k)}${catItem(k) ? ` · ${catItem(k)!.sub}` : ''}</option>`).join('')}</select>`;
    if (d.t === 'img') h += `<label>Objet</label><select id="pKind">${Object.keys(DECO).filter(k => catItem(k) || DECO_NAME[k]).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr')).map(k => `<option value="${k}" ${k === d.k ? 'selected' : ''}>${nameOf(k)}${catItem(k) ? ` · ${catItem(k)!.sub}` : ''}</option>`).join('')}</select>`;
    if (d.t !== 'walk') {
      const s = d.t === 'unit' ? d.s ?? UNITS[d.k]?.scale ?? 1 : d.s;
      h += `<label>Taille : <b id="pSv">${s.toFixed(2)}</b></label><input id="pS" type="range" min="0.2" max="2" step="0.05" value="${s}">`;
    }
    if (d.t === 'unit') h += `<div class="row"><label style="margin:0"><input id="pFlip" type="checkbox" ${d.flip ? 'checked' : ''}> Tourné vers la gauche</label></div>`;
    if (d.t === 'img' || d.t === 'tree') h += `<div class="row"><label style="margin:0"><input id="pSolid" type="checkbox" ${decoSolid(d) ? 'checked' : ''}> Bloque le passage</label></div><p class="muted">Les cases bloquées sont hachurées en rouge.</p>`;
    if (d.t === 'walk') {
      h += `<label>Vitesse : <b id="pSpv">${d.speed.toFixed(1)}</b> case/s</label><input id="pSp" type="range" min="0.3" max="3" step="0.1" value="${d.speed}">`;
      h += `<label>Pause à chaque bout : <b id="pPv">${(d.pause / 1000).toFixed(1)}</b> s</label><input id="pP" type="range" min="0" max="6000" step="100" value="${d.pause}">`;
      const drafting = walkDraft === sel.i;
      h += `<p class="muted">${drafting ? 'Touchez la carte pour ajouter les points suivants, puis « Terminer ».' : 'Glissez un point jaune pour le déplacer, ou le personnage pour tout déplacer.'}</p>
        <div class="row">${drafting ? '<button id="pDone" class="main">✔ Terminer le trajet</button>' : '<button id="pAdd">➕ Ajouter des points</button>'}</div>
        <div class="pts">${d.pts.map(([x, y], j) => `<span class="pt">${j + 1} · ${x.toFixed(1)}, ${y.toFixed(1)} ${d.pts.length > 1 ? `<button data-delpt="${j}" title="Enlever ce point">✕</button>` : ''}</span>`).join('')}</div>`;
    }
  }
  h += `<div class="row"><button id="pDel">🗑️ Supprimer</button>${sel.k === 'deco' ? '<button id="pDup">⧉ Dupliquer</button>' : ''}</div>`;
  el.innerHTML = h;
  const S = sel;
  const kind = document.getElementById('pKind') as HTMLSelectElement | null;
  if (kind) kind.onchange = () => { snapshot(); if (S.k === 'obj') data.objs[S.i].kind = kind.value; else (data.deco[(S as { i: number }).i] as { k: string }).k = kind.value; commit(); };
  const range = (id: string, set: (v: number) => void, out: string, fmt = (v: number) => v.toFixed(2)) => {
    const r = document.getElementById(id) as HTMLInputElement | null; if (!r) return;
    r.onpointerdown = () => snapshot();
    r.oninput = () => { set(+r.value); $(out).textContent = fmt(+r.value); saveLocal(); draw(); };
  };
  if (S.k === 'deco') {
    const d = data.deco[S.i];
    if (d.t !== 'walk') range('pS', v => { d.s = v; }, 'pSv');
    if (d.t === 'walk') { range('pSp', v => { d.speed = v; }, 'pSpv', v => v.toFixed(1)); range('pP', v => { d.pause = v; }, 'pPv', v => (v / 1000).toFixed(1)); }
    const solid = document.getElementById('pSolid') as HTMLInputElement | null;
    if (solid && (d.t === 'img' || d.t === 'tree')) solid.onchange = () => { snapshot(); d.solid = solid.checked; commit(); };
    const flip = document.getElementById('pFlip') as HTMLInputElement | null;
    if (flip && d.t === 'unit') flip.onchange = () => { snapshot(); d.flip = flip.checked; commit(); };
    const add = document.getElementById('pAdd'); if (add && d.t === 'walk') add.onclick = () => { tool = 'w:' + d.k; walkDraft = S.i; setTool(tool); walkDraft = S.i; help(); };
    const done = document.getElementById('pDone'); if (done && d.t === 'walk') done.onclick = () => { walkDraft = null; setTool('select'); sel = { k: 'deco', i: S.i }; commit(); };
    if (d.t === 'walk') $('props').querySelectorAll<HTMLButtonElement>('[data-delpt]').forEach(b => b.onclick = () => { snapshot(); d.pts.splice(+b.dataset.delpt!, 1); commit(); });
    const dup = document.getElementById('pDup');
    if (dup) dup.onclick = () => { snapshot(); const c = structuredClone(d); if (c.t === 'walk') c.pts = c.pts.map(([x, y]) => [x + 0.5, y + 0.5]); else { c.x += 0.5; c.y += 0.5; } data.deco.push(c); sel = { k: 'deco', i: data.deco.length - 1 }; commit(); };
  }
  $('pDel').onclick = () => { if (S.k === 'deco') delete (S as { pt?: number }).pt; delSel(); };
}

function refreshChecks() {
  const list = checkWorld(data);
  $('checks').innerHTML = list.length ? list.map(p => `<div class="${p.level}">${p.level === 'bloquant' ? '⛔' : '💡'} ${p.msg}</div>`).join('') : '<div class="ok">✅ Tout est bon : la carte est jouable.</div>';
  ($('test') as HTMLButtonElement).title = list.some(p => p.level === 'bloquant') ? 'Corrigez d\'abord les problèmes ⛔' : '';
}
function refreshButtons() { ($('undo') as HTMLButtonElement).disabled = !undo.length; ($('redo') as HTMLButtonElement).disabled = !redo.length; }

// ------------------------------------------------------------------ barre du haut

$('undo').onclick = doUndo; $('redo').onclick = doRedo;
$('zoomIn').onclick = () => zoom(1.2); $('zoomOut').onclick = () => zoom(1 / 1.2);
$('gridBtn').onclick = () => { showGrid = !showGrid; $('gridBtn').classList.toggle('on', showGrid); draw(); };
$('official').onclick = () => { if (!confirm('Recharger la carte officielle ? Vos modifications non téléchargées seront remplacées (Annuler reste possible).')) return; snapshot(); data = structuredClone(MONDE1 as unknown as WorldData); sel = null; commit(); };
$('download').onclick = () => {
  const blob = new Blob([serialize(data)], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'monde1.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Fichier monde1.json téléchargé.');
};
$('import').onclick = () => $<HTMLInputElement>('file').click();
$<HTMLInputElement>('file').onchange = async () => {
  const f = $<HTMLInputElement>('file').files?.[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text()) as WorldData;
    if (!Array.isArray(d.rows) || !Array.isArray(d.objs)) throw new Error();
    d.deco ??= []; snapshot(); data = d; sel = null; resize(); commit(); toast(`Carte « ${f.name} » importée.`);
  } catch { toast('Ce fichier n\'est pas une carte valide.'); }
  $<HTMLInputElement>('file').value = '';
};
$('test').onclick = () => {
  const bad = checkWorld(data).filter(p => p.level === 'bloquant');
  if (bad.length) { toast('Impossible de tester : ' + bad[0].msg); return; }
  localStorage.setItem('tour_map1', JSON.stringify(data));
  window.open('./', 'tour-jeu');
  toast('Carte envoyée au jeu (dans ce navigateur). Rechargez l\'onglet du jeu s\'il était déjà ouvert.');
};
$('reset').onclick = () => { localStorage.removeItem('tour_map1'); toast('Le jeu utilise de nouveau la carte officielle (rechargez son onglet).'); };

/** Même mise en forme que src/data/monde1.json : une ligne par rangée, lieu ou décor. */
function serialize(d: WorldData) {
  const one = (x: unknown) => JSON.stringify(x).replace(/,"/g, ', "').replace(/":/g, '": ');
  return `{\n "version": 1,\n "name": ${JSON.stringify(d.name ?? "Terres d'Ombrebois")},\n "size": ${d.size},\n "spawn": ${JSON.stringify(d.spawn)},\n "rows": [\n${d.rows.map(r => '  ' + JSON.stringify(r)).join(',\n')}\n ],\n${d.height?.some(r => /[1-9]/.test(r)) ? ` "height": [\n${d.height.map(r => '  ' + JSON.stringify(r)).join(',\n')}\n ],\n` : ''} "objs": [\n${d.objs.map(o => '  ' + one(o)).join(',\n')}\n ],\n "deco": [\n${d.deco.map(o => '  ' + one(o)).join(',\n')}\n ]\n}\n`;
}

// ------------------------------------------------------------------ démarrage

loadPrivate().then(() => { buildTools(); resize(); refreshChecks(); refreshProps(); refreshButtons(); });
if (window.innerWidth < 900) CS = Math.max(18, Math.floor((window.innerWidth - 40) / 22));
buildTools(); resize(); refreshChecks(); refreshButtons();
