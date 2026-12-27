// Choix de statistique à chaque niveau (hors niveaux de sort).
import type { Entity } from '../core/types';
import { SPELLS } from './spells.generated';

export interface StatChoice {
  id: string; icon: string; n: string; d: string;
  ok: (h: Entity) => boolean;
  apply: (h: Entity) => void;
}

export const STAT_CHOICES: StatChoice[] = [
  { id: 'hp', icon: '❤️', n: 'Vitalité', d: '+12 PV max', ok: () => true, apply: h => { h.maxHp += 12; h.hp += 12; } },
  { id: 'dmg', icon: '💪', n: 'Puissance', d: '+8 % de dégâts', ok: () => true, apply: h => { h.dmgMul += 0.08; } },
  { id: 'crit', icon: '🍀', n: 'Précision', d: '+4 % de coups critiques', ok: h => h.crit < 0.5, apply: h => { h.crit += 0.04; } },
  { id: 'heal', icon: '💚', n: 'Ferveur', d: '+12 % de soins et boucliers', ok: h => h.spells.some(x => SPELLS[x].heal || SPELLS[x].shield), apply: h => { h.healMul = (h.healMul || 1) + 0.12; } },
  { id: 'res', icon: '🫙', n: 'Endurance', d: '+1 ⚡ gardé en réserve', ok: h => h.maxRes < 5, apply: h => { h.maxRes++; } },
  { id: 'en', icon: '⚡', n: 'Souffle', d: '+1 ⚡ par tour (2 fois max)', ok: h => h.lvEn < 2 && h.lvl >= 4, apply: h => { h.maxEn++; h.lvEn++; } },
  { id: 'range', icon: '🎯', n: 'Portée', d: '+1 portée aux sorts à portée modifiable 🎯 (2 fois max)', ok: h => h.range < 2 && h.spells.some(x => SPELLS[x].boost), apply: h => { h.range++; } }
];

/** Préférences de statistique de l'IA selon sa posture. */
export const STANCE_STAT_PREF: Record<string, string[]> = {
  agressif: ['dmg', 'crit', 'en'], protecteur: ['hp', 'res', 'dmg'], soutien: ['heal', 'hp', 'res'], prudent: ['range', 'dmg', 'crit']
};
