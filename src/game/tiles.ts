// Sol du plateau en tuiles pixel art (Tiny Tactics) : un cube par case, teinté selon le lieu,
// plus les arbres, rochers et fleurs. Remplace le dessin en losanges de couleur.
import type { GameObjects, Scene } from 'phaser';
import type { Cell } from '../core';
import type { DungeonTheme } from '../data/types';
import { depthOf, toScreen, type IsoView } from './iso';
import { tileFrame } from './sprites';

/** Teintes par ambiance : la forêt garde les couleurs d'origine, le marais s'assombrit, la Faille vire au violet. */
function tints(th: DungeonTheme, marsh: boolean) {
  if (th.tree === 'neon') return { ground: 0x9a86e0, water: 0xb08cff, deco: 0x8c7ad8 };
  if (marsh) return { ground: 0x7d9268, water: 0x6f8f74, deco: 0x93a684 };
  return { ground: 0xffffff, water: 0xffffff, deco: 0xffffff };
}

export class TileLayer {
  private imgs: GameObjects.Image[] = [];
  constructor(private scene: Scene) {}

  clear() { for (const i of this.imgs) i.destroy(); this.imgs = []; }

  /** Redessine tout le sol. `deco` : dessiner aussi arbres et rochers (sinon la scène s'en charge). */
  draw(v: IsoView, grid: Cell[][], th: DungeonTheme, opts: { marsh?: boolean; marshAt?: (c: Cell) => boolean; deco?: boolean; depthBase?: number } = {}) {
    this.clear();
    if (!this.scene.textures.exists('tiles')) return false;
    const n = grid.length, k = 2 * v.z;
    // ordre du peintre : de l'arrière vers l'avant selon la rotation courante
    const cells: [number, number][] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < grid[y].length; x++) cells.push([x, y]);
    cells.sort((a, b) => depthOf(v, a[0], a[1]) - depthOf(v, b[0], b[1]));
    for (const [x, y] of cells) {
      const c = grid[y][x];
      if (c.t === 'v') continue;
      const { sx, sy } = toScreen(v, x, y), val = (c.v as number) ?? 0.5;
      const tn = tints(th, !!opts.marsh || !!opts.marshAt?.(c));
      const kind = c.t === 'w' ? 'water' : c.t === 'd' ? (th.tree === 'neon' ? 'stone' : 'dirt') : c.t === 'm' ? 'dirt' : 'grass';
      const im = this.scene.add.image(sx, sy, 'tiles', tileFrame(kind)).setOrigin(0.5, 0.25).setScale(k).setDepth(-10);
      let tint = c.t === 'w' ? tn.water : tn.ground;
      if (c.t === 'm') tint = 0x8a6a4a;                       // boue
      if (c.t === 'p') tint = 0xb070d0;                       // poison
      // légère variation de teinte case par case, pour casser la répétition
      const j = Math.round((val - 0.5) * 18);
      im.setTint(shade(tint, j));
      this.imgs.push(im);
      // fleurs éparses sur l'herbe
      if (c.t === 'g' && th.tree !== 'neon' && val > 0.82) this.imgs.push(this.scene.add.image(sx, sy - 3 * v.z, 'tiles', tileFrame(val > 0.91 ? 'flower1' : 'flower2')).setOrigin(0.5, 0.5).setScale(k).setDepth(-9).setTint(tn.deco));
      if (opts.deco && (c.t === 't' || c.t === 'r')) this.obstacle(v, x, y, c, th, !!opts.marsh || !!opts.marshAt?.(c), opts.depthBase);
    }
    return true;
  }

  /** Arbre ou rocher en image ; renvoie false pour les styles qui n'ont pas d'image (arbre mort, tour néon). */
  obstacle(v: IsoView, x: number, y: number, c: Cell, th: DungeonTheme, marsh = false, depthBase = 1000) {
    if (!this.scene.textures.exists('tiles')) return false;
    const val = (c.v as number) ?? 0.5, { sx, sy } = toScreen(v, x, y), k = 2 * v.z;
    let name: string;
    if (c.t === 'r') name = val > 0.6 ? 'rocks' : 'rock';
    else if (th.tree === 'oak' && !marsh) name = val > 0.7 ? 'bush' : 'tree';
    else return false;
    const tn = tints(th, marsh);
    const im = this.scene.add.image(sx, sy + 6 * v.z, 'tiles', tileFrame(name)).setOrigin(0.5, 1).setScale(k).setDepth(depthBase + depthOf(v, x, y) * 10 - 1).setTint(tn.deco);
    this.imgs.push(im);
    return true;
  }
}

/** Assombrit ou éclaircit une teinte de quelques points. */
function shade(c: number, d: number) {
  const f = (v: number) => Math.max(0, Math.min(255, v + d));
  return (f(c >> 16) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}
