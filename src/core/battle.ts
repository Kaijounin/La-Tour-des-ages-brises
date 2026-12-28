// Déroulement d'un combat : tours, effets des sorts, morts, IA et intentions.
// Tout est synchrone et sans affichage : chaque étape est signalée par un événement
// (BattleEvent) que l'affichage rejoue à son rythme. Le hasard passe uniquement par `rng`,
// dans le même ordre que le prototype : même graine + mêmes actions = même combat.
import { KINDS, LOOT, RULES, SPELLS } from '../data';
import type { SpellDef } from '../data/types';
import { damage as dealDamage, heal as healEnt, type CombatCtx, type CombatEvent, type DamageOpts } from './combat';
import { makeEntity, spend, type EntityFactory } from './entity';
import { apOf, bfs, cell, DIRS, entAt, free, manh, mpOf, pathCost, pathTo, reachOf, walkable } from './grid';
import { xpFor } from './progression';
import { xpNeed } from '../data/constants';
import type { Rng } from './rng';
import { areaCells, canCast } from './spells';
import type { Board, Entity, Intent } from './types';

type P = [number, number];


/** Nombre de repousses d'une tête d'Hydre tuée sans feu. */
export const HYDRA_REGROWS = 2;
/** Tours d'IA d'affilée au-delà desquels un combat sans humain est déclaré perdu (épuisement). */
export const TURN_LIMIT = 2000;
export type BattleEvent =
  | CombatEvent
  | { type: 'turn'; e: Entity; carry: number }
  | { type: 'move'; e: Entity; path: P[]; how: 'walk' | 'leap' | 'push' | 'pull' | 'swap' | 'recall' }
  | { type: 'cast'; c: Entity; sid: string; tx: number; ty: number }
  | { type: 'status'; e: Entity; what: string }
  | { type: 'kill'; e: Entity }
  | { type: 'summon'; e: Entity }
  | { type: 'loot'; e: Entity; got: Record<string, number> }
  | { type: 'levelup'; e: Entity }
  | { type: 'regrow'; e: Entity }
  | { type: 'revive'; e: Entity }
  | { type: 'morph'; from: Entity; to: Entity }
  | { type: 'explode'; e: Entity }
  | { type: 'poison'; e: Entity }
  | { type: 'end'; result: 'won' | 'lost' };

export interface BattleOptions {
  board: Board; rng: Rng; factory: EntityFactory;
  party: Entity[]; wave: number;
  /** Ordre de jeu ; par défaut : l'équipe, puis les monstres mélangés. */
  order?: Entity[];
  bag?: Record<string, number>;
  emit?: (ev: BattleEvent) => void;
}

/** Source des dégâts de terrain (flaques de poison). */
const ENV = { id: -1, name: 'Flaque de poison', kind: 'poison', team: 'env', dmgMul: 1, buff: 0, crit: 0, steal: 0, alive: false, x: -99, y: -99 } as unknown as Entity;

export class Battle {
  board: Board; rng: Rng; factory: EntityFactory;
  party: Entity[]; wave: number; order: Entity[];
  bag: Record<string, number>;
  turnIdx = 0; turnNo = 0; cur: Entity | null = null;
  result: 'play' | 'won' | 'lost' = 'play';
  kills = 0; score = 0;
  loot: Record<string, number> = {};
  threatBy: Record<number, { min: number; max: number }> = {};
  private out?: (ev: BattleEvent) => void;
  readonly combat: CombatCtx;

  constructor(o: BattleOptions) {
    this.board = o.board; this.rng = o.rng; this.factory = o.factory;
    this.party = o.party; this.wave = o.wave; this.bag = o.bag || {};
    this.out = o.emit;
    this.order = o.order || [...o.party, ...o.rng.shuffle(o.board.ents.filter(e => e.team === 'mob'))];
    this.combat = { board: this.board, rng: this.rng, kill: e => this.kill(e), emit: ev => this.emit(ev) };
  }

  get ents() { return this.board.ents; }
  heroes() { return this.ents.filter(e => e.alive && e.team === 'hero' && !KINDS[e.kind]?.construct); }
  mobs() { return this.ents.filter(e => e.alive && e.team === 'mob' && !KINDS[e.kind]?.construct); }

  private emit(ev: BattleEvent) {
    if (ev.type === 'hit' && ev.src.team === 'hero') this.score += ev.dmg;
    this.out?.(ev);
  }
  damage(src: Entity, tgt: Entity, base: number, o?: DamageOpts) { return dealDamage(this.combat, src, tgt, base, o); }
  heal(e: Entity, amt: number, quiet = false) { return healEnt(this.combat, e, amt, quiet); }

  /** Cases libres qui vérifient `f`, dans l'ordre de lecture. */
  walkCells(f: (x: number, y: number) => boolean) {
    const out: { x: number; y: number }[] = [];
    for (let y = 0; y < this.board.rows; y++) for (let x = 0; x < this.board.cols; x++)
      if (free(this.board, x, y) && f(x, y)) out.push({ x, y });
    return out;
  }

  // ------------------------------------------------------------------ tours

  /** Lance le combat : premier tour du premier de l'ordre, puis les tours de l'IA (au plus `maxTurns`). */
  /** Le dernier `advance` s'est arrêté sur la limite de tours (combat d'IA sans issue). */
  exhausted = false;

  begin(maxTurns = TURN_LIMIT) { this.turnIdx = 0; this.startTurn(this.order[0]); this.advance(maxTurns); }

  /** Faut-il attendre une décision humaine ? */
  /** Tours joués d'affilée sans humain (limite des combats sans issue). */
  aiStreak = 0;
  /** advance() s'est arrêté avant le tour d'un héros suivi. */
  held = false;
  waitingHuman() { return this.result === 'play' && !!this.cur && this.cur.alive && this.cur.controller === 'human'; }

