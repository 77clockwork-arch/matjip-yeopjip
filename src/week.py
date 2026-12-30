"""GenRank.com의 AI 답에서 식당 이름, 줄 이야기, 값, 주소를 뽑아 주마다 data/weeks/날짜.json에 둔다. 최근 4주를 쓴다.

  GENRANK_API_KEY=... python src/week.py                    없는 주만 받는다. 새 주가 없으면 GET /runs 한 번으로 끝난다
  python src/week.py regions.json 답.json [답.json ...]      받아 둔 답으로 다시 뽑는다

부르는 경로 (모두 language=ko)
  GET /runs                        새로 측정한 주가 있는지
  GET /regions                     식당 질문이 있는 동네
  GET /questions/results           이번 주 답. 질문 50개씩
  GET /questions/{slug}/results    지난 주 답. 질문 하나씩
받지 못하면 까닭을 data/status.json에 적는다. 화면은 저장해 둔 주로 계속 보여 주고 맨 위에 그 까닭을 적는다.
"""
import datetime, json, os, pathlib, re, sys, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict

ROOT = pathlib.Path(__file__).parent.parent
OUT, STATUS = ROOT/'data/weeks', ROOT/'data/status.json'
WEEKS, LIMIT = 4, 900     # 최근 4주. 하루에 받는 질문 수. 50개를 한 번에 받아도 50번으로 세고, 하루 한도는 1,000번
KST = datetime.timezone(datetime.timedelta(hours=9))
API = 'https://www.genrank.com/api/v2'
LEAVES = {'places-dining', 'places-dining-korean', 'places-dining-chinese', 'places-dining-japanese', 'places-dining-western'}
AI = {'openai': 'ChatGPT', 'anthropic': 'Claude', 'google': 'Gemini', 'serpapi/google-ai-overview': '구글 AI 개요', 'serpapi/naver-ai-overview': '네이버 AI 브리핑', 'serpapi/naver-ai-mode': '네이버 AI탭'}
DISH = ('물냉면 비빔냉면 냉면 막국수 밀면 칼국수 수제비 잔치국수 비빔국수 고기국수 콩국수 쌀국수 국수 우동 라멘 짜장면 짬뽕 볶음밥 탕수육 돼지국밥 순대국 콩나물국밥 소머리국밥 국밥 해장국 '
        '설렁탕 곰탕 갈비탕 육개장 삼계탕 추어탕 감자탕 매운탕 대구탕 김치찌개 된장찌개 청국장 순두부 부대찌개 동태찌개 비빔밥 돌솥밥 백반 정식 쌈밥 보리밥 제육 불고기 생선구이 고등어 낙지 주꾸미 '
        '아구찜 코다리 보쌈 족발 삼겹살 갈비 닭갈비 닭볶음탕 돈가스 초밥 회덮밥 덮밥 규동 텐동 카레 오므라이스 파스타 피자 스테이크 함박 샤브샤브 떡볶이').split()
