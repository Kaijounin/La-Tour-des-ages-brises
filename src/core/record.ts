// Score et enregistrement des parties, pour les statistiques et l'équilibrage.
// Le Recorder écoute les événements de combat au moment où le moteur les produit.
import { KINDS, SPELLS } from '../data';
import type { BattleEvent } from './battle';
import type { Entity } from './types';

export interface TurnRec { w: number; cls: string; en: number; carry: number; hp: number; moves: number; casts: string[]; dmg: number; kills?: number; left?: number }
export interface GameRec {
  v: number; date: string; dungeon: string; mode: string;
  turns: TurnRec[]; waves: { w: number; turns: number; hp: number; maxHp: number }[];
  crafts: { w: number; id: string }[]; used: Record<string, number>; picks: { w: number; h: string; lvl: number; pick: string }[];
  dealt: number; taken: number; spells: Record<string, number>; takenBy: Record<string, number>; kills: Record<string, number>; moves: number;
  killer: string | null; victory?: boolean;
  result?: 'victoire' | 'defaite' | 'abandon'; score?: number; wave?: number; killsTotal?: number; dur?: number;
  heroes?: { k: string; lvl: number; spells: string[] }[]; classes?: string[];
}

export class Recorder {
  score = 0; kills = 0;
  rec: GameRec;
  private turn: TurnRec | null = null;
  private t0 = Date.now();

  constructor(public hero: Entity, dungeon: string, mode: string) {
    this.rec = { v: 6, date: new Date().toISOString(), dungeon, mode, turns: [], waves: [], crafts: [], used: {}, picks: [], dealt: 0, taken: 0, spells: {}, takenBy: {}, kills: {}, moves: 0, killer: null };
  }

  /** À appeler pour chaque événement de combat, avec le numéro de la salle. */
  on(ev: BattleEvent, wave: number) {
    const r = this.rec, h = this.hero;
    switch (ev.type) {
      case 'turn':
        if (this.turn && this.turn.left == null) this.turn.left = h.en;
        if (ev.e === h) { this.turn = { w: wave, cls: h.kind, en: h.en, carry: ev.carry, hp: h.hp, moves: 0, casts: [], dmg: 0 }; r.turns.push(this.turn); }
        break;
      case 'move': if (ev.e === h && ev.how === 'walk') { r.moves += ev.path.length; if (this.turn) this.turn.moves += ev.path.length; } break;
      case 'cast':
        if (ev.c === h) { r.spells[ev.sid] = (r.spells[ev.sid] || 0) + 1; this.turn?.casts.push(ev.sid); }
        if (ev.c.team === 'hero' && SPELLS[ev.sid]?.item) r.used[ev.sid] = (r.used[ev.sid] || 0) + 1;
        break;
      case 'hit':
        if (ev.src.team === 'hero') { r.dealt += ev.dmg; this.score += ev.dmg; if (this.turn) this.turn.dmg += ev.dmg; }
        if (ev.tgt.team === 'hero') { r.taken += ev.dmg; r.takenBy[ev.src.kind] = (r.takenBy[ev.src.kind] || 0) + ev.dmg; r.killer = ev.src.name; }
        break;
      case 'kill':
        if (ev.e.team === 'mob') {
          this.kills++; r.kills[ev.e.kind] = (r.kills[ev.e.kind] || 0) + 1;
          if (this.turn) this.turn.kills = (this.turn.kills || 0) + 1;
          this.score += (ev.e.boss ? 600 : 120) * wave;
        }
        break;
      case 'end':
        if (ev.result === 'won') {
          this.score += 250 * wave;
          if (this.turn && this.turn.left == null) this.turn.left = h.en;
          r.waves.push({ w: wave, turns: r.turns.filter(t => t.w === wave).length, hp: h.hp, maxHp: h.maxHp });
        }
        break;
    }
  }

  pick(wave: number, h: Entity, lvl: number, pick: string) { this.rec.picks.push({ w: wave, h: h.kind, lvl, pick }); }
  craft(wave: number, id: string) { this.rec.crafts.push({ w: wave, id }); }

  /** Termine l'enregistrement (null si aucun tour n'a été joué). */
  finish(result: 'victoire' | 'defaite' | 'abandon', wave: number, party: Entity[], victory: boolean): GameRec | null {
    const r = this.rec;
    if (!r.turns.length) return null;
    if (this.turn && this.turn.left == null) this.turn.left = this.hero.en;
    Object.assign(r, { result, score: this.score, wave, killsTotal: this.kills, dur: Math.round((Date.now() - this.t0) / 1000), victory,
      heroes: party.map(p => ({ k: p.kind, lvl: p.lvl, spells: p.spells.slice() })), classes: [this.hero.kind] });
    return r;
  }
}

