/* motta-blog Worker 단위 테스트 (외부 네트워크 없음 — fetch·Cache API 를 mock)
 * 실행: node worker/motta-blog/test.mjs
 *
 * 확인 항목
 *  ① 2027-01-25 변경 전 형태(total=5000 vs 220) — total 의미 유지·rankScore 대분류 유지
 *  ② 변경 후 형태(total=200 상한 동점) — tieScore·rankScore 로 인기·최신·비광고·상호일치 가게가 위로
 *  ③ Promise.all 동시 호출에서도 초당 간격(20 RPS 아래)이 지켜지는지
 *  ④ 가게(검색어) 단위 캐시 HIT 시 NAVER 재호출 0건 / 묶음 캐시 HIT / coreName 재조회 캐시
 *  ⑤ 429 시 재시도 없음·잠시 멈춤, CORS, 하위 호환 필드, display<=20/start=1/sort=date 없음
 *  ⑥ 앱 순위 함수(assets/mwota-app.js blogScore·blogRank, eodiseobolkka popularScore)
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

/* index.js 는 ESM export 를 쓰는데 저장소 package.json 에 "type":"module" 이 없어
 * .js 를 직접 import 하면 CJS 로 읽힌다 → 데이터 URL 로 ESM 강제 로드. */
const SRC = fs.readFileSync(path.join(HERE, 'index.js'), 'utf8');
const mod = await import('data:text/javascript;base64,' + Buffer.from(SRC, 'utf8').toString('base64'));
const worker = mod.default;
const T = mod.__test;
const C = T.constants;

/* ---------- 간단한 단정 ---------- */
let pass = 0, fail = 0;
const failures = [];
function ok(cond, msg) {
  if (cond) { pass++; return; }
  fail++; failures.push(msg); console.log('  FAIL: ' + msg);
}
function eq(got, want, msg) {
  ok(got === want, msg + ' — got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
}
function near(a, b, tol, msg) { ok(Math.abs(a - b) <= tol, msg + ' — got ' + a + ', want ' + b + '±' + tol); }

/* ---------- Cache API mock ---------- */
class MockCache {
  constructor() { this.map = new Map(); this.puts = 0; }
  keyOf(req) { return new URL(typeof req === 'string' ? req : req.url).toString(); }
  async match(req) {
    const k = this.keyOf(req);
    const e = this.map.get(k);
    if (!e) return undefined;
    if (e.expires && e.expires < Date.now()) { this.map.delete(k); return undefined; }
    return new Response(e.body, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  }
  async put(req, res) {
    const k = this.keyOf(req);
    const cc = res.headers.get('cache-control') || '';
    if (/no-store/i.test(cc)) throw new Error('Cache-Control: no-store 는 Cache API 에 못 넣는다');
    const body = await res.clone().text();
    const mm = /max-age=(\d+)/.exec(cc);
    const ttlSec = mm ? +mm[1] : 7200;
    this.map.set(k, { body, expires: Date.now() + ttlSec * 1000 });
    this.puts++;
  }
  async delete(req) { this.map.delete(this.keyOf(req)); }
  clear() { this.map.clear(); this.puts = 0; }
}

const mockCache = new MockCache();
globalThis.caches = { default: mockCache };

/* ---------- fetch mock ---------- */
const calls = [];
let blogDb = new Map();     // 검색어 → { total, items } | { status: 429 }
let imgDb = new Map();      // 검색어 → { items }
let geminiDb = null;        // id → { summary, tags, local, ad }

function reset({ blog, img, gemini } = {}) {
  mockCache.clear();
  calls.length = 0;
  blogDb = new Map(blog || []);
  imgDb = new Map(img || []);
  geminiDb = gemini || null;
  T.resetGates();
}

globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const t = performance.now();
  if (u.hostname === 'naverapihub.apigw.ntruss.com') {
    const kind = u.pathname.endsWith('/blog') ? 'blog' : 'image';
    calls.push({ kind, url: String(url), time: t, q: u.searchParams.get('query') });
    const q = u.searchParams.get('query');
    if (kind === 'blog') {
      const e = blogDb.get(q);
      if (e && e.status) return new Response(JSON.stringify({ error: 'rate' }), { status: e.status });
      return new Response(JSON.stringify(e || { total: 0, items: [] }), { status: 200 });
    }
    const ie = imgDb.get(q);
    return new Response(JSON.stringify(ie || { items: [] }), { status: 200 });
  }
  if (u.hostname === 'generativelanguage.googleapis.com') {
    calls.push({ kind: 'gemini', url: String(url), time: t });
    const body = JSON.parse(init.body || '{}');
    const text = body.contents[0].parts[0].text;
    const payload = JSON.parse(text.slice(text.indexOf('\n') >= 0 ? text.lastIndexOf('\n[') + 1 : 0));
    const items = payload.map((row) => Object.assign({ id: row.id, summary: '', tags: [] },
      (geminiDb && geminiDb[row.id]) || { summary: '요약', tags: ['태그'], local: 0.5, ad: 0.1 }));
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ items }) }] } }]
    }), { status: 200 });
  }
  throw new Error('mock fetch: unexpected url ' + url);
};

