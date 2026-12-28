// Génération d'une salle de donjon : carte, placement de l'équipe, monstres et ordre de jeu.
// Même enchaînement de tirages que le prototype (genMap puis startWave).
import { ARENAS, DUNGEONS, grotteComp, KINDS } from '../data';
import { makeEntity, type EntityFactory } from './entity';
import { bfs, cell, DIRS, free, manh, walkable } from './grid';
import type { Rng } from './rng';
import type { Board, Cell, Entity } from './types';

export const ROOM_SIZE = 12;

/** Carte d'une salle : obstacles, plan d'eau, et dans le Marais boue et poison. Toujours d'un seul tenant. */
export function genMap(rng: Rng, dungeon: string, n = ROOM_SIZE): Cell[][] {
  const b: Board = { cols: n, rows: n, grid: [], ents: [] };
  for (let tries = 0; tries < 80; tries++) {
    b.grid = [];
    for (let y = 0; y < n; y++) {
      const row: Cell[] = [];
      for (let x = 0; x < n; x++) {
        const v = rng.next(), deco = rng.next() < 0.22 ? rng.int(0, 2) : -1;
        row.push({ t: 'g', v, deco, ox: rng.range(-0.25, 0.25), oy: rng.range(-0.2, 0.2) });
      }
      b.grid.push(row);
    }
    const cave = dungeon === 'grotte', nObs = cave ? rng.int(13, 18) : rng.int(9, 14);
    for (let i = 0; i < nObs; i++) {
      const x = rng.int(1, n - 2), y = rng.int(0, n - 1), t = cave || rng.next() < 0.5 ? 'r' : 't';
      b.grid[y][x].t = t;
      if (rng.next() < 0.35) { const [dx, dy] = rng.choice(DIRS); const c = cell(b, x + dx, y + dy); if (c) c.t = t; }
    }
    if (rng.next() < 0.75) {
      const cx = rng.int(3, n - 4), cy = rng.int(2, n - 3), r = rng.int(1, 2);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (manh(x, y, cx, cy) <= r && rng.next() < 0.85) b.grid[y][x].t = 'w';
    }
    if (dungeon === 'marais') {
      const blob = (t: 'm' | 'p', count: number, rmax: number) => {
        for (let i = 0; i < count; i++) {
          const cx = rng.int(1, n - 2), cy = rng.int(0, n - 1), r = rng.int(0, rmax);
          for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
            const c = cell(b, x, y);
            if (c && c.t === 'g' && manh(x, y, cx, cy) <= r && rng.next() < 0.8) c.t = t;
          }
        }
      };
      blob('m', rng.int(3, 4), 2); blob('p', rng.int(3, 5), 1);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = b.grid[y][x]; if (c.t === 'p' && (x <= 1 || x >= n - 2)) c.t = 'm'; }
    }
    const cells: [number, number][] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (walkable(b, x, y)) cells.push([x, y]);
    const spawnOk = ([x, y]: [number, number]) => b.grid[y][x].t !== 'p';
    const left = cells.filter(c => c[0] <= 2 && spawnOk(c)), right = cells.filter(c => c[0] >= n - 4 && spawnOk(c));
    if (left.length < 4 || right.length < 10) continue;
    const r = bfs(b, cells[0][0], cells[0][1], 999, (x, y) => walkable(b, x, y));
    if (r.dist.size === cells.length) return b.grid;
  }
  return b.grid;
}

/** Arène de la salle `w` d'un donjon à plans fixes : la première, celle du boss, sinon une au hasard. */
export function arenaFor(rng: Rng, dungeon: string, w: number, rooms: number): string | null {
  const a = DUNGEONS[dungeon]?.arenas;
  if (!a) return null;
  if (w === 1) return a.first;
  if (w === rooms || (w > rooms && w % 5 === 0)) return a.boss;   // un seul boss : la dernière salle
  return rng.choice(a.rest);
}

