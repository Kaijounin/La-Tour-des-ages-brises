// Carte du monde extérieur (étage 1, Terres d'Ombrebois) : toujours la même, graine fixe.
// Forêt au nord-est, marais au sud-est, prairie à l'ouest, hameau à gauche du centre.
import { bfs, canStep, cell, DIRS, key, walkable, type Reach } from './grid';
import { Rng } from './rng';
import MONDE1 from '../data/monde1.json';
import { buildCity } from './city';
import type { Board, Cell, Terrain } from './types';

export type WorldObjType = 'alch' | 'barracks' | 'smith' | 'chest' | 'board' | 'altar' | 'portal' | 'rift' | 'node' | 'dummy' | 'pigeon' | 'locked' | 'house' | 'recruit';
export interface WorldObj { idx: number; type: WorldObjType; x: number; y: number; dg?: string; kind?: string; id?: string; fl?: number; icon?: string; n?: string; /** Recrue qui attend devant sa maison. */ rid?: string; /** Recrue engagée : elle a quitté sa place. */ gone?: boolean }
export interface World { board: Board; objs: WorldObj[]; spawn: { x: number; y: number } }

/** Décor de la carte (vue de dessus) : personnage immobile, image, arbre, ou personnage qui fait des allers-retours. */
export type WorldDeco =
  | { t: 'unit'; k: string; x: number; y: number; flip?: boolean; s?: number }
  | { t: 'img'; k: string; x: number; y: number; s: number; solid?: boolean }
  | { t: 'tree'; x: number; y: number; s: number; solid?: boolean }
  | { t: 'walk'; k: string; pts: [number, number][]; speed: number; pause: number };
/** Carte de l'étage 1 telle que l'éditeur l'écrit (src/data/monde1.json). Terrain : une lettre par case. */
export interface WorldData {
  version: number; name?: string; size: number; spawn: [number, number];
  /** g herbe · d chemin · w eau · m marais · p flaque de poison · t arbre · X arbre mort · r rocher · s escalier · b pont */
  rows: string[];
  /** Relief (facultatif) : un chiffre par case, 0 = sol, 1 et 2 = plateaux. Falaise sous chaque bord sud ; on monte par un escalier. */
  height?: string[];
  objs: { type: WorldObjType; x: number; y: number; dg?: string; kind?: string; id?: string; fl?: number }[];
  deco: WorldDeco[];
}
export const TERRAIN_CHARS = 'gdwmptXrsb';

/** Décors qui bloquent le passage sans qu'on le demande (barrières, enclos…). */
export const SOLID_DECO = ['fence'];
/** Grands décors à barrières : tracé des rails et des ouvertures (portillons) dans l'image, en pixels à l'échelle 1.
 *  Seules les cases traversées par un rail bloquent ; une case touchée par une ouverture reste libre. */
const DECO_SHAPES: Record<string, { w: number; h: number; rails: number[][]; gates: number[][] }> = {
  fence: { w: 256, h: 192, rails: [[32, 33, 224, 33], [30, 33, 30, 165], [222, 33, 222, 165], [32, 162, 100, 162], [150, 162, 224, 162]], gates: [[100, 162, 150, 162]] }
};
export const decoSolid = (d: WorldDeco) => (d.t === 'img' || d.t === 'tree') && (d.solid ?? (d.t === 'img' && SOLID_DECO.includes(d.k)));
/** Cases bloquées par un décor solide. L'image est centrée sur x, posée 18 px sous le centre de la case de y. */
export function decoCells(d: WorldDeco, size: number): [number, number][] {
  if (d.t !== 'img' && d.t !== 'tree') return [];
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size;
  const sh = d.t === 'img' ? DECO_SHAPES[d.k] : undefined;
  if (!sh) { const x = Math.round(d.x), y = Math.round(d.y); return ok(x, y) ? [[x, y]] : []; }
  const bottom = d.y + 18 / 64, X = (px: number) => d.x + ((px - sh.w / 2) * d.s) / 64, Y = (py: number) => bottom - ((sh.h - py) * d.s) / 64;
  const t = (10 * d.s) / 64, inner = 0.3;   // épaisseur d'un rail ; on ne compte que le cœur de la case (±0,3)
  const touched = (segs: number[][]) => {
    const set = new Set<string>();
    for (const [x1, y1, x2, y2] of segs) {
      const x0 = Math.min(X(x1), X(x2)) - t, x3 = Math.max(X(x1), X(x2)) + t, y0 = Math.min(Y(y1), Y(y2)) - t, y3 = Math.max(Y(y1), Y(y2)) + t;
      for (let cy = Math.floor(y0); cy <= Math.ceil(y3); cy++)
        for (let cx = Math.floor(x0); cx <= Math.ceil(x3); cx++)
          if (x0 <= cx + inner && x3 >= cx - inner && y0 <= cy + inner && y3 >= cy - inner) set.add(cx + ',' + cy);
    }
    return set;
  };
  const gates = touched(sh.gates), out: [number, number][] = [];
  for (const k of touched(sh.rails)) { if (gates.has(k)) continue; const [x, y] = k.split(',').map(Number); if (ok(x, y)) out.push([x, y]); }
  return out;
}
let customWorld: WorldData | null = null;
/** Remplace la carte de l'étage 1 (carte d'essai venue de l'éditeur), ou revient à l'officielle avec null. */
export function setWorldData(d: WorldData | null) { customWorld = d; }
export const worldData = (): WorldData => customWorld ?? (MONDE1 as unknown as WorldData);
export const customWorldActive = () => customWorld != null;