  /** Joue les tours de l'IA jusqu'à ce qu'un humain doive jouer ou que le combat finisse. */
  advance(maxTurns = TURN_LIMIT) {
    // reprise après un arrêt sur un héros « suivi » : le compteur de tours sans humain continue
    if (!(this.held && this.cur?.watch && this.cur.controller !== 'human')) this.aiStreak = 0;
    this.held = false;
    this.exhausted = false;
    let first = true;
    while (this.result === 'play' && this.cur && !(this.cur.alive && this.cur.controller === 'human')) {
      // héros joué par l'IA mais suivi par le joueur : on s'arrête avant son tour suivant,
      // pour que l'écran rattrape le combat et que le joueur puisse reprendre la main à temps
      if (!first && this.cur.alive && this.cur.watch) { this.held = true; return; }
      if (this.aiStreak++ >= maxTurns) break;
      first = false;
      const e = this.cur;
      if (e.alive) { this.aiTurn(e); if (this.result !== 'play') return; this.endAiTurn(e); if (this.result !== 'play') return; }
      this.nextTurn();
    }
    // arrêt sur la limite de tours alors que seule l'IA joue : combat sans issue
    if (this.result === 'play' && this.aiStreak > maxTurns) this.exhausted = true;
  }

  checkEnd() {
    if (this.result !== 'play') return true;
    if (!this.heroes().length) { this.result = 'lost'; this.emit({ type: 'end', result: 'lost' }); return true; }
    if (!this.mobs().length && !this.ents.some(e => e.regrow > 0)) { this.result = 'won'; this.emit({ type: 'end', result: 'won' }); return true; }
    return false;
  }

  nextTurn() {
    if (this.checkEnd()) return;
    const L = this.order.length;
    for (let guard = 0; guard < 50; guard++) {
      let n = 0;
      do { this.turnIdx = (this.turnIdx + 1) % L; n++; if (this.turnIdx === 0) this.newRound(); }
      while (!this.order[this.turnIdx].alive && n <= L * 2);
      if (this.order[this.turnIdx].alive) { this.startTurn(this.order[this.turnIdx]); return; }
      // tout le monde est hors jeu ce tour-ci (têtes d'Hydre en repousse) : on recommence
    }
  }

  /** Début de tour : boucliers, soins et dégâts sur la durée, énergie, recharges, traits. */
  startTurn(e: Entity) {
    this.turnNo++;
    this.cur = e; e.pa = e.maxPa; e.pm = e.maxPm; e.casts = {};
    for (const o of this.ents) {
      if (o.shieldBy === e.id) { o.shield = 0; o.shieldBy = 0; }
      if (o.buffBy === e.id) { o.buff = 0; o.buffBy = 0; }
      if (o.guardBy === e.id) o.guardBy = 0;
    }
    e.riposte = 0;
    if (e.hots.length) { for (const h of e.hots) { this.heal(e, h.heal, true); h.turns--; } e.hots = e.hots.filter(h => h.turns > 0); }
    if (e.dots.length) {
      for (const d of e.dots) { const src = this.ents.find(x => x.id === d.src) || e; this.damage(src, e, d.dmg, { raw: true }); d.turns--; }
      e.dots = e.dots.filter(d => d.turns > 0);
      if (!e.alive) return;   // mort de ses blessures : advance() passe au suivant
    }
    if (e.team !== 'mob') e.intent = null;
    let carry = 0;
    if (e.pool) {
      carry = Math.min(e.maxRes, e.en | 0); e.en = e.maxEn + carry; e.carry = carry;
      const c = cell(this.board, e.x, e.y);
      if (e.mudEn && c && c.t === 'm') e.en += e.mudEn;
      if (e.sapped) { e.en = Math.max(0, e.en - e.sapped); e.sapped = 0; this.emit({ type: 'status', e, what: 'sap' }); }
      if (e.stunned) { e.en = 0; e.stunned = 0; this.emit({ type: 'status', e, what: 'stun' }); }   // court-circuité : ni pas ni sort ce tour-ci
    }
    for (const k in e.cd) if (e.cd[k] > 0) e.cd[k]--;
    e.movedTurn = false;
    this.emit({ type: 'turn', e, carry });
    this.refreshIntents();
    if (e.regen && e.hp < e.maxHp) this.heal(e, e.regen, true);
    if (e.openEn && !e.openUsed) { e.openUsed = true; e.en += e.openEn; this.emit({ type: 'energy', e, amount: e.openEn, reason: 'debrouillarde' }); }
    if (e.trait) this.traitTurnStart(e);
    if (e.ward) { e.shield = Math.max(e.shield, e.ward); e.shieldBy = e.id; }
    if ((e.farsight || 0) > 0) e.farsight!--;
    this.shellTurn(e);
  }

  /** Carapace (Tortue géante) : brisée, elle se reforme au 2e début de tour suivant. */
  private shellTurn(e: Entity) {
    const sh = KINDS[e.kind]?.shell; if (!sh) return;
    if (e.shield > 0) { e.shellT = 0; return; }
    e.shellT = (e.shellT || 0) + 1;
    if (e.shellT >= 2) { e.shield = Math.round(e.maxHp * sh); e.shieldBy = 0; e.shellT = 0; this.emit({ type: 'status', e, what: 'shell' }); }
  }

