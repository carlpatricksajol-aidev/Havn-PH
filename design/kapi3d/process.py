"""Kapi in 3D (Higgsfield GPT Image 2.6 renders, 16 Dec 2026) -> web pictures for ECStay.
hold: the photo window is cut out with a soft matte (the bandana knot and its shadow stay), so a real room photo sits
behind Kapi's print. Prints the window and caption boxes in % of the final picture.
Usage: python process.py [out_dir]"""
import json, os, sys
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1] if len(sys.argv) > 1 else r'C:\Clients\Havn-PH-draft\assets\kapi'
os.makedirs(out, exist_ok=True)


def crop_alpha(im, pad=4):
    a = np.array(im)[..., 3]
    ys, xs = np.nonzero(a > 6)
    box = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(im.width, xs.max() + 1 + pad), min(im.height, ys.max() + 1 + pad))
    return im.crop(box), box


def save(im, name, height, q=86):
    w = round(im.width * height / im.height)
    r = im.resize((w, height), Image.LANCZOS)
    p = os.path.join(out, name)
    r.save(p, 'WEBP', quality=q, method=6, alpha_quality=92)
    return r.size, os.path.getsize(p)


info = {}

# ---- hold: Kapi holding the print -------------------------------------------------------------------------------
im = Image.open(os.path.join(here, 'hold-b.png')).convert('RGBA')
a = np.array(im).astype(float)
X0, X1, Y0, Y1 = 354, 674, 515, 795          # the grey window (measured: x 354-673, y 515-794)
ref = np.array([217.0, 217.0, 219.0])
win = a[Y0:Y1, X0:X1]
c = win[..., :3]
d = np.sqrt(((c - ref) ** 2).sum(-1) / 3.0)
alpha = np.clip((d - 3.0) / 46.0, 0, 1)
fg = (c - (1 - alpha)[..., None] * ref) / np.maximum(alpha, 1e-3)[..., None]
fg = np.clip(fg, 0, 255)
win[..., :3] = np.where(alpha[..., None] > 0, fg, 0)
win[..., 3] = np.minimum(win[..., 3], alpha * 255)
a[Y0:Y1, X0:X1] = win
hold = Image.fromarray(a.round().astype(np.uint8), 'RGBA')
hold_c, box = crop_alpha(hold)
H = 880
size, nbytes = save(hold_c, 'hold.webp', H)
sx = size[0] / hold_c.width
cw, ch = hold_c.width, hold_c.height
pct = lambda v, tot: round(100.0 * v / tot, 3)
info['hold'] = {
    'size': size, 'bytes': nbytes, 'aspect': round(size[0] / size[1], 4),
    # the photo window, in % of the picture (left, top, width, height)
    'win': [pct(X0 - box[0], cw), pct(Y0 - box[1], ch), pct(X1 - X0, cw), pct(Y1 - Y0, ch)],
    # the thick bottom border of the print, where the caption goes (x 327-700, y 795-845 in the render)
    'cap': [pct(354 - box[0], cw), pct(797 - box[1], ch), pct(320, cw), pct(46, ch)],
}

# ---- peek: Kapi looking over an edge, paws on it -----------------------------------------------------------------
im = Image.open(os.path.join(here, 'peek-a.png')).convert('RGBA')
pk, box = crop_alpha(im, pad=2)
# the cut along the bottom must be the very bottom of the picture
size, nbytes = save(pk, 'peek.webp', 480)
info['peek'] = {'size': size, 'bytes': nbytes, 'aspect': round(size[0] / size[1], 4)}

# ---- wave --------------------------------------------------------------------------------------------------------
im = Image.open(os.path.join(here, 'wave-a.png')).convert('RGBA')
wv, box = crop_alpha(im)
size, nbytes = save(wv, 'wave.webp', 720)
info['wave'] = {'size': size, 'bytes': nbytes, 'aspect': round(size[0] / size[1], 4)}

print(json.dumps(info, indent=1))
json.dump(info, open(os.path.join(here, 'layout.json'), 'w'), indent=1)

# ---- asleep and awake, lying down (the footer): one shared crop so the two pictures line up exactly ---------------
sl = Image.open(os.path.join(here, 'sleep-b.png')).convert('RGBA')
aw = Image.open(os.path.join(here, 'awake-b.png')).convert('RGBA')
both = np.maximum(np.array(sl)[..., 3], np.array(aw)[..., 3])
ys, xs = np.nonzero(both > 6)
box = (max(0, xs.min() - 3), max(0, ys.min() - 3), min(sl.width, xs.max() + 4), min(sl.height, ys.max() + 4))
size, nbytes = save(sl.crop(box), 'sleep.webp', 300)
info['sleep'] = {'size': size, 'bytes': nbytes, 'aspect': round(size[0] / size[1], 4)}
size, nbytes = save(aw.crop(box), 'awake.webp', 300)
info['awake'] = {'size': size, 'bytes': nbytes, 'aspect': round(size[0] / size[1], 4)}

# ---- a student looking for a room (backpack, phone) ----------------------------------------------------------------
st, box = crop_alpha(Image.open(os.path.join(here, 'student-a.png')).convert('RGBA'))
size, nbytes = save(st, 'student.webp', 520)
info['student'] = {'size': size, 'bytes': nbytes, 'aspect': round(size[0] / size[1], 4)}

print(json.dumps({k: v for k, v in info.items() if k in ('sleep', 'awake', 'student')}))
json.dump(info, open(os.path.join(here, 'layout.json'), 'w'), indent=1)

# ---- for the other pages (plan board, 16 Dec 2026): covering his eyes (sign-in code), walking with a key (listing
# form's step bar), lost with a map (404 and a room that is not there) ---------------------------------------------
for src, name, h, pad in [('eyes-a.png', 'eyes.webp', 480, 2), ('keys-a.png', 'keys.webp', 360, 4), ('map-b.png', 'map.webp', 640, 4)]:
    im, box = crop_alpha(Image.open(os.path.join(here, src)).convert('RGBA'), pad=pad)
    size, nbytes = save(im, name, h)
    info[name.split('.')[0]] = {'size': size, 'bytes': nbytes, 'aspect': round(size[0] / size[1], 4)}
print(json.dumps({k: v for k, v in info.items() if k in ('eyes', 'keys', 'map')}))
json.dump(info, open(os.path.join(here, 'layout.json'), 'w'), indent=1)

# ---- peek and eyes share one crop, so the sign-in can swap them in place (16 Dec 2026, later) -------------------
pk = Image.open(os.path.join(here, 'peek-a.png')).convert('RGBA')
ey = Image.open(os.path.join(here, 'eyes-a.png')).convert('RGBA')
both = np.maximum(np.array(pk)[..., 3], np.array(ey)[..., 3])
ys, xs = np.nonzero(both > 6)
box = (max(0, xs.min() - 2), max(0, ys.min() - 2), min(pk.width, xs.max() + 3), min(pk.height, ys.max() + 1))
for im, name in [(pk, 'peek.webp'), (ey, 'eyes.webp')]:
    size, nbytes = save(im.crop(box), name, 480)
    info[name.split('.')[0]] = {'size': size, 'bytes': nbytes, 'aspect': round(size[0] / size[1], 4)}
print(json.dumps({k: v for k, v in info.items() if k in ('peek', 'eyes')}))
json.dump(info, open(os.path.join(here, 'layout.json'), 'w'), indent=1)
