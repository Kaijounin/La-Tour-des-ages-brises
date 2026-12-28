// Images des personnages et du décor (pixel art) : chargement, animations, et quel sprite pour quel combattant.
// Les planches sont fabriquées par tools/assets/build_sprites.py (voir public/assets/CREDITS.md).
import { PLACE_DEFAULT } from './placeArt';
import { Textures, type Scene } from 'phaser';
import manifest from './sprites.generated.json';
import tsManifest from './ts.generated.json';
import { PROJ } from './iso';

export interface UnitSheet { w: number; h: number; n: number; fps: number; mode: 'walk' | 'idle' | 'pose'; foot: number; top: number }
export const UNITS = manifest.units as Record<string, UnitSheet>;
export const TILE_KEYS = manifest.tiles as string[];

/** Sprite de chaque type de combattant. Ceux qui n'en ont pas encore gardent leur émoji. */
const KIND_SPRITE: Record<string, string> = {
  lame: 'fighter', tank: 'guardian', prie: 'cleric',
  bouf: 'minotaur', arch: 'gob_archer', sham: 'gob_shaman', gnome: 'gob_archer', spider: 'leech',
  shark: 'zombie', gnoll: 'skeleton_archer', tadpole: 'slime', leech: 'leech', witch: 'witch', hydra: 'wyvern', w_turtle: 'leech', turtle: 'leech'
};
/** Vue de dessus : personnages Tiny Swords (Pixel Frog). Ceux qui manquent gardent leur image isométrique. */
export interface TsSheet { w: number; h: number; n: number; foot: number; top: number; scale: number; anims: Record<string, [number, number, number, boolean]> }
export const TS = tsManifest.units as unknown as Record<string, TsSheet>;
/** Planches publiques (avant l'ajout des images privées) : elles ont un portrait dans assets/ts/avatars. */
const TS_PUBLIC = new Set(Object.keys(tsManifest.units));
/** Bâtiments (image fixe) et bâtiment de chaque lieu du hameau ; le pack privé peut les remplacer. */
export const BUILDINGS: Record<string, { w: number; h: number }> = { ...(tsManifest as unknown as { buildings: Record<string, { w: number; h: number }> }).buildings };
export const PLACE_BUILDING: Record<string, string> = { ...PLACE_DEFAULT };
const KIND_TS: Record<string, string> = {
  lame: 'warrior_blue', tank: 'warrior_yellow', prie: 'pawn_blue',
  bouf: 'sheep', arch: 'tnt_red', sham: 'torch_red', arc: 'archer_blue'
};
/** Projectiles dessinés (images privées) : planche, et quel sort lance lequel. Absents : on garde les petits points colorés. */
export interface ProjSheet { w: number; h: number; n: number; fps: number; scale: number }
export interface SpellFx { p: string; arc?: number; rot?: number; boom?: string }
export const PROJ_SHEETS: Record<string, ProjSheet> = {};
export const SPELL_FX: Record<string, SpellFx> = {};
/** Décor du hameau (images privées) : planche horizontale, animée si n > 1. */
export interface DecoSheet { w: number; h: number; n: number; fps: number }
export const DECO: Record<string, DecoSheet> = {};
/** Petits décors libres (CC0) toujours disponibles, en plus des 15 de la planche ts_deco (clés cc0 à cc14). */
export const PUBLIC_PROPS = ['sign1', 'sign2', 'scarecrow'];
/** Clé de texture du sprite d'un type de combattant (préfixe ts_ en vue de dessus), ou undefined. */
/** Image d'un personnage : l'apparence choisie (héros du joueur) si elle est chargée, sinon celle de sa classe. */
export const spriteOf = (kind: string, skin?: string): string | undefined => (PROJ === 'top' && skin && TS[skin] ? `ts_${skin}` : PROJ === 'top' && KIND_TS[kind] ? `ts_${KIND_TS[kind]}` : KIND_SPRITE[kind]);

