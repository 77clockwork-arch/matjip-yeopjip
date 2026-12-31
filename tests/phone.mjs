// 만든 페이지를 창 없는 크롬으로 열어 src/phone.css에 적은 규칙대로인지 재고, 안 될 때 나오는 말(trouble.html)까지 본다. 하나라도 어긋나면 1로 끝난다
//   node tests/phone.mjs            재기만. 크롬이 늘 있던 곳에 없으면 CHROME=경로
//   node tests/phone.mjs docs       잰 표(docs/phone.md)와 README에 넣는 사진까지 새로 만든다
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { SIGN } from '../src/street.mjs';
const ROOT = path.join(import.meta.dirname, '..'), docs = process.argv[2] === 'docs', sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = fs.readFileSync(path.join(ROOT, 'site/index.html'), 'utf8').match(/class="logo" href="([^"]+)"/)[1], first = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/search.json'), 'utf8')).find(r => r[1] === '우진해장국' && r[0])?.[0] ?? fs.readdirSync(path.join(ROOT, 'site/m'))[0];
const RULE = Object.fromEntries([...fs.readFileSync(path.join(ROOT, 'src/phone.css'), 'utf8').match(/:root \{[^}]+\}/)[0].matchAll(/--(\w+): (#\w+|\d+px);/g)].map(m => [m[1], m[2]]));
const SIZES = Object.keys(RULE).filter(k => RULE[k].endsWith('px')), COLORS = [...Object.values(RULE).filter(v => v[0] === '#'), '#fff', ...SIGN.flatMap(s => s.slice(1))];

// 만든 폴더를 그대로 내준다
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const server = http.createServer((q, a) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), at = ['/tests/', '/site/', BASE].find(b => p.startsWith(b)); let f = path.join(ROOT, at === '/tests/' ? 'tests' : 'site', p.slice(at?.length ?? 1));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) return a.writeHead(404).end(); a.writeHead(200, { 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(a);
}).listen(0, '127.0.0.1'); await new Promise(r => server.on('listening', r));
const HOME = `http://127.0.0.1:${server.address().port}`;

// 크롬을 켜고 탭마다 말을 건다
const exe = process.env.CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(f => fs.existsSync(f));
if (!exe) { console.error('크롬을 못 찾음. CHROME=크롬_파일의_경로를 앞에 붙여 다시 돌리기'); process.exit(1); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-')), chrome = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--hide-scrollbars', '--mute-audio', '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4', ...process.env.CI ? ['--no-sandbox'] : [], 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
const ws = new WebSocket(await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = s.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); }); chrome.on('exit', c => no(Error(`크롬 꺼짐 ${c} ${s.slice(-300)}`))); }));
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
const wait = new Map(), hear = new Set(); let count = 0;
ws.onmessage = e => { const m = JSON.parse(e.data); if (!m.id) return hear.forEach(f => f(m)); const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(Error(m.error.message)) : ok(m.result); };
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++count, [ok, no]); ws.send(JSON.stringify({ id: count, method, params, sessionId })); });
async function tab(width, height, scale = 1) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), cdp = (m, p) => send(m, p, sessionId), touch = width < 900;
  await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch }); if (touch) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  const js = async (f, ...a) => { const r = await cdp('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const go = async url => { const done = new Promise(ok => { const f = m => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') { hear.delete(f); ok(); } }; hear.add(f); }); await cdp('Page.navigate', { url: HOME + url }); await done; await js(() => document.fonts.load('30px "Do Hyeon"', '옆집')); await sleep(1700); };
  const mouse = (type, x, y) => cdp('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
  const tap = async selector => { const [x, y] = await js(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, selector); if (touch) { await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else for (const t of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(t, x, y); await sleep(200); return [x, y]; };
  const shot = async file => fs.writeFileSync(path.join(ROOT, 'docs', file), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  return { js, go, tap, mouse, shot, touch, width, close: () => send('Target.closeTarget', { targetId }) };
}

// 옆집 n쪽을 보게 한다. n이 없으면 세 집에서 가장 먼 쪽
const face = (n, off = 0) => {
  const { at: a, next } = JSON.parse(document.querySelector('#data').textContent), to = next.map(({ at: b }) => (Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI + 360) % 360);
  const far = [...Array(360).keys()].map(d => [Math.min(...to.map(t => Math.abs((d - t + 540) % 360 - 180))), d]).sort((x, y) => y[0] - x[0])[0][1], head = n == null ? far : to[n] + off;
  for (let i = 0; i < 40; i++) dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: ((-9 - head) % 360 + 360) % 360, beta: 0, gamma: 0, absolute: true }));
};

