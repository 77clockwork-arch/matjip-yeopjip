// 화면에서 움직이는 것 모두: 이름 찾기, 내 자리, 길 그림과 예상 대기, 나침반과 카메라, 보내기, 안 선 줄 기록
import { street, around, arrow, me, esc, short, tone, TURN, TALL, SIDE } from './street.mjs';

// 안 될 때 화면에 나오는 말. 3초가 넘으면 느리다고, 20초가 넘으면 못 받았다고 알린다. tests/trouble.html이 일부러 만들어 본다
const SAY = {
  find: '찾는 중', here: '내 자리 찾는 중',
  slow: '연결이 느림. 목록 받는 중',
  fail: '목록을 못 받음. 연결을 확인하고 다시 찾기',
  none: name => `‘${name}’ 없음. 위치까지 찾은 식당만 있음. ‘내 주변’을 누르기`,
  far: c => `걸어서 15분 안에 옆집 없음${c ? `. 가장 가까운 곳은 ${short(c.name)} ${c.walk}분` : ''}`,
  denied: '위치 권한 꺼짐. 이름이나 동네로 찾기',
  lost: '내 자리를 못 찾음. 다시 누르기',
  unable: '위치를 못 쓰는 브라우저. 이름이나 동네로 찾기',
  shut: '카메라 권한 꺼짐. 그림으로 보기',
  blind: '카메라를 못 켬. 그림으로 보기',
  late: week => `이번 주 AI 답을 아직 못 받음. ${+week.slice(5, 7)}월 ${+week.slice(8)}일 주 답으로 보여 줌.`,
};

const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
const url = path => new URL(path, import.meta.url), won = n => n.toLocaleString('ko-KR') + '원', key = s => s.toLowerCase().replace(/[^가-힣a-z0-9]/g, '');
const file = path => fetch(url(path), { signal: AbortSignal.timeout?.(2e4) }).then(r => { if (!r.ok) throw Object.assign(Error(r.status), { none: r.status === 404 }); return r.json(); });
const slowly = (job, tell) => { const t = setTimeout(tell, 3e3); return job.finally(() => clearTimeout(t)); };
const clock = min => new Date(Date.now() + min * 6e4).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const span = min => min < 60 ? `${min}분` : `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''}`;
// 거리와 방위. pair.py와 같은 식: 길은 직선보다 30% 길고 1분에 67m
const meters = (a, b) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * Math.cos(a[0] * Math.PI / 180));
const walk = (a, b) => Math.max(1, Math.ceil(meters(a, b) * 1.3 / 67));
const bearing = (a, b) => (Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI + 360) % 360;
// 휴대폰을 눕히면 화면 위쪽이, 세우면 뒷면이 보는 쪽. 세운 채로는 alpha 혼자 흔들린다
const facing = e => {
  const { sin, cos, PI } = Math, turn = screen.orientation?.angle ?? 0, [a, b, g] = [e.alpha, e.beta, e.gamma].map(v => v * PI / 180), flat = cos(b) * cos(g);
  const head = e.webkitCompassHeading != null ? e.webkitCompassHeading + turn : !e.absolute || e.alpha === null ? null : flat > .55 ? turn - e.alpha : Math.atan2(-cos(a) * sin(g) - sin(a) * sin(b) * cos(g), cos(a) * sin(b) * cos(g) - sin(a) * sin(g)) * 180 / PI;
  return [head, Math.asin(-flat) * 180 / PI];      // 보는 쪽, 뒷면이 위를 보는 정도
};
const turned = deg => (deg % 360 + 540) % 360 - 180;
const ahead = (a, on) => Math.abs(a) < (on ? 25 : 15);      // 켜진 뒤에는 25도까지 봐준다. 경계에서 깜박이지 않게
// 보는 쪽에 있는 옆집. 고른 집(first)이 그쪽이면 그 집, 아니면 가장 앞에 있는 집, 없으면 -1. now는 지금 켜진 집. 고른 집과 25도 안에 있는 집은 스치듯 켜졌다 꺼지지 않게 건너뛴다
const front = (angles, first, now) => { const near = angles.map((a, j) => ahead(a, j === now) && (j === first || Math.abs(turned(a - angles[first])) > 30) ? Math.abs(a) - (j === now ? 4 : 0) : 180), best = Math.min(...near); return near[first] < 180 ? first : best < 180 ? near.indexOf(best) : -1; };
// 옆집마다 그림에서 설 방위. 고른 집은 제 방위에 그대로 서고, 나머지는 먼저 선 집에 가리지 않는 자리 가운데 제 방위에 가장 가까운 곳에 선다
const spread = (degs, first) => {
  const at = [];
  for (const j of new Set([first, ...degs.keys()])) {
    const off = x => Math.abs(turned(x - degs[j])), taken = Object.values(at);
    at[j] = [degs[j], ...taken.flatMap(v => [v - 10, v + 10])].filter(x => taken.every(v => Math.abs(turned(v - x)) > 9.9)).sort((a, b) => off(a) - off(b))[0];
  }
  return at;
};
// 휴대폰이 보는 쪽을 알려 준다. 끄는 함수를 돌려준다. 나침반의 북쪽은 한국에서 진짜 북쪽보다 9도쯤 서쪽
const compass = tell => {
  let head = null, up = 0; const kind = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  const turn = e => {
    const [h, u] = facing(e); if (h === null) return;
    head = head === null ? h - 9 : head + turned(h - 9 - head) * .3; up += (u - up) * .3; tell(head, up);      // 떨림을 줄여 따라간다
  };
  addEventListener(kind, turn); return () => removeEventListener(kind, turn);
};
const side = deg => ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.round(deg / 45) % 8] + '쪽';
const spot = (name, at) => `${encodeURIComponent(name.replace(/[,/]/g, ' '))},${at}`;
const credit = '<li class="none src">맛집 이름 출처: <a href="https://www.genrank.com/ko-kr/c/places-dining">GenRank.com</a></li>';
const box = name => ({ get: () => { try { return JSON.parse(localStorage.getItem(name)) ?? []; } catch { return []; } }, set: v => { try { localStorage.setItem(name, JSON.stringify(v)); } catch { /* 저장을 막은 브라우저에서는 기록만 남지 않는다 */ } } });
const went = box('went'), seen = box('seen');       // 안 선 줄, 지난번 본 집. 이 휴대폰에만 남는다

