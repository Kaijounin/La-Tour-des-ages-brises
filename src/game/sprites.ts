// Images des personnages et du décor (pixel art) : chargement, animations, et quel sprite pour quel combattant.
// Les planches sont fabriquées par tools/assets/build_sprites.py (voir public/assets/CREDITS.md).
import { Textures, type Scene } from 'phaser';
import manifest from './sprites.generated.json';

export interface UnitSheet { w: number; h: number; n: number; fps: number; mode: 'walk' | 'idle' | 'pose'; foot: number; top: number }
export const UNITS = manifest.units as Record<string, UnitSheet>;
export const TILE_KEYS = manifest.tiles as string[];

/** Sprite de chaque type de combattant. Ceux qui n'en ont pas encore gardent leur émoji. */
const KIND_SPRITE: Record<string, string> = {
  lame: 'fighter', tank: 'guardian', prie: 'cleric',
  bouf: 'minotaur', arch: 'gob_archer', sham: 'gob_shaman',
  tadpole: 'slime', leech: 'leech', witch: 'witch', hydra: 'wyvern', w_hydra: 'wyvern'
};
export const spriteOf = (kind: string): string | undefined => KIND_SPRITE[kind];

/** À appeler dans le preload de la première scène. */
export function preloadSprites(scene: Scene) {
  for (const [k, u] of Object.entries(UNITS)) scene.load.spritesheet(`u_${k}`, `assets/units/${k}.png`, { frameWidth: u.w, frameHeight: u.h });
  scene.load.spritesheet('tiles', 'assets/tiles.png', { frameWidth: 32, frameHeight: 32 });
}

/** Filtrage « au plus proche » (pixels nets) et animations, une seule fois par partie. */
export function initSprites(scene: Scene) {
  const tex = scene.textures;
  if (!tex.exists('tiles') || scene.anims.exists('a_fighter')) return;
  tex.get('tiles').setFilter(Textures.FilterMode.NEAREST);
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

export const tileFrame = (name: string) => Math.max(0, TILE_KEYS.indexOf(name));
