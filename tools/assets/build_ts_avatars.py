"""Portraits (première image, recadrée) des personnages Tiny Swords publics (CC0), pour l'encyclopédie :
le Gobelin dynamiteur et le Chaman gobelin de la Forêt n'existent que dans ces planches publiques."""
import json, os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'ts')
man = json.load(open(os.path.join(ROOT, '..', '..', '..', 'src', 'game', 'ts.generated.json')))
os.makedirs(os.path.join(ROOT, 'avatars'), exist_ok=True)
for k, u in man['units'].items():
    im = Image.open(os.path.join(ROOT, 'units', k + '.png')).convert('RGBA').crop((0, 0, u['w'], u['h']))
    im = im.crop(im.getbbox()); im.save(os.path.join(ROOT, 'avatars', k + '.png'))
    print(k, im.size)
