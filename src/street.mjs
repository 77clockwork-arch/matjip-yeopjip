// 기다리는 시간과 걷는 시간을 한 길 위에 같은 자(분)로 그린다. 페이지를 만들 때와 화면에서 같은 함수를 쓴다.
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const short = s => s.replace(/\s*\([^)]*\)/g, '').replace(/\s+\S*(?:점|본관|별관)$/, '').trim() || s;

// 간판 색은 음식으로 정한다
export const SIGN = [
  [/국수|냉면|밀면|막국수|칼국수|수제비|짜장|자장|짬뽕|우동|라멘|라면|소바|모밀|파스타/, '#ffd400', '#111'],
  [/국밥|찌개|탕|해장국|순대국|순두부|청국장|국$|전골/, '#d8231a', '#fff'],
  [/밥|백반|정식|돈까스|돈가스|규동|텐동|카레|오므라이스|피자|스테이크|함박/, '#1550b5', '#fff'],
  [/삼겹|갈비|고기|불고기|제육|오리|닭|족발|보쌈|곱창/, '#1c1c1c', '#ffd400'],
  [/./, '#00764a', '#fff'],
];
export const arrow = '<svg viewBox="-100 -100 200 200" aria-hidden="true"><path d="M0-94 66-20H30V86H-30V-20H-66z"/></svg>';
export const tone = menu => SIGN.find(([re]) => re.test(menu)).slice(1);

function random(text) {
  let n = [...text].reduce((a, c) => (a * 31 + c.codePointAt(0)) % 2147483647, 7) || 7;
  return () => (n = n * 16807 % 2147483647) / 2147483647;
}

function sign(x, bottom, name, bg, fg) {        // 세로 간판
  const all = [...short(name).replace(/\s/g, '')].slice(0, 16), cols = all.length > 6 ? 2 : 1, rows = Math.ceil(all.length / cols);
  const size = Math.max(14, Math.min(18, 98 / rows)), w = cols * (size + 3) + 7, h = rows * size + 9, top = bottom - h;
  const text = all.map((c, i) => `<text x="${(x + 3.5 + (size + 3) * (Math.floor(i / rows) + .5)).toFixed(1)}" y="${(top + 4 + size * (i % rows + .86)).toFixed(1)}">${esc(c)}</text>`).join('');
  return [top, `<g class="sign"><rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${bg}"/><g font-size="${size.toFixed(1)}" fill="${fg}" text-anchor="middle">${text}</g></g>`];
}

const G = 178, UNDER = 48;                       // 땅, 땅 아래 자의 높이
export const DOOR = 146, MOST = 120;             // 줄이 시작하는 자리, 슬라이더의 끝(분). phone.css의 .scene과 같은 수
const body = h => `M0 ${-h}a3.6 3.6 0 1 0 .01 0M-4 -7V${12 - h}a4 4 0 0 1 8 0V-7h-1.2V0h-2.2v-7h-1.2v7h-2.2v-7z`;
const people = id => `<defs>${[23, 26, 29].map((h, i) => `<path id="${id}${i}" d="${body(h)}"/>`).join('')}</defs>`;
const one = (id, x, y, fill) => `<use href="#${id}" x="${x.toFixed(1)}" y="${y}" fill="${fill}"/>`;
// 옆집 하나. 문 앞 땅의 가운데가 (x, y)
const shop = (x, y, name, bg, fg) => { const [top, board] = sign(x - (short(name).replace(/\s/g, '').length > 6 ? 24 : 14), y - 62, name, bg, fg); return [top, `<rect x="${(x - 27).toFixed(1)}" y="${y - 74}" width="54" height="74" fill="#fff" stroke="#111" stroke-width="2"/><g fill="#fff" stroke="#111" stroke-width="2"><path d="M${(x - 31).toFixed(1)} ${y - 46}h62l-4-12h-54z" fill="${bg}" stroke-linejoin="round"/><path d="M${(x - 9).toFixed(1)} ${y}v-34h18v34M${(x - 22).toFixed(1)} ${y - 34}h9v15h-9zM${(x + 13).toFixed(1)} ${y - 34}h9v15h-9z"/></g>${board}`]; };

