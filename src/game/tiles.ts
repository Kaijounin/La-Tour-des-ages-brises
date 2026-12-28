// Sol du plateau en tuiles pixel art (Tiny Tactics) : un cube par case, teinté selon le lieu,
// plus les arbres, rochers et fleurs. Remplace le dessin en losanges de couleur.
import type { GameObjects, Scene } from 'phaser';
import type { Cell } from '../core';
import type { DungeonTheme } from '../data/types';
import { depthOf, PROJ, toScreen, type IsoView } from './iso';
import { CAVE, tileFrame } from './sprites';

/** Teintes par ambiance : la forêt garde les couleurs d'origine, le marais s'assombrit, la Faille vire au violet. */
function tints(th: DungeonTheme, marsh: boolean) {
  if (th.tree === 'neon') return { ground: 0x9a86e0, water: 0xb08cff, deco: 0x8c7ad8 };
  if (th.tree === 'cave') return { ground: 0x9a8a78, water: 0x5a6a86, deco: 0xa89880 };
  if (marsh) return { ground: 0x7d9268, water: 0x6f8f74, deco: 0x93a684 };
  return { ground: 0xffffff, water: 0xffffff, deco: 0xffffff };
}

export class TileLayer {
  imgs: (GameObjects.Image | GameObjects.Sprite | GameObjects.TileSprite | GameObjects.Graphics)[] = [];
  /** Décors hauts (arbres, rochers, bâtiments) qui peuvent cacher un personnage : ils deviennent transparents. */
  occluders: (GameObjects.Image | GameObjects.Sprite)[] = [];
  constructor(public scene: Scene) {}

  clear() { for (const i of this.imgs) i.destroy(); this.imgs = []; this.occluders = []; }

  /** Rend transparents (en douceur) les décors dessinés devant un personnage qu'ils recouvrent. */
  fadeOccluders(targets: { x: number; y: number; w: number; h: number; depth: number }[], dt: number) {
    const k = 1 - Math.exp(-Math.min(dt, 50) / 90);
    this.occluders = this.occluders.filter(o => o.active);
    for (const o of this.occluders) {
      // partie dense de l'image seulement (les bords des planches sont transparents)
      const w = o.displayWidth, h = o.displayHeight, left = o.x - w * o.originX, top = o.y - h * o.originY;
      const ox = left + w * 0.22, ow = w * 0.56, oy = top + h * 0.12, oh = h * 0.8;
      let hide = false;
      for (const t of targets)
        if (t.depth < o.depth && t.x < ox + ow && t.x + t.w > ox && t.y < oy + oh && t.y + t.h > oy) { hide = true; break; }
      const goal = hide ? 0.38 : 1;
      if (Math.abs(o.alpha - goal) > 0.01) o.setAlpha(o.alpha + (goal - o.alpha) * k);
    }
  }

  /** Redessine tout le sol. `deco` : dessiner aussi arbres et rochers (sinon la scène s'en charge). */
  draw(v: IsoView, grid: Cell[][], th: DungeonTheme, opts: { marsh?: boolean; marshAt?: (c: Cell) => boolean; deco?: boolean; depthBase?: number } = {}) {
    this.clear();
    if (PROJ === 'top') return this.drawTop(v, grid, th, opts);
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
    this.imgs.push(im); this.occluders.push(im);
    return true;
  }
}

export interface TopOpts { marsh?: boolean; marshAt?: (c: Cell) => boolean; deco?: boolean; depthBase?: number }

