"""나라 명단 셋을 이 서비스가 쓰는 두 파일로 줄인다. 분기마다 한 번 돌린다.

  python src/shops.py 상가정보.zip 착한가격업소.csv 백년가게.csv

data/shops.csv.gz  AI가 부른 식당의 자리를 찾을 때 쓰는 음식점 이름과 좌표
data/cheap.csv     옆집 후보. 한 끼 메뉴와 값이 적힌 착한가격업소
"""
import csv, gzip, html, io, pathlib, re, sys, zipfile
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor

ROOT = pathlib.Path(__file__).parent.parent
MEAL = (3000, 12000)  # 한 사람이 한 끼로 내는 값
# 끼니로 치지 않는 것: 음료, 빵, 간식, 곁들이는 것
SIDE = re.compile(r'아메리카노|라떼|라테|커피|에스프레소|카푸치노|모카|빵|케[이익]|도[너넛]|쿠키|스무디|주스|쥬스|에이드|음료|소주|맥주|막걸리|'
                  r'공기밥|공깃밥|사리|추가|변경|토핑|계란찜|계란말이|떡볶이|순대\(|튀김|어묵|오뎅|꼬마|만두|김밥|꽈배기|핫도그|토스트|붕어|호떡|타르트|마카롱|휘낭시에|마들렌|'
                  r'샌드|소보로|소보루|크로와상|버블티|미숫가루|식혜|아이스크림|빙수|과자|찹쌀|모찌|와플|베이글|스콘|치킨\(|마리|떡$|차$|티$|\(포장\)|테이크')

def norm(s):
    return re.sub(r'[^가-힣a-z0-9]', '', s.lower())

def road(address):
    """'서울특별시 용산구 백범로 90길 46 1층' -> '백범로90길 46'"""
    a = re.sub(r'\([^)]*\)', ' ', address)
    a = re.sub(r'(로|길)\s+(\d+(?:번|가)?(?:번)?길)', r'\1\2', a)
    m = re.search(r'([가-힣A-Za-z0-9·.]+(?:로|길|고개|거리))\s*(?:지하)?\s*(\d+(?:-\d+)?)(?![\d가-힣]*길)', a)
    return f'{m[1]} {m[2]}' if m else ''

def foods(job):
    path, name = job
    with zipfile.ZipFile(path) as z, z.open(name) as f:
        rows = csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig', newline=''))
        return [(r['상호명'], r['지점명'], r['상권업종중분류명'], r['시도명'], r['시군구명'], r['법정동명'], road(r['도로명주소']),
                 f"{float(r['위도']):.5f}", f"{float(r['경도']):.5f}") for r in rows if r['상권업종대분류명'] == '음식']

def meals(row):
    found = [(row[f'착한가격메뉴 품목{i}'].strip(), int(row[f'착한가격메뉴 가격{i}'] or 0)) for i in range(1, 5)]
    return [(re.sub(r'\s+', ' ', html.unescape(n)), p) for n, p in found if n and MEAL[0] <= p <= MEAL[1] and not SIDE.search(n)]

def main(zip_path, cheap_path, old_path):
    names = [i.filename for i in zipfile.ZipFile(zip_path).infolist() if i.filename.lower().endswith('.csv')]
    with ProcessPoolExecutor(6) as pool:
        shops = [s for part in pool.map(foods, [(zip_path, n) for n in names]) for s in part]
    at = defaultdict(list)
    for s in shops:
        at[(s[3], s[4].split()[0], s[6])].append(s)
    old = {(norm(r['업체명']), road(r['업체주소'])) for r in csv.DictReader(open(old_path, encoding='cp949', newline=''))}
    cheap, dropped = [], defaultdict(int)
    for r in csv.DictReader(open(cheap_path, encoding='utf-8-sig', newline='')):
        if r['구분'] != '외식업':
            continue
        menu, where = meals(r), road(r['주소'])
        here = at.get((r['광역'], r['기초'].split()[0], where), []) if where else []
        name = re.sub(r'\s+', ' ', html.unescape(r['업소명'])).strip()
        same = [s for s in here if norm(name)[:2] and (norm(name)[:3] in norm(s[0] + s[1]) or norm(s[0])[:3] in norm(name))]
        if not menu: dropped['한 끼 메뉴 없음'] += 1
        elif not here: dropped['주소로 자리를 못 찾음'] += 1
        elif not same: dropped['상가 명단에 같은 이름이 없음'] += 1  # 문을 닫았을 수 있어 뺀다
        else:
            s = same[0]
            cheap.append([name, r['광역'], r['기초'], s[5], where, r['업종2(세분류)'].split('_')[-1], s[7], s[8], int((norm(name), where) in old), '|'.join(f'{n}:{p}' for n, p in menu)])
    with gzip.open(ROOT/'data/shops.csv.gz', 'wt', encoding='utf-8', newline='', compresslevel=9) as f:
        csv.writer(f).writerows(sorted(set(shops), key=lambda s: (s[3], s[4], s[6], s[0])))
    with open(ROOT/'data/cheap.csv', 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f); w.writerow(['name', 'sido', 'gu', 'dong', 'road', 'kind', 'lat', 'lon', 'old', 'menu']); w.writerows(cheap)
    print(f'음식점 {len(shops):,}곳, 옆집 후보 {len(cheap):,}곳, 뺀 까닭 {dict(dropped)}')

if __name__ == '__main__':
    main(*sys.argv[1:4])
