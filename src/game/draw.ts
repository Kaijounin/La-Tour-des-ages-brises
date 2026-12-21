// Dessin commun aux scènes : cases isométriques et décors selon le thème du donjon
// (formes simples, en attendant les sprites).
import type { GameObjects } from 'phaser';
import type { Cell } from '../core';
import type { DungeonTheme } from '../data/types';
import { TH, TW, toScreen, type IsoView, PROJ } from './iso';

/** Couleur HSL (degrés, %, %) en entier 0xRRGGBB. */
export function hsl(h: number, s: number, l: number): number {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return (f(0) << 16) | (f(8) << 8) | f(4);
}
function poly(g: GameObjects.Graphics, pts: { x: number; y: number }[]) {
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); g.closePath(); g.fillPath();
}
export const cssColor = (c: string) => parseInt(c.replace('#', ''), 16);

export function diamondPath(g: GameObjects.Graphics, v: IsoView, x: number, y: number, k = 1) {
  const { sx, sy } = toScreen(v, x, y), w = (TW / 2) * k * v.z, h = (TH / 2) * k * v.z;
  // vue de dessus : la « case » est un carré aux coins arrondis
  if (PROJ === 'top') { const r = Math.min(w, h) * 0.25; g.beginPath(); g.moveTo(sx - w + r, sy - h); g.lineTo(sx + w - r, sy - h); g.lineTo(sx + w, sy - h + r); g.lineTo(sx + w, sy + h - r); g.lineTo(sx + w - r, sy + h); g.lineTo(sx - w + r, sy + h); g.lineTo(sx - w, sy + h - r); g.lineTo(sx - w, sy - h + r); g.closePath(); return; }
  g.beginPath(); g.moveTo(sx, sy - h); g.lineTo(sx + w, sy); g.lineTo(sx, sy + h); g.lineTo(sx - w, sy); g.closePath();
}
export function diamond(g: GameObjects.Graphics, v: IsoView, x: number, y: number, k = 1) { diamondPath(g, v, x, y, k); g.fillPath(); }

/** Une case de terrain, aux couleurs du thème. `marsh` : eau croupie. */
export function drawTile(g: GameObjects.Graphics, v: IsoView, c: Cell, x: number, y: number, th: DungeonTheme, marsh = false) {
  if (c.t === 'v') return;
  const val = (c.v as number) ?? 0.5;
  if (c.t === 'w') {
    g.fillStyle(0x2d5a2a, 1); diamond(g, v, x, y);
    g.fillStyle(marsh ? hsl(160, 28, 22 + val * 4) : hsl(th.water, 58, 30 + val * 4), 1); diamond(g, v, x, y, 0.88);
    g.fillStyle(0xc8f0ff, 0.12); diamond(g, v, x, y, 0.35);
    return;
  }
  g.fillStyle(hsl(th.gH + val * 22, th.gS, th.gL + ((x + y) & 1) * 3 + val * 4), 1); diamond(g, v, x, y);
  g.lineStyle(1, 0x000000, 0.1); diamondPath(g, v, x, y); g.strokePath();
  if (c.t === 'd') { g.fillStyle(th.tree === 'neon' ? hsl(240, 22, 13 + val * 3) : hsl(38, 30 + val * 8, 40 + val * 5), 1); diamond(g, v, x, y, 0.94); }
  if (c.t === 'm') {
    g.fillStyle(hsl(28, 34 + val * 8, 20 + val * 4), 1); diamond(g, v, x, y, 0.9);
    g.fillStyle(0xffe6be, 0.12); diamond(g, v, x, y, 0.3);
  }
  if (c.t === 'p') {
    g.fillStyle(hsl(95, 60, 32 + val * 6), 1); diamond(g, v, x, y, 0.82);
    g.fillStyle(0xd6ff9a, 0.35); diamond(g, v, x, y, 0.35);
  }
}

