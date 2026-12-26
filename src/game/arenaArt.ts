// Arènes à plan fixe (Musée d'Histoire) : sol, tapis, mur du fond décoré, objets, ambiance.
// Images privées (Modern Interiors de LimeZu) chargées par sprites.ts sous les clés ar_f_*, ar_w_*, ar_p_*.
import type { Scene } from 'phaser';
import { ARENAS } from '../data';
import { usedBounds, type Board } from '../core';
import { depthOf, PROJ, toScreen, type IsoView } from './iso';
import type { TileLayer } from './tiles';

/** Dessine l'arène dans le calque de tuiles. Renvoie false si elle ne peut pas l'être (vue isométrique, images absentes). */
export function drawArena(sc: Scene, v: IsoView, b: Board, layer: TileLayer): boolean {
  const A = b.arena ? ARENAS[b.arena] : null;
  if (!A || PROJ !== 'top' || !sc.textures.exists(`ar_f_${A.floor}`)) return false;
  layer.clear();
  const z = v.z, S = 64 * z, n = b.cols, push = <T extends Parameters<typeof layer.imgs.push>[0]>(o: T) => { layer.imgs.push(o); return o; };
  // sol, puis tapis
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (b.grid[y][x].t === 'v') continue;
    const p = toScreen(v, x, y), rug = A.rug && x >= A.rug.x0 && x < A.rug.x1 && y >= A.rug.y0 && y < A.rug.y1;
    push(sc.add.image(p.sx, p.sy, `ar_f_${rug ? A.rug!.f : A.floor}`).setScale(z).setDepth(-12));
  }
  // cadre : coins de l'arène à l'écran (la rotation déplace les cases, pas les murs)
  const ub = usedBounds(b), corners = [toScreen(v, ub.x0, ub.y0), toScreen(v, ub.x1, ub.y0), toScreen(v, ub.x0, ub.y1), toScreen(v, ub.x1, ub.y1)];
  const L = Math.min(...corners.map(c => c.sx)) - S / 2, R = Math.max(...corners.map(c => c.sx)) + S / 2;
  const T = Math.min(...corners.map(c => c.sy)) - S / 2, B = Math.max(...corners.map(c => c.sy)) + S / 2;
  if (A.rug) { const g = push(sc.add.graphics().setDepth(-11)); g.lineStyle(3 * z, 0xc8a050, 1); for (let y = A.rug.y0; y < A.rug.y1; y++) for (let x = A.rug.x0; x < A.rug.x1; x++) {
    const p = toScreen(v, x, y), inR = (a: number, c: number) => a >= A.rug!.x0 && a < A.rug!.x1 && c >= A.rug!.y0 && c < A.rug!.y1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!inR(x + dx, y + dy)) {
      const q = toScreen(v, x + dx, y + dy), ex = (p.sx + q.sx) / 2, ey = (p.sy + q.sy) / 2;
      if (ex !== p.sx) g.lineBetween(ex, ey - S / 2, ex, ey + S / 2); else g.lineBetween(ex - S / 2, ey, ex + S / 2, ey);
    }
  } }
  // mur du fond (2 cases), bord haut, plinthe ; murs latéraux et bas en simple bordure sombre
  const wallH = 2 * S, wk = `ar_w_${A.wall}`, tex = sc.textures.get(wk).getSourceImage() as HTMLImageElement;
  if (tex) {
    const step = 32 * z;
    for (let x = L; x < R - 0.5; x += step) {
      const w = Math.min(step, R - x) / z;
      push(sc.add.image(x, T - wallH, wk).setOrigin(0, 0).setCrop(0, 0, w, 36).setScale(z).setDepth(-11.5));
      for (let y = T - wallH + 36 * z; y < T - 10 * z - 0.5; y += 20 * z) push(sc.add.image(x, y - 38 * z, wk).setOrigin(0, 0).setCrop(0, 38, w, 20).setScale(z).setDepth(-11.5));
      push(sc.add.image(x, T - 64 * z, wk).setOrigin(0, 0).setCrop(0, 54, w, 10).setScale(z).setDepth(-11.5));
    }
  }
  const fr = push(sc.add.graphics().setDepth(-11.4));
  fr.fillStyle(0x2c2834, 1); fr.fillRect(L - 14 * z, T - wallH - 8 * z, R - L + 28 * z, 8 * z);
  fr.fillRect(L - 14 * z, T - wallH - 8 * z, 14 * z, B - T + wallH + 22 * z); fr.fillRect(R, T - wallH - 8 * z, 14 * z, B - T + wallH + 22 * z);
  fr.fillRect(L - 14 * z, B, R - L + 28 * z, 14 * z);
  fr.fillStyle(0x000000, 0.22); fr.fillRect(L, T, R - L, 12 * z);
  // décors du mur : toujours en haut de l'écran, répartis sur sa largeur
  const span = R - L;
  for (const a of A.art) {
    const k = `ar_p_${a.k}`; if (!sc.textures.exists(k)) continue;
    push(sc.add.image(L + (a.x + 0.5) / n * span, T - wallH + a.b * z, k).setOrigin(0.5, 1).setScale(z).setDepth(-11.3));
  }
  // objets : bas centré sur leur emprise, transparents quand un combattant passe derrière
  for (const pr of A.props) {
    const k = `ar_p_${pr.k}`; if (!sc.textures.exists(k)) continue;
    const w = pr.w ?? 1, p = toScreen(v, pr.x + (w - 1) / 2, pr.y);
    const im = push(sc.add.image(p.sx, p.sy + S / 2 - 2 * z, k).setOrigin(0.5, 1).setScale(z).setDepth(1000 + depthOf(v, pr.x, pr.y) * 10 - 1));
    if (im.height > 40) layer.occluders.push(im);
  }
  // ambiance : la nuit (lune par les fenêtres), ou braises (salle du Dragon)
  if (A.mood === 'night') {
    const g = push(sc.add.graphics().setDepth(1500));
    g.fillStyle(0x081032, 0.38); g.fillRect(L, T - wallH, R - L, B - T + wallH);
    g.fillStyle(0xaabfff, 0.1);
    for (const a of A.art) {
      const x = L + (a.x + 0.5) / n * span;
      g.beginPath(); g.moveTo(x - 30 * z, T - 40 * z); g.lineTo(x + 30 * z, T - 40 * z); g.lineTo(x + 170 * z, B); g.lineTo(x + 50 * z, B); g.closePath(); g.fillPath();
    }
  } else if (A.mood === 'neon') {
    // salles techniques de la Tour : pénombre bleutée, liseré lumineux au pied du mur
    const g = push(sc.add.graphics().setDepth(1500)); g.fillStyle(0x001028, 0.25); g.fillRect(L, T - wallH, R - L, B - T + wallH);
    const glow = push(sc.add.graphics().setDepth(-10.5).setBlendMode(1));
    glow.fillStyle(0x40c8ff, 0.5); glow.fillRect(L, T - 4 * z, R - L, 3 * z);
    glow.fillStyle(0x40c8ff, 0.08); glow.fillRect(L, T, R - L, 40 * z);
    sc.tweens.add({ targets: glow, alpha: 0.45, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });
  } else if (A.mood === 'ember') {
    const g = push(sc.add.graphics().setDepth(1500)); g.fillStyle(0x2a0010, 0.22); g.fillRect(L, T - wallH, R - L, B - T + wallH);
    const glow = push(sc.add.graphics().setDepth(-10.5).setBlendMode(1));
    glow.fillStyle(0xff6a28, 0.12); glow.fillEllipse((L + R) / 2, (T + B) / 2 - S, R - L, (B - T) * 0.7);
    sc.tweens.add({ targets: glow, alpha: 0.4, yoyo: true, repeat: -1, duration: 1400, ease: 'Sine.easeInOut' });
  }
  return true;
}