/** Construit une carte à partir de ses données (graine fixe pour les nuances du sol). */
/** Grands bâtiments du hameau : ils occupent 2 cases côte à côte (la case du lieu et celle de droite), image centrée sur les deux. */
export const WIDE_PLACES = new Set(['house', 'barracks', 'alch', 'smith', 'altar', 'dummy', 'board']);
export const objWidth = (o: { type: string }) => (WIDE_PLACES.has(o.type) ? 2 : 1);
/** Cases occupées par un objet de la carte. */
export const objCells = (o: { type: string; x: number; y: number }): [number, number][] => Array.from({ length: objWidth(o) }, (_, i) => [o.x + i, o.y]);

export function buildWorld(d: WorldData): World {
  const n = d.size, r = new Rng(424242);
  const grid: Cell[][] = [];
  for (let y = 0; y < n; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < n; x++) {
      const ch = d.rows[y]?.[x] ?? 'g', v = r.next();
      const h = +(d.height?.[y]?.[x] ?? 0) || 0;
      row.push({ t: (ch === 'X' ? 't' : TERRAIN_CHARS.includes(ch) ? ch : 'g') as Terrain, v, obj: null, ...(ch === 'X' ? { dead: true } : {}), ...(h ? { h } : {}) });
    }
    grid.push(row);
  }
  const board: Board = { cols: n, rows: n, grid, ents: [] };
  const objs: WorldObj[] = [];
  let nodeN = 0;
  for (const o of d.objs) {
    const c = cell(board, o.x, o.y); if (!c || c.obj != null) continue;
    const w: WorldObj = { ...o, idx: objs.length };
    if (o.type === 'node' && !w.id) w.id = 'e' + nodeN;
    if (o.type === 'node') nodeN++;
    c.obj = w.idx; objs.push(w);
  }
  // seconde case des grands bâtiments : bloquée, et on y touche le bâtiment pour y aller
  for (const o of objs) for (const [x, y] of objCells(o).slice(1)) { const c = cell(board, x, y); if (c && c.obj == null) { c.block = true; c.bo = o.idx; } }
  // décors solides (barrières…) : leurs cases ne se traversent pas
  for (const it of d.deco ?? []) if (decoSolid(it)) for (const [x, y] of decoCells(it, n)) grid[y][x].block = true;
  return { board, objs, spawn: { x: d.spawn[0], y: d.spawn[1] } };
}

