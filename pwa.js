/* 뭐타 — PWA 등록·설치 안내·오프라인 표시
 * index.html은 <head>에서 이 파일만 불러옵니다. 화면 마크업은 건드리지 않고
 * 필요한 요소를 여기서 만들어 붙입니다.
 */
(function () {
  'use strict';

  var HIDE_KEY = 'yeoga.install.dismissed.v1';
  var BANNER_DELAY = 1400;

  /* 네이티브 앱(Capacitor) 안에서는 홈 화면 설치 안내와 서비스 워커를 쓰지 않습니다.
   * 앱은 이미 설치된 상태이고, 화면 자산은 기기 안에서 바로 읽기 때문입니다. */
  var NATIVE_APP = false;
  try {
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function') {
      NATIVE_APP = window.Capacitor.isNativePlatform() === true;
    } else if (/^capacitor:/.test(window.location.protocol) ||
               (window.location.hostname === 'localhost' && window.location.port === '')) {
      NATIVE_APP = true;
    }
  } catch (e) {}
  var standalone = false;
  try {
    standalone = window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.navigator.standalone === true;
  } catch (e) {}

  function ls(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch (e) {}
    return null;
  }

  function isIOS() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    // iPadOS 13+ 는 Mac으로 보이지만 터치가 있음
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  function isMobile() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  }

  var ICON_SHARE =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M8.2 6.4 12 2.6l3.8 3.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M6 10.5H4.8A1.8 1.8 0 0 0 3 12.3v7A1.8 1.8 0 0 0 4.8 21h14.4a1.8 1.8 0 0 0 1.8-1.8v-7a1.8 1.8 0 0 0-1.8-1.8H18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var ICON_ADD =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.6" y="4.4" width="16.8" height="15.2" rx="4" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M12 8.6v6M9 11.6h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  /* 설치 배너 타일 — 사이트 상단과 같은 3안 심볼(두 갈래가 한 점으로 합쳐진다) */
  var BRAND_MARK =
    '<svg viewBox="12 11.5 40.5 40.5" fill="none" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="ygA" x1="16.46" y1="18.94" x2="44" y2="31.14" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="#0684FD"/><stop offset="1" stop-color="#05AFBC"/></linearGradient>' +
    '<linearGradient id="ygB" x1="16.46" y1="44.6" x2="44" y2="31.14" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="#04BD78"/><stop offset="1" stop-color="#05B0B4"/></linearGradient>' +
    '</defs>' +
    '<path fill="none" d="M16.46 18.94h10.04c8 0 9 12.2 16.5 12.2" stroke="url(#ygA)" stroke-width="3.68" stroke-linecap="round"/>' +
    '<path fill="none" d="M16.46 44.6h10.04c8 0 9-12.2 16.5-12.2" stroke="url(#ygB)" stroke-width="3.68" stroke-linecap="round"/>' +
    '<circle cx="16.46" cy="18.94" r="3.85" fill="#0684FD"/>' +
    '<circle cx="16.46" cy="44.6" r="3.85" fill="#04BD78"/>' +
    '<circle cx="47.37" cy="31.14" r="4.85" fill="#04BD78"/>' +
    '</svg>';
  var ICON_CLOSE =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';

  function injectStyle() {
    if (document.getElementById('yg-pwa-style')) return;
    var st = document.createElement('style');
    st.id = 'yg-pwa-style';
    st.textContent = [
      '.yg-install{position:fixed;left:50%;transform:translateX(-50%) translateY(12px);',
      'bottom:calc(84px + env(safe-area-inset-bottom));width:calc(100% - 24px);max-width:516px;z-index:64;',
      'display:flex;align-items:center;gap:10px;padding:10px 10px 10px 12px;background:var(--glass,rgba(255,255,255,.78));',
      '-webkit-backdrop-filter:blur(22px) saturate(180%);backdrop-filter:blur(22px) saturate(180%);',
      'border:.5px solid var(--glass-line,rgba(255,255,255,.55));border-radius:18px;box-shadow:0 12px 34px -16px rgba(0,0,0,.28),0 1px 2px rgba(0,0,0,.04);',
      'opacity:0;pointer-events:none;transition:opacity .22s ease,transform .22s ease;',
      'font-family:inherit;text-align:left}',
      '.yg-install.is-on{opacity:1;pointer-events:auto;transform:translateX(-50%) translateY(0)}',
      '.yg-install .yg-ic{flex:0 0 auto;width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;',
      'background:#FEFCFA;border:.5px solid rgba(17,24,39,.10);color:var(--on-accent,#231402)}',
      '.yg-install .yg-ic svg{width:26px;height:26px}',
      '.yg-install .yg-tx{flex:1 1 auto;min-width:0}',
      '.yg-install b{display:block;font-size:12.8px;font-weight:800;color:var(--ink,#111827);letter-spacing:-.02em;line-height:1.35}',
      '.yg-install span{display:block;font-size:11.4px;font-weight:600;color:var(--ink2,#6B7280);letter-spacing:-.02em;line-height:1.4;margin-top:1px}',
      '.yg-install .yg-go{flex:0 0 auto;border:0;border-radius:999px;background:var(--ink,#111827);color:var(--bg,#FFFFFF);font-family:inherit;',
      'font-size:12.2px;font-weight:800;padding:8px 13px;cursor:pointer}',
      '.yg-install .yg-go:active{transform:scale(.97)}',
      '.yg-install .yg-x{flex:0 0 auto;border:0;background:transparent;color:var(--ink3,#9CA3AF);width:30px;height:30px;padding:0;',
      'display:flex;align-items:center;justify-content:center;cursor:pointer;border-radius:999px}',
      '.yg-install .yg-x svg{width:16px;height:16px}',
      '.yg-install .yg-x:active{background:var(--press,rgba(120,120,128,.14))}',
      '.yg-offline{position:fixed;top:calc(64px + env(safe-area-inset-top));left:50%;transform:translateX(-50%) translateY(-8px);',
      'z-index:70;max-width:calc(100% - 24px);display:flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;',
      'background:#231402;color:#FFF7E6;font-size:11.6px;font-weight:700;letter-spacing:-.02em;white-space:nowrap;',
      'overflow:hidden;text-overflow:ellipsis;opacity:0;pointer-events:none;transition:opacity .2s ease,transform .2s ease;',
      'box-shadow:0 10px 24px -14px rgba(17,24,39,.5)}',
      '.yg-offline.is-on{opacity:1;transform:translateX(-50%) translateY(0)}',
      '.yg-offline i{width:7px;height:7px;border-radius:50%;background:#FFC93C;flex:0 0 auto;display:block}',
      '@media print{.yg-install,.yg-offline{display:none!important}}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- 서비스 워커 ---------- */
  function setupServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    var reloading = false;
    var hadController = !!navigator.serviceWorker.controller;

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; } // 첫 설치에는 새로고침 불필요
      if (reloading) return;
      reloading = true;
      /* 새 셸로 바뀌며 저절로 새로고침될 때는 스플래시를 다시 띄우지 않는다(스플래시가 두 번 뜨던 원인) */
      try { window.sessionStorage.setItem('yeoga.splash.skip', '1'); } catch (e) {}
      window.location.reload();
    });

    navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' })
      .then(function (reg) {
        function activateWaiting() {
          if (reg.waiting) { reg.waiting.postMessage('SKIP_WAITING'); return; }
          if (reg.installing) {
            reg.installing.addEventListener('statechange', function () {
              if (reg.waiting) reg.waiting.postMessage('SKIP_WAITING');
            });
          }
        }
        reg.addEventListener('updatefound', activateWaiting);
        activateWaiting();

        var last = 0;
        function ping() {
          var now = Date.now();
          if (now - last < 60000) return;
          last = now;
          reg.update().catch(function () {});
        }
        window.setTimeout(ping, 2500);
        window.addEventListener('online', ping);
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') ping();
        });
      })
      .catch(function () { /* 등록 실패해도 사이트는 그대로 동작 */ });
  }

  /* ---------- 오프라인 표시 ---------- */
  function setupOffline() {
    injectStyle();
    var pill = document.createElement('div');
    pill.className = 'yg-offline';
    pill.setAttribute('role', 'status');
    pill.setAttribute('aria-live', 'polite');
    pill.innerHTML = '<i aria-hidden="true"></i><span>오프라인 · 저장된 화면을 보여드려요</span>';
    /* 온라인일 때는 화면에 보이지 않는 것과 같이 읽기 도구에도 숨긴다 */
    pill.setAttribute('aria-hidden', 'true');
    document.body.appendChild(pill);

    var probeOk = true;

    function apply() {
      var off = (navigator.onLine === false) || (probeOk === false);
      pill.classList.toggle('is-on', off);
      pill.setAttribute('aria-hidden', off ? 'false' : 'true');
    }

    // 실제 연결 확인: 서비스 워커가 있으면 이 경로에서 온라인 여부(JSON)를 받습니다.
    // 서비스 워커가 아직 없으면 네트워크 요청을 만들지 않고 navigator.onLine 만 봅니다.
    function probe() {
      if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
        return Promise.resolve(navigator.onLine !== false);
      }
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = window.setTimeout(function () { if (ctrl) ctrl.abort(); }, 4000);
      return fetch('./__yeoga_net_probe', {
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        window.clearTimeout(timer);
        if (!res || !res.ok) return false;
        return res.json().then(function (body) { return !!body && body.online === true; })
          .catch(function () { return false; });
      }).catch(function () {
        window.clearTimeout(timer);
        return false;
      });
    }

    function runProbe() {
      probe().then(function (ok) {
        /* 연결은 살아 있는데 한 번 실패했다고 바로 오프라인으로 단정하지 않고 한 번 더 확인한다 */
        if (!ok && navigator.onLine !== false) {
          window.setTimeout(function () {
            probe().then(function (ok2) { probeOk = ok2; apply(); });
          }, 1200);
          return;
        }
        probeOk = ok;
        apply();
      });
    }

    window.addEventListener('online', function () { apply(); runProbe(); });
    window.addEventListener('offline', apply);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { apply(); runProbe(); }
    });
    apply();
    runProbe();
    [1500, 4500].forEach(function (ms) { window.setTimeout(runProbe, ms); });
  }

  /* ---------- 설치 안내 ---------- */
  function setupInstall() {
    if (standalone) return;
    if (ls(HIDE_KEY) === '1') return;
    if (!isMobile()) return;

    var deferred = null;
    var shown = false;

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferred = e;
      show();
    });
    window.addEventListener('appinstalled', function () {
      ls(HIDE_KEY, '1');
      hide();
    });

    function build(kind) {
      injectStyle();
      var el = document.createElement('div');
      el.className = 'yg-install';
      el.id = 'yg-install';
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', '홈 화면에 추가 안내');
      var title, sub, action = '';
      if (kind === 'android') {
        title = '뭐타를 홈 화면에 추가';
        sub = '앱처럼 한 번에 열 수 있어요.';
        action = '<button class="yg-go" type="button">설치</button>';
      } else {
        title = '뭐타를 홈 화면에 추가';
        sub = 'Safari 공유 버튼 → 홈 화면에 추가';
      }
      el.innerHTML =
        '<div class="yg-ic" aria-hidden="true">' + BRAND_MARK + '</div>' +
        '<div class="yg-tx"><b>' + title + '</b><span>' + sub + '</span></div>' +
        action +
        '<button class="yg-x" type="button" aria-label="설치 안내 닫기">' + ICON_CLOSE + '</button>';
      document.body.appendChild(el);
      return el;
    }

    function hide() {
      var el = document.getElementById('yg-install');
      if (el) {
        el.classList.remove('is-on');
        window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
      }
    }

    function show() {
      if (shown) return;
      shown = true;
      var kind = deferred ? 'android' : 'ios';
      var el = document.getElementById('yg-install') || build(kind);
      el.querySelector('.yg-x').addEventListener('click', function () {
        ls(HIDE_KEY, '1');
        hide();
      });
      var go = el.querySelector('.yg-go');
      if (go) {
        go.addEventListener('click', function () {
          if (!deferred) return;
          deferred.prompt();
          deferred.userChoice.then(function (res) {
            if (res && res.outcome === 'accepted') ls(HIDE_KEY, '1');
            deferred = null;
            hide();
          }).catch(function () { hide(); });
        });
      }
      // 레이아웃이 잡힌 다음에 슬라이드 인
      window.requestAnimationFrame(function () { el.classList.add('is-on'); });
    }

    function start() {
      if (deferred) { show(); return; }          // Android: 설치 프롬프트를 잡았을 때
      if (isIOS()) { window.setTimeout(show, BANNER_DELAY); }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
    window.addEventListener('load', function () { window.setTimeout(start, BANNER_DELAY); });
  }

  if (!NATIVE_APP) setupServiceWorker();
  if (document.body) {
    setupOffline();
    if (!NATIVE_APP) setupInstall();
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      setupOffline();
      if (!NATIVE_APP) setupInstall();
    });
  }
})();