// 화면 하나를 잰다. 페이지 안에서 돈다. 내용이 넘치면 휴대폰의 innerWidth도 따라 커지니 정해 준 폭 W, 높이 H로 견준다
const measure = (SIZES, COLORS, W, H) => {
  const css = e => getComputedStyle(e), rgb = c => (c.match(/[\d.]+/g) ?? []).map(Number), hex = c => '#' + rgb(c).slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), full = c => c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c;
  const root = document.querySelector('dialog[open]') ?? document.body, all = [root, ...root.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && css(e).visibility === 'visible' && !e.closest('defs,dialog:not([open])'); });
  const own = e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).join(''), name = e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.classList[0] ? '.' + e.classList[0] : ''} ‘${(e.textContent || e.placeholder || '').trim().slice(0, 14)}’`;
  const lum = c => { const [r, g, b] = rgb(c).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const clear = c => c === 'transparent' || rgb(c)[3] === 0, under = e => { for (; e; e = e.parentElement) if (!clear(css(e).backgroundColor)) return css(e).backgroundColor; return 'rgb(255,255,255)'; };
  const pick = (list, value, best) => list.map(e => [value(e), name(e)]).sort((a, b) => (a[0] - b[0]) * best)[0] ?? [null, ''];
  const word = all.filter(e => own(e) || e.placeholder), html = all.filter(e => !e.ownerSVGElement), svg = all.filter(e => e.ownerSVGElement);
  const size = e => parseFloat(css(e).fontSize) * (e.ownerSVGElement ? e.getScreenCTM().a : 1), rules = new Set(SIZES.map(k => parseFloat(css(document.documentElement).getPropertyValue('--' + k)))), palette = new Set(COLORS.map(full)), bad = [];
  // 글자: 크기, 글꼴, 대비
  const sizes = {}, fonts = {}; for (const e of word) { const px = Math.round(size(e) * 10) / 10; if (!e.ownerSVGElement) { sizes[px] = (sizes[px] ?? 0) + 1; if (!rules.has(px)) bad.push(`규칙에 없는 글자 크기 ${px}px ${name(e)}`); } const f = css(e).fontFamily.includes('Do Hyeon') ? '간판' : '기본'; fonts[f] = (fonts[f] ?? 0) + own(e).length; }
  const contrast = e => e.ownerSVGElement ? ratio(css(e).fill, e.closest('.sign') ? css(e.closest('.sign').querySelector('rect')).fill : under(e.ownerSVGElement)) : ratio(e.placeholder ? getComputedStyle(e, '::placeholder').color : css(e).color, under(e));
  // 누르는 것: 글 속에 이어진 링크는 빼고, 출처 링크는 따로
  const taps = all.filter(e => e.matches('a,button,input') && css(e).display !== 'inline'), source = taps.filter(e => e.matches('.src,small a')), press = taps.filter(e => !source.includes(e)), boxed = press.filter(e => e.matches('.act a,.act button,.act input')).map(e => [e, e.getBoundingClientRect()]), high = e => Math.round(e.getBoundingClientRect().height * 10) / 10;
  const gaps = boxed.flatMap(([a, p], i) => boxed.slice(i + 1).map(([b, q]) => [Math.round(Math.max(q.left - p.right, p.left - q.right, q.top - p.bottom, p.top - q.bottom)), `${name(a)} ${name(b)}`])).sort((a, b) => a[0] - b[0]);
  // 여백: 4의 배수가 아닌 것
  const steps = new Set(); for (const e of html) if (e !== document.body) for (const k of ['marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'rowGap', 'columnGap']) { const v = Math.abs(parseFloat(css(e)[k])); if (!v || /auto/.test(e.matches('.way.cam form') ? 'auto' : '')) continue; steps.add(v); if (v % 4) bad.push(`4의 배수가 아닌 여백 ${k} ${v}px ${name(e)}`); }
  // 색: 글은 규칙의 색, 그림은 회색이거나 간판 색
  const used = new Set(); for (const e of html) { const s = css(e); for (const c of [own(e) && s.color, !clear(s.backgroundColor) && s.backgroundColor, ...['Top', 'Bottom', 'Left', 'Right'].map(k => parseFloat(s[`border${k}Width`]) && s[`border${k}Style`] !== 'none' && s[`border${k}Color`])]) if (c && !clear(c)) { used.add(hex(c)); if (!palette.has(hex(c))) bad.push(`규칙에 없는 색 ${hex(c)} ${name(e)}`); } }
  for (const e of svg) for (const c of [css(e).fill, css(e).stroke]) if (/^rgb/.test(c) && Math.max(...rgb(c).slice(0, 3)) - Math.min(...rgb(c).slice(0, 3)) > 12) { used.add(hex(c)); if (!palette.has(hex(c))) bad.push(`규칙에 없는 색 ${hex(c)} ${name(e)}`); }
  // 넘침: 옆으로 밀리는 화면, 글이 삐져나온 단추, 화면 가득 볼 때 잘린 것
  const over = document.documentElement.scrollWidth - W; if (over > 0) bad.push(`옆으로 ${over}px 넘침`);
  for (const e of press) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) bad.push(`글이 넘친 단추 ${name(e)}`);
  if (root !== document.body) for (const e of word) if (!e.closest('.city')) {      // 거리 그림은 한 바퀴라 화면 밖까지 이어진다
      const r = e.getBoundingClientRect(); if (r.left < 0 || r.top < 0 || r.right > W + .5 || r.bottom > H + .5) bad.push(`화면 밖으로 잘림 ${name(e)}`); }
  const small = pick(word, e => Math.round(size(e) * 10) / 10, 1), low = pick(press, high, 1), link = pick(source, high, 1), faint = pick(word, contrast, 1), edge = Math.min(...word.filter(e => !e.ownerSVGElement).map(e => e.getBoundingClientRect().left + parseFloat(css(e).paddingLeft)));
  if (small[0] < 14) bad.push(`작은 글자 ${small}`); if (low[0] !== null && low[0] < 44) bad.push(`낮은 단추 ${low}`); if (link[0] !== null && link[0] < 24) bad.push(`낮은 출처 링크 ${link}`); if (faint[0] < 4.5) bad.push(`흐린 글자 ${faint}`); if (gaps[0]?.[0] < 8) bad.push(`붙은 단추 ${gaps[0]}`); if (W < 900 && edge < 16) bad.push(`옆 여백 ${edge}px`);
  if (!document.fonts.check('30px "Do Hyeon"', '옆집')) bad.push('간판 글꼴을 못 받음');
  return { over: Math.max(over, 0), small: small[0], low: low[0], link: link[0], faint: faint[0], gap: gaps[0]?.[0] ?? null, edge, sizes, fonts, steps: [...steps], used: [...used], words: word.length, taps: press.length, bad: [...new Set(bad)] };
};
// 화면을 밀지 않고 보이는 것
const above = (names, H) => names.filter(([, s]) => { const e = document.querySelector(s); return e && e.getBoundingClientRect().bottom <= H; }).map(x => x[0]).join(', ');
const PAGES = [['첫 화면', '', [['제목', 'h1'], ['돌려 보기', '.big'], ['내 주변', '#here'], ['이름 찾기', '#q'], ['길 그림', '#street'], ['예상 대기', '#wait'], ['몇 분 빠름', '#gain'], ['도착 시각', '#clock']]], ['맛집', `m/${first}/#w=60`, [['제목', 'h1'], ['추천한 AI와 측정 주', '.from .src'], ['길 그림', '#street'], ['예상 대기', '#wait'], ['몇 분 빠름', '#gain'], ['첫 간판', '.board h3']]], ['옆집', '', []], ['동네', 'a/seoul-seongdong/', [['제목', 'h1'], ['종류 고르기', '.kinds'], ['맛집 세 곳', '.rows li:nth-child(3)']]], ['종류', 'a/seoul-seongdong/japanese/', []], ['고르는 법', 'how/', []]];
PAGES[2][1] = `y/${JSON.parse(fs.readFileSync(path.join(ROOT, `site/m/${first}/index.html`), 'utf8').match(/id="data">(.*?)<\/script>/)[1]).next[0].id}/`;
const SCREENS = [[320, 568], [360, 640], [390, 690], [412, 780], [768, 1024], [1280, 800]], rows = [], see = [];

