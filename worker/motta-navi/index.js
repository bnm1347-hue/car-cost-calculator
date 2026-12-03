/* 뭐타 — 카카오모빌리티 길찾기 중계 Worker
 *
 * GET /directions?origin=lng,lat&destination=lng,lat[&waypoints=lng,lat|lng,lat][&priority=RECOMMEND][&summary=1]
 *   → { ok, distance(m), duration(s), toll(원), taxi(원), priority, sections, roads:[[lat,lng],...] }
 *
 * 카카오모빌리티 자동차 길찾기 API(https://apis-navi.kakaomobility.com/v1/directions)는
 * REST 키가 있어야 하고 브라우저에서 직접 부르면 CORS 로 막힌다. 그래서 키는 이 Worker
 * 시크릿(KAKAO_REST_API_KEY)에만 두고, 앱은 좌표만 보내 결과를 받는다.
 *
 * - 허용 출처: https://bnm1347-hue.github.io + http://localhost (개발용)
 *   + 앱 웹뷰 출처 https://localhost (안드로이드 Capacitor androidScheme: "https")
 *   + 앱 웹뷰 출처 capacitor://localhost (iOS Capacitor)
 * - 캐시: 같은 출발·경유·도착·우선순위 요청은 5분간 Cache API 에 보관한다
 *   (카카오 무료 쿼터 10,000건/일을 아끼고, 화면을 오갈 때 같은 값을 다시 받게)
 * - 실패는 { ok:false, error } + 4xx/5xx 로 돌려주고, 앱은 OSRM 으로 넘어간다.
 * - 장소 이름은 받지도, 넘기지도 않는다(좌표만). 경유지는 최대 5곳.
 */

const API = 'https://apis-navi.kakaomobility.com/v1/directions';
const CACHE_TTL = 300;                 // 초
const UPSTREAM_TIMEOUT_MS = 6000;
const MAX_ROAD_POINTS = 900;           // 앱에 넘기는 경로선 좌표 상한
const MAX_WAYPOINTS = 5;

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

/* "127.1,37.3" / "127.1,37.3,name=판교역" → "127.10000,37.30000" (이름은 버린다) */
function parsePoint(raw) {
  if (!raw) return null;
  const parts = String(raw).split(',');
  if (parts.length < 2) return null;
  const lng = Number(parts[0]);
  const lat = Number(parts[1]);
  if (!isFinite(lng) || !isFinite(lat)) return null;
  if (lng < 124 || lng > 132 || lat < 33 || lat > 39.5) return null; // 국내 범위 밖은 거른다
  return lng.toFixed(5) + ',' + lat.toFixed(5);
}

/* 카카오 roads[].vertexes(경도,위도 1차원 배열)를 [위도,경도] 목록으로 */
function collectRoads(route) {
  const out = [];
  const sections = (route && route.sections) || [];
  for (let s = 0; s < sections.length; s++) {
    const roads = sections[s].roads || [];
    for (let r = 0; r < roads.length; r++) {
      const v = roads[r].vertexes || [];
      for (let i = 0; i + 1 < v.length; i += 2) {
        const lng = v[i], lat = v[i + 1];
        if (!isFinite(lng) || !isFinite(lat)) continue;
        const last = out[out.length - 1];
        /* 같은 점이 도로 경계마다 겹쳐 오므로 이어진 값만 남긴다 */
        if (last && last[0] === lat && last[1] === lng) continue;
        out.push([lat, lng]);
      }
    }
  }
  if (out.length <= MAX_ROAD_POINTS) return out;
  /* 좌표가 너무 많으면 균등 샘플링 — 첫 점과 끝 점은 반드시 남긴다 */
  const step = (out.length - 1) / (MAX_ROAD_POINTS - 1);
  const sampled = [];
  for (let i = 0; i < MAX_ROAD_POINTS; i++) {
    sampled.push(out[Math.round(i * step)]);
  }
  return sampled;
}

