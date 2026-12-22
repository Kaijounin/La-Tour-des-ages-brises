// Carte du monde extérieur (étage 1, Terres d'Ombrebois) : toujours la même, graine fixe.
// Forêt au nord-est, marais au sud-est, prairie à l'ouest, hameau à gauche du centre.
import { WORLD_SIZE } from '../data/constants';
import { bfs, cell, DIRS, key, manh, walkable, type Reach } from './grid';
import { Rng } from './rng';
import type { Board, Cell, Terrain } from './types';

export type WorldObjType = 'alch' | 'barracks' | 'smith' | 'chest' | 'board' | 'portal' | 'rift' | 'node' | 'dummy' | 'pigeon' | 'locked' | 'house';
export interface WorldObj { idx: number; type: WorldObjType; x: number; y: number; dg?: string; kind?: string; id?: string; fl?: number; icon?: string; n?: string }
export interface World { board: Board; objs: WorldObj[]; spawn: { x: number; y: number } }

/** Carte de l'étage `floor` (1 : Terres d'Ombrebois, 2 : Néo-Ombre). */
export function genWorld(floor = 1): World {
  if (floor === 2) return genWorld2();
  const n = WORLD_SIZE, r = new Rng(424242);
  const grid: Cell[][] = [];
  for (let y = 0; y < n; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < n; x++) row.push({ t: 'g', v: r.next(), obj: null });
    grid.push(row);
  }
  const board: Board = { cols: n, rows: n, grid, ents: [] };
  const C = (x: number, y: number) => cell(board, x, y);
  const set = (x: number, y: number, t: Terrain) => { const c = C(x, y); if (c) c.t = t; };
  const blob = (t: Terrain, cx: number, cy: number, rad: number, p = 0.85) => {
    for (let y = cy - rad; y <= cy + rad; y++) for (let x = cx - rad; x <= cx + rad; x++)
      if (C(x, y) && manh(x, y, cx, cy) <= rad && r.next() < p) set(x, y, t);
  };
  for (let i = 0; i < 26; i++) set(r.int(12, 21), r.int(0, 8), 't');
  for (let i = 0; i < 6; i++) set(r.int(11, 21), r.int(0, 9), 'r');
  blob('m', 16, 16, 3, 0.7); blob('m', 13, 19, 2, 0.7); blob('w', 18, 18, 1, 1); blob('w', 14, 15, 1, 0.8);
  for (let i = 0; i < 9; i++) { const c = C(r.int(12, 21), r.int(12, 21)); if (c && c.t !== 'w') { c.t = 't'; c.dead = true; } }
  blob('w', 10, 11, 1, 1);
  for (let i = 0; i < 7; i++) {
    const x = r.int(0, 8), y = r.int(0, 21), c = C(x, y);
    if (c && !(x >= 3 && x <= 9 && y >= 8 && y <= 14)) c.t = r.next() < 0.5 ? 'r' : 't';
  }
  // chemins de terre
  const path = (pts: [number, number][]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      let [x, y] = pts[i]; const [tx, ty] = pts[i + 1];
      while (x !== tx || y !== ty) {
        const c = C(x, y); if (c) { c.t = 'd'; c.dead = false; }
        if (x !== tx) x += Math.sign(tx - x); else y += Math.sign(ty - y);
      }
      set(tx, ty, 'd');
    }
  };
  // une seule route : le village, puis la Forêt (juste à côté), on descend vers le Marais, et la Faille au bout
  path([[6, 12], [12, 12], [12, 9]]);
  path([[12, 12], [12, 17], [19, 17], [19, 20]]);
  path([[6, 12], [6, 16], [3, 16]]);
  // hameau dégagé, et son quartier d'habitation au nord (rue principale et rue de traverse)
  for (let y = 8; y <= 15; y++) for (let x = 3; x <= 9; x++) { const c = C(x, y)!; if (c.t !== 'd') c.t = 'g'; }
  for (let y = 0; y <= 7; y++) for (let x = 0; x <= 10; x++) { const c = C(x, y)!; if (c.t === 't' || c.t === 'r') c.t = 'g'; }
  path([[6, 12], [6, 2]]); path([[1, 5], [10, 5]]);
  const objs: WorldObj[] = [];
  const place = (o: Omit<WorldObj, 'idx'>) => {
    const c = C(o.x, o.y); if (!c) return;
    if ((c.t === 'w' && o.kind !== 'eau') || c.t === 't' || c.t === 'r') c.t = 'g';   // les sources restent dans l'eau
    const w = { ...o, idx: objs.length }; c.obj = w.idx; objs.push(w);
  };
  place({ type: 'alch', x: 5, y: 9 }); place({ type: 'pigeon', x: 8, y: 14 }); place({ type: 'dummy', x: 3, y: 11 });
  place({ type: 'barracks', x: 7, y: 9 }); place({ type: 'smith', x: 3, y: 9 }); place({ type: 'chest', x: 8, y: 10 }); place({ type: 'board', x: 4, y: 13 });
  // maisons des villageois (décor, on ne peut pas y entrer)
  ([[4, 6, 'a'], [8, 6, 'b'], [4, 3, 'c'], [8, 3, 'd'], [2, 6, 'e'], [1, 3, 'f']] as [number, number, string][])
    .forEach(([x, y, k]) => place({ type: 'house', kind: k, x, y }));
  place({ type: 'portal', dg: 'foret', x: 12, y: 8 }); place({ type: 'portal', dg: 'marais', x: 16, y: 18 }); place({ type: 'rift', x: 20, y: 20, fl: 1 });
  const spots: [string, number, number][] = [['herbe', 9, 20], ['herbe', 3, 19], ['herbe', 7, 18], ['herbe', 1, 10], ['fleur', 1, 17], ['fleur', 5, 20], ['fleur', 4, 21],
    ['bois', 14, 3], ['bois', 19, 7], ['bois', 13, 7], ['bois', 20, 1], ['champi', 15, 1], ['champi', 15, 19], ['champi', 20, 14], ['champi', 12, 20], ['eau', 10, 10], ['eau', 18, 18], ['eau', 14, 15]];
  spots.forEach(([k, x, y], i) => place({ type: 'node', kind: k, x, y, id: 'n' + i }));
  return { board, objs, spawn: { x: 6, y: 12 } };
}