// 새 주 답을 못 받았으면 언제 것인지 알린다
const late = document.body.dataset.week;
if (late && Date.now() - new Date(late + 'T00:00+09:00') > 10 * 864e5) $('main').insertAdjacentHTML('afterbegin', `<p class="late">${SAY.late(late)}</p>`);

// 길 그림과 예상 대기
if ($('#data')) {
  const data = JSON.parse($('#data').textContent), range = $('#wait'), scene = $('.scene'), signs = all('.board>li'), hash = new URLSearchParams(location.hash.slice(1));
  let at = data.next[hash.get('n')] ? +hash.get('n') : 0;
  if (+hash.get('w')) range.value = hash.get('w');
  const draw = (wait = +range.value) => {
    const n = data.next[at], gain = wait - n.walk;
    $('#street').innerHTML = street({ house: data.house, wait, next: n, width: $('#street').clientWidth });
    scene.style.setProperty('--v', range.value); all('.at a[href*="/m/"], .scene ~ .act a').forEach(a => a.hash = `w=${range.value}`); $('#wait-out').textContent = `${wait}분`; range.setAttribute('aria-valuetext', `${wait}분`);
    $('#gain').textContent = gain > 0 ? `${gain}분 빠름` : gain ? `줄이 ${-gain}분 빠름` : '걸리는 시간 같음'; $('#gain').classList.toggle('less', gain <= 0);
    $('#clock').innerHTML = `<b>${esc(short(n.name))} 도착 ${clock(n.walk)}</b><span>${esc(short(data.house))} 입장 ${clock(wait)}</span>`;
    signs.forEach((li, i) => li.classList.toggle('on', i === at));
  };
  const keep = () => history.replaceState(null, '', `#w=${range.value}&n=${at}`);
  range.oninput = () => draw(); range.onchange = keep;
  signs.forEach((li, i) => li.querySelector('h3 button').onclick = () => { at = i; draw(); keep(); $('#street').scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  new ResizeObserver(() => draw()).observe($('#street')); setInterval(draw, 3e4);
  if (!location.hash && !matchMedia('(prefers-reduced-motion:reduce)').matches) {     // 처음 한 번, 줄이 늘어난다
    const from = performance.now(), to = +range.value;
    requestAnimationFrame(function step(t) { const k = Math.min(Math.max(t - from, 0) / 900, 1); if (+range.value !== to) return; draw(Math.round(10 + (to - 10) * k)); if (k < 1) requestAnimationFrame(step); });
  }
  // 휴대폰을 돌리면 단추의 화살표가 옆집 쪽으로 돌고, 맞는 쪽에서 켜진다. 누르기 전에도 된다
  const id = location.pathname.match(/\/m\/(\w+)\//)?.[1], points = all('.point'), big = $('.big');
  points.forEach((b, i) => b.onclick = e => point(data.next, i, data.at, short(data.house), { top: $('.at h2')?.textContent, sample: !!big, x: e.clientX }));
  let lit = -1; compass(head => {
    const angles = data.next.map(n => turned(bearing(data.at, n.at) - head));
    if (!big) return points.forEach((b, i) => { b.firstElementChild.style.rotate = `${angles[i]}deg`; b.classList.toggle('on', ahead(angles[i], b.classList.contains('on'))); });
    // 첫 화면의 큰 단추는 보는 쪽 옆집의 간판이 된다. 위치도 묻지 않는다
    lit = front(angles, 0, lit); const n = data.next[Math.max(lit, 0)], [bg, fg] = tone(n.menu);
    big.classList.add('live'); big.classList.toggle('on', lit >= 0); big.style.setProperty('--bg', bg); big.style.setProperty('--fg', fg);
    big.firstElementChild.style.rotate = `${angles[Math.max(lit, 0)]}deg`; big.lastElementChild.innerHTML = lit < 0 ? '돌려 보기' : `${esc(short(n.name))}<small>${esc(n.menu)} ${won(n.price)}, ${n.walk}분</small>`;
  });
  all('.went').forEach((b, i) => {
    const n = data.next[i], today = new Date().toLocaleDateString('sv'), mine = w => w.id === n.id && w.day === today;
    const label = () => { const w = went.get().find(mine); b.textContent = w ? `안 선 줄 ${span(w.min)} 기록함` : '여기로 감'; b.setAttribute('aria-pressed', !!w); };
    b.onclick = () => { const L = went.get(); went.set(L.some(mine) ? L.filter(w => !mine(w)) : [...L, { id: n.id, day: today, min: Math.max(range.value - n.walk, 0), won: Math.max(data.price - n.price, 0) }]); label(); };
    label();
  });
  if (id) seen.set([[id, short(data.house), data.next[0].walk], ...seen.get().filter(s => s[0] !== id)].slice(0, 4));
  if ($('#share')) $('#share').onclick = async e => {
    const n = data.next[at], link = `${location.href.split('#')[0]}#w=${range.value}&n=${at}`, text = `${short(data.house)} 줄 ${range.value}분. ${short(n.name)} 걸어서 ${n.walk}분, ${n.menu} ${won(n.price)}`;
    try { if (navigator.share) await navigator.share({ text, url: link }); else { await navigator.clipboard.writeText(`${text}\n${link}`); e.target.textContent = '복사됨. 대화방에 붙여넣기'; } } catch (x) { if (x.name !== 'AbortError') e.target.textContent = '못 보냄. 주소창의 주소를 복사'; }
  };
}

// 들고 돌면 보는 쪽 옆집의 간판이 켜지는 화면. top은 맨 위에 적는 자리, sample이면 위치를 묻지 않는다, x는 누른 마우스의 자리
async function point(list, i, from, place, { top = `${place} 줄 끝에서`, sample, x = 0 } = {}) {
  if ($('.way')) return;      // 목록을 기다리다 두 번 눌러도 창은 하나
  const d = document.body.appendChild(Object.assign(document.createElement('dialog'), { className: 'way', innerHTML: '<form method="dialog"><span></span><button>닫기</button></form>' })), form = d.firstElementChild, desk = matchMedia('(hover:hover) and (pointer:fine)').matches;
  // 고른 집(pick)과 지금 보이는 집(i). 나침반이 없는 컴퓨터는 고른 집을 옆에 두고 시작해, 화살표 쪽으로 마우스를 옮기면 앞에 온다
  let pick = i, head = desk ? bearing(from, list[i].at) + (x > innerWidth / 2 ? 100 : -100) : null, up = 0, real = false, here = from, stood = from, live = false, on = false, view = null, met = !i, off = () => {}, city = null, stand = [], builtFor, wide = 0, tall = 0, high = 0, zoom = 1, right = true, fresh = true;      // stand는 그림에서 집마다 선 방위, wide와 tall은 거리 그림의 자리, high는 지금 그림을 맞춰 둔 높이, zoom은 그 그림이 화면에서 몇 배인지, right는 고른 집으로 도는 쪽
  // 자리는 열 때와, 간판이 켜지거나 꺼지거나 집이 바뀌거나 휴대폰을 눕힐 때만 잰다. 돌 때마다 재면 느린 휴대폰에서 끊긴다
  const size = () => { wide = city.clientWidth; tall = city.clientHeight; pan(); }, fit = new ResizeObserver(size);
  const choose = j => { pick = i = j; met = false; fill(); };
  // 회색 거리. 선 자리가 바뀌면 간판의 방위도 바뀌니 다시 세운다. 화면 밖에 있는 집은 그쪽 가장자리에 이정표로 건다
  const build = () => {
    stand = spread(list.map(n => bearing(here, n.at)), builtFor = pick);
    const box = Object.assign(document.createElement('div'), { className: 'city', innerHTML: around(place, list.map((n, j) => ({ ...n, walk: walk(here, n.at), deg: stand[j] }))) + me + list.map((n, j) => { const [b, c] = tone(n.menu); return `<button type="button" class="edge" data-i="${j}" style="--bg:${b};--fg:${c}">${arrow}<span>${esc(short(n.name))}<small>${esc(n.menu)} ${won(n.price)}</small></span></button>`; }).join('') }); city?.replaceWith(box); city = box; stood = here; high = 0; fit.disconnect(); fit.observe(city);
    city.onclick = e => { const to = e.target.closest('[data-i]'); if (to) choose(+to.dataset.i); };      // 이정표도, 거리에 선 집도 누르면 고른 집이 된다
  };
  // 다 그려 둔 거리를 옆으로 밀기만 한다. 돌 때마다 다시 배치하면 느린 휴대폰에서 끊긴다
  const pan = () => {
    const svg = city.firstElementChild, whole = 360 * TURN + 2 * SIDE; if (!tall) return;
    if (tall !== high) { const h = Math.max(tall / 1.35, TALL); high = tall; zoom = tall / h; svg.style.display = ''; svg.setAttribute('viewBox', `${-SIDE} ${36 - h} ${whole} ${h}`); svg.style.width = `${whole * zoom}px`; city.style.setProperty('--zoom', 1 / zoom); }
    const w = wide / zoom; svg.style.transform = `translateX(${((w / 2 - ((head ?? 0) % 360 + 360) % 360 * TURN - SIDE) * zoom).toFixed(1)}px)`; city.querySelectorAll('.shop, .mins').forEach(g => g.classList.toggle('now', +g.dataset.i === i));
    // 간판이 보이는 쪽에는 이정표를 걸지 않는다. 겹치지 않게 한쪽에 셋까지
    const xs = stand.map(v => turned(v - (head ?? 0)) * TURN), seen = xs.filter(x => Math.abs(x) <= w / 2).map(x => x < 0), signs = [...city.querySelectorAll('.edge')], y = [12, 12];
    for (const j of new Set([i, ...list.keys()])) {
      const b = signs[j], left = j === i ? !right : Math.abs(xs[j]) > 170 * TURN ? b.matches('.left') : xs[j] < 0; b.hidden = Math.abs(xs[j]) <= w / 2 || seen.includes(left) || y[+left] > tall - 100; b.classList.toggle('left', left); b.classList.toggle('now', j === i);
      if (!b.hidden) { b.style.top = `${y[+left]}px`; y[+left] += j === i ? 76 : 64; }
    }
  };
  const to = j => view ? bearing(here, list[j].at) : stand[j];
  const show = () => {
    // 돌다가 다른 옆집 쪽을 보면 그 집 간판이 켜지고, 지나가면 고른 집으로 돌아온다. 카메라로 볼 때는 보는 집이 고른 집이 된다.
    // 마우스로 돌릴 때도 그렇다. 단추로 옮기는 사이에 거리가 돌아 다른 집으로 바뀌지 않게. 누르거나 넘겨서 고른 집은 한 번 마주 볼 때까지 바꾸지 않는다
    if (head !== null) {
      const angles = list.map((n, j) => turned(to(j) - head)), gap = angles.map(Math.abs), j = view ? gap.indexOf(Math.min(...gap)) : front(angles, pick, on ? i : -1);
      met ||= view ? gap[i] <= gap[j] : j === pick;
      if (view) { if (met && gap[j] < 15 && gap[j] + 4 < gap[i]) { pick = i = j; return fill(); } }
      else { const next = met && j >= 0 ? j : pick; if (next !== i) { i = next; if (desk && !real) pick = i; return fill(); } }
    }
    const n = list[i], a = turned(to(i) - (head ?? 0)), near = live && meters(here, n.at) < 30, face = head !== null && (ahead(a, on) || near);
    if (Math.abs(a) < 170) right = a > 0;      // 등 뒤에 있으면 돌던 쪽을 그대로 가리킨다
    const put = (s, t) => { const e = d.querySelector(s); if (e.textContent !== t) e.textContent = t; };
    d.querySelector('.hint svg').style.rotate = `${near ? 180 : a}deg`; put('.min', near ? '도착' : `${walk(here, n.at)}분`);
    put('.far', `${side(bearing(here, n.at))} ${Math.round(meters(here, n.at) * 1.3 / 10) * 10}m`);
    put('.hint span', near ? '간판 찾기' : !real && !desk ? '밀어서 둘러보기' : face ? '이쪽' : `${desk && !real ? '마우스를 ' : ''}${right ? '오른쪽' : '왼쪽'}으로${desk && !real ? '' : ' 돌기'}`);
    const go = d.querySelector('.go'), road = `https://map.kakao.com/link/by/walk/${spot(live ? '내 자리' : place, here)}/${spot(n.name, n.at)}`; if (go.getAttribute('href') !== road) go.href = road;
    put('form span', live ? '내 자리에서' : top);
    if (face && !on) navigator.vibrate?.(60);
    on = face; if (d.matches('.on') !== face) { d.classList.toggle('on'); fresh = true; }
    if (view) hang(); else if (fresh) size(); else pan();
    fresh = false;
    const held = document.activeElement; if (held?.matches('.edge') && !held.offsetParent) d.querySelector('.go').focus();      // 초점이 있던 이정표가 사라져도 키보드로 이어서 돌리게
  };
  // 휴대폰 카메라는 세로로 66도쯤 담는다. 그 자로 재어 옆집마다 제 쪽에 간판을 건다. 고른 집이 화면 밖이면 그쪽 끝에 걸고, 겹치는 간판은 옆으로 비켜 건다
  const hang = () => {
    const f = d.clientHeight * .77, edge = d.clientWidth / 2 - 12, tan = v => Math.tan(v * Math.PI / 180), within = (v, lo, hi) => Math.max(lo, Math.min(v, hi)), floor = d.querySelector('h2 + p').offsetTop - 8, hung = [];
    for (const sign of [d.querySelector('h2'), ...all('.hung').reverse()]) {
      const a = turned(bearing(here, list[sign.dataset.i ?? i].at) - (head ?? 0)), w = sign.offsetWidth, gap = h => (h.w + w) / 2 + 4; let x = Math.abs(a) < 80 ? tan(a) * f : a * 99;
      if (!hung.length) x = within(x, -edge, edge);
      const aside = x < hung[0]?.x ? -1 : 1; for (let h; h = hung.find(h => Math.abs(x - h.x) < gap(h) - 1);) x = h.x + aside * gap(h);
      hung.push({ x, w }); sign.style.translate = `calc(${x}px - 50%) calc(${within(d.clientHeight / 2 + tan(up) * f, sign.offsetHeight + 8, floor)}px - 100%)`;
    }
  };
  // 거리는 회색, 옆집 간판만 색. 카메라 화면은 저장하지도 보내지도 않고, 닫거나 다른 앱으로 가면 끈다
  const dark = () => { view?.srcObject.getTracks().forEach(t => t.stop()); view = null; };
  const look = async b => {
    b.disabled = true; let s;
    try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }); } catch (e) { b.textContent = e.name === 'NotAllowedError' ? SAY.shut : SAY.blind; return; }
    if (view || !d.open) return s.getTracks().forEach(t => t.stop());      // 기다리는 사이에 닫았거나 두 번 눌렀으면
    view = Object.assign(document.createElement('video'), { srcObject: s, muted: true, playsInline: true }); fill();
  };
  const leave = () => { if (document.hidden && view) { dark(); fill(); } };
  const rows = t => `--rows:${Math.ceil(t.length / Math.ceil(t.length / 8))}`;      // 간판 한 줄에 여덟 자까지
  const fill = () => {
    const n = list[i], name = short(n.name), [bg, fg] = tone(n.menu), rest = view ? list.map((o, j) => { const t = short(o.name), [b, c] = tone(o.menu); return j === i ? '' : `<button type="button" class="hung" data-i="${j}" aria-label="${esc(t)} ${o.walk}분"><b style="${rows(t)};--bg:${b};--fg:${c}">${esc(t)}</b></button>`; }).reverse().join('') : ''; d.classList.toggle('cam', !!view); d.style.setProperty('--bg', bg); d.style.setProperty('--fg', fg); d.style.setProperty('--me', fg === '#fff' ? '#111' : fg); on = false; fresh = true;
    const was = document.activeElement, held = was.parentElement?.closest('.way') && `.${was.classList[0]}`;      // 새로 지은 뒤에도 같은 단추에 초점이 남게
    if (builtFor !== pick) build();
    for (const c of [...d.children]) if (c !== view && c !== form && c !== city) c.remove();      // 영상은 그대로 두어야 끊기지 않는다
    if (!city.isConnected) d.append(city);      // 거리는 옮기지 않는다. 떼었다 붙이면 느린 휴대폰에서 반 초쯤 멈춘다
    city.insertAdjacentHTML('beforebegin', `${rest}<h2 style="${rows(name)}"${name.length > 9 ? ' class="long"' : ''}>${esc(name)}</h2><p>${esc(n.menu)} ${won(n.price)}</p>`);
    city.insertAdjacentHTML('afterend', `<p class="how"><b class="min"></b><span class="far"></span></p><p class="hint" aria-live="polite">${arrow}<span></span></p><p class="act"><a class="go" target="_blank" rel="noopener">길찾기</a>${list.length > 1 ? '<button type="button" class="more">다음 옆집</button>' : ''}<button type="button" class="see">${view ? '그림으로 보기' : '카메라로 보기'}</button></p>`);
    if (view && !view.isConnected) { d.prepend(view); view.play().catch(() => {}); }
    d.querySelector('.see').onclick = e => { if (!view) return look(e.target); dark(); fill(); };
    all('.hung').forEach(b => b.onclick = () => choose(+b.dataset.i));
    if (list.length > 1) d.querySelector('.more').onclick = () => choose((i + 1) % list.length);
    if (held) (was.isConnected ? was : d.querySelector(`${held}[data-i="${was.dataset.i}"]`) ?? d.querySelector(held))?.focus();
    show();
  };
  // 나침반이 없는 컴퓨터에서는 마우스를 좌우로 옮기거나 화살표 키를 눌러 돌려 본다. 화면 폭이 한 바퀴
  // 나침반이 없는 휴대폰에서는 거리를 손으로 밀어 둘러본다
  let last; const spin = deg => { if (!real && deg) { head = (head ?? 0) + deg; show(); } };
  d.onpointermove = e => { const dx = e.clientX - (last ?? e.clientX); last = e.clientX; spin(e.pointerType === 'mouse' ? dx / innerWidth * 360 : -dx / TURN / zoom); };
  d.onpointerdown = d.onpointerup = d.onpointercancel = e => { if (e.pointerType !== 'mouse') last = undefined; };
  d.onkeydown = e => { const to = { ArrowLeft: -10, ArrowRight: 10 }[e.key]; if (to && desk) { e.preventDefault(); spin(to); } };
  d.onclose = () => { off(); dark(); fit.disconnect(); d.remove(); };
  build(); fill(); d.showModal(); show(); size();
  try { if (await window.DeviceOrientationEvent?.requestPermission?.() === 'denied') return; } catch { return; }
  if (!d.isConnected) return;
  const stop = compass((h, u) => { real = true; head = h; up = u; d.classList.toggle('can', !!navigator.mediaDevices); show(); });      // 카메라 단추는 나침반이 있는 휴대폰에만 나온다
  document.addEventListener('visibilitychange', leave);
  // 멀리서 미리 볼 때나 위치가 대략으로만 잡힐 때는 맛집 앞에 선 것으로 친다. 거리는 몇 분이나 방위가 달라질 때만 다시 세운다
  const watch = sample ? undefined : navigator.geolocation?.watchPosition(p => { const at = [p.coords.latitude, p.coords.longitude]; if (p.coords.accuracy > 100 || meters(at, from) > 2000) return; here = at; live = true; if (list.some(n => walk(here, n.at) !== walk(stood, n.at) || Math.abs(turned(bearing(here, n.at) - bearing(stood, n.at))) > 3)) build(); show(); }, () => {}, { enableHighAccuracy: true });
  off = () => { stop(); document.removeEventListener('visibilitychange', leave); if (watch !== undefined) navigator.geolocation.clearWatch(watch); };
}