/* ---------- 요청 도우미 ---------- */
const ENV = { NAVER_HUB_CLIENT_ID: 'test-id', NAVER_HUB_CLIENT_SECRET: 'test-secret', ALLOW_ORIGIN: 'https://bnm1347-hue.github.io' };
const ORIGIN = 'https://bnm1347-hue.github.io';

function mkReq(pathname, { method = 'GET', body, origin = ORIGIN } = {}) {
  const headers = {};
  if (origin) headers['Origin'] = origin;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request('https://motta-blog.example' + pathname, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined
  });
}
async function enrich(body, env = ENV) {
  const res = await worker.fetch(mkReq('/places-enrich', { method: 'POST', body }), env);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) {}
  return { res, json, h: (k) => res.headers.get(k) };
}
async function blogcount(q, env = ENV) {
  const res = await worker.fetch(mkReq('/blogcount?q=' + encodeURIComponent(q)), env);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) {}
  return { res, json, h: (k) => res.headers.get(k) };
}

/* ---------- 응답 데이터 만드는 도우미 ---------- */
const NOW = Date.now();
function ymd(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return '' + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate());
}
const RECENT = ymd(NOW - 10 * 24 * 3600 * 1000);
const OLD = '20220101';
function blogItem(title, blogger, postdate, desc = '맛있는 집이에요') {
  return { title: '<b>' + title + '</b>', description: desc, link: 'https://blog.naver.com/x', bloggername: blogger, postdate };
}
/* '좋은' 가게: 서로 다른 블로거 10명 · 최근 글 · 제목에 상호명 · 내돈내산 · 광고 없음 */
function goodItems(name) {
  const arr = [];
  for (let i = 0; i < 10; i++) arr.push(blogItem(name + ' 웨이팅 후기 ' + i, 'blogger' + i, RECENT, '내돈내산 재방문 단골집'));
  return arr;
}
/* '도배' 가게: 같은 블로거 10번 · 오래된 글 · 제목에 상호명 없음 · 체험단/협찬 광고 */
function spamItems() {
  const arr = [];
  for (let i = 0; i < 10; i++) arr.push(blogItem('맛있는 곳 추천 ' + i, 'same_blogger', OLD, '체험단 협찬 제공받음'));
  return arr;
}

const P = (id, name, cat = '한식') => ({ id: String(id), name, cat });

/* ============================================================
 * ① 변경 전 형태: total=5000 vs 220 — total 의미 유지, rankScore 대분류 유지
 * ============================================================ */
console.log('① 변경 전 형태 (total=5000 vs 220)');
{
  reset({
    blog: [
      ['하단역 인기국밥', { total: 5000, items: goodItems('인기국밥') }],
      ['하단역 보통국밥', { total: 220, items: goodItems('보통국밥') }]
    ]
  });
  const { res, json, h } = await enrich({ area: '하단역', kind: 'food', places: [P('a', '인기국밥'), P('b', '보통국밥')] });
  eq(res.status, 200, 'enrich 200');
  eq(h('X-Cache'), 'MISS', '첫 요청 MISS');
  eq(h('X-Upstream-Calls'), '2', 'NAVER 블로그 2회');
  const a = json.results.find(r => r.id === 'a'), b = json.results.find(r => r.id === 'b');
  eq(a.total, 5000, 'total 은 줄이지 않고 그대로(하위 호환)');
  eq(b.total, 220, 'total 그대로');
  eq(a.capped, true, '5000 >= 200 → capped');
  eq(b.capped, true, '220 >= 200 → capped');
  ok(a.rankScore >= 5000 && a.rankScore < 5001, 'rankScore ∈ [5000,5001)');
  ok(b.rankScore >= 220 && b.rankScore < 221, 'rankScore ∈ [220,221)');
  ok(a.rankScore > b.rankScore, 'total 5000 이 220 보다 높은 rankScore');
  eq(a.tieScore, b.tieScore, '같은 품질이면 tieScore 같다');
  /* 하위 호환 필드 */
  for (const r of json.results) {
    ok(typeof r.id === 'string' && 'total' in r && 'summary' in r && Array.isArray(r.tags) && 'local' in r && 'ad' in r && 'src' in r, '하위 호환 필드 존재: ' + r.id);
  }
  ok('area' in json && json.area === '하단역' && json.kind === 'food' && json.ai === 'snippet' && 'model' in json, '묶음 응답 최상위 필드 유지');
  /* 모든 호출부가 display<=20 · start=1 · sort=date 없음 */
  const urls = calls.filter(c => c.kind === 'blog').map(c => new URL(c.url));
  ok(urls.every(u => (+u.searchParams.get('display')) <= 20), 'display <= 20');
  ok(urls.every(u => u.searchParams.get('start') === '1'), 'start = 1');
  ok(urls.every(u => u.searchParams.get('sort') !== 'date'), 'sort=date 미사용');
  /* '보통국밥' 이 좋은 품질(tieScore 1에 가까움)이어도 total 5000 에는 못 넘는다 */
  ok(a.rankScore > b.rankScore && (b.rankScore < 220 + 1), 'tieScore 는 total+1 을 넘지 못한다');
}

