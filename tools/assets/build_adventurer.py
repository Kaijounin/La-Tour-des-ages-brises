"""Héros du joueur : « The Adventurer » homme et femme (Sscary, sscary.itch.io, version gratuite).
Le paquet ne dit rien de la redistribution des fichiers : comme les packs payants, il va dans le dépôt privé.
Images de 48 x 64, 8 par ligne ; on garde la direction « bas-droite » (le moteur retourne l'image vers la gauche),
agrandie 3 fois au plus proche voisin. Pas d'attaque dans la version gratuite : la ruée (Dash) en tient lieu."""
import os
from PIL import Image

PACKS = {'adv_m': ('The Male adventurer - Free', {'idle': 'Idle/idle_right_down.png', 'run': 'Walk/walk_right_down.png', 'attack': 'Dash/Dash_right_Down.png', 'up': 'Walk/walk_right_up.png'}),
         'adv_f': ('The Female Adventurer - Free', {'idle': 'Idle/Idle_Right_Down.png', 'run': 'Walk/walk_Right_Down.png', 'attack': 'Dash/Dash_Right_Down.png', 'up': 'Walk/walk_Right_Up.png'})}
FPS = {'idle': (8, True), 'run': (12, True), 'attack': (16, False), 'up': (12, True)}
K = 3

def build_adventurers(root, dest):
    units, avatars = {}, {}
    os.makedirs(os.path.join(dest, 'units'), exist_ok=True); os.makedirs(os.path.join(dest, 'avatars'), exist_ok=True)
    for name, (folder, anims) in PACKS.items():
        base = next((os.path.join(r, folder) for r in [root] if os.path.isdir(os.path.join(r, folder))), None)
        if not base:
            for dp, dn, _ in os.walk(root):
                if folder in dn: base = os.path.join(dp, folder); break
        if not base: print('  (pas trouvé :', folder, ')'); continue
        frames, spec = [], {}
        for a, f in anims.items():
            im = Image.open(os.path.join(base, f)).convert('RGBA'); n = im.width // 48
            spec[a] = [len(frames), len(frames) + n - 1, *FPS[a]]
            frames += [im.crop((i * 48, 0, i * 48 + 48, 64)).resize((48 * K, 64 * K), Image.NEAREST) for i in range(n)]
        box = None
        for fr in frames:
            b = fr.getbbox()
            if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
        cx = 24 * K; half = max(cx - box[0], box[2] - cx); box = (cx - half, box[1], cx + half, box[3])
        frames = [fr.crop(box) for fr in frames]; W, H = frames[0].size
        sheet = Image.new('RGBA', (W * len(frames), H))
        for i, fr in enumerate(frames): sheet.alpha_composite(fr, (i * W, 0))
        sheet.save(os.path.join(dest, 'units', name + '.png'))
        b0 = frames[0].getbbox()
        units[name] = {'w': W, 'h': H, 'n': len(frames), 'foot': b0[3], 'top': b0[1], 'scale': 1.0, 'anims': spec}
        av = frames[0].crop(b0); av.save(os.path.join(dest, 'avatars', name + '.png')); avatars[name] = {'w': av.width, 'h': av.height}
    return units, avatars
