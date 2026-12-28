"""Grotte du Minotaure : sol, eau, rochers et petits décors.
Sources (dépôt privé : usage libre dans un jeu, mais revente ou redistribution des fichiers interdite) :
- « RPG Worlds Caves » v2.1 de Szadi art (szadiart.itch.io) : sol, eau, stalagmites, cristaux, champignons ;
- « Free Top-Down Pixel Art Cave Objects » de CraftPix (craftpix.net, licence CraftPix) : cristaux, ossements, statues ;
- « Free Cursed Land Top-Down Pixel Art Tileset » de CraftPix : ossements et rochers.
Le jeu dessine une case de combat sur 64 px : une case = 2 x 2 tuiles de 32 px, sans agrandissement."""
import os, random
from PIL import Image, ImageEnhance

def comps(im, min_px=40):
    """Morceaux d'image séparés (composantes connexes sur l'alpha) : rend leurs boîtes englobantes."""
    a = im.getchannel('A').load(); W, H = im.size; seen = set(); boxes = []
    for y in range(H):
        for x in range(W):
            if a[x, y] < 20 or (x, y) in seen: continue
            st = [(x, y)]; seen.add((x, y)); x0 = x1 = x; y0 = y1 = y; n = 0
            while st:
                u, v = st.pop(); n += 1
                x0, x1, y0, y1 = min(x0, u), max(x1, u), min(y0, v), max(y1, v)
                for du in (-2, -1, 0, 1, 2):
                    for dv in (-2, -1, 0, 1, 2):
                        p, q = u + du, v + dv
                        if 0 <= p < W and 0 <= q < H and (p, q) not in seen and a[p, q] >= 20: seen.add((p, q)); st.append((p, q))
            if n >= min_px: boxes.append((x0, y0, x1 + 1, y1 + 1))
    return boxes

def sheet(imgs, fw, fh, path, anchor='bottom'):
    out = Image.new('RGBA', (fw * len(imgs), fh))
    for i, im in enumerate(imgs):
        if im.width > fw or im.height > fh:
            k = min(fw / im.width, fh / im.height); im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.NEAREST)
        out.alpha_composite(im, (i * fw + (fw - im.width) // 2, fh - im.height if anchor == 'bottom' else (fh - im.height) // 2))
    out.save(path)

def build_cave(rpgw, craft, cursed, dest):
    if not rpgw or not os.path.isdir(rpgw): return None
    out = os.path.join(dest, 'cave'); os.makedirs(out, exist_ok=True)
    rnd = random.Random(7)
    main = Image.open(os.path.join(rpgw, 'MainLev2.0.png')).convert('RGBA')
    # --- sol : tuiles de 32 px du premier bloc (gris sombre), éclaircies pour rester lisibles
    plain, rich = [], []
    for ty in range(1280, 1536, 32):
        for tx in range(0, 288, 32):
            t = main.crop((tx, ty, tx + 32, ty + 32))
            if t.getchannel('A').getextrema()[0] < 255: continue
            g = t.convert('L'); hist = g.histogram(); m = sum(i * c for i, c in enumerate(hist)) / 1024
            var = sum(c * (i - m) ** 2 for i, c in enumerate(hist)) / 1024
            (rich if var > 60 else plain).append(t)
    plain = plain or rich
    floors = []
    for i in range(24):
        f = Image.new('RGBA', (64, 64))
        for qx in (0, 32):
            for qy in (0, 32): f.alpha_composite(rnd.choice(rich if rich and rnd.random() < 0.3 else plain), (qx, qy))
        f = ImageEnhance.Brightness(f).enhance(1.45); f = ImageEnhance.Contrast(f).enhance(1.1)
        floors.append(f)
    sheet(floors, 64, 64, os.path.join(out, 'floor.png'))
    # --- eau : centre du bassin (en bas à droite de la planche)
    waters = []
    for (wx, wy) in [(1440, 1376), (1472, 1408), (1456, 1440), (1488, 1392)]:
        w = main.crop((wx, wy, wx + 32, wy + 32)); f = Image.new('RGBA', (64, 64))
        for qx in (0, 32):
            for qy in (0, 32): f.alpha_composite(w, (qx, qy))
        waters.append(ImageEnhance.Brightness(f).enhance(1.3))
    sheet(waters, 64, 64, os.path.join(out, 'water.png'))
    # --- rochers (obstacles) : stalagmites de Szadi + cristaux et statues de CraftPix
    deco = Image.open(os.path.join(rpgw, 'decorative.png')).convert('RGBA')
    rocks = [deco.crop(b) for b in comps(deco.crop((0, 0, 416, 260)), 300)]
    rocks = [r for r in rocks if 30 <= r.width <= 90]
    big = []
    if craft and os.path.isdir(craft):
        d64 = os.path.join(craft, 'PNG', 'Objects_separately', '64')
        for n in ['Blue-green_crystal_dark_shadow1.png', 'Blue-green_crystal_dark_shadow2.png', 'white_crystal_dark_shadow2.png', 'caveman_statue_dark_shadow1.png', 'Beige_rpck_dark_shadow2.png', 'Beige_rpck_dark_shadow3.png']:
            p = os.path.join(d64, n)
            if os.path.exists(p): im = Image.open(p).convert('RGBA'); big.append(im.crop(im.getbbox()))
    sheet(rocks + big, 96, 112, os.path.join(out, 'rocks.png'))
    # --- petits décors (sans effet sur le jeu) : cristaux, champignons, ossements
    small = []
    if craft and os.path.isdir(craft):
        d32 = os.path.join(craft, 'PNG', 'Objects_separately', '32')
        for n in sorted(os.listdir(d32)):
            if 'dark' in n or 'vertical' in n:
                im = Image.open(os.path.join(d32, n)).convert('RGBA'); small.append(im.crop(im.getbbox()))
        d64 = os.path.join(craft, 'PNG', 'Objects_separately', '64')
        for n in ['mushroom2_dark_shadow2.png', 'mushroom3_dark_shadow3.png', 'Bonefire_dark_shadow.png']:
            p2 = os.path.join(d64, n)
            if os.path.exists(p2): im = Image.open(p2).convert('RGBA'); im = im.crop(im.getbbox()); small.append(im.resize((im.width * 3 // 4, im.height * 3 // 4), Image.NEAREST))
    if cursed and os.path.isdir(cursed):
        sep = os.path.join(cursed, 'PNG', 'Objects_separetely')
        for n in sorted(os.listdir(sep)):
            if n.startswith('Bones_shadow1_') and len(small) < 40:
                im = Image.open(os.path.join(sep, n)).convert('RGBA'); im = im.crop(im.getbbox())
                px = [q for q in im.getdata() if q[3] > 100]
                red = sum(1 for r, g, b2, _ in px if r > 120 and r > g * 1.6) / max(1, len(px))
                if im.width <= 60 and im.height <= 60 and red < 0.04: small.append(im)   # pas d'os ensanglantés
    sheet(small, 64, 64, os.path.join(out, 'decos.png'), anchor='center')
    print(f'  grotte : {len(floors)} sols, {len(waters)} eaux, {len(rocks) + len(big)} rochers, {len(small)} décors')
    return {'floor': len(floors), 'water': len(waters), 'rocks': len(rocks) + len(big), 'decos': len(small), 'rw': 96, 'rh': 112}

if __name__ == '__main__':
    import sys, json
    r = build_cave(*sys.argv[1:4], sys.argv[4]); print(json.dumps(r))