// 이름으로 찾기, 내 자리에서 찾기
if ($('#q')) {
  const q = $('#q'), hits = $('#hits'), say = t => { hits.hidden = false; hits.innerHTML = `<li class="none">${esc(t)}</li>`; };
  // 내 자리에서 못 찾으면 까닭 아래에 첫 화면의 보기를 놓는다
  const stuck = t => { say(t); hits.firstElementChild.insertAdjacentHTML('beforeend', `<p class="act"><button type="button">${esc($('.at h2').textContent)} 돌려 보기</button></p>`); hits.querySelector('button').onclick = () => $('.big').click(); };
  let list, wait;                                  // 목록, 목록이 오는 동안 보일 말
  const load = () => {
    if (!list) { wait = SAY.find; list = slowly(file('search.json'), () => { wait = SAY.slow; if (key(q.value)) say(wait); }).catch(e => { list = null; throw e; }); }
    return list;
  };
  q.onfocus = () => load().catch(() => {});
  q.oninput = async () => {
    const k = key(q.value); if (!k) { hits.hidden = true; return; }
    if (matchMedia('(pointer: coarse)').matches) $('#find').scrollIntoView();      // 휴대폰 자판이 찾은 집을 가리지 않게 칸을 맨 위로 올린다
    const job = load(); if (!hits.querySelector('a')) say(wait);
    let L; try { L = await job; } catch { return say(SAY.fail); }
    if (k !== key(q.value)) return;
    const found = L.filter(r => key(r[1]).includes(k)).sort((a, b) => key(b[1]).startsWith(k) - key(a[1]).startsWith(k)).slice(0, 8);
    if (!found.length) return say(SAY.none(q.value.trim()));
    hits.hidden = false;
    hits.innerHTML = found.map(([id, name, area, next, min]) => id ? `<li><a class="pair" href="${url(`m/${id}/`)}"><b>${esc(name)}</b><em>${esc(area)}. 옆집 ${esc(next)}</em><span>걸어서 ${min}분</span></a></li>` : `<li class="none"><b>${esc(name)}</b> ${esc(area)}. 걸어서 15분 안에 옆집 없음${min ? `. 가장 가까운 곳 ${min}분` : ''}</li>`).join('') + credit;
  };
  $('#find').onsubmit = e => { e.preventDefault(); hits.querySelector('a')?.click(); };

  $('#here').onclick = async () => {
    if (!navigator.geolocation) return stuck(SAY.unable);
    try { await window.DeviceOrientationEvent?.requestPermission?.(); } catch { /* 나침반 없이도 방향은 글로 보인다 */ }
    say(SAY.here);
    navigator.geolocation.getCurrentPosition(async p => {
      if (p.coords.accuracy > 500) return stuck(SAY.lost);
      const me = [p.coords.latitude, p.coords.longitude], r = .0085, tiles = new Set([-r, r].flatMap(y => [-r, r].map(x => `${Math.floor((me[0] + y) * 20)}_${Math.floor((me[1] + x) * 20)}`)));
      let parts; try { parts = await slowly(Promise.all([...tiles].map(t => file(`near/${t}.json`).catch(e => { if (e.none) return [[], []]; throw e; }))), () => say(SAY.slow)); } catch { return stuck(SAY.fail); }
      const sort = (L, max, n) => L.map(c => ({ ...c, walk: walk(me, c.at) })).filter(c => c.walk <= max).sort((a, b) => a.walk - b.walk).slice(0, n);
      const near = parts.flatMap(x => x[0]).map(([name, y, x, menu, price, dong]) => ({ name, at: [y, x], menu, price, dong })), cheap = sort(near, 15, 6);
      const house = sort(parts.flatMap(x => x[1]).map(([id, name, y, x]) => ({ id, name, at: [y, x] })), 5, 4);
      if (!cheap.length) return stuck(SAY.far(sort(near, 60, 1)[0]));
      hits.hidden = false;
      hits.innerHTML = `<li class="head">여기서 걸어서 갈 옆집</li>${cheap.map(n => `<li><button type="button"><b><i style="--bg:${tone(n.menu)[0]};--fg:${tone(n.menu)[1]}">${esc(short(n.name))}</i></b><span>${n.walk}분</span><em>${esc(n.menu)} ${won(n.price)}, ${esc(n.dong)}</em></button></li>`).join('')}${house.length ? `<li class="head">걸어서 5분 안의 맛집</li>${house.map(h => `<li><a href="${url(`m/${h.id}/`)}"><b>${esc(h.name)}</b><span>걸어서 ${h.walk}분</span></a></li>`).join('')}${credit}` : ''}`;
      hits.querySelectorAll('button').forEach((b, i) => b.onclick = e => point(cheap, i, me, '내 자리', { top: '내 자리에서', x: e.clientX })); point(cheap, 0, me, '내 자리', { top: '내 자리에서' });
    }, e => stuck(e.code === 1 ? SAY.denied : SAY.lost), { timeout: 1e4, maximumAge: 6e4, enableHighAccuracy: true });
  };
  if (seen.get().length) $('#find').insertAdjacentHTML('afterend', `<p class="seen">지난번 본 집 ${seen.get().map(([id, name, min]) => `<a href="${url(`m/${id}/`)}">${esc(name)} 옆집 ${min}분</a>`).join('')}</p>`);
  const L = went.get(), min = L.reduce((s, w) => s + w.min, 0), saved = L.reduce((s, w) => s + w.won, 0);
  if (L.length) $('#mine').innerHTML = `<b>${span(min)}</b>${saved ? ` 밥값도 <b>${won(saved)}</b> 덜 씀` : ''}`;
  // 홈 화면에 놓을 수 있다고 브라우저가 알릴 때만 단추가 나온다
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); $('#keep').hidden = false; $('#keep').onclick = () => { $('#keep').hidden = true; e.prompt(); }; });
}