/* ============================================================
 * ② 변경 후 형태: total=200 상한 동점 — tieScore·rankScore 가 순서를 가른다
 * ============================================================ */
console.log('② 변경 후 형태 (total=200 동점)');
{
  const mixed = [];
  for (let i = 0; i < 10; i++) {
    mixed.push(blogItem(i < 5 ? '중간맛집 후기 ' + i : '동네 맛집 ' + i, i < 5 ? 'm' + i : 'same', i < 5 ? RECENT : OLD, i % 2 ? '내돈내산' : '그냥 저녁'));
  }
  reset({
    blog: [
      ['하단역 인기맛집', { total: 200, items: goodItems('인기맛집') }],
      ['하단역 중간맛집', { total: 200, items: mixed }],
      ['하단역 도배맛집', { total: 200, items: spamItems() }]
    ]
  });
  const { json, h } = await enrich({
    area: '하단역', kind: 'food',
    places: [P('spam', '도배맛집'), P('mid', '중간맛집'), P('good', '인기맛집')]
  });
  eq(h('X-Cache'), 'MISS', 'MISS');
  const by = Object.fromEntries(json.results.map(r => [r.id, r]));
  eq(by.good.total, 200, 'total 200 그대로');
  eq(by.spam.total, 200, 'total 200 그대로');
  eq(by.good.capped, true, 'capped=true');
  ok(by.good.tieScore > by.mid.tieScore && by.mid.tieScore > by.spam.tieScore,
    'tieScore: 인기(' + by.good.tieScore + ') > 중간(' + by.mid.tieScore + ') > 도배(' + by.spam.tieScore + ')');
  ok(by.good.rankScore > by.mid.rankScore && by.mid.rankScore > by.spam.rankScore, 'rankScore 순서: 인기 > 중간 > 도배');
  ok(by.good.rankScore < 201 && by.spam.rankScore >= 200, 'rankScore ∈ [200,201)');
  ok(by.good.meta.uniq > by.spam.meta.uniq, 'meta.uniq(고유 블로거 비율) 좋은 쪽이 높음');
  ok(by.good.meta.recent > by.spam.meta.recent, 'meta.recent(최근 글 비율) 좋은 쪽이 높음');
  ok(by.good.meta.nameHit > by.spam.meta.nameHit, 'meta.nameHit(상호명 일치) 좋은 쪽이 높음');
  ok(by.spam.ad > by.good.ad, '광고 비중 spam > good');
  /* 정렬하면 인기맛집이 맨 위 */
  const sorted = json.results.slice().sort((x, y) => y.rankScore - x.rankScore);
  eq(sorted[0].id, 'good', 'rankScore 정렬 1위 = 인기맛집');
  /* 결과 항목에 새 필드 존재 + 기존 필드 그대로 */
  for (const r of json.results) {
    ok(typeof r.tieScore === 'number' && typeof r.rankScore === 'number' && typeof r.capped === 'boolean' && r.meta, '새 필드 존재: ' + r.id);
  }
}