/** Carte d'une arène à plan fixe : sol nu, objets qui bloquent le passage (et la vue pour « r »). */
export function arenaMap(rng: Rng, id: string, n = ROOM_SIZE): Cell[][] {
  const A = ARENAS[id], grid: Cell[][] = [];
  for (let y = 0; y < n; y++) {
    const row: Cell[] = [], out = A.band && (y < A.band[0] || y > A.band[1]);
    for (let x = 0; x < n; x++) row.push({ t: out ? 'v' : 'g', v: rng.next() });
    grid.push(row);
  }
  for (const p of A.props) for (let i = 0; i < (p.w ?? 1); i++) { const c = grid[p.y]?.[p.x + i]; if (c) c.t = p.t; }
  return grid;
}

/** Cases réellement utilisées d'un plateau (une salle étroite laisse du vide autour). */
export function usedBounds(b: Board) {
  let x0 = b.cols, x1 = -1, y0 = b.rows, y1 = -1;
  for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) if (b.grid[y][x].t !== 'v') { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? { x0: 0, x1: b.cols - 1, y0: 0, y1: b.rows - 1 } : { x0, x1, y0, y1 };
}

/** Monstres d'une salle du Musée : ceux qui hantent l'arène, plus nombreux de salle en salle ; le Dragon en salle 5. */
function arenaComp(rng: Rng, dungeon: string, arena: string, w: number, rooms: number, endless?: boolean): string[] {
  const A = ARENAS[arena];
  if (arena === DUNGEONS[dungeon].arenas!.boss) {
    const extra = endless && w > rooms ? 2 + Math.min(3, (w / 5) | 0) : 2;
    return [DUNGEONS[dungeon].arenas!.bossKind ?? 'm_dragon', ...Array.from({ length: extra }, () => rng.choice(A.mobs))];
  }
  const n = Math.min(6, 2 + Math.floor(w * 0.3));   // 10 salles : 2 monstres au début, 4 vers la fin
  return Array.from({ length: n }, () => rng.choice(A.mobs));
}

/** Monstres de la salle `w` (boss en salle 5 et en dernière salle). */
export function waveComp(rng: Rng, dungeon: string, w: number, rooms = 10, endless = false): string[] {
  if (dungeon === 'grotte') return grotteComp(a => rng.choice(a), w, rooms, endless);
  if (dungeon === 'marais') {
    const fixed: Record<number, string[]> = {
      1: ['toad', 'leech'], 2: ['toad', 'leech', 'shark'], 3: ['toad', 'leech', 'witch'], 4: ['toad', 'leech', 'shark', 'gnoll'],
      5: ['toadking', 'tadpole', 'tadpole'], 6: ['toad', 'toad', 'leech', 'witch', 'shark'], 7: ['toad', 'leech', 'gnoll', 'witch', 'shark'],
      8: ['toad', 'toad', 'leech', 'shark', 'gnoll', 'witch'], 9: ['toad', 'toad', 'leech', 'leech', 'shark', 'gnoll', 'witch'],
      10: ['turtle', 'leech', 'leech', 'witch']
    };
    if (fixed[w] && !(endless && w > rooms)) return fixed[w].slice();
    if (w % 5 === 0) return w % 10 === 0 ? ['turtle', 'leech', 'leech', 'witch'] : ['toadking', 'tadpole', 'tadpole', 'leech'];
    return Array.from({ length: Math.min(8, 4 + Math.floor(w / 4)) }, () => rng.choice(['toad', 'toad', 'leech', 'leech', 'witch', 'shark', 'gnoll']));
  }
  if (w === rooms && !endless) return ['golem2', 'bouf', 'arch', 'sham'];
  if (w % 5 === 0) { const extra = Math.min(4, 1 + ((w / 5) | 0)); return ['golem', ...Array.from({ length: extra }, () => rng.choice(['bouf', 'arch', 'sham', 'gnome', 'spider']))]; }
  const n = Math.min(7, 2 + Math.floor((w - 1) * 0.75));
  const pool = w < 2 ? ['bouf', 'bouf', 'arch'] : w < 4 ? ['bouf', 'bouf', 'arch', 'gnome', 'sham', 'spider'] : ['bouf', 'spider', 'arch', 'gnome', 'sham', 'sham', 'spider', 'gnome'];
  const out = Array.from({ length: n }, () => rng.choice(pool));
  if (w === 1) return ['bouf', 'arch'];
  return out;
}

