# 맛집옆집

맛집 줄에 서 있을 때, 걸어서 갈 싼 밥집을 간판으로 가리키는 휴대폰 웹.

https://77clockwork-arch.github.io/matjip-yeopjip/

[휴대폰에서 써 보는 영상 33초](https://www.youtube.com/shorts/FznRG9xMJcY)

![첫 화면, 맛집 페이지, 휴대폰이 옆집 쪽을 볼 때](docs/phone.png)

## 쓰는 사람과 때

일행과 맛집에 갔는데 앞에 서른 명이 서 있다. 한 사람은 더 못 기다리겠다고 한다. 지도를 열면 다른 맛집이 나오고 거기도 줄이다. 지금 줄 선 집 이름을 넣으면 걸어서 몇 분 거리의 8,000원대 밥집이 나온다. 휴대폰을 돌리면 그쪽에서 화면이 간판 색으로 켜진다.

- 기다릴 수 있는 시간이 30분까지라는 사람 78% ([조사](https://www.wikitree.co.kr/articles/1167166))
- 올해 1~8월 점심 웨이팅 45.3% 증가 ([캐치테이블](https://www.wikitree.co.kr/articles/1160940))

## 다른 점

- AI가 추천한 식당에서 출발해, AI가 추천하지 않은 집에 도착한다. 옆집 2,874곳 중 AI가 추천한 집은 141곳
- 결과는 길 그림 한 장. 기다리는 시간과 걷는 시간을 같은 자로 그린다
- 휴대폰 나침반과 위치로 옆집 쪽을 가리킨다

## 심사 항목마다 볼 곳

| 항목 | 화면 | 코드 |
|---|---|---|
| 독창성 | 맛집 페이지의 길 그림, ‘이 집 쪽 가리키기’ | [street.mjs](src/street.mjs), [app.js](src/app.js)의 `point` |
| 데이터 | 첫 화면 ‘AI 여럿이 추천한 집일수록 줄’ | [week.py](src/week.py)의 `queue`, [pair.py](src/pair.py)의 `merge`, `crowd` |
| 사용자와 문제 | 첫 화면 첫 줄, ‘지금 여기서 옆집 찾기’, ‘이번 주 새로 줄 이야기가 나온 집’ | 위의 ‘쓰는 사람과 때’ |
| 핵심 기능 | 맛집 페이지에서 예상 대기, 간판 고르기, 가리키기, 길찾기, 일행에게 보내기 | [app.js](src/app.js) |
| 디자인 | 모든 페이지. 회색은 줄, 색은 옆집 간판 | [style.css](src/style.css) 맨 위 규칙, [폭마다 잰 표](docs/phone.md) |
| 검색 노출 | 맛집, 옆집, 동네, 질문마다 주소와 제목과 공유 그림. `sitemap.xml` | [build.mjs](src/build.mjs)의 `page`, [og.py](src/og.py) |
| GenRank 연결 | 줄마다 ‘AI 5곳 추천 … 12월 20일 주’가 GenRank.com 링크 | [build.mjs](src/build.mjs)의 `gen`, `source` |
| 안정성 | 새 주를 못 받은 까닭, 꺼진 위치 권한, 없는 이름, 없는 주소 안내 | [week.py](src/week.py)의 `fetch`, [app.js](src/app.js)의 `say`, [tests](tests) |

## 데이터에서 찾은 것

2026년 12월 6일 주부터 20일 주까지, 75개 동네 식당 질문의 AI 답 4,748개를 셌다.

| 추천한 AI | 식당 100곳 중 줄 이야기가 있는 곳 | 언급 한 번마다 |
|---|---|---|
| 1곳 | 1 | 1.3% |
| 2곳 | 4 | 2.0% |
| 3곳 | 9 | 3.6% |
| 4곳 | 20 | 6.8% |
| 5곳 이상 | 25 | 8.4% |

- AI 여럿이 추천한 집일수록 줄 이야기가 많다. 많이 언급돼서 생긴 차이인지 보려고 언급 한 번마다 다시 셌고, 그래도 여섯 배쯤 차이가 난다
- 줄 이야기가 있는 식당 374곳 중 248곳은 걸어서 10분 안에 옆집이 있다. 서울은 AI가 추천한 식당의 87%
- 한 끼 값의 가운데 값은 AI 답에 15,000원, 그 옆집은 8,000원

세는 코드: [src/week.py](src/week.py)의 `facts`, [src/pair.py](src/pair.py)의 `crowd`

## 써 보는 순서

1. 첫 화면에서 `우진해장국`을 넣고 고른다
2. 예상 대기를 30분에서 60분으로 민다. 그림의 줄과 ‘몇 분 빠름’, 앉는 시각이 바뀐다
3. 둘째 간판을 누른다. 길 그림이 그 집으로 바뀐다
4. ‘이 집 쪽 가리키기’를 누르고 휴대폰을 돌린다. 그쪽을 보면 화면이 간판 색으로 켜진다
5. ‘길찾기’를 누르면 맛집 앞에서 그 집까지 걷는 길이 카카오맵으로 열린다. ‘일행에게 보내기’는 고른 집과 예상 대기를 함께 보낸다. ‘여기로 감’을 누르면 안 선 줄이 첫 화면에 쌓인다

## 다시 여는 때

줄을 설 때마다. 그리고 매주 ‘이번 주 새로 줄 이야기가 나온 집’이 바뀐다. 첫 화면에는 지금까지 안 선 줄이 쌓인다.

## GenRank API를 쓴 곳

| 경로 | 쓰는 곳 | 화면에 보이는 것 |
|---|---|---|
| `GET /runs` | `fetch` | 측정한 주. 새 주가 있을 때만 다음을 부른다 |
| `GET /regions` | `fetch` | 동네 75곳 |
| `GET /questions/results` | `fetch` | 이번 주 추천한 AI, 줄 이야기, 답에 적힌 값 |
| `GET /questions/{slug}/results` | `fetch` | 지난 주 답. ‘줄 이야기 3주 중 2주’ |

모두 [src/week.py](src/week.py)에 있고 깃허브 작업에서만 부른다. 열쇠는 깃허브 비밀값에 있고 브라우저로 가지 않는다. 받지 못하면 저장해 둔 주로 보여 주고 화면 맨 위에 까닭을 적는다.

## 주소

| 무엇 | 주소 | 예 |
|---|---|---|
| 맛집 하나 | `/m/{id}/` | 제주 우진해장국 웨이팅 길 때 갈 옆집 3곳 |
| 옆집 하나 | `/y/{id}/` | 메뉴와 값, 그 집을 옆에 둔 맛집 |
| 동네 | `/a/{동네}/` | 성수 |
| 질문 하나 | `/a/{동네}/{종류}/` | ‘성수 일식 맛집 추천해 줘’ |

페이지마다 본문, 제목, 설명, 공유 그림이 첫 HTML에 있다. 자료 옆에는 측정한 주와 GenRank.com의 그 식당, 동네, 질문 페이지로 가는 링크가 있다.

## 화면 규칙

벽에 붙은 차림표와 세로간판에서 가져왔다. 맛집과 줄은 회색이고 색은 옆집 간판에만 쓴다. 국수 노랑, 국물 빨강, 밥 파랑, 고기 검정, 그 밖은 초록. 규칙은 [src/style.css](src/style.css) 맨 위에, 폭마다 잰 표는 [docs/phone.md](docs/phone.md)에 있다.

## 돌리기

파이썬 3.12와 노드 24. 설치할 것은 공유 그림을 그리는 Pillow 하나.

```
GENRANK_API_KEY=... python src/week.py      # 새 주의 답을 받아 식당, 줄 이야기, 값을 뽑는다
python src/pair.py                          # 자리를 찾고 옆집을 고른다
BASE=/ node src/build.mjs                   # site/에 페이지를 만든다
pip install pillow && python src/og.py      # 공유 그림
python tests/test_places.py                 # 이름만으로 찾은 자리가 주소와 맞는지 (97.7%)
node tests/site.mjs                         # 모든 페이지의 제목, 링크, 측정 주
python -m http.server 8000 -d site
```

[.github/workflows/week.yml](.github/workflows/week.yml)이 날마다 새 주가 있는지 보고, 있으면 위 순서대로 돌려 배포한다.

## 자료와 도구

- AI 답: [GenRank.com](https://www.genrank.com) API
- 옆집 메뉴와 값: 행정안전부 [착한가격업소](https://www.data.go.kr/data/15172358/fileData.do), 2026년 9월 30일
- 오래된 가게: 소상공인시장진흥공단 [백년가게](https://www.data.go.kr/data/15132695/fileData.do)
- 가게 위치: 소상공인시장진흥공단 [상가정보](https://www.data.go.kr/data/15083033/fileData.do), 2026년 9월 30일
- 글꼴: [Do Hyeon](https://fonts.google.com/specimen/Do+Hyeon) (OFL)
- 코드와 글은 Claude Code(Claude Opus 5.6)로 만들었다. 무엇을 만들지, 이름, 별점을 뺄지는 사람이 정했다