/* ②-b Gemini 키가 있으면 AI local/ad 가 tieScore 에 반영되고 필드가 유지된다 */
{
  reset({
    blog: [
      ['하단역 술집A', { total: 200, items: goodItems('술집A') }],
      ['하단역 술집B', { total: 200, items: goodItems('술집B') }]
    ],
    gemini: { A: { summary: '안주 맛집', tags: ['골뱅이'], local: 0.9, ad: 0.0 }, B: { summary: '광고 많음', tags: ['호프'], local: 0.1, ad: 0.9 } }
  });
  const envAi = Object.assign({}, ENV, { GEMINI_API_KEY: 'fake-gemini-key' });
  const { json } = await enrich({ area: '하단역', kind: 'food', places: [P('A', '술집A'), P('B', '술집B')] }, envAi);
  eq(json.ai, 'gemini', 'AI 응답 ai=gemini');
  const a = json.results.find(r => r.id === 'A'), b = json.results.find(r => r.id === 'B');
  eq(a.summary, '안주 맛집', 'AI summary 유지');
  ok(a.local === 0.9 && b.ad === 0.9, 'AI local/ad 반영');
  ok(a.tieScore > b.tieScore, 'AI local/ad 가 tieScore 에 반영 (' + a.tieScore + ' > ' + b.tieScore + ')');
  ok(a.rankScore > b.rankScore, 'rankScore 순서');
  ok(calls.some(c => c.kind === 'gemini'), 'Gemini 호출 1회');
}

/* ============================================================
 * ③ 동시 호출에서도 호출 간격이 지켜진다 (20 RPS 아래)
 * ============================================================ */
console.log('③ rate gate 동시 호출 간격');
{
  /* 게이트 단독: 6개를 Promise.all 로 동시에 요청해도 gap(40ms) 이상 간격 */
  const g = T.makeGate(40);
  const ts = [];
  await Promise.all(Array.from({ length: 6 }, () => g.wait().then(() => ts.push(performance.now()))));
  ts.sort((a, b) => a - b);
  let minGap = Infinity;
  for (let i = 1; i < ts.length; i++) minGap = Math.min(minGap, ts[i] - ts[i - 1]);
  ok(minGap >= 35, 'makeGate(40) 동시 6회 최소 간격 ' + minGap.toFixed(1) + 'ms >= 35ms');

  /* Worker 안: 8곳을 Promise.all 로 동시에 enrich → blog fetch 날짜 간격 ≥ MIN_GAP_MS(120)-여유 */
  const blog = [];
  const places = [];
  for (let i = 0; i < 8; i++) {
    blog.push(['하단역 가게' + i, { total: 50 + i, items: goodItems('가게' + i) }]);
    places.push(P('p' + i, '가게' + i));
  }
  reset({ blog });
  const { res, h } = await enrich({ area: '하단역', kind: 'food', places });
  eq(res.status, 200, 'enrich 200');
  eq(h('X-Upstream-Calls'), '8', '8곳 → 블로그 8회');
  const btimes = calls.filter(c => c.kind === 'blog').map(c => c.time).sort((a, b) => a - b);
  let gmin = Infinity;
  for (let i = 1; i < btimes.length; i++) gmin = Math.min(gmin, btimes[i] - btimes[i - 1]);
  ok(gmin >= C.MIN_GAP_MS - 10, '동시 8회 최소 간격 ' + gmin.toFixed(1) + 'ms >= ' + (C.MIN_GAP_MS - 10) + 'ms');
  /* 아무 1초 창에도 8회 이하(≈8.3 RPS) — 한도 20 RPS 아래 */
  let maxIn1s = 0;
  for (let i = 0; i < btimes.length; i++) {
    let cnt = 0;
    for (let j = i; j < btimes.length && btimes[j] - btimes[i] < 1000; j++) cnt++;
    maxIn1s = Math.max(maxIn1s, cnt);
  }
  ok(maxIn1s <= 9, '1초 창 최대 ' + maxIn1s + '회 (<= 9, 20 RPS 아래)');
  /* 블로그 줄 + 이미지 줄 합쳐도 20 RPS 아래인지: 4곳 + includeImage(앞 4곳 이미지) */
  const blog2 = [], img2 = [];
  for (let i = 0; i < 4; i++) {
    blog2.push(['하단역 가게' + i, { total: 50 + i, items: goodItems('가게' + i) }]);
    img2.push(['하단역 가게' + i, { items: [] }]);
  }
  reset({ blog: blog2, img: img2 });
  const r2 = await enrich({ area: '하단역', kind: 'food', includeImage: true, places: places.slice(0, 4) });
  eq(r2.res.status, 200, 'includeImage enrich 200');
  eq(r2.h('X-Upstream-Calls'), '8', '블로그 4 + 이미지 4 = 8회');
  const allt = calls.filter(c => c.kind === 'blog' || c.kind === 'image').map(c => c.time).sort((a, b) => a - b);
  let max1 = 0;
  for (let i = 0; i < allt.length; i++) {
    let cnt = 0;
    for (let j = i; j < allt.length && allt[j] - allt[i] < 1000; j++) cnt++;
    max1 = Math.max(max1, cnt);
  }
  ok(max1 <= 16, '블로그+이미지 합쳐 1초 창 최대 ' + max1 + '회 (<= 16 < 20 RPS)');
  /* 각 줄끼리 최소 간격 */
  for (const kind of ['blog', 'image']) {
    const t2 = calls.filter(c => c.kind === kind).map(c => c.time).sort((a, b) => a - b);
    let mn = Infinity;
    for (let i = 1; i < t2.length; i++) mn = Math.min(mn, t2[i] - t2[i - 1]);
    ok(mn >= C.MIN_GAP_MS - 10, kind + ' 줄 최소 간격 ' + mn.toFixed(1) + 'ms');
  }
}