/** Étage 2 : Néo-Ombre, une ville au néon. Les donjons de cet étage arrivent plus tard. */
function genWorld2(): World {
  const n = WORLD_SIZE, r = new Rng(777);
  const grid: Cell[][] = [];
  for (let y = 0; y < n; y++) { const row: Cell[] = []; for (let x = 0; x < n; x++) row.push({ t: 'g', v: r.next(), obj: null }); grid.push(row); }
  const board: Board = { cols: n, rows: n, grid, ents: [] };
  const C = (x: number, y: number) => cell(board, x, y);
  for (let i = 0; i < 44; i++) { const x = r.int(0, 21), y = r.int(0, 21); if (C(x, y) && !(x >= 2 && x <= 10 && y >= 7 && y <= 16)) C(x, y)!.t = 't'; }
  for (let i = 0; i < 8; i++) { const c = C(r.int(11, 21), r.int(0, 21)); if (c) c.t = 'r'; }
  for (let x = 0; x < n; x++) C(x, 5)!.t = x !== 6 && x !== 12 && x !== 17 ? 'w' : 'd';
  for (let y = 14; y < n; y++) if (y !== 17) C(14, y)!.t = 'w';
  const path = (pts: [number, number][]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      let [x, y] = pts[i]; const [tx, ty] = pts[i + 1];
      while (x !== tx || y !== ty) { const c = C(x, y); if (c) c.t = 'd'; if (x !== tx) x += Math.sign(tx - x); else y += Math.sign(ty - y); }
      const c = C(tx, ty); if (c) c.t = 'd';
    }
  };
  path([[6, 12], [12, 12], [12, 3], [17, 3]]); path([[12, 12], [12, 17], [17, 17]]); path([[12, 10], [20, 10]]); path([[6, 12], [6, 3]]);
  for (let y = 8; y <= 15; y++) for (let x = 3; x <= 9; x++) { const c = C(x, y)!; if (c.t !== 'd') c.t = 'g'; }
  const objs: WorldObj[] = [];
  const place = (o: Omit<WorldObj, 'idx'>) => { const c = C(o.x, o.y); if (!c) return; if (c.t !== 'd') c.t = 'g'; const w = { ...o, idx: objs.length }; c.obj = w.idx; objs.push(w); };
  place({ type: 'alch', x: 5, y: 9 }); place({ type: 'pigeon', x: 8, y: 14 }); place({ type: 'chest', x: 8, y: 10 }); place({ type: 'board', x: 4, y: 13 });
  place({ type: 'locked', x: 17, y: 2, icon: '🏢', n: 'Tour Ombretech' }); place({ type: 'locked', x: 18, y: 17, icon: '🕳️', n: 'Égouts de la ville basse' });
  place({ type: 'barracks', x: 7, y: 9 }); place({ type: 'smith', x: 3, y: 9 });
  place({ type: 'rift', x: 20, y: 10, fl: 2 });
  ([['eau', 10, 8], ['bois', 15, 8], ['champi', 2, 18], ['fleur', 9, 19], ['herbe', 19, 13], ['eau', 1, 9]] as [string, number, number][])
    .forEach(([k, x, y], i) => { if (C(x, y)) place({ type: 'node', kind: k, x, y, id: 'f2n' + i }); });
  return { board, objs, spawn: { x: 6, y: 12 } };
}

/**
 * Progression linéaire de l'étage 1 : la Forêt d'abord, le Marais une fois le premier boss
 * de la Forêt vaincu (salle 5), la Faille une fois celui du Marais vaincu.
 * Renvoie la raison du blocage, ou null si l'endroit est ouvert.
 */
export function lockedReason(best: Record<string, number>, asc: Record<number, boolean>, o: WorldObj): string | null {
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
    if (x === fromX && y === fromY) return { x, y, path: [] };
    const d = r.dist.get(key(w.board, x, y));
    if (d != null && d < bd) { bd = d; best = { x, y, path: worldPath(w, r, x, y)! }; }
  }
  return best;
}
