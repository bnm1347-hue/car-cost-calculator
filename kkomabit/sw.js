/* 꼬마빛 — 서비스 워커 (오프라인 재생)
 * 앱 셸(HTML·첫화면 그림·아이콘·소리 25개, 약 0.5MB)을 설치 때 모두 받아 두고,
 * 한 번 열어 둔 뒤에는 인터넷 없이도 홈 화면 앱이 그대로 열리고 소리도 난다.
 * 배포하면 아래 VERSION 을 올리면 이전 캐시가 지워진다.
 */
const VERSION = '2026-12-18-5';
const CACHE = 'kkomabit-' + VERSION;
const SHELL = [
  './',
  './index.html',
  './splash.jpg',
  './manifest.webmanifest',
  './pwa.js',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png',
  './favicon-32.png',
  './sounds/chime_1.mp3',
  './sounds/chime_2.mp3',
  './sounds/chime_3.mp3',
  './sounds/chime_4.mp3',
  './sounds/chime_5.mp3',
  './sounds/chime_6.mp3',
  './sounds/chime_7.mp3',
  './sounds/drop_1.mp3',
  './sounds/drop_2.mp3',
  './sounds/drop_3.mp3',
  './sounds/hug_step.mp3',
  './sounds/hug_win.mp3',
  './sounds/moon_hum.mp3',
  './sounds/pop_fit.mp3',
  './sounds/puzzle_win.mp3',
  './sounds/rain_loop.mp3',
  './sounds/sprout_1.mp3',
  './sounds/sprout_2.mp3',
  './sounds/sprout_3.mp3',
  './sounds/star_1.mp3',
  './sounds/star_2.mp3',
  './sounds/star_3.mp3',
  './sounds/wood_1.mp3',
  './sounds/wood_2.mp3',
  './sounds/wood_3.mp3'
];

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
      keys.filter((key) => key.startsWith('kkomabit-') && key !== CACHE)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

const MIME = { mp3: 'audio/mpeg', png: 'image/png', jpg: 'image/jpeg', webmanifest: 'application/manifest+json' };

function typeOf(url) {
  const ext = (url.pathname.split('.').pop() || '').toLowerCase();
  return MIME[ext] || null;
}

/* 소리는 사파리가 Range(부분 요청)로 달라고 한다. 캐시해 둔 통짜 파일을 잘라 206 으로 돌려준다. */
async function rangeResponse(req, cached, url) {
  const buf = await cached.arrayBuffer();
  const size = buf.byteLength;
  const type = typeOf(url) || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) {
    return new Response(buf, { status: 200, headers: Object.assign(headers, { 'Content-Length': String(size) }) });
  }
  let start = m[1] === '' ? -1 : parseInt(m[1], 10);
  let end = m[2] === '' ? -1 : parseInt(m[2], 10);
  if (start < 0) {
    const len = end < 0 ? size : Math.min(end, size);
    start = Math.max(0, size - len);
    end = size - 1;
  } else if (end < 0 || end >= size) {
    end = size - 1;
  }
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }
  const chunk = buf.slice(start, end + 1);
  return new Response(chunk, {
    status: 206,
    statusText: 'Partial Content',
    headers: Object.assign(headers, {
      'Content-Length': String(chunk.byteLength),
      'Content-Range': 'bytes ' + start + '-' + end + '/' + size
    })
  });
}

async function fromCacheThenNet(req, url) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(url.pathname);
  const hasRange = req.headers.has('range');
  if (cached) return hasRange ? rangeResponse(req, cached, url) : cached;
  try {
    const res = await fetch(req);
    if (res && res.ok && !hasRange) {
      const copy = res.clone();
      cache.put(url.pathname, copy).catch(() => {});
    }
    return res;
  } catch (e) {
    return new Response('오프라인이라 이 소리를 불러오지 못했어요.', {
      status: 504, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope).pathname;
  if (url.pathname.indexOf(scope) !== 0) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          cache.put('./index.html', res.clone()).catch(() => {});
        }
        return res;
      } catch (e) {
        const cached = (await cache.match('./index.html')) || (await cache.match('./'));
        return cached || new Response('오프라인이에요. 한 번 열어 둔 뒤에는 인터넷 없이도 열립니다.', {
          status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  event.respondWith(fromCacheThenNet(req, url));
});
