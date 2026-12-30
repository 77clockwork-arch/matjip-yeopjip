// 기다리는 시간과 걷는 시간을 한 길 위에 같은 자(분)로 그린다. 페이지를 만들 때와 화면에서 같은 함수를 쓴다.
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const short = s => s.replace(/\s*\([^)]*\)/g, '').replace(/\s+\S*(?:점|본관|별관)$/, '').trim() || s;

// 간판 색은 음식으로 정한다
export const SIGN = [
  [/국수|냉면|밀면|막국수|칼국수|수제비|짜장|자장|짬뽕|우동|라멘|라면|소바|모밀|파스타/, '#ffd400', '#111'],
  [/국밥|찌개|탕|해장국|순대국|순두부|청국장|국$|전골/, '#d8231a', '#fff'],
  [/돈까스|돈가스|덮밥|초밥|규동|카레|오므라이스|피자|스테이크|함박|텐동/, '#1550b5', '#fff'],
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

const G = 178;                                   // 땅
const body = h => `M0 ${-h}a3.6 3.6 0 1 0 .01 0M-4 -7V${12 - h}a4 4 0 0 1 8 0V-7h-1.2V0h-2.2v-7h-1.2v7h-2.2v-7z`;
const people = id => `<defs>${[23, 26, 29].map((h, i) => `<path id="${id}${i}" d="${body(h)}"/>`).join('')}</defs>`;
const one = (id, x, y, fill) => `<use href="#${id}" x="${x.toFixed(1)}" y="${y}" fill="${fill}"/>`;

export function street({ house, next, wait, width = 390 }) {
  const W = Math.round(width), door = 72, end = W - 16, r = random(house), scale = (end - door) / Math.max(wait, next.walk * (end - door) / (end - door - 66)), at = t => door + t * scale;
  let back = '', line = '';
  for (let x = 78; x < W;) { const w = 22 + r() * 26, h = 34 + r() * 78; back += `<rect x="${x.toFixed(0)}" y="${(G - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}"/>`; x += w + 3; }
  const X = Math.min(Math.max(at(next.walk), door + 34), W - 34), tail = at(wait), [bg, fg] = tone(next.menu);
  const full = Math.floor((tail - door - 12) / 9.4), gray = [['#a3a3a1', '#b4b4b2', '#949492'], ['#bcbcba', '#c6c6c4', '#b2b2b0'], ['#cbcbc9', '#d3d3d1', '#c4c4c2'], ['#d6d6d4', '#dcdcda', '#d1d1cf']];
  for (let row = 3; row >= 0; row--) {           // 줄은 30분마다 한 겹 두꺼워진다
    const n = row ? Math.round(full * Math.min(1, Math.max(0, wait / 30 - row))) : full;
    for (let i = 0; i < n; i++) {
      const x = door + 7 + i * 9.4 + r() * 2 - 1 + row % 2 * 4.7;
      if (Math.abs(x - X) > 19) line += one('p' + Math.floor(r() * 3), x, G - row * 8, gray[row][Math.floor(r() * 3)]);
    }
  }
  const [mine, own] = sign(13, G - 8, house, '#6e6e6c', '#fff'), [top, board] = sign(X - (short(next.name).replace(/\s/g, '').length > 6 ? 24 : 14), G - 62, next.name, bg, fg), y = Math.floor(Math.min(top, mine, G - 118) - 6);
  return `<svg viewBox="0 ${y} ${W} ${234 - y}" role="img" aria-label="${esc(`${short(house)} 줄 ${wait}분, ${short(next.name)}까지 걸어서 ${next.walk}분`)}">${people('p')}
<g fill="#f1f1ef">${back}</g>
<rect x="8" y="${G - 116}" width="60" height="116" fill="#d6d6d4"/><g fill="#ebebe9"><rect x="46" y="${G - 106}" width="14" height="18"/><rect x="46" y="${G - 78}" width="14" height="18"/><rect x="42" y="${G - 40}" width="20" height="40" fill="#bdbdbb"/></g>
${own}
<rect x="${(X - 27).toFixed(1)}" y="${G - 74}" width="54" height="74" fill="#fff" stroke="#111" stroke-width="2"/><g fill="#fff" stroke="#111" stroke-width="2"><path d="M${(X - 31).toFixed(1)} ${G - 46}h62l-4-12h-54z" fill="${bg}" stroke-linejoin="round"/><path d="M${(X - 9).toFixed(1)} ${G}v-34h18v34M${(X - 22).toFixed(1)} ${G - 34}h9v15h-9zM${(X + 13).toFixed(1)} ${G - 34}h9v15h-9z"/></g>
${board}
${line}
${one('p2', tail - 4, G, '#2b2b2b')}${one('p2', X, G, '#d0021b')}
<path d="M0 ${G}H${W}" stroke="#111" stroke-width="2"/>
<g stroke-width="5"><path d="M${door} 192H${at(next.walk).toFixed(1)}" stroke="#d0021b"/><path d="M${door} 212H${tail.toFixed(1)}" stroke="#8f8f8d"/></g>
<g class="len"><text x="8" y="197" fill="#d0021b">옆집</text><text x="${(at(next.walk) + 7).toFixed(1)}" y="197" fill="#d0021b">걸어서 ${next.walk}분</text><text x="8" y="217" fill="#5c5c5a">맛집</text><text x="${tail.toFixed(1)}" y="230" text-anchor="end" fill="#5c5c5a">기다려서 ${wait}분</text></g>
</svg>`;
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