async function fetchUpstream(params, env) {
  const q = new URLSearchParams();
  q.set('origin', params.origin);
  q.set('destination', params.destination);
  if (params.waypoints) q.set('waypoints', params.waypoints);
  q.set('priority', params.priority);
  q.set('summary', 'false');       // 경로선(roads)까지 받아 앱 지도에 그린다
  q.set('alternatives', 'false');
  q.set('road_details', 'false');
  q.set('car_type', '1');
  q.set('car_hipass', 'true');     // 승용차·하이패스 기준 통행료

  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, UPSTREAM_TIMEOUT_MS) : null;
  try {
    const res = await fetch(API + '?' + q.toString(), {
      method: 'GET',
      headers: {
        'Authorization': 'KakaoAK ' + env.KAKAO_REST_API_KEY,
        'Content-Type': 'application/json'
      },
      signal: ctrl ? ctrl.signal : undefined
    });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch (e) { body = null; }
    return { status: res.status, body: body };
  } finally {
    if (timer) clearTimeout(timer);
  }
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
    if (url.pathname === '/' || url.pathname === '/health') {
      return json({
        ok: true, service: 'motta-navi',
        hasKey: !!(env && env.KAKAO_REST_API_KEY),
        time: new Date().toISOString()
      }, 200, origin, allow);
    }
    if (url.pathname !== '/directions') {
      return json({ ok: false, error: 'not_found' }, 404, origin, allow);
    }
    if (!env || !env.KAKAO_REST_API_KEY) {
      return json({ ok: false, error: 'no_key' }, 500, origin, allow);
    }

    const sp = url.searchParams;
    const originPt = parsePoint(sp.get('origin'));
    const destPt = parsePoint(sp.get('destination'));
    if (!originPt || !destPt) {
      return json({ ok: false, error: 'bad_coords' }, 400, origin, allow);
    }
    const wps = [];
    const rawWp = sp.get('waypoints');
    if (rawWp) {
      const list = String(rawWp).split('|');
      for (let i = 0; i < list.length && wps.length < MAX_WAYPOINTS; i++) {
        const p = parsePoint(list[i]);
        if (p) wps.push(p);
      }
    }
    const pr = String(sp.get('priority') || '').toUpperCase();
    const priority = (pr === 'TIME' || pr === 'DISTANCE') ? pr : 'RECOMMEND';
    const waypoints = wps.join('|');
    const cacheKeyUrl = 'https://motta-navi.cache/directions?origin=' + originPt +
      '&destination=' + destPt + (waypoints ? '&waypoints=' + waypoints : '') + '&priority=' + priority;

    /* 5분 캐시 — 같은 구간을 화면에서 오가도 카카오를 다시 부르지 않는다 */
    let cache = null;
    try { cache = typeof caches !== 'undefined' ? caches.default : null; } catch (e) { cache = null; }
    if (cache) {
      try {
        const hit = await cache.match(cacheKeyUrl);
        if (hit) {
          const d = await hit.json();
          return json(d, 200, origin, allow, { 'X-Navi-Cache': 'hit', 'Cache-Control': 'private, max-age=' + CACHE_TTL });
        }
      } catch (e) { /* 캐시 오류는 무시하고 새로 부른다 */ }
    }

    let up;
    try {
      up = await fetchUpstream({ origin: originPt, destination: destPt, waypoints: waypoints, priority: priority }, env);
    } catch (err) {
      const aborted = err && (err.name === 'AbortError' || /abort/i.test(String(err.message || '')));
      return json({ ok: false, error: aborted ? 'timeout' : 'upstream_fail' }, 504, origin, allow);
    }
    if (up.status === 429) {
      return json({ ok: false, error: 'quota' }, 503, origin, allow);
    }
    if (!up.body || !up.body.routes || !up.body.routes.length) {
      return json({ ok: false, error: 'upstream_' + up.status }, 502, origin, allow);
    }
    const route = up.body.routes[0];
    if (route.result_code !== 0) {
      /* 104: 출발·도착이 5m 이내, 101/103: 주변 도로 탐색 실패 — 앱은 근사치로 넘어간다 */
      return json({ ok: false, error: 'route_' + route.result_code, message: route.result_msg || '' }, 422, origin, allow);
    }
    const sum = route.summary || {};
    const fare = sum.fare || {};
    const body = {
      ok: true,
      distance: Math.round(Number(sum.distance) || 0),
      duration: Math.round(Number(sum.duration) || 0),
      toll: Math.max(0, Math.round(Number(fare.toll) || 0)),
      taxi: Math.max(0, Math.round(Number(fare.taxi) || 0)),
      priority: sum.priority || priority,
      waypoints: wps.length,
      sections: (route.sections || []).length,
      roads: collectRoads(route),
      at: Date.now()
    };
    if (cache && body.distance > 0) {
      try {
        await cache.put(cacheKeyUrl, new Response(JSON.stringify(body), {
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'max-age=' + CACHE_TTL }
        }));
      } catch (e) {}
    }
    return json(body, 200, origin, allow, { 'X-Navi-Cache': 'miss', 'Cache-Control': 'private, max-age=' + CACHE_TTL });
  }
};
