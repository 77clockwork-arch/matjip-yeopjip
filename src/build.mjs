// data/pairs.json -> site/ 의 정적 페이지. 본문은 모두 첫 HTML에 들어간다.
//   node src/build.mjs              깃허브 페이지용
//   BASE=/ node src/build.mjs       이 컴퓨터에서 볼 때
import fs from 'node:fs'; import path from 'node:path';
import { street, crowd, mass, arrow, esc, short, tone, MOST } from './street.mjs';

const ROOT = path.join(import.meta.dirname, '..'), OUT = path.join(ROOT, 'site');
const BASE = process.env.BASE ?? '/matjip-yeopjip/', SITE = process.env.SITE ?? 'https://77clockwork-arch.github.io/matjip-yeopjip/';
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pairs.json'), 'utf8'));
const cheap = new Map(D.cheap.map(c => [c.id, c])), areas = new Map(D.areas.map(a => [a.slug, a])), known = new Map(D.houses.filter(h => h.self).map(h => [h.self, h]));      // 옆집 가운데 AI도 추천한 집의 GenRank 자료
const num = n => n.toLocaleString('ko-KR'), won = n => num(n) + '원', LIST = '2026년 9월 30일';
const day = w => `${+w.slice(5, 7)}월 ${+w.slice(8)}일`, week = w => `${day(w)} 주`, WEEK = `${week(D.since)}부터 ${week(D.week)}까지`, GEN = 'https://www.genrank.com/ko-kr/';
const gen = { brand: h => `${GEN}e/${encodeURIComponent(h.slug)}`, area: a => `${GEN}c/places-dining/r/${a}`, ask: (leaf, a) => `${GEN}q/${leaf}--${a}`, all: `${GEN}c/places-dining` };
const leaves = (h, slug) => Object.keys(LEAF).filter(k => h.asks.some(q => q === `${LEAF[k][1]}--${slug}`));
const LEAF = { 한식: ['korean', 'places-dining-korean'], 중식: ['chinese', 'places-dining-chinese'], 일식: ['japanese', 'places-dining-japanese'], 양식: ['western', 'places-dining-western'] };
const WAIT = 30, start = h => h.wait ?? WAIT;     // AI 답에 몇 분인지 적혀 있으면 그 시간, 없으면 기다릴 수 있는 시간으로 가장 많이 답한 값
const CSS = ['phone', 'wide'].map(n => fs.readFileSync(path.join(ROOT, `src/${n}.css`), 'utf8')).join('').replaceAll('\r', '');      // 페이지마다 넣어 첫 화면이 파일 하나로 뜬다
const lead = c => c.menu.find(([n]) => !/곱빼기|\(대\)|특/.test(n)) ?? c.menu[0], mid = a => a.sort((x, y) => x - y)[a.length >> 1];
const pages = [], cards = [];
// 이름이 같은 가게가 여럿이면 동, 길 이름까지 붙여 제목이 겹치지 않게 한다
const unique = (L, ...ways) => { const m = ways.map(f => Map.groupBy(L, f)); return x => ways.at(m.findIndex((g, i) => g.get(ways[i](x)).length === 1))(x); };
const where = (place, name) => name.startsWith(place) ? name : `${place} ${name}`;
// 새 주를 받다가 막혔으면 화면 맨 위에 까닭을 적고, 저장해 둔 주로 보여 준다
const status = fs.existsSync(path.join(ROOT, 'data/status.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'data/status.json'), 'utf8')) : {};
const stuck = status.error ? `<p class="late">${day(status.day)}에 새 AI 답을 못 받음: ${esc(status.error)}. ${week(D.week)} 답으로 보여 줌.</p>` : '';

function page(url, { title, text, body, data, card, hide }) {
  const file = path.join(OUT, url, url.endsWith('.html') ? '' : 'index.html'), image = card ? `og/${url.replace(/\/$/, '') || 'home'}.png` : 'og/home.png';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!hide) pages.push(url);
  if (card) cards.push([image, card]);
  fs.writeFileSync(file, `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(text)}">${hide ? '' : `<link rel="canonical" href="${SITE}${url}">`}
<meta property="og:type" content="website"><meta property="og:site_name" content="맛집옆집"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(text)}"><meta property="og:url" content="${SITE}${url}"><meta property="og:image" content="${SITE}${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff"><link rel="icon" href="${BASE}icon.svg"><link rel="apple-touch-icon" href="${BASE}icon-192.png"><link rel="manifest" href="${BASE}app.webmanifest">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Do+Hyeon&display=swap" media="print" onload="this.media='all'">
<style>
${CSS}</style>
</head><body data-week="${D.week}">
<header><a class="logo" href="${BASE}"><span>맛집</span>옆집</a><nav><a href="${BASE}#areas">동네</a><a href="${BASE}how/">고르는 법</a></nav></header>
<main>${stuck}<noscript><p class="late">자바스크립트 꺼짐. 동네 목록과 길찾기는 됨. 이름 찾기와 나침반은 안 됨.</p></noscript>${body}</main>
<footer><p>AI 답은 ${WEEK} 측정. 출처: <a href="${gen.all}">GenRank.com</a></p><p>옆집 메뉴와 값: 행정안전부 착한가격업소, ${LIST}<br>가게 위치: 소상공인시장진흥공단 상가정보, ${LIST}</p><p><a href="https://github.com/77clockwork-arch/matjip-yeopjip">코드 보기</a></p></footer>
${data ? `<script type="application/json" id="data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n` : ''}<script type="module" src="${BASE}app.js" onerror="document.querySelector('main').insertAdjacentHTML('afterbegin','&lt;p class=late&gt;단추를 움직이는 파일을 못 받음. 새로고침하면 다시 받음.&lt;/p&gt;')"></script>
</body></html>`);
}

const menu = c => `<dl>${c.menu.slice(0, 3).map(([n, p]) => `<div><dt>${esc(n)}</dt><dd>${won(p)}</dd></div>`).join('')}</dl>`;
const paint = c => { const [bg, fg] = tone(lead(c)[0]); return `style="--bg:${bg};--fg:${fg}"`; };
const spot = x => `${encodeURIComponent(x.name.replace(/[,/]/g, ' '))},${x.at}`, route = (h, c) => `https://map.kakao.com/link/by/walk/${spot(h)}/${spot(c)}`;
const maps = (h, c) => `<a href="${route(h, c)}" target="_blank" rel="noopener">길찾기</a><a href="https://map.naver.com/p/search/${encodeURIComponent(`${c.dong} ${short(c.name)}`)}" target="_blank" rel="noopener">네이버 지도</a>`;
const tie = s => s.replaceAll(' ', '\u00a0');      // 줄이 꺾여도 이 말은 한 줄에 남는다
const from = w => tie(`${week(w)}, GenRank.com`), cite = (h, w, text = '') => `<small><a href="${gen.brand(h)}">${text}${from(w)}</a></small>`;
const source = h => `<a class="src" href="${gen.brand(h)}">AI ${h.by.length}곳 추천. ${from(h.seen)}</a>`;
const weeks = h => h.lines.length ? `<span class="weeks" role="img" aria-label="줄 이야기 ${D.weeks}주 중 ${h.lines.length}주" style="--n:${h.lines.length}"></span>` : '';      // 사람 하나가 한 주. 진한 사람이 줄 이야기가 나온 주
const key4 = `<p class="note key"><span class="weeks" style="--n:2"></span>최근 ${D.weeks}주 중 AI가 줄을 말한 주</p>`;
const row = (h, where) => { const n = h.next[0], c = cheap.get(n.id); return `<li><a class="pair" href="${BASE}m/${h.id}/"><b>${esc(short(h.name))}${where === true ? ` <small>${esc(areas.get(h.areas[0]).name)}</small>` : ''}</b><em><i ${paint(c)}>${esc(short(c.name))}</i> ${esc(lead(c)[0])} ${won(lead(c)[1])}</em><span>걸어서 ${n.walk}분</span></a><p class="from">${where === true ? '' : weeks(h)}${source(h)}</p></li>`; };      // 첫 화면의 두 목록은 제목이 몇 주인지 말하고 있다
const data = h => ({ house: h.name, at: h.at, price: h.price?.[0] ?? 0, next: h.next.map(n => { const c = cheap.get(n.id); return { id: c.id, name: c.name, at: c.at, walk: n.walk, menu: lead(c)[0], price: lead(c)[1] }; }) });
const card = (h, wait) => { const c = cheap.get(h.next[0].id); return { house: short(h.name), next: short(c.name), walk: h.next[0].walk, wait, menu: lead(c)[0], price: lead(c)[1], sign: tone(lead(c)[0]) }; };
const widget = (h, wait) => {
  const n = h.next[0], c = cheap.get(n.id);
  return `<div class="scene" style="--v:${Math.min(wait, MOST)}"><figure id="street">${street({ house: h.name, wait, next: { name: c.name, walk: n.walk, menu: lead(c)[0] } })}</figure><p id="gain">${wait - n.walk}분 빠름</p>
<label class="wait" for="wait">예상 대기 <output id="wait-out" for="wait">${wait}분</output></label><input id="wait" type="range" min="10" max="${MOST}" step="5" value="${wait}"></div>
<p id="clock"><b>${esc(short(c.name))} 걸어서 ${n.walk}분</b><span>${esc(short(h.name))} 줄 ${wait}분</span></p>`;
};

function matjip(h) {
  const a = areas.get(h.areas[0]), next = h.next.map(n => ({ ...n, c: cheap.get(n.id) })), name = short(h.name), kinds = leaves(h, a.slug), first = next[0].c;
  page(`m/${h.id}/`, {
    title: `${houseTitle(h)} 웨이팅 길 때 갈 옆집 ${next.length}곳 | 맛집옆집`,
    text: `${a.name} ${name} 줄 대신 ${next.map(({ c, walk }) => `걸어서 ${walk}분 ${short(c.name)} ${lead(c)[0]} ${won(lead(c)[1])}`).join(', ')}`,
    data: data(h), card: card(h, start(h)),
    body: `<div class="two"><section>
<h1>${esc(name)}<small>웨이팅 길 때 갈 옆집</small></h1><p class="sub"><a href="${BASE}a/${a.slug}/">${esc(a.name)}</a> ${kinds.map(k => `<a href="${BASE}a/${a.slug}/${LEAF[k][0]}/">${k}</a>`).join(' ')}</p><p class="from">${source(h)}</p>${h.lines.length ? `<p class="note key">${weeks(h)}<span aria-hidden="true">줄 이야기 ${D.weeks}주 중 ${h.lines.length}주</span></p>` : ''}
${widget(h, start(h))}</section>
<section><h2>걸어서 갈 옆집</h2><ol class="board">${next.map(({ c, walk, same }, i) => `<li ${paint(c)}${i ? '' : ' class="on"'}><h3><button type="button">${esc(c.name)}</button><span>${walk}분</span></h3>${menu(c)}<p class="tag">${[same ? `${name}처럼 ${same}` : '', c.old ? '백년가게' : '', `${c.dong} ${c.road}`].filter(Boolean).map(esc).join(', ')}<br>${c.ai ? source(known.get(c.id)) : `<a class="src" href="${gen.area(a.slug)}">AI 추천 없음. ${tie(`최근 ${D.weeks}주, GenRank.com`)}</a>`}</p><p class="act four"><button type="button" class="point">${arrow}방향 보기</button>${maps(h, c)}<button type="button" class="went">여기로 감</button></p></li>`).join('')}</ol>
<p class="note">값은 ${LIST} 명단 기준. 오늘 영업은 지도에서 확인.</p><p class="act"><button type="button" id="share" class="go">일행에게 보내기</button></p></section></div>
<section class="said"><h2>AI 답에 나온 ${esc(name)}</h2><dl>
<div><dt>추천한 AI</dt><dd>6곳 중 ${h.by.length}곳. ${h.by.join(', ')}${cite(h, h.seen)}</dd></div>${h.queue ? `<div><dt>줄 이야기</dt><dd>“${esc(h.queue[0])}” ${h.queue[1]}${cite(h, h.queue[2], `${D.weeks}주 중 ${h.lines.length}주에 줄 이야기. `)}</dd></div>` : ''}${h.price ? `<div><dt>답에 적힌 값</dt><dd>${won(h.price[0])}. ${h.price[1]}${cite(h, h.price[2])}</dd></div>` : ''}
<div><dt>${esc(short(first.name))}</dt><dd>추천한 AI ${first.ai ? `${first.ai}곳` : '없음'}<small>${first.ai ? `<a href="${gen.brand(known.get(first.id))}">${from(known.get(first.id).seen)}</a>` : `<a href="${gen.area(a.slug)}">GenRank.com ${esc(a.name)} 식당</a>`}</small></dd></div></dl>
<p class="note">출처: <a href="${gen.brand(h)}">GenRank.com ${esc(name)}</a>, ${h.asks.map(q => { const [leaf, slug] = q.split('--'), kind = Object.keys(LEAF).find(k => LEAF[k][1] === leaf); return `<a href="${gen.ask(leaf, slug)}">질문 ‘${esc(areas.get(slug).name)}${kind ? ' ' + kind : ''} 맛집 추천해 줘’</a>`; }).join(', ')}</p></section>`,
  });
}

const rank = (x, y) => y.lines.length - x.lines.length || y.by.length - x.by.length || x.next[0].walk - y.next[0].walk;
const share = H => { const ok = H.filter(h => h.next[0]?.walk <= 10).length; return [H.length, ok]; };
function area(a, all, kind) {
  const mine = kind ? all.filter(h => leaves(h, a.slug).includes(kind)) : all, H = mine.filter(h => h.next.length).sort(rank), [n, ok] = share(mine);
  if (!H.length) return;
  const [key, leaf] = kind ? LEAF[kind] : ['', 'places-dining'], what = `${a.name}${kind ? ` ${kind}` : ''}`, best = H[0], c = cheap.get(best.next[0].id);
  page(`a/${a.slug}/${key ? key + '/' : ''}`, {
    title: `${what} 맛집 웨이팅 길 때, 걸어서 갈 옆집 | 맛집옆집`,
    text: `AI가 추천하고 위치를 찾은 ${what} 식당 ${n}곳 중 ${ok}곳은 걸어서 10분 안에 싼 밥집 있음. ${H.slice(0, 3).map(h => `${short(h.name)} 옆 ${short(cheap.get(h.next[0].id).name)}`).join(', ')}`,
    card: card(best, WAIT),
    body: `<h1>${esc(what)}<small>웨이팅 길 때 갈 옆집</small></h1><p class="sub">AI가 추천하고 위치를 찾은 식당 ${n}곳 중 ${ok}곳은 걸어서 10분 안에 옆집 있음</p>
<p class="kinds"><a href="${BASE}a/${a.slug}/"${kind ? '' : ' aria-current="page"'}>전체</a>${Object.keys(LEAF).filter(k => all.some(h => h.next.length && leaves(h, a.slug).includes(k))).map(k => `<a href="${BASE}a/${a.slug}/${LEAF[k][0]}/"${k === kind ? ' aria-current="page"' : ''}>${k}</a>`).join('')}</p>
${key4}<ul class="rows">${H.map(h => row(h)).join('')}</ul><p class="note">${WEEK} 측정. 출처: ${kind ? `<a href="${gen.ask(leaf, a.slug)}">GenRank.com 질문 ‘${esc(what)} 맛집 추천해 줘’</a>` : `<a href="${gen.area(a.slug)}">GenRank.com ${esc(a.name)} 식당</a>`}</p>`,
  });
}

function yeopjip(c, near) {
  const [h] = near[0];
  page(`y/${c.id}/`, {
    title: `${cheapTitle(c)} ${lead(c)[0]} ${won(lead(c)[1])} | 맛집옆집`,
    text: `${c.gu} ${c.dong} 착한가격업소 ${c.name}. ${c.menu.map(([n, p]) => `${n} ${won(p)}`).join(', ')}. ${near.slice(0, 3).map(([h, w]) => `${short(h.name)}에서 걸어서 ${w}분`).join(', ')}`,
    card: { ...card(h, WAIT), next: short(c.name), walk: near[0][1], menu: lead(c)[0], price: lead(c)[1], sign: tone(lead(c)[0]) },
    body: `<h1 class="hang" ${paint(c)}>${esc(c.name)}<small>${esc(short(h.name))}에서 걸어서 ${near[0][1]}분</small></h1>
<div class="board one">${menu(c)}<p class="tag">${esc(`${c.gu} ${c.dong} ${c.road}`)}${c.old ? ', 백년가게' : ''}</p><p class="act four">${maps(h, c)}</p></div><p class="note">값은 ${LIST} 명단 기준. 오늘 영업은 지도에서 확인.</p>
<h2>이 집을 옆에 둔 맛집</h2>${near.some(([h]) => h.lines.length) ? key4 : ''}<ul class="rows">${near.map(([h, w]) => `<li><a href="${BASE}m/${h.id}/"><b>${esc(short(h.name))}</b><span>걸어서 ${w}분</span><em>${esc(areas.get(h.areas[0]).name)}</em></a><p class="from">${weeks(h)}${source(h)}</p></li>`).join('')}</ul>
<p class="note">${c.ai ? `${esc(short(c.name))}을 추천한 AI ${c.ai}곳.` : `${esc(short(c.name))}을 추천한 AI 없음.`} ${WEEK} 측정. 출처: <a href="${c.ai ? gen.brand(known.get(c.id)) : gen.area(h.areas[0])}">GenRank.com ${esc(c.ai ? short(c.name) : areas.get(h.areas[0]).name + ' 식당')}</a></p>`,
  });
}

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const H = D.houses.filter(h => h.next.length), by = new Map(D.areas.map(a => [a.slug, D.houses.filter(h => h.areas.includes(a.slug))]).filter(([, L]) => L.length)), beside = new Map();
const placed = h => areas.get(h.areas[0]).name, houseTitle = unique(H, h => where(placed(h), short(h.name)), h => `${placed(h)} ${h.dong} ${short(h.name)}`, h => `${placed(h)} ${h.road} ${short(h.name)}`);
H.forEach(matjip);
for (const [slug, L] of by) for (const kind of [undefined, ...Object.keys(LEAF)]) area(areas.get(slug), L, kind);
for (const h of H) for (const n of h.next) (beside.get(n.id) ?? beside.set(n.id, []).get(n.id)).push([h, n.walk]);
const cheapTitle = unique([...beside.keys()].map(id => cheap.get(id)), c => `${c.dong} ${short(c.name)}`, c => `${c.gu} ${c.dong} ${short(c.name)}`, c => `${c.gu} ${c.road} ${short(c.name)}`);
for (const [id, near] of beside) yeopjip(cheap.get(id), near.sort((x, y) => x[1] - y[1]));

// 줄을 말한 답과, 그 답에 적힌 걷는 시간이 어디서 잰 것인지. 문장을 다 읽은 주만 센다 (src/walks.py)
const { weeks: W, walks } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/walks.json'), 'utf8')), read = Object.keys(W).filter(w => walks.every(x => x.week !== w || x.from)).sort();
const sum = k => read.reduce((n, w) => n + W[w][k], 0), told = walks.filter(x => read.includes(x.week)), places = Object.entries(Object.groupBy(told, x => x.from)).sort((a, b) => b[1].length - a[1].length), away = told.filter(x => x.from === '다른 집').length;
const spoke = `${week(read[0])}부터 ${week(read.at(-1))}까지`, only = places.map(([k, L], i) => `${k}${i ? '' : '에서 잰 것'} ${L.length}번`).join(', ');

// 첫 화면
const near7 = H.filter(h => h.next[0].walk <= 7).sort(rank), hero = near7.find(h => short(h.name) === '우진해장국') ?? near7[0], ha = areas.get(hero.areas[0]).name;
const fresh = near7.filter(h => h.lines[0] === D.week && h.lines.length === 1 && h !== hero).slice(0, 6), always = near7.filter(h => h !== hero).slice(0, 6);
const [seoul, near] = share(D.houses.filter(h => h.areas[0].startsWith('seoul'))), ten = Math.round(near / seoul * 100);
const lone = [...beside.keys()].filter(id => cheap.get(id).ai).length, per = ([n, q]) => Math.round(q / n * 100), each = ([, , n, q]) => (q / n * 100).toFixed(1), busy = share(D.houses.filter(h => h.queue));
const cost = [mid(H.filter(h => h.price).map(h => h.price[0])), mid(H.filter(h => h.price).map(h => lead(cheap.get(h.next[0].id))[1]))];
const steps = D.crowd.map((v, i) => [`AI ${i + 1}곳${i === 4 ? '+' : ''}`, per(v)]);
const fact = `${crowd(steps)}<p>AI 답에 줄 이야기가 있는 식당: AI 1곳만 추천하면 100곳 중 ${per(D.crowd[0])}곳, 5곳 이상 추천하면 ${per(D.crowd[4])}곳. 언급 한 번마다 세어도 ${each(D.crowd[0])}%에서 ${each(D.crowd[4])}%로 늘어남.</p><p>줄 이야기가 있는 식당 ${num(busy[0])}곳 중 ${num(busy[1])}곳은 걸어서 10분 안에 옆집 있음. AI에게 물어서는 안 나옴: 옆집 ${num(beside.size)}곳 중 AI가 추천한 집은 ${lone}곳.</p><p>한 끼 값은 AI 답에 ${won(cost[0])}, 그 옆집은 ${won(cost[1])}. 가운데 값으로 비교.</p><p class="note">AI 답 ${num(D.answers)}개를 식당과 주마다 셈. ${WEEK} 측정. 출처: <a href="${gen.all}">GenRank.com 식당</a></p>`;
const span = min => min < 60 ? `${min}분` : `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''}`;
const times = `<h2>AI가 줄 선다고 한 ${num(D.lined)}곳, 몇 분인지 적힌 곳은 ${D.timed.length ? `${D.timed.length}곳` : '없음'}</h2><p>그래서 ‘예상 대기’는 줄 끝에서 보고 밀기</p><dl class="times">${D.timed.slice(0, 6).map(([min, name, a, slug, text, who, w]) => `<div><dt>${span(min)}</dt><dd>${esc(areas.get(a).name)} ${esc(name)}<q>${esc(text)}</q><a class="src" href="${gen.brand({ slug })}">${who}, ${from(w)}</a></dd></div>`).join('')}</dl>`;
const group = [['서울', /^seoul/], ['경기, 인천', /^(gg|incheon)/], ['부산, 경남', /^(busan|changwon|gimhae|yangsan|jinju|ulsan)/], ['대구, 경북', /^(daegu|gumi|pohang)/], ['대전, 충청', /^(daejeon|sejong|cheonan|cheongju|asan)/], ['광주, 전라', /^(gwangju|jeonju|iksan|mokpo|suncheon|yeosu)/], ['강원, 제주', /^(chuncheon|gangneung|wonju|jeju)/]];
const typical = a => mid(by.get(a.slug).map(h => h.next[0]?.walk ?? 99));
page('', {
  title: '맛집옆집 | 줄 서기 싫은 날, 걸어서 갈 싼 밥집', text: `맛집 줄 끝에서 휴대폰을 돌리면 걸어서 갈 수 있는 8,000원대 밥집 쪽을 가리킴. 서울은 AI가 추천한 식당의 ${ten}%가 10분 안에 옆집 있음.`,
  data: data(hero), card: card(hero, 60),
  body: `<div class="two"><section><h1>줄 서기 싫은 날,<br>걸어서 갈 옆집</h1><p class="sub">휴대폰을 들고 돌면 그쪽 싼 밥집 간판이 켜짐</p>
<p class="act"><button type="button" class="point big" ${paint(cheap.get(hero.next[0].id))}>${arrow}<span>돌려 보기</span></button></p>
<form id="find" class="act" role="search"><button type="button" id="here">내 주변</button><input id="q" type="search" placeholder="줄 선 집 이름" autocomplete="off" spellcheck="false" aria-label="지금 줄 선 집 이름" enterkeyhint="search"></form><ul class="rows" id="hits" aria-live="polite" hidden></ul><p class="scan">${fs.readFileSync(path.join(ROOT, 'src', 'qr.svg'), 'utf8').trim()}휴대폰으로 열기</p></section>
<section><div class="at"><h2 class="small">${esc(ha)} <a href="${BASE}m/${hero.id}/#w=60">${esc(short(hero.name))}</a> 줄 끝에서</h2><a class="src" href="${gen.brand(hero)}">${from(hero.seen)}</a></div>${widget(hero, 60)}<p class="act"><a href="${BASE}m/${hero.id}/#w=60">${esc(short(hero.name))} 옆집 ${hero.next.length}곳 보기</a></p></section></div>
<section class="count"><div><h2>AI 답 <b>${num(sum('lined'))}개</b>가 줄을 말함</h2>${mass(sum('lined'), 360)}</div><div><h2>그 줄에서 걸어서 몇 분이면 다른 집이 있는지 말한 답은 <b>${num(away)}개</b></h2><p class="note">답에 적힌 가는 시간과 거리는 ${told.length}번. ${only}. 식당 답 ${num(sum('answers'))}개를 셈. ${spoke} 측정. 출처: <a href="${gen.all}">GenRank.com 식당</a></p></div></section>
<div class="lists"><section><h2>이번 주 새로 줄 이야기가 나온 집</h2><ul class="rows">${fresh.map(h => row(h, true)).join('')}</ul><p class="note">${week(D.week)} 측정. ${D.keep ? `이번 주 맛집 ${num(D.now)}곳 중 ${num(D.now - D.keep)}곳은 지난주에 없던 집. ` : ''}출처: <a href="${gen.all}">GenRank.com 식당</a></p></section>
<section><h2>주마다 줄 이야기가 나오는 집</h2><ul class="rows">${always.map(h => row(h, true)).join('')}</ul><p class="note">${WEEK} 측정. 출처: <a href="${gen.all}">GenRank.com 식당</a></p></section></div>
<section><h2>지금까지 안 선 줄</h2><p id="mine"><b>0분</b> 옆집에서 ‘여기로 감’을 누르면 쌓임</p><p class="act"><button type="button" id="keep" hidden>홈 화면에 추가</button></p></section>
<section>${times}</section>
<section class="fact"><h2>AI 여럿이 추천한 집일수록 줄</h2>${fact}</section>
<section id="areas"><h2>동네</h2><p class="note">숫자는 맛집에서 옆집까지 걷는 시간의 가운데 값. 동네와 맛집 출처: <a href="${gen.all}">GenRank.com 식당</a></p>${group.map(([t, re]) => `<h3>${t}</h3><p class="areas">${D.areas.filter(a => re.test(a.slug) && by.has(a.slug)).sort((x, y) => typical(x) - typical(y)).map(a => `<a href="${BASE}a/${a.slug}/">${esc(a.name)} <small>${typical(a) > 15 ? '15분 넘음' : typical(a) + '분'}</small></a>`).join('')}</p>`).join('')}</section>`,
});
page('how/', {
  title: '옆집 고르는 법 | 맛집옆집', text: `맛집은 AI 6곳의 최근 ${D.weeks}주 답에서, 옆집은 나라 명단 두 개에 모두 있는 밥집에서 고름.`, card: card(hero, 30),
  body: `<h1>옆집 고르는 법</h1><h2>맛집</h2><ul class="plain"><li><a href="${gen.all}">GenRank.com</a>이 매주 AI 6곳에 묻는 ${num(D.areas.length)}개 동네의 식당 질문. 최근 ${D.weeks}주 답 ${num(D.answers)}개</li><li>답에 나온 이름 ${num(D.named)}개 중 위치를 찾은 식당 ${num(D.houses.length)}곳</li>${D.keep ? `<li>이번 주 이름 ${num(D.now)}개 중 지난주에도 나온 것은 ${num(D.keep)}개. 그래서 매주 새로 받음</li>` : ''}<li>‘줄 이야기’는 AI 답에 웨이팅이나 대기가 적힌 것</li></ul>
<h2>AI 답에 적힌 거리</h2><ul class="plain"><li>${spoke} 식당 답 ${num(sum('answers'))}개 중 줄을 말한 답 ${num(sum('lined'))}개</li><li>그 답에 적힌 가는 시간과 거리는 ${told.length}번. ${only}</li><li>줄 선 집에서 다른 집까지 잰 것 ${away}번. 문장은 <a href="https://github.com/77clockwork-arch/matjip-yeopjip/blob/main/data/walks.json">하나씩 읽고 적은 목록</a>에 있음</li></ul>
<h2>옆집</h2><ul class="plain"><li>시·군·구가 값과 위생을 보고 정한 착한가격업소</li><li>12,000원 이하 한 끼 메뉴가 있는 집</li><li>전국 상가 명단의 같은 주소에 같은 이름이 있는 집 ${num(D.cheap.length)}곳</li><li>걸어서 15분 안에서 가까운 순서로 셋. 맛집과 같은 음식을 하는 집은 꼭 넣음</li></ul>
<h2>걷는 시간</h2><ul class="plain"><li>직선거리에 30%를 더해 1분에 67m</li><li>강이나 큰길을 돌아가면 더 걸림</li></ul>
<h2>AI 여럿이 추천한 집일수록 줄</h2><div class="fact">${fact}</div>`,
});
page('404.html', { hide: true, title: '없는 주소 | 맛집옆집', text: '이번 주 AI 답에서 빠진 맛집일 수 있음', body: `<h1>없는 주소</h1><p>이번 주 AI 답에서 빠진 맛집일 수 있음.</p><p class="act"><a class="go" href="${BASE}">다른 맛집 찾기</a></p>` });

// 찾기와 내 자리에 쓰는 자료
const write = (name, v) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(v)), tile = at => at.map(v => Math.floor(v * 20)).join('_'), T = {};
write('search.json', [...D.houses].sort((x, y) => y.by.length - x.by.length).map(h => { const n = h.next[0], where = areas.get(h.areas[0]).name; return n ? [h.id, short(h.name), where, short(cheap.get(n.id).name), n.walk] : [0, short(h.name), where, '', h.far]; }));
for (const c of D.cheap) (T[tile(c.at)] ??= [[], []])[0].push([c.name, ...c.at, ...lead(c), c.dong]);
for (const h of H) (T[tile(h.at)] ??= [[], []])[1].push([h.id, short(h.name), ...h.at]);
fs.mkdirSync(path.join(OUT, 'near')); for (const [k, v] of Object.entries(T)) write(`near/${k}.json`, v);
for (const n of ['app.js', 'street.mjs', 'icon.svg', 'icon-192.png', 'icon-512.png', 'app.webmanifest']) fs.copyFileSync(path.join(ROOT, 'src', n), path.join(OUT, n));
fs.writeFileSync(path.join(ROOT, 'data/og.json'), JSON.stringify(cards));
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p => `<url><loc>${SITE}${p}</loc><lastmod>${D.week}</lastmod></url>`).join('\n')}\n</urlset>\n`);
console.log(`페이지 ${num(pages.length)}장: 맛집 ${num(H.length)}, 옆집 ${num(beside.size)}, 동네와 종류 ${pages.filter(p => p.startsWith('a/')).length}. 대표 ${hero.name}, 서울 10분 안 ${ten}%, 값 ${cost}, 줄 이야기 ${steps.map(s => s[1])}, 언급마다 ${D.crowd.map(each)}, 줄 있는 집 ${busy}, AI가 추천한 옆집 ${lone}`);
