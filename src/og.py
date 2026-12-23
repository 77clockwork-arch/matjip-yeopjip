"""대화방이나 검색에 붙는 그림을 페이지마다 하나씩 그린다. data/og.json -> site/og/**.png (1200x630)

  python src/og.py            Pillow가 있어야 한다
"""
import json, pathlib, random
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).parent.parent
GROUND = 520

@lru_cache(None)
def font(size):
    return ImageFont.truetype(str(ROOT/'src/font/DoHyeon-Regular.ttf'), size)

def person(d, x, h, fill, y=GROUND):
    d.ellipse((x-11, y-h, x+11, y-h+22), fill=fill)
    d.rounded_rectangle((x-12, y-h+25, x+12, y-20), 11, fill=fill)
    d.rectangle((x-9, y-32, x-2, y), fill=fill); d.rectangle((x+2, y-32, x+9, y), fill=fill)

@lru_cache(None)
def ground():
    """모든 그림에 똑같이 들어가는 거리와 줄"""
    im = Image.new('RGB', (1200, 630), '#fff'); d = ImageDraw.Draw(im); r = random.Random(3)
    x = 190
    while x < 1200:
        w, h = r.randint(70, 150), r.randint(90, 190); d.rectangle((x, GROUND-h, x+w, GROUND), fill='#f3f3f1'); x += w + 8
    d.rectangle((0, GROUND-370, 170, GROUND), fill='#d6d6d4')
    for row in (1, 0):
        for i in range(34):
            person(d, 200 + i*30 + r.randint(-3, 3) + row*14, r.randint(76, 92), ['#a3a3a1', '#b4b4b2', '#949492'][r.randrange(3)] if not row else '#c9c9c7', GROUND - row*22)
    d.rectangle((0, GROUND, 1200, GROUND+5), fill='#111')
    return im

def sign(d, x, bottom, name, bg, fg, most, wide):
    """세로 간판. 여섯 글자가 넘으면 두 줄"""
    letters = [c for c in name if c != ' '][:16]; cols = 2 if len(letters) > 6 else 1; rows = -(-len(letters)//cols)
    size = min(wide, most//rows); w, h = cols*(size+8)+18, rows*size+28
    d.rectangle((x, bottom-h, x+w, bottom), fill=bg)
    for i, c in enumerate(letters):
        d.text((x + 9 + (size+8)*(i//rows + .5), bottom - h + 14 + size*(i % rows + .5)), c, font=font(size), fill=fg, anchor='mm')
    return w

def fit(text, size, width):
    while size > 30 and font(size).getlength(text) > width: size -= 4
    return font(size)

def draw(job):
    path, c = job
    im = ground().copy(); d = ImageDraw.Draw(im); bg, fg = c['sign']
    sign(d, 30 if len(c['house'].replace(' ', '')) <= 6 else 8, GROUND-20, c['house'], '#6e6e6c', '#fff', 320, 60)
    d.rectangle((232, GROUND-150, 372, GROUND), fill='#fff', outline='#111', width=5)
    d.polygon([(220, GROUND-92), (232, GROUND-128), (372, GROUND-128), (384, GROUND-92)], fill=bg, outline='#111', width=5)
    d.rectangle((280, GROUND-72, 324, GROUND), fill='#fff', outline='#111', width=5); person(d, 302, 84, '#e4002b')
    w = 2 if len(c['next'].replace(' ', '')) > 6 else 1
    sign(d, 302 - (w*68+18)//2, GROUND-120, c['next'], bg, fg, 330, 60)
    d.text((440, 92), f"{c['house']} 줄 대신", font=fit(f"{c['house']} 줄 대신", 54, 720), fill='#6e6e6c', anchor='lm')
    d.text((440, 190), f"걸어서 {c['walk']}분", font=font(124), fill='#d0021b', anchor='lm')
    d.text((440, 300), c['next'], font=fit(c['next'], 76, 720), fill='#111', anchor='lm')
    price = f"{c['menu']} {c['price']:,}원"; d.text((440, 376), price, font=fit(price, 54, 720), fill='#111', anchor='lm')
    d.text((1170, 580), '맛집옆집', font=font(46), fill='#111', anchor='rm')
    d.text((30, 580), 'AI 답 출처: GenRank.com', font=font(28), fill='#6e6e6c', anchor='lm')
    out = ROOT/'site'/path; out.parent.mkdir(parents=True, exist_ok=True)
    im.quantize(48, Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(out)

if __name__ == '__main__':
    jobs = json.loads((ROOT/'data/og.json').read_text(encoding='utf-8'))
    with ProcessPoolExecutor() as pool:
        n = sum(1 for _ in pool.map(draw, jobs, chunksize=50))
    print(f'그림 {n:,}장')
