/* 뭐타 — ODsay 대중교통 노선·환승 중계 (Cloudflare Worker)
 *
 * GET /transit?SX=<경도>&SY=<위도>&EX=<경도>&EY=<위도>
 *   → { ok:true, paths:[{ type, totalTime, payment, bus, subway, walk, walkMin, steps:[…] }] }
 *   → { ok:false, error:'odsay_<코드>', message:'…' }   (경로 없음·한도 초과 등)
 *
 * 왜 Worker 를 거치나:
 *  - ODsay 키는 브라우저에서 부르면 누구나 소스에서 꺼낼 수 있다. 저장소가 공개라 키를 숨긴다.
 *  - 무료 Basic 요금제가 하루 30건뿐이라, 같은 출발·도착은 Cloudflare 캐시(24시간)로 한 번만 부른다.
 *  - ODsay URI 플랫폼 키는 Referer 를 검사한다 — 서버에서 등록한 주소를 Referer 로 붙여 보낸다.
 *
 * - 허용 출처: ALLOW_ORIGIN (기본 https://bnm1347-hue.github.io) + http://localhost
 *   + 앱 웹뷰 출처 https://localhost (안드로이드 Capacitor androidScheme: "https")
 *   + 앱 웹뷰 출처 capacitor://localhost (iOS Capacitor)
 * - 키는 코드에 없다: ODSAY_API_KEY (wrangler secret)
 */

const ODSAY_URL = 'https://api.odsay.com/v1/api/searchPubTransPathT';
const SITE_REFERER = 'https://bnm1347-hue.github.io/';
const CACHE_TTL = 24 * 60 * 60;      /* 초 — 같은 좌표쌍은 하루 한 번만 ODsay 를 부른다 */
const MAX_PATHS = 6;

function corsHeaders(origin, allow) {
  const ok = origin && (
    origin === allow ||
    /^http:\/\/localhost(:\d+)?$/.test(origin) ||
    /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin) ||
    /^https:\/\/localhost(:\d+)?$/.test(origin) ||   /* 안드로이드 앱 웹뷰 (Capacitor androidScheme: "https") */
    /^capacitor:\/\/localhost$/.test(origin)         /* iOS 앱 웹뷰 (Capacitor) */
  );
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

function num(v, d) {
  const n = parseFloat(v);
  return isFinite(n) ? n : (d === undefined ? 0 : d);
}

function clean(s) {
  return String(s == null ? '' : s)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* lane 은 배열로도, 단일 객체로도 내려온다 (문서 예시는 객체) */
function laneOf(sp) {
  const l = sp && sp.lane;
  if (Array.isArray(l)) return l[0] || {};
  return l || {};
}

function stepsOf(sp) {
  const src = Array.isArray(sp) ? sp : [];
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const s = src[i] || {};
    const t = num(s.trafficType);
    if (t === 3) {
      out.push({ k: 'walk', min: Math.round(num(s.sectionTime)), dist: Math.round(num(s.distance)) });
      continue;
    }
    const l = laneOf(s);
    if (t === 1) {
      out.push({
        k: 'sub',
        code: num(l.subwayCode),
        city: num(l.subwayCityCode),
        name: clean(l.nameKor || l.name),
        way: clean(s.way),
        start: clean(s.startNameKor || s.startName),
        end: clean(s.endNameKor || s.endName),
        stops: Math.round(num(s.stationCount)),
        min: Math.round(num(s.sectionTime)),
        door: clean(s.door)
      });
      continue;
    }
    out.push({
      k: 'bus',
      no: clean(l.busNoKor || l.busNo),
      type: num(l.type),
      start: clean(s.startNameKor || s.startName),
      end: clean(s.endNameKor || s.endName),
      stops: Math.round(num(s.stationCount)),
      min: Math.round(num(s.sectionTime))
    });
  }
  return out;
}

