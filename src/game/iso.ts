// Conversion grille ↔ écran, avec zoom et rotation par quarts de tour.
// Deux projections : isométrique (losanges 64×32) ou vue de dessus (cases carrées 64×64, images Tiny Swords).
export type Projection = 'iso' | 'top';
export let PROJ: Projection = 'iso';
/** Largeur et hauteur d'une case à l'écran (zoom 1). Liaisons « vivantes » : à relire après setProjection. */
export let TW = 64, TH = 32;
export function setProjection(p: Projection) { PROJ = p; TW = 64; TH = p === 'top' ? 64 : 32; }

export interface IsoView {
  ox: number; oy: number;
  /** Zoom (1 = taille normale). */ z: number;
  /** Rotation : 0 à 3 quarts de tour. */ rot: number;
  /** Taille de la grille (carrée). */ n: number;
}

/** Coordonnées de grille après rotation. */
export function rotate(v: IsoView, x: number, y: number): [number, number] {
  const m = v.n - 1;
  switch (v.rot & 3) {
    case 1: return [m - y, x];
    case 2: return [m - x, m - y];
    case 3: return [y, m - x];
    default: return [x, y];
  }
}
function unrotate(v: IsoView, rx: number, ry: number): [number, number] {
  const m = v.n - 1;
  switch (v.rot & 3) {
    case 1: return [ry, m - rx];
    case 2: return [m - rx, m - ry];
    case 3: return [m - ry, rx];
    default: return [rx, ry];
  }
}

/** Profondeur d'affichage (ce qui est « devant » est dessiné après). */
export const depthOf = (v: IsoView, x: number, y: number) => { const [rx, ry] = rotate(v, x, y); return PROJ === 'top' ? ry * 2 : rx + ry; };

export function toScreen(v: IsoView, x: number, y: number) {
  const [rx, ry] = rotate(v, x, y), c = (v.n - 1) / 2;
  if (PROJ === 'top') return { sx: v.ox + (rx - c) * TW * v.z, sy: v.oy + (ry - c) * TH * v.z };
  return { sx: v.ox + (rx - ry) * (TW / 2) * v.z, sy: v.oy + (rx + ry - 2 * c) * (TH / 2) * v.z };
}

/** Case sous un point de l'écran (null hors de la grille). */
export function toCell(v: IsoView, px: number, py: number) {
  const c = (v.n - 1) / 2;
  if (PROJ === 'top') {
    const rx = Math.round((px - v.ox) / (TW * v.z) + c), ry = Math.round((py - v.oy) / (TH * v.z) + c);
    if (rx < 0 || ry < 0 || rx >= v.n || ry >= v.n) return null;
    const [x, y] = unrotate(v, rx, ry);
    return { x, y };
  }
  const a = (px - v.ox) / ((TW / 2) * v.z), b = (py - v.oy) / ((TH / 2) * v.z) + 2 * c;
  const rx = Math.round((a + b) / 2), ry = Math.round((b - a) / 2);
  if (rx < 0 || ry < 0 || rx >= v.n || ry >= v.n) return null;
  const [x, y] = unrotate(v, rx, ry);
  return { x, y };
}
