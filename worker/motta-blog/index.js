/* 뭐타 — 네이버 블로그 중계 + 가게 한 줄 요약 (Cloudflare Worker)
 *
 * GET  /blogcount?q=<검색어>
 *   → { q, total, items:[{title, link, bloggername, postdate}],
 *       capped, tieScore, rankScore }                          (기존 필드 그대로, 뒤 3개는 추가)
 *
 * POST /places-enrich   body: { area:"하단역", kind:"food"|"cafe",
 *                               places:[{ id, name, cat, dist }] }  (최대 20곳)
 *   → { area, kind, ai:"gemini"|"snippet", model?, imgs?, results:[
 *         { id, total, summary, tags:[], local:0~1, ad:0~1, src:"ai"|"snippet",
 *           capped, tieScore, rankScore, meta:{ uniq, recent, nameHit } } ] }
 *
 *   선택 파라미터 includeImage:true 를 넣으면(앞 10곳만) 네이버 이미지 검색
 *   (NAVER Search Image API)으로 가게 사진 썸네일 1장을 골라 results[].img 에
 *   HTTPS URL 로 함께 준다. 넣지 않으면 응답 스키마·동작이 예전과 완전히 같다
 *   (「뭐타」 호출은 includeImage 를 보내지 않으므로 영향 없음).
 *   사진을 못 고르면 img 필드 자체가 없고, 앱은 카테고리 아이콘으로 떨어진다.
 *   한 요청으로 가게마다 네이버 블로그 검색(display=10)을 돌려
 *   ① 전체 건수 ② 제목·요약 스니펫 ③ 스니펫 기반 폴백 요약을 만들고,
 *   GEMINI_API_KEY가 있으면 15곳을 JSON 배열 1회 호출로 요약·광고/로컬 점수까지 받는다.
 *   키가 없거나 한도·오류면 조용히 스니펫 요약으로 떨어진다(에러 아님).
 *
 * GET  /health → { ok, ai:true|false, model, ... }   (키가 들어갔는지·캐시 설정 확인용)
 *
 * 네이버 검색 API(블로그)는 브라우저에서 직접 부를 수 없다(CORS 헤더 없음, OPTIONS 404).
 * 그래서 키를 여기(Worker secret)에만 두고 서버에서 대신 부른다.
 * 키는 코드에 없다: NAVER_HUB_CLIENT_ID / NAVER_HUB_CLIENT_SECRET / GEMINI_API_KEY (wrangler secret)
 *
 * - 허용 출처: ALLOW_ORIGIN (기본 https://bnm1347-hue.github.io) + http://localhost
 *   + 앱 웹뷰 출처 https://localhost (안드로이드 Capacitor androidScheme: "https")
 *   + 앱 웹뷰 출처 capacitor://localhost (iOS Capacitor)
 *
 * ■ 2027-01-25 NAVER API HUB 검색 API 변경 대응
 *   일 호출 한도 25,000 → 5,000건 · 초당 50 → 20건 · display 최대 20 · start 최대 181 ·
 *   sort=date 미제공 · total 최대 200 반환.
 *   - 모든 호출은 display<=20, start=1, sort=sim 만 쓴다(sort=date 없음).
 *   - 한도 보호(0원 추가 비용):
 *       ① /blogcount 7일 캐시, /places-enrich 묶음 3일 캐시 (Cache API)
 *       ② 가게(검색어) 단위 캐시를 naverBlog·naverImage 안에 둔다 —
 *          같은 가게가 다른 역 반경·다른 검색 묶음·「뭐타」와 「어디서볼까」로 다시 들어와도
 *          NAVER 를 다시 부르지 않는다(7일).
 *       ③ 블로그 줄·이미지 줄 각각 초당 약 8회 간격(합쳐도 20 RPS 아래). 429 를 받으면 3초 쉰다.
 *   - total 상한 200 동점 문제:
 *       total 필드의 의미는 그대로 두고(하위 호환), 응답에 무료 메타 신호로 만든
 *       tieScore(0~1)와 rankScore(= total + tieScore×0.999, 항상 [total, total+1))를 함께 준다.
 *       capped = (total >= 200). rankScore 는 total 이 큰 가게가 항상 앞서고(대분류 유지),
 *       total 이 같을 때만 고유 블로거 수·최근 글 비율·상호명 일치·local/ad 로 순서를 가른다.
 *   - 응답 헤더 X-Cache(HIT|MISS)·X-Upstream-Calls·X-Blog-Cache·X-Img-Cache 로
 *     이번 요청이 NAVER 를 실제로 몇 번 불렀는지 볼 수 있다.
 */