export interface RoomOptions {
  rng: Rng; factory: EntityFactory; dungeon: string; wave: number; party: Entity[];
  rooms?: number; endless?: boolean;
  /** Bonus de niveau des monstres face à une équipe en avance. */ levelBonus?: number;
  /** Multiplicateur de PV (faille temporelle). */ hpMul?: number;
  elite?: boolean;
  /** Monstres imposés (embuscade d'un évènement), à la place de ceux de la salle. */ comp?: string[];
}

/** Prépare une salle : carte, héros à gauche, monstres à droite, ordre de jeu. */
/** Initiative d'un combattant (8 par défaut). */
export const iniOf = (e: Entity) => (KINDS[e.kind]?.ini ?? 8) + (e.ini || 0) + (e.trait === 'vigilant' ? 3 : 0);
/** Ordre de jeu : les plus vifs d'abord ; à égalité, les héros, puis l'ordre d'arrivée. */
export function byInitiative(list: Entity[]): Entity[] {
  return list.map((e, i) => ({ e, i })).sort((a, b) => iniOf(b.e) - iniOf(a.e) || (a.e.team === 'hero' ? 0 : 1) - (b.e.team === 'hero' ? 0 : 1) || a.i - b.i).map(o => o.e);
}

export function createRoom(o: RoomOptions): { board: Board; order: Entity[] } {
  const { rng, factory, dungeon, wave, party } = o;
  if (dungeon === 'tuto') return createTutoRoom(o);
  const rooms = o.rooms ?? 10, n = ROOM_SIZE, D = DUNGEONS[dungeon], arena = arenaFor(rng, dungeon, wave, rooms);
  const board: Board = { cols: n, rows: n, grid: arena ? arenaMap(rng, arena, n) : genMap(rng, dungeon, n), ents: [] };
  if (arena) board.arena = arena;
  const lvl = wave + (D?.lvl ?? 0) + (o.levelBonus || 0);
  const walkCells = (f: (x: number, y: number) => boolean) => {
    const out: { x: number; y: number }[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (free(board, x, y) && f(x, y)) out.push({ x, y });
    return out;
  };
  for (const h of party) {
    const hc = rng.choice(walkCells((x, y) => x <= 2 && board.grid[y][x].t !== 'p'));
    h.x = hc.x; h.y = hc.y; h.cd = {}; h.en = 0; h.shield = 0; h.shieldBy = 0; h.dots = []; h.hots = [];
    h.guardBy = 0; h.riposte = 0; h.buff = 0; h.buffBy = 0; h.farsight = 0; h.legerUsed = false; h.debUsed = false; h.movedTurn = false; h.openUsed = false;
    if (!h.alive) { h.alive = true; h.hp = Math.round(h.maxHp * 0.35); }      // les héros tombés reviennent
    else if (wave > 1) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.35));
    board.ents.push(h);
  }
  const spots = rng.shuffle(walkCells((x, y) => x >= n - 4 && board.grid[y][x].t !== 'p'));
  const compOf = () => arena ? arenaComp(rng, dungeon, arena, wave, rooms, o.endless) : waveComp(rng, dungeon, wave, rooms, o.endless);
  let comp = o.comp ? o.comp.slice() : dungeon === 'gardien' ? ['w_golem', 'bouf', 'arch'] : compOf();
  if (party.length > 1 && dungeon !== 'gardien' && !o.comp) {
    const extra = compOf().filter(k => !KINDS[k].boss);
    comp = comp.concat(extra.slice(0, Math.ceil(extra.length * (party.length >= 3 ? 0.8 : 0.45)))).slice(0, 10);
  }
  // l'Hydre : 3 têtes côte à côte, ancrées
  const heads = comp.filter(k => k === 'hydra').length;
  if (heads) {
    comp = comp.filter(k => k !== 'hydra');
    let base: [number, number] | null = null;
    for (let x = n - 2; x >= n - 4 && !base; x--) for (let y = 1; y < n - heads && !base; y++) {
      let ok = true;
      for (let i = 0; i < heads; i++) if (!free(board, x, y + i) || board.grid[y + i][x].t === 'p') ok = false;
      if (ok) base = [x, y];
    }
    for (let i = 0; i < heads; i++) {
      let x: number, y: number;
      if (base) [x, y] = [base[0], base[1] + i]; else { ({ x, y } = spots[0]); spots.shift(); }
      board.ents.push(makeEntity(factory, 'hydra', x, y, 'mob', wave));
    }
  }
  const sp2 = spots.filter(s => free(board, s.x, s.y));
  const scale = 1 + 0.5 * ((party.length || 1) - 1);
  // salle du boss d'une arène : le boss attend au milieu de la salle (l'urgence tout de suite)
  const bossAt = arena ? ARENAS[arena].bossAt : undefined;
  if (bossAt) {
    const bi = comp.findIndex(k => KINDS[k].boss);
    if (bi >= 0 && free(board, bossAt[0], bossAt[1])) {
      const m = makeEntity(factory, comp[bi], bossAt[0], bossAt[1], 'mob', lvl);
      if ((o.hpMul || 1) > 1) m.hp = m.maxHp = Math.round(m.maxHp * o.hpMul!);
      board.ents.push(m);
      comp = comp.filter((_, i) => i !== bi);
    }
  }
  const sp3 = sp2.filter(s => free(board, s.x, s.y));
  comp.forEach((k, i) => {
    const s = sp3[i];
    if (!s) return;
    const m = makeEntity(factory, k, s.x, s.y, 'mob', lvl);
    if ((o.hpMul || 1) > 1) m.hp = m.maxHp = Math.round(m.maxHp * o.hpMul!);
    if (KINDS[k].next) m.hp = m.maxHp = Math.round(KINDS[k].hp * scale);
    board.ents.push(m);
  });
  for (const e of board.ents) { const sh = KINDS[e.kind]?.shell; if (sh) { e.shield = Math.round(e.maxHp * sh); e.shieldBy = 0; e.shellT = 0; } }
  const order = byInitiative([...party, ...board.ents.filter(e => e.team === 'mob')]);
  if (o.elite) {
    const el = board.ents.filter(e => e.team === 'mob' && !e.boss).sort((a, b) => b.maxHp - a.maxHp)[0];
    if (el) { el.elite = true; el.maxHp = el.hp = Math.round(el.maxHp * 1.8); el.dmgMul *= 1.3; el.size *= 1.18; el.name = `★ ${el.name} (élite)`; }
  }
  return { board, order };
}

