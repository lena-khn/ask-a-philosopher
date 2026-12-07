# Bakes one cover picture per book (assets/covers/books/*.webp) and the plan the app reads
# (src/data/cover-plan.json, src/data/cover-images.ts). The app draws the title, number and author on top.
#
# Two looks, alternating on the shelf, both showing the painting in its own colours:
#   editorial — off-white paper with a letter-spaced title; the painting below (or above) a torn-paper edge
#   classic   — the painting full-bleed above (or below) a solid colour band that carries the title
#   motif     — paper only; the app draws an ornament (thinkers with no authentic likeness)
#
# Which painting each book gets is in tools/cover_catalogue.py: the painting long used on that book, or one
# of its subject or of the person it is about. Never a mood painting; different books, different paintings.
#
# Usage: python tools/build-covers.py            (needs Pillow)
import hashlib
import json
import math
import os
import random
import re

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'assets', 'covers', 'books')
W, H = 360, 551  # 132 × 202 cover, about 2.7×

CATALOG = json.load(open(os.path.join(ROOT, 'src', 'data', 'catalog.json'), encoding='utf-8'))

# ---------------------------------------------------------------- the art
# The paintings, and which book gets which, are in tools/cover_catalogue.py.
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cover_catalogue import ART, AUTHOR_ART, BOOK_ART  # noqa: E402

A = 'assets/art/'
C = 'assets/covers/'
# Title pages of first editions.
PAGES = {
    'zarathustra': (C + 'thus-spoke-zarathustra.jpg', 'Also sprach Zarathustra, first edition (1883)'),
    'jenseits': (C + 'beyond-good-and-evil.jpg', 'Jenseits von Gut und Böse, first edition (1886)'),
    'goetzen': (C + 'twilight-of-the-idols.jpg', 'Götzen-Dämmerung, first edition (1889)'),
    'menschliches': (C + 'human-all-too-human.jpg', 'Menschliches, Allzumenschliches, first edition (1878)'),
    'urtheilskraft': (C + 'critique-of-judgment.jpg', 'Critik der Urtheilskraft, first edition (1790)'),
    'discours': (C + 'discourse-on-the-method.jpg', 'Discours de la méthode, first edition (1637)'),
    'genealogie': (C + 'on-the-genealogy-of-morality.jpg', 'Zur Genealogie der Moral, first edition (1887)'),
    'morgenroethe': (C + 'the-dawn-of-day.jpg', 'Morgenröthe, first edition (1881)'),
    'froehliche': (C + 'the-gay-science.jpg', 'Die fröhliche Wissenschaft, first edition (1882)'),
    'wagner': (C + 'the-case-of-wagner.jpg', 'Der Fall Wagner and other writings, collected edition (Leipzig, 1895)'),
    'unzeitgemaesse': (C + 'untimely-meditations.jpg', 'Unzeitgemässe Betrachtungen, second meditation, first edition (1874)'),
    'prolegomena': (C + 'prolegomena-to-any-future-metaphysics.jpg', 'Prolegomena, first edition (1783)'),
    'welt': (C + 'the-world-as-will-and-representation.jpg', 'Die Welt als Wille und Vorstellung, second edition (1844)'),
    'twoTreatises': (C + 'two-treatises-of-government.jpg', 'Two Treatises of Government, first edition (1690)'),
    'essayLocke': (C + 'an-essay-concerning-human-understanding.jpg', 'An Essay Concerning Humane Understanding, first edition (1690)'),
    'discorsi': (C + 'discourses-on-livy.jpg', 'Discorsi sopra la prima deca di Tito Livio, Aldine edition (1540)'),
    'principe': (C + 'the-prince.jpg', 'Il Principe, edition of 1550'),
    'ethica': (C + 'ethics-spinoza-book.jpg', 'Ethica, from the Opera Posthuma (1677)'),
    'principia': (C + 'principles-of-philosophy.jpg', 'Principia Philosophiae, Amsterdam edition (1656)'),
    'meditationes': (C + 'meditations-on-first-philosophy.jpg', 'Meditationes de prima philosophia, first edition (1641)'),
    'marcus1559': (C + 'meditations.jpg', 'Marcus Aurelius, Xylander’s first edition (Zurich, 1558)'),
}