/* ============================================================
 * ④ 가게(검색어) 단위 캐시 + 묶음 캐시 HIT → NAVER 재호출 0건
 * ============================================================ */
console.log('④ 캐시 HIT 시 재호출 0건');
{
  reset({
    blog: [
      ['하단역 착한분식', { total: 120, items: goodItems('착한분식') }],
      ['하단역 바다횟집', { total: 45, items: goodItems('바다횟집') }],
      ['하단역 산골짜기', { total: 300, items: goodItems('산골짜기') }],
      ['서면 착한분식', { total: 77, items: goodItems('착한분식') }]
    ]
  });
  const first = await enrich({ area: '하단역', kind: 'food', places: [P('1', '착한분식'), P('2', '바다횟집')] });
  eq(first.h('X-Cache'), 'MISS', '1차 MISS');
  eq(first.h('X-Blog-Cache'), '0/2', '1차 0/2');
  eq(first.h('X-Upstream-Calls'), '2', '1차 업스트림 2회');
  eq(calls.length, 2, 'fetch 2회');

  /* 같은 가게(착한분식)가 다른 검색 묶음(구성만 다른 묶음)으로 또 들어와도 검색어 캐시 HIT */
  const second = await enrich({ area: '하단역', kind: 'food', places: [P('1', '착한분식'), P('3', '산골짜기')] });
  eq(second.h('X-Cache'), 'MISS', '2차 묶음은 MISS(새 묶음)');
  eq(second.h('X-Blog-Cache'), '1/2', '2차 가게 캐시 1/2 HIT');
  eq(second.h('X-Upstream-Calls'), '1', '2차 업스트림 1회(산골짜기만)');
  const secondCallQs = calls.slice(2).map(c => c.q);
  ok(secondCallQs.length === 1 && secondCallQs[0] === '하단역 산골짜기', '2차에서 하단역 산골짜기만 호출: ' + JSON.stringify(secondCallQs));

  /* 완전히 같은 묶음 다시 → 묶음 캐시 HIT, 업스트림 0 */
  const before = calls.length;
  const third = await enrich({ area: '하단역', kind: 'food', places: [P('1', '착한분식'), P('3', '산골짜기')] });
  eq(third.h('X-Cache'), 'HIT', '3차 묶음 캐시 HIT');
  eq(third.h('X-Upstream-Calls'), '0', '3차 업스트림 0회');
  eq(calls.length, before, '3차 fetch 추가 0');
  eq(third.json.results.length, 2, '캐시 응답 결과 2곳');
  ok(third.json.results.find(r => r.id === '1').rankScore >= 120, '캐시 응답에도 rankScore 존재');

  /* /blogcount 로 같은 검색어 → 가게 단위 캐시 HIT (업스트림 0) */
  const bc = await blogcount('하단역 산골짜기');
  eq(bc.res.status, 200, 'blogcount 200');
  eq(bc.h('X-Cache'), 'MISS', 'blogcount 묶음은 첫 요청 MISS');
  eq(bc.h('X-Blog-Cache'), '1/1', 'blogcount 가게 캐시 1/1 HIT');
  eq(bc.h('X-Upstream-Calls'), '0', 'blogcount 업스트림 0회');
  eq(calls.length, before, 'blogcount fetch 추가 0');
  eq(bc.json.total, 300, 'blogcount total 300');
  eq(bc.json.q, '하단역 산골짜기', 'blogcount q');
  ok(bc.json.items.length === 10 && typeof bc.json.items[0].title === 'string' && 'link' in bc.json.items[0] && 'bloggername' in bc.json.items[0] && 'postdate' in bc.json.items[0], 'blogcount items 하위 호환');
  ok(bc.json.items.every(it => !('desc' in it)), 'blogcount items 는 기존 네 필드만');
  ok(typeof bc.json.tieScore === 'number' && typeof bc.json.rankScore === 'number' && bc.json.capped === true, 'blogcount 새 필드');

  const bc2 = await blogcount('하단역 산골짜기');
  eq(bc2.h('X-Cache'), 'HIT', 'blogcount 두 번째 HIT');
  eq(bc2.h('X-Upstream-Calls'), '0', 'blogcount 두 번째 업스트림 0');
  eq(calls.length, before, 'blogcount 두 번째 fetch 0');

  /* 같은 가게라도 동네 접두어가 다르면 검색어가 달라 새로 한 번 부른다(동네별 결과가 달라서) */
  const other = await enrich({ area: '서면', kind: 'food', places: [P('1', '착한분식')] });
  eq(other.h('X-Upstream-Calls'), '1', '서면 착한분식은 다른 검색어 → 1회 호출');
  eq(other.json.results[0].total, 77, '서면 기준 결과 77');
}

