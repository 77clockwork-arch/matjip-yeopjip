"""줄을 말한 AI 답을 세고, 그 답에 적힌 걷는 시간과 거리를 모두 뽑아 data/walks.json에 둔다.

  python src/walks.py 답.json [답.json ...]      답.json은 GET /questions/results로 받은 results. 한 파일에 한 주

문장마다 from에 어디서 잰 것인지를 읽고 적는다(역, 공원). 줄 선 집에서 다른 집까지 잰 것이면 '다른 집'.
from이 빈 문장이 남은 주는 화면에 쓰지 않는다. 새 주가 들어와도 첫 화면은 다 읽은 주까지만 센다. 전에 적은 from은 다시 돌려도 남는다.
"""
import json, pathlib, re, sys
from week import QUEUE, ROOT, ai, clean

FILE = ROOT/'data/walks.json'
N = r'\d[\d.,]*(?:\s?\\?[~∼–-]\s?\d+)?\s?'
WALK = re.compile(rf'(?:도보|걸어|걸으|걷)[^.|]{{0,25}}?{N}분|{N}분\s?(?:정도|이내|내외|안팎)?\s?(?:의\s)?(?:거리|걸|도보|떨어)|{N}(?:m|km|미터)(?![A-Za-z0-9²])')

def lined(x):
    """줄을 말한 답인가. 이름이 '줄서는반점'인 식당 때문에 걸리지 않게 식당 이름은 빼고 본다"""
    text = x.get('response_text') or ''
    for n in sorted((e['name'] for e in x['entities']), key=len, reverse=True): text = text.replace(n, ' ')
    return bool(QUEUE.search(text))

def walks(text):
    """걷는 시간이나 거리가 적힌 자리마다 앞뒤를 조금씩 붙여 자른다"""
    out = []
    for s in map(clean, (text or '').split('\n')):
        for m in WALK.finditer(s):
            a, b = max(0, m.start() - 45), m.end() + 12
            out.append(re.sub(r'^\S*\s' if a else r'^', '', s[a:b]).strip() if b >= len(s) else re.sub(r'\s\S*$', '', re.sub(r'^\S*\s' if a else r'^', '', s[a:b])).strip())
    return out

if __name__ == '__main__':
    old = json.loads(FILE.read_text(encoding='utf-8')) if FILE.exists() else {'weeks': {}, 'walks': []}
    said = {(w['week'], w['ask'], w['ai'], w['text']): w['from'] for w in old['walks']}
    for f in sys.argv[1:]:
        results = json.loads(pathlib.Path(f).read_text(encoding='utf-8')); week = results[0]['week_start']
        ok = [(q['question']['slug'], x) for q in results for x in q['responses'] if x['status'] == 'ok']; talk = [(q, x) for q, x in ok if lined(x)]
        old['weeks'][week] = {'answers': len(ok), 'lined': len(talk)}
        new = [{'week': week, 'ask': q, 'ai': ai(x['model_id']), 'text': t} for q, x in talk for t in walks(x['response_text'])]
        old['walks'] = [w for w in old['walks'] if w['week'] != week] + [{**w, 'from': said.get(tuple(w.values()), '')} for w in new]
        print(week, old['weeks'][week], '걷는 시간이나 거리', len(new), '아직 읽지 않음', sum(not w['from'] for w in old['walks'] if w['week'] == week))
    old['weeks'] = dict(sorted(old['weeks'].items())); old['walks'].sort(key=lambda w: w['week'])
    line = lambda v: json.dumps(v, ensure_ascii=False)
    FILE.write_text('{"source": "출처: GenRank.com, https://www.genrank.com/ko-kr/c/places-dining",\n"weeks": {\n' + ',\n'.join(f'  {line(k)}: {line(v)}' for k, v in old['weeks'].items()) + '\n},\n"walks": [\n' + ',\n'.join('  ' + line(w) for w in old['walks']) + '\n]}\n', encoding='utf-8', newline='\n')
