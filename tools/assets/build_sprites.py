#!/usr/bin/env python3
"""Fabrique les images du jeu (public/assets/) à partir des packs libres téléchargés.

Sources (à télécharger une fois, chemins ci-dessous modifiables par variables d'environnement) :
  - Tiny Tactics - Battle Kit I, par tiopalada (CC0)          -> TT_DIR
  - flare-game (github.com/flareteam/flare-game, CC-BY-SA 3.0) -> FLARE_DIR
  - « FLARE Mod - Goblin Shaman » et « Slime Flare sprite sheets » (OpenGameArt, CC-BY 3.0) -> OGA_DIR
Les monstres Flare sont « pixelisés » (taille réduite, couleurs ravivées et réduites, contour sombre)
pour aller avec les héros et le décor de Tiny Tactics. Les images produites restent sous CC-BY-SA 3.0
(voir public/assets/CREDITS.md).

Usage : python3 tools/assets/build_sprites.py
"""
import glob, json, os, re, colorsys
from PIL import Image, ImageEnhance, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'assets')
TT = os.environ.get('TT_DIR', '/home/claude/assets-dl/prev/tt')
FLARE = os.environ.get('FLARE_DIR', '/home/claude/flareteam/flare-game') + '/mods'
OGA = os.environ.get('OGA_DIR', '/home/claude/assets-dl/prev')
OUTLINE = (38, 18, 52, 255)

def tt(name): return Image.open(glob.glob(f'{TT}/*{name}')[0]).convert('RGBA')

# ---------- Flare : lecture des atlas ----------
def flare_frames(name, d=7, anim='stance'):
    f = glob.glob(f'{FLARE}/*/animations/enemies/{name}.txt')[0]; mod = f.split('/animations')[0]
    cur, sec, out = None, None, {}
    for line in open(f).read().splitlines():
        if line.startswith('image='):
            v = line.split('=', 1)[1].strip().split(',')
            if len(v) == 1 or v[1] == anim: cur = v[0]
        m = re.match(r'\[(\w+)\]', line)
        if m: sec = m.group(1)
        if sec == anim and line.startswith('frame='):
            i, dd, x, y, w, h, ox, oy = map(int, line[6:].split(','))
            if dd != d: continue
            path = f'{mod}/{cur}'
            if not os.path.exists(path): path = glob.glob(f'{FLARE}/*/{cur}')[0]
            # on replace chaque morceau d'atlas sur une toile commune grâce à son décalage (pieds au même endroit)
            canvas = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
            canvas.alpha_composite(Image.open(path).convert('RGBA').crop((x, y, x + w, y + h)), (128 - ox, 200 - oy))
            out[i] = canvas
    return [out[k] for k in sorted(out)]

def grid_frames(path, size, row, cols):
    im = Image.open(path).convert('RGBA')
    return [im.crop((c * size, row * size, c * size + size, row * size + size)) for c in cols]

# ---------- traitement « pixel art » ----------
def noshadow(im):
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < 235 and r + g + b < 90: px[x, y] = (0, 0, 0, 0)
    return im

def hue(im, shift=0.0, sat=1.0, light=1.0):
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a: continue
            h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            r, g, b = colorsys.hls_to_rgb((h + shift) % 1, min(1, l * light), min(1, s * sat))
            px[x, y] = (int(r * 255), int(g * 255), int(b * 255), a)
    return im

def outline(im):
    a = im.getchannel('A')
    o = Image.new('RGBA', (im.width + 2, im.height + 2), (0, 0, 0, 0))
    m = Image.new('L', o.size, 0); m.paste(a, (1, 1)); m = m.filter(ImageFilter.MaxFilter(3))
    o.paste(Image.new('RGBA', o.size, OUTLINE), (0, 0), m); o.alpha_composite(im, (1, 1)); return o

def pixelise(frames, height, bright=1.55, sat=1.5, colors=12, tweak=None):
    frames = [noshadow(f) for f in frames]
    box = None
    for f in frames:
        b = f.getbbox()
        if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    k = height / (box[3] - box[1]); pal = None; out = []
    for f in frames:
        f = f.crop(box); w, h = max(1, round(f.width * k)), max(1, round(f.height * k))
        f = f.resize((w, h), Image.BOX)
        a = f.getchannel('A').point(lambda v: 255 if v > 110 else 0)
        rgb = ImageEnhance.Contrast(ImageEnhance.Color(ImageEnhance.Brightness(f.convert('RGB')).enhance(bright)).enhance(sat)).enhance(1.15)
        if pal is None: pal = rgb.quantize(colors, method=Image.MEDIANCUT)   # même palette pour toutes les images : pas de scintillement
        rgb = rgb.quantize(palette=pal, dither=Image.NONE).convert('RGB')
        f = Image.merge('RGBA', (*rgb.split(), a))
        if tweak: f = tweak(f)
        out.append(outline(f))
    return out

def crop_union(frames):
    box = None
    for f in frames:
        b = f.getbbox()
        if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    return [f.crop(box) for f in frames]