/** Problèmes d'une carte : « bloquant » empêche de jouer avec, « conseil » est juste signalé. */
export function checkWorld(d: WorldData): { level: 'bloquant' | 'conseil'; msg: string }[] {
  const out: { level: 'bloquant' | 'conseil'; msg: string }[] = [];
  const bad = (msg: string) => out.push({ level: 'bloquant', msg }), tip = (msg: string) => out.push({ level: 'conseil', msg });
  if (!d || !Array.isArray(d.rows) || !Array.isArray(d.objs) || d.rows.length !== d.size || d.rows.some(r => r.length !== d.size)) { bad('Fichier de carte illisible.'); return out; }
  const w = buildWorld(d), sp = cell(w.board, d.spawn[0], d.spawn[1]);
  if (!sp || !walkable(w.board, d.spawn[0], d.spawn[1])) bad('Le point de départ doit être sur une case où l\'on peut marcher (herbe, chemin, marais), sans objet.');
  const need: [WorldObjType, string, string?][] = [['alch', "l'Alchimiste"], ['smith', "l'Armurerie"], ['chest', 'le Coffre'], ['board', 'le Tableau des exploits'], ['altar', "l'Autel des Échos"],
    ['dummy', 'le Mannequin'], ['pigeon', 'le Pigeonnier'], ['portal', 'le portail de la Forêt', 'foret'], ['portal', 'le portail du Marais', 'marais'], ['portal', 'l\'entrée de la Grotte du Minotaure', 'grotte'], ['rift', 'la Faille']];
  for (const [t, name, dg] of need) {
    const n = d.objs.filter(o => o.type === t && (!dg || o.dg === dg)).length;
    if (n === 0) bad(`Il manque ${name}.`); else if (n > 1) tip(`${name[0].toUpperCase() + name.slice(1)} est placé ${n} fois : seul le premier compte vraiment.`);
  }
  const seen = new Set<string>();
  for (const o of d.objs) for (const [x, y] of objCells(o)) {
    const k = x + ',' + y;
    if (x >= d.size) bad(`${o.type === 'house' ? 'Maison' : 'Lieu'} en ${o.x},${o.y} : sa deuxième case sort de la carte.`);
    else if (seen.has(k)) bad(`Deux objets sur la même case (${k}) : les grands bâtiments prennent aussi la case à leur droite.`);
    seen.add(k);
  }
  if (sp && walkable(w.board, d.spawn[0], d.spawn[1]))
    for (const o of w.objs) if (!approach(w, w.spawn.x, w.spawn.y, o)) (o.type === 'house' ? tip : bad)(`${o.type === 'node' ? 'Récolte' : o.type === 'house' ? 'Maison' : 'Lieu'} en ${o.x},${o.y} : impossible d'y accéder depuis le départ.`);
  for (let y = 0; y < d.size; y++) for (let x = 0; x < d.size; x++)
    if (d.rows[y][x] === 's' && !(+(d.height?.[y - 1]?.[x] ?? 0) === +(d.height?.[y]?.[x] ?? 0) + 1)) tip(`Escalier en ${x},${y} : il doit être juste au sud d'un plateau d'une hauteur de plus (sinon il ne mène nulle part).`);
  if (!d.objs.some(o => o.type === 'node')) tip('Aucun point de récolte : on ne pourra rien fabriquer chez l\'Alchimiste.');
  return out;
}

/**
 * Recrues de l'étage 1 : chacune attend devant une maison du hameau (maisons prises dans l'ordre de leur modèle ; une maison sans place libre est sautée),
 * sur la première case libre au pied de la maison. On les touche pour les recruter.
 */
export function placeRecruits(w: World, rids: string[]) {
  // en ville (pas de maisons) : devant le Bureau des recrues, puis l'Alchimiste et l'Armurerie
  let houses = w.objs.filter(o => o.type === 'house').sort((a, b) => (a.kind ?? '').localeCompare(b.kind ?? ''));
  if (!houses.length) houses = (['barracks', 'alch', 'smith'] as WorldObjType[]).flatMap(t => w.objs.filter(o => o.type === t));
  let hi = 0;
  for (const rid of rids) while (hi < houses.length && !placeAt(rid, houses[hi++]));
  function placeAt(rid: string, h: WorldObj): boolean {
    // jamais sur un chemin ou un escalier, et sans couper l'accès à quoi que ce soit
    const near: [number, number][] = [[h.x, h.y + 1], [h.x + 1, h.y + 1], [h.x - 1, h.y], [h.x + 2, h.y], [h.x - 1, h.y + 1], [h.x + 2, h.y + 1], [h.x, h.y - 1], [h.x + 1, h.y - 1]];
    if (h.type !== 'house') near.push([h.x - 1, h.y + 2], [h.x + 2, h.y + 2], [h.x, h.y + 2], [h.x - 2, h.y + 1], [h.x + 3, h.y + 1], [h.x - 2, h.y], [h.x + 3, h.y]);
    for (const [x, y] of near) {
      const c = cell(w.board, x, y);
      if (!c || c.obj != null || c.t === 'd' || c.t === 's' || !walkable(w.board, x, y) || (x === w.spawn.x && y === w.spawn.y)) continue;
      // pas juste sous un lieu : son écriteau et celui de la recrue se chevaucheraient
      if (w.objs.some(q => q.type !== 'node' && q.type !== 'house' && q.type !== 'recruit' && (q.y === y - 1 || q.y === y - 2) && objCells(q).some(([qx]) => Math.abs(qx - x) <= 1))) continue;
      const o: WorldObj = { idx: w.objs.length, type: 'recruit', x, y, rid };
      w.objs.push(o); c.obj = o.idx;
      if (w.objs.every(q => q.type === 'node' || q.type === 'house' || approach(w, w.spawn.x, w.spawn.y, q))) return true;
      w.objs.pop(); c.obj = null;
    }
    return false;   // pas de place devant cette maison : la recrue va à la suivante
  }
}