/** Vue de dessus (Tiny Swords) : île d'herbe auto-tuilée sur l'eau, écume, plaques de sable, arbres animés. */
TileLayer.prototype.drawTop = function (this: TileLayer, v: IsoView, grid: Cell[][], th: DungeonTheme, opts: TopOpts = {}) {
  const sc = this.scene, imgs = this.imgs;
  if (!sc.textures.exists('ts_flat')) return false;
  const n = grid.length, z = v.z, C = 64 * z;
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && y < n && x < n ? grid[y][x] : null);
  const land = (x: number, y: number) => { const c = at(x, y); return !!c && c.t !== 'w' && c.t !== 'v'; };   // l'escalier 's' compte comme terre
  const neon = th.tree === 'neon', cave = th.tree === 'cave';
  // grotte : tout le sol est de la terre battue (planche « sable », assombrie)
  const sand = (x: number, y: number) => { const c = at(x, y); return !!c && (c.t === 'd' || c.t === 'm' || (cave && c.t !== 'w' && c.t !== 'v')); };
  const tintOf = (c: Cell) => (neon ? 0xb7a2f0 : cave ? 0x9a8a7a : opts.marsh || opts.marshAt?.(c) ? 0x9aa87a : 0xffffff);
  // Grotte du Minotaure : vraies tuiles (RPG Worlds Caves, objets CraftPix) quand le dépôt privé est là
  if (cave && CAVE.floor && sc.textures.exists('cave_floor') && !opts.marshAt) return this.drawCave(v, grid, opts);
  // eau sur tout le plateau et une marge autour
  const mid = toScreen(v, (n - 1) / 2, (n - 1) / 2), span = (n + 6) * 64;
  const wat = sc.add.tileSprite(mid.sx, mid.sy, span, span, 'ts_water').setScale(z).setDepth(-14);
  if (neon) wat.setTint(0x6a58b0); else if (cave) wat.setTint(0x46506a); else if (opts.marsh) wat.setTint(0x7f9e8a);
  imgs.push(wat);
  // auto-tuile 3×3 : colonne et ligne selon les voisins (3 = bande d'une seule case)
  const frameFor = (x: number, y: number, isIn: (x: number, y: number) => boolean, base: number) => {
    const Lf = isIn(x - 1, y), R = isIn(x + 1, y), U = isIn(x, y - 1), D = isIn(x, y + 1);
    const col = Lf && R ? 1 : R ? 0 : Lf ? 2 : 3, row = U && D ? 1 : D ? 0 : U ? 2 : 3;
    return row * 10 + base + col;
  };
  // la rotation de la vue change le sens des voisins à l'écran : on raisonne en coordonnées affichées
  const scr = (x: number, y: number) => toScreen(v, x, y);
  const nb = (x: number, y: number, dx: number, dy: number) => {
    // voisin situé à (dx, dy) à l'écran
    const p = scr(x, y);
    for (const [ax, ay] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as [number, number][]) {
      const q = scr(ax, ay);
      if (Math.round((q.sx - p.sx) / C) === dx && Math.round((q.sy - p.sy) / C) === dy) return [ax, ay] as [number, number];
    }
    return [x + dx, y + dy] as [number, number];
  };
  const viewMask = (x: number, y: number, isIn: (x: number, y: number) => boolean) => (dx: number, dy: number) => { const [a, b] = nb(x, y, dx, dy); return isIn(a, b); };
  const frameView = (x: number, y: number, isIn: (x: number, y: number) => boolean, base: number) => {
    const m = viewMask(x, y, isIn);
    return frameFor(0, 0, (a, b) => m(a, b), base);
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!land(x, y)) continue;
    const c = grid[y][x], p = scr(x, y);
    // écume sous les bords de l'île
    if (!land(x + 1, y) || !land(x - 1, y) || !land(x, y + 1) || !land(x, y - 1)) {
      const f = sc.add.sprite(p.sx, p.sy, 'ts_foam', 0).setScale(z).setDepth(-13).play({ key: 'a_ts_foam', startFrame: (x * 3 + y) % 8 });
      if (neon) f.setTint(0xc8b8ff); else if (cave) f.setTint(0x9aa8c0);
      imgs.push(f);
    }
    imgs.push(sc.add.image(p.sx, p.sy, 'ts_flat', frameView(x, y, land, 0)).setScale(z).setDepth(-12).setTint(c.t === 'p' ? 0xc080e0 : tintOf(c)));
    if (sand(x, y)) imgs.push(sc.add.image(p.sx, p.sy, 'ts_flat', frameView(x, y, sand, 5)).setScale(z).setDepth(-11).setTint(c.t === 'm' ? 0xa07a58 : neon ? 0x9a8ad0 : cave ? 0x8c7e72 : 0xffffff));
    const val = (c.v as number) ?? 0.5;
    if (c.t === 'g' && !neon && !cave && val > 0.84) imgs.push(sc.add.image(p.sx + (val - 0.9) * 200 * z, p.sy, 'ts_deco', val > 0.95 ? 6 : val > 0.9 ? 0 : 9).setScale(z * 0.8).setDepth(-9).setTint(tintOf(c)));
    if (opts.deco && (c.t === 't' || c.t === 'r')) {
      const d = (opts.depthBase ?? 1000) + depthOf(v, x, y) * 10 - 1;
      if (c.t === 't' && !neon) {
        const t = sc.add.sprite(p.sx, p.sy + 26 * z, 'ts_tree', 0).setOrigin(0.5, 0.86).setScale(z * 0.9).setDepth(d).play({ key: 'a_ts_tree', startFrame: (x + y) % 4 });
        if (opts.marsh || opts.marshAt?.(c)) t.setTint(0x7d8a6a);
        imgs.push(t); this.occluders.push(t);
      } else {
        const r = sc.add.image(p.sx, p.sy + 14 * z, 'ts_deco', c.t === 't' ? 8 : val > 0.6 ? 5 : 4).setOrigin(0.5, 0.8).setScale(z * (c.t === 't' ? 1.3 : 1.5)).setDepth(d).setTint(neon ? 0xb39aff : cave ? 0xb8a890 : 0xffffff);
        imgs.push(r); this.occluders.push(r);
      }
    }
  }
  // ponts de bois sur l'eau : sens et extrémités selon les voisins à l'écran (planche ×3 : gauche, milieu, droite ; ou haut, milieu, bas)
  if (sc.textures.exists('ts_bridge')) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (at(x, y)?.t !== 'b') continue;
    const p = scr(x, y), m = viewMask(x, y, (a, b) => !!at(a, b) && at(a, b)!.t !== 'w' && at(a, b)!.t !== 'v');
    const isB = viewMask(x, y, (a, b) => at(a, b)?.t === 'b');
    const horiz = (m(-1, 0) || m(1, 0)) && !(m(0, -1) && m(0, 1) && !(m(-1, 0) && m(1, 0)));
    const fr = horiz ? (isB(-1, 0) && isB(1, 0) ? 1 : isB(1, 0) ? 0 : isB(-1, 0) ? 2 : 1) : (isB(0, -1) && isB(0, 1) ? 6 : isB(0, 1) ? 3 : isB(0, -1) ? 9 : 6);
    imgs.push(sc.add.image(p.sx, p.sy, 'ts_bridge', fr).setScale(z).setDepth(-11.5));
  }
  // relief (carte du monde) : plateaux de pierre recouverts d'herbe, falaise sous chaque bord sud, escaliers
  const hOf = (x: number, y: number) => (at(x, y)?.h as number | undefined) ?? 0;
  const cliff = (x: number, y: number) => at(x, y)?.t !== 's' && hOf(x, y - 1) > hOf(x, y) && !!at(x, y - 1);
  const maxH = Math.max(0, ...grid.flat().map(c => (c.h as number | undefined) ?? 0));
  if (maxH > 0 && sc.textures.exists('ts_elev')) for (let L = 1; L <= maxH; L++) {
    const dz = -10.6 + L * 0.5, inL = (x: number, y: number) => hOf(x, y) >= L;
    const col = (Lf: boolean, R: boolean) => (Lf && R ? 1 : R ? 0 : Lf ? 2 : 3);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const p = scr(x, y), c = grid[y][x];
      if (inL(x, y)) {
        const U = inL(x, y - 1), D = inL(x, y + 1), row = U && D ? 1 : D ? 0 : U ? 2 : 4;
        imgs.push(sc.add.image(p.sx, p.sy, 'ts_elev', row * 4 + col(inL(x - 1, y), inL(x + 1, y))).setScale(z).setDepth(dz).setTint(tintOf(c)));
        if (land(x, y)) {
          const top = (a: number, b: number) => inL(a, b) && land(a, b);
          imgs.push(sc.add.image(p.sx, p.sy, 'ts_flat', frameFor(0, 0, (a, b) => top(x + a, y + b), 0)).setScale(z).setDepth(dz + 0.1).setTint(c.t === 'p' ? 0xc080e0 : tintOf(c)));
          if (sand(x, y)) imgs.push(sc.add.image(p.sx, p.sy, 'ts_flat', frameFor(0, 0, (a, b) => top(x + a, y + b) && sand(x + a, y + b), 5)).setScale(z).setDepth(dz + 0.15).setTint(c.t === 'm' ? 0xa07a58 : 0xffffff));
        }
      } else if (inL(x, y - 1) && hOf(x, y) === L - 1) {
        // juste au sud du plateau : falaise, ou escalier pour y monter
        const edge = (a: number) => inL(a, y - 1) && !inL(a, y), stair = (a: number) => edge(a) && at(a, y)?.t === 's';
        const isStair = at(x, y)?.t === 's';
        const fr = isStair ? 7 * 4 + col(stair(x - 1), stair(x + 1)) : (inL(x, y - 2) ? 3 : 5) * 4 + col(edge(x - 1) && !stair(x - 1), edge(x + 1) && !stair(x + 1));
        imgs.push(sc.add.image(p.sx, p.sy, 'ts_elev', fr).setScale(z).setDepth(dz - 0.05).setTint(tintOf(c)));
      }
    }
  }
  // quadrillage discret pour la lecture tactique (pas sur les falaises)
  const g = sc.add.graphics().setDepth(-8); g.lineStyle(1, 0x1e2a12, 0.28);
  const o = scr(0, 0), h = C / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (land(x, y) && !cliff(x, y)) { const p = scr(x, y); g.strokeRect(p.sx - h, p.sy - h, C, C); }
  void o; imgs.push(g);
  return true;
};
declare module './tiles' { interface TileLayer { drawTop(v: IsoView, grid: Cell[][], th: DungeonTheme, opts?: TopOpts): boolean; drawCave(v: IsoView, grid: Cell[][], opts: TopOpts): boolean } }