SAME = {'자장면': '짜장면', '돈까스': '돈가스', '돈카츠': '돈가스', '돈카쓰': '돈가스', '스시': '초밥', '쭈꾸미': '주꾸미', '순댓국': '순대국', '설농탕': '설렁탕', '라면': '라멘', '제육볶음': '제육', '아귀찜': '아구찜'}
QUEUE = re.compile(r'웨이팅|(?<![가-힣])대기(?!\s*(?:공간|표|실|석|업|가능))|줄\s*(?:을|이)?\s*(?:서|선|설(?!명)|길)|오픈런')
CALM = re.compile(r'(?:웨이팅|대기|줄|오픈런)[^.\n]{0,14}(?:없|적은|적어|적고|짧|피하|피할|않|덜)|덜 붐|한산|지원|방식|여부|인기 (?:가게|식당|맛집|매장)|맛집들')
CHECK = re.compile(r'(?:웨이팅|대기)(?:(?!있|길|긴|많|생기|생길|발생|잦)[^.]){0,30}(?:확인|참고)')      # 줄이 있다는 말이 아니라 확인해 보라는 말
LONG = r'(?<!\d)(?!24)(?:\d{1,2}|한|두|세)\s?시간(?:\s?(?:반|30분))?|(?<!\d)\d{2,3}\s?분'
MINUTES = re.compile(rf'(?:{LONG})[^.\n영숙]{{0,12}}(?:웨이팅|대기|기다|줄)|(?:웨이팅|대기|기다)[^.\n영숙]{{0,12}}(?:{LONG})')     # 몇 분 줄인지까지 적힌 문장
TIP = re.compile(r'^\W*(?:방문\s*(?:전|팁|Tip)|팁|참고|주의|💡|📌|※|한 곳만|하나만|상황별|목적|혹시|원하|대부분|전체적)')
MORE = re.compile(r'^(?:주소|위치|영업|시간|특징|메뉴|대표|가격|추천|포인트|예약|주차|전화|분위기|이유|비고|웨이팅|대기)')
WON = re.compile(r'(\d{1,3}(?:,\d{3})+|\d{4,6})\s*원|(\d{1,2}(?:\.\d)?)\s*(?:만\s*원?\s*)?(?:[~∼\-–]\s*\d{1,2}(?:\.\d)?\s*)?만\s*(?:(\d)\s*천\s*)?원')
ROAD = re.compile(r'[가-힣0-9·]+(?:로|길)\s?(?:\d+(?:번|가)?길\s?)?\d+(?:-\d+)?(?![\d가-힣]*(?:길|호선|번 출구|번출구))')
NEAR = re.compile(r'(?<![가-힣])(?:[가-힣]{1,5}\d?(?:동|역|읍|면)|[가-힣]{2,4}\d가)(?![가-힣])')     # 동네와 역 이름. 같은 이름이 여럿일 때 가른다

NOT = re.compile(r'^(?:네이버|카카오|캐치테이블|테이블링|블루리본|미쉐린|미슐랭|망고플레이트|다이닝코드|식신|구글|인스타그램|유튜브|배달의민족|쿠팡이츠|요기요)(?:$|\s|맵|지도|예약|플레이스|서베이|가이드)')  # 식당으로 잡힌 앱과 안내서

def ai(model):
    return AI.get(model) or AI[model.split('/')[0]]

def clean(line):
    line = re.sub(r'\\([~*_#>\[\]().-])', r'\1', line)                # 마크다운에서 기호 앞에 붙인 빗금
    line = re.sub(r'\(\s*\[[^\]]*\]\([^)]*\)\s*\)', '', line)          # 문장 끝 출처 링크
    line = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', line)
    line = re.sub(r'\[[\d., ]+\]|\[강조[^\]]*\]|_[\w-]{16,}_\d+|\*\*|`', '', line)
    return re.sub(r'\s+', ' ', re.sub(r'^[\s#>*•\-–·\d.)]*(?=\D)', '', line.strip())).strip()

def blocks(text, names):
    """답을 줄로 나눠, 식당 이름이 앞에 온 줄부터 다음 식당 앞까지를 그 식당 이야기로 본다."""
    names = sorted(names, key=len, reverse=True)
    out, raw, now, titled = defaultdict(list), defaultdict(list), None, False
    for line in (text or '').split('\n'):
        s = clean(line)
        if not s:
            continue
        found, rest = [], s
        for n in names:
            if n in rest:
                found.append((s.find(n), n)); rest = rest.replace(n, ' ' * len(n))
        found.sort()
        if s.count('|') >= 2:                                           # 표는 한 줄이 한 식당
            if len(found) == 1:
                out[found[0][1]].append(s)
            now = None
        elif found and found[0][0] <= 24 and len(found) <= 2 and not TIP.search(s):
            now, titled = found[0][1], line.lstrip().startswith('#')
            out[now].append(s); raw[now].append(line)
        elif TIP.search(s) or line.lstrip().startswith('#') or len(found) > 1:
            now = None
        elif now and (titled or line[:1] in ' \t' or MORE.search(s) or raw[now] and 'map.naver.com' in raw[now][-1]):
            out[now].append(s); raw[now].append(line)
        else:
            now = None
    return out