  private traitTurnStart(e: Entity) {
    if (e.trait === 'debrouillarde' && !e.debUsed) { e.debUsed = true; e.en += 2; this.emit({ type: 'energy', e, amount: 2, reason: 'debrouillarde' }); }
    if (e.trait === 'priere') {
      let w: Entity | null = null, wr = 1;
      for (const a of this.ents) if (a.alive && a.team === e.team && manh(a.x, a.y, e.x, e.y) <= 4) { const r = a.hp / a.maxHp; if (r < wr) { wr = r; w = a; } }
      if (w) this.heal(w, 4, true);
    }
    if (e.trait === 'nanobots')
      for (const a of this.ents) if (a.alive && a.team === e.team && manh(a.x, a.y, e.x, e.y) <= 2) { a.shield = Math.max(a.shield || 0, 3); a.shieldBy = e.id; }
  }

  private onPoison(e: Entity) { const c = cell(this.board, e.x, e.y); return !!c && c.t === 'p' && !e.mudproof; }
  poisonHit(e: Entity) { this.emit({ type: 'poison', e }); this.damage(ENV, e, 4, { raw: true }); }

  /** Fin du tour d'un combattant joué par l'IA. */
  private endAiTurn(e: Entity) {
    if (e.team === 'hero' && this.onPoison(e) && e.alive) { this.poisonHit(e); if (this.checkEnd()) return; }
    e.taunt = 0; e.rooted = 0; if (e.mark) e.mark--;
    if (e.team !== 'hero' && e.alive && this.onPoison(e)) this.poisonHit(e);
    this.checkEnd();
  }

  /** Nouveau tour de table : les têtes d'Hydre tranchées repoussent. */
  newRound() {
    for (const e of this.ents) {
      if (e.alive || !(e.regrow > 0)) continue;
      e.regrow--;
      if (e.regrow === 0) {
        let x = e.x, y = e.y;
        if (!free(this.board, x, y)) {
          const c = this.walkCells(() => true).sort((a, b) => manh(a.x, a.y, e.x, e.y) - manh(b.x, b.y, e.x, e.y))[0];
          if (!c) continue;
          x = c.x; y = c.y;
        }
        e.x = x; e.y = y; e.alive = true; e.hp = Math.round(e.maxHp * 0.6); e.dots = []; e.mark = 0;
        this.emit({ type: 'regrow', e });
      }
    }
  }

  // ------------------------------------------------------------------ morts

  kill(e: Entity) {
    e.alive = false;
    this.emit({ type: 'kill', e });
    const K = KINDS[e.kind];
    // une tête repousse 2 fois au plus ; achevée au feu, elle ne repousse pas
    if (K.anchored && e.kind === 'hydra') { e.regrows = (e.regrows || 0) + 1; e.regrow = e._fire || e.regrows > HYDRA_REGROWS ? 0 : 2; }
    if (K.explode) this.explode(e);
    if (K.next && e.team === 'mob') this.wardenMorph(e);
    if (K.split && e.team === 'mob') this.splitInto(e, K.split);
    // un crâne hanté se relève une fois : ni butin ni expérience avant sa vraie mort
    if (K.undying && !e.regrows && !e._fire) { e.regrows = 1; e.regrow = 1; return; }
    if (e.team === 'mob') {
      this.dropLoot(e);
      const xp = xpFor(e.kind, this.wave);
      for (const h of this.party) {
        if (!h.alive) continue;
        h.xp += xp;
        // chaque niveau gagné soigne 10 % des PV max
        while (h.xp >= xpNeed(h.lvl)) { h.xp -= xpNeed(h.lvl); h.lvl++; h.pend++; this.emit({ type: 'levelup', e: h }); this.heal(h, Math.round(h.maxHp * 0.1), true); }
      }
      this.kills++;
      this.score += (e.boss ? 600 : 120) * this.wave;
    }
  }

  /** Un slime se divise : deux petits slimes sur les cases libres les plus proches. */
  private splitInto(e: Entity, kind: string) {
    if (this.result !== 'play') return;
    const cells = this.walkCells(() => true).sort((a, b) => manh(a.x, a.y, e.x, e.y) - manh(b.x, b.y, e.x, e.y)).slice(0, 2);
    for (const c of cells) {
      const m = makeEntity(this.factory, kind, c.x, c.y, 'mob', e.lvl);
      this.ents.push(m); this.order.push(m); this.emit({ type: 'summon', e: m });
    }
  }

  private explode(e: Entity) {
    if (this.result !== 'play') return;
    const ex = KINDS[e.kind].explode!;
    this.emit({ type: 'explode', e });
    for (let y = e.y - ex.r; y <= e.y + ex.r; y++) for (let x = e.x - ex.r; x <= e.x + ex.r; x++) {
      if (manh(x, y, e.x, e.y) > ex.r) continue;
      const o = entAt(this.board, x, y);
      if (o && o !== e && o.alive) this.damage(e, o, this.rng.int(ex.dmg[0], ex.dmg[1]), { raw: true });
    }
  }

  private dropLoot(e: Entity) {
    const got: Record<string, number> = {};
    for (const [k, [a, b]] of Object.entries(LOOT[e.kind] || {})) got[k] = this.rng.int(a, b);
    if (this.rng.next() < 0.35) got.pierre = (got.pierre || 0) + 1;
    if (this.rng.next() < 0.05) got.cristal = (got.cristal || 0) + 1;
    if (e.elite && this.rng.next() < 0.2) got.eclat = (got.eclat || 0) + 1;
    for (const [k, n] of Object.entries(got)) this.loot[k] = (this.loot[k] || 0) + n;
    this.emit({ type: 'loot', e, got });
  }

  /** PV du Gardien : +50 % par héros au-delà du premier. */
  wardenScale() { return 1 + 0.5 * ((this.party.length || 1) - 1); }

