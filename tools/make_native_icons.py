#!/usr/bin/env python3
"""Generates Android (mipmaps, adaptive icon layers, splash) and iOS (AppIcon, Splash) image resources
from tools/brand/*.png + www/assets/default/img/icon.png. Run after tools/make_brand.mjs."""
import os, json
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
B = os.path.join(ROOT, 'tools', 'brand')
icon = Image.open(os.path.join(ROOT, 'www/assets/default/img/icon.png')).convert('RGBA')
fg = Image.open(os.path.join(B, 'icon_fg.png')).convert('RGBA')
splash = Image.open(os.path.join(B, 'splash_2732.png')).convert('RGB')
res = os.path.join(ROOT, 'android/app/src/main/res')

# ---- Android launcher icons
sizes = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
fgs = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
def round_mask(sz):
    from PIL import ImageDraw
    m = Image.new('L', (sz * 4, sz * 4), 0); ImageDraw.Draw(m).ellipse([0, 0, sz * 4 - 1, sz * 4 - 1], fill=255)
    return m.resize((sz, sz), Image.LANCZOS)
def rounded_mask(sz, r):
    from PIL import ImageDraw
    m = Image.new('L', (sz * 4, sz * 4), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, sz * 4 - 1, sz * 4 - 1], radius=r * 4, fill=255)
    return m.resize((sz, sz), Image.LANCZOS)
for d, sz in sizes.items():
    base = icon.resize((sz, sz), Image.LANCZOS)
    sq = base.copy(); sq.putalpha(rounded_mask(sz, int(sz * 0.18)))
    sq.save(os.path.join(res, f'mipmap-{d}', 'ic_launcher.png'))
    rd = base.copy(); rd.putalpha(round_mask(sz)); rd.save(os.path.join(res, f'mipmap-{d}', 'ic_launcher_round.png'))
    fsz = fgs[d]
    layer = Image.new('RGBA', (fsz, fsz), (0, 0, 0, 0))
    inner = fg.resize((int(fsz * 0.62), int(fsz * 0.62)), Image.LANCZOS)   # keep inside the 66% adaptive safe zone
    layer.paste(inner, ((fsz - inner.width) // 2, (fsz - inner.height) // 2), inner)
    layer.save(os.path.join(res, f'mipmap-{d}', 'ic_launcher_foreground.png'))
# adaptive background colour
open(os.path.join(res, 'values', 'ic_launcher_background.xml'), 'w').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1A1020</color>\n</resources>\n')
# drawable-v24 foreground vector from the template is replaced by the raster mipmap foreground
for stale in ('drawable-v24/ic_launcher_foreground.xml', 'drawable/ic_launcher_background.xml'):
    p = os.path.join(res, stale)
    if os.path.exists(p): os.remove(p)
# ---- Android splash (legacy windowBackground + pre-12)
dens = {'mdpi': (320, 480), 'hdpi': (480, 800), 'xhdpi': (720, 1280), 'xxhdpi': (960, 1600), 'xxxhdpi': (1280, 1920)}
os.makedirs(os.path.join(res, 'drawable'), exist_ok=True)
splash.resize((960, 960), Image.LANCZOS).save(os.path.join(res, 'drawable', 'splash.png'))
for d, (w, h) in dens.items():
    for pre, (ww, hh) in (('port', (w, h)), ('land', (h, w))):
        dd = os.path.join(res, f'drawable-{pre}-{d}'); os.makedirs(dd, exist_ok=True)
        canvas = Image.new('RGB', (ww, hh), (0x1a, 0x10, 0x20))
        s = min(ww, hh); mark = splash.resize((s, s), Image.LANCZOS)
        canvas.paste(mark, ((ww - s) // 2, (hh - s) // 2))
        canvas.save(os.path.join(dd, 'splash.png'), optimize=True)
# ---- iOS
ios = os.path.join(ROOT, 'ios/App/App/Assets.xcassets')
ai = os.path.join(ios, 'AppIcon.appiconset')
for f in os.listdir(ai):
    if f.endswith('.png'): os.remove(os.path.join(ai, f))
icon.convert('RGB').save(os.path.join(ai, 'AppIcon-512@2x.png'))   # 1024x1024, opaque (App Store requirement)
json.dump({"images": [{"filename": "AppIcon-512@2x.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}], "info": {"author": "xcode", "version": 1}},
          open(os.path.join(ai, 'Contents.json'), 'w'), indent=2)
sp = os.path.join(ios, 'Splash.imageset')
for f in os.listdir(sp):
    if f.endswith('.png'): os.remove(os.path.join(sp, f))
for n in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'):
    splash.save(os.path.join(sp, n), optimize=True)
print('native icons/splash written')