def won(text):
    found = [int(a.replace(',', '')) if a else int(float(b)*10000) + int(c or 0)*1000 for a, b, c in WON.findall(text)]
    return [p for p in found if 5000 <= p <= 300000]

def minutes(text):
    """몇 분 줄인지. '한 시간 반 웨이팅' -> 90. 적혀 있지 않으면 None"""
    m = MINUTES.search(text)
    if not m: return None
    n, hour, half = re.search(r'(\d+|한|두|세)\s?(?:(시간)\s?(반|30분)?|분)', m[0]).groups()
    return ({'한': 1, '두': 2, '세': 3}.get(n) or int(n)) * (60 if hour else 1) + (30 if half else 0)

best = lambda t: (minutes(t) is None, len(t))          # 몇 분인지 적힌 문장을 먼저, 그다음은 짧은 문장

def queue(lines, name):
    """줄 이야기가 담긴 문장 하나. 맨 앞의 가게 이름과 '특징:' 같은 머리말은 뗀다."""
    head = re.compile(rf"^\W*{re.escape(name)}['’\"”)]*(?:(?:은|는|이|가|의|도)(?=\s))?")
    said = [re.sub(r'^[^:]{0,14}:(?!\d)', '', head.sub('', t.strip())).strip(' ,(·)—-') for s in lines for t in re.split(r'(?<=[다요음함됨임])[.!]?\s+(?=[^\s])|(?<=\.)\s+|\s\|\s', s)]
    said = [t for t in said if QUEUE.search(CHECK.sub('', t.replace(name, ''))) and not CALM.search(t) and not TIP.search(t) and 8 <= len(t) <= 110]     # 이름이 '줄서는반점'일 수 있다
    return min(said, key=best) if said else ''

def dishes(text):
    for a, b in SAME.items():
        text = text.replace(a, b)
    hit = []
    for d in DISH:                                                      # 긴 이름부터라 '돼지국밥'이 '국밥'을 가린다
        if d in text:
            hit.append(d); text = text.replace(d, ' ')
    return hit

def facts(results, regions):
    regions = {r['id']: r for r in regions}
    areas, places = {}, {}
    for q in results:
        key, area = q['question']['slug'].split('--')
        r = regions[q['question']['region_id']]
        a = areas.setdefault(area, {'slug': area, 'level': r['level'], 'gu': r['name_ko'], 'sido': regions[r['parent_id']]['name_ko'] if r['parent_id'] else r['name_ko'], 'answers': 0})
        if key == 'places-dining':
            a['name'] = q['question']['text'].split(' 맛집')[0]
        for x in q['responses']:
            a['answers'] += x['status'] == 'ok'
            names = {e['name']: e for e in x['entities'] if not NOT.search(e['name'])}
            told = blocks(x.get('response_text'), names)
            for n, e in names.items():
                p = places.setdefault(e['id'], {'id': e['id'][:8], 'slug': e['slug'], 'name': n, 'area': area, 'asks': [], 'by': [], 'said': [0, 0], 'price': None, 'queue': None, 'roads': [], 'dishes': [], 'near': []})
                who, text = ai(x['model_id']), ' '.join(told[n])
                if who not in p['by']: p['by'].append(who)
                if q['question']['slug'] not in p['asks']: p['asks'].append(q['question']['slug'])
                if (w := won(text)) and (not p['price'] or min(w) < p['price'][0]): p['price'] = [min(w), who]
                w = queue(told[n], n); p['said'][0] += 1; p['said'][1] += bool(w)                     # 언급된 답, 그 가운데 줄 이야기가 있는 답
                if w and (not p['queue'] or best(w) < best(p['queue'][0])): p['queue'] = [w, who]
                p['roads'] += [m for m in ROAD.findall(text.replace(n, ' ')) if m not in p['roads']]
                p['dishes'] += [d for d in dishes(text) if d not in p['dishes']]
                p['near'] += [m for m in NEAR.findall(text.replace(n, ' ')) if m not in p['near']]
    return {'week': results[0]['week_start'], 'answers': sum(a['answers'] for a in areas.values()), 'areas': list(areas.values()), 'places': list(places.values())}