  private wardenMorph(e: Entity) {
    const nk = KINDS[e.kind].next!, K = KINDS[nk];
    const n = makeEntity(this.factory, nk, e.x, e.y, 'mob', 1);
    n.hp = n.maxHp = Math.round(K.hp * this.wardenScale());
    if (K.shell) { n.shield = Math.round(n.maxHp * K.shell); n.shieldBy = 0; n.shellT = 0; }
    this.ents.push(n); this.order.push(n);
    for (const k of K.summon || []) {
      const s = this.rng.shuffle(this.walkCells((x, y) => manh(x, y, e.x, e.y) <= 3))[0];
      if (s) { const m = makeEntity(this.factory, k, s.x, s.y, 'mob', 2); this.ents.push(m); this.order.push(m); this.emit({ type: 'summon', e: m }); }
    }
    this.emit({ type: 'morph', from: e, to: n });
  }

  // ------------------------------------------------------------------ actions

  /** Déplacement le long d'un chemin déjà validé ; dépense l'énergie. */
  move(e: Entity, path: P[]) {
    const cost = pathCost(this.board, e, path);
    for (const [x, y] of path) { e.x = x; e.y = y; }
    // Pied léger : le premier déplacement de chaque combat ne coûte rien
    if (e.trait === 'leger' && !e.legerUsed) e.legerUsed = true; else spend(e, cost, 'pm');
    e.movedTurn = true;
    this.emit({ type: 'move', e, path, how: 'walk' });
  }

  /** Action d'un humain : déplacement vers (x, y). Renvoie false si impossible. */
  humanMove(x: number, y: number) {
    const e = this.cur;
    if (!this.waitingHuman() || !e) return false;
    const p = pathTo(this.board, reachOf(this.board, e), x, y);
    if (!p || !p.length) return false;
    this.move(e, p);
    return true;
  }

  /** Action d'un humain : sort `sid` sur (x, y). */
  humanCast(sid: string, x: number, y: number) {
    const e = this.cur;
    if (!this.waitingHuman() || !e) return false;
    const sp = SPELLS[sid];
    if (!sp || !(e.spells.includes(sid) || (sp.item && this.bag[sid] > 0)) || !canCast(this.board, e, sid, sp, x, y, e.x, e.y, this.bag)) return false;
    this.castSpell(e, sid, x, y);
    this.checkEnd();
    return true;
  }

  /** Action d'un humain : fin du tour (la flaque de poison pique). */
  humanEndTurn() {
    const e = this.cur;
    if (!this.waitingHuman() || !e) return false;
    if (this.onPoison(e)) { this.poisonHit(e); if (this.checkEnd()) return true; }
    this.nextTurn();
    this.advance();
    return true;
  }

  /** Lance un sort et applique tous ses effets, dans l'ordre du prototype. */
  castSpell(c: Entity, sid: string, tx: number, ty: number) {
    const sp = SPELLS[sid];
    spend(c, sp.cost, 'pa');
    if (sp.cd) c.cd[sid] = sp.cd;
    c.casts[sid] = (c.casts[sid] || 0) + 1;
    if (sp.item) this.bag[sid]--;
    this.emit({ type: 'cast', c, sid, tx, ty });
    if (sp.fx === 'leap') { c.x = tx; c.y = ty; this.emit({ type: 'move', e: c, path: [[tx, ty]], how: 'leap' }); }
    const cells = sp.target === 'self' || sp.fx === 'leap' ? areaCells(this.board, sp, c.x, c.y) : areaCells(this.board, sp, tx, ty, c.x, c.y);
    let dealt = 0;
    const movers: Entity[] = [];
    for (const [x, y] of cells) {
      const e = entAt(this.board, x, y);
      if (!e) continue;
      if (sp.dmg && e.team !== c.team) {
        let base = this.rng.int(sp.dmg[0], sp.dmg[1]);
        if (sp.execute && e.hp < e.maxHp * 0.4) base = Math.round(base * 2.5);
        dealt += this.damage(c, e, base, { fire: sp.fx === 'fire' }) || 0;
        if (c.bleedChance && e.alive && this.rng.next() < c.bleedChance) { e.dots.push({ dmg: 4, turns: 2, src: c.id }); this.emit({ type: 'status', e, what: 'bleed' }); }
        if (sp.refund && !e.alive && c.alive) { c.en += sp.refund; this.emit({ type: 'energy', e: c, amount: sp.refund, reason: 'refund' }); }
      }
      if (sp.heal && e.team === c.team && e.alive) {
        this.heal(e, Math.round(this.rng.int(sp.heal[0], sp.heal[1]) * (c.healMul || 1) * (c.trait === 'triage' && e.hp < e.maxHp * 0.5 ? 1.3 : 1)));
        if (c.shieldOnHeal) { e.shield = Math.max(e.shield, c.shieldOnHeal); e.shieldBy = c.id; }
      }
      if (sp.effect === 'energy' && (e === c || (sp.target === 'ally' && e.team === c.team && e.alive))) { e.en += 3; if (e !== c) this.emit({ type: 'energy', e, amount: 3, reason: 'adrenaline' }); }
      if (sp.shield && e.team === c.team && e.alive) { const v = this.rng.int(sp.shield[0], sp.shield[1]); e.shield = Math.max(e.shield, v); e.shieldBy = c.id; }
      if (sp.effect === 'farsight' && e === c) { c.farsight = 2; this.emit({ type: 'status', e: c, what: 'farsight' }); }
      if (sp.effect === 'rage' && e.team === c.team && e.alive) { e.buff = sp.buff || 0.25; e.buffBy = c.id; }
      if ((sp.effect === 'push' || sp.effect === 'pull') && e.team !== c.team) movers.push(e);
      if ((sp.effect === 'swap' || sp.effect === 'recall') && e.team === c.team && e !== c) movers.push(e);
      if (e.alive) {
        if (sp.effect === 'guard' && e.team === c.team && e !== c) e.guardBy = c.id;
        if (sp.effect === 'hot' && e.team === c.team) { e.hots = e.hots.filter(h => h.src !== c.id); e.hots.push({ heal: Math.round((sp.hot ?? 7) * (c.healMul || 1)), turns: 3, src: c.id }); }
        if (sp.effect === 'root' && e.team !== c.team) e.rooted = 1;
        if (sp.effect === 'dot' && e.team !== c.team) { const [dd, dt] = sp.dot || [5, 3]; e.dots = e.dots.filter(d => d.src !== c.id); e.dots.push({ dmg: dd, turns: dt, src: c.id }); }
        if (sp.effect === 'cleanse' && e.team === c.team) e.dots = [];
        if (sp.effect === 'mark' && e.team !== c.team) e.mark = 2;
        if (sp.effect === 'sap' && e.team !== c.team && e.alive) e.sapped = 3;
        if (sp.effect === 'stun' && e.team !== c.team && e.alive && !e.boss) e.stunned = 1;
        if (sp.effect === 'riposte' && e === c) e.riposte = 1;
        if (sp.effect) this.emit({ type: 'status', e, what: sp.effect });
      }
      if (sp.effect === 'taunt' && e.team !== c.team && e.alive) e.taunt = c.id;
    }
    for (const e of movers) {
      if (!e.alive) continue;
      if (sp.effect === 'push') this.knock(c, e, 2);
      else if (sp.effect === 'pull') this.hook(c, e);
      else if (sp.effect === 'swap') this.swapPlaces(c, e);
      else if (sp.effect === 'recall') this.recallAlly(c, e);
    }
    if (sp.effect === 'summon' && free(this.board, tx, ty)) {
      // ce que le lanceur appelle (Moustique par défaut) ; une construction (barricade) ne joue pas
      const k = KINDS[c.kind]?.summon?.[0] ?? (c.kind === 'inge' ? 'barricade' : 'tadpole');
      const t = makeEntity(this.factory, k, tx, ty, c.team, this.wave);
      if (c.team === 'hero') { t.controller = 'ai'; t.owner = c.owner; }
      this.ents.push(t); if (!KINDS[k].construct) this.order.push(t);
      this.emit({ type: 'summon', e: t });
    }
    if (sp.effect === 'revive') {
      const d = this.ents.find(x => !x.alive && x.team === c.team && x.x === tx && x.y === ty && !KINDS[x.kind]?.construct);
      if (d && !entAt(this.board, tx, ty)) { d.alive = true; d.hp = Math.max(1, Math.round(d.maxHp * 0.3)); d.dots = []; this.emit({ type: 'revive', e: d }); }
    }
    if (sp.drain && dealt > 0 && c.alive) { const h = Math.round(dealt * sp.drain); if (h > 0) this.heal(c, h); }
  }

