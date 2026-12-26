// 💍 Anneaux : 4e emplacement d'équipement (compense la fusion, en pause).
// Bonus d'appoint, environ les deux tiers d'une amulette ; fabriqués et améliorés comme les autres objets.
import { INT_MODS, ITEMS, SLOTS } from './items.generated';
import type { ItemDef } from './types';

export const RINGS: ItemDef[] = [
  { id: 'a_pierre', slot: 'anneau', i: '🪨', n: 'Anneau de pierre', d: '+8 PV max', mods: { hp: 8 }, cost: { pierre: 2, laine: 1 } },
  { id: 'a_plume', slot: 'anneau', i: '🪶', n: 'Anneau de plume', d: '+2 initiative', mods: { ini: 2 }, cost: { plume: 2, herbe: 1 } },
  { id: 'a_ecaille', slot: 'anneau', i: '🐚', n: "Anneau d'écaille", d: '−1 dégât sur chaque coup subi', mods: { flatRed: 1 }, cost: { ecaille: 2, vase: 1 } },
  { id: 'a_os', slot: 'anneau', i: '🦴', n: "Chevalière d'os", d: '+6 % de critique', mods: { crit: 0.06 }, cost: { os: 2, soie: 1 } },
  { id: 'a_requin', slot: 'anneau', i: '🦈', n: 'Anneau du requin', d: '+10 % de dégâts sur une cible sous la moitié de ses PV', mods: { finisher: 0.1 }, cost: { dent: 2, os: 1 } },
  { id: 'a_circuit', slot: 'anneau', i: '⚙️', n: 'Anneau-circuit', d: '+1 ⚡ au premier tour de chaque combat', mods: { openEn: 1 }, cost: { soie: 2, cristal: 1 } }
];

if (!ITEMS.some(i => i.id === 'a_pierre')) ITEMS.push(...RINGS);
(SLOTS as Record<string, string>).anneau = 'Anneau';
if (!INT_MODS.includes('openEn')) INT_MODS.push('openEn');
