#!/usr/bin/env python3
"""מאפיית הסופגניות – הכנת נכסי משחק היצירה החופשית (assets/bakery/game/).

מעתיק את חבילת הנכסים המקורית (game-assets/ מהמארז) כמו שהיא, ומפיק לידה נגזרות לטעינה מהירה בדפדפן:
  * לכל PNG ב-art/ וב-serving/ – קובץ WebP באותו שם ובאותה תיקייה (lossy q92, alpha ללא אובדן, אותן מידות ואותו origin).
    המשחק טוען רק את ה-WebP; ה-PNG נשארים כמקור האמת לעדכון עתידי.
  * art/masks/ring-<coating>.png – מסכת "שפת בצק" לציפויי הדונאטס: בחלק מציפויי ring מצויר פס בצק זהוב בתחתית ובשולי החור.
    המסכה מסמנת רק את הפס הזה (לא את הסוכריות המוטמעות), כדי שהמשחק יצבע אותו בצבע הבצק שנבחר.
  * art/thumbs/<shape>-<coating>.webp ו-art/thumbs/base-<shape>.webp – תמונות קטנות לבורר (בצק קלאסי).

שימוש:  python3 tools/bakery-game-assets.py <תיקיית game-assets מהמארז>
דורש: Pillow, numpy, scipy.  הסקריפט אינו משנה את קובצי המקור ואינו נוגע ב-assets/bakery/print/.
"""
import json, os, shutil, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
DEST = os.path.join(ROOT, 'assets', 'bakery', 'game')
THUMB = 192


def hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b); d = np.maximum(mx - mn, 1e-6)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, s, mx


def load(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(float) / 255


def ring_masks(art, coatings):
    """פס הבצק הזהוב שמצויר בתוך ציפויי ring. אזור הייחוס נלקח מציפוי התות (שאין בו גוונים דומים לבצק),
    ובכל ציפוי נבחרים בתוכו רק פיקסלים בגוון בצק – כך סוכריות, אגוזים וזילופים נשארים כפי שהם."""
    ref_img = load(os.path.join(art, 'coatings', 'ring-strawberry.png'))
    h, s, v = hsv(ref_img)
    edge = ndimage.distance_transform_edt(ref_img[..., 3] > .5) < 45
    ref = (h >= 15) & (h <= 50) & (s > .35) & (v > .55) & (ref_img[..., 3] > 0) & edge
    ref = ndimage.binary_dilation(ndimage.binary_closing(ref, iterations=3), iterations=8)
    os.makedirs(os.path.join(DEST, 'art', 'masks'), exist_ok=True)
    out = []
    for c in coatings:
        a = load(os.path.join(art, c['file']))
        h, s, v = hsv(a)
        m = ref & (h >= 16) & (h <= 54) & (s > .25) & (v > .55) & (a[..., 3] > 0)
        m = ndimage.binary_opening(m, iterations=1)
        lab, n = ndimage.label(m)
        if n:
            sizes = ndimage.sum(m, lab, range(1, n + 1))
            m = np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz >= 40])
        img = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
        name = 'masks/ring-%s.png' % c['id']
        img.save(os.path.join(DEST, 'art', name), optimize=True)
        out.append(name)
    return out


def webp(src, dst):
    Image.open(src).convert('RGBA').save(dst, 'WEBP', quality=92, alpha_quality=100, method=6, exact=True)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = os.path.abspath(sys.argv[1])
    if not os.path.isfile(os.path.join(src, 'art', 'assets.json')):
        sys.exit('לא נמצא art/assets.json בתיקייה ' + src)
    for sub in ('art', 'backgrounds', 'serving', 'print'):
        shutil.copytree(os.path.join(src, sub), os.path.join(DEST, sub), dirs_exist_ok=True)
    art = os.path.join(DEST, 'art')
    manifest = json.load(open(os.path.join(art, 'assets.json'), encoding='utf-8'))

    n = 0
    for folder in ('art/bases', 'art/coatings', 'art/decorations', 'serving'):
        d = os.path.join(DEST, folder)
        for f in sorted(os.listdir(d)):
            if f.endswith('.png'):
                webp(os.path.join(d, f), os.path.join(d, f[:-4] + '.webp')); n += 1

    masks = ring_masks(art, manifest['coatings']['ring'])

    tdir = os.path.join(art, 'thumbs'); os.makedirs(tdir, exist_ok=True)
    for shape, b in manifest['bases'].items():
        base = Image.open(os.path.join(art, b['file'])).convert('RGBA')
        base.resize((THUMB, THUMB), Image.LANCZOS).save(os.path.join(tdir, 'base-%s.webp' % shape), 'WEBP', quality=88, method=6)
        for c in manifest['coatings'][shape]:
            im = base.copy(); im.alpha_composite(Image.open(os.path.join(art, c['file'])).convert('RGBA'))
            im.resize((THUMB, THUMB), Image.LANCZOS).save(os.path.join(tdir, '%s-%s.webp' % (shape, c['id'])), 'WEBP', quality=88, method=6)
    print('WebP: %d קבצים, מסכות: %d, תמונות בורר: ב-%s' % (n, len(masks), os.path.relpath(tdir, ROOT)))


if __name__ == '__main__':
    main()