  /** Poussée de `n` cases ; un obstacle inflige un choc. */
  private knock(c: Entity, e: Entity, n: number) {
    if (e.anchored || e.trait === 'enracine') return;
    const dx = Math.sign(e.x - c.x), dy = Math.sign(e.y - c.y), path: P[] = [];
    for (let i = 0; i < n; i++) {
      const nx = e.x + dx, ny = e.y + dy;
      if (!free(this.board, nx, ny)) {
        if (path.length) this.emit({ type: 'move', e, path, how: 'push' });
        const rest = n - i, o = entAt(this.board, nx, ny), div = c.dmgMul + (c.buff || 0);
        this.damage(c, e, (6 * rest) / div);
        if (o && o.alive && o.team !== c.team) this.damage(c, o, (3 * rest) / div);
        return;
      }
      e.x = nx; e.y = ny; path.push([nx, ny]);
      if (cell(this.board, nx, ny)!.t === 'p' && !e.mudproof) { this.emit({ type: 'move', e, path: path.splice(0), how: 'push' }); this.poisonHit(e); if (!e.alive) return; }
    }
    if (path.length) this.emit({ type: 'move', e, path, how: 'push' });
  }

  /** Attraction jusqu'au contact du lanceur. */
  private hook(c: Entity, e: Entity) {
    if (e.anchored || e.trait === 'enracine') return;
    const dx = Math.sign(c.x - e.x), dy = Math.sign(c.y - e.y), path: P[] = [];
    while (manh(e.x, e.y, c.x, c.y) > 1) {
      const nx = e.x + dx, ny = e.y + dy;
      if (!free(this.board, nx, ny)) break;
      e.x = nx; e.y = ny; path.push([nx, ny]);
    }
    if (path.length) this.emit({ type: 'move', e, path, how: 'pull' });
  }

  private swapPlaces(c: Entity, a: Entity) {
    const [cx, cy, ax, ay] = [c.x, c.y, a.x, a.y];
    c.x = ax; c.y = ay; a.x = cx; a.y = cy;
    this.emit({ type: 'move', e: c, path: [[ax, ay]], how: 'swap' });
    this.emit({ type: 'move', e: a, path: [[cx, cy]], how: 'swap' });
    c.shield = Math.max(c.shield, 10); c.shieldBy = c.id;
  }

  private recallAlly(c: Entity, a: Entity) {
    let best: P | null = null, bd = 1e9;
    for (const [dx, dy] of DIRS) {
      const x = c.x + dx, y = c.y + dy;
      if (free(this.board, x, y)) { const d = manh(x, y, a.x, a.y); if (d < bd) { bd = d; best = [x, y]; } }
    }
    if (!best) return;
    a.x = best[0]; a.y = best[1];
    this.emit({ type: 'move', e: a, path: [best], how: 'recall' });
  }