const NAVER_URL = 'https://naverapihub.apigw.ntruss.com/search/v1/blog';
const NAVER_IMAGE_URL = 'https://naverapihub.apigw.ntruss.com/search/v1/image';
const CACHE_TTL = 7 * 24 * 60 * 60;      // /blogcount 캐시(초) — 7일 (건수는 거의 변하지 않음, 일 5,000건 한도 보호)
const ENRICH_TTL = 3 * 24 * 60 * 60;     // /places-enrich 묶음 캐시(초) — 3일 (요약·사진은 7일보다 조금 자주 새로)
const QUERY_TTL = 7 * 24 * 60 * 60;      // 가게(검색어) 단위 캐시(초) — 7일 (어느 묶음·어느 앱으로 들어와도 공유)
const MIN_GAP_MS = 120;                  // 줄마다 최소 120ms(=초당 약 8회). 블로그 줄+이미지 줄 합쳐도 20 RPS 아래
const GAP_PAUSE_MS = 3000;               // 429 를 받으면 이만큼 쉬었다가 다음 호출
const FETCH_TIMEOUT_MS = 8000;           // 업스트림 한 요청이 응답을 안 주면 놓아 준다
const MAX_TOTAL_CAP = 200;               // 2027-01-25 이후 NAVER total 상한
const MAX_Q_LEN = 60;
const MAX_PLACES = 20;
const ENRICH_VER = 3;                    // 요약·메타 규칙을 바꾸면 올린다(묶음 캐시 키에 들어감)
const QUERY_VER = 1;                     // 가게 단위 캐시 모양을 바꾸면 올린다
const BLOG_DISPLAY = 10;                 // 1회 호출로 받는 블로그 결과 수(최대 20, 추가 호출 0건)
const SNIPPETS = 5;                      // Gemini 프롬프트에 넣는 스니펫 수(기존 그대로 5)
const RECENT_DAYS = 180;                 // '최근 글' 판정 기준(일)
/* 2026-12 기준 Gemini API 모델 — 새 모델부터, 모델 ID가 없으면(400/404) 다음으로 넘어간다 */
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
const GEMINI_MAX_TOK = 4096;
const IMG_DISPLAY = 20;                  // 가게 하나에 받는 이미지 후보 수(최대 20)
const IMG_FILTER = 'all';                // medium 은 가게 사진(플레이스·블로그)을 대부분 걸러 버림 — all 로 받고 아래에서 추림
const IMG_VER = 3;                       // 사진 고르는 규칙을 바꾸면 올린다(includeImage 응답 캐시 키에 들어감)
const IMG_MAX_PLACES = 10;               // includeImage 일 때 이미지를 찾을 앞쪽 가게 수

/* ---------- 호출 간격 게이트 ----------
 * 예약 시각(next)을 동기로 먼저 잡아 두므로, Promise.all 로 동시에 10~20개를 띄워도
 * 실제 fetch 는 gapMs 이상 떨어져 나간다(경쟁 조건 없음).
 * 429 를 받으면 pause() 로 잠시 멈추고, 이미 잠들어 있던 호출도 깨어난 뒤 다시 확인한다. */
function makeGate(gapMs) {
  let next = 0;
  let pauseUntil = 0;
  return {
    async wait() {
      for (;;) {
        const t = Date.now();
        const at = Math.max(t, next, pauseUntil);
        next = at + gapMs;
        const sleep = at - t;
        if (sleep <= 0) return;
        await new Promise(r => setTimeout(r, sleep));
        if (Date.now() >= pauseUntil) return;
      }
    },
    pause(ms) { pauseUntil = Math.max(pauseUntil, Date.now() + ms); },
    reset() { next = 0; pauseUntil = 0; }
  };
}
const blogGate = makeGate(MIN_GAP_MS);
const imgGate = makeGate(MIN_GAP_MS);

function corsHeaders(origin, allow) {
  const ok = origin && (
    origin === allow ||
    /^http:\/\/localhost(:\d+)?$/.test(origin) ||
    /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin) ||
    /^https:\/\/localhost(:\d+)?$/.test(origin) ||   /* 안드로이드 앱 웹뷰 (Capacitor androidScheme: "https") */
    /^capacitor:\/\/localhost$/.test(origin)         /* iOS 앱 웹뷰 (Capacitor) */
  );
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Content-Type',
    'Access-Control-Expose-Headers': 'X-Cache, X-Upstream-Calls, X-Blog-Cache, X-Img-Cache',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
  if (ok) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

function json(obj, status, origin, allow, extra) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }, corsHeaders(origin, allow), extra || {})
  });
}

function clean(s) {
  return String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------- Cache API 도우미 ---------- */
function cacheOf() {
  try {
    return (typeof caches !== 'undefined' && caches && caches.default) ? caches.default : null;
  } catch (e) { return null; }
}

async function cacheGetJson(cache, keyUrl) {
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(keyUrl, { method: 'GET' }));
    if (!hit) return null;
    return await hit.json();
  } catch (e) { return null; }
}

async function cachePutJson(cache, keyUrl, obj, ttl) {
  if (!cache) return;
  try {
    const stored = new Response(JSON.stringify(obj), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=' + ttl
      }
    });
    await cache.put(new Request(keyUrl, { method: 'GET' }), stored);
  } catch (e) { /* 캐시 실패는 무시 */ }
}

function timeoutSignal() {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(FETCH_TIMEOUT_MS);
    }
  } catch (e) {}
  return undefined;
}

/* 지점 이름을 걷어낸 핵심 상호 — '킹콩부대찌개 하단아트몰링점' → '킹콩부대찌개'.
 * 지점까지 붙여 검색하면 글이 거의 없어서, 결과가 적을 때 한 번 더 넓게 찾는다. */
function coreName(n) {
  const t = String(n || '').replace(/\([^)]*\)/g, ' ').trim();
  const keep = [];
  for (const p of t.split(/\s+/)) {
    if (!p) continue;
    if (/아트몰링|백화점|프라자|타워|스퀘어|직영|가맹|본점|지점|호점|역점/.test(p)) continue;
    if (/(점|몰)$/.test(p)) continue;
    keep.push(p);
  }
  const c = keep.join(' ').trim();
  return (c && c !== t) ? c : '';
}