// 옆집, 맛집, 줄. 땅 아래 두 막대는 같은 자로 잰 걷는 시간과 기다리는 시간. 줄 끝의 사람은 슬라이더 손잡이라 여기서 그리지 않는다
export function street({ house, next, wait, width = 390 }) {
  const W = Math.round(width), scale = (W - 38 - DOOR) / MOST, tail = DOOR + Math.min(wait, MOST) * scale, r = random(house), [bg, fg] = tone(next.menu);
  let back = '', line = '';
  for (let x = 0; x < W;) { const w = 22 + r() * 26, h = 30 + r() * 74; back += `<rect x="${x.toFixed(0)}" y="${(G - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}"/>`; x += w + 3; }
  const gray = [['#8b8b89', '#9a9a98', '#7f7f7d'], ['#a5a5a3', '#b0b0ae', '#9d9d9b'], ['#b9b9b7', '#c1c1bf', '#b3b3b1'], ['#c8c8c6', '#cececc', '#c4c4c2']];
  const rows = Math.min(4, 2 + Math.floor(wait / 30)), n = Math.max(1, Math.floor((tail - DOOR - 28) / 9.4));      // 줄은 30분마다 한 겹 두꺼워진다
  for (let row = rows - 1; row >= 0; row--) for (let i = 0; i < n; i++) line += one('p' + Math.floor(r() * 3), DOOR + 5 + i * 9.4 + r() * 2 - 1 + row % 2 * 4.7, G - row * 8, gray[row][Math.floor(r() * 3)]);
  const [mine, own] = sign(89, G - 8, house, '#6e6e6c', '#fff'), [top, side] = shop(47, G, next.name, bg, fg), y = Math.floor(Math.min(top - 8, mine - 8, G - 156)), red = Math.max(next.walk * scale, 4);
  return `<svg viewBox="0 ${y} ${W} ${G + UNDER - y}" role="img" aria-label="${esc(`${short(house)} 줄 ${wait}분, ${short(next.name)}까지 걸어서 ${next.walk}분`)}">${people('p')}
<rect y="${y}" width="${W}" height="${G - y}" fill="#ededeb"/><g fill="#e1e1df">${back}</g>
<rect x="84" y="${G - 116}" width="58" height="116" fill="#c9c9c7"/><g fill="#dededc"><rect x="121" y="${G - 106}" width="14" height="18"/><rect x="121" y="${G - 78}" width="14" height="18"/><rect x="118" y="${G - 40}" width="19" height="40" fill="#aeaeac"/></g>
${own}${side}
${line}
${one('p2', 47, G, '#d0021b')}
<path d="M0 ${G}H${W}" stroke="#111" stroke-width="2"/>
<g stroke-width="6"><path d="M${DOOR} 193h${red.toFixed(1)}" stroke="#d0021b"/><path d="M${DOOR} 213H${tail.toFixed(1)}" stroke="#7f7f7d"/></g>
<g class="len"><text x="16" y="198" fill="#d0021b">걸어서 ${next.walk}분</text><text x="16" y="218" fill="#5c5c5a">줄 서서 ${wait}분</text></g>
</svg>`;
}