/** Carte de l'étage `floor` (1 : Terres d'Ombrebois, lue dans monde1.json ou l'éditeur ; 2 : Hautefaille, voir city.ts). */
export function genWorld(floor = 1): World {
  if (floor === 2) return buildCity();
  return buildWorld(worldData());
}
/**
 * Progression linéaire de l'étage 1 : la Forêt d'abord, le Marais une fois le premier boss
 * de la Forêt vaincu (salle 5), la Faille une fois celui du Marais vaincu.
 * Renvoie la raison du blocage, ou null si l'endroit est ouvert.
 */
export function lockedReason(best: Record<string, number>, asc: Record<number, boolean>, o: WorldObj): string | null {
  // étage 2 : la Tour Ombretech s'ouvre quand le Dragon du Musée est battu
  if (o.type === 'portal' && o.dg === 'ombretech' && (best.musee ?? 0) < 10 && (best.ombretech ?? 0) === 0) return "Battez d'abord le Dragon de la Rotonde (salle 10) du Musée d'Histoire.";
  // étage 1 : la Grotte du Minotaure (Île aux Naufrageurs) s'ouvre quand la Tortue géante du Marais est battue
  if (o.type === 'portal' && o.dg === 'grotte' && (best.marais ?? 0) < 10 && (best.grotte ?? 0) === 0) return "Battez d'abord la Tortue géante (salle 10) du Marais Putride.";
  if (asc[1]) return null;                       // déjà passé par la Faille : tout reste ouvert
  if (o.type === 'portal' && o.dg === 'marais' && (best.foret ?? 0) < 5 && (best.marais ?? 0) === 0) return 'Battez d\'abord le Golem ancien (salle 5) de la Forêt d\'Ombrebois.';
  if (o.type === 'rift' && o.fl === 1 && (best.marais ?? 0) < 5) return 'Battez d\'abord le Troll des marais (salle 5) du Marais Putride.';
  return null;
}

/** Toutes les cases atteignables depuis (x, y), sans limite de distance. */
export const worldReach = (w: World, x: number, y: number): Reach => bfs(w.board, x, y, 999, (a, b) => walkable(w.board, a, b));

/** Chemin vers une case libre (sans la case de départ), ou null. */
export function worldPath(w: World, r: Reach, tx: number, ty: number): [number, number][] | null {
  let k = key(w.board, tx, ty);
  if (!r.dist.has(k)) return null;
  const out: [number, number][] = [];
  while (r.par.has(k)) { out.unshift([k % w.board.cols, (k / w.board.cols) | 0]); k = r.par.get(k)!; }
  return out;
}

/** Case libre au contact d'un objet, la plus proche du joueur (ou la sienne s'il y est déjà). */
export function approach(w: World, fromX: number, fromY: number, o: WorldObj): { x: number; y: number; path: [number, number][] } | null {
  const r = worldReach(w, fromX, fromY);
  let best: { x: number; y: number; path: [number, number][] } | null = null, bd = Infinity;
  for (const [dx, dy] of DIRS) {
    const x = o.x + dx, y = o.y + dy;
    if (!canStep(w.board, x, y, o.x, o.y)) continue;   // pas d'action par-dessus une falaise
    if (x === fromX && y === fromY) return { x, y, path: [] };
    const d = r.dist.get(key(w.board, x, y));
    if (d != null && d < bd) { bd = d; best = { x, y, path: worldPath(w, r, x, y)! }; }
  }
  return best;
}