  // ------------------------------------------------------------------ IA

  nearestFoe(e: Entity) {
    let b: Entity | null = null, bd = 1e9;
    for (const f of this.ents) if (f.alive && f.team !== e.team) { const d = manh(e.x, e.y, f.x, f.y); if (d < bd) { bd = d; b = f; } }
    return b;
  }
  weakestAlly(e: Entity) {
    let b: Entity | null = null, br = 2;
    for (const a of this.ents) if (a.alive && a.team === e.team && a !== e) { const r = a.hp / a.maxHp; if (r < br) { br = r; b = a; } }
    return b;
  }

  /** Meilleure action (sort + case de départ) pour `e`, ou null. */
  aiPlan(e: Entity): { score: number; sid: string; sp: SpellDef; tx: number; ty: number; cost: number; path: P[] } | null {
    const b = this.board, en = apOf(e), reach = reachOf(b, e);
    const foes = this.ents.filter(f => f.alive && f.team !== e.team), allies = this.ents.filter(f => f.alive && f.team === e.team);
    const tauntBy = e.taunt ? foes.find(f => f.id === e.taunt) || null : null;
    const targets = tauntBy ? [tauntBy] : foes;
    let best: ReturnType<Battle['aiPlan']> = null;
    for (const [k, d] of reach.dist) {
      const cx = k % b.cols, cy = (k / b.cols) | 0;
      const nf = Math.min(...foes.map(f => manh(cx, cy, f.x, f.y)));
      for (const sid of e.spells) {
        const sp = SPELLS[sid];
        if (en - d < sp.cost || (e.cd[sid] || 0) > 0) continue;
        let cands: P[];
        if (sp.target === 'self') cands = [[cx, cy]];
        else if (sp.target === 'ally' && e.team === 'hero' && ['rage', 'guard', 'swap', 'recall'].includes(sp.effect ?? '')) cands = allies.filter(a => !KINDS[a.kind]?.construct).map(a => (a === e ? [cx, cy] : [a.x, a.y]) as P);
        else if (sp.target === 'ally') cands = allies.filter(a => a.hp < a.maxHp * 0.75).map(a => (a === e ? [cx, cy] : [a.x, a.y]) as P);
        else if (sp.target === 'empty' && (e.team === 'hero' || sp.fx === 'leap') && sp.maxR > 1) {
          // bonds, charges et replis : toutes les cases libres à portée
          cands = [];
          for (let y = cy - sp.maxR; y <= cy + sp.maxR; y++) for (let x = cx - sp.maxR; x <= cx + sp.maxR; x++) { const dd = manh(x, y, cx, cy); if (dd >= sp.minR && dd <= sp.maxR) cands.push([x, y]); }
        }
        else if (sp.target === 'empty') cands = DIRS.map(([dx, dy]) => [cx + dx, cy + dy] as P);
        else if (sp.target === 'dead') cands = this.ents.filter(d => !d.alive && d.team === e.team && !KINDS[d.kind]?.construct).map(d => [d.x, d.y] as P);
        else if (e.team === 'hero' && sp.target === 'cell' && sp.heal) cands = allies.filter(a => a.hp < a.maxHp * 0.8).map(a => (a === e ? [cx, cy] : [a.x, a.y]) as P);
        else cands = targets.map(f => [f.x, f.y] as P);
        for (const [tx, ty] of cands) {
          if (!canCast(b, e, sid, sp, tx, ty, cx, cy, this.bag)) continue;
          let val = 0;
          if (sp.dmg) {
            const avg = (sp.dmg[0] + sp.dmg[1]) / 2; let hitT = false;
            for (const [ax, ay] of areaCells(b, sp, tx, ty, cx, cy)) {
              const o = ax === e.x && ay === e.y ? null : entAt(b, ax, ay);
              if (o && o.team !== e.team) {
                let v = avg + (1 - o.hp / o.maxHp) * 3 - Math.min(o.shield, avg) * 0.5;
                // une tête d'Hydre se cautérise au feu : sinon, l'achever ne sert à rien (elle repousse)
                if (e.team === 'hero' && o.kind === 'hydra') { if (sp.fx === 'fire') v *= 1.6; else if (o.hp <= avg * e.dmgMul) v *= 0.15; }
                // poison et saignement : la suite des dégâts compte aussi (si la cible n'en porte pas déjà)
                if (e.team === 'hero' && sp.effect === 'dot' && !o.dots.some(x => x.src === e.id)) { const [dd, dt] = sp.dot || [5, 3]; v += Math.min(dd * dt, o.hp) * 0.6; }
                val += v;
                if (o === tauntBy) hitT = true;
              }
            }
            if (tauntBy && !hitT) val = 0;
          }
          if (sp.heal) { const o = tx === cx && ty === cy ? e : entAt(b, tx, ty); if (o) val += Math.min(o.maxHp - o.hp, (sp.heal[0] + sp.heal[1]) / 2) * 1.3; }
          if (sp.effect === 'summon') val = e.team === 'hero' ? (foes.some(f => manh(f.x, f.y, tx, ty) <= 3) ? 12 : 0) : this.mobs().length < 9 ? 14 : 0;
          if (sp.effect === 'revive') val = 40;
          if (sp.effect === 'stun') { const o = entAt(b, tx, ty); val = o && o.team !== e.team && !o.boss && !o.stunned ? 6 + Math.min(14, o.maxHp / 6) : 0; }
          if (sp.effect === 'energy' && sp.target === 'ally') { const o = entAt(b, tx, ty); val = o && o !== e ? 9 : 0; }
          if (e.team === 'hero' && !sp.dmg && !sp.heal && !sp.shield) val = Math.max(val, this.aiUtility(e, sp, tx, ty, cx, cy, foes, allies));
          // repli : quitter le contact quand on préfère la distance
          if (e.team === 'hero' && sp.target === 'empty' && !sp.dmg && (e.ai === 'ranged' || e.ai === 'support' || e.stance === 'prudent')) {
            const near = (x: number, y: number) => Math.min(...foes.map(f => manh(x, y, f.x, f.y)));
            val = near(cx, cy) <= 1 && near(tx, ty) >= 3 ? 11 : 0;
          }
          if (e.team === 'hero') {
            if (sp.shield) {
              const o = tx === cx && ty === cy ? e : entAt(b, tx, ty);
              if (o && o.team === e.team && !(o.shield > 0)) {
                const ox = o === e ? cx : o.x, oy = o === e ? cy : o.y;
                if (foes.some(f => manh(f.x, f.y, ox, oy) <= 3)) val += ((sp.shield[0] + sp.shield[1]) / 2) * 0.8 * (1.4 - o.hp / o.maxHp);
              }
            }
            const st = e.stance || 'agressif';
            if (sp.heal) val *= st === 'soutien' ? 1.6 : 1;
            if (sp.dmg) val *= st === 'agressif' ? 1.2 : st === 'soutien' ? 0.8 : 1;
            if (sp.dmg && st === 'protecteur') { const w = this.weakestAlly(e); if (w && manh(tx, ty, w.x, w.y) <= 2) val *= 1.35; }
          }
          if (val <= 0) continue;
          let score = val * 10 - d * 0.6;
          if (e.ai === 'ranged' || e.ai === 'support') score += nf * 1.2;
          if (e.team === 'hero' && e.stance === 'prudent' && nf <= 1) score -= 12;
          const cl = cell(b, cx, cy);
          if (cl && cl.t === 'p' && !e.mudproof) score -= 30;
          if (!best || score > best.score) best = { score, sid, sp, tx, ty, cost: d, path: pathTo(b, reach, cx, cy) || [] };
        }
      }
    }
    return best;
  }

