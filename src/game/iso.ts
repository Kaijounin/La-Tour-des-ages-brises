// Conversion grille ↔ écran en vue isométrique.
export const TW = 64, TH = 32;

export interface IsoView { ox: number; oy: number }

export const toScreen = (v: IsoView, x: number, y: number) => ({ sx: v.ox + (x - y) * TW / 2, sy: v.oy + (x + y) * TH / 2 });

/** Case sous un point de l'écran (null hors de la grille). */
export function toCell(v: IsoView, px: number, py: number, cols: number, rows: number) {
  const a = (px - v.ox) / (TW / 2), b = (py - v.oy) / (TH / 2);
  const x = Math.round((a + b) / 2), y = Math.round((b - a) / 2);
  return x >= 0 && y >= 0 && x < cols && y < rows ? { x, y } : null;
}
