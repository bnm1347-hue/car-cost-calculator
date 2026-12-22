/* 뭐타 — 서비스 워커
 * 앱 셸(index.html·assets/mwota-* CSS/JS·manifest·아이콘·pwa.js)만 캐시하고, 지도 타일·외부 API는 건드리지 않습니다.
 * HTML은 캐시에 있으면 곧바로 그려 스플래시가 늦지 않게 하고, 뒤에서 새 HTML을 받아
 * 캐시를 갱신합니다(다음 실행부터 최신). 캐시가 없을 때만 네트워크를 기다립니다.
 * 배포하면 아래 VERSION을 올리면 이전 캐시가 지워지고 새 셸이 설치됩니다.
 */
const VERSION = '2026-12-22-234';
const CACHE = 'yeoga-shell-' + VERSION;
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './pwa.js',
  './auth.js',
  './cloud.js',
  /* index.html 에서 분리한 스타일·스크립트 — index.html 의 ?v= 와 같은 버전을 씁니다 */
  './assets/mwota-splash.css?v=2026-12-22-234',
  './assets/mwota-search.css?v=2026-12-22-234',
  './assets/mwota-main.css?v=2026-12-22-234',
  './assets/mwota-theme.css?v=2026-12-22-234',
  './assets/mwota-ledger.css?v=2026-12-22-234',
  './assets/mwota-motion.css?v=2026-12-22-234',
  './assets/mwota-sharecard.css?v=2026-12-22-234',
  './assets/mwota-ui-v2.css?v=2026-12-22-234',
  './assets/mwota-recent-routes.css?v=2026-12-22-234',
  './assets/mwota-boot-theme.js?v=2026-12-22-234',
  './assets/mwota-dong-dict.js?v=2026-12-22-234',
  './assets/mwota-engine.js?v=2026-12-22-234',
  './assets/mwota-app.js?v=2026-12-22-234',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './img/modes/car.png',
  './img/modes/ev.png',
  './img/modes/taxi.png',
  './img/modes/cbus.png',
  './img/modes/bus.png',
  './img/modes/sub.png',
  './img/modes/ktx.png',
  './img/modes/srt.png',
  './img/modes/air.png',
  './img/ui/piggy.png',
  './img/ui/coin.png'
];
const NAV_TIMEOUT = 3500;
// pwa.js 가 실제 연결 여부를 확인할 때 부르는 가벼운 경로 (항상 200, 본문의 online 값으로 판단)
const PROBE_PATH = '/__yeoga_net_probe';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(SHELL.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((key) => key.startsWith('yeoga-shell-') && key !== CACHE)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

// 출발 전 알림을 누르면 앱을 연다 (이미 열린 창이 있으면 그 창으로)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.indexOf(scope) === 0 && 'focus' in c) {
        try { await c.focus(); return; } catch (e) {}
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(scope);
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  // 지도 타일·카카오/네이버/OSRM 등 다른 출처는 캐시하지 않고 네트워크 그대로
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/car-cost-calculator/') !== 0) return;
  // car-check 하위 경로는 서비스워커가 일절 가로채지 않고 무조건 원본 네트워크로 통과
  if (url.pathname.indexOf('/car-cost-calculator/car-check/') === 0) return;

  // 앱이 실제로 연결돼 있는지 확인하는 가벼운 핑 (화면에 오프라인 안내를 띄울 때 사용)
  if (url.pathname.slice(-PROBE_PATH.length) === PROBE_PATH) {
    event.respondWith(pingResponse());
    return;
  }

  if (req.mode === 'navigate') {
    /* 앱 화면(index.html·루트)만 캐시에서 바로 내보낸다. 개인정보 처리방침 같은 다른 문서는 그대로 네트워크.
       주의: 이 저장소 안의 다른 폴더(/car-check/ 처럼 '/'로 끝나는 주소)는 이 앱의 화면이 아니므로
       절대 뭐타 화면으로 덮지 않는다. scope 경로와 정확히 일치할 때만 앱 셸을 쓴다. */
    const scopePath = new URL(self.registration.scope).pathname;
    const shellNav = url.pathname === scopePath || url.pathname === scopePath + 'index.html';
    event.respondWith(navigationShell(req, event, shellNav));
    return;
  }
  event.respondWith(cacheFirst(req));
});

async function pingResponse() {
  // 항상 200 + JSON. 콘솔에 404/504 오류를 남기지 않으려고 실패도 200으로 돌려줍니다.
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  let online = false;
  try {
    const res = await withTimeout(
      fetch(new Request('./manifest.webmanifest', { cache: 'no-store', credentials: 'same-origin' })),
      3000
    );
    online = !!(res && res.ok);
  } catch (err) {
    online = false;
  }
  return new Response(JSON.stringify({ online: online }), { status: 200, headers: headers });
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

/* 화면(index.html)은 캐시에서 곧바로 내보내 스플래시가 네트워크를 기다리지 않게 하고,
   새 HTML은 뒤에서 받아 다음 실행을 위해 캐시를 갱신합니다. 캐시가 없을 때만 네트워크를 기다립니다. */
function navigationShell(req, event, shellNav) {
  let release;
  const cacheRead = new Promise((resolve) => { release = resolve; });

  const fresh = (async () => {
    const res = await withTimeout(
      fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'follow' })),
      NAV_TIMEOUT
    );
    await cacheRead;   /* 이 화면에 캐시를 먼저 쓴 뒤에 갱신한다 */
    if (shellNav && res && res.ok) {
      const cache = await caches.open(CACHE);
      cache.put('./index.html', res.clone()).catch(() => {});
    }
    return res;
  })().catch(() => null);

  event.waitUntil(fresh.then(() => {}));

  return (async () => {
    let cached = null;
    try {
      const cache = await caches.open(CACHE);
      cached = await cache.match(req, { ignoreSearch: true });
      if (!cached && shellNav) cached = await cache.match('./index.html');
    } catch (err) {}
    release();
    if (cached) return cached;
    const res = await fresh;
    if (res && res.ok) return res;
    return shellNav ? offlinePage() : new Response('', { status: 504, statusText: 'offline' });
  })();
}

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="ko"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>뭐타 — 오프라인</title></head>' +
    '<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,\'Apple SD Gothic Neo\',sans-serif;' +
    'display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;text-align:center;color:#111827">' +
    '<div><p style="font-size:16px;font-weight:800;margin:0 0 8px">지금은 오프라인이에요</p>' +
    '<p style="font-size:13px;color:#6B7280;margin:0">연결되면 다시 열어 주세요.</p></div></body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.ok && res.type === 'basic') {
      cache.put(req, res.clone()).catch(() => {});
    }
    return res;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'offline' });
  }
}
