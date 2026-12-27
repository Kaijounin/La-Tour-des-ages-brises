// Fiche de personnage : statistiques propres à la classe, puis ce qu'apportent les niveaux,
// puis l'équipement et les effets en cours (évènements de l'expédition).
import { KINDS } from '../data';
import { makeEntity, newFactory } from './entity';
import { replayPicks } from './progression';
import type { Entity } from './types';

export interface StatRow { icon: string; n: string; base: number; lv: number; gear: number; total: number; pct?: boolean }

const STATS: { icon: string; n: string; v: (e: Entity) => number; pct?: boolean }[] = [
  { icon: '❤️', n: 'PV max', v: e => e.maxHp },
  { icon: '⚡', n: 'Énergie par tour', v: e => e.maxEn },
  { icon: '🫙', n: "Réserve d'énergie", v: e => e.maxRes },
  { icon: '🏃', n: 'Initiative', v: e => (KINDS[e.kind].ini ?? 0) + (e.ini || 0) },
  { icon: '💪', n: 'Dégâts', v: e => e.dmgMul, pct: true },
  { icon: '🍀', n: 'Coups critiques', v: e => e.crit, pct: true },
  { icon: '💥', n: 'Dégâts des critiques', v: e => e.critMul || 0, pct: true },
  { icon: '💚', n: 'Soins et boucliers', v: e => e.healMul || 1, pct: true },
  { icon: '🎯', n: 'Portée en plus', v: e => e.range },
  { icon: '🛡️', n: 'Dégâts subis en moins', v: e => e.dr || 0, pct: true },
  { icon: '🪨', n: 'Dégât en moins par coup', v: e => e.flatRed || 0 },
  { icon: '🦈', n: 'Bonus sur cible blessée', v: e => e.finisher || 0, pct: true },
  { icon: '🩸', n: 'Vol de vie', v: e => e.steal, pct: true },
  { icon: '🌵', n: 'Épines', v: e => e.thorns || 0 },
  { icon: '♻️', n: 'Régénération', v: e => e.regen },
  { icon: '⚙️', n: '⚡ au premier tour', v: e => e.openEn || 0 },
  { icon: '🛡️', n: 'Bouclier en début de combat', v: e => e.startShield || 0 },
  { icon: '🔋', n: '⚡ par coup critique', v: e => e.critEn || 0 },
  { icon: '💞', n: 'Soin par coup critique', v: e => e.critHeal || 0 },
  { icon: '🥾', n: 'Boue sans effet', v: e => e.mudproof || 0 }
];

/** Lignes de la fiche : classe | niveaux | équipement et effets | total (seulement les statistiques utiles). */
export function statSheet(e: Entity): StatRow[] {
  const base = makeEntity(newFactory(), e.kind, 0, 0, 'hero'), lv = makeEntity(newFactory(), e.kind, 0, 0, 'hero');
  replayPicks(lv, e.picks || []);
  return STATS.map(s => {
    const b = s.v(base), l = s.v(lv), t = s.v(e);
    return { icon: s.icon, n: s.n, base: b, lv: l - b, gear: t - l, total: t, pct: s.pct };
  }).filter(r => r.base || r.total || r.lv || r.gear);
}
