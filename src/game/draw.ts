// Dessin commun aux scènes : cases isométriques, arbres, rochers (formes simples, en attendant les sprites).
import type { GameObjects } from 'phaser';
import type { Cell } from '../core';
import { TH, TW, toScreen, type IsoView } from './iso';

const TERRAIN: Record<string, number> = { g: 0x4f8a3c, m: 0x6b4f2e, p: 0x5d8a2a, d: 0xb99b62, w: 0x2f6fa8, r: 0x4f8a3c, t: 0x4f8a3c };
const MARSH: Record<string, number> = { g: 0x4a6a3a, m: 0x5a4328, p: 0x6a8a1a, w: 0x3a5a4a };

export function diamondPath(g: GameObjects.Graphics, v: IsoView, x: number, y: number, k = 1) {
  const { sx, sy } = toScreen(v, x, y), w = (TW / 2) * k * v.z, h = (TH / 2) * k * v.z;
  g.beginPath(); g.moveTo(sx, sy - h); g.lineTo(sx + w, sy); g.lineTo(sx, sy + h); g.lineTo(sx - w, sy); g.closePath();
}
export function diamond(g: GameObjects.Graphics, v: IsoView, x: number, y: number, k = 1) { diamondPath(g, v, x, y, k); g.fillPath(); }

/** Une case de terrain. `marsh` : couleurs du marais. */
export function drawTile(g: GameObjects.Graphics, v: IsoView, c: Cell, x: number, y: number, marsh = false) {
  const val = (c.v as number) ?? 0.5;
  const col = (marsh && MARSH[c.t]) || (c.dead && c.t !== 'd' ? MARSH.g : 0) || TERRAIN[c.t] || TERRAIN.g;
  g.fillStyle(col, 1); diamond(g, v, x, y, 0.97);
  g.fillStyle(0xffffff, 0.04 + val * 0.05); diamond(g, v, x, y, 0.6);
  if (c.t === 'p') { g.fillStyle(0x9be36a, 0.35); diamond(g, v, x, y, 0.55); }
}

/** Arbre ('t') ou rocher ('r'). `dead` : arbre mort du marais. */
export function drawObstacle(g: GameObjects.Graphics, v: IsoView, x: number, y: number, t: string, dead = false) {
  const { sx, sy } = toScreen(v, x, y), z = v.z;
  if (t === 'r') {
    g.fillStyle(0x7d858f, 1); g.fillEllipse(sx, sy - 6 * z, 40 * z, 26 * z);
    g.fillStyle(0x9aa3ad, 1); g.fillEllipse(sx - 4 * z, sy - 10 * z, 26 * z, 14 * z);
  } else {
    g.fillStyle(0x5a3f28, 1); g.fillRect(sx - 3 * z, sy - 22 * z, 6 * z, 22 * z);
    g.fillStyle(dead ? 0x4a4a2a : 0x2f6b2a, 1); g.fillCircle(sx, sy - 34 * z, 18 * z);
    g.fillStyle(dead ? 0x6a6a3a : 0x3f8a36, 1); g.fillCircle(sx - 5 * z, sy - 40 * z, 11 * z);
  }
}
