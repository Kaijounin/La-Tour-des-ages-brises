// Quel bâtiment dessine chaque lieu de la carte, et à quelle taille (vue de dessus).
// Sans Phaser : partagé par le jeu et par l'éditeur de carte (editeur.html).

/** Bâtiment de chaque lieu (images libres) ; le pack privé peut les remplacer. */
export const PLACE_DEFAULT: Record<string, string> = {
  barracks: 'castle', altar: 'tower_blue', alch: 'house_purple', smith: 'castle', pigeon: 'tower_blue', chest: 'gold',
  'portal:foret': 'goblin_house', 'portal:marais': 'goblin_ruin', 'portal:grotte': 'mine',
  'house:a': 'house_red', 'house:b': 'house_yellow', 'house:c': 'house_purple', 'house:d': 'house_red', 'house:e': 'house_yellow', 'house:f': 'house_purple'
};
/** Clé de lieu d'un objet de la carte (portails et maisons ont une variante). */
export const placeKey = (o: { type: string; dg?: string; kind?: string }) => (o.type === 'portal' ? `portal:${o.dg}` : o.type === 'house' ? `house:${o.kind}` : o.type);
/** Échelle d'un bâtiment (multipliée par le zoom ; une case fait 64 px à l'échelle 1).
 *  Une seule échelle pour tous les bâtiments Tiny Swords : leurs tailles d'origine font foi (le plus large, l'Armurerie, tient sur 2 cases). */
export const buildingScale = (_type: string, bk: string) => (bk === 'castle' || bk === 'castle2' ? 0.42 : bk === 'gold' ? 0.75 : 0.7);
/** Le bâtiment s'appuie à 26 px sous le centre de la case, les récoltes à 22 px, les personnages à 18 px. */
export const FOOT = { building: 26, node: 22, unit: 18 } as const;
export const NODE_SCALE = 0.85;