  /**
   * Valeur des sorts sans dégâts ni soin direct, pour les héros joués par l'IA :
   * provocation, protection, interposition, hymne et cri de guerre, régénération, racines, rappel, marque, riposte, œil de faucon.
   */
  private aiUtility(e: Entity, sp: SpellDef, tx: number, ty: number, cx: number, cy: number, foes: Entity[], allies: Entity[]): number {
    const at = (x: number, y: number) => (x === cx && y === cy ? e : entAt(this.board, x, y));
    const o = at(tx, ty), sturdy = e.hp > e.maxHp * 0.5;
    const threatened = (a: Entity, r = 2) => foes.some(f => manh(f.x, f.y, a === e ? cx : a.x, a === e ? cy : a.y) <= r);
    const fragile = allies.filter(a => a !== e && !KINDS[a.kind]?.construct && a.hp < a.maxHp * 0.6 && threatened(a));
    switch (sp.effect) {
      case 'taunt':
        if (sp.target === 'self') { const n = foes.filter(f => manh(f.x, f.y, cx, cy) <= (sp.area?.r ?? 2) && f.taunt !== e.id).length; return sturdy && n >= 2 ? 5 * n : 0; }
        return o && o.team !== e.team && sturdy && o.taunt !== e.id && fragile.some(a => manh(a.x, a.y, o.x, o.y) <= 2) ? 11 : 0;
      case 'guard': return o && o !== e && o.team === e.team && !o.guardBy && sturdy && threatened(o) ? 7 + (1 - o.hp / o.maxHp) * 10 : 0;
      case 'swap': return o && o !== e && o.team === e.team && o.hp < o.maxHp * 0.45 && threatened(o, 1) && e.hp > e.maxHp * 0.65 ? 12 : 0;
      case 'recall': return o && o !== e && o.team === e.team && o.hp < o.maxHp * 0.45 && threatened(o, 1) ? 12 : 0;
      case 'rage': {
        const canHit = (a: Entity) => a.spells.some(s => SPELLS[s]?.dmg) && threatened(a, 4) && !(a.buff > 0);
        if (sp.target === 'self') { const n = allies.filter(a => manh(a === e ? cx : a.x, a === e ? cy : a.y, cx, cy) <= (sp.area?.r ?? 2) && canHit(a)).length; return n >= 2 ? 4 * n : 0; }
        return o && o.team === e.team && canHit(o) ? 8 : 0;
      }
      case 'hot': return o && o.team === e.team && !o.hots.some(h => h.src === e.id) && o.hp < o.maxHp * 0.75 ? Math.min(o.maxHp - o.hp, (sp.hot ?? 7) * 3) * 0.8 : 0;
      case 'root': return o && o.team !== e.team && !o.rooted && o.ai === 'melee' && !o.anchored && allies.some(a => { const d = manh(a.x, a.y, o.x, o.y); return d >= 2 && d <= 4; }) ? 8 : 0;
      case 'mark': return o && o.team !== e.team && !o.mark && o.hp > 15 ? 5 + Math.min(8, o.maxHp / 15) : 0;
      case 'riposte': { const n = foes.filter(f => manh(f.x, f.y, cx, cy) <= 1).length; return !e.riposte && n ? 5 + 3 * n : 0; }
      case 'farsight': return !e.farsight && e.spells.some(s => SPELLS[s]?.boost) && Math.min(...foes.map(f => manh(cx, cy, f.x, f.y))) >= 5 ? 7 : 0;
    }
    return 0;
  }