try {
  await Promise.all(SCREENS.map(async ([w, h]) => {
    const t = await tab(w, h, w === 390 && docs ? 2 : 1), add = async name => rows.push({ name, w, ...await t.js(measure, SIZES, COLORS, w, h) });
    for (const [name, url, names] of PAGES) { await t.go(BASE + url); await add(name); if (name === '첫 화면' && [360, 390, 412].includes(w) && !await t.js(above, [['도착 시각', '#clock']], h)) rows.at(-1).bad.push('도착 시각이 첫 화면 밖으로 밀림'); if (w === 390) { if (names.length) see.push([name, await t.js(above, names, h)]); if (docs && url === '') await t.shot('home.png'); if (docs && name === '맛집') await t.shot('house.png'); } }
    await t.go(BASE); const [x, y] = await t.tap('.big'); if (t.touch) await t.js(face, null); await sleep(300); await add('돌려 보기, 다른 쪽');
    if (docs && w === 390) { await t.js(face, 0, -60); await sleep(300); await t.shot('street.png'); }      // 옆집을 등지고 선 때
    if (t.touch) await t.js(face, 0); else for (let i = 1; i < 60 && !await t.js(() => document.querySelector('.way').matches('.on')); i++) await t.mouse('mouseMoved', x + i * 10, y);
    await sleep(300); await add('돌려 보기, 옆집 쪽'); if (!await t.js(() => document.querySelector('.way').matches('.on'))) rows.at(-1).bad.push('옆집 쪽인데 안 켜짐'); if (docs && w === 390) await t.shot('lit.png');
    await t.close();
  }));
  // 안 될 때. 느린 컴퓨터에서 늦을 수 있어 세 번까지 다시 본다
  const t = await tab(1280, 800); let trouble; for (let i = 0; i < 3 && !(trouble?.wrong.length === 0); i++) { await t.go('/tests/trouble.html'); trouble = await t.js(async () => { for (let i = 0; i < 100 && !document.querySelector('p').textContent; i++) await new Promise(r => setTimeout(r, 100)); return { said: document.querySelector('p').textContent, wrong: [...document.querySelectorAll('.bad')].map(e => e.innerText) }; }); }
  if (!trouble.said) trouble.wrong.push('안 될 때 화면을 끝까지 못 봄');

  const order = [...PAGES.map(p => p[0]), '돌려 보기, 다른 쪽', '돌려 보기, 옆집 쪽'], bad = [...rows.flatMap(r => r.bad.map(b => `${r.w}px ${r.name}: ${b}`)), ...trouble.wrong], least = (L, k) => Math.min(...L.map(r => r[k]).filter(v => v !== null)), uniq = k => [...new Set(rows.filter(r => r.w === 390).flatMap(r => r[k]))];
  const mine = rows.filter(r => r.w === 390), sizes = [...new Set(mine.flatMap(r => Object.keys(r.sizes).map(Number)))].sort((a, b) => a - b), letters = k => mine.reduce((n, r) => n + (r.fonts[k] ?? 0), 0).toLocaleString('ko-KR'), one = v => v.toFixed(1);
  const table = [
    `| 폭 | 화면 | 옆으로 넘침 | 가장 작은 글자 | 가장 낮은 단추 | 가장 낮은 출처 링크 | 가장 좁은 단추 사이 | 가장 낮은 대비 |`, '|---|---|---|---|---|---|---|---|',
    ...SCREENS.map(([w]) => { const L = rows.filter(r => r.w === w); return `| ${w}px | ${L.length} | ${Math.max(...L.map(r => r.over))}px | ${least(L, 'small')}px | ${least(L, 'low')}px | ${least(L, 'link')}px | ${least(L, 'gap')}px | ${one(least(L, 'faint'))}:1 |`; })].join('\n') + '\n';
  const rule = [
    '| 무엇 | 규칙 | 폭 390에서 잰 값 |', '|---|---|---|',
    `| 색 | 흰색, 검정 ${RULE.ink}, 회색 ${RULE.gray}, 하늘 ${RULE.sky}, 가는 줄 ${RULE.line}, 빨강 ${RULE.red}. 그림 속 건물과 줄은 옅은 회색 여러 단계. 나머지는 옆집 간판에만: ${SIGN.map(s => s[1]).join(' ')} | 쓰인 색 ${uniq('used').length}가지, 규칙에 없는 색 0 |`,
    `| 글꼴 | 간판, 제목, 차림표의 메뉴와 값은 Do Hyeon. 나머지는 휴대폰 기본 글꼴 | Do Hyeon ${letters('간판')}자, 기본 글꼴 ${letters('기본')}자 |`,
    `| 글자 크기 | ${SIZES.map(k => parseInt(RULE[k])).join(' ')}px | ${sizes.join(' ')}px. 제목은 폭 374까지 36, 411까지 40, 412부터 46px. 본문 16px, 가장 작은 글자 ${least(mine, 'small')}px |`,
    `| 단추 | 높이 44px 이상, 사이 8px 이상 | 단추 ${mine.reduce((n, r) => n + r.taps, 0)}개 중 가장 낮은 것 ${least(mine, 'low')}px, 사이 ${least(mine, 'gap')}px. 출처 링크는 ${least(mine, 'link')}px |`,
    `| 여백 | 4의 배수, 화면 옆 16px | ${uniq('steps').sort((a, b) => a - b).join(' ')}px, 화면 옆 ${least(mine, 'edge')}px |`,
    `| 대비 | 4.5:1 이상 | 글 ${mine.reduce((n, r) => n + r.words, 0).toLocaleString('ko-KR')}곳 중 가장 낮은 것 ${one(least(mine, 'faint'))}:1 |`,
    `| 넘침 | 옆으로 밀리거나 잘린 글 0 | ${Math.max(...mine.map(r => r.over))}px |`].join('\n') + '\n';
  const sum = `화면 ${rows.length}개(${order.length}가지를 폭 ${SCREENS.length}개에서)에서 문제 ${bad.length}개. ${trouble.said}`;
  console.log([sum, ...bad.slice(0, 60)].join('\n')); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${sum}\n\n${table}\n${rule}`);
  if (docs) {
    // README 앞쪽의 표도 같은 값으로 바꾼다
    const readme = path.join(ROOT, 'README.md'); fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace(/\| 무엇 \| 규칙 \|[\s\S]*?\n\n/, rule + '\n').replace(/화면 \d+개에서 문제 \d+개/, `화면 ${rows.length}개에서 문제 ${bad.length}개`));
    const day = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeZone: 'Asia/Seoul' }).format();
    fs.writeFileSync(path.join(ROOT, 'docs/phone.md'), `# 휴대폰 화면을 잰 값

${day}, [tests/phone.mjs](../tests/phone.mjs)가 창 없는 크롬으로 재고 이 파일을 썼다. 규칙은 [src/phone.css](../src/phone.css) 하나에 있다. 하나라도 어긋나면 실패로 끝난다.

**화면 ${rows.length}개에서 문제 ${bad.length}개.** ${order.join(' / ')}: ${order.length}가지 화면을 폭 ${SCREENS.map(s => s[0]).join(', ')}px에서 열었다.

## 규칙과 잰 값

${rule}
## 폭마다

칸마다 ${order.length}가지 화면 중 가장 나쁜 값이다. 글 속에 이어진 링크는 단추로 세지 않았다.

${table}
## 폭 390, 높이 690에서 밀지 않고 보이는 것

| 화면 | 보이는 것 |
|---|---|
${see.map(r => `| ${r[0]} | ${r[1]} |`).join('\n')}

## 안 될 때

위치 권한을 끔, 인터넷이 끊김, 나침반이 없음처럼 일부러 만든 일 ${trouble.said}. 하나씩은 [tests/trouble.html](../tests/trouble.html)에 있다.

## 다시 재기

\`\`\`
BASE=/site/ node src/build.mjs
node tests/phone.mjs docs
\`\`\`
`);
  }
  process.exitCode = bad.length ? 1 : 0;
} finally { send('Browser.close').catch(() => {}); server.close(); server.closeAllConnections(); await new Promise(ok => { chrome.on('exit', ok); setTimeout(ok, 4000); }); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* 크롬이 파일을 늦게 놓을 때가 있다 */ } process.exit(); }
