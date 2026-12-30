"""AI가 추천한 식당의 자리를 찾고, 걸어서 갈 수 있는 옆집을 고른다. data/weeks/*.json + 나라 명단 -> data/pairs.json

  python src/pair.py
"""
import csv, gzip, hashlib, json, math, pathlib, re
from collections import Counter, defaultdict
from shops import norm, road
from week import DISH, dishes, minutes

ROOT = pathlib.Path(__file__).parent.parent
FAR = 15        # 걸어서 15분까지만 옆집으로 친다
TAIL = re.compile(r'\s+\(?[^\s()]*(?:본점|직영점|지점|점|본관|별관)\)?$')

def walk(m):
    """직선거리(m)를 걷는 시간(분)으로. 길은 직선보다 30% 길다고 보고 1분에 67m"""
    return max(1, math.ceil(m*1.3/67))

def meters(a, b):
    return math.hypot((a[0]-b[0])*111320, (a[1]-b[1])*111320*math.cos(math.radians(a[0])))

def inside(area, sido, gu):
    top, name = area['sido'], area['gu']
    if top in ('광주광역시', '전라남도'):                # 2026년에 전남광주통합특별시로 합쳤다
        if sido != '전남광주통합특별시': return False
        if area['level'] == 'sido': return gu in ('동구', '서구', '남구', '북구', '광산구')
    elif sido != top: return False
    return area['level'] == 'sido' or gu == name or gu.startswith(name + ' ')

def spot(rows, wide=150):
    """후보가 모두 한곳에 모여 있으면 그 자리"""
    if rows and max(meters(r['at'], rows[0]['at']) for r in rows) <= wide:
        return rows[0]

def find(p, byname, byroad, place=''):
    """이름과 주소로 자리를 찾는다. 헷갈리면 찾지 않은 것으로 둔다."""
    bare = re.sub(r'\s*\([^)]*\)', '', p['name']).strip(); stem = TAIL.sub('', bare) or bare
    tag = re.sub(r'(?:본|직영|지)?점$', '', norm(bare[len(stem):]))
    like = lambda r: norm(stem)[:3] in norm(r['name'] + r['branch']) or norm(r['name'])[:3] in norm(stem)
    street = re.search(r'(?:거리|골목|시장|타운)$', bare)      # 거리나 시장일 수 있어 같은 이름의 가게가 있을 때만 받는다
    here = [] if street else [r for a in p['roads'] for r in byroad.get(road(a), [])]
    if (s := spot([r for r in here if like(r)])): return s, '주소와 이름'
    if here and spot(here): return here[0], '주소'
    for key, how in ((norm(bare), '이름'), (norm(stem), '이름')):
        rows = byname.get(key, [])
        for keep in (rows, [r for r in rows if tag and tag in norm(r['branch'] + r['dong'] + r['road'])], [r for r in rows if any(r['dong'][:2] == n[:2] for n in p['near'])]):
            if (s := spot(keep)): return s, how
    if len(norm(stem)) >= 3 and not street:                              # '을밀대 평양냉면' = '을밀대'
        rows = [r for k in {norm(stem)[:n] for n in range(3, len(norm(stem)))} for r in byname.get(k, []) if len(norm(r['name'])) >= 3 and norm(r['name']) not in COMMON]
        rows += [r for r in byname.get('^' + norm(stem), []) if len(re.sub('본점$|점$|' + place, '', norm(r['name'])[len(norm(stem)):])) <= 3]
        rows = [r for r in rows if not tag or tag in place or tag in norm(r['name'] + r['branch'] + r['dong'] + r['road'])]
        if (s := spot(rows)): return s, '이름 앞부분'
    return None, None

COMMON = {norm(d) for d in DISH} | {'할머니', '원조', '우리집', '시골집', '전주식당'}

newer = {'queue': lambda q: (minutes(q[0]) is not None, q[2]), 'price': lambda q: q[2]}      # 몇 분인지 적힌 줄 이야기를 먼저, 그다음은 새 주

