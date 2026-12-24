// Dégâts et soins. Les effets visuels et sonores ne sont pas ici : chaque étape
// est signalée par un événement que l'affichage (Phaser) traduit en animation.
import { KINDS } from '../data';
import { manh } from './grid';
import type { Rng } from './rng';
import type { Board, Entity } from './types';

export type CombatEvent =
  | { type: 'guard'; tgt: Entity; guard: Entity; amount: number }
  | { type: 'shield'; tgt: Entity; absorbed: number; broke: boolean }
  | { type: 'hit'; src: Entity; tgt: Entity; dmg: number; crit: boolean }
  | { type: 'energy'; e: Entity; amount: number; reason: 'crit' | 'surcadence' | 'refund' | 'debrouillarde' | 'adrenaline' }
  | { type: 'heal'; e: Entity; amount: number; quiet: boolean }
  | { type: 'tenace'; e: Entity }
  | { type: 'riposte'; src: Entity; tgt: Entity };

export interface CombatCtx {
  board: Board;
  rng: Rng;
  /** Appelé quand un combattant tombe (butin, explosion, formes du Gardien…). */
  kill: (e: Entity) => void;
  emit?: (ev: CombatEvent) => void;
}

export interface DamageOpts { raw?: boolean; redirect?: boolean; riposte?: boolean; fire?: boolean }

/** Soigne sans dépasser les PV max ; renvoie les PV réellement rendus. */
export function heal(ctx: CombatCtx, e: Entity, amt: number, quiet = false) {
  const real = Math.min(amt, e.maxHp - e.hp);
  e.hp += real;
  ctx.emit?.({ type: 'heal', e, amount: real, quiet });
  return real;
}

/**
 * Inflige `base` dégâts de `src` à `tgt`, dans l'ordre du prototype :
 * multiplicateurs → critique → marque → traits → réductions → protection → bouclier → PV → effets.
 * Renvoie les dégâts subis par les PV (0 si tout est absorbé).
 */
export function damage(ctx: CombatCtx, src: Entity, tgt: Entity, base: number, o: DamageOpts = {}): number {
  const { rng } = ctx, ents = ctx.board.ents;
  let dmg = o.raw ? Math.round(base) : Math.round(base * (src.dmgMul + (src.buff || 0)));
  const crit = !o.raw && rng.next() < src.crit + (src.trait === 'oeilsur' && tgt.mark ? 0.1 : 0);
  if (crit) dmg = Math.round(dmg * (1.5 + (src.critMul || 0)));
  if (tgt.mark && !o.redirect) dmg = Math.round(dmg * 1.3);
  if (src.trait === 'opportun' && !o.raw && (tgt.hp < tgt.maxHp * 0.5 || tgt.rooted || tgt.mark)) dmg = Math.round(dmg * 1.25);
  if (src.trait === 'tirailleur' && !o.raw && manh(src.x, src.y, tgt.x, tgt.y) >= 4) dmg = Math.round(dmg * 1.2);
  if (src.trait === 'sangfroid' && !o.raw && !src.movedTurn) dmg = Math.round(dmg * 1.25);
  if (src.finisher && !o.raw && tgt.hp < tgt.maxHp * 0.5) dmg = Math.round(dmg * (1 + src.finisher));
  if (tgt.team === 'hero' && !o.raw && ents.some(a => a.alive && a !== tgt && a.team === 'hero' && a.trait === 'rempart' && manh(a.x, a.y, tgt.x, tgt.y) === 1))
    dmg = Math.max(1, Math.round(dmg * 0.85));
  if (tgt.dr) dmg = Math.max(1, Math.round(dmg * (1 - tgt.dr)));
  if (tgt.flatRed && !o.raw) dmg = Math.max(1, dmg - tgt.flatRed);
  if (src.trait === 'pyromane' && o.fire) dmg = Math.round(dmg * 1.3);
  tgt._fire = !!o.fire;
  // Protection : le protecteur encaisse la moitié
  if (tgt.guardBy && !o.redirect) {
    const gd = ents.find(x => x.id === tgt.guardBy && x.alive);
    if (gd && gd !== tgt) {
      const half = Math.floor(dmg / 2);
      if (half > 0) { dmg -= half; ctx.emit?.({ type: 'guard', tgt, guard: gd, amount: half }); damage(ctx, src, gd, half, { raw: true, redirect: true }); }
    }
  }
  // carapace (Tortue géante) : le feu la brise d'un coup
  if (o.fire && tgt.shield > 0 && KINDS[tgt.kind]?.shell) { tgt.shield = 0; ctx.emit?.({ type: 'shield', tgt, absorbed: 0, broke: true }); }
  if (tgt.shield > 0) {
    const ab = Math.min(tgt.shield, dmg);
    tgt.shield -= ab; dmg -= ab;
    ctx.emit?.({ type: 'shield', tgt, absorbed: ab, broke: dmg <= 0 });
    if (dmg <= 0) return 0;
  }
  tgt.hp -= dmg;
  ctx.emit?.({ type: 'hit', src, tgt, dmg, crit });
  if (crit) {
    if (src.critEn && src.alive) { src.en += src.critEn; ctx.emit?.({ type: 'energy', e: src, amount: src.critEn, reason: 'crit' }); }
    if (src.critHeal && src.alive) heal(ctx, src, src.critHeal, true);
  }
  const steal = (src.steal || 0) + (src.trait === 'vampire' ? 0.1 : 0);
  if (src.team === 'hero' && steal > 0) { const h = Math.round(dmg * steal); if (h > 0) heal(ctx, src, h, true); }
  // épines : renvoie des dégâts à l'attaquant au contact (sans jamais l'achever)
  if (tgt.thorns && tgt.hp > 0 && !o.raw && src.alive && src !== tgt && src.hp > 1 && manh(src.x, src.y, tgt.x, tgt.y) === 1) damage(ctx, tgt, src, Math.min(tgt.thorns, src.hp - 1), { raw: true });
  if (tgt.hp <= 0 && tgt.trait === 'tenace' && !tgt.tenaceUsed) { tgt.hp = 1; tgt.tenaceUsed = true; ctx.emit?.({ type: 'tenace', e: tgt }); }
  if (tgt.hp > 0 && tgt.trait === 'blindage') { tgt.shield = Math.min(12, (tgt.shield || 0) + 3); tgt.shieldBy = tgt.id; }
  if (tgt.hp <= 0) {
    tgt.hp = 0;
    ctx.kill(tgt);
    if (src.trait === 'surcadence' && src.alive && src.team !== tgt.team) { src.en += 2; ctx.emit?.({ type: 'energy', e: src, amount: 2, reason: 'surcadence' }); }
  } else if (tgt.riposte && !o.riposte && !o.raw && src.alive && src !== tgt && manh(src.x, src.y, tgt.x, tgt.y) === 1) {
    // Riposte : contre-attaque au corps à corps
    ctx.emit?.({ type: 'riposte', src: tgt, tgt: src });
    damage(ctx, tgt, src, rng.int(8, 11), { riposte: true });
  }
  return dmg;
}