/* ④-b coreName 재조회: 결과 적으면 핵심 상호로 한 번 더, 두 검색어 모두 캐시에 남는다 */
console.log('④-b coreName 재조회 + 캐시');
{
  reset({
    blog: [
      ['하단역 킹콩부대찌개 하단아트몰링점', { total: 1, items: [] }],
      ['하단역 킹콩부대찌개', { total: 150, items: goodItems('킹콩부대찌개') }],
      ['하단역 새가게', { total: 30, items: goodItems('새가게') }]
    ]
  });
  const name = '킹콩부대찌개 하단아트몰링점';
  const a = await enrich({ area: '하단역', kind: 'food', places: [P('k', name)] });
  eq(a.h('X-Upstream-Calls'), '2', '지점명 검색 + 핵심 상호 재검색 = 2회');
  eq(a.json.results[0].total, 150, '재검색 결과(150)가 채택');
  eq(a.json.results[0].capped, false, '150 < 200 → capped=false');
  ok(a.json.results[0].rankScore < 151, 'rankScore ∈ [150,151)');

  /* 같은 동네 다른 묶음에 같은 가게가 또 들어오면 두 검색어 모두 캐시 HIT */
  const b = await enrich({ area: '하단역', kind: 'food', places: [P('k', name), P('n', '새가게')] });
  eq(b.h('X-Upstream-Calls'), '1', '같은 가게 재등장 시 새가게 1회만');
  eq(b.h('X-Blog-Cache'), '2/3', '가게 캐시 2/3 HIT (지점명·핵심 상호)');
  eq(b.json.results.find(r => r.id === 'k').total, 150, '캐시에서도 150');
}

/* ============================================================
 * ⑤ 429: 재시도 없음 · 잠시 멈춤 · 실패는 캐시하지 않음
 * ============================================================ */
console.log('⑤ 429 처리');
{
  reset({ blog: [['하단역 막힌가게', { status: 429 }]] });
  const a = await enrich({ area: '하단역', kind: 'food', places: [P('x', '막힌가게')] });
  eq(a.res.status, 502, '전부 실패 시 502');
  eq(a.json.error, 'upstream_failed', '에러 코드 유지');
  eq(calls.length, 1, '429 뒤 재시도 없음(1회)');
  /* 잠시 멈춤: 바로 다음 호출은 GAP_PAUSE_MS(3초) 뒤에 나간다 */
  blogDb.set('하단역 다른가게', { total: 10, items: goodItems('다른가게') });
  const t0 = performance.now();
  const b = await enrich({ area: '하단역', kind: 'food', places: [P('y', '다른가게')] });
  const dt = performance.now() - t0;
  eq(b.res.status, 200, '다음 요청은 정상');
  ok(dt >= C.GAP_PAUSE_MS - 150, '429 뒤 ' + Math.round(dt) + 'ms 쉬었다(>= ~3000ms)');
  eq(calls.length, 2, '총 2회 호출');
  /* 실패한 가게는 캐시되지 않아 다음에 다시 시도된다 */
  reset({ blog: [['하단역 막힌가게', { total: 7, items: goodItems('막힌가게') }]] });
  const c = await enrich({ area: '하단역', kind: 'food', places: [P('x', '막힌가게')] });
  eq(c.res.status, 200, '캐시 안 된 실패 가게는 다시 요청 가능');
  eq(c.json.results[0].total, 7, 'total 7');
}

/* ============================================================
 * ⑥ CORS · health · 입력 검증 · 이미지
 * ============================================================ */
