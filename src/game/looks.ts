// Couleurs du héros (cheveux, peau, haut, bas) : on recolore le dessin d'origine au vol,
// une seule fois par combinaison, en gardant les ombres et lumières de chaque partie.
import { Textures, type Scene } from 'phaser';
import { LOOK_PARTS, LOOK_SRC, type Look } from '../data';
import { spriteOf, TS } from './sprites';

type RGB = [number, number, number];
const toHsl = ([r, g, b]: RGB): RGB => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};
const toRgb = ([h, s, l]: RGB): RGB => {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
};

export const NO_LOOK: Look = { h: 0, s: 0, t: 0, b: 0 };
const isPlain = (l?: Look) => !l || (!l.h && !l.s && !l.t && !l.b);
export const lookKey = (skin: string, l?: Look) => (isPlain(l) ? skin : `${skin}_${l!.h}${l!.s}${l!.t}${l!.b}`);

/** Table « couleur d'origine → nouvelle couleur » pour ce dessin et ces choix. */
function lookMap(skin: string, l: Look): Map<number, RGB> {
  const m = new Map<number, RGB>(), src = LOOK_SRC[skin];
  if (!src) return m;
  for (const part of LOOK_PARTS) {
    const tgt = part.opts[l[part.id]]?.c, cols = src[part.id];
    if (!tgt || !cols) continue;
    const [th, ts, tl] = toHsl(tgt), mean = cols.reduce((a, c) => a + toHsl(c)[2], 0) / cols.length;
    for (const c of cols) m.set((c[0] << 16) | (c[1] << 8) | c[2], toRgb([th, ts, Math.max(0.04, Math.min(0.95, toHsl(c)[2] - mean + tl))]));
  }
  return m;
}
function recolor(px: Uint8ClampedArray, m: Map<number, RGB>) {
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const n = m.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    if (n) { px[i] = n[0]; px[i + 1] = n[1]; px[i + 2] = n[2]; }
  }
}

/** Crée (une fois) la planche recolorée et ses animations ; rend la clé du dessin. */
export function ensureLook(scene: Scene, skin: string, l?: Look): string {
  const key = lookKey(skin, l), u = TS[skin];
  if (key === skin || !u || TS[key] || !scene.textures.exists(`u_ts_${skin}`)) return TS[key] ? key : skin;
  const img = scene.textures.get(`u_ts_${skin}`).getSourceImage() as HTMLImageElement;
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const ctx = cv.getContext('2d')!; ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, cv.width, cv.height); recolor(d.data, lookMap(skin, l!)); ctx.putImageData(d, 0, 0);
  scene.textures.addSpriteSheet(`u_ts_${key}`, cv as unknown as HTMLImageElement, { frameWidth: u.w, frameHeight: u.h });
  scene.textures.get(`u_ts_${key}`).setFilter(Textures.FilterMode.NEAREST);
  TS[key] = u;
  for (const [a, [s0, s1, fps, loop]] of Object.entries(u.anims))
    if (!scene.anims.exists(`a_ts_${key}_${a}`)) scene.anims.create({ key: `a_ts_${key}_${a}`, frames: scene.anims.generateFrameNumbers(`u_ts_${key}`, { start: s0, end: s1 }), frameRate: fps, repeat: loop ? -1 : 0 });
  return key;
}

/** Image d'un combattant, en tenant compte de l'apparence choisie par le joueur. */
export const spriteFor = (scene: Scene, kind: string, skin?: string, l?: Look) => spriteOf(kind, skin ? ensureLook(scene, skin, l) : undefined);

/** Aperçu (image PNG en data URL) de la première image, recolorée, pour les écrans HTML. */
export function lookPreview(scene: Scene, skin: string, l?: Look): string | null {
  const u = TS[skin];
  if (!u || !scene.textures.exists(`u_ts_${skin}`)) return null;
  const img = scene.textures.get(`u_ts_${skin}`).getSourceImage() as HTMLImageElement;
  const cv = document.createElement('canvas'); cv.width = u.w; cv.height = u.h;
  const ctx = cv.getContext('2d')!; ctx.drawImage(img, 0, 0, u.w, u.h, 0, 0, u.w, u.h);
  if (!isPlain(l)) { const d = ctx.getImageData(0, 0, u.w, u.h); recolor(d.data, lookMap(skin, l!)); ctx.putImageData(d, 0, 0); }
  return cv.toDataURL();
}

/** Bloc HTML du choix de l'apparence (aventurier ou aventurière, puis les couleurs). */
export function lookHtml(scene: Scene, skin: string, l: Look): string {
  const card = (s: string, n: string, e: string) => { const src = lookPreview(scene, s, s === skin ? l : undefined); return `<button class="card${skin === s ? ' on' : ''}" data-act="s:${s}" style="width:120px;text-align:center;padding:6px"><div class="ic" style="height:80px;display:flex;align-items:flex-end;justify-content:center">${src ? `<img src="${src}" style="height:78px;image-rendering:pixelated">` : e}</div><b>${n}</b></button>`; };
  const rows = LOOK_PARTS.map(p => `<div class="lkrow"><span>${p.n}</span>${p.opts.map((o, i) => `<button class="sw${l[p.id] === i ? ' on' : ''}" data-act="l:${p.id}:${i}" title="${o.n}" style="background:${o.c ? `rgb(${o.c.join(',')})` : 'conic-gradient(#c33,#3a3,#33c,#c33)'}"></button>`).join('')}</div>`).join('');
  return `<div class="cards" style="margin-top:10px">${card('adv_m', 'Un aventurier', '🧑')}${card('adv_f', 'Une aventurière', '👩')}</div>${TS[skin] ? `<div class="lk">${rows}</div>` : ''}`;
}
/** Applique une action « s:… » ou « l:partie:n » ; rend true si elle concernait l'apparence. */
export function lookAct(act: string, st: { skin: string; look: Look }): boolean {
  if (act.startsWith('s:')) { st.skin = act.slice(2); return true; }
  if (act.startsWith('l:')) { const [, p, n] = act.split(':'); st.look = { ...st.look, [p]: +n }; return true; }
  return false;
}
