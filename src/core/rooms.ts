// Carte du donjon, façon Slay the Spire : une rangée de salles par numéro, reliées par des chemins.
import { ROOMS } from '../data/dungeons.generated';
import type { Rng } from './rng';

export type RoomType = 'combat' | 'elite' | 'smith' | 'fire' | 'event' | 'boss';
export interface Door { type: RoomType; hint: string; reveal: boolean }

/** Tirage pondéré d'un type de salle (hors boss). */
export function pickRoomType(rng: Rng): RoomType {
  const ks = Object.keys(ROOMS).filter(k => ROOMS[k].w > 0), tot = ks.reduce((a, k) => a + ROOMS[k].w, 0);
  let r = rng.next() * tot;
  for (const k of ks) { r -= ROOMS[k].w; if (r <= 0) return k as RoomType; }
  return 'combat';
}

/** Une salle de la carte : son type et les salles de la rangée suivante qu'elle rejoint. */
export interface MapNode { type: RoomType; next: number[] }
/** Carte du donjon : une rangée par salle (rangée 0 = salle 1). */
export type DungeonMap = MapNode[][];

/** Salle forcée à ce numéro : combat en salle 1, boss toutes les 5 salles (une élite en salle 5 si le donjon n'a qu'un boss). */
function forcedType(w: number, rooms: number, oneBoss: boolean): RoomType | null {
  if (w === 1) return 'combat';
  if (w === rooms || (w > rooms && w % 5 === 0)) return 'boss';
  if (w % 5 === 0) return oneBoss ? 'elite' : 'boss';
  return null;
}

/**
 * Chances des salles libres de la carte (réglées d'après Slay the Spire : environ la moitié de combats,
 * un quart d'évènements sur un chemin). Pas de forgeron dans les donjons ; pas de feu de camp avant la salle 3.
 */
export const MAP_WEIGHTS: Partial<Record<RoomType, number>> = { combat: 38, elite: 12, fire: 14, event: 32 };
function pickMapType(rng: Rng, w: number): RoomType {
  const ks = (Object.keys(MAP_WEIGHTS) as RoomType[]).filter(k => !(k === 'fire' && w < 3));
  let r = rng.next() * ks.reduce((a, k) => a + MAP_WEIGHTS[k]!, 0);
  for (const k of ks) { r -= MAP_WEIGHTS[k]!; if (r <= 0) return k; }
  return 'combat';
}

/**
 * Rangées `from` à `to` (numéros de salle) de la carte, façon Slay the Spire :
 * 2 à 4 salles par rangée, chacune reliée à 1 ou 2 salles voisines de la rangée suivante, sans croisement.
 * Garde-fous : au moins un combat par rangée, jamais d'élite juste après une élite,
 * et un feu de camp juste avant chaque boss.
 */
export function makeRows(rng: Rng, from: number, to: number, rooms: number, oneBoss = false): DungeonMap {
  const rows: DungeonMap = [];
  for (let w = from; w <= to; w++) {
    const f = forcedType(w, rooms, oneBoss);
    if (f) { rows.push([{ type: f, next: [] }]); continue; }
    const n = rng.next() < 0.2 ? 2 : rng.next() < 0.75 ? 3 : 4;
    const row: MapNode[] = Array.from({ length: n }, () => ({ type: pickMapType(rng, w), next: [] }));
    if (!row.some(x => x.type === 'combat')) row[rng.int(0, n - 1)].type = 'combat';
    if (forcedType(w + 1, rooms, oneBoss) === 'boss' && !row.some(x => x.type === 'fire')) {
      const k = row.findIndex((x, i) => x.type !== 'combat' || row.filter(y => y.type === 'combat').length > 1 || i < 0);
      row[k >= 0 ? k : n - 1].type = 'fire';
      if (!row.some(x => x.type === 'combat')) row[(k + 1) % n].type = 'combat';
    }
    // au moins un évènement dans chaque rangée de 3 salles ou plus (sans toucher au seul combat ni au feu imposé)
    if (n >= 3 && !row.some(x => x.type === 'event')) {
      const combats = row.filter(x => x.type === 'combat').length, fires = row.filter(x => x.type === 'fire').length;
      let k = row.findIndex(x => x.type === 'combat' && combats > 1);
      if (k < 0) k = row.findIndex(x => (x.type === 'fire' && fires > 1) || x.type === 'elite');
      if (k >= 0) row[k].type = 'event';
    }
    rows.push(row);
  }
  for (let r = 0; r < rows.length - 1; r++) linkRows(rng, rows[r], rows[r + 1]);
  return rows;
}

/** Relie deux rangées : chaque salle mène à 1 ou 2 salles proches, et chaque salle d'arrivée a au moins un chemin. */
export function linkRows(rng: Rng, a: MapNode[], b: MapNode[]) {
  const pos = (i: number, n: number) => (n === 1 ? 0.5 : i / (n - 1));
  const near = (i: number) => { let best = 0; for (let k = 1; k < b.length; k++) if (Math.abs(pos(k, b.length) - pos(i, a.length)) < Math.abs(pos(best, b.length) - pos(i, a.length))) best = k; return best; };
  for (let i = 0; i < a.length; i++) {
    if (a.length === 1) { a[i].next = b.map((_, k) => k); continue; }
    const k = near(i), nx = new Set([k]);
    if (b.length > 1 && rng.next() < 0.55) { const side = pos(k, b.length) < pos(i, a.length) ? k + 1 : k - 1; if (side >= 0 && side < b.length) nx.add(side); }
    a[i].next = [...nx].sort((x, y) => x - y);
  }
  for (let k = 0; k < b.length; k++) if (!a.some(x => x.next.includes(k))) {
    let best = 0; for (let i = 1; i < a.length; i++) if (Math.abs(pos(i, a.length) - pos(k, b.length)) < Math.abs(pos(best, a.length) - pos(k, b.length))) best = i;
    a[best].next = [...new Set([...a[best].next, k])].sort((x, y) => x - y);
  }
  // pas d'élite juste après une élite
  for (const x of a) if (x.type === 'elite') for (const k of x.next) if (b[k].type === 'elite') {
    if (b.length === 1) x.type = 'combat'; else b[k].type = 'combat';   // l'élite imposée de la salle 5 reste : c'est la précédente qui cède
  }
}
