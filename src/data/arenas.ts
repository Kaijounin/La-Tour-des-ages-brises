// Arènes à plan fixe (étage 2, Musée d'Histoire) : 12 × 12 cases, les héros entrent à gauche (colonnes 0 à 2),
// les monstres à droite (colonnes 8 à 11). Images : pack Modern Interiors de LimeZu (privé, voir tools/assets/build_floor2.py).
//  - props : t « r » bloque le passage ET la ligne de vue (statue, squelette, caisse) ;
//            t « w » bloque seulement le passage (banc, cordon, massif bas).
//    x, y : case la plus à gauche de l'objet, sur sa rangée du bas ; w : largeur en cases (1 par défaut).
//  - art : décor du mur du fond (x : centre, en cases ; b : bas de l'image, en pixels sous le haut du mur de 128 px).
//  - mobs : monstres qui hantent la salle (tirés au hasard).

export interface ArenaProp { k: string; x: number; y: number; w?: number; t: 'r' | 'w' }
export interface ArenaDef {
  id: string; name: string; floor: string; wall: string;
  rug?: { f: string; x0: number; y0: number; x1: number; y1: number };
  art: { k: string; x: number; b: number }[];
  props: ArenaProp[];
  mobs: string[];
  mood?: 'night' | 'ember';
  /** Salle étroite : seules ces rangées existent (les autres sont du vide). */ band?: [number, number];
  /** Case où se tient le boss au début du combat (au milieu de la salle). */ bossAt?: [number, number];
}

const posts = (y: number, xs: number[]): ArenaProp[] => xs.map(x => ({ k: 'poteau', x, y, t: 'w' as const }));

