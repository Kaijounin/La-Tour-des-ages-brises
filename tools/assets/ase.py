"""Lecteur minimal de fichiers Aseprite (.aseprite) : images RGBA de chaque frame (calques visibles fusionnés) et étiquettes d'animation."""
import struct, zlib
from PIL import Image

def read_ase(path):
    data = open(path, 'rb').read()
    _size, magic, nframes, W, H, depth = struct.unpack_from('<IHHHHH', data, 0)
    assert magic == 0xA5E0, 'pas un fichier Aseprite'
    assert depth == 32, 'seul le mode RGBA est géré'
    pos, frames, layers, tags = 128, [], [], []
    for _ in range(nframes):
        fsize, fmagic, oldn, dur = struct.unpack_from('<IHHH', data, pos)
        newn = struct.unpack_from('<I', data, pos + 12)[0]
        n = newn or oldn
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        p = pos + 16
        for _ in range(n):
            csize, ctype = struct.unpack_from('<IH', data, p)
            body = p + 6
            if ctype == 0x2004:                                   # calque
                flags = struct.unpack_from('<H', data, body)[0]
                layers.append(bool(flags & 1))
            elif ctype == 0x2005:                                 # cel
                li, x, y, op, kind = struct.unpack_from('<HhhBH', data, body)
                if kind in (0, 2) and (li >= len(layers) or layers[li]):
                    w, h = struct.unpack_from('<HH', data, body + 16)
                    raw = data[body + 20: p + csize]
                    px = raw if kind == 0 else zlib.decompress(raw)
                    cel = Image.frombytes('RGBA', (w, h), px[: w * h * 4])
                    img.alpha_composite(cel, (max(0, x), max(0, y)), (max(0, -x), max(0, -y)))
            elif ctype == 0x2018:                                 # étiquettes
                nt = struct.unpack_from('<H', data, body)[0]; q = body + 10
                for _ in range(nt):
                    a, b = struct.unpack_from('<HH', data, q); q += 17
                    ln = struct.unpack_from('<H', data, q)[0]; q += 2
                    tags.append((data[q: q + ln].decode('utf-8'), a, b)); q += ln
            p += csize
        frames.append((img, dur))
        pos += fsize
    return frames, tags