/** Salle du tutoriel : carte fixe, le héros en (2, 6), un Ours affaibli et un Gobelin dynamiteur. */
export function createTutoRoom(o: RoomOptions): { board: Board; order: Entity[] } {
  const n = ROOM_SIZE, grid: Cell[][] = [];
  for (let y = 0; y < n; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < n; x++) row.push({ t: 'g', v: ((x * 7 + y * 13) % 10) / 10, deco: (x * 5 + y * 3) % 9 === 0 ? (x + y) % 3 : -1, ox: 0.1, oy: -0.1 });
    grid.push(row);
  }
  for (const [x, y, t] of [[4, 3, 'r'], [7, 9, 'r'], [8, 8, 't'], [3, 9, 't'], [10, 2, 't'], [6, 2, 'r'], [1, 1, 't'], [11, 10, 'r']] as [number, number, 'r' | 't'][]) grid[y][x].t = t;
  for (const [x, y] of [[9, 10], [10, 10], [9, 11], [10, 11]]) grid[y][x].t = 'w';
  const board: Board = { cols: n, rows: n, grid, ents: [] };
  for (const h of o.party) {
    h.x = 2; h.y = 6; h.cd = {}; h.en = 0; h.shield = 0; h.dots = []; h.hots = []; h.alive = true;
    board.ents.push(h);
  }
  const b = makeEntity(o.factory, 'bouf', 8, 4, 'mob', 1); b.hp = b.maxHp = 20; b.dmgMul = 0.5;
  const a = makeEntity(o.factory, 'arch', 10, 6, 'mob', 1); a.dmgMul = 0.5;
  board.ents.push(b, a);
  return { board, order: [...o.party, ...o.rng.shuffle([b, a])] };
}