export const ARENAS: Record<string, ArenaDef> = {
  hall: {
    id: 'hall', name: "Le Hall d'entrée", floor: 'hall', wall: 'hall', rug: { f: 'tapis', x0: 4, y0: 0, x1: 8, y1: 12 },
    art: [{ k: 'affiche1', x: 1, b: 96 }, { k: 'affiche2', x: 2, b: 96 }, { k: 'affiche3', x: 10, b: 96 }, { k: 'affiche4', x: 11, b: 96 }],
    props: [
      { k: 'guichet', x: 3, y: 0, w: 3, t: 'r' }, { k: 'guichet2', x: 7, y: 0, w: 3, t: 'r' },
      { k: 'tourniquet', x: 4, y: 3, t: 'w' }, { k: 'tourniquet', x: 7, y: 3, t: 'w' },
      { k: 'plante', x: 0, y: 0, t: 'r' }, { k: 'plante', x: 11, y: 0, t: 'r' }, { k: 'plante2', x: 0, y: 11, t: 'r' }, { k: 'plante2', x: 11, y: 11, t: 'r' },
      { k: 'banc', x: 3, y: 8, t: 'w' }, { k: 'banc', x: 8, y: 8, t: 'w' }, ...posts(6, [4, 7])
    ],
    mobs: ['m_chevalier', 'm_corbeau']
  },
  galerie: {
    id: 'galerie', name: 'La Galerie des Peintures', floor: 'galerie', wall: 'galerie',
    art: [{ k: 'tableau1', x: 1.5, b: 100 }, { k: 'tableau2', x: 3.3, b: 100 }, { k: 'tableau3', x: 5.2, b: 104 }, { k: 'tableau4', x: 6.8, b: 104 }, { k: 'tableau5', x: 8.6, b: 104 }, { k: 'tableau6', x: 10.4, b: 100 }],
    props: [
      { k: 'vase1', x: 3, y: 1, t: 'r' }, { k: 'vase2', x: 8, y: 1, t: 'r' }, { k: 'vase3', x: 3, y: 10, t: 'r' }, { k: 'vase4', x: 8, y: 10, t: 'r' },
      { k: 'banc', x: 5, y: 6, t: 'w' }, { k: 'banc', x: 6, y: 6, t: 'w' }, ...posts(3, [4, 5, 6, 7])
    ],
    mobs: ['m_spectre', 'm_chevalier', 'm_spectre', 'm_corbeau']
  },
  antiques: {
    id: 'antiques', name: 'Les Antiquités', floor: 'antiques', wall: 'antiques',
    art: [{ k: 'pilier', x: 0.5, b: 128 }, { k: 'pilier', x: 4, b: 128 }, { k: 'pilier', x: 8, b: 128 }, { k: 'pilier', x: 11.5, b: 128 }],
    props: [
      { k: 'statue1', x: 3, y: 2, t: 'r' }, { k: 'statue2', x: 8, y: 2, t: 'r' }, { k: 'statue3', x: 3, y: 9, t: 'r' }, { k: 'statue4', x: 8, y: 9, t: 'r' },
      { k: 'colonne', x: 5, y: 1, t: 'r' }, { k: 'colonne', x: 6, y: 1, t: 'r' }, { k: 'urne1', x: 4, y: 5, t: 'r' }, { k: 'urne2', x: 7, y: 6, t: 'r' },
      { k: 'statuette1', x: 5, y: 9, t: 'w' }, { k: 'statuette2', x: 6, y: 9, t: 'w' }
    ],
    mobs: ['m_faucheur', 'm_chevalier', 'm_spectre']
  },
  jardin: {
    id: 'jardin', name: 'Le Jardin des Insectes', floor: 'jardin', wall: 'jardin',
    art: [{ k: 'papillons1', x: 1.5, b: 96 }, { k: 'papillons2', x: 3, b: 96 }, { k: 'papillons3', x: 5.5, b: 112 }, { k: 'papillons4', x: 8, b: 96 }, { k: 'papillons5', x: 9.5, b: 96 }, { k: 'insectes', x: 11, b: 96 }],
    props: [
      { k: 'massif1', x: 3, y: 3, t: 'w' }, { k: 'massif4', x: 8, y: 3, t: 'w' }, { k: 'massif2', x: 4, y: 8, t: 'w' }, { k: 'massif3', x: 7, y: 8, t: 'w' },
      { k: 'plante', x: 0, y: 0, t: 'r' }, { k: 'plante', x: 11, y: 0, t: 'r' }, { k: 'plante2', x: 0, y: 11, t: 'r' }, { k: 'plante2', x: 11, y: 11, t: 'r' },
      { k: 'vitrine_ins1', x: 5, y: 2, t: 'r' }, { k: 'vitrine_ins2', x: 6, y: 2, t: 'r' }
    ],
    mobs: ['m_oeil', 'm_corbeau', 'm_oeil']
  },
  fossiles: {
    id: 'fossiles', name: 'La Salle des Fossiles', floor: 'fossiles', wall: 'fossiles',
    art: [{ k: 'panorama1', x: 3, b: 112 }, { k: 'panorama2', x: 9, b: 112 }],
    props: [
      { k: 'squelette1', x: 3, y: 4, w: 2, t: 'r' }, { k: 'squelette2', x: 7, y: 4, w: 2, t: 'r' }, { k: 'tricera', x: 5, y: 7, w: 2, t: 'r' },
      { k: 'fossiles1', x: 3, y: 10, w: 2, t: 'r' }, { k: 'fossiles2', x: 8, y: 10, w: 2, t: 'r' }, { k: 'petit_sq', x: 5, y: 1, w: 2, t: 'w' }
    ],
    mobs: ['m_molosse', 'm_garou', 'm_molosse']
  },
  reserves: {
    id: 'reserves', name: 'Les Réserves', floor: 'reserves', wall: 'reserves', mood: 'night',
    art: [{ k: 'fenetre', x: 2.5, b: 112 }, { k: 'fenetre', x: 6, b: 112 }, { k: 'fenetre', x: 9.5, b: 112 }],
    props: [
      { k: 'caisse', x: 0, y: 0, t: 'r' }, { k: 'caisse', x: 1, y: 0, t: 'r' }, { k: 'caisse2', x: 0, y: 1, t: 'r' },
      { k: 'caisse', x: 10, y: 0, t: 'r' }, { k: 'caisse', x: 11, y: 0, t: 'r' }, { k: 'caisse2', x: 11, y: 1, t: 'r' },
      { k: 'carton1', x: 3, y: 4, t: 'r' }, { k: 'drap1', x: 5, y: 3, t: 'r' }, { k: 'drap2', x: 6, y: 7, t: 'r' },
      { k: 'vitrine_vide1', x: 9, y: 9, t: 'r' }, { k: 'vitrine_vide2', x: 4, y: 10, t: 'r' }, { k: 'caisse3', x: 8, y: 5, t: 'w' }, { k: 'carton2', x: 7, y: 10, t: 'w' }
    ],
    mobs: ['m_garou', 'm_faucheur', 'm_molosse', 'm_spectre']
  },
  couloir: {
    id: 'couloir', name: 'Le Couloir des Bustes', floor: 'hall', wall: 'galerie', band: [4, 7], rug: { f: 'tapis', x0: 0, y0: 5, x1: 12, y1: 7 },
    art: [{ k: 'tableau2', x: 1, b: 100 }, { k: 'tableau4', x: 3, b: 104 }, { k: 'tableau1', x: 5.5, b: 100 }, { k: 'tableau3', x: 8, b: 104 }, { k: 'tableau6', x: 10.5, b: 100 }],
    props: [
      { k: 'statuette1', x: 2, y: 4, t: 'w' }, { k: 'statuette2', x: 5, y: 4, t: 'w' }, { k: 'statuette1', x: 7, y: 4, t: 'w' }, { k: 'statuette2', x: 10, y: 4, t: 'w' },
      { k: 'banc', x: 4, y: 7, t: 'w' }, { k: 'banc', x: 8, y: 7, t: 'w' }
    ],
    mobs: ['m_chevalier', 'm_spectre', 'm_corbeau', 'm_faucheur']
  },
  rotonde: {
    id: 'rotonde', name: 'La Rotonde du Dragon', floor: 'rotonde', wall: 'rotonde', mood: 'ember', bossAt: [6, 5], rug: { f: 'tapis', x0: 3, y0: 2, x1: 9, y1: 9 },
    art: [{ k: 'tableau7', x: 4, b: 100 }, { k: 'tableau8', x: 8, b: 104 }],
    props: [
      { k: 'colonne_h', x: 1, y: 1, t: 'r' }, { k: 'colonne_h', x: 10, y: 1, t: 'r' }, { k: 'colonne_h', x: 1, y: 10, t: 'r' }, { k: 'colonne_h', x: 10, y: 10, t: 'r' },
      ...posts(10, [3, 4, 7, 8])
    ],
    mobs: ['m_chevalier', 'm_spectre', 'm_oeil']
  }
};