def get(path, wait=0, **query):
    time.sleep(wait)
    url = f'{API}{path}?{urllib.parse.urlencode({"language": "ko", **query})}'
    ask = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + os.environ.get('GENRANK_API_KEY', '').strip(), 'User-Agent': 'matjip-yeopjip'})
    for turn in range(4):
        try:
            with urllib.request.urlopen(ask, timeout=90) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or turn == 3: raise
            time.sleep(min(int(e.headers.get('Retry-After') or 20), 90))

def save(results, regions):
    f = facts(results, regions); P = f['places']; OUT.mkdir(parents=True, exist_ok=True)
    (OUT/f"{f['week']}.json").write_text(json.dumps(f, ensure_ascii=False, indent=0), encoding='utf-8')
    print(f"{f['week']} 답 {f['answers']:,}개, 식당 {len(P):,}곳, 줄 이야기 {sum(bool(p['queue']) for p in P)}곳, 값 {sum(bool(p['price']) for p in P):,}곳, 주소 {sum(bool(p['roads']) for p in P):,}곳", flush=True)

def fetch():
    if datetime.datetime.now(KST).weekday() == 6: return print('일요일은 GenRank.com이 측정하는 날이라 한도가 100번. 내일 받음')
    weeks = [r['week_start'] for r in get('/runs', scope='regional')['runs'] if r['status'] == 'completed'][:WEEKS]
    for old in OUT.glob('*.json'):
        if old.stem not in weeks: old.unlink()
    todo = [w for w in weeks if not (OUT/f'{w}.json').exists()]
    if not todo: return print('새로 측정한 주 없음', weeks[0])
    regions = get('/regions')['regions']
    slugs = [f"{l['key']}--{r['slug']}" for r in regions for l in r['leaves'] if l['key'] in LEAVES]
    for week in todo[:LIMIT//len(slugs)]:                 # 나머지 주는 다음 날 받는다
        if week == weeks[0]: got = [q for i in range(0, len(slugs), 50) for q in get('/questions/results', slugs=','.join(slugs[i:i+50]))['results']]
        else:
            try: got = [get(f'/questions/{s}/results', week=week, wait=2.1) for s in slugs]
            except urllib.error.HTTPError as e:
                if e.code != 404: return print(week, '지난 주는 다음에 받음', e.code)            # 이번 주만으로도 화면은 만든다
                (OUT/f'{week}.json').write_text(json.dumps({'week': week, 'answers': 0, 'areas': [], 'places': []}), encoding='utf-8'); continue   # 식당 질문을 하지 않은 주
        save(got, regions)

WHY = {401: '열쇠가 맞지 않음', 403: '열쇠가 맞지 않음', 429: '한도 초과'}
if __name__ == '__main__':
    if len(sys.argv) > 2:
        regions, *answers = [json.loads(pathlib.Path(a).read_text(encoding='utf-8')) for a in sys.argv[1:]]
        for a in answers: save(a, regions['regions'])
        sys.exit()
    error = None
    try: fetch()
    except urllib.error.HTTPError as e: error = WHY.get(e.code, f'GenRank.com 오류 {e.code}')
    except (urllib.error.URLError, TimeoutError): error = 'GenRank.com에 연결 안 됨'
    STATUS.write_text(json.dumps({'day': str(datetime.datetime.now(KST).date()), 'error': error}, ensure_ascii=False), encoding='utf-8')
    print(error or '받기 끝'); sys.exit(bool(error) and not any(OUT.glob('*.json')))
