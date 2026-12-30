"""답을 읽는 규칙과, 이름만으로 찾은 자리가 맞는지 본다. 자리는 AI 답에 주소가 적힌 식당으로 맞춰 본다.  python tests/test_places.py"""
import csv, gzip, json, pathlib, sys
from collections import defaultdict
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent/'src'))
from pair import ROOT, find, inside, merge, meters, unite, walk
from shops import norm, road
from walks import FILE, lined, walks
from week import blocks, dishes, minutes, queue, won

assert road('서울특별시 용산구 백범로 90길 46 1층') == '백범로90길 46' and road('마포구 숭문길 22-3 (염리동)') == '숭문길 22-3'
assert won('뇨끼는 24,000원, 1인 2만~8만원대') == [24000, 20000] and won('1만 2천 원') == [12000] and won('4.5만원') == [45000]
assert queue(['몽탄: 웨이팅이 긴 편입니다.', '대기 공간이 있어요.', '웨이팅 없이 먹을 수 있어요.', '다대기가 들어가요.'], '몽탄') == '웨이팅이 긴 편입니다.'
assert queue(["'몽탄'은 점심에 웨이팅이 있어요."], '몽탄') == '점심에 웨이팅이 있어요.' and queue(['용산에서는 몽탄이 웨이팅으로 유명해요.'], '몽탄') == '용산에서는 몽탄이 웨이팅으로 유명해요.'
assert not queue(['영업시간과 웨이팅은 방문 전에 확인해 보세요.'], '몽탄') and queue(['웨이팅이 길어요. 대기 상황은 확인해 보세요.'], '몽탄') == '웨이팅이 길어요' and not queue(['줄서는반점에서 짬뽕을 먹었어요.'], '줄서는반점')
assert [minutes(t) for t in ('주말엔 2시간 가까이 웨이팅', '한 시간 반 줄을 섬', '대기 30~40분', '30분 정도 웨이팅', '24시간 영업, 웨이팅 있음', '서면역 5분, 대기실 있음', '웨이팅 있음')] == [120, 90, 40, 30, None, None, None]
assert dishes('돼지국밥과 돈까스') == ['돼지국밥', '돈가스']
told = blocks('### 추천\n- **가집** (종로): 국수 8,000원\n  - 웨이팅 있음\n- **나집**: 밥\n\n방문 전 확인하세요. 가집은 붐벼요.', ['가집', '나집'])
assert told['가집'] == ['가집 (종로): 국수 8,000원', '웨이팅 있음'] and told['나집'] == ['나집: 밥']
assert walk(515) == 10
one = {'slug': 'a', 'asks': ['q'], 'roads': [], 'dishes': [], 'near': [], 'price': None}
m = merge([{'week': '2', 'places': [{**one, 'by': ['x'], 'queue': None}]}, {'week': '1', 'places': [{**one, 'by': ['x', 'y'], 'queue': ['줄', 'x']}]}])[0]
assert m['by'] == ['x'] and m['seen'] == '2' and m['queue'] == ['줄', 'x', '1'] and m['lines'] == ['1']
shop = {**m, 'area': 'x', 'road': '군자로 14', 'found': '이름'}
assert len(unite([{**shop, 'name': '오사이초밥 건대본점', 'shop': '오사이초밥 '}, {**shop, 'name': '오사이초밥', 'shop': '오사이 '}, {**shop, 'name': '다른집', 'shop': '다른집 '}])) == 2

# 줄을 말한 답과 거기 적힌 거리. 식당 이름의 '줄'은 세지 않고, 문장마다 어디서 잰 것인지가 적혀 있다
said = lambda text, *names: lined({'response_text': text, 'entities': [{'name': n} for n in names]})
assert said('몽탄은 웨이팅이 길어요.', '몽탄') and not said('줄서는반점은 짬뽕이 좋아요.', '줄서는반점') and said('줄서는반점은 늘 줄을 서요.', '줄서는반점') and not said('한 줄 설명: 대기실 있음')
assert walks('가집: 서면역 1번 출구에서 도보 2~3분 거리이고, 줄이 길어요.\n나집: 0.4km 거리. 30분 대기') and len(walks('역에서 약 258m 거리.\n삼각지역에서 도보 2 \\~ 3분 거리')) == 2 and not walks('30분 대기, M9타워 111호, 200m²')
W = json.loads(FILE.read_text(encoding='utf-8')); assert all(w['from'] and w['week'] in W['weeks'] for w in W['walks']) and all(0 < v['lined'] < v['answers'] for v in W['weeks'].values()), 'data/walks.json에 읽지 않은 문장이 있음'

week = json.loads(max((ROOT/'data/weeks').glob('*.json')).read_text(encoding='utf-8')); bygu = defaultdict(list)
for r in csv.reader(gzip.open(ROOT/'data/shops.csv.gz', 'rt', encoding='utf-8', newline='')):
    bygu[(r[3], r[4])].append(dict(zip(('name', 'branch', 'kind', 'sido', 'gu', 'dong', 'road'), r[:7]), at=(float(r[7]), float(r[8]))))
good = lost = 0; wrong = []
for area in week['areas']:
    byname, byroad = defaultdict(list), defaultdict(list)
    for (sido, gu), L in bygu.items():
        for s in L if inside(area, sido, gu) else []:
            n = norm(s['name']); byname[n].append(s); byroad[s['road']].append(s)
            if s['branch']: byname[n + norm(s['branch'])].append(s)
            for i in range(3, len(n)): byname['^' + n[:i]].append(s)
    for p in week['places']:
        if p['area'] != area['slug'] or not p['roads']: continue
        true, how = find(p, byname, byroad)
        if how != '주소와 이름': continue
        s, by = find({**p, 'roads': []}, byname, byroad, norm(area['name']))
        if not s: lost += 1
        elif meters(s['at'], true['at']) <= 200: good += 1
        else: wrong.append((p['name'], s['name'], s['dong'], true['dong']))
print(f'이름만으로 찾음 {good+len(wrong)}, 맞음 {good}, 틀림 {len(wrong)} ({good/(good+len(wrong)):.1%}), 못 찾음 {lost}'); print(wrong[:12])
assert good/(good+len(wrong)) > .95