/** Sol de grotte : terre sombre, flaques, stalagmites et cristaux ; une paroi de rochers autour de la salle. */
TileLayer.prototype.drawCave = function (this: TileLayer, v: IsoView, grid: Cell[][], opts: TopOpts) {
  const sc = this.scene, imgs = this.imgs, n = grid.length, z = v.z;
  const scr = (x: number, y: number) => toScreen(v, x, y);
  const hash = (x: number, y: number, k = 0) => { let h = (x * 73856093) ^ (y * 19349663) ^ (k * 83492791); h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const at = (x: number, y: number) => grid[y]?.[x];
  const C = 64 * z;
  const base = opts.depthBase ?? 1000;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = at(x, y); if (!c || c.t === 'v') continue;
    const p = scr(x, y);
    if (c.t === 'w') { imgs.push(sc.add.image(p.sx, p.sy, 'cave_water', Math.floor(hash(x, y) * CAVE.water)).setScale(z).setDepth(-12)); continue; }
    imgs.push(sc.add.image(p.sx, p.sy, 'cave_floor', Math.floor(hash(x, y) * CAVE.floor)).setScale(z).setDepth(-12));
    // petits décors au sol, sans effet sur le combat
    if (c.t !== 'r' && hash(x, y, 1) > 0.86) imgs.push(sc.add.image(p.sx + (hash(x, y, 2) - 0.5) * C * 0.5, p.sy + (hash(x, y, 3) - 0.5) * C * 0.4, 'cave_decos', Math.floor(hash(x, y, 4) * CAVE.decos)).setScale(z * 0.8).setDepth(-9));
    if (opts.deco && c.t === 'r') {
      const r = sc.add.image(p.sx, p.sy + C * 0.36, 'cave_rocks', Math.floor(hash(x, y, 5) * CAVE.rocks)).setOrigin(0.5, 1).setScale(z * 0.95).setDepth(base + depthOf(v, x, y) * 10 - 1);
      imgs.push(r); this.occluders.push(r);
    }
  }
  // paroi : stalagmites serrées tout autour de la salle (hors des cases de jeu)
  for (let i = -1; i <= n; i++) for (const [x, y] of [[i, -1], [i, n], [-1, i], [n, i]] as [number, number][]) {
    if (hash(x, y, 6) < 0.25) continue;
    const p = scr(x, y);
    imgs.push(sc.add.image(p.sx + (hash(x, y, 7) - 0.5) * C * 0.4, p.sy + C * 0.4, 'cave_rocks', Math.floor(hash(x, y, 8) * Math.min(CAVE.rocks, 10))).setOrigin(0.5, 1).setScale(z * (0.9 + hash(x, y, 9) * 0.35)).setDepth(depthOf(v, x, y) < 0 ? -10 : base + depthOf(v, x, y) * 10 - 1).setTint(0x9a9090));
  }
  // quadrillage discret
  const g = sc.add.graphics().setDepth(-8); g.lineStyle(1, 0xffffff, 0.07);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = at(x, y); if (!c || c.t === 'v' || c.t === 'w') continue; const p = scr(x, y); g.strokeRect(p.sx - C / 2, p.sy - C / 2, C, C); }
  imgs.push(g);
  return true;
};

/** Assombrit ou éclaircit une teinte de quelques points. */
function shade(c: number, d: number) {
  const f = (v: number) => Math.max(0, Math.min(255, v + d));
  return (f(c >> 16) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}
