#!/usr/bin/env python3
"""Measure what a pack face actually samples out of its colormap cell.

    python3 tools/measure-atlas-face.py path/to/model.glb path/to/Textures/colormap.png

The claim under test: each face samples a small window of an atlas cell that holds a stepped
ramp, lands inside one band, and comes out a single flat colour. So a face spans a fraction of
the values the cell contains.

For the largest faces in the model this prints, per face:
  - the UV window in texels
  - how many distinct colours the window actually contains
  - the value range of those colours (max channel, sRGB 0..1)
  - the value range of the whole 64px cell the face sits in
  - the ratio: face range / cell range

A ratio near 0.0x is the flatness. A ratio near 1.0 means the face does see the ramp.

No dependencies beyond Pillow and the standard library.
"""
import json
import struct
import sys
from collections import Counter

try:
    from PIL import Image
except ImportError:
    sys.exit('needs Pillow:  pip install pillow')

GRID = 64  # Kenney atlas cells are on a 64px grid


def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    magic, version, length = struct.unpack_from('<III', data, 0)
    if magic != 0x46546C67:
        raise SystemExit('not a GLB: ' + path)
    off = 12
    gltf, binchunk = None, None
    while off < length:
        clen, ctype = struct.unpack_from('<II', data, off)
        body = data[off + 8: off + 8 + clen]
        if ctype == 0x4E4F534A:
            gltf = json.loads(body.decode('utf-8'))
        elif ctype == 0x004E4942:
            binchunk = body
        off += 8 + clen + ((4 - clen % 4) % 4 if clen % 4 else 0)
    return gltf, binchunk


COMPONENT = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def accessor(gltf, binchunk, index):
    acc = gltf['accessors'][index]
    n = NCOMP[acc['type']]
    fmt, size = COMPONENT[acc['componentType']]
    view = gltf['bufferViews'][acc['bufferView']]
    base = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    stride = view.get('byteStride') or n * size
    out = []
    for i in range(acc['count']):
        o = base + i * stride
        out.append(struct.unpack_from('<' + fmt * n, binchunk, o))
    return out


def value(rgb):
    return max(rgb[0], rgb[1], rgb[2]) / 255.0


def cell_range(img, cx, cy):
    px = img.load()
    vals = []
    x0, y0 = cx * GRID, cy * GRID
    for y in range(y0, min(y0 + GRID, img.height), 2):
        for x in range(x0, min(x0 + GRID, img.width), 2):
            vals.append(value(px[x, y]))
    if not vals:
        return 0.0, 0.0, 0
    return min(vals), max(vals), len(set(round(v, 3) for v in vals))


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    gltf, binchunk = read_glb(sys.argv[1])
    img = Image.open(sys.argv[2]).convert('RGB')
    px = img.load()
    W, H = img.size
    print(f'atlas {sys.argv[2]}  {W}x{H}  cells {W // GRID}x{H // GRID}')

    faces = []
    for mi, mesh in enumerate(gltf.get('meshes', [])):
        for pi, prim in enumerate(mesh.get('primitives', [])):
            attrs = prim.get('attributes', {})
            if 'TEXCOORD_0' not in attrs or 'indices' not in prim:
                continue
            uv = accessor(gltf, binchunk, attrs['TEXCOORD_0'])
            pos = accessor(gltf, binchunk, attrs['POSITION'])
            idx = [i[0] for i in accessor(gltf, binchunk, prim['indices'])]
            for t in range(0, len(idx) - 2, 3):
                tri = [idx[t], idx[t + 1], idx[t + 2]]
                us = [uv[i][0] for i in tri]
                vs = [uv[i][1] for i in tri]
                ps = [pos[i] for i in tri]
                area = abs((ps[1][0] - ps[0][0]) * (ps[2][1] - ps[0][1]) -
                           (ps[2][0] - ps[0][0]) * (ps[1][1] - ps[0][1])) * 0.5
                faces.append((area, mi, pi, us, vs))

    if not faces:
        raise SystemExit('no textured triangles in this model')
    faces.sort(reverse=True)
    print(f'{len(faces)} triangles, reporting the largest {min(6, len(faces))}')
    print()
    print(' face   UV window (texels)   distinct colours   face value range   cell range          ratio')
    for n, (area, mi, pi, us, vs) in enumerate(faces[:6]):
        x0 = min(us) * W
        x1 = max(us) * W
        # glTF UV origin is top-left with v down; Kenney atlases are authored the same way
        y0 = min(vs) * H
        y1 = max(vs) * H
        span_x = max(1, int(round(x1 - x0)))
        span_y = max(1, int(round(y1 - y0)))
        colours = []
        for y in range(int(y0), int(y0) + span_y + 1):
            for x in range(int(x0), int(x0) + span_x + 1):
                if 0 <= x < W and 0 <= y < H:
                    colours.append(px[x, y])
        if not colours:
            continue
        vals = [value(c) for c in colours]
        fr = max(vals) - min(vals)
        cx = int(((x0 + x1) / 2) // GRID)
        cy = int(((y0 + y1) / 2) // GRID)
        cmin, cmax, cn = cell_range(img, cx, cy)
        cr = max(1e-6, cmax - cmin)
        print(f'  {n}    {span_x:3d} x {span_y:3d}          {len(set(colours)):3d}              '
              f'{min(vals):.3f}..{max(vals):.3f}     {cmin:.3f}..{cmax:.3f} ({cn:2d} vals)   {fr / cr:.3f}')

    print()
    print('ratio near 0.0x = the face sees one band of the ramp and reads flat.')
    print('ratio near 1.0  = the face spans the cell and carries its own gradient.')


if __name__ == '__main__':
    main()
