// 만든 페이지를 내보내기 전에 모두 열어 본다. node tests/site.mjs
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const OUT = path.join(import.meta.dirname, '../site'), home = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8'), BASE = home.match(/class="logo" href="([^"]+)"/)[1];
const files = fs.readdirSync(OUT, { recursive: true }).map(f => f.replaceAll('\\', '/')), html = files.filter(f => f.endsWith('.html')), have = new Set(files), titles = new Map(); let links = 0;
for (const f of html) {
  const s = fs.readFileSync(path.join(OUT, f), 'utf8'), title = s.match(/<title>([^<]+)</)?.[1];
  assert(title && /<meta name="description" content="[^"]{10,}/.test(s) && /og:image" content="https:\/\/[^"]+\.png"/.test(s), `${f}: 제목, 설명, 공유 그림`);
  assert(!/undefined|NaN|\[object|null원|&amp;[a-z]+;/.test(s), `${f}: 빈 값`);
  assert(!/grk_/.test(s), `${f}: 열쇠`);
  if (!f.startsWith('404')) assert(/<h1[ >]/.test(s) && /genrank\.com\/ko-kr\/(e|q|c)\//.test(s) && /\d+월 \d+일 주/.test(s) && !/noindex/.test(s), `${f}: 제목, GenRank 링크, 측정 주`);
  for (const [, to] of s.matchAll(/href="(\/[^"#]*)/g)) { links++; const at = to.slice(BASE.length); assert(to.startsWith(BASE) && have.has(at.endsWith('/') || !at ? at + 'index.html' : at), `${f}: 없는 주소 ${to}`); }
  for (const [, say] of s.matchAll(/<a[^>]* href="https:\/\/www\.genrank\.com[^"]*"[^>]*>([^<]*)</g)) assert(/GenRank\.com|질문/.test(say), `${f}: GenRank로 간다고 적히지 않은 링크 ${say}`);
  titles.set(title, (titles.get(title) ?? 0) + 1);
}
for (const f of files.filter(f => /\.(m?js|json|css)$/.test(f))) assert(!/grk_/.test(fs.readFileSync(path.join(OUT, f), 'utf8')), `${f}: 열쇠`);
console.log(`페이지 ${html.length}장, 안쪽 링크 ${links}개 모두 열림. 같은 제목이 겹치는 페이지 ${[...titles.values()].filter(n => n > 1).reduce((a, b) => a + b, 0)}장`);