function shape(body) {
  const err = body && body.error;
  if (err) {
    const e0 = Array.isArray(err) ? (err[0] || {}) : err;
    return {
      ok: false,
      error: 'odsay_' + clean(e0.code || e0.message || 'error'),
      message: clean(e0.message || e0.msg || '')
    };
  }
  const r = body && body.result;
  if (!r || !Array.isArray(r.path) || !r.path.length) {
    return { ok: false, error: 'no_path', message: '이 구간은 대중교통 경로가 없어요.' };
  }
  const paths = [];
  for (let i = 0; i < r.path.length && paths.length < MAX_PATHS; i++) {
    const p = r.path[i] || {};
    const info = p.info || {};
    const steps = stepsOf(p.subPath);
    if (!steps.length) continue;
    let walkMin = 0;
    for (let j = 0; j < steps.length; j++) { if (steps[j].k === 'walk') walkMin += steps[j].min; }
    paths.push({
      type: num(p.pathType),
      totalTime: Math.round(num(info.totalTime)),
      payment: Math.round(num(info.payment)),
      bus: Math.round(num(info.busTransitCount)),
      subway: Math.round(num(info.subwayTransitCount)),
      walk: Math.round(num(info.totalWalk)),
      walkMin: walkMin,
      steps: steps
    });
  }
  if (!paths.length) return { ok: false, error: 'no_path', message: '이 구간은 대중교통 경로가 없어요.' };
  return { ok: true, paths: paths };
}

function coord(url, name) {
  const v = url.searchParams.get(name);
  if (v === null || v === '') return null;
  const n = parseFloat(v);
  if (!isFinite(n)) return null;
  /* 대한민국 대략 범위 밖이면 받지 않는다 */
  const lat = name === 'SY' || name === 'EY';
  if (lat ? (n < 33 || n > 39.5) : (n < 124 || n > 132)) return null;
  return Math.round(n * 1e5) / 1e5;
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
      return json({ ok: false, error: 'method_not_allowed' }, 405, origin, allow);
    }
    if (url.pathname === '/health') {
      return json({ ok: true, odsay: !!(env && env.ODSAY_API_KEY) }, 200, origin, allow);
    }
    if (url.pathname !== '/transit') {
      return json({ ok: false, error: 'not_found' }, 404, origin, allow);
    }

    const sx = coord(url, 'SX'), sy = coord(url, 'SY'), ex = coord(url, 'EX'), ey = coord(url, 'EY');
    if (sx === null || sy === null || ex === null || ey === null) {
      return json({ ok: false, error: 'bad_coord' }, 400, origin, allow);
    }
    if (Math.abs(sx - ex) < 0.0002 && Math.abs(sy - ey) < 0.0002) {
      return json({ ok: false, error: 'too_close', message: '출발지와 도착지가 너무 가까워요.' }, 200, origin, allow);
    }
    if (!env || !env.ODSAY_API_KEY) {
      return json({ ok: false, error: 'not_configured' }, 500, origin, allow);
    }

    /* 같은 좌표쌍(반올림 키)은 Cloudflare 캐시에서 — 하루 30건 한도를 지킨다 */
    const key = 'https://motta-transit.internal/transit?v=1&sx=' + sx + '&sy=' + sy + '&ex=' + ex + '&ey=' + ey;
    let cache = null;
    try { cache = caches.default; } catch (e) { cache = null; }
    if (cache) {
      try {
        const hit = await cache.match(new Request(key, { method: 'GET' }));
        if (hit) {
          const body = await hit.text();
          return new Response(body, {
            status: 200,
            headers: Object.assign({
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-Motta-Cache': 'hit'
            }, corsHeaders(origin, allow))
          });
        }
      } catch (e) {}
    }

    const q = 'SX=' + sx + '&SY=' + sy + '&EX=' + ex + '&EY=' + ey
      + '&OPT=0&SearchType=0&SearchPathType=0'
      + '&apiKey=' + encodeURIComponent(env.ODSAY_API_KEY);

    let out;
    try {
      const res = await fetch(ODSAY_URL + '?' + q, {
        headers: {
          'Referer': SITE_REFERER,
          'Accept': 'application/json',
          'User-Agent': 'motta-transit/1.0 (+https://bnm1347-hue.github.io/car-cost-calculator/)'
        }
      });
      if (!res.ok) {
        return json({ ok: false, error: 'upstream_status_' + res.status }, 502, origin, allow);
      }
      let body;
      try { body = await res.json(); } catch (e) {
        return json({ ok: false, error: 'bad_json' }, 502, origin, allow);
      }
      out = shape(body);
    } catch (e) {
      return json({ ok: false, error: 'upstream_failed' }, 502, origin, allow);
    }

    /* 성공한 결과만 캐시한다 (한도 초과·일시 오류를 하루 동안 붙잡아 두지 않게) */
    if (out.ok && cache) {
      try {
        const put = new Response(JSON.stringify(out), {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=' + CACHE_TTL
          }
        });
        await cache.put(new Request(key, { method: 'GET' }), put);
      } catch (e) {}
    }
    return json(out, 200, origin, allow);
  }
};
