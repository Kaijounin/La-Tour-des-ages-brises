// Création du héros : origine (petit bonus permanent) et trait de départ au choix selon la classe.

export interface OriginDef { n: string; f: string; icon: string; d: string; title: [string, string] }
/** Origines : nom (masculin, féminin), effet, titre du héros. */
export const ORIGINS: Record<string, OriginDef> = {
  soldat: { n: 'Soldat', f: 'Soldate', icon: '🪖', d: '+10 PV max.', title: ['Ancien soldat', 'Ancienne soldate'] },
  erudit: { n: 'Érudit', f: 'Érudite', icon: '📜', d: '+1 ⚡ au premier tour de chaque combat.', title: ['Érudit égaré', 'Érudite égarée'] },
  braconnier: { n: 'Braconnier', f: 'Braconnière', icon: '🏹', d: '+1 portée aux sorts à portée modifiable 🎯.', title: ['Braconnier', 'Braconnière'] },
  herboriste: { n: 'Herboriste', f: 'Herboriste', icon: '🌿', d: 'Une potion offerte à chaque départ en expédition.', title: ['Herboriste', 'Herboriste'] },
  marchand: { n: 'Marchand', f: 'Marchande', icon: '💰', d: 'Commence avec des matériaux : 4 herbes, 4 laines, 4 pierres, 4 plumes.', title: ['Marchand ruiné', 'Marchande ruinée'] }
};
export const MARCHAND_START: Record<string, number> = { herbe: 4, laine: 4, pierre: 4, plume: 4 };

/** Traits proposés au héros selon sa classe (Âme accrochée reste toujours possible). */
export const START_TRAITS: Record<string, string[]> = {
  tank: ['tenace', 'rempart', 'enracine'],
  prie: ['tenace', 'priere', 'vigilant'],
  lame: ['tenace', 'opportun', 'vampire'],
  arc: ['tenace', 'tirailleur', 'leger']
};

/** Apparence : couleur de base de chaque option (null = couleurs d'origine du dessin). */
export interface LookOpt { n: string; c: [number, number, number] | null }
export const LOOK_PARTS: { id: 'h' | 's' | 't' | 'b'; n: string; opts: LookOpt[] }[] = [
  { id: 'h', n: 'Cheveux', opts: [{ n: 'D\'origine', c: null }, { n: 'Noir', c: [42, 34, 40] }, { n: 'Brun', c: [104, 64, 38] }, { n: 'Roux', c: [186, 78, 34] }, { n: 'Blond', c: [226, 188, 92] }, { n: 'Blanc', c: [214, 214, 222] }, { n: 'Bleu', c: [52, 78, 150] }, { n: 'Vert', c: [52, 120, 74] }] },
  { id: 's', n: 'Peau', opts: [{ n: 'D\'origine', c: null }, { n: 'Claire', c: [236, 184, 160] }, { n: 'Mate', c: [198, 138, 98] }, { n: 'Brune', c: [142, 92, 60] }, { n: 'Foncée', c: [96, 62, 44] }] },
  { id: 't', n: 'Haut', opts: [{ n: 'D\'origine', c: null }, { n: 'Rouge', c: [168, 44, 44] }, { n: 'Bleu', c: [52, 74, 150] }, { n: 'Vert', c: [54, 120, 62] }, { n: 'Jaune', c: [206, 164, 52] }, { n: 'Violet', c: [108, 52, 140] }, { n: 'Noir', c: [48, 44, 54] }, { n: 'Blanc', c: [208, 208, 214] }] },
  { id: 'b', n: 'Bas', opts: [{ n: 'D\'origine', c: null }, { n: 'Rouge', c: [150, 40, 40] }, { n: 'Bleu', c: [48, 66, 136] }, { n: 'Vert', c: [50, 104, 58] }, { n: 'Brun', c: [110, 72, 44] }, { n: 'Violet', c: [96, 50, 124] }, { n: 'Noir', c: [40, 38, 46] }, { n: 'Gris', c: [130, 130, 136] }] }
];
/** Couleurs de chaque partie dans les dessins d'origine (aventurier, aventurière). */
export const LOOK_SRC: Record<string, Record<string, [number, number, number][]>> = {
  adv_m: { h: [[60, 41, 94], [44, 29, 72], [29, 17, 51], [34, 21, 58], [22, 13, 37]], s: [[229, 149, 159], [193, 106, 125]], t: [[50, 65, 127], [60, 84, 143], [40, 48, 112]], b: [[115, 115, 115], [89, 89, 89], [61, 61, 61], [149, 149, 149]] },
  adv_f: { h: [[110, 39, 73], [87, 23, 72], [49, 13, 53], [145, 60, 81]], s: [[229, 149, 159], [193, 106, 125]], t: [[42, 105, 87], [59, 128, 77]], b: [[34, 32, 40], [52, 51, 54], [18, 17, 21]] }
};
export interface Look { h: number; s: number; t: number; b: number }