/** Ville d'Hautefaille (étage 2, images privées LimeZu) : sol (cases de 64 px), bâtiments et décors, tailles en pixels. */
export interface CityArt { ground: string[]; buildings: Record<string, { w: number; h: number }>; props: Record<string, { w: number; h: number }> }
export const CITY: CityArt = { ground: [], buildings: {}, props: {} };
interface PrivateManifest { cave?: typeof CAVE; arena?: { floors: Record<string, number>; walls: Record<string, number>; props: Record<string, { w: number; h: number }> }; city?: CityArt; units?: Record<string, TsSheet>; kinds?: Record<string, string>; projectiles?: Record<string, ProjSheet>; spellFx?: Record<string, SpellFx>; deco?: Record<string, DecoSheet>; buildings?: Record<string, { w: number; h: number }>; places?: Record<string, string>; avatars?: Record<string, { w: number; h: number }> }
let privateManifest: PrivateManifest | null = null;
/** Portrait d'un monstre pour l'encyclopédie (images privées), ou null : on garde alors son émoji. */
export function avatarOf(kind: string): string | null {
  const u = privateManifest?.kinds?.[kind];
  if (u && privateManifest?.avatars?.[u]) return `assets/private/avatars/${u}.png`;
  // sinon, le personnage Tiny Swords public (CC0) qui le représente en combat, s'il y en a un
  const t = KIND_TS[kind];
  return t && TS_PUBLIC.has(t) ? `assets/ts/avatars/${t}.png` : null;
}
/** Grotte du Minotaure (dépôt privé) : nombre d'images de sol, d'eau, de rochers et de petits décors. */
export const CAVE: { floor: number; water: number; rocks: number; decos: number; rw: number; rh: number } = { floor: 0, water: 0, rocks: 0, decos: 0, rw: 96, rh: 112 };

/** Cherche le manifeste des images privées avant le lancement du jeu (absent en local : rien ne change). */
export async function loadPrivateManifest() {
  try {
    const r = await fetch('assets/private/manifest.json', { cache: 'no-cache' });
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) privateManifest = await r.json();
  } catch { /* pas d'images privées */ }
}