// 선 자리에서 한 바퀴 둘러본 거리. 1도에 TURN px이고 옆집은 저마다 제 방위에 선다. 가까울수록 크다. 보는 쪽은 app.js가 옆으로 밀어 맞춘다
export const TURN = 6, TALL = 314, SIDE = globalThis.innerWidth > 900 ? 2160 : 720;    // 거리 그림의 가장 낮은 높이(켜진 집은 간판 끝까지 이 안에 든다), 한 바퀴의 앞뒤로 더 그리는 폭
export const me = `<svg class="me" viewBox="-6 -30 12 30" aria-hidden="true"><path d="${body(29)}"/></svg>`;      // 거리 가운데에 선 나
export function around(place, list) {
  const P = 360 * TURN, r = random(place), turns = x => [x - P, x, x + P].filter(x => x > -SIDE - 90 && x < P + SIDE + 90); let back = '';      // 북쪽을 지나도 거리가 이어지게
  for (let x = 0; x < P - 20;) { const w = Math.min(40 + r() * 64, P - x), h = 50 + r() * 150; for (const at of turns(x)) back += `M${at.toFixed(0)} 0v${(-h).toFixed(0)}h${(w - 4).toFixed(0)}V0z`; x += w; }
  const size = n => Math.max(1.2, 1.65 - n.walk * .04), spots = [...list.entries()].map(([i, n]) => ({ i, x: n.deg * TURN, n })).sort((a, b) => b.n.walk - a.n.walk);      // 가까운 집을 나중에 그려 앞에 세운다
  const shops = spots.flatMap(({ i, x, n }) => { const [bg, fg] = tone(n.menu), [top, art] = shop(0, 0, n.name, bg, fg), most = Math.min(1.7, (TALL - 52) / -top), now = Math.min(size(n), most); return turns(x).map(x => `<g class="shop" data-i="${i}" transform="translate(${x.toFixed(0)} 0) scale(${now.toFixed(2)})"><g class="lamp" style="--up:${(most / now).toFixed(2)}">${art}</g></g><text class="mins" data-i="${i}" x="${x.toFixed(0)}" y="18">${n.walk}분</text>`); }).join('');
  // 땅은 나침반의 자. 15도마다 눈금, 네 방위에 글자. 집 앞에는 걸어서 몇 분
  const marks = Array.from({ length: 24 }, (_, i) => turns(i * 15 * TURN).map(x => `M${x} 0v${i % 6 ? 5 : 10}`).join('')).join(''), winds = ['북', '동', '남', '서'].flatMap((t, i) => turns(i * 90 * TURN).map(x => `<text x="${x}" y="33">${t}</text>`)).join('');
  return `<svg aria-hidden="true" style="display:none"><path class="sky" d="M${-SIDE} 0V-999H${P + SIDE}V0z"/><path class="back" d="${back}"/><g class="winds"><path d="${marks}"/>${winds}</g>${shops}<path class="floor" d="M${-SIDE} 0H${P + SIDE}"/></svg>`;
}

// 답 하나를 사람 하나로 세운다. 열두 사람 무늬를 칸에 맞춰 되풀이하고, 마지막 줄은 남은 수만큼만 채운다
export function mass(n, width) {
  const w = 4, h = 9, cols = Math.floor(width / w), full = Math.floor(n / cols), rest = n % cols, r = random('답'), gray = ['#a3a3a1', '#b4b4b2', '#8f8f8d'], tile = Array.from({ length: 12 }, (_, i) => `<path transform="translate(${i % 6 * w + 2} ${Math.floor(i / 6) * h + 8.7}) scale(${(.28 + r() * .04).toFixed(3)})" d="${body(26)}" fill="${gray[Math.floor(r() * 3)]}"/>`).join('');
  return `<svg viewBox="0 0 ${cols * w} ${Math.ceil(n / cols) * h}" role="img" aria-label="사람 ${n.toLocaleString('ko-KR')}명으로 그린 답의 수"><defs><pattern id="answers" width="${w * 6}" height="${h * 2}" patternUnits="userSpaceOnUse">${tile}</pattern></defs><path d="M0 0H${cols * w}V${full * h}H${rest * w}V${(full + 1) * h}H0z" fill="url(#answers)"/></svg>`;
}

// 사람 수로 그린 막대. rows: [이름, 100곳 중 몇 곳]
export function crowd(rows) {
  const r = random('줄'), top = i => 32 + i * 40, step = Math.min(8, 192 / Math.max(...rows.map(x => x[1])));
  return `<svg viewBox="0 0 288 ${top(rows.length - 1) + 6}" role="img" aria-label="${esc(rows.map(([a, n]) => `${a} 100곳 중 ${n}곳`).join(', '))}">${people('c')}${rows.map(([name, n], i) => `<text x="0" y="${top(i) - 6}">${esc(name)}</text>${Array.from({ length: n }, (_, k) => one('c' + Math.floor(r() * 3), 62 + k * step, top(i), i === rows.length - 1 ? '#2b2b2b' : '#a3a3a1')).join('')}<text x="${(62 + n * step + 2).toFixed(0)}" y="${top(i) - 6}">${n}곳</text>`).join('')}</svg>`;
}
