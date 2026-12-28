// Grille, déplacements, recherche de chemin et ligne de vue.
import { KINDS } from '../data/kinds.generated';
import type { Board, Cell, Entity } from './types';

export const DIRS: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const manh = (a: number, b: number, c: number, d: number) => Math.abs(a - c) + Math.abs(b - d);
export const key = (b: Board, x: number, y: number) => y * b.cols + x;

export function cell(b: Board, x: number, y: number): Cell | null {
  return x >= 0 && y >= 0 && x < b.cols && y < b.rows ? b.grid[y][x] : null;
}
export function walkable(b: Board, x: number, y: number) {
  const c = cell(b, x, y);
  return !!c && c.obj == null && !c.block && (c.t === 'g' || c.t === 'm' || c.t === 'p' || c.t === 'd' || c.t === 's' || c.t === 'b') && !cliffAt(b, x, y);
}

// ---- relief (carte du monde) : hauteur `h` par case (0 si absente), falaises et escaliers
export const heightAt = (b: Board, x: number, y: number) => (cell(b, x, y)?.h as number | undefined) ?? 0;
/** Pied de falaise : la case juste au nord est plus haute (sauf escalier). On n'y marche pas. */
export function cliffAt(b: Board, x: number, y: number) {
  const c = cell(b, x, y);
  return !!c && c.t !== 's' && heightAt(b, x, y - 1) > heightAt(b, x, y) && !!cell(b, x, y - 1);
}
/** Peut-on passer d'une case à sa voisine ? Même hauteur, ou par un escalier vers la case juste au nord (une hauteur de plus). */
export function canStep(b: Board, x: number, y: number, nx: number, ny: number) {
  const ha = heightAt(b, x, y), hb = heightAt(b, nx, ny);
  if (ha === hb) return true;
  if (Math.abs(ha - hb) !== 1) return false;
  const [lx, ly] = ha < hb ? [x, y] : [nx, ny], [hx, hy] = ha < hb ? [nx, ny] : [x, y];
  return cell(b, lx, ly)?.t === 's' && hx === lx && hy === ly - 1;
}
export function blocksLos(b: Board, x: number, y: number) {
  const c = cell(b, x, y); if (c && (c.t === 'r' || c.t === 't')) return true;
  // une barricade arrête aussi les tirs
  for (const e of b.ents) if (e.alive && e.x === x && e.y === y && e.kind === 'barricade') return true;
  return false;
}
export function entAt(b: Board, x: number, y: number): Entity | null {
  for (const e of b.ents) if (e.alive && e.x === x && e.y === y) return e;
  return null;
}
export const free = (b: Board, x: number, y: number) => walkable(b, x, y) && !entAt(b, x, y);

/** Un héros collé à une sangsue paie 1 ⚡ de plus par case. */
export function leeched(b: Board, e: Entity) {
  return e.team === 'hero' && b.ents.some(m => m.alive && KINDS[m.kind]?.leech && manh(m.x, m.y, e.x, e.y) === 1);
}
/** Coût d'une case : la boue coûte 2 (sauf objet « mudproof »), +1 si une sangsue est collée. */
export function moveCost(b: Board, e: Entity, x: number, y: number, lch: boolean) {
  const c = cell(b, x, y);
  let k = c && c.t === 'm' && !e.mudproof ? 2 : 1;
  if (lch) k++;
  return k;
}

export interface Reach { dist: Map<number, number>; par: Map<number, number> }

/** Parcours depuis (sx, sy) jusqu'à `max` : BFS, ou Dijkstra si un coût par case est donné. */
export function bfs(b: Board, sx: number, sy: number, max: number,
  pass: (x: number, y: number) => boolean, cost?: (x: number, y: number) => number): Reach {
  const K = (x: number, y: number) => key(b, x, y);
  const dist = new Map<number, number>(), par = new Map<number, number>();
  dist.set(K(sx, sy), 0);
  if (cost) {
    const open: [number, number, number][] = [[0, sx, sy]];
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [d, x, y] = open.splice(bi, 1)[0];
      if (d > dist.get(K(x, y))!) continue;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy, nk = K(nx, ny);
        if (nx < 0 || ny < 0 || nx >= b.cols || ny >= b.rows || !pass(nx, ny) || !canStep(b, x, y, nx, ny)) continue;
        const nd = d + cost(nx, ny);
        if (nd > max || (dist.has(nk) && dist.get(nk)! <= nd)) continue;
        dist.set(nk, nd); par.set(nk, K(x, y)); open.push([nd, nx, ny]);
      }
    }
    return { dist, par };
  }
  const q: [number, number][] = [[sx, sy]];
  for (let qi = 0; qi < q.length; qi++) {
    const [x, y] = q[qi], d = dist.get(K(x, y))!;
    if (d >= max) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, nk = K(nx, ny);
      if (nx < 0 || ny < 0 || nx >= b.cols || ny >= b.rows || dist.has(nk) || !pass(nx, ny) || !canStep(b, x, y, nx, ny)) continue;
      dist.set(nk, d + 1); par.set(nk, K(x, y)); q.push([nx, ny]);
    }
  }
  return { dist, par };
}

/** Chemin (sans la case de départ) vers (tx, ty), ou null si hors d'atteinte. */
export function pathTo(b: Board, res: Reach, tx: number, ty: number): [number, number][] | null {
  let k = key(b, tx, ty);
  if (!res.dist.has(k)) return null;
  const p: [number, number][] = [];
  while (res.par.has(k)) { p.unshift([k % b.cols, (k / b.cols) | 0]); k = res.par.get(k)!; }
  return p;
}

/** Points de mouvement disponibles (0 si enraciné ou immobile). */
export const apOf = (e: Entity) => (e.pool ? e.en : e.pa);
export const mpOf = (e: Entity) => (e.rooted || e.anchored ? 0 : e.pool ? e.en : e.pm);

/** Cases atteignables par `e` avec son énergie. */
export function reachOf(b: Board, e: Entity, max = mpOf(e)) {
  const l = leeched(b, e);
  return bfs(b, e.x, e.y, max, (x, y) => free(b, x, y), (x, y) => moveCost(b, e, x, y, l));
}
export function pathCost(b: Board, e: Entity, path: [number, number][]) {
  const l = leeched(b, e);
  return path.reduce((s, [x, y]) => s + moveCost(b, e, x, y, l), 0);
}

/** Ligne de vue : ni rocher, ni arbre, ni combattant (sauf `ign`) entre les deux cases. */
export function los(b: Board, x0: number, y0: number, x1: number, y1: number, ign?: Entity | null) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy)) * 4;
  for (let i = 1; i < n; i++) {
    const t = i / n, fx = x0 + dx * t, fy = y0 + dy * t;
    // pile sur un coin entre quatre cases (diagonale) : la vue passe toujours
    if (Math.abs(fx - Math.floor(fx) - 0.5) < 1e-9 && Math.abs(fy - Math.floor(fy) - 0.5) < 1e-9) continue;
    const cx = Math.round(fx + 1e-3), cy = Math.round(fy + 1e-3);
    if ((cx === x0 && cy === y0) || (cx === x1 && cy === y1)) continue;
    if (blocksLos(b, cx, cy)) return false;
    const o = entAt(b, cx, cy);
    if (o && o !== ign) return false;
  }
  return true;
}