console.log('⑥ CORS·health·검증·이미지');
{
  for (const o of ['https://localhost', 'capacitor://localhost', 'https://bnm1347-hue.github.io', 'http://localhost:5173']) {
    const res = await worker.fetch(mkReq('/health', { origin: o }), ENV);
    eq(res.headers.get('Access-Control-Allow-Origin'), o, 'CORS 허용 ' + o);
    eq(res.status, 200, 'health 200');
    ok((res.headers.get('Access-Control-Expose-Headers') || '').includes('X-Cache'), 'Expose-Headers 에 X-Cache');
    const h = await res.json();
    ok(h.ok === true && 'ai' in h && 'model' in h, 'health 기존 필드');
    ok(h.cacheTtl === C.CACHE_TTL && h.enrichTtl === C.ENRICH_TTL && h.cap === 200 && h.blogDisplay <= 20, 'health 설정값 노출');
  }
  const bad = await worker.fetch(mkReq('/health', { origin: 'https://evil.example' }), ENV);
  eq(bad.headers.get('Access-Control-Allow-Origin'), null, '허용 안 된 출처에는 ACAO 없음');
  const pre = await worker.fetch(mkReq('/places-enrich', { method: 'OPTIONS', origin: 'https://localhost' }), ENV);
  eq(pre.status, 204, 'OPTIONS 204');
  eq(pre.headers.get('Access-Control-Allow-Origin'), 'https://localhost', 'OPTIONS ACAO');
  eq((await blogcount('')).res.status, 400, '빈 q → 400');
  eq((await blogcount('가'.repeat(61))).res.status, 400, 'q 60자 초과 → 400');
  eq((await enrich({ area: '하단역', places: [] })).res.status, 400, '빈 places → 400');

  /* 이미지: includeImage → img URL 선택 + X-Img-Cache + 하위 호환(includeImage 없으면 img/imgs 없음) */
  const imgUrl1 = 'https://ldb-phinf.pstatic.net/20250101_1/abc.jpg';
  reset({
    blog: [['하단역 킹콩', { total: 88, items: goodItems('킹콩') }]],
    img: [['하단역 킹콩', { items: [
      { title: '뉴스 기사', link: 'https://n.news.naver.com/x', thumbnail: 'https://imgnews.naver.net/x.jpg', sizewidth: '800', sizeheight: '600' },
      { title: '킹콩 부대찌개 매장', link: imgUrl1, thumbnail: imgUrl1, sizewidth: '800', sizeheight: '600' }
    ] }]]
  });
  const withImg = await enrich({ area: '하단역', kind: 'food', includeImage: true, places: [P('1', '킹콩')] });
  eq(withImg.json.results[0].img, imgUrl1, '이미지 URL 선택(플레이스 사진)');
  eq(withImg.json.imgs, 1, 'imgs=1');
  eq(withImg.h('X-Img-Cache'), '0/1', '이미지 캐시 0/1');
  ok(new URL(calls.find(c => c.kind === 'image').url).searchParams.get('display') === '20', 'image display=20');
  /* 같은 이미지 검색어가 다른 묶음(다른 kind 키라 묶음은 MISS)에 또 들어와도 이미지 캐시 HIT */
  const withoutImg = await enrich({ area: '하단역', kind: 'food', includeImage: true, places: [P('1', '킹콩'), P('2', '다른집')] });
  eq(withoutImg.h('X-Img-Cache'), '1/2', '이미지 캐시 1/2 HIT (킹콩은 캐시, 다른집은 새 조회)');
  ok(calls.filter(c => c.kind === 'image').length === 2, '이미지 새 호출은 다른집 1회뿐 (킹콩 추가 호출 0)');
  /* includeImage 없이 호출하면 응답에 img·imgs 가 없고 이미지 검색도 없다 */
  reset({ blog: [['하단역 킹콩', { total: 88, items: goodItems('킹콩') }]] });
  const plain = await enrich({ area: '하단역', kind: 'food', places: [P('1', '킹콩')] });
  ok(!('imgs' in plain.json) && !('img' in plain.json.results[0]), 'includeImage 없으면 예전과 같은 모양');
  ok(!calls.some(c => c.kind === 'image'), '이미지 검색 호출 없음');
}

/* ============================================================
 * ⑦ 클라이언트 순위 함수 (vm 으로 실제 파일에서 뽑아 검증)
 * ============================================================ */