  /** Chemin pour se rapprocher (ou garder ses distances) quand aucun sort n'est utile. */
  aiApproach(e: Entity): P[] | null {
    const b = this.board;
    const tb = e.taunt ? this.ents.find(f => f.alive && f.id === e.taunt) || null : null;
    const wk = e.team === 'hero' && (e.stance === 'protecteur' || e.stance === 'soutien') ? this.weakestAlly(e) : null;
    let foe = tb || this.nearestFoe(e);
    if (!foe) return null;
    if (!tb && wk && e.stance === 'protecteur') foe = this.nearestFoe(wk) || foe;
    const reach = reachOf(b, e);
    const fd = bfs(b, foe.x, foe.y, 80, (x, y) => { if (!walkable(b, x, y)) return false; const o = entAt(b, x, y); return !o || o === e; });
    const canAtk = e.spells.some(s => SPELLS[s].dmg && apOf(e) >= SPELLS[s].cost && !((e.cd[s] || 0) > 0));
    let best: number | null = null, bs = 1e9;
    for (const [k, d] of reach.dist) {
      const x = k % b.cols, y = (k / b.cols) | 0;
      const f = fd.dist.has(k) ? fd.dist.get(k)! : manh(x, y, foe.x, foe.y) + 8;
      let s: number;
      if (e.ai === 'melee') s = f;
      else if (!canAtk) s = -f;
      else s = Math.abs(f - (e.stance === 'prudent' ? 4.5 : 3.5));
      if (wk && e.stance === 'soutien') s += Math.max(0, manh(x, y, wk.x, wk.y) - 2) * 0.8;
      s += d * 0.01;
      const cl = cell(b, x, y)!;
      if (cl.t === 'p' && !e.mudproof) s += 4;
      if (s < bs) { bs = s; best = k; }
    }
    if (best == null) return null;
    return pathTo(b, reach, best % b.cols, (best / b.cols) | 0);
  }

  /** Tour complet de l'IA : jusqu'à 4 sorts, puis un dernier déplacement. */
  aiTurn(e: Entity) {
    for (let i = 0; i < 4; i++) {
      const plan = this.aiPlan(e);
      if (!plan) break;
      if (plan.path.length) { for (const [x, y] of plan.path) { e.x = x; e.y = y; } spend(e, plan.cost, 'pm'); this.emit({ type: 'move', e, path: plan.path, how: 'walk' }); }
      this.castSpell(e, plan.sid, plan.tx, plan.ty);
      if (this.result !== 'play' || this.checkEnd()) return;
      if (!this.heroes().length) return;
    }
    if (mpOf(e) > 0 && e.alive) {
      const p = this.aiApproach(e);
      if (p && p.length) this.move(e, p);
    }
  }

  /** Intention du prochain tour d'un monstre, simulée sans rien changer à l'état. */
  predictIntent(e: Entity) {
    const sEn = e.en, sCd = { ...e.cd }, sCa = e.casts;
    e.casts = {};
    e.en = e.maxEn;
    for (const k in e.cd) e.cd[k] = Math.max(0, e.cd[k] - 1);
    let it: Intent = { kind: 'wait', path: [] };
    try {
      const plan = this.aiPlan(e);
      if (plan) {
        const sp = plan.sp, d = plan.cost, dest: P = plan.path.length ? plan.path[plan.path.length - 1] : [e.x, e.y];
        const n = sp.cd ? 1 : Math.max(1, Math.min(RULES.limits && sp.perTurn ? sp.perTurn : 3, Math.floor((e.en - d) / sp.cost)));
        const cells = sp.target === 'self' ? areaCells(this.board, sp, dest[0], dest[1]) : areaCells(this.board, sp, plan.tx, plan.ty, dest[0], dest[1]);
        it = { kind: sp.effect === 'summon' ? 'summon' : sp.heal ? 'heal' : 'attack', sid: plan.sid, path: plan.path, dest, tx: plan.tx, ty: plan.ty, cells, n };
        if (sp.dmg) {
          const v = cells.map(([x, y]) => entAt(this.board, x, y)).filter((o): o is Entity => !!o && o.team !== e.team);
          it.victims = v; it.hitsHero = v.filter(o => o.team === 'hero').length;
          it.min = Math.round(sp.dmg[0] * e.dmgMul); it.max = Math.round(sp.dmg[1] * e.dmgMul);
        } else it.healT = plan.tx === dest[0] && plan.ty === dest[1] ? e : entAt(this.board, plan.tx, plan.ty);
        // énergie restante : le monstre se repositionne (les archers reculent)
        const left = e.en - d - n * sp.cost;
        if (left > 0) {
          const ox = e.x, oy = e.y;
          e.x = dest[0]; e.y = dest[1]; e.en = left;
          if (sp.cd) e.cd[plan.sid] = sp.cd;
          e.casts[plan.sid] = n;
          const p2 = this.aiApproach(e);
          e.x = ox; e.y = oy;
          if (p2 && p2.length) { it.after = p2; it.final = p2[p2.length - 1]; }
        }
      } else {
        const p = this.aiApproach(e);
        if (p && p.length) it = { kind: 'move', path: p, dest: p[p.length - 1] };
      }
    } finally { e.en = sEn; e.cd = sCd; e.casts = sCa; }
    e.intent = it;
    return it;
  }

  /** Recalcule les intentions de tous les monstres et la menace sur chaque héros. */
  refreshIntents() {
    this.threatBy = {};
    for (const m of this.mobs()) {
      if (m === this.cur) continue;
      const it = this.predictIntent(m);
      if (it.kind === 'attack' && it.victims) for (const v of it.victims) {
        if (v.team !== 'hero') continue;
        const t = this.threatBy[v.id] || (this.threatBy[v.id] = { min: 0, max: 0 });
        t.min += it.min! * it.n!; t.max += it.max! * it.n!;
      }
    }
  }
}