MOTIF_AUTHORS = {'al-ghazali', 'ibn-sina'}
# The Library's "Popular" titles (src/app/(tabs)/books.tsx), which it shows first.
POPULAR = [r'^Meditations$', r'^Apology$', r'^The Republic$', r'^Tao Te Ching$', r'^The Enchiridion$', r'^Beyond Good and Evil$',
           r'^Thus Spake Zarathustra', r'^The Prince', r'^The Dhammapada$', r'(?i)Nicomachean ethics', r'^Symposium$', r'^Ethics']

# ---------------------------------------------------------------- colours
# Editorial: off-white paper and a muted title colour. Illustrated: dark paper and the colour of the line-work.
PAPER_LIGHT = ['#F3EFE7', '#EFE8DA', '#ECE9E1', '#F2EADF', '#EEEBE3']
ACCENT_LIGHT = ['#A8884F', '#AD5A3B', '#4F6475', '#6E7342', '#7A3434', '#8A6A3E']
PAPER_DARK = ['#1E2A3A', '#3A1E22', '#1F3328', '#2B2420', '#14161A', '#3B2A18']
ACCENT_DARK = ['#D6AA5A', '#C9A15E', '#D9B26A', '#CFAE73', '#E0B870', '#C8A458']


def hx(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def seed_of(s):
    return int(hashlib.md5(s.encode('utf-8')).hexdigest()[:8], 16)


# ---------------------------------------------------------------- picture making
_cache = {}


def load(path):
    if path not in _cache:
        _cache[path] = Image.open(os.path.join(ROOT, path)).convert('RGB')
    return _cache[path]


def crop(img, cx, cy, w, aspect, jitter=0):
    """A crop of `aspect` (w/h) centred on (cx, cy), `w` of the picture's width; nudged for repeats."""
    iw, ih = img.size
    if jitter:
        r = random.Random(jitter)
        cx += r.uniform(-0.06, 0.06)
        cy += r.uniform(-0.05, 0.05)
        w *= r.uniform(0.8, 1.15)
    pw = w * iw
    ph = pw / aspect
    if ph > ih:
        ph = ih
        pw = ph * aspect
    if pw > iw:
        pw = iw
        ph = pw / aspect
    x0 = min(max(cx * iw - pw / 2, 0), iw - pw)
    y0 = min(max(cy * ih - ph / 2, 0), ih - ph)
    return img.crop((round(x0), round(y0), round(x0 + pw), round(y0 + ph)))


def region_of(name, r):
    """(file, credit, cx, cy, w) for a shot: a painting's focus region, or a nudged copy of its first one."""
    if name.startswith('page:'):
        path, credit = PAGES[name[5:]]
        return path, credit, 0.5, {'top': 0.30, 'middle': 0.52}.get(r, 0.3), 0.92
    path, credit, regions = ART[name]
    if isinstance(r, int):
        return (path, credit) + tuple(regions[r])
    cx, cy, w = regions[0]
    cx, cy, w = {'a1': (cx, cy, w * 0.68), 'a2': (cx - 0.13, cy, w * 0.8), 'a3': (cx + 0.13, cy, w * 0.8)}[r]
    return path, credit, cx, cy, min(w, 1.0)


def shots_of(entry):
    """'key' gives every region of a painting and then nudged crops; 'key#2' one region; 'page:x' a title page."""
    if entry.startswith('page:'):
        return [(entry, 'top'), (entry, 'middle')]
    if '#' in entry:
        key, i = entry.split('#')
        return [(key, int(i))]
    return [(entry, i) for i in range(len(ART[entry][2]))] + [(entry, a) for a in ('a1', 'a2', 'a3')]


def matches(b):
    """The paintings tied to this book (its work, its subject), first match wins."""
    for who, rx, entries in BOOK_ART:
        if (who is None or who == b['author']) and re.search(rx, b['title'], re.I):
            return entries
    return []


def noise(size, amount, rnd, blur=0):
    n = Image.effect_noise(size, 64).point(lambda v: 128 + (v - 128) * amount / 64)
    if blur:
        n = n.filter(ImageFilter.GaussianBlur(blur))
    return n


def paper(color, grain, rnd, dark):
    base = Image.new('RGB', (W, H), hx(color))
    # mottling: large soft blotches, then fine grain
    blot = Image.effect_noise((W // 12, H // 12), 64).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(10))
    blot = blot.point(lambda v: 128 + (v - 128) * (0.55 if dark else 0.25))
    fine = Image.effect_noise((W, H), 64).point(lambda v: 128 + (v - 128) * grain / 64)
    for layer in (blot, fine):
        base = ImageChops.overlay(base, Image.merge('RGB', (layer, layer, layer)))
    return base


def torn_edge(rnd, base_y, up):
    """Points of a torn edge across the cover; `up` tears the paper away from the top."""
    pts = []
    ph1, ph2 = rnd.uniform(0, 6.28), rnd.uniform(0, 6.28)
    x = 0
    while x <= W + 6:
        y = base_y + 7 * math.sin(x / 47 + ph1) + 4 * math.sin(x / 17 + ph2) + rnd.uniform(-2.2, 2.2)
        pts.append((x, y))
        x += rnd.uniform(3, 7)
    return pts


def editorial(shot_img, rnd, paper_c, variant):
    """Off-white paper with the painting showing through a torn edge (art below for variant 0, above for 1)."""
    page = paper(paper_c, 7, rnd, False)
    tear_y = H * (0.53 if variant == 0 else 0.47)
    pts = torn_edge(rnd, tear_y, variant == 1)
    art_h = int(H - tear_y + 18) if variant == 0 else int(tear_y + 18)
    art = shot_img(W / art_h).resize((W, art_h), Image.LANCZOS)
    art = true_colour(art)
    canvas = page.copy()
    art_y = H - art_h if variant == 0 else 0
    layer = Image.new('RGB', (W, H))
    layer.paste(art, (0, art_y))
    # darken where the author's name sits on the painting
    shade = Image.new('L', (W, H), 0)
    sd = ImageDraw.Draw(shade)
    for i in range(110):
        y = H - 1 - i if variant == 0 else i
        sd.line([(0, y), (W, y)], fill=int(150 * (1 - i / 110) ** 1.6))
    layer = Image.composite(Image.new('RGB', (W, H), (12, 9, 7)), layer, shade)
    mask = Image.new('L', (W, H), 0)
    md = ImageDraw.Draw(mask)
    poly = pts + [(W + 10, H + 10), (-10, H + 10)] if variant == 0 else pts + [(W + 10, -10), (-10, -10)]
    md.polygon(poly, fill=255)
    # a soft shadow cast by the paper onto the painting
    shadow = Image.new('L', (W, H), 0)
    ImageDraw.Draw(shadow).line(pts, fill=170, width=9)
    shadow = shadow.filter(ImageFilter.GaussianBlur(5))
    shadow = ImageChops.multiply(shadow, mask)
    layer = Image.composite(Image.new('RGB', (W, H), (0, 0, 0)), layer, shadow.point(lambda v: v * 0.55))
    canvas.paste(layer, (0, 0), mask)
    # the torn paper's white core along the edge
    rim = Image.new('L', (W, H), 0)
    rd = ImageDraw.Draw(rim)
    off = 1 if variant == 0 else -1
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        wdt = rnd.uniform(1.5, 4.5)
        rd.polygon([(x1, y1), (x2, y2), (x2, y2 + off * wdt), (x1, y1 + off * wdt)], fill=255)
    rim = rim.filter(ImageFilter.GaussianBlur(0.6))
    canvas.paste(Image.new('RGB', (W, H), (252, 250, 245)), (0, 0), rim)
    return canvas


# Drawings, photographs and title pages on a light ground: printed from their dark lines.
def feather(size, box_fade):
    """A mask fading out toward the edges listed in box_fade (left, top, right, bottom fractions)."""
    w, h = size
    m = Image.new('L', size, 255)
    d = ImageDraw.Draw(m)
    l, t, r, b = box_fade
    for i in range(w):
        f = 1.0
        if l and i < w * l:
            f = min(f, i / (w * l))
        if r and i > w * (1 - r):
            f = min(f, (w - i) / (w * r))
        d.line([(i, 0), (i, h)], fill=int(255 * f))
    col = Image.new('L', size, 255)
    dc = ImageDraw.Draw(col)
    for j in range(h):
        f = 1.0
        if t and j < h * t:
            f = min(f, j / (h * t))
        if b and j > h * (1 - b):
            f = min(f, (h - j) / (h * b))
        dc.line([(0, j), (w, j)], fill=int(255 * f))
    return ImageChops.multiply(m, col)


def dark_paper(paper_c, rnd):
    page = paper(paper_c, 16, rnd, True)
    light = Image.new('RGB', (W, H), tuple(min(255, c + 26) for c in hx(paper_c)))
    # faint cloud-scroll pattern, as in the reference
    pat = Image.new('L', (W, H), 0)
    pd = ImageDraw.Draw(pat)
    for _ in range(3):
        cx, cy = rnd.uniform(-40, W + 40), rnd.uniform(-40, H + 40)
        for k in range(rnd.randint(2, 4)):
            r = 46 + k * 30
            pd.arc([cx - r, cy - r * 0.8, cx + r, cy + r * 0.8], rnd.uniform(0, 120), rnd.uniform(200, 340), fill=60, width=10)
    pat = pat.filter(ImageFilter.GaussianBlur(1.5))
    page = Image.composite(light, page, pat)
    # a diagonal shaft of light
    beam = Image.new('L', (W, H), 0)
    y0 = rnd.uniform(0.25, 0.55) * H
    ImageDraw.Draw(beam).polygon([(W * 0.15, H), (W, y0 - 60), (W, y0 + 120), (W * 0.55, H)], fill=34)
    beam = beam.filter(ImageFilter.GaussianBlur(14))
    page = Image.composite(light, page, beam)
    return page


def true_colour(art):
    """The painting as it is: full colour, a touch of contrast, never toned."""
    art = ImageOps.autocontrast(art, cutoff=0.3)
    return ImageEnhance.Color(art).enhance(1.08)


def classic(shot_img, rnd, band_c, accent, variant):
    """A classic paperback: the painting full-bleed in its own colours, with a solid band for the words
    (below the painting for variant 0, above it for 1) and a thin rule between them."""
    band_h = int(H * 0.31)
    art_h = H - band_h
    art = true_colour(shot_img(W / art_h).resize((W, art_h), Image.LANCZOS))
    page = Image.new('RGB', (W, H), hx(band_c))
    grain = Image.effect_noise((W, H), 64).point(lambda v: 128 + (v - 128) * 6 / 64)
    page = ImageChops.overlay(page, Image.merge('RGB', (grain, grain, grain)))
    art_y = 0 if variant == 0 else band_h
    page.paste(art, (0, art_y))
    d = ImageDraw.Draw(page)
    line_y = art_h if variant == 0 else band_h - 1
    d.rectangle([0, line_y - 1, W, line_y + 1], fill=hx(accent))
    return page


def short(t):
    return re.sub(r'\s+', ' ', t).strip()


def volume(t):
    m = re.search(r'\b(?:vol(?:ume)?\.?|band|part|book|τόμος)\s+([\dIVX]+|one|two|three|four|five|[ΑΒΓΔΕ])\b', t, re.I)
    if not m:
        return None
    v = m.group(1)
    roman = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6}
    greek = {'Α': 1, 'Β': 2, 'B': 2, 'Γ': 3, 'Δ': 4, 'Ε': 5}
    words = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5}
    if v.isdigit():
        return int(v)
    return roman.get(v.upper()) or greek.get(v) or words.get(v.lower())


def file_name(b):
    slug = re.sub(r'[^a-z0-9-]', '', b['id'].lower()).strip('-') or 'book'
    return f"{b['language']}-{slug}.webp"


def available(entry):
    key = entry.split('#')[0]
    if key.startswith('page:'):
        return True
    return key in ART and os.path.exists(os.path.join(ROOT, ART[key][0]))


def candidates(b):
    """The book's own paintings first, taken in turn (so two editions of a work get two paintings before
    two crops of one), then the author's other pictures."""
    out = []
    for group in (matches(b), AUTHOR_ART.get(b['author'], [])):
        lists = [shots_of(e) for e in group if available(e)]
        for i in range(max((len(l) for l in lists), default=0)):
            out += [l[i] for l in lists if i < len(l) and l[i] not in out]
    return out


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    # Books tied to a particular artwork pick before the rest; English books (the shelf) first.
    specific = lambda b: bool(matches(b))
    order = sorted(range(len(CATALOG)), key=lambda i: (CATALOG[i]['language'] != 'en', not specific(CATALOG[i]), i))
    # Where each book stands on the Library shelf (the same order as src/app/(tabs)/books.tsx), so that
    # light and dark covers alternate like a chequerboard in its two columns, and a book's number is its
    # place on its author's shelf.
    src = open(os.path.join(ROOT, 'src', 'data', 'philosophers.ts'), encoding='utf-8').read()
    people = re.findall(r"\{ id: '([^']+)'.*?free: (true|false)", src)
    rank = {pid: (0 if free == 'true' else 100) + i for i, (pid, free) in enumerate(people)}
    popular = lambda b: any(re.search(rx, b['title']) for rx in POPULAR)
    shelf = sorted(CATALOG, key=lambda b: (rank.get(b['author'], 999), b['language'] != 'en', not popular(b), b['title'].casefold()))
    slot, place, count = {}, {}, {}
    for b in shelf:
        place[b['id']] = count.get(b['author'], 0)
        count[b['author']] = place[b['id']] + 1
        slot[b['id']] = len(slot)
    used = {}
    plan = {}
    for i in order:
        b = CATALOG[i]
        n = place[b['id']]
        g = slot[b['id']]
        row = g // 2
        sd = seed_of(b['id'])
        rnd = random.Random(sd)
        ah = seed_of(b['author'])
        vol = volume(b['title'])
        num = vol or (n + 1)
        entry = {'num': f'{num:02d}', 'file': file_name(b)}
        if b['author'] in MOTIF_AUTHORS:
            pc = PAPER_DARK[(ah + n) % len(PAPER_DARK)]
            tint = ACCENT_DARK[(ah + n * 2) % len(ACCENT_DARK)]
            img = dark_paper(pc, rnd)
            entry.update(family='motif', variant=0, paper=pc, accent=tint, credit='')
        else:
            cands = candidates(b)
            # first unused shot; otherwise the least used one, nudged so the crop is still its own
            pick = next((c for c in cands if c not in used), None)
            if pick is None:
                pick = min(cands, key=lambda c: used.get(c, 0))
            jitter = used.get(pick, 0)
            used[pick] = jitter + 1
            name, crop_name = pick
            kind = 'page' if name.startswith('page:') else 'art'
            path, credit, cx, cy, w = region_of(name, crop_name)
            src = load(path)
            shot_img = lambda aspect: crop(src, cx, cy, w, aspect, jitter and sd + jitter)
            # A chequerboard of light and dark on the shelf; alternate rows flip the layout.
            family = 'editorial' if (row + g) % 2 == 0 else 'classic'
            variant = row % 2
            if family == 'editorial':
                pc = PAPER_LIGHT[(ah + row) % len(PAPER_LIGHT)]
                accent = ACCENT_LIGHT[(ah + row) % len(ACCENT_LIGHT)]
                img = editorial(shot_img, rnd, pc, variant)
            else:
                pc = PAPER_DARK[(ah + row) % len(PAPER_DARK)]
                accent = ACCENT_DARK[(ah + row) % len(ACCENT_DARK)]
                img = classic(shot_img, rnd, pc, accent, variant)
            entry.update(family=family, variant=variant, paper=pc, accent=accent, credit=credit, shot=f'{name}/{crop_name}' + (f'+{jitter}' if jitter else ''))
        img.save(os.path.join(OUT_DIR, entry['file']), 'WEBP', quality=72, method=6)
        plan[b['id']] = entry
    with open(os.path.join(ROOT, 'src', 'data', 'cover-plan.json'), 'w', encoding='utf-8') as f:
        json.dump({k: plan[k] for k in sorted(plan)}, f, ensure_ascii=False, indent=0)
    with open(os.path.join(ROOT, 'src', 'data', 'cover-images.ts'), 'w', encoding='utf-8') as f:
        f.write('// Generated by tools/build-covers.py: the baked cover picture of each book.\n')
        f.write('export const COVER_IMAGES: Record<string, number> = {\n')
        for k in sorted(plan):
            f.write(f"  {json.dumps(k)}: require('@/assets/covers/books/{plan[k]['file']}'),\n")
        f.write('};\n')
    # pictures of books no longer in the catalogue (removed last, so a running dev server never misses one)
    keep = {e['file'] for e in plan.values()}
    for f in os.listdir(OUT_DIR):
        if f not in keep:
            os.remove(os.path.join(OUT_DIR, f))
    size = sum(os.path.getsize(os.path.join(OUT_DIR, f)) for f in os.listdir(OUT_DIR))
    print(f'{len(plan)} covers, {size // 1024} KB')


if __name__ == '__main__':
    main()