export interface Analysis {
  nG: number; nAb: number; nT: number; best: number; wave: number; dur: number;
  en: number; used: number; left: number; moves: number; casts: number; dmg: number; turnsPerWave: number;
  spells: Record<string, number>; takenBy: Record<string, number>; killers: Record<string, number>; combos: Record<string, number>;
  crafts: Record<string, number>; usedItems: Record<string, number>; picks: Record<string, number>;
  obs: string[];
}

const spName = (k: string) => (SPELLS[k] ? `${SPELLS[k].icon ?? '•'} ${SPELLS[k].name}` : k);
export const kindName = (k: string) => (KINDS[k] ? `${KINDS[k].emoji} ${KINDS[k].name}` : k);

/** Moyennes et observations sur les parties enregistrées. */
export function analyze(games: GameRec[]): Analysis {
  // une partie abandonnée : la salle en cours n'est pas comptée
  const T = games.flatMap(g => g.turns.filter(t => !(g.result === 'abandon' && t.w === g.wave))), nG = games.length;
  const avg = <X>(a: X[], f: (x: X) => number) => (a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0);
  const A: Analysis = {
    nAb: games.filter(g => g.result === 'abandon').length, nG, nT: T.length || 1, best: Math.max(0, ...games.map(g => g.score || 0)),
    wave: avg(games, g => g.wave || 0), dur: avg(games, g => g.dur || 0),
    en: avg(T, t => t.en), used: avg(T, t => t.en - (t.left ?? 0)), left: avg(T, t => t.left ?? 0), moves: avg(T, t => t.moves),
    casts: avg(T, t => t.casts.length), dmg: avg(T, t => t.dmg), turnsPerWave: avg(games.flatMap(g => g.waves || []), w => w.turns),
    spells: {}, takenBy: {}, killers: {}, combos: {}, crafts: {}, usedItems: {}, picks: {}, obs: []
  };
  const add = (o: Record<string, number>, k: string, n = 1) => { o[k] = (o[k] || 0) + n; };
  for (const g of games) {
    for (const k in g.spells) add(A.spells, k, g.spells[k]);
    for (const k in g.takenBy) add(A.takenBy, k, g.takenBy[k]);
    if (g.result === 'defaite' && g.killer) add(A.killers, g.killer);
    for (const c of g.crafts || []) add(A.crafts, c.id);
    for (const k in g.used || {}) add(A.usedItems, k, g.used[k]);
    for (const p of g.picks || []) add(A.picks, p.pick);
  }
  for (const t of T) add(A.combos, t.casts.slice().sort().join('+') || '(aucun sort)');
  const obs = A.obs, tot = Object.values(A.spells).reduce((a, b) => a + b, 0) || 1;
  const top = Object.entries(A.spells).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] / tot > 0.5) obs.push(`${spName(top[0])} représente ${Math.round(top[1] / tot * 100)} % de vos sorts : vous dépendez beaucoup de lui.`);
  const cls = new Set(games.flatMap(g => g.classes || ['lame']));
  const unused = [...cls].flatMap(c => KINDS[c]?.spells ?? []).filter((k, i, a) => a.indexOf(k) === i && !A.spells[k]);
  if (unused.length && A.nT > 5) obs.push(`Sorts jamais utilisés : ${unused.map(spName).join(', ')}.`);
  if (A.left > 2.5) obs.push(`Vous finissez vos tours avec ${A.left.toFixed(1)} ⚡ en moyenne : au-delà de la réserve, c'est perdu.`);
  if (A.casts >= 2.6) obs.push(`${A.casts.toFixed(1)} sorts par tour en moyenne : vos tours sont très chargés.`);
  if (A.moves < 1 && A.nT > 5) obs.push(`Vous bougez peu (${A.moves.toFixed(1)} case par tour) : regardez les intentions ennemies pour esquiver.`);
  const worst = Object.entries(A.takenBy).sort((a, b) => b[1] - a[1])[0];
  if (worst) obs.push(`L'ennemi qui vous a fait le plus mal : ${kindName(worst[0])} (${worst[1]} dégâts au total).`);
  if (A.turnsPerWave && A.turnsPerWave < 2.5) obs.push(`Les salles tombent en ${A.turnsPerWave.toFixed(1)} tours en moyenne : le héros est peut-être trop puissant.`);
  return A;
}