/* ---------- 무료 메타 신호 (추가 호출 0건, 이미 받은 상위 10개 + total 만 사용) ---------- */
function normText(s) {
  return String(s || '').toLowerCase().replace(/[\s()\[\]{}'".,·…~\/\\|:;+*=#@^&%$`_-]/g, '');
}

function parsePostDate(v) {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(v || '').trim());
  if (!m) return 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}

const round3 = (v) => Math.round(v * 1000) / 1000;

/* 결과 상위 n개에서 뽑는 비율 3가지 — 모두 0~1, 표본이 없으면 중립값 0.5 */
function metaOf(name, items, total, now) {
  const list = Array.isArray(items) ? items : [];
  const n = list.length;
  const capped = typeof total === 'number' && total >= MAX_TOTAL_CAP;
  const core = normText(coreName(name) || name);
  const full = normText(name);
  let uniq = 0, recent = 0, hit = 0;
  if (n) {
    const seenName = new Set();
    const cutoff = (now || Date.now()) - RECENT_DAYS * 24 * 60 * 60 * 1000;
    for (const it of list) {
      const bn = normText(it && it.bloggername);
      if (bn) seenName.add(bn);
      const d = parsePostDate(it && it.postdate);
      if (d && d >= cutoff) recent++;
      const tn = normText(it && it.title);
      if (core.length >= 2 && (tn.indexOf(core) >= 0 || (full.length >= 2 && tn.indexOf(full) >= 0))) hit++;
    }
    uniq = seenName.size / n;
    recent = recent / n;
    hit = hit / n;
  } else {
    uniq = 0.5; recent = 0.5; hit = 0.5;
  }
  return {
    capped: capped,
    uniqRate: round3(uniq),
    recentRate: round3(recent),
    nameHit: round3(hit)
  };
}

/* total 이 같을 때 순서를 가르는 0~1 점수 —
 * 고유 블로거(중복 도배 방지) 0.30 · 최근 180일 글 0.20 · 상호명 일치 0.20 · local 0.18 · 비광고 0.12 */
function tieScoreOf(meta, local, ad) {
  const m = meta || { uniqRate: 0.5, recentRate: 0.5, nameHit: 0.5 };
  const lo = clamp01(local, 0.5);
  const a = clamp01(ad, 0);
  const v = 0.30 * m.uniqRate + 0.20 * m.recentRate + 0.20 * m.nameHit + 0.18 * lo + 0.12 * (1 - a);
  return round3(Math.max(0, Math.min(1, v)));
}

/* rankScore = total + tieScore×0.999 → 항상 [total, total+1).
 * total 이 1이라도 큰 가게가 언제나 앞서고(대분류 유지), total 동점일 때만 tieScore 가 순서를 가른다. */
function rankScoreOf(total, tieScore) {
  const t = typeof total === 'number' && isFinite(total) ? total : 0;
  const ts = typeof tieScore === 'number' && isFinite(tieScore) ? Math.max(0, Math.min(1, tieScore)) : 0;
  return round3(t + ts * 0.999);
}

/* ---------- 네이버 블로그 검색 한 번 (가게=검색어 단위 Cache API 캐시 포함) ---------- */
function blogQueryKey(q) {
  return 'https://motta-blog.internal/qblog?v=' + QUERY_VER + '&q=' + encodeURIComponent(String(q).toLowerCase().replace(/\s+/g, ' ').trim());
}

async function naverBlog(env, q) {
  const cache = cacheOf();
  const keyUrl = blogQueryKey(q);
  const hit = await cacheGetJson(cache, keyUrl);
  if (hit && typeof hit.total === 'number' && Array.isArray(hit.items)) {
    return { ok: true, total: hit.total, items: hit.items, cached: true };
  }

  /* sort=sim 만 쓴다(sort=date 없음), start=1, display<=20 */
  const target = NAVER_URL
    + '?query=' + encodeURIComponent(q)
    + '&display=' + BLOG_DISPLAY + '&start=1&sort=sim&format=json';
  let res;
  try {
    await blogGate.wait();
    res = await fetch(target, {
      headers: {
        'X-NCP-APIGW-API-KEY-ID': env.NAVER_HUB_CLIENT_ID,
        'X-NCP-APIGW-API-KEY': env.NAVER_HUB_CLIENT_SECRET
      },
      signal: timeoutSignal()
    });
  } catch (e) {
    return { ok: false, error: 'upstream_failed', cached: false };
  }
  if (!res.ok) {
    if (res.status === 429) blogGate.pause(GAP_PAUSE_MS);   /* 재시도하지 않고 잠시 쉰다 */
    return { ok: false, error: 'upstream_status_' + res.status, cached: false };
  }
  let j;
  try { j = await res.json(); } catch (e) { return { ok: false, error: 'bad_json', cached: false }; }
  if (!j || typeof j.total !== 'number') return { ok: false, error: 'no_total', cached: false };
  const items = (Array.isArray(j.items) ? j.items : []).slice(0, BLOG_DISPLAY).map(it => ({
    title: clean(it.title),
    desc: clean(it.description),
    link: String(it.link || ''),
    bloggername: clean(it.bloggername),
    postdate: String(it.postdate || '')
  }));
  const out = { total: j.total, items: items };
  await cachePutJson(cache, keyUrl, out, QUERY_TTL);
  return { ok: true, total: j.total, items: items, cached: false };
}

/* ---------- 네이버 이미지 검색 한 번 (가게=검색어 단위 캐시 포함) ---------- */
function imgQueryKey(q) {
  return 'https://motta-blog.internal/qimg?v=' + QUERY_VER + '&q=' + encodeURIComponent(String(q).toLowerCase().replace(/\s+/g, ' ').trim());
}

async function naverImage(env, q) {
  const cache = cacheOf();
  const keyUrl = imgQueryKey(q);
  const hit = await cacheGetJson(cache, keyUrl);
  if (hit && Array.isArray(hit.items)) return { ok: true, items: hit.items, cached: true };

  const target = NAVER_IMAGE_URL
    + '?query=' + encodeURIComponent(q)
    + '&display=' + IMG_DISPLAY + '&start=1&sort=sim&filter=' + IMG_FILTER;
  let res;
  try {
    await imgGate.wait();
    res = await fetch(target, {
      headers: {
        'X-NCP-APIGW-API-KEY-ID': env.NAVER_HUB_CLIENT_ID,
        'X-NCP-APIGW-API-KEY': env.NAVER_HUB_CLIENT_SECRET
      },
      signal: timeoutSignal()
    });
  } catch (e) {
    return { ok: false, error: 'img_network', cached: false };
  }
  if (!res.ok) {
    if (res.status === 429) imgGate.pause(GAP_PAUSE_MS);
    return { ok: false, error: 'img_status_' + res.status, cached: false };
  }
  let j;
  try { j = await res.json(); } catch (e) { return { ok: false, error: 'img_bad_json', cached: false }; }
  /* pickImage 가 쓰는 필드만 남겨 캐시를 작게 유지한다 */
  const items = (Array.isArray(j && j.items) ? j.items : []).slice(0, IMG_DISPLAY).map(it => ({
    title: it && it.title,
    link: it && it.link,
    thumbnail: it && it.thumbnail,
    sizewidth: it && it.sizewidth,
    sizeheight: it && it.sizeheight
  }));
  await cachePutJson(cache, keyUrl, { items: items }, QUERY_TTL);
  return { ok: true, items: items, cached: false };
}

/* ---------- 이미지 후보에서 '가게 사진' 한 장 고르기 ----------
 * 네이버 이미지 검색은 상호를 넣어도 뉴스·쇼핑·광고 이미지가 섞인다.
 *   ① 기사·쇼핑·위키 같은 출처는 버리고
 *   ② 상호 핵심 이름이 제목에 든 것만 남긴 뒤
 *   ③ 네이버 플레이스 사진(ldb-phinf·pup-post-phinf)을 가장 높게,
 *      블로그 사진을 그다음으로 쳐서 1장을 고른다. 못 고르면 null. */
const IMG_BLOCK_HOST = /(^|\.)(imgnews\.naver\.net|namu\.wiki|dmitory\.com|coupangcdn\.com|tripadvisor\.[a-z.]+|agoda\.com|booking\.com|yanolja\.com|phinf\.naver\.net)$/i;
const IMG_AD_TITLE = /분양|모집|채용|구인|출시|콜라보|협찬|광고|이벤트|보도|계약|특가|할인|쿠폰|세일|판매|당첨|공지|리뉴얼|전단/;

function imgHost(u) {
  try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ''; }
}