def sheet(name, frames, manifest, fps, mode, pad=True):
    """Planche horizontale : toutes les images à la même taille, pieds en bas au centre.
    `foot` : ligne des pieds (bas du personnage dans la première image), pour le poser sur la case."""
    W = max(f.width for f in frames); H = max(f.height for f in frames)
    s = Image.new('RGBA', (W * len(frames), H), (0, 0, 0, 0))
    for i, f in enumerate(frames): s.alpha_composite(f, (i * W + (W - f.width) // 2, H - f.height) if pad else (i * W, 0))
    os.makedirs(f'{OUT}/units', exist_ok=True); s.save(f'{OUT}/units/{name}.png')
    b = frames[0].getbbox()
    manifest[name] = {'w': W, 'h': H, 'n': len(frames), 'fps': fps, 'mode': mode, 'foot': (b[3] if b else H), 'top': (b[1] if b else 0)}

def main():
    os.makedirs(OUT, exist_ok=True)
    units = {}
    # héros Tiny Tactics : marche vers le sud-est (8 images de 32×32)
    # héros Tiny Tactics : images de 32×32 gardées telles quelles (même cadrage pour toutes les poses)
    def tt_frames(n, anim, back=False, **h):
        im = tt(f'{n}-{anim}{"NE" if back else "SE"}.png')
        fr = [im.crop((c * 32, r * 32, c * 32 + 32, r * 32 + 32)) for r in range(im.height // 32) for c in range(im.width // 32)]
        return [hue(f.copy(), **h) if h else f for f in fr]
    heroes = {'fighter': ('fighter', {}), 'guardian': ('fighter', {'shift': 0.55, 'sat': 0.8}), 'cleric': ('cleric', {}), 'mage': ('mage', {})}
    for key, (src, h) in heroes.items():
        sheet(key, tt_frames(src, 'walking', **h), units, 12, 'walk', pad=False)
        sheet(f'{key}_back', tt_frames(src, 'walking', back=True, **h), units, 12, 'walk', pad=False)
        # poses : attaque (4 images), coup reçu, à terre, concentration
        sheet(f'{key}_act', tt_frames(src, 'attack', **h) + tt_frames(src, 'damage', **h) + tt_frames(src, 'dead', **h) + tt_frames(src, 'charging', **h), units, 12, 'pose', pad=False)
    # monstres Flare pixelisés (posture de repos, 4 images, tournés vers le sud-ouest)
    sheet('minotaur', pixelise(flare_frames('minotaur')[:4], 34), units, 4, 'idle')
    sheet('gob_archer', pixelise(flare_frames('hobgoblin_archer'), 28), units, 4, 'idle')
    sheet('gob_shaman', pixelise(grid_frames(f'{OGA}/goblin_shaman.png', 128, 7, range(4)), 30), units, 4, 'idle')
    sheet('slime', pixelise(grid_frames(f'{OGA}/slime_0.png', 128, 7, range(4)), 18), units, 4, 'idle')
    # la sangsue : le slime recoloré en rouge sombre
    sheet('leech', pixelise(grid_frames(f'{OGA}/slime_0.png', 128, 7, range(4)), 14, tweak=lambda f: hue(f, shift=0.62, sat=1.3)), units, 4, 'idle')
    # la sorcière : le « magicien » d'Isometric Hero and Creatures (Clint Bellanger, CC-BY 3.0), teinté vert marais
    sheet('witch', pixelise(grid_frames(f'{OGA}/../creatures/magician.png', 256, 7, range(4)), 30, bright=1.4, tweak=lambda f: hue(f, shift=0.25, sat=1.1)), units, 4, 'idle')
    sheet('wyvern', pixelise(flare_frames('wyvern_water')[:4], 34), units, 4, 'idle')
    for n in ('skeleton', 'skeleton_archer', 'skeleton_mage', 'zombie', 'goblin_elite'):
        sheet(n, pixelise(flare_frames(n), 30), units, 4, 'idle')
    # décor Tiny Tactics : cubes de terrain et objets (32×32)
    T = tt('tinyTacticsTileset00.png'); t = lambda c, r: T.crop((c * 32, r * 32, c * 32 + 32, r * 32 + 32))
    tiles = {'grass': t(0, 0), 'dirt': t(12, 0), 'water': t(1, 2), 'stone': t(9, 5), 'tree': t(1, 3), 'bush': t(0, 3), 'rock': t(0, 4), 'rocks': t(0, 5), 'stump': t(1, 5), 'flower1': t(2, 8), 'flower2': t(4, 8)}
    keys = list(tiles); strip = Image.new('RGBA', (32 * len(keys), 32), (0, 0, 0, 0))
    for i, k in enumerate(keys): strip.alpha_composite(tiles[k], (i * 32, 0))
    strip.save(f'{OUT}/tiles.png')
    json.dump({'tiles': keys, 'units': units}, open(os.path.join(HERE, '..', '..', 'src', 'game', 'sprites.generated.json'), 'w'), indent=1)
    print('ok :', len(units), 'personnages,', len(keys), 'tuiles')

if __name__ == '__main__': main()