def merge(weeks):
    """여러 주를 식당마다 하나로 겹친다. 추천한 AI 수는 마지막으로 나온 주의 것"""
    places = {}
    for w in weeks:                                       # 새 주부터
        for p in w['places']:
            q = places.setdefault(p['slug'], {**p, 'seen': w['week'], 'lines': [], 'queue': None, 'price': None})      # lines: 줄 이야기가 있던 주
            for k in ('asks', 'roads', 'dishes', 'near'): q[k] = list(dict.fromkeys(q[k] + p[k]))
            for k in ('queue', 'price'):
                if p[k]: q[k] = max(filter(None, (q[k], [*p[k], w['week']])), key=newer[k])
            if p['queue']: q['lines'].append(w['week'])
    return list(places.values())

def unite(houses):
    """'세디치'와 '세디치 성수'처럼 같은 가게를 찾은 이름은 하나로 합친다. 겹치는 동네(부산, 해운대)도 여기서 묶는다"""
    one, group = {}, {}
    for h in sorted(houses, key=lambda h: (-len(h['by']), h['slug'])):
        name = (h['road'], norm(TAIL.sub('', h['name']))); shop = name if h['found'] == '주소' else (h['road'], h['shop'])
        k = group[name] = group[shop] = group.get(shop) or group.get(name) or shop
        m = one.setdefault(k, {**h, 'areas': []})
        if h['area'] not in m['areas']: m['areas'].append(h['area'])
        if h['seen'] > m['seen']: m['seen'], m['by'] = h['seen'], h['by']
        elif h['seen'] == m['seen']: m['by'] = list(dict.fromkeys(m['by'] + h['by']))
        for k in ('asks', 'dishes'): m[k] = list(dict.fromkeys(m[k] + h[k]))
        for k in ('queue', 'price'):
            if h[k]: m[k] = max(filter(None, (m[k], h[k])), key=newer[k])
        m['lines'] = sorted({*m['lines'], *h['lines']}, reverse=True)
    return list(one.values())