console.log('⑦ 앱 순위 함수');
{
  const appJs = fs.readFileSync(path.join(ROOT, 'assets/mwota-app.js'), 'utf8');
  const mScore = appJs.match(/function blogScore\(it\) \{[\s\S]*?\n  \}\n/);
  const mRank = appJs.match(/function blogRank\(items\) \{[\s\S]*?\n  \}\n/);
  ok(!!mScore && !!mRank, 'mwota-app.js 에서 blogScore·blogRank 추출');
  const ctx1 = { BLOG_MIN: 3, FOOD_MAX: 15, Math, isFinite };
  vm.createContext(ctx1);
  vm.runInContext(mScore[0] + '\n' + mRank[0], ctx1);
  const sGood = { id: 'g', blogs: 200, local: 0.5, ad: 0.1, tieScore: 0.9, rankScore: 200.9, m: 800 };
  const sBad = { id: 'b', blogs: 200, local: 0.5, ad: 0.1, tieScore: 0.2, rankScore: 200.2, m: 300 };
  ok(ctx1.blogScore(sGood) > ctx1.blogScore(sBad), 'total 200 동점: tieScore 높은 쪽 점수 높음');
  const sOld = { id: 'o', blogs: 200, local: 0.5, ad: 0.1, m: 900 };   // 예전 캐시(tieScore 없음)
  near(ctx1.blogScore(sOld), 200 * 0.9 * 0.96, 0.001, 'tieScore 없는 옛 항목은 기존 공식 그대로');
  const sSmall = { id: 's', blogs: 140, local: 0.8, ad: 0, tieScore: 1, rankScore: 140.999, m: 200 };
  const sCap = { id: 'c', blogs: 200, local: 0.5, ad: 0, tieScore: 0, rankScore: 200, m: 1500 };
  ok(ctx1.blogScore(sCap) > ctx1.blogScore(sSmall), 'total 대분류 유지: 200(품질 0) > 150(품질 1)');
  const ranked = ctx1.blogRank([
    { id: 'a', blogs: 200, local: 0.5, ad: 0.1, tieScore: 0.2, rankScore: 200.2, m: 300 },
    { id: 'b', blogs: 200, local: 0.5, ad: 0.1, tieScore: 0.9, rankScore: 200.9, m: 800 },
    { id: 'c', blogs: 12, local: 0.5, ad: 0.1, tieScore: 0.5, rankScore: 12.5, m: 100 },
    { id: 'u', blogs: null, m: 400 }
  ]);
  eq(ranked[0].id, 'b', 'blogRank 1위 = tieScore 높은 200 가게');
  eq(ranked[1].id, 'a', 'blogRank 2위 = 나머지 200 가게');
  eq(ranked[2].id, 'c', 'blogRank 3위 = 소규모');
  /* tieScore·rankScore 없는 옛 저장값도 그대로 순위가 나온다 */
  const legacy = ctx1.blogRank([
    { id: 'x', blogs: 5000, local: 0.5, ad: 0, m: 100 },
    { id: 'y', blogs: 220, local: 0.5, ad: 0, m: 50 }
  ]);
  eq(legacy[0].id, 'x', '옛 캐시(필드 없음)도 total 큰 쪽이 1위');
  eq(legacy.length, 2, '옛 캐시 순위 2곳');

  /* 어디서볼까 popularScore */
  const eo = fs.readFileSync(path.join(ROOT, 'eodiseobolkka/app.html'), 'utf8');
  const mPop = eo.match(/function popularScore\(p, lo, hi\) \{[\s\S]*?\n  \}\n/);
  ok(!!mPop, 'eodiseobolkka/app.html 에서 popularScore 추출');
  const ctx2 = { Math };
  vm.createContext(ctx2);
  vm.runInContext(mPop[0], ctx2);
  const items = [
    { id: 'low', blog: 200, tieScore: 0.2, distance: 500, rel: 3 },
    { id: 'high', blog: 200, tieScore: 0.9, distance: 500, rel: 3 },
    { id: 'small', blog: 20, tieScore: 0.9, distance: 300, rel: 5 }
  ];
  let lo = Infinity, hi = -Infinity;
  for (const p of items) { const lg = Math.log10(p.blog + p.tieScore + 1); lo = Math.min(lo, lg); hi = Math.max(hi, lg); }
  for (const p of items) p.score = ctx2.popularScore(p, lo, hi);
  const sorted = items.slice().sort((a, b) => b.score - a.score);
  eq(sorted[0].id, 'high', 'popularScore: 200 동점이면 tieScore 높은 쪽이 위');
  ok(sorted.indexOf(items.find(p => p.id === 'low')) < sorted.indexOf(items.find(p => p.id === 'small')),
    'popularScore: 200(품질 낮음) > 20 가게');
  ok(ctx2.popularScore({ blog: 200, tieScore: null, distance: 0, rel: 0 }, 0, 1) > 0, 'tieScore 없는 항목도 유한값');
}

/* ---------- 결과 ---------- */
console.log('\n결과: ' + pass + ' 통과, ' + fail + ' 실패');
if (fail) { console.log('실패 목록:\n - ' + failures.join('\n - ')); process.exit(1); }