function normForMatch(s) {
  return String(s || '').toLowerCase().replace(/[\s()\[\]{}'".,·…~\/\\|:;+*=#@^&%$`_-]/g, '');
}

function pickImage(name, area, items) {
  const fullName = normForMatch(name);
  const core = normForMatch(coreName(name) || name);
  if (!core || core.length < 2) return null;
  const areaN = normForMatch(String(area || '').replace(/역$/, ''));
  let best = null;
  for (const it of items) {
    const link = String((it && it.link) || '');
    const thumb = String((it && it.thumbnail) || '');
    if (!/^https:\/\//i.test(link) || !/^https:\/\//i.test(thumb)) continue;
    const host = imgHost(link);
    if (!host || IMG_BLOCK_HOST.test(host)) continue;
    const title = clean(it.title);
    if (IMG_AD_TITLE.test(title)) continue;
    const tn = normForMatch(title);
    if (tn.indexOf(core) < 0 && tn.indexOf(fullName) < 0) continue;
    /* 네이버 플레이스 사진이나 네이버 블로그 사진만 쓴다 —
     * 쇼핑몰·여행사·맛집목록 사이트 사진은 다른 가게 사진이 섞이기 쉬워 버린다. */
    const isPlace = /(^|\.)(ldb-phinf|pup-post-phinf)\.pstatic\.net$/i.test(host);
    const isBlog = /(^|\.)(blogfiles\.naver\.net|postfiles\.pstatic\.net)$/i.test(host);
    if (!isPlace && !isBlog) continue;
    const w = parseInt(it.sizewidth, 10) || 0;
    const h = parseInt(it.sizeheight, 10) || 0;
    if (w && h) {
      if (w < 140 || h < 140) continue;                 /* 아이콘·로고 */
      if (w / h > 2.2 || h / w > 2.2) continue;         /* 배너·전단 */
    }
    let score = 0;
    if (/(^|\.)ldb-phinf\.pstatic\.net$/i.test(host)) score += 100;        /* 네이버 플레이스 매장·메뉴 사진 */
    else if (/(^|\.)pup-post-phinf\.pstatic\.net$/i.test(host)) score += 80;  /* 플레이스에 올린 손님 사진 */
    else score += 40;                                                      /* 블로그 후기 사진 */
    if (areaN.length >= 2 && tn.indexOf(areaN) >= 0) score += 25;  /* 같은 동네 사진 우선 */
    if (tn.indexOf(core) >= 0) score += 10;
    if (fullName !== core && tn.indexOf(fullName) >= 0) score += 10;  /* 지점까지 같은 사진 */
    if (!best || score > best.score) best = { score: score, url: thumb };
  }
  return best ? best.url : null;
}

/* ---------- 스니펫 폴백: 자주 나온 낱말로 대표 키워드 ---------- */
const STOP = new Set(('맛집 카페 식당 부산 서울 대구 인천 광주 대전 울산 제주 근처 주변 추천 후기 리뷰 방문 오늘 어제 이번 우리 여기 저기 정말 진짜 너무 완전 매우 아주 많이 조금 그냥 그리고 하지만 그래서 있는 있었 있는데 합니다 했어요 합니다 했다 갔다 왔다 먹고 먹는 사먹 점심 저녁 아침 메뉴 가격 영업 시간 위치 주차 예약 포장 배달 정보 블로그 스토리 일상 기록 여행 나들이 데이트 모임 소개 인기 유명 맛있는 맛있게 맛나 분위기 가게 집 곳 곳곳 리스트 총정리 정리 추천해요 다녀왔어요 다녀온 후기입니다 내돈내산 협찬 체험단 제공').split(' '));
const AD_WORDS = ['체험단', '협찬', '제공받', '제공을', '원고료', '소정의', '업체로부터', '무상으로', '서포터즈', '리뷰어', '캠페인', '광고', '이벤트 참여', '모집'];
const LOCAL_WORDS = ['내돈내산', '재방문', '단골', '현지인', '줄서', '웨이팅', '오래된', '노포', '숨은', '아는 맛'];

/* 대표 키워드는 '음식 이름'과 몇 가지 특징 낱말로만 고른다 —
 * 블로그 제목에는 '영업시간'·'주소'·'하단' 같은 말이 같이 나와서, 그걸 그대로 쓰면 카드가 지저분해진다. */
const DISH = ['국밥', '순대', '곰탕', '설렁탕', '해장국', '감자탕', '찌개', '순두부', '칼국수', '국수', '냉면', '막국수',
  '비빔밥', '덮밥', '볶음밥', '초밥', '사시미', '돈가스', '라멘', '우동', '소바', '파스타', '스테이크', '피자', '치킨',
  '떡볶이', '김밥', '분식', '만두', '족발', '보쌈', '삼겹살', '곱창', '막창', '닭갈비', '쭈꾸미', '낙지', '해물', '조개',
  '마라탕', '양꼬치', '쌀국수', '팟타이', '카레', '브런치', '샌드위치', '베이글', '토스트', '샐러드', '케이크', '마카롱',
  '도넛', '와플', '빵', '베이커리', '빵집', '스콘', '크로플', '아이스크림', '빙수', '젤라또', '라떼', '아메리카노', '커피',
  '에스프레소', '핸드드립', '로스터리', '디저트', '소금빵', '약과', '떡', '밀면', '콩나물', '갈비', '불고기', '백반', '정식'];
const DESC_OK = ['가성비', '웨이팅', '노포', '단골', '재방문', '내돈내산', '오션뷰', '루프탑', '데이트', '혼밥', '포장', '주차', '조용', '뷰맛집', '한적'];

DISH.sort((a, b) => b.length - a.length);   /* 긴 이름 먼저 — '베이커리'가 '빵'보다 먼저 잡히게 */

function dishOf(tok) {
  for (let i = 0; i < DISH.length; i++) { if (tok.indexOf(DISH[i]) >= 0) return DISH[i]; }
  return '';
}

function tokenize(text) {
  return String(text || '')
    .replace(/[\[\]{}()<>"',.!?·…~\/\\|:;+*=#@^&%$`_-]/g, ' ')
    .replace(/\d+/g, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && t.length <= 8 && !STOP.has(t) && !/^[a-zA-Z]+$/.test(t));
}

function snippetFallback(name, snips, area) {
  const freq = new Map();          /* 낱말 → 점수 */
  const docs = new Map();          /* 낱말 → 몇 개의 글에서 나왔나 */
  const put = (tok, w, seenSet) => {
    freq.set(tok, (freq.get(tok) || 0) + w);
    seenSet.add(tok);
  };
  const nm = String(name || '').replace(/\s+/g, '');
  const ar = String(area || '').replace(/\s+/g, '');
  const skip = (tok) => {
    if (nm.indexOf(tok) >= 0) return true;              /* 가게 이름에 든 낱말 */
    if (ar && ar.indexOf(tok) >= 0) return true;         /* 도착지 동네 이름 */
    if (/(역|점|동|구|시|군|로|길)$/.test(tok)) return true;  /* 위치·지점 꼬리 */
    return false;
  };
  let adHits = 0, localHits = 0;
  for (const s of snips) {
    const seen = new Set();
    for (const t of tokenize(s.title)) {
      if (skip(t)) continue;
      const d = dishOf(t);
      if (d) { put(d, 2, seen); } else if (DESC_OK.indexOf(t) >= 0) { put(t, 2, seen); }
    }
    for (const t of tokenize(s.desc)) {
      if (skip(t)) continue;
      const d = dishOf(t);
      if (d) { put(d, 1, seen); } else if (DESC_OK.indexOf(t) >= 0) { put(t, 1, seen); }
    }
    seen.forEach(t => docs.set(t, (docs.get(t) || 0) + 1));
    const all = (s.title + ' ' + s.desc);
    if (AD_WORDS.some(w => all.indexOf(w) >= 0)) adHits++;
    if (LOCAL_WORDS.some(w => all.indexOf(w) >= 0)) localHits++;
  }
  /* 두 글 이상에서 나온 낱말만 대표 키워드로 — 한 글에만 있던 말은 우연일 수 있다.
     '빵집'과 '빵'처럼 겹치는 말은 하나만 남긴다. */
  const pool = Array.from(freq.entries())
    .filter(e => (docs.get(e[0]) || 0) >= 2)
    .sort((a, b) => (b[1] - a[1]) || (b[0].length - a[0].length));
  const tags = [];
  for (const e of pool) {
    const t = e[0];
    if (tags.some(x => x.indexOf(t) >= 0 || t.indexOf(x) >= 0)) continue;
    tags.push(t);
    if (tags.length >= 3) break;
  }
  const n = Math.max(1, snips.length);
  const ad = Math.min(1, adHits / n);
  const local = Math.max(0, Math.min(1, 0.5 - ad * 0.6 + (localHits > 0 ? 0.3 : 0)));
  return {
    summary: tags.length ? tags.join(' · ') : '',
    tags: tags,
    local: Math.round(local * 100) / 100,
    ad: Math.round(ad * 100) / 100,
    src: 'snippet'
  };
}

/* ---------- Gemini 배치 요약 (15곳을 1회 호출) ---------- */
function geminiPrompt(area, kind, rows) {
  const word = kind === 'cafe' ? '카페' : '맛집';
  const payload = rows.map(r => ({
    id: r.id,
    name: r.name,
    cat: r.cat || '',
    blog_total: r.total,
    snippets: r.items.map(s => s.title + ' — ' + s.desc).slice(0, SNIPPETS).map(s => s.slice(0, 180))
  }));
  return [
    '너는 한국 여행지 주변 ' + word + '를 네이버 블로그 글 제목·요약만 보고 정리하는 도우미다.',
    '아래 배열의 각 가게에 대해, 스니펫에 실제로 나온 말만 근거로 삼아 JSON으로만 답한다.',
    '지역: ' + area,
    '규칙:',
    '1) summary: 한국어 한 줄, 30자 이내. "대표 메뉴·특징 · 분위기" 순서. 예: "물회·전복죽 유명 · 바다뷰 · 웨이팅".',
    '2) 스니펫에 메뉴 단서가 없으면 분위기·동네 특징만 쓴다. 근거가 없으면 summary를 ""로 둔다.',
    '3) tags: 대표 메뉴나 특징 2~3개, 각 8자 이내. 근거가 없으면 빈 배열.',
    '4) local: 0~1. 체험단·협찬·광고 글 비중이 높으면 낮게(0.2 이하), 내돈내산·재방문·단골 후기가 많으면 높게(0.8 이상).',
    '5) ad: 0~1. 광고·체험단 글 비중.',
    '6) 영업시간·가격·주차처럼 스니펫에 없는 사실은 절대 쓰지 않는다. 과장하지 않는다.',
    '출력 형식(다른 말 없이): {"items":[{"id":"...","summary":"...","tags":["...","..."],"local":0.8,"ad":0.1}]}',
    '',
    JSON.stringify(payload)
  ].join('\n');
}

function parseGeminiJson(text) {
  let t = String(text || '').trim();
  t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const s = t.indexOf('{'), e = t.lastIndexOf('}');
  if (s >= 0 && e > s) t = t.slice(s, e + 1);
  let j;
  try { j = JSON.parse(t); } catch (err) { return null; }
  const arr = Array.isArray(j) ? j : (j && Array.isArray(j.items) ? j.items : null);
  return arr;
}

async function geminiBatch(env, area, kind, rows) {
  const key = env.GEMINI_API_KEY;
  if (!key) return { ok: false, error: 'no_key' };
  const body = {
    contents: [{ role: 'user', parts: [{ text: geminiPrompt(area, kind, rows) }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: GEMINI_MAX_TOK,
      responseMimeType: 'application/json'
    }
  };
  const models = (env.GEMINI_MODEL ? [env.GEMINI_MODEL] : []).concat(GEMINI_MODELS);
  let lastErr = 'gemini_failed';
  for (const model of models) {
    let res;
    try {
      res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: timeoutSignal()
      });
    } catch (e) {
      lastErr = 'gemini_network';
      continue;
    }
    if (!res.ok) {
      lastErr = 'gemini_' + res.status;
      let msg = '';
      try { msg = (await res.text()).slice(0, 400); } catch (e) { msg = ''; }
      /* 키가 틀렸으면 모델을 더 시도하지 않는다(다른 모델도 같은 키로 실패) */
      if (/api key not valid|api_key_invalid|permission denied/i.test(msg)) {
        return { ok: false, error: 'gemini_key' };
      }
      /* 모델 이름이 없거나 지원 종료(404)·파라미터 거부(400)면 다음 모델로, 한도(429)는 포기 */
      if (res.status === 400 || res.status === 404) continue;
      return { ok: false, error: lastErr };
    }
    let j;
    try { j = await res.json(); } catch (e) { lastErr = 'gemini_bad_json'; continue; }
    const cand = (j && j.candidates && j.candidates[0]) || null;
    const parts = (cand && cand.content && cand.content.parts) || [];
    const text = parts.map(p => p && p.text ? p.text : '').join('');
    const arr = parseGeminiJson(text);
    if (!arr) { lastErr = 'gemini_unparsable'; continue; }
    return { ok: true, model: model, items: arr };
  }
  return { ok: false, error: lastErr };
}

function clamp01(v, dflt) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  if (!isFinite(n)) return dflt;
  return Math.max(0, Math.min(1, n));
}

/* ---------- 메인 ---------- */
export default {
  async fetch(request, env) {
    const allow = (env && env.ALLOW_ORIGIN) || 'https://bnm1347-hue.github.io';
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin, allow) });
    }
    if (request.method !== 'GET' && request.method !== 'POST') {
      return json({ error: 'method_not_allowed' }, 405, origin, allow);
    }

    /* ----- 상태 확인: 키가 들어갔는지·캐시 설정 ----- */
    if (url.pathname === '/health') {
      return json({
        ok: true,
        ai: !!(env && env.GEMINI_API_KEY),
        model: (env && env.GEMINI_MODEL) || GEMINI_MODELS[0],
        cacheTtl: CACHE_TTL,
        enrichTtl: ENRICH_TTL,
        queryTtl: QUERY_TTL,
        enrichVer: ENRICH_VER,
        queryVer: QUERY_VER,
        blogDisplay: BLOG_DISPLAY,
        cap: MAX_TOTAL_CAP,
        minGapMs: MIN_GAP_MS
      }, 200, origin, allow);
    }

    if (!env || !env.NAVER_HUB_CLIENT_ID || !env.NAVER_HUB_CLIENT_SECRET) {
      return json({ error: 'not_configured' }, 500, origin, allow);
    }

    /* ================= 기존 /blogcount (필드 유지 + capped·tieScore·rankScore 추가) ================= */
    if (url.pathname === '/blogcount') {
      if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, origin, allow);
      const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim();
      if (!q) return json({ error: 'missing_q' }, 400, origin, allow);
      if (q.length > MAX_Q_LEN) return json({ error: 'q_too_long' }, 400, origin, allow);

      const cache = cacheOf();
      const cacheKey = new Request('https://motta-blog.internal/blogcount?q=' + encodeURIComponent(q.toLowerCase()), { method: 'GET' });
      const hit = cache ? await cache.match(cacheKey) : null;
      if (hit) {
        const body = await hit.text();
        return new Response(body, {
          status: 200,
          headers: Object.assign({
            'Content-Type': 'application/json; charset=utf-8',
            'X-Cache': 'HIT',
            'X-Upstream-Calls': '0'
          }, corsHeaders(origin, allow))
        });
      }

      const r = await naverBlog(env, q);
      if (!r.ok) return json({ error: r.error }, 502, origin, allow, { 'X-Cache': 'MISS', 'X-Upstream-Calls': r.cached ? '0' : '1' });

      const meta = metaOf(q, r.items, r.total, Date.now());
      const fb = snippetFallback(q, r.items, '');
      const tie = tieScoreOf(meta, fb.local, fb.ad);
      const out = {
        q: q,
        total: r.total,
        capped: meta.capped,
        tieScore: tie,
        rankScore: rankScoreOf(r.total, tie),
        items: r.items.map(it => ({
          title: it.title, link: it.link, bloggername: it.bloggername, postdate: it.postdate
        }))
      };
      const body = JSON.stringify(out);
      if (cache) {
        try {
          await cache.put(cacheKey, new Response(body, {
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + CACHE_TTL }
          }));
        } catch (e) { /* 캐시 실패는 무시 */ }
      }

      return new Response(body, {
        status: 200,
        headers: Object.assign({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=' + CACHE_TTL,
          'X-Cache': 'MISS',
          'X-Upstream-Calls': r.cached ? '0' : '1',
          'X-Blog-Cache': (r.cached ? '1/1' : '0/1')
        }, corsHeaders(origin, allow))
      });
    }

    /* ================= 가게 묶음 한 줄 요약 /places-enrich ================= */
    if (url.pathname === '/places-enrich') {
      if (request.method !== 'POST') return json({ error: 'use_post' }, 405, origin, allow);

      let body;
      try { body = await request.json(); } catch (e) { return json({ error: 'bad_body' }, 400, origin, allow); }
      const area = clean(body && body.area).slice(0, 24);
      const kind = (body && body.kind === 'cafe') ? 'cafe' : 'food';
      /* includeImage:true 를 보낸 앱만 가게 사진을 함께 받는다(기본은 예전과 같음) */
      const wantImg = !!(body && (body.includeImage === true || body.includeImage === 'true'));
      const rawPlaces = (body && Array.isArray(body.places)) ? body.places : [];
      const places = [];
      for (const p of rawPlaces) {
        if (!p || !p.id || !p.name) continue;
        places.push({
          id: String(p.id).slice(0, 64),
          name: clean(p.name).slice(0, 40),
          cat: clean(p.cat).slice(0, 24)
        });
        if (places.length >= MAX_PLACES) break;
      }
      if (!places.length) return json({ error: 'missing_places' }, 400, origin, allow);

      /* 같은 가게 묶음은 ENRICH_TTL(3일) 캐시 */
      const cache = cacheOf();
      /* 키 유무를 캐시 키에 넣는다 — AI 키를 넣는 순간 이미 본 동네도 바로 AI 요약으로 다시 만든다 */
      const ck = 'https://motta-blog.internal/enrich?v=' + ENRICH_VER + (env.GEMINI_API_KEY ? 'a' : 'n') +
        '&area=' + encodeURIComponent(area) + '&k=' + kind + '&i=' + (wantImg ? IMG_VER : 0) +
        '&p=' + encodeURIComponent(places.map(p => p.id).join(','));
      const cacheKey = new Request(ck, { method: 'GET' });
      const hit = cache ? await cache.match(cacheKey) : null;
      if (hit) {
        const t = await hit.text();
        return new Response(t, {
          status: 200,
          headers: Object.assign({
            'Content-Type': 'application/json; charset=utf-8',
            'X-Cache': 'HIT',
            'X-Upstream-Calls': '0'
          }, corsHeaders(origin, allow))
        });
      }

      /* 이번 요청이 NAVER 를 실제로 몇 번 불렀는지(캐시 적중 포함) 세어 헤더로 알려 준다 */
      const calls = { blog: 0, blogHit: 0, blogTotal: 0, img: 0, imgHit: 0, imgTotal: 0 };

      /* 0) 가게 사진 — 블로그 호출과 따로, 앞쪽 10곳만 동시에 찾는다 */
      const imgJobs = wantImg
        ? Promise.all(places.slice(0, IMG_MAX_PLACES).map(async (p) => {
            const q = ((area ? area + ' ' : '') + p.name).slice(0, MAX_Q_LEN);
            const r = await naverImage(env, q);
            calls.imgTotal++;
            if (r.cached) calls.imgHit++; else calls.img++;
            return [p.id, r.ok ? pickImage(p.name, area, r.items) : null];
          })).then((pairs) => {
            const m = new Map();
            for (const pr of pairs) { if (pr && pr[1]) m.set(pr[0], pr[1]); }
            return m;
          }).catch(() => new Map())
        : Promise.resolve(new Map());

      /* 1) 가게 묶음 네이버 블로그 — 건수 + 스니펫
       *   가게 수만큼 동시에 띄우되 blogGate 가 초당 약 8회로 간격을 잡아 준다.
       *   (한 줄로 기다리면 10곳 8초까지 걸려 앱의 4.5초 시간 안에 응답이 못 가고,
       *    그러면 사진도 인기순도 통째로 빠진다) */
      const head = area ? area + ' ' : '';
      const rows = await Promise.all(places.map(async (p) => {
        const r = await naverBlog(env, (head + p.name).slice(0, MAX_Q_LEN));
        calls.blogTotal++;
        if (r.cached) calls.blogHit++; else calls.blog++;
        if (!r.ok) return { id: p.id, name: p.name, cat: p.cat, total: null, items: [] };
        let got = r;
        /* 지점 이름 때문에 글이 거의 없으면 핵심 상호로 한 번 더(서브리퀘스트는 24곳×2 보다 적게 유지).
         * 두 검색어 모두 가게 단위 캐시에 남으므로 같은 가게를 다시 만나면 호출 0건. */
        const core = coreName(p.name);
        if (r.total < 3 && core) {
          const r2 = await naverBlog(env, (head + core).slice(0, MAX_Q_LEN));
          calls.blogTotal++;
          if (r2.cached) calls.blogHit++; else calls.blog++;
          if (r2.ok && r2.total > r.total) got = r2;
        }
        return { id: p.id, name: p.name, cat: p.cat, total: got.total, items: got.items };
      }));
      const fails = rows.filter((r) => r.total === null).length;
      if (fails === rows.length) {
        return json({ error: 'upstream_failed' }, 502, origin, allow, {
          'X-Cache': 'MISS', 'X-Upstream-Calls': String(calls.blog + calls.img)
        });
      }

      /* 1.5) 무료 메타 신호 — 이미 받은 상위 10개 + total 로만 계산(추가 호출 0건) */
      const nowMs = Date.now();
      for (const r of rows) {
        if (r.total === null) continue;
        r.meta = metaOf(r.name, r.items, r.total, nowMs);
      }

      /* 2) 스니펫 폴백 요약 먼저 만들고 */
      const result = new Map();
      for (const r of rows) {
        const fb = snippetFallback(r.name, r.items, area);
        result.set(r.id, Object.assign({ id: r.id, total: r.total }, fb));
      }

      /* 3) Gemini가 있으면 한 번에 덮어쓴다 */
      let ai = 'snippet', model = '';
      if (env.GEMINI_API_KEY) {
        const g = await geminiBatch(env, area, kind, rows.filter(r => r.total !== null));
        if (g.ok) {
          ai = 'gemini'; model = g.model;
          for (const it of g.items) {
            const id = it && it.id ? String(it.id) : '';
            const cur = result.get(id);
            if (!cur) continue;
            const summary = clean(it.summary).slice(0, 60);
            const tags = (Array.isArray(it.tags) ? it.tags : [])
              .map(t => clean(t).slice(0, 12)).filter(Boolean).slice(0, 3);
            cur.summary = summary || cur.summary;
            if (tags.length) cur.tags = tags;
            cur.local = clamp01(it.local, cur.local);
            cur.ad = clamp01(it.ad, cur.ad);
            cur.src = 'ai';
          }
        } else {
          model = g.error;
        }
      }

      /* 4) 최종 local/ad 로 동점 보정 점수(tieScore·rankScore)를 붙인다 —
       *    total 필드/의미는 그대로이고, 새 필드는 덧붙이기만 한다(하위 호환). */
      for (const r of rows) {
        const cur = result.get(r.id);
        if (!cur || typeof cur.total !== 'number' || !r.meta) continue;
        const tie = tieScoreOf(r.meta, cur.local, cur.ad);
        cur.capped = !!r.meta.capped;
        cur.tieScore = tie;
        cur.rankScore = rankScoreOf(cur.total, tie);
        cur.meta = { uniq: r.meta.uniqRate, recent: r.meta.recentRate, nameHit: r.meta.nameHit };
      }

      const imgs = await imgJobs;
      const out = {
        area: area,
        kind: kind,
        ai: ai,
        model: model,
        imgs: wantImg ? imgs.size : undefined,
        results: Array.from(result.values()).map((r) => {
          const u = imgs.get(r.id);
          return u ? Object.assign({}, r, { img: u }) : r;
        })
      };
      const text = JSON.stringify(out);
      if (cache) {
        try {
          await cache.put(cacheKey, new Response(text, {
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + ENRICH_TTL }
          }));
        } catch (e) { /* 무시 */ }
      }

      return new Response(text, {
        status: 200,
        headers: Object.assign({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=' + ENRICH_TTL,
          'X-Cache': 'MISS',
          'X-Upstream-Calls': String(calls.blog + calls.img),
          'X-Blog-Cache': calls.blogHit + '/' + calls.blogTotal,
          'X-Img-Cache': calls.imgHit + '/' + calls.imgTotal
        }, corsHeaders(origin, allow))
      });
    }

    return json({ error: 'not_found' }, 404, origin, allow);
  }
};

/* 단위 테스트용 내부 함수 노출 (Workers 런타임은 default 외의 이름 있는 export 를 무시한다) */
export const __test = {
  makeGate, metaOf, tieScoreOf, rankScoreOf, normText, parsePostDate, clean, coreName,
  snippetFallback, pickImage, blogQueryKey, imgQueryKey,
  resetGates: () => { blogGate.reset(); imgGate.reset(); },
  constants: { CACHE_TTL, ENRICH_TTL, QUERY_TTL, MIN_GAP_MS, GAP_PAUSE_MS, MAX_TOTAL_CAP, ENRICH_VER, QUERY_VER, BLOG_DISPLAY, SNIPPETS, RECENT_DAYS, IMG_DISPLAY }
};