def main():
    weeks = [w for f in sorted((ROOT/'data/weeks').glob('*.json'), reverse=True) if (w := json.loads(f.read_text(encoding='utf-8').replace('\\\\~', '~')))['places']]      # 전에 저장한 주에는 물결표 앞에 빗금이 남아 있다
    places = merge(weeks)
    shops = [dict(zip(('name', 'branch', 'kind', 'sido', 'gu', 'dong', 'road'), r[:7]), at=(float(r[7]), float(r[8]))) for r in csv.reader(gzip.open(ROOT/'data/shops.csv.gz', 'rt', encoding='utf-8', newline=''))]
    bygu = defaultdict(list)
    for s in shops: bygu[(s['sido'], s['gu'])].append(s)
    cheap = []
    for r in csv.DictReader(open(ROOT/'data/cheap.csv', encoding='utf-8', newline='')):
        menu = [(m.rsplit(':', 1)[0], int(m.rsplit(':', 1)[1])) for m in r['menu'].split('|')]
        cheap.append({'id': hashlib.sha1(f"{r['name']}{r['gu']}{r['road']}".encode()).hexdigest()[:8], 'name': r['name'], 'sido': r['sido'], 'gu': r['gu'], 'dong': r['dong'], 'road': r['road'], 'kind': r['kind'],
                      'old': int(r['old']), 'at': (float(r['lat']), float(r['lon'])), 'menu': menu, 'dishes': dishes(' '.join(n for n, _ in menu))})
    grid = defaultdict(list)
    for c in cheap: grid[(int(c['at'][0]*50), int(c['at'][1]*50))].append(c)
    how, houses = Counter(), []
    for area in weeks[0]['areas']:
        rows = [s for (sido, gu), L in bygu.items() if inside(area, sido, gu) for s in L]
        byname, byroad = defaultdict(list), defaultdict(list)
        for s in rows:
            n = norm(s['name']); byname[n].append(s); byroad[s['road']].append(s)
            if s['branch']: byname[n + norm(s['branch'])].append(s)
            for i in range(3, len(n)): byname['^' + n[:i]].append(s)
        for p in places:
            if p['area'] != area['slug']: continue
            s, by = find(p, byname, byroad, norm(area['name'])); how[by] += 1
            if s: houses.append({**p, 'at': s['at'], 'dong': s['dong'], 'road': s['road'], 'found': by, 'shop': s['name'] + ' ' + s['branch']})
    found, houses = len(houses), unite(houses)
    named = {}                                            # 옆집 후보인데 AI가 추천한 집
    for h in houses:
        for c in grid.get((int(h['at'][0]*50), int(h['at'][1]*50)), []):
            if c['road'] == h['road'] and norm(c['name'])[:3] == norm(h['name'])[:3]: named[c['id']] = max(named.get(c['id'], 0), len(h['by'])); h['self'] = c['id']
    for h in houses:
        h['wait'] = h['queue'] and minutes(h['queue'][0]); x, y = int(h['at'][0]*50), int(h['at'][1]*50)
        near = sorted(((walk(meters(h['at'], c['at'])), c['id'], c) for i in (-1, 0, 1) for j in (-1, 0, 1) for c in grid.get((x+i, y+j), []) if c['id'] != h.get('self')), key=lambda t: t[:2])
        h['far'] = near[0][0] if near else None           # 15분 안에 없을 때 가장 가까운 곳까지
        near = [t for t in near if t[0] <= FAR]
        pick = near[:3]                                   # 가까운 셋. 같은 음식을 하는 집이 있으면 그 집을 꼭 넣는다
        same = next((t for t in near if set(t[2]['dishes']) & set(h['dishes'])), None)
        if same and same not in pick: pick = pick[:2] + [same]
        h['next'] = [{'id': t[1], 'walk': t[0], 'same': next((d for d in h['dishes'] if d in t[2]['dishes']), None)} for t in pick]
    used = {n['id'] for h in houses for n in h['next']}
    for c in cheap: c['ai'] = named.get(c['id'], 0)
    lined = [p for p in places if p['queue']]
    timed = sorted(([minutes(t), p['name'], p['area'], p['slug'], t, *p['queue'][1:]] for p in lined for t in p['queue'][0].split(', ') if minutes(t)), key=lambda t: (-t[0], t[1]))      # 몇 분인지 적힌 마디만
    every = [p for w in weeks for p in w['places']]
    crowd = []                                            # AI k곳(5는 5곳 이상)이 추천한 식당 수, 줄 이야기가 있는 식당 수, 언급된 답, 줄 이야기가 있는 답. 모든 주를 더한다
    for k in range(1, 6):
        L = [p for p in every if min(len(p['by']), 5) == k]
        crowd.append([len(L), sum(bool(p['queue']) for p in L), sum(p['said'][0] for p in L), sum(p['said'][1] for p in L)])
    keep = len({p['slug'] for p in weeks[0]['places']} & {p['slug'] for p in weeks[1]['places']}) if len(weeks) > 1 else None
    json.dump({'week': weeks[0]['week'], 'since': weeks[-1]['week'], 'weeks': len(weeks), 'answers': sum(w['answers'] for w in weeks), 'named': len(places), 'now': len(weeks[0]['places']), 'keep': keep, 'lined': len(lined), 'timed': timed, 'crowd': crowd, 'areas': weeks[0]['areas'], 'houses': houses, 'cheap': cheap}, open(ROOT/'data/pairs.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    ok = [h for h in houses if h['next']]
    print(f"줄 이야기 {len(lined)}곳, 그 가운데 몇 분인지 적힌 곳 {len(timed)}: {[(t[1], t[0]) for t in timed]}")
    print(f"자리 찾음 {found:,}/{len(places):,} {dict(how)}, 같은 가게를 합쳐 {len(houses):,}곳\n옆집 있음 {len(ok):,}, 10분 안 {sum(h['next'][0]['walk'] <= 10 for h in ok):,}, 같은 음식 {sum(any(n['same'] for n in h['next']) for h in ok):,}, 옆집 {len(used):,}곳, 그 가운데 AI가 추천한 집 {sum(c['ai'] > 0 for c in cheap if c['id'] in used)}")
    return houses, cheap

if __name__ == '__main__':
    main()