/** Les flancs du plateau, sous le bord avant. */
export function drawSkirt(g: GameObjects.Graphics, v: IsoView, n: number, th: DungeonTheme, solid: (x: number, y: number) => boolean) {
  const d = 18 * v.z;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (!solid(i, j)) continue;
    const { sx, sy } = toScreen(v, i, j), w = (TW / 2) * v.z, h = (TH / 2) * v.z;
    // faces visibles : celles qui n'ont pas de voisin devant (après rotation, on teste les deux côtés écran)
    const below = toScreen(v, i, j);
    const nb = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => ({ dx, dy, s: toScreen(v, i + dx, j + dy) }));
    for (const o of nb) {
      if (o.s.sy <= below.sy) continue;              // seulement les voisins « devant »
      if (solid(i + o.dx, j + o.dy)) continue;
      const left = o.s.sx < sx;
      g.fillStyle(hsl(th.skirt, 25, left ? 14 : 10), 1);
      g.beginPath();
      if (left) { g.moveTo(sx - w, sy); g.lineTo(sx, sy + h); g.lineTo(sx, sy + h + d); g.lineTo(sx - w, sy + d); }
      else { g.moveTo(sx, sy + h); g.lineTo(sx + w, sy); g.lineTo(sx + w, sy + d); g.lineTo(sx, sy + h + d); }
      g.closePath(); g.fillPath();
    }
  }
}

/** Arbre ('t') ou rocher ('r') selon le style du thème : chêne, arbre mort ou tour néon. */
export function drawObstacle(g: GameObjects.Graphics, v: IsoView, x: number, y: number, t: string, style = 'oak', val = 0.5) {
  const { sx, sy } = toScreen(v, x, y), z = v.z;
  g.fillStyle(0x000000, 0.3); g.fillEllipse(sx, sy + 2 * z, 40 * z, 18 * z);
  if (t === 'r') {
    g.fillStyle(style === 'neon' ? 0x3a3f6a : 0x7d858f, 1); g.fillEllipse(sx, sy - 6 * z, 40 * z, 26 * z);
    g.fillStyle(style === 'neon' ? 0x5a60a0 : 0x9aa3ad, 1); g.fillEllipse(sx - 4 * z, sy - 10 * z, 26 * z, 14 * z);
    return;
  }
  if (style === 'neon') {
    const h = (40 + val * 50) * z, hue = [320, 180, 50][Math.floor(val * 3) % 3];
    g.fillStyle(0x1b1f45, 1); poly(g, [{ x: sx - 20 * z, y: sy }, { x: sx, y: sy + 10 * z }, { x: sx, y: sy + 10 * z - h }, { x: sx - 20 * z, y: sy - h }]);
    g.fillStyle(0x14173a, 1); poly(g, [{ x: sx, y: sy + 10 * z }, { x: sx + 20 * z, y: sy }, { x: sx + 20 * z, y: sy - h }, { x: sx, y: sy + 10 * z - h }]);
    g.fillStyle(0x2d3260, 1); poly(g, [{ x: sx - 20 * z, y: sy - h }, { x: sx, y: sy - h - 10 * z }, { x: sx + 20 * z, y: sy - h }, { x: sx, y: sy + 10 * z - h }]);
    for (let i = 0; i < Math.floor(h / (12 * z)); i++) {
      g.fillStyle(hsl(hue, 95, 62), 1); g.fillRect(sx + 4 * z, sy - h + (8 + i * 12) * z, 12 * z, 3 * z);
      g.fillStyle(hsl(hue, 95, 70), 0.5); g.fillRect(sx - 15 * z, sy - h + (6 + i * 12) * z, 10 * z, 2 * z);
    }
    return;
  }
  if (style === 'dead') {
    g.lineStyle(7 * z, 0x3a2f26, 1); g.lineBetween(sx, sy + 2 * z, sx + 2 * z, sy - 50 * z);
    g.lineStyle(3.5 * z, 0x3a2f26, 1);
    g.lineBetween(sx, sy - 26 * z, sx - 20 * z, sy - 46 * z); g.lineBetween(sx + 1 * z, sy - 36 * z, sx + 18 * z, sy - 58 * z); g.lineBetween(sx + 2 * z, sy - 50 * z, sx - 4 * z, sy - 62 * z);
    g.fillStyle(val > 0.5 ? 0x4f6a3a : 0x5d7240, 1);
    g.fillCircle(sx - 14 * z, sy - 40 * z, 6 * z); g.fillCircle(sx + 12 * z, sy - 48 * z, 7 * z); g.fillCircle(sx, sy - 56 * z, 5 * z);
    return;
  }
  g.fillStyle(0x5a3f28, 1); g.fillRect(sx - 3 * z, sy - 22 * z, 6 * z, 22 * z);
  g.fillStyle(0x2f6b2a, 1); g.fillCircle(sx, sy - 34 * z, 18 * z);
  g.fillStyle(0x3f8a36, 1); g.fillCircle(sx - 5 * z, sy - 40 * z, 11 * z);
}
