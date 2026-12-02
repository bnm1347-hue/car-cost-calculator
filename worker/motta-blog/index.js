/* 뭐타 — 네이버 블로그 언급 수 중계 (Cloudflare Worker)
 *
 * GET /blogcount?q=<검색어>
 *   → { q, total, items:[{title, link, bloggername, postdate}] }
 *
 * 네이버 검색 API(블로그)는 브라우저에서 직접 부를 수 없다(CORS 헤더 없음, OPTIONS 404).
 * 그래서 키를 여기(Worker secret)에만 두고 서버에서 대신 부른 뒤 숫자만 돌려준다.
 * 키는 코드에 없다: NAVER_HUB_CLIENT_ID / NAVER_HUB_CLIENT_SECRET (wrangler secret).
 *
 * - 허용 출처: ALLOW_ORIGIN (기본 https://bnm1347-hue.github.io) + http://localhost
 * - 캐시: 같은 검색어는 Cache API에 12시간 (쿼터 25,000회/일 아끼기)
 * - 초당 호출 제한: isolate 안에서 최소 간격 260ms(=약 4 RPS)로 늦춘다
 */

const NAVER_URL = 'https://naverapihub.apigw.ntruss.com/search/v1/blog';
const CACHE_TTL = 12 * 60 * 60;      // 초
const MIN_GAP_MS = 120;              // 네이버 50 RPS·당일 25,000회 한도에 여유를 두고 초당 약 8회
const MAX_Q_LEN = 60;

let lastCall = 0;

function corsHeaders(origin, allow) {
  const ok = origin && (origin === allow || /^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin));
  const h = {
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Content-Type',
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
  return String(s || '').replace(/<\/?b>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

async function sleepGap() {
  const now = Date.now();
  const wait = lastCall + MIN_GAP_MS - now;
  lastCall = Math.max(now, lastCall + MIN_GAP_MS);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
}

export default {
  async fetch(request, env) {
    const allow = (env && env.ALLOW_ORIGIN) || 'https://bnm1347-hue.github.io';
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin, allow) });
    }
    if (request.method !== 'GET') {
      return json({ error: 'method_not_allowed' }, 405, origin, allow);
    }
    if (url.pathname !== '/blogcount') {
      return json({ error: 'not_found' }, 404, origin, allow);
    }

    const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim();
    if (!q) return json({ error: 'missing_q' }, 400, origin, allow);
    if (q.length > MAX_Q_LEN) return json({ error: 'q_too_long' }, 400, origin, allow);

    if (!env || !env.NAVER_HUB_CLIENT_ID || !env.NAVER_HUB_CLIENT_SECRET) {
      return json({ error: 'not_configured' }, 500, origin, allow);
    }

    // 같은 검색어는 12시간 캐시
    const cache = caches.default;
    const cacheKey = new Request('https://motta-blog.internal/blogcount?q=' + encodeURIComponent(q.toLowerCase()), { method: 'GET' });
    const hit = await cache.match(cacheKey);
    if (hit) {
      const body = await hit.text();
      return new Response(body, {
        status: 200,
        headers: Object.assign({
          'Content-Type': 'application/json; charset=utf-8',
          'X-Cache': 'HIT'
        }, corsHeaders(origin, allow))
      });
    }

    const target = NAVER_URL
      + '?query=' + encodeURIComponent(q)
      + '&display=5&start=1&sort=sim&format=json';

    let res;
    try {
      await sleepGap();
      res = await fetch(target, {
        headers: {
          'X-NCP-APIGW-API-KEY-ID': env.NAVER_HUB_CLIENT_ID,
          'X-NCP-APIGW-API-KEY': env.NAVER_HUB_CLIENT_SECRET
        }
      });
    } catch (e) {
      return json({ error: 'upstream_failed' }, 502, origin, allow);
    }
    if (!res.ok) {
      return json({ error: 'upstream_status_' + res.status }, 502, origin, allow);
    }

    let j;
    try { j = await res.json(); } catch (e) { return json({ error: 'bad_json' }, 502, origin, allow); }
    if (!j || typeof j.total !== 'number') {
      return json({ error: 'no_total' }, 502, origin, allow);
    }

    const out = {
      q: q,
      total: j.total,
      items: (Array.isArray(j.items) ? j.items : []).slice(0, 5).map(it => ({
        title: clean(it.title),
        link: String(it.link || ''),
        bloggername: String(it.bloggername || ''),
        postdate: String(it.postdate || '')
      }))
    };

    const body = JSON.stringify(out);
    const stored = new Response(body, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=' + CACHE_TTL
      }
    });
    try { await cache.put(cacheKey, stored); } catch (e) { /* 캐시 실패는 무시 */ }

    return new Response(body, {
      status: 200,
      headers: Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=' + CACHE_TTL,
        'X-Cache': 'MISS'
      }, corsHeaders(origin, allow))
    });
  }
};
