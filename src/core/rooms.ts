// Carte du donjon : portes à embranchements et indices volontairement flous.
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

/**
 * Portes proposées pour la salle `next` : une seule porte de boss toutes les 5 salles,
 * sinon 2 ou 3 portes de types différents, dont au moins un combat ou une élite.
 * Donjon court (`short`) : au contraire, au moins une porte sans combat (évènement, feu de camp ou forge).
 */
export function makeDoors(rng: Rng, next: number, reveal: boolean, short = false): Door[] {
  let doors: Door[];
  if (next % 5 === 0) doors = [{ type: 'boss', hint: ROOMS.boss.hints[0], reveal }];
  else if (short) {
    const n = rng.next() < 0.3 ? 2 : 3;
    doors = [{ type: 'event', hint: rng.choice(ROOMS.event.hints), reveal }];
    while (doors.length < n) {
      let t = pickRoomType(rng), tries = 0;
      while (doors.some(d => d.type === t) && tries++ < 6) t = pickRoomType(rng);
      if (doors.some(d => d.type === t)) break;
      doors.push({ type: t, hint: rng.choice(ROOMS[t].hints), reveal });
    }
    doors = rng.shuffle(doors);
  }
  else {
    const n = rng.next() < 0.3 ? 2 : 3;
    doors = [];
    for (let i = 0; i < n; i++) {
      let t = pickRoomType(rng), tries = 0;
      while (doors.some(d => d.type === t) && tries++ < 4) t = pickRoomType(rng);
      doors.push({ type: t, hint: rng.choice(ROOMS[t].hints), reveal });
    }
    if (!doors.some(d => d.type === 'combat' || d.type === 'elite')) doors[0] = { type: 'combat', hint: rng.choice(ROOMS.combat.hints), reveal };
  }
  return doors;
}