/** À appeler dans le preload de la première scène. */
export function preloadSprites(scene: Scene) {
  for (const [k, u] of Object.entries(UNITS)) scene.load.spritesheet(`u_${k}`, `assets/units/${k}.png`, { frameWidth: u.w, frameHeight: u.h });
  scene.load.spritesheet('tiles', 'assets/tiles.png', { frameWidth: 32, frameHeight: 32 });
  for (const [k, u] of Object.entries(TS)) scene.load.spritesheet(`u_ts_${k}`, `assets/ts/units/${k}.png`, { frameWidth: u.w, frameHeight: u.h });
  // images de la version actuelle de Tiny Swords : présentes seulement sur le site publié (dépôt privé), facultatives
  const data = privateManifest;
  if (data?.units) {
    for (const [k, b] of Object.entries(data.buildings ?? {})) { BUILDINGS[k] = b; scene.load.image(`b_${k}`, `assets/private/buildings/${k}.png`); }
    Object.assign(PLACE_BUILDING, data.places ?? {});
    for (const [k, u] of Object.entries(data.units)) { TS[k] = u; scene.load.spritesheet(`u_ts_${k}`, `assets/private/units/${k}.png`, { frameWidth: u.w, frameHeight: u.h }); }
    Object.assign(KIND_TS, data.kinds ?? {});
    for (const [k, p] of Object.entries(data.projectiles ?? {})) { PROJ_SHEETS[k] = p; scene.load.spritesheet(`p_${k}`, `assets/private/proj/${k}.png`, { frameWidth: p.w, frameHeight: p.h }); }
    Object.assign(SPELL_FX, data.spellFx ?? {});
    for (const [k, d] of Object.entries(data.deco ?? {})) { DECO[k] = d; scene.load.spritesheet(`d_${k}`, `assets/private/deco/${k}.png`, { frameWidth: d.w, frameHeight: d.h }); }
    if (data.arena) {
      for (const k of Object.keys(data.arena.floors)) scene.load.image(`ar_f_${k}`, `assets/private/arena/f_${k}.png`);
      for (const k of Object.keys(data.arena.walls)) scene.load.image(`ar_w_${k}`, `assets/private/arena/w_${k}.png`);
      for (const k of Object.keys(data.arena.props)) scene.load.image(`ar_p_${k}`, `assets/private/arena/p_${k}.png`);
    }
    if (data.cave) {
      Object.assign(CAVE, data.cave);
      scene.load.spritesheet('cave_floor', 'assets/private/cave/floor.png', { frameWidth: 64, frameHeight: 64 });
      scene.load.spritesheet('cave_water', 'assets/private/cave/water.png', { frameWidth: 64, frameHeight: 64 });
      scene.load.spritesheet('cave_rocks', 'assets/private/cave/rocks.png', { frameWidth: data.cave.rw, frameHeight: data.cave.rh });
      scene.load.spritesheet('cave_decos', 'assets/private/cave/decos.png', { frameWidth: 64, frameHeight: 64 });
    }
    if (data.city) {
      Object.assign(CITY, data.city);
      scene.load.spritesheet('city_ground', 'assets/private/city/ground.png', { frameWidth: 64, frameHeight: 64 });
      for (const k of Object.keys(data.city.buildings)) scene.load.image(`cb_${k}`, `assets/private/city/b_${k}.png`);
      for (const k of Object.keys(data.city.props)) scene.load.image(`cp_${k}`, `assets/private/city/p_${k}.png`);
    }
  }
  for (const k of Object.keys(BUILDINGS)) scene.load.image(`b_${k}`, `assets/ts/buildings/${k}.png`);
  scene.load.spritesheet('ts_flat', 'assets/ts/flat.png', { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet('ts_elev', 'assets/ts/elevation.png', { frameWidth: 64, frameHeight: 64 });
  scene.load.image('ts_water', 'assets/ts/water.png');
  scene.load.spritesheet('ts_bridge', 'assets/ts/bridge.png', { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet('ts_foam', 'assets/ts/foam.png', { frameWidth: 192, frameHeight: 192 });
  scene.load.spritesheet('ts_tree', 'assets/ts/tree.png', { frameWidth: 192, frameHeight: 192 });
  scene.load.spritesheet('ts_deco', 'assets/ts/deco.png', { frameWidth: 64, frameHeight: 64 });
  for (const k of ['herbe', 'champi', 'fleur', 'bois', 'eau']) scene.load.image(`n_${k}`, `assets/ts/nodes/${k}.png`);
  for (const k of PUBLIC_PROPS) scene.load.image(`pd_${k}`, `assets/ts/props/${k}.png`);
}

/** Filtrage « au plus proche » (pixels nets) et animations, une seule fois par partie. */
export function initSprites(scene: Scene) {
  const tex = scene.textures;
  if (!tex.exists('tiles') || scene.anims.exists('a_fighter')) return;
  tex.get('tiles').setFilter(Textures.FilterMode.NEAREST);
  if (tex.exists('ts_flat')) initTs(scene);
  for (const [k, u] of Object.entries(UNITS)) {
    tex.get(`u_${k}`).setFilter(Textures.FilterMode.NEAREST);
    if (u.mode === 'pose') {
      // poses des héros : 0-3 attaque, 4 coup reçu, 5 à terre, 6 concentration
      scene.anims.create({ key: `a_${k}_attack`, frames: scene.anims.generateFrameNumbers(`u_${k}`, { start: 0, end: 3 }), frameRate: 14, repeat: 0 });
      continue;
    }
    scene.anims.create({ key: `a_${k}`, frames: scene.anims.generateFrameNumbers(`u_${k}`, { start: 0, end: u.n - 1 }), frameRate: u.fps, repeat: -1, yoyo: u.mode === 'idle' });
  }
}

/** Animations Tiny Swords (repos, course, attaque) et arbres qui ondulent. */
function initTs(scene: Scene) {
  for (const [k, u] of Object.entries(TS))
    for (const [a, [s0, s1, fps, loop]] of Object.entries(u.anims))
      scene.anims.create({ key: `a_ts_${k}_${a}`, frames: scene.anims.generateFrameNumbers(`u_ts_${k}`, { start: s0, end: s1 }), frameRate: fps, repeat: loop ? -1 : 0 });
  for (const [k, p] of Object.entries(PROJ_SHEETS))
    if (scene.textures.exists(`p_${k}`)) {
      scene.textures.get(`p_${k}`).setFilter(Textures.FilterMode.NEAREST);
      if (p.n > 1) scene.anims.create({ key: `a_p_${k}`, frames: scene.anims.generateFrameNumbers(`p_${k}`, { start: 0, end: p.n - 1 }), frameRate: p.fps, repeat: k.endsWith('boom') ? 0 : -1 });
    }
  for (const [k, d] of Object.entries(DECO))
    if (scene.textures.exists(`d_${k}`)) {
      scene.textures.get(`d_${k}`).setFilter(Textures.FilterMode.NEAREST);
      if (d.n > 1) scene.anims.create({ key: `a_d_${k}`, frames: scene.anims.generateFrameNumbers(`d_${k}`, { start: 0, end: d.n - 1 }), frameRate: d.fps || 8, repeat: -1 });
    }
  scene.anims.create({ key: 'a_ts_tree', frames: scene.anims.generateFrameNumbers('ts_tree', { start: 0, end: 3 }), frameRate: 6, repeat: -1 });
  scene.anims.create({ key: 'a_ts_foam', frames: scene.anims.generateFrameNumbers('ts_foam', { start: 0, end: 7 }), frameRate: 8, repeat: -1 });
}

export const tileFrame = (name: string) => Math.max(0, TILE_KEYS.indexOf(name));
