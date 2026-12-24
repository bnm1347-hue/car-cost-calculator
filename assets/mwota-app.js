/* 뭐타 — 앱 UI·상태·동작(APP) (index.html 인라인 <script>에서 분리 · 단일 IIFE, 클래식 스크립트로 전역 스코프 유지) */
/* ==================== APP ==================== */
(function () {
  'use strict';

  /* ---------- 완전 종료 초기화(sessionStorage) ----------
     잠깐 홈·다른 앱에 다녀온 동안(같은 세션)은 그대로 남고,
     앱을 완전히 끄거나 탭을 닫으면 자동으로 비워진다.
     영구 데이터(로그인·테마·일정·절약·가계부·여행 기록·즐겨찾기·설정)는 localStorage 그대로 둔다. */
  var SESS_STATE_KEY = 'trip.session.v1';
  function sessOk() { try { return typeof sessionStorage !== 'undefined' && !!sessionStorage; } catch (e) { return false; } }
  function sessGet(k) { try { if (sessOk()) { return sessionStorage.getItem(k); } } catch (e) {} return null; }
  function sessSet(k, v) { try { if (sessOk()) { sessionStorage.setItem(k, v); return true; } } catch (e) {} return false; }
  function sessDel(k) { try { if (sessOk()) { sessionStorage.removeItem(k); } } catch (e) {} }
  /* 예전 버전이 localStorage에 남긴 임시값 — 더 이상 읽지 않게 한 번 지운다 */
  var LEGACY_LOCAL_KEYS = ['trip.ui.v1', 'trip.sort.v1', 'trip.booktab.v1', 'trip.recentPlaces.v1', 'trip.recent.v1', 'motta.transit.v1'];
  function dropLegacyLocal() {
    try { for (var i = 0; i < LEGACY_LOCAL_KEYS.length; i++) { localStorage.removeItem(LEGACY_LOCAL_KEYS[i]); } } catch (e) {}
  }

  /* ---------- 5대 모션(공통): GPU 전용 — transform·opacity 만, 무거운 blur 금지 ---------- */
  var MOTION_REDUCE = null;
  function motionReduced() {
    try {
      if (MOTION_REDUCE === null) {
        var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        MOTION_REDUCE = !!(mq && mq.matches);
        if (mq && mq.addEventListener) { mq.addEventListener('change', function (e) { MOTION_REDUCE = !!e.matches; }); }
      }
      return !!MOTION_REDUCE;
    } catch (e) { return false; }
  }
  /* ② 숫자 롤링 — 글자 속 숫자만 0.32초 동안 이전 값에서 새 값으로 굴러가듯 (rAF 한 번, 끝나면 정지) */
  function rollNum(el, text) {
    if (!el) { return; }
    text = String(text == null ? '' : text);
    if (motionReduced()) { el.textContent = text; el.__rollTarget = null; return; }
    var m = text.match(/[0-9][0-9,]*(?:\.[0-9]+)?/);
    if (!m) { el.textContent = text; el.__rollTarget = null; return; }
    var to = parseFloat(m[0].replace(/,/g, ''));
    if (!isFinite(to)) { el.textContent = text; return; }
    var dec = (m[0].split('.')[1] || '').length;
    var fmt = function (v) {
      var t = dec > 0 ? v.toFixed(dec) : String(Math.round(v));
      var pp = t.split('.');
      pp[0] = pp[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return text.slice(0, m.index) + pp.join('.') + text.slice(m.index + m[0].length);
    };
    var from = (typeof el.__rollFrom === 'number' && isFinite(el.__rollFrom)) ? el.__rollFrom : null;
    if (el.__rollTarget === to) { if (!el.__rollRaf) { el.textContent = text; } return; }   /* 같은 값으로 다시 그릴 땐 건드리지 않는다 */
    if (el.__rollRaf) { try { cancelAnimationFrame(el.__rollRaf); } catch (e) {} el.__rollRaf = 0; }
    el.__rollFrom = to; el.__rollTarget = to;
    if (from === null || from === to) { el.textContent = text; return; }
    var t0 = 0, DUR = 320;
    var step = function (ts) {
      if (!t0) { t0 = ts || 1; }
      var p = Math.min(1, ((ts || t0) - t0) / DUR);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) { el.__rollRaf = requestAnimationFrame(step); }
      else { el.__rollRaf = 0; el.textContent = fmt(to); }
    };
    el.__rollRaf = requestAnimationFrame(step);
  }
  /* ① 슬라이딩 알약 — 하단 탭·세그먼트 선택 표시가 미끄러지듯 이동 */
  function setupSlidePill(box) {
    if (!box || box.__slideInit || box.classList.contains('no-slide')) { return; }
    box.__slideInit = true;
    box.classList.add('has-slide');
    var pill = document.createElement('span');
    pill.className = 'slide-pill';
    pill.setAttribute('aria-hidden', 'true');
    if (box.insertBefore) { box.insertBefore(pill, box.firstChild); }
    var move = function (animate) {
      var on = box.querySelector('.is-on');
      if (!on || on.hidden || !on.offsetWidth) { pill.style.opacity = '0'; return; }
      pill.style.opacity = '1';
      if (!animate) { pill.style.transition = 'none'; }
      pill.style.width = on.offsetWidth + 'px';
      pill.style.height = on.offsetHeight + 'px';
      pill.style.transform = 'translate3d(' + on.offsetLeft + 'px,' + on.offsetTop + 'px,0)';
      if (!animate) { var w0 = pill.offsetWidth; pill.style.transition = ''; }
    };
    try {
      var mo = new MutationObserver(function () { requestAnimationFrame(function () { move(true); }); });
      mo.observe(box, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    } catch (e) {}
    if (typeof ResizeObserver !== 'undefined') {
      try { new ResizeObserver(function () { move(false); }).observe(box); } catch (e) {}
    }
    requestAnimationFrame(function () { move(false); });
    box.__slideMove = move;
  }
  function initSlidePills() {
    var boxes = document.querySelectorAll('.tabbar, .seg');
    for (var i = 0; i < boxes.length; i++) { setupSlidePill(boxes[i]); }
  }

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 아이콘 — 인라인 SVG(단색 라인), 외부 이미지 없음 ---------- */
  var ICO = {
    car: '<path d="M4.6 16.3v-2.7c0-.45.28-.85.68-.98l1.62-.66 1.82-2.46c.28-.38.7-.6 1.18-.6h4.2c.48 0 .9.22 1.18.6l1.82 2.46 1.62.66c.4.13.68.53.68.98v2.7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.3 13.7h15.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><circle cx="7.9" cy="16.4" r="1.65" stroke="currentColor" stroke-width="1.4"/><circle cx="16.1" cy="16.4" r="1.65" stroke="currentColor" stroke-width="1.4"/>',
    ev: '<path d="M12.7 3.4 7.3 12.4h3.7l-.6 8.2 5.4-9.3h-3.7z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    ktx: '<rect x="5.9" y="3.5" width="12.2" height="12.4" rx="3.8" stroke="currentColor" stroke-width="1.4"/><path d="M5.9 11.4h12.2M9.8 6h4.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><circle cx="8.9" cy="13.8" r=".85" stroke="currentColor" stroke-width="1.35"/><circle cx="15.1" cy="13.8" r=".85" stroke="currentColor" stroke-width="1.35"/><path d="M8.7 15.9 7.3 19.7M15.3 15.9l1.4 3.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    bus: '<rect x="4.8" y="4.1" width="14.4" height="12.2" rx="3.2" stroke="currentColor" stroke-width="1.4"/><path d="M4.8 10.4h14.4" stroke="currentColor" stroke-width="1.35"/><circle cx="8.3" cy="13.4" r=".85" stroke="currentColor" stroke-width="1.35"/><circle cx="15.7" cy="13.4" r=".85" stroke="currentColor" stroke-width="1.35"/><path d="M8.1 16.3l-.8 2.6M15.9 16.3l.8 2.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    air: '<path d="M12 3.5c.5 0 .9.42.9.9v4.2l5.4 3.1c.28.16.42.4.42.68v1.1l-5.82-1.62v3.74l1.75 1.35v1.18L12 19.3l-2.65.83v-1.18l1.75-1.35v-3.74L5.28 15.5v-1.1c0-.28.14-.52.42-.68l5.4-3.1V4.4c0-.48.4-.9.9-.9z" stroke="currentColor" stroke-width="1.38" stroke-linecap="round" stroke-linejoin="round"/>',
    kakao: '<path d="M12 20.3c3.5-3.3 5.5-6.1 5.5-8.7a5.5 5.5 0 0 0-11 0c0 2.6 2 5.4 5.5 8.7z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><circle cx="12" cy="11.4" r="1.95" stroke="currentColor" stroke-width="1.9"/>',
    naver: '<path d="M8.7 16.6V7.4l6.6 9.2V7.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    tmap: '<path d="M7.2 8.1h9.6M12 8.1v8.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    korail: '<rect x="5.8" y="3.4" width="12.4" height="12.4" rx="3.5" stroke="currentColor" stroke-width="1.9"/><path d="M5.8 11.5h12.4" stroke="currentColor" stroke-width="1.9"/><circle cx="9" cy="13.9" r="1" fill="currentColor"/><circle cx="15" cy="13.9" r="1" fill="currentColor"/><path d="M8.8 15.9 7.4 19.8M15.2 15.9l1.4 3.9" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    tmoney: '<rect x="4.2" y="4" width="15.6" height="12.6" rx="3.2" stroke="currentColor" stroke-width="1.9"/><path d="M4.2 10.4h15.6" stroke="currentColor" stroke-width="1.9"/><circle cx="8.3" cy="13.6" r="1" fill="currentColor"/><circle cx="15.7" cy="13.6" r="1" fill="currentColor"/><path d="M8.1 16.6l-1 2.7M15.9 16.6l1 2.7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    parking: '<path d="M9.7 16.7V7.3h3.5a3 3 0 0 1 0 6H9.7" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
    taxi: '<path d="M4.6 16.3v-2.5c0-.4.2-.75.58-.93l1.45-.5 1.75-2.4c.28-.38.68-.57 1.15-.57h4.94c.47 0 .87.19 1.15.57l1.75 2.4 1.45.5c.38.18.58.53.58.93v2.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.3 13.9h15.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><circle cx="7.9" cy="16.4" r="1.6" stroke="currentColor" stroke-width="1.4"/><circle cx="16.1" cy="16.4" r="1.6" stroke="currentColor" stroke-width="1.4"/><path d="M10.3 7.1V5.2h3.4v1.9" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>',
    cbus: '<rect x="4.8" y="4.2" width="14.4" height="12" rx="3" stroke="currentColor" stroke-width="1.4"/><path d="M4.8 10.4h14.4" stroke="currentColor" stroke-width="1.35"/><circle cx="8.3" cy="13.3" r=".85" stroke="currentColor" stroke-width="1.35"/><circle cx="15.7" cy="13.3" r=".85" stroke="currentColor" stroke-width="1.35"/><path d="M8.1 16.2l-.8 2.5M15.9 16.2l.8 2.5M9.5 7.2h5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    sub: '<rect x="5.4" y="3.5" width="13.2" height="12.2" rx="3.4" stroke="currentColor" stroke-width="1.4"/><path d="M5.4 7.4h13.2M5.4 12h13.2M9.5 3.5v3.9M14.5 3.5v3.9" stroke="currentColor" stroke-width="1.35"/><circle cx="9" cy="13.9" r=".85" stroke="currentColor" stroke-width="1.35"/><circle cx="15" cy="13.9" r=".85" stroke="currentColor" stroke-width="1.35"/><path d="M8.7 15.7l-1.2 3M15.3 15.7l1.2 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    srt: '<rect x="5.9" y="3.5" width="12.2" height="12.4" rx="3.8" stroke="currentColor" stroke-width="1.4"/><path d="M5.9 11.4h12.2M9.8 6h4.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><circle cx="8.9" cy="13.8" r=".85" stroke="currentColor" stroke-width="1.35"/><circle cx="15.1" cy="13.8" r=".85" stroke="currentColor" stroke-width="1.35"/><path d="M8.7 15.9 7.3 19.7M15.3 15.9l1.4 3.8M7.5 19.7h9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    chev: '<path d="M9.5 5.6 16 12l-6.5 6.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    web: '<path d="M13.6 5.4h5v5M18.6 5.4 11 13M17 13.8v3.6a1.8 1.8 0 0 1-1.8 1.8H6.4a1.8 1.8 0 0 1-1.8-1.8V8.6a1.8 1.8 0 0 1 1.8-1.8h3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    app: '<rect x="6.3" y="3.2" width="11.4" height="17.6" rx="3.2" stroke="currentColor" stroke-width="1.7"/><path d="M10.3 17.5h3.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    globe: '<circle cx="12" cy="12" r="8.4" stroke="currentColor" stroke-width="1.7"/><path d="M3.6 12h16.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M12 3.6c2.3 2.3 3.5 5.2 3.5 8.4s-1.2 6.1-3.5 8.4c-2.3-2.3-3.5-5.2-3.5-8.4S9.7 5.9 12 3.6z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    pin: '<path d="M12 20.6c3.4-3.2 5.3-5.9 5.3-8.4a5.3 5.3 0 0 0-10.6 0c0 2.5 1.9 5.2 5.3 8.4z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="11.7" r="1.9" stroke="currentColor" stroke-width="1.8"/>',
    edit: '<path d="M15.6 5.2l3.2 3.2M5.6 18.4l.8-3.4 8.2-8.2a1.6 1.6 0 0 1 2.3 0l1.1 1.1a1.6 1.6 0 0 1 0 2.3l-8.2 8.2-3.4.8z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    sun: '<circle cx="12" cy="12" r="4.1" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.2v2.2M12 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.9 5.9l1.6 1.6M16.5 16.5l1.6 1.6M18.1 5.9l-1.6 1.6M7.5 16.5l-1.6 1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    cloudsun: '<circle cx="8.4" cy="8.2" r="2.7" stroke="currentColor" stroke-width="1.7"/><path d="M8.4 3v1.5M3.2 8.2h1.5M4.5 4.3l1.1 1.1M12.3 4.3l-1.1 1.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M9.6 19.6h7.6a3.1 3.1 0 0 0 .3-6.2 4.2 4.2 0 0 0-8-1 3.1 3.1 0 0 0 .1 7.2z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    cloud: '<path d="M6.6 18.4h10a3.6 3.6 0 0 0 .4-7.2 5 5 0 0 0-9.6-1.1 3.6 3.6 0 0 0-.8 8.3z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    rain: '<path d="M6.6 15.2h10a3.5 3.5 0 0 0 .4-7 4.9 4.9 0 0 0-9.4-1 3.5 3.5 0 0 0-1 8z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.6 17.4l-.7 2.6M12 17.4l-.7 2.6M15.4 17.4l-.7 2.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    snow: '<path d="M6.6 15.2h10a3.5 3.5 0 0 0 .4-7 4.9 4.9 0 0 0-9.4-1 3.5 3.5 0 0 0-1 8z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="8.6" cy="18.6" r="1" fill="currentColor"/><circle cx="12" cy="19.6" r="1" fill="currentColor"/><circle cx="15.4" cy="18.6" r="1" fill="currentColor"/>',
    storm: '<path d="M6.6 14.6h10a3.5 3.5 0 0 0 .4-7 4.9 4.9 0 0 0-9.4-1 3.5 3.5 0 0 0-1 8z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.8 15.2l-2.3 3.6h2.4l-.9 2.8 3.1-3.9h-2.5l1-2.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    fog: '<path d="M5.4 9.4h13.2M4.4 13.2h15.2M6.4 17h11.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    star: '<path d="M12 3.9l2.55 5.17 5.7.83-4.13 4.02.98 5.68L12 16.92l-5.1 2.68.98-5.68L3.75 9.9l5.7-.83z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    plug: '<path d="M9 3.4v3.2M15 3.4v3.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6.2 6.6h11.6v3.5a4.4 4.4 0 0 1-4.4 4.4h-2.8a4.4 4.4 0 0 1-4.4-4.4V6.6z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 14.5v2.4a2.6 2.6 0 0 0 2.6 2.6h1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    key: '<circle cx="8.4" cy="8.4" r="3.5" stroke="currentColor" stroke-width="1.8"/><path d="m10.9 10.9 8 8M15.2 15.2l1.9-1.9M17.4 17.4l1.9-1.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
  };
  /* 수단 아이콘은 B안 PNG로 그린다(ICO의 SVG 정의는 되돌리기 쉽게 그대로 남겨 둔다) */
  var MODE_IMG = {
    car: 'img/modes/car.png', ev: 'img/modes/ev.png', taxi: 'img/modes/taxi.png',
    cbus: 'img/modes/cbus.png', bus: 'img/modes/bus.png', sub: 'img/modes/sub.png',
    ktx: 'img/modes/ktx.png', srt: 'img/modes/srt.png', air: 'img/modes/air.png'
  };
  function modeIco(name, cls) {
    var src = MODE_IMG[name];
    if (!src) { return ''; }
    return '<img class="mi' + (cls ? ' ' + cls : '') + '" src="' + src + '" alt="" aria-hidden="true" width="30" height="30" decoding="async">';
  }
  function kIco(name, cls) { return MODE_IMG[name] ? modeIco(name, cls) : ico(name, cls); }
  function ico(name, cls) {
    var d = ICO[name];
    if (!d) { return ''; }
    return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" fill="none" aria-hidden="true">' + d + '</svg>';
  }
  function mountIcons(root) {
    var host = root || document;
    if (!host.querySelectorAll) { return; }
    var nodes = host.querySelectorAll('[data-ico]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-ico');
      if (k && MODE_IMG[k]) { nodes[i].innerHTML = modeIco(k); }
      else if (k && ICO[k]) { nodes[i].innerHTML = ico(k, 'ic'); }
    }
  }

  /* 수단별 타일 톤 (예약 탭보다 옅게) */
  var MODE_TILE = {
    car: { bg: '#FFFBEB', fg: '#D97706' },
    ev: { bg: '#F0FDFA', fg: '#0D9488' },
    ktx: { bg: '#EFF6FF', fg: '#1D4ED8' },
    bus: { bg: '#ECFDF5', fg: '#047857' },
    srt: { bg: '#FAF5FF', fg: '#7E22CE' },
    air: { bg: '#F0F9FF', fg: '#0369A1' },
    taxi: { bg: '#FEF3C7', fg: '#B45309' },
    cbus: { bg: '#F0FDF4', fg: '#15803D' },
    sub: { bg: '#EEF2FF', fg: '#1E40AF' }
  };
  var MODE_SUM = {
    car: '기름값 + 통행료', ev: '충전 요금 + 통행료', ktx: '열차 요금 × 승객',
    srt: '수서발 열차 요금', bus: '버스 요금 × 승객', air: '항공 요금 × 승객',
    taxi: '중형택시 요금 × 대수', cbus: '시내버스 요금 × 인원', sub: '도시철도 운임 × 인원'
  };

  /* 앱스토어·플레이스토어 앱 페이지 (확인된 값만) */
  var STORE = {
    kakao: { ios: 'https://apps.apple.com/kr/app/id304608425', aos: 'https://play.google.com/store/apps/details?id=net.daum.android.map' },
    naver: { ios: 'https://apps.apple.com/kr/app/id311867728', aos: 'https://play.google.com/store/apps/details?id=com.nhn.android.nmap' },
    tmap: { ios: 'https://apps.apple.com/kr/app/id431589174', aos: 'https://play.google.com/store/apps/details?id=com.skt.tmap.ku' },
    korail: { ios: 'https://apps.apple.com/kr/app/id1000558562', aos: 'https://play.google.com/store/apps/details?id=com.korail.talk' },
    tmoney: { ios: 'https://apps.apple.com/kr/app/id957276809', aos: 'https://play.google.com/store/apps/details?id=com.kscc.scxb.mbl' },
    parking: { ios: 'https://apps.apple.com/kr/app/id780174422', aos: 'https://play.google.com/store/apps/details?id=com.parkingshare.mobile' },
    kakaotaxi: { ios: 'https://apps.apple.com/kr/app/id981110422', aos: 'https://play.google.com/store/apps/details?id=com.kakao.taxi' },
    srt: { ios: 'https://apps.apple.com/kr/app/id1350286957', aos: 'https://play.google.com/store/apps/details?id=kr.co.srail.newapp' },
    socar: { ios: 'https://apps.apple.com/kr/app/id515173864', aos: 'https://play.google.com/store/apps/details?id=socar.Socar' },
    skyscanner: { ios: 'https://apps.apple.com/kr/app/id415458524', aos: 'https://play.google.com/store/apps/details?id=net.skyscanner.android.main' },
    bustago: { ios: 'https://apps.apple.com/kr/app/id966782397', aos: 'https://play.google.com/store/apps/details?id=com.ebcard.bustago' },
    greencar: { ios: 'https://apps.apple.com/kr/app/id457792991', aos: 'https://play.google.com/store/apps/details?id=com.greencar' },
    yeogi: { ios: 'https://apps.apple.com/kr/app/id884043462', aos: 'https://play.google.com/store/apps/details?id=kr.goodchoice.abouthere' },
    yanolja: { ios: 'https://apps.apple.com/kr/app/id436731843', aos: 'https://play.google.com/store/apps/details?id=com.cultsstory.yanolja.inside' },
    airbnb: { ios: 'https://apps.apple.com/kr/app/id401626263', aos: 'https://play.google.com/store/apps/details?id=com.airbnb.android' }
  };
  function uaText() {
    return (typeof navigator !== 'undefined' && navigator.userAgent) ? String(navigator.userAgent) : '';
  }
  function isMobileApp() {
    var ua = uaText();
    return /iPhone|iPad|iPod/i.test(ua) || /Android/i.test(ua);
  }
  function storeUrl(key) {
    var s = STORE[key];
    if (!s) { return ''; }
    var ua = uaText();
    if (/iPhone|iPad|iPod/i.test(ua)) { return s.ios || ''; }
    if (/Android/i.test(ua)) { return s.aos || ''; }
    return '';
  }

  var S = {
    trip: {
      preset: 'busan_seoul', km: 400, people: 1, round: false,
      eff: 10.4, unit: 1853, fuel: 'gasoline',
      toll: 18600, tollAuto: true, ktx: 54400, srt: 52900, bus: 43300, air: 70000,
      door: false,
      evEff: 4.3, evUnit: 326, evSpeed: 'fast', evToll: 18600, evTollAuto: true,
      /* 근거리 수단 — 지역 'auto'는 지도에서 고른 출발지 권역을 따른다 */
      taxiRegion: 'auto', taxiNight: false, taxiOut: 'auto', taxiFix: 0,
      cbusRegion: 'auto', cbusFix: 0,
      subRegion: 'auto', subFix: 0,
      gKtx: 'normal', gSrt: 'normal', gBus: 'normal', gAir: 'normal',
      kx: gradeFares('ktx', 54400), sx: gradeFares('srt', 52900), bx: gradeFares('bus', 43300), ax: gradeFares('air', 70000),
      pax: {
        ktx: {adult: 1, youth: 0, senior: 0, child: 0},
        srt: {adult: 1, youth: 0, senior: 0, child: 0},
        bus: {adult: 1, youth: 0, senior: 0, child: 0},
        air: {adult: 1, child: 0}
      },
      paxAuto: {ktx: true, srt: true, bus: true, air: true}
    }
  };

  /* KTX·SRT·고속버스 요금을 사용자가 직접 고쳤는지만 기억한다('custom').
     공시 요금표에 맞는 값인지는 그때그때 요금과 표를 견줘 fareSrcNow()가 판단한다
     — 저장된 값·공유 링크로 들어온 값도 같은 기준으로 표시되게. */
  var FARE_SRC = { ktx: 'est', srt: 'est', bus: 'est' };

  /* 2026-12-02 오피넷 전국 평균 주유소 판매가 (원/L) */
  var FUEL_PRICE = { gasoline: 1853, diesel: 1840, lpg: 1178 };
  /* 2026-08-01부터 적용되는 공공 충전요금 (원/kWh) */
  var EV_PRICE = { slow: 295, mid: 307, fast: 326, ultra: 393 };
  /* 기본값 — 국내 평균 (조사 기준일은 화면 계산 기준 참고) */
  var AVERAGE = { eff: 10.4, unit: 1853, evEff: 4.3, evUnit: 326, fuel: 'gasoline', evSpeed: 'fast' };

  /* 좌석 등급 — 1인 편도 요금 배율 (일반 등급 = 1) */
  function gradesOf(mode) { return GRADES[mode] || GRADES.ktx; }
  function gradeKey(mode) {
    var g = S.trip[mode === 'ktx' ? 'gKtx' : (mode === 'srt' ? 'gSrt' : (mode === 'bus' ? 'gBus' : 'gAir'))];
    var list = gradesOf(mode);
    for (var i = 0; i < list.length; i++) { if (list[i].k === g) { return g; } }
    return 'normal';
  }
  function farePrefix(mode) { return mode === 'ktx' ? 'kx' : (mode === 'srt' ? 'sx' : (mode === 'bus' ? 'bx' : 'ax')); }
  function fareOf(mode) {
    var m = S.trip[farePrefix(mode)] || {};
    var v = m[gradeKey(mode)];
    return isFinite(v) ? v : toNum(S.trip[mode], 0);
  }
  function farePathOf(mode) { return 'trip.' + farePrefix(mode) + '.' + gradeKey(mode); }
  function gradeName(mode) {
    var list = gradesOf(mode), k = gradeKey(mode);
    for (var i = 0; i < list.length; i++) { if (list[i].k === k) { return list[i].n; } }
    return list[0].n;
  }

  /* 등급별 요금 입력칸은 지금 고른 등급의 값을 보여준다 */
  function syncGradeInputs() {
    var pairs = [['ktx', 'tKtx'], ['srt', 'tSrt'], ['bus', 'tBus'], ['air', 'tAir']];
    for (var i = 0; i < pairs.length; i++) {
      var el = $(pairs[i][1]);
      if (!el) { continue; }
      el.setAttribute('data-k', farePathOf(pairs[i][0]));
      var v = fareOf(pairs[i][0]);
      if (isFinite(v)) { el.value = String(v); }
      var lab = $('lbl' + pairs[i][0].charAt(0).toUpperCase() + pairs[i][0].slice(1) + 'Fare');
      if (lab) {
        var list = gradesOf(pairs[i][0]), nm = '일반';
        for (var j = 0; j < list.length; j++) { if (list[j].k === gradeKey(pairs[i][0])) { nm = list[j].n; } }
        lab.textContent = '1인 편도 요금 · ' + nm;
      }
    }
  }

  /* 「뭐 타고 갈까?」에서 고른 수단 ('' 면 최저 비용 자동 선택) */
  var MODE = { sel: '' };

  /* ---------- state helpers ---------- */
  function setPath(path, val) {
    var parts = String(path).split('.'), o = S;
    for (var i = 0; i < parts.length - 1; i++) {
      if (!o[parts[i]]) { o[parts[i]] = {}; }
      o = o[parts[i]];
    }
    o[parts[parts.length - 1]] = val;
  }

  /* ---------- 근거리/장거리 · 지역 자동 선택 ---------- */
  function placeOf(w) {
    if (GEO[w]) { return GEO[w]; }
    if (GEO_LBL[w]) { return { name: GEO_LBL[w] }; }
    return null;
  }

  /* 두 지점이 같이 속한 도시철도 권역 (없으면 '') */
  function subZoneNow() { return subwayZoneBoth(placeOf('from'), placeOf('to')); }

  /* 택시·버스 기본 지역 — 지도에서 고른 곳이 수도권이면 서울, 아니면 부산 */
  function autoRegion() {
    var z = subwayZoneOf(placeOf('from')) || subwayZoneOf(placeOf('to'));
    return (z === 'metro') ? 'seoul' : (z || 'busan');
  }

  function subKeyNow() {
    var r = S.trip.subRegion;
    if (r && r !== 'auto' && SUBWAY_REGIONS[r]) { return r; }
    return subZoneNow();
  }

  function nearNow(km) {
    var k = (km === undefined) ? S.trip.km : km;
    return tripRange(k, DIST.min) === 'near';
  }

  /* 택시 시외(시계외) 할증 — 자동 감지 + 사용자가 직접 켜고 끄기.
     두 장소 글자를 그대로 받아 판단하므로 지도·캘린더 일정 어디서든 같은 규칙을 쓴다 */
  function taxiOutPick(fromText, toText) {
    var mode = (S.trip.taxiOut === 'on' || S.trip.taxiOut === 'off') ? S.trip.taxiOut : 'auto';
    var info = taxiOutOf(fromText, toText);
    var on = (mode === 'on') ? true : ((mode === 'off') ? false : !!info.out);
    return {mode: mode, on: on, auto: !!info.out, known: !!info.known,
            rate: on ? (info.rate || TAXI_OUT_RATE_DEFAULT) : 0,
            fromLabel: info.fromLabel, toLabel: info.toLabel};
  }
  function taxiOutNow() {
    return taxiOutPick(taxiPlaceText(placeOf('from')), taxiPlaceText(placeOf('to')));
  }

  function buildTripInput() {
    return {
      km: S.trip.km, people: S.trip.people, round: S.trip.round,
      eff: S.trip.eff, unit: S.trip.unit, toll: S.trip.toll,
      tollFree: !!S.trip.tollFree,
      tollAuto: S.trip.tollAuto !== false,
      live: liveFareNow(),
      ktx: fareOf('ktx'), srt: fareOf('srt'), bus: fareOf('bus'), air: fareOf('air'),
      evEff: S.trip.evEff, evUnit: S.trip.evUnit, evToll: S.trip.evToll,
      door: !!S.trip.door,
      driveMin: DIST.min > 0 ? DIST.min : 0,
      range: tripRange(S.trip.km, DIST.min),
      dayType: S.trip.dayType === 'weekend' ? 'weekend' : 'weekday',
      depTime: S.trip.depTime || 'normal',
      airAccess: !!S.trip.airAccess, airBag: !!S.trip.airBag,
      taxi: {region: S.trip.taxiRegion === 'auto' ? autoRegion() : S.trip.taxiRegion,
             night: !!S.trip.taxiNight, fix: S.trip.taxiFix, out: taxiOutNow()},
      cbus: {region: S.trip.cbusRegion === 'auto' ? autoRegion() : S.trip.cbusRegion, fix: S.trip.cbusFix},
      sub: {region: S.trip.subRegion, zone: subKeyNow(), fix: S.trip.subFix},
      transit: transitCachedNow(),
      pax: S.trip.pax
    };
  }

  /* ---------- 통행료 (거리 자동 / 직접 입력) ---------- */
  function syncTollUI() {
    var auto = S.trip.tollAuto !== false;
    var evAuto = S.trip.evTollAuto !== false;
    var ha = $('btnTollAuto');
    if (ha) { ha.hidden = auto; }
    var he = $('btnEvTollAuto');
    if (he) { he.hidden = evAuto; }
    var h = $('hTollSub');
    if (h) {
      var liveToll = S.trip.tollFree ? null : liveTollFor(S.trip.km);
      if (S.trip.tollFree) {
        h.innerHTML = '무료도로 선택 · 톨비 <b>0원</b> (고속도로를 타려면 위에서 고속도로를 누르세요)';
      } else {
        h.innerHTML = auto
          ? (liveToll !== null
            ? '카카오내비 실시간 톨비 · 실제 유료도로 기준 → <b>' + comma(S.trip.toll) + '원</b>'
            : '고속도로 이용 기준 자동 계산 · ' + comma(S.trip.km) + 'km × km당 ' + TOLL_PER_KM + '원 → <b>' + comma(S.trip.toll) + '원</b>')
          : '직접 입력한 톨비예요. 거리로 계산하려면 아래 버튼';
      }
    }
    var hv = $('hEv');
    if (hv) {
      hv.innerHTML = evAuto
        ? ((!S.trip.tollFree && liveTollFor(S.trip.km) !== null)
          ? '내 차와 같은 카카오내비 실시간 톨비 (편도 ' + comma(S.trip.evToll) + '원)'
          : '내 차와 같은 기준 · 고속도로 전 구간 이용 (편도 ' + comma(S.trip.evToll) + '원)')
        : '직접 입력한 톨비예요. 위 버튼으로 자동 계산';
    }
  }

  function tollAutoOn(which) {
    var est = tollEstimate(S.trip.km);
    if (which === 'ev') { S.trip.evTollAuto = true; S.trip.evToll = est.toll; }
    else { S.trip.tollAuto = true; S.trip.toll = est.toll; }
    writeInputs();
    render();
    pushUrl();
    toast('거리 기준으로 다시 계산했어요');
  }

  function bindToll() {
    var a = $('btnTollAuto');
    if (a) { a.addEventListener('click', function () { tollAutoOn('car'); }); }
    var b = $('btnEvTollAuto');
    if (b) { b.addEventListener('click', function () { tollAutoOn('ev'); }); }
  }

  /* ---------- 인원 고르기 (1~9명 목록) ---------- */
  var PEOPLE_MAX = 9;
  var PEOPLE_LISTS = [['peopleList', 'btnPeople'], ['peopleList2', 'btnPeople2']];

  function peopleOpen(id, v) {
    var list = $(id), btn = null, i;
    for (i = 0; i < PEOPLE_LISTS.length; i++) { if (PEOPLE_LISTS[i][0] === id) { btn = $(PEOPLE_LISTS[i][1]); } }
    if (!list) { return; }
    var open = (v === undefined) ? !!list.hidden : !!v;
    list.hidden = !open;
    if (btn) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    if (open) {
      /* 다른 목록·정렬은 닫는다 */
      for (i = 0; i < PEOPLE_LISTS.length; i++) {
        if (PEOPLE_LISTS[i][0] === id) { continue; }
        var o = $(PEOPLE_LISTS[i][0]), ob = $(PEOPLE_LISTS[i][1]);
        if (o) { o.hidden = true; }
        if (ob) { ob.setAttribute('aria-expanded', 'false'); }
      }
      sortOpen(false);
    }
    return open;
  }

  function syncPeopleUI() {
    var n = S.trip.people;
    var t1 = $('btnPeopleTx'), t2 = $('btnPeople2Tx');
    if (t1) { t1.textContent = '인원 ' + n + '명'; }
    if (t2) { t2.textContent = n + '명'; }
    for (var i = 0; i < PEOPLE_LISTS.length; i++) {
      var opts = document.querySelectorAll('#' + PEOPLE_LISTS[i][0] + ' [data-people]');
      for (var j = 0; j < opts.length; j++) {
        var on = String(opts[j].getAttribute('data-people')) === String(n);
        opts[j].className = 'sortopt' + (on ? ' is-on' : '');
        opts[j].setAttribute('aria-selected', on ? 'true' : 'false');
      }
    }
  }

  function setPeople(n) {
    var v = clampNum(Math.round(toNum(n, 1)), 1, PEOPLE_MAX);
    S.trip.people = v;
    syncPaxAdults(v);
    peopleOpen('peopleList', false);
    peopleOpen('peopleList2', false);
    writeInputs();
    render();
    pushUrl();
    return v;
  }

  function bindPeople() {
    for (var i = 0; i < PEOPLE_LISTS.length; i++) {
      (function (listId, btnId) {
        var btn = $(btnId), list = $(listId);
        if (btn) {
          btn.addEventListener('click', function (ev) {
            if (ev && ev.preventDefault) { ev.preventDefault(); }
            peopleOpen(listId);
          });
        }
        if (list) {
          list.addEventListener('click', function (ev) {
            var t = ev.target;
            while (t && t !== list && !(t.getAttribute && t.getAttribute('data-people'))) { t = t.parentNode; }
            if (!t || t === list) { return; }
            setPeople(t.getAttribute('data-people'));
          });
        }
      })(PEOPLE_LISTS[i][0], PEOPLE_LISTS[i][1]);
    }
    if (document.addEventListener) {
      document.addEventListener('click', function (ev) {
        var w1 = $('peopleList'), b1 = $('btnPeople'), b2 = $('btnPeople2'), w2 = $('peopleList2'), cp = $('chipPeople');
        var in1 = ev.target && ((w1 && w1.contains && w1.contains(ev.target)) || (b1 && b1.contains && b1.contains(ev.target)) || (cp && cp.contains && cp.contains(ev.target)));
        var in2 = ev.target && ((w2 && w2.contains && w2.contains(ev.target)) || (b2 && b2.contains && b2.contains(ev.target)));
        if (in1 || in2) { return; }
        if (w1) { w1.hidden = true; }
        if (w2) { w2.hidden = true; }
        if (b1) { b1.setAttribute('aria-expanded', 'false'); }
        if (b2) { b2.setAttribute('aria-expanded', 'false'); }
      });
      document.addEventListener('keydown', function (ev) {
        if (!ev || ev.key !== 'Escape') { return; }
        var w1 = $('peopleList'), w2 = $('peopleList2');
        if (w1) { w1.hidden = true; }
        if (w2) { w2.hidden = true; }
      });
    }
  }

  /* ---------- 승객 구성 ---------- */
  var PAX_MAX = 9;
  function paxRows(mode) { return PAX_ROWS[mode] || PAX_ROWS.ktx; }

  function paxText(mode) {
    var rows = paxRows(mode), src = S.trip.pax[mode] || {}, out = [];
    for (var i = 0; i < rows.length; i++) {
      var c = Math.max(0, Math.round(toNum(src[rows[i].k], 0)));
      if (c > 0) { out.push(rows[i].n + ' ' + c); }
    }
    return out.length ? out.join(' · ') : '어른 ' + S.trip.people;
  }

  function paxTotal(mode) {
    var rows = paxRows(mode), src = S.trip.pax[mode] || {}, n = 0;
    for (var i = 0; i < rows.length; i++) {
      n += Math.max(0, Math.round(toNum(src[rows[i].k], 0)));
    }
    return n;
  }

  function syncPaxAdults(n) {
    var modes = ['ktx', 'srt', 'bus', 'air'];
    for (var i = 0; i < modes.length; i++) {
      var m = modes[i];
      if (!S.trip.pax[m]) { S.trip.pax[m] = {}; }
      if (S.trip.paxAuto[m] === false) { continue; }
      /* 다른 칸(청소년·경로·어린이)과 합쳐 5명을 넘지 않게 — 인원이 6명 이상이면 그 수까지 */
      var others = paxTotal(m) - Math.max(0, Math.round(toNum(S.trip.pax[m].adult, 0)));
      var room = Math.max(1, Math.max(PAX_MAX, n) - others);
      S.trip.pax[m].adult = Math.min(n, room);
    }
  }

  function paxLabel(key) {
    var rows = PAX_ROWS.ktx;
    for (var i = 0; i < rows.length; i++) { if (rows[i].k === key) { return rows[i].n; } }
    return key;
  }

  /* 승객 칸 — 누르면 1~5(청소년·경로·어린이는 0~5) 목록이 내려온다 */
  function paxCap(mode) { return Math.max(PAX_MAX, paxTotal(mode)); }

  function paxListOf(btnKey) {
    var lists = document.querySelectorAll('[data-pax-list]');
    for (var i = 0; i < lists.length; i++) {
      if (String(lists[i].getAttribute('data-pax-list')) === String(btnKey)) { return lists[i]; }
    }
    return null;
  }

  function paxBtnOf(btnKey) {
    var btns = document.querySelectorAll('[data-pax-btn]');
    for (var i = 0; i < btns.length; i++) {
      if (String(btns[i].getAttribute('data-pax-btn')) === String(btnKey)) { return btns[i]; }
    }
    return null;
  }

  function paxClose() {
    var lists = document.querySelectorAll('[data-pax-list]');
    for (var i = 0; i < lists.length; i++) {
      lists[i].hidden = true;
      var b = paxBtnOf(lists[i].getAttribute('data-pax-list'));
      if (b) { b.setAttribute('aria-expanded', 'false'); }
    }
  }

  function paxToggle(btn) {
    var key = btn.getAttribute('data-pax-btn');
    var list = paxListOf(key);
    var wasOpen = list ? !list.hidden : false;
    paxClose();
    if (list && !wasOpen) {
      list.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
    }
    return !wasOpen;
  }

  function setPax(mode, key, v) {
    if (!S.trip.pax[mode]) { S.trip.pax[mode] = {}; }
    var cur = Math.max(0, Math.round(toNum(S.trip.pax[mode][key], 0)));
    var val = Math.max(0, Math.round(toNum(v, 0)));
    /* 합계가 5명(인원이 더 많으면 그 수)을 넘는 값은 받지 않는다 */
    if (paxTotal(mode) - cur + val > paxCap(mode)) { return cur; }
    S.trip.pax[mode][key] = val;
    if (key === 'adult') {
      S.trip.paxAuto[mode] = false;
      S.trip.people = clampNum(Math.max(1, val), 1, PEOPLE_MAX);
      syncPaxAdults(S.trip.people);
    }
    paxClose();
    writeInputs();
    render();
    pushUrl();
    return val;
  }

  function syncPaxInputs() {
    var btns = document.querySelectorAll('[data-pax-btn]');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], p = String(b.getAttribute('data-pax-btn')).split('.');
      var mode = p[0], key = p[1];
      var cur = Math.max(0, Math.round(toNum((S.trip.pax[mode] || {})[key], 0)));
      if (b.textContent !== cur + '명') { b.textContent = cur + '명'; }
      b.setAttribute('aria-label', paxLabel(key) + ' ' + cur + '명');
      var list = paxListOf(mode + '.' + key);
      if (!list) { continue; }
      var cap = paxCap(mode), other = paxTotal(mode) - cur;
      var opts = list.querySelectorAll('[data-pax-val]');
      for (var j = 0; j < opts.length; j++) {
        var o = opts[j];
        var v = toNum(o.getAttribute('data-pax-val'), 0);
        var on = (v === cur);
        o.className = 'sortopt' + (on ? ' is-on' : '');
        o.setAttribute('aria-selected', on ? 'true' : 'false');
        /* 5명 목록이 기본 — 인원이 6명 이상일 때만 그 수까지 어른 칸에 보인다 */
        var hide = (v > PAX_MAX) && !(key === 'adult' && v <= S.trip.people);
        o.hidden = hide;
        if (hide) { o.setAttribute('hidden', ''); } else { o.removeAttribute('hidden'); }
        var over = (other + v) > cap;
        o.disabled = over;
        if (over) { o.setAttribute('disabled', ''); } else { o.removeAttribute('disabled'); }
      }
    }
  }

  function bindPax() {
    var boxes = document.querySelectorAll('.pax');
    for (var i = 0; i < boxes.length; i++) {
      (function (box) {
        box.addEventListener('click', function (ev) {
          var node = ev.target, opt = null, btn = null;
          while (node && node !== box) {
            if (node.getAttribute) {
              if (!opt && node.getAttribute('data-pax-val') !== null) { opt = node; }
              if (!btn && node.getAttribute('data-pax-btn')) { btn = node; }
            }
            node = node.parentNode;
          }
          if (opt) {
            var list = opt.parentNode;
            var key = (list && list.getAttribute) ? list.getAttribute('data-pax-list') : '';
            if (key && !opt.disabled) {
              if (ev.preventDefault) { ev.preventDefault(); }
              var pair = String(key).split('.');
              setPax(pair[0], pair[1], opt.getAttribute('data-pax-val'));
            }
            return;
          }
          if (btn) {
            if (ev.preventDefault) { ev.preventDefault(); }
            paxToggle(btn);   /* 한 번에 하나만 열린다 */
          }
        });
      })(boxes[i]);
    }
    /* 바깥을 누르거나 Esc를 누르면 닫기만 한다 */
    if (document.addEventListener) {
      document.addEventListener('click', function (ev) {
        var node = ev.target, inside = false;
        while (node) {
          for (var j = 0; j < boxes.length; j++) { if (node === boxes[j]) { inside = true; } }
          node = node.parentNode;
        }
        if (!inside) { paxClose(); }
      });
      document.addEventListener('keydown', function (ev) {
        if (ev && ev.key === 'Escape') { paxClose(); }
      });
    }
  }

  /* ---------- 화면 설정 저장·복원 (설정은 앱을 다시 열어도 그대로,
     마지막 구간·결과 화면은 sessionStorage — 완전 종료하면 비운다) ---------- */
  var STATE_KEY = 'trip.state.v4';
  var GEO_SAVED = null;   /* loadState가 읽어 둔 마지막 구간 — boot에서 화면에 되살린다 */

  /* 공유 링크(?fl=)·옛 홈 화면 주소에 실려 오는 내 차 값(유종·연비·유가·전비·충전단가·충전방식).
     이 기기에 저장된 내 차 설정이 이미 있으면 링크 값은 무시한다 — 링크를 열었다는 이유로
     내 유종이 바뀌거나 그 값이 저장되면 안 된다(예전 주소 ?fl=lpg 때문에 LPG로 되돌아가던 문제). */
  var CAR_URL_KEYS = { fl: 1, te: 1, tu: 1, ee: 1, eu: 1, es: 1 };
  var STATE_LOADED = false;   /* 이 기기에 저장된 화면 설정을 읽었는지 */

  /* 이 기기에서 마지막으로 저장한 시각 — 계정 동기화가 예전 서버 값을 이 최신 저장 위에 덮지 않게 한다 */
  var LOCAL_WRITE_KEY = 'yeoga.cloud.lw.v1';
  function markLocalWrite(key) {
    if (!storageOk()) { return; }
    try {
      var raw = localStorage.getItem(LOCAL_WRITE_KEY);
      var o = raw ? JSON.parse(raw) : {};
      if (!o || typeof o !== 'object') { o = {}; }
      o[key] = Date.now();
      localStorage.setItem(LOCAL_WRITE_KEY, JSON.stringify(o));
    } catch (e) {}
  }

  function saveState() {
    if (!storageOk()) { return; }
    try {
      var t = S.trip;
      var o = {
        eff: t.eff, unit: t.unit, fuel: t.fuel, toll: t.toll, tollAuto: t.tollAuto !== false,
        evEff: t.evEff, evUnit: t.evUnit, evSpeed: t.evSpeed, evToll: t.evToll, evTollAuto: t.evTollAuto !== false,
        door: !!t.door,
        round: !!t.round,
        people: t.people, pax: t.pax, paxAuto: t.paxAuto,
        gKtx: t.gKtx, gSrt: t.gSrt, gBus: t.gBus, gAir: t.gAir,
        taxiRegion: t.taxiRegion, taxiNight: !!t.taxiNight, taxiOut: t.taxiOut || 'auto', taxiFix: t.taxiFix,
        cbusRegion: t.cbusRegion, cbusFix: t.cbusFix, subRegion: t.subRegion, subFix: t.subFix,
        dayType: t.dayType, depTime: t.depTime || 'normal',
        airAccess: !!t.airAccess, airBag: !!t.airBag
      };
      localStorage.setItem(STATE_KEY, JSON.stringify(o));
      markLocalWrite(STATE_KEY);
      /* 마지막으로 비교하던 구간(출발·경유·도착기)·결과 수단·근거 펼침은 sessionStorage 에 — 완전 종료하면 비운다 */
      sessSet(SESS_STATE_KEY, JSON.stringify({
        mode: (typeof MODE !== 'undefined' && MODE && MODE.sel) ? MODE.sel : '',
        geo: { from: calPlaceSnap(GEO.from), via: calPlaceSnap(GEO.via), to: calPlaceSnap(GEO.to), lbl: { from: GEO_LBL.from || '', via: GEO_LBL.via || '', to: GEO_LBL.to || '' } },
        basisOpen: !!($('basisCard') && (' ' + $('basisCard').className + ' ').indexOf(' is-open ') >= 0)
      }));
      /* 차 값은 두 곳(trip.state.v4·trip.tune.v2)에 나뉘어 저장된다 — 한쪽만 옛 값으로 남지 않게 같이 맞춘다 */
      saveTune();
    } catch (e) {}
  }

  function numOr(v, lo, hi, d) {
    var n = toNum(v, d);
    return (isFinite(n) && n >= lo && n <= hi) ? n : d;
  }

  function loadState() {
    if (!storageOk()) { return false; }
    var o = null;
    try {
      var raw = localStorage.getItem(STATE_KEY);
      if (!raw) { return false; }
      o = JSON.parse(raw);
    } catch (e) { return false; }
    if (!o || typeof o !== 'object') { return false; }
    var t = S.trip;
    if (['gasoline', 'diesel', 'lpg'].indexOf(o.fuel) >= 0) { t.fuel = o.fuel; }
    t.eff = numOr(o.eff, 1, 40, t.eff);
    t.unit = numOr(o.unit, 0, 5000, t.unit);
    t.evEff = numOr(o.evEff, 1, 20, t.evEff);
    t.evUnit = numOr(o.evUnit, 0, 2000, t.evUnit);
    if (['slow', 'mid', 'fast', 'ultra'].indexOf(o.evSpeed) >= 0) { t.evSpeed = o.evSpeed; }
    t.people = Math.round(numOr(o.people, 1, 9, t.people));
    t.toll = numOr(o.toll, 0, 200000, t.toll);
    t.tollAuto = (o.tollAuto === false) ? false : true;
    t.evToll = numOr(o.evToll, 0, 200000, t.evToll);
    t.evTollAuto = (o.evTollAuto === false) ? false : true;
    t.door = !!o.door;
    t.round = !!o.round;
    var modes = { ktx: 'ktx', srt: 'srt', bus: 'bus', air: 'air' };
    for (var m in modes) {
      if (!modes.hasOwnProperty(m)) { continue; }
      if (!o.pax || !o.pax[m]) { continue; }
      var src = o.pax[m], dst = t.pax[m] || (t.pax[m] = {});
      for (var k in src) {
        if (!src.hasOwnProperty(k)) { continue; }
        var v = Math.round(toNum(src[k], 0));
        dst[k] = (isFinite(v) && v >= 0 && v <= 9) ? v : 0;
      }
      if (o.paxAuto && typeof o.paxAuto[m] === 'boolean') { t.paxAuto[m] = o.paxAuto[m]; }
    }
    var g = { gKtx: ['normal', 'plus', 'special'], gSrt: ['normal', 'special'], gBus: ['normal', 'plus', 'special'], gAir: ['normal', 'plus', 'special'] };
    for (var gk in g) {
      if (!g.hasOwnProperty(gk)) { continue; }
      if (g[gk].indexOf(o[gk]) >= 0) { t[gk] = o[gk]; }
    }
    if (TAXI_REGIONS[o.taxiRegion] || o.taxiRegion === 'auto') { t.taxiRegion = o.taxiRegion; }
    if (BUS_REGIONS[o.cbusRegion] || o.cbusRegion === 'auto') { t.cbusRegion = o.cbusRegion; }
    if (SUBWAY_REGIONS[o.subRegion] || o.subRegion === 'auto') { t.subRegion = o.subRegion; }
    t.taxiNight = !!o.taxiNight;
    if (o.taxiOut === 'on' || o.taxiOut === 'off' || o.taxiOut === 'auto') { t.taxiOut = o.taxiOut; }
    t.taxiFix = numOr(o.taxiFix, 0, 300000, 0);
    t.cbusFix = numOr(o.cbusFix, 0, 20000, 0);
    t.subFix = numOr(o.subFix, 0, 20000, 0);
    t.depTime = (o.depTime === 'rush' || o.depTime === 'night') ? o.depTime : 'normal';
    t.airAccess = !!o.airAccess;
    t.airBag = !!o.airBag;
    if (o.dayType === 'weekend' || o.dayType === 'weekday') { t.dayType = o.dayType; }
    /* 마지막으로 비교하던 구간·결과 화면은 sessionStorage(같은 세션에서만) — 완전 종료하면 비운다.
       예전 localStorage 값에 남아 있던 geo·mode·basisOpen 은 더 이상 읽지 않고 지운다. */
    GEO_SAVED = null;
    MODE.sel = '';
    t.basisOpen = false;
    if ('geo' in o || 'mode' in o || 'basisOpen' in o) {
      try { delete o.geo; delete o.mode; delete o.basisOpen; localStorage.setItem(STATE_KEY, JSON.stringify(o)); } catch (e) {}
    }
    try {
      var sraw = sessGet(SESS_STATE_KEY);
      var ss = sraw ? JSON.parse(sraw) : null;
      if (ss && typeof ss === 'object') {
        if (ss.geo && typeof ss.geo === 'object') { GEO_SAVED = ss.geo; }
        if (typeof ss.mode === 'string' && ss.mode) { MODE.sel = ss.mode; }
        t.basisOpen = !!ss.basisOpen;
      }
    } catch (e) {}
    return true;
  }

  /* ---------- 차량 기본값 저장·복원 ---------- */
  var TUNE_KEY = 'trip.tune.v2';

  function saveTune() {
    if (!storageOk()) { return; }
    try {
      localStorage.setItem(TUNE_KEY, JSON.stringify({
        eff: S.trip.eff, unit: S.trip.unit, fuel: S.trip.fuel,
        evEff: S.trip.evEff, evUnit: S.trip.evUnit, evSpeed: S.trip.evSpeed
      }));
      markLocalWrite(TUNE_KEY);
    } catch (e) {}
  }

  function loadTune() {
    if (!storageOk()) { return; }
    try {
      var raw = localStorage.getItem(TUNE_KEY);
      if (!raw) { return; }
      var o = JSON.parse(raw);
      if (!o) { return; }
      if (isFinite(o.eff) && o.eff > 0) { S.trip.eff = o.eff; }
      if (isFinite(o.unit) && o.unit > 0) { S.trip.unit = o.unit; }
      if (isFinite(o.evEff) && o.evEff > 0) { S.trip.evEff = o.evEff; }
      if (isFinite(o.evUnit) && o.evUnit > 0) { S.trip.evUnit = o.evUnit; }
      if (o.fuel) { S.trip.fuel = o.fuel; }
      if (o.evSpeed) { S.trip.evSpeed = o.evSpeed; }
    } catch (e) {}
  }

  function resetTune() {
    S.trip.eff = AVERAGE.eff; S.trip.unit = AVERAGE.unit; S.trip.fuel = AVERAGE.fuel;
    S.trip.evEff = AVERAGE.evEff; S.trip.evUnit = AVERAGE.evUnit; S.trip.evSpeed = AVERAGE.evSpeed;
    if (storageOk()) { try { localStorage.removeItem(TUNE_KEY); } catch (e) {} }
    writeInputs();
    render();
    pushUrl();
    toast('국내 평균 기본값으로 되돌렸어요');
  }

  /* 알려진 민자·주요 구간 공시 톨비(1종 승용·편도) — 거리 비례보다 실제가 다른 주요 구간 보정.
     이름·주소에 글자가 들어 있는지만 보면 '해운대구'의 '대구'처럼 낱말 속 글자까지 걸려
     시내 이동에 장거리 톨비가 붙는다. 그래서 행정구역 이름을 낱말 단위로 뽑아 맞춘다. */
  var TOLL_REGION_NAMES = ['서울', '부산', '대구', '울산', '창원', '김해', '양산', '대전', '광주', '강릉'];
  /* 도시 이름 뒤에 붙어도 같은 도시로 보는 행정 접미사 — '부산광역시', '김해시', '대구역', '김해공항' */
  var TOLL_REGION_SUFFIX = ['', '광역시', '특별시', '특별자치시', '특별자치도', '시', '군', '역', '공항', '국제공항', '터미널', '항'];
  /* [출발 도시, 도착 도시, 공시 톨비, 그 구간의 대략적인 도로 거리(km)] */
  var KNOWN_ROUTE_TOLLS = [
    ['부산', '울산', 4000, 60],
    ['부산', '대구', 7100, 106],
    ['부산', '창원', 1800, 46],
    ['부산', '김해', 1200, 26],
    ['부산', '양산', 1500, 33],
    ['부산', '대전', 13800, 250],
    ['부산', '광주', 11800, 280],
    ['부산', '서울', 18600, 400],
    ['서울', '대전', 7700, 165],
    ['서울', '대구', 14500, 300],
    ['서울', '광주', 14800, 320],
    ['서울', '강릉', 11000, 235],
    ['울산', '대구', 5600, 95]
  ];
  /* 장소 이름·주소에서 시·도 이름만 낱말 단위로 뽑는다.
     '해운대구'(= 부산)의 '대구', '동대구역'의 '대구', '대구조차장'은 대구광역시로 세지 않는다. */
  function tollRegionKeys(text) {
    var out = {};
    var chunks = String(text || '').split(/[\s,()\[\]{}·・\/\\|<>→~:;'"“”‘’]+/);
    for (var i = 0; i < chunks.length; i++) {
      var c = chunks[i];
      if (!c) { continue; }
      for (var j = 0; j < TOLL_REGION_NAMES.length; j++) {
        var name = TOLL_REGION_NAMES[j];
        if (c.indexOf(name) !== 0) { continue; }
        var rest = c.slice(name.length);
        for (var s = 0; s < TOLL_REGION_SUFFIX.length; s++) {
          if (rest === TOLL_REGION_SUFFIX[s]) { out[name] = true; break; }
        }
      }
    }
    /* '경기도 광주시'는 광주광역시가 아니다 */
    if (out['광주']) {
      for (var g = 0; g < chunks.length; g++) {
        if (chunks[g].indexOf('경기') === 0) { delete out['광주']; break; }
      }
    }
    return out;
  }
  function knownRouteToll(km, fromText, toText) {
    /* fromText·toText 를 주면 그 장소 이름·주소로 시·도를 판단한다 (캘린더 일정처럼 GEO를 안 쓰는 화면용).
       안 주면 지도에서 고른 출발·도착(GEO)을 쓴다. */
    var srcA, srcB;
    if (fromText !== undefined || toText !== undefined) {
      srcA = String(fromText || '');
      srcB = String(toText || '');
    } else {
      if (!(GEO && GEO.from && GEO.to)) { return null; }
      srcA = String(GEO.from.name || '') + ' ' + String(GEO.from.addr || '');
      srcB = String(GEO.to.name || '') + ' ' + String(GEO.to.addr || '');
    }
    var a = tollRegionKeys(srcA);
    var b = tollRegionKeys(srcB);
    /* 같은 시·도 안의 이동(부산 사하구 → 부산 해운대구, 대구 수성구 → 대구 달서구)에는
       장거리 고속도로 공시 톨비를 쓰지 않고 거리로 계산한다 */
    for (var k in a) {
      if (a.hasOwnProperty(k) && b[k]) { return null; }
    }
    var kk = toNum(km, 0);
    for (var i = 0; i < KNOWN_ROUTE_TOLLS.length; i++) {
      var p = KNOWN_ROUTE_TOLLS[i];
      if (!((a[p[0]] && b[p[1]]) || (a[p[1]] && b[p[0]]))) { continue; }
      /* 이름은 맞아도 실제 이동 거리가 그 구간에 한참 못 미치면(도심 안 이동) 붙이지 않는다 */
      if (kk > 0 && p[3] && kk < p[3] * 0.6) { return null; }
      return p[2];
    }
    return null;
  }
  /* ---------- 주요 구간 공시 요금 ----------
     빠른 구간(프리셋 = TRIP_PRESETS)에 들어 있는 공시 요금을 지도에서 고른 같은 구간에도 그대로 쓴다.
     숫자를 따로 적지 않고 프리셋을 읽으므로, 요금 갱신 작업이 프리셋을 고치면 이 표도 같이 따라온다.
     [출발 도시, 도착 도시, 프리셋 키 또는 {ktx,srt,bus}, 그 구간의 대략적인 도로 거리(km)] */
  var KNOWN_ROUTE_FARES = [
    ['부산', '서울', 'busan_seoul'],
    ['서울', '광주', 'seoul_gwangju'],
    ['서울', '강릉', 'seoul_gangneung'],
    /* 프리셋에 없는 구간 — 코레일 2026.9.1 KTX·SRT 통합운임표 서울→대전 일반실 21,600원 */
    ['서울', '대전', {ktx: 21600}, 165]
  ];
  function knownRouteFares(km, fromText, toText) {
    var srcA, srcB;
    if (fromText !== undefined || toText !== undefined) {
      srcA = String(fromText || '');
      srcB = String(toText || '');
    } else {
      if (!(GEO && GEO.from && GEO.to)) { return null; }
      srcA = String(GEO.from.name || '') + ' ' + String(GEO.from.addr || '');
      srcB = String(GEO.to.name || '') + ' ' + String(GEO.to.addr || '');
    }
    var a = tollRegionKeys(srcA);
    var b = tollRegionKeys(srcB);
    var kk = toNum(km, 0);
    for (var i = 0; i < KNOWN_ROUTE_FARES.length; i++) {
      var p = KNOWN_ROUTE_FARES[i];
      if (!((a[p[0]] && b[p[1]]) || (a[p[1]] && b[p[0]]))) { continue; }
      var fares = p[2], ref = toNum(p[3], 0);
      if (typeof fares === 'string') {
        var pp = TRIP_PRESETS[fares];
        if (!pp) { continue; }
        ref = toNum(pp.km, 0);
        fares = {ktx: toNum(pp.ktx, 0), srt: toNum(pp.srt, 0), bus: toNum(pp.bus, 0)};
      }
      /* 같은 도시 이름이라도 실제 이동 거리가 그 구간에 한참 못 미치면(도심 안 이동) 붙이지 않는다 */
      if (kk > 0 && ref && kk < ref * 0.6) { return null; }
      var out = {};
      if (toNum(fares.ktx, 0) > 0) { out.ktx = toNum(fares.ktx, 0); }
      if (toNum(fares.srt, 0) > 0) { out.srt = toNum(fares.srt, 0); }
      if (toNum(fares.bus, 0) > 0) { out.bus = toNum(fares.bus, 0); }
      return out;
    }
    return null;
  }

  /* 거리 기준 요금 근사 — 기본은 고속도로 톨비 포함, 무료도로를 골랐을 때만 0원 */
  function tollEstimate(km) {
    var est = tripFareEstimate(km);
    if (S.trip && S.trip.tollFree) {
      est.toll = 0;
    } else {
      /* 카카오내비 실측 톨비가 있으면 그 값이 가장 정확 — 공시 구간·km당 추정보다 먼저 쓴다 */
      var lt = liveTollFor(km);
      if (lt !== null) {
        est.toll = lt;
      } else {
        var kt = knownRouteToll(km);
        if (kt !== null) { est.toll = kt; }
      }
    }
    return est;
  }

  /* 거리·요금 일괄 반영 (등급별 요금까지 다시 채운다) */
  function applyFares(km, ktx, bus, air, toll, srt) {
    /* 공유 링크로 받은 톨비(tollLinkKm)는 그 구간에서만 유지한다 —
       친구가 링크를 열고 다른 구간을 고르면 거리 기준으로 다시 계산되게 */
    if (S.trip.tollLinkKm !== undefined && S.trip.tollLinkKm !== null &&
        Math.abs(toNum(km, 0) - toNum(S.trip.tollLinkKm, 0)) > 1) {
      S.trip.tollAuto = true;
      S.trip.evTollAuto = true;
      S.trip.tollLinkKm = null;
    }
    var est = tollEstimate(km);
    /* 통행료: 기본은 거리 × 단가 자동. 화면에서 직접 고친 값이 있으면 그대로 둔다 */
    var gaveToll = (toll !== undefined && toll !== null);
    if (gaveToll && Math.abs(toNum(toll, est.toll) - est.toll) > 1) {
      S.trip.toll = toNum(toll, est.toll);
      S.trip.tollAuto = false;
    } else if (S.trip.tollAuto !== false) {
      S.trip.toll = est.toll;
    }
    /* 지도에서 고른 구간이라도 공시 요금표에 있는 구간이면 그 값을 먼저 쓴다
       — 부산→서울 KTX 54,400원처럼 실제 공시 요금이 있는 구간을 거리 추정으로 두지 않는다 */
    var cor = knownRouteFares(km);
    if (cor) {
      if (ktx === undefined || ktx === null) { ktx = cor.ktx; }
      if (srt === undefined || srt === null) { srt = cor.srt; }
      if (bus === undefined || bus === null) { bus = cor.bus; }
    }
    S.trip.ktx = toNum(ktx, est.ktx); S.trip.srt = toNum(srt, toNum(ktx, est.ktx)); S.trip.bus = toNum(bus, est.bus); S.trip.air = toNum(air, est.air);
    if (S.trip.evTollAuto !== false) { S.trip.evToll = est.toll; }
    S.trip.kx = gradeFares('ktx', S.trip.ktx);
    S.trip.sx = gradeFares('srt', S.trip.srt);
    S.trip.bx = gradeFares('bus', S.trip.bus);
    S.trip.ax = gradeFares('air', S.trip.air);
    /* 요금을 다시 계산했으니 '직접 고침' 표시는 지운다 (공시 여부는 그릴 때 fareSrcNow()가 견준다) */
    FARE_SRC.ktx = 'est'; FARE_SRC.srt = 'est'; FARE_SRC.bus = 'est';
  }
  /* URL·저장 구간은 일반 등급 요금만 들고 온다 — 나머지 등급은 배율로 다시 채운다 */
  function ensureGrades() {
    S.trip.kx = gradeFares('ktx', S.trip.ktx);
    if (!isFinite(S.trip.srt)) { S.trip.srt = S.trip.ktx; }
    S.trip.sx = gradeFares('srt', S.trip.srt);
    S.trip.bx = gradeFares('bus', S.trip.bus);
    S.trip.ax = gradeFares('air', S.trip.air);
    if (S.trip.evToll === undefined) { S.trip.evToll = S.trip.toll; }
    if (!isFinite(S.trip.evEff)) { S.trip.evEff = 5.0; }
    if (!isFinite(S.trip.evUnit)) { S.trip.evUnit = 350; }
  }

  /* ---------- inputs ---------- */
  function writeInputs() {
    syncGradeInputs();
    syncPaxInputs();
    var els = document.querySelectorAll('[data-k]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], path = el.getAttribute('data-k');
      if (el.tagName !== 'INPUT') { continue; }
      var v = path.split('.').reduce(function (acc, k) { return acc ? acc[k] : undefined; }, S);
      if (v === undefined || v === null) { continue; }
      if (typeof v === 'boolean') { el.value = v ? '1' : '0'; continue; }
      if (el.value !== String(v)) { el.value = v; }
    }
    var segs = document.querySelectorAll('.seg');
    for (var s = 0; s < segs.length; s++) {
      var seg = segs[s];
      var p = seg.getAttribute('data-k');
      if (!p) { continue; }
      var cur = p.split('.').reduce(function (acc, k) { return acc ? acc[k] : undefined; }, S);
      var bs = seg.querySelectorAll('button[data-val]');
      for (var b = 0; b < bs.length; b++) {
        var raw = bs[b].getAttribute('data-val');
        var mn = bs[b].getAttribute('data-min');
        var isOn = mn ? (toNum(cur, 0) >= toNum(mn, 0))
          : (String(cur) === String(raw) || (typeof cur === 'boolean' && (cur ? '1' : '0') === raw));
        bs[b].className = isOn ? 'is-on' : '';
        bs[b].setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }
    }
    syncChips();
    /* 내 계정 > 도구의 「내 차 · 유종 기본 설정」 자막도 유종·연비·유가가 바뀔 때마다 맞춘다 */
    if (typeof syncToolCarSub === 'function') { syncToolCarSub(); }
  }

  /* 저장한 구간 칩 하이라이트를 현재 값에 맞춘다 (공유 링크로 들어와도 유지) */
  function syncChips() {
    var sv = document.querySelectorAll('#tripPresets [data-sv]');
    for (var k = 0; k < sv.length; k++) {
      var on = ('saved:' + sv[k].getAttribute('data-sv')) === S.trip.preset;
      sv[k].className = 'pbtn sv' + (on ? ' is-on' : '');
    }
  }

  function bindInputs() {
    var els = document.querySelectorAll('[data-k]');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        if (el.tagName !== 'INPUT') { return; }
        el.addEventListener('input', function () {
          var path = el.getAttribute('data-k');
          var raw = el.value;
          var v = parseFloat(raw);
          if (raw === '' || !isFinite(v)) { return; }
          if (path === 'trip.people') { v = Math.round(v); }
          setPath(path, v);
          /* 차량·충전 값은 브라우저에 저장해 두고 다음에 그대로 쓴다 */
          if (/^trip\.(eff|unit|evEff|evUnit)$/.test(path)) { saveTune(); }
          if (path === 'trip.toll') { S.trip.tollAuto = false; syncTollUI(); }
          if (path === 'trip.evToll') { S.trip.evTollAuto = false; syncTollUI(); }
          /* 일반 등급 요금을 고치면 대표 요금(공유·저장용)도 같이 맞추고, 출처를 '직접 입력'으로 바꿔 */
          /* 카드 배지가 공시·평균이라고 우기지 않게 한다 */
          if (path === 'trip.kx.normal') { S.trip.ktx = v; FARE_SRC.ktx = 'custom'; }
          if (path === 'trip.sx.normal') { S.trip.srt = v; FARE_SRC.srt = 'custom'; }
          if (path === 'trip.bx.normal') { S.trip.bus = v; FARE_SRC.bus = 'custom'; }
          if (path === 'trip.ax.normal') { S.trip.air = v; }
          /* 자유롭게 고칠 수 있는 값이므로 자동 저장은 건너뛰지 않는다 */
          if (/^trip\.[kba]x\./.test(path)) {
            render();
            pushUrl();
            return;
          }
          /* 거리를 직접 고치면 '직접 입력' 구간으로 보고 톨비·요금을 자동 갱신
             (프리셋 공시 거리를 그대로 두고 건드리기만 한 경우에는 프리셋 유지) */
          if (path === 'trip.km') {
            var pp = TRIP_PRESETS[S.trip.preset];
            var keepPreset = !!(pp && pp.from && pp.to && toNum(v, -1) === pp.km);
            if (!keepPreset) {
              S.trip.preset = 'custom';
              applyFares(v);
            }
            updateMapStat();
            writeInputs();
          }
          render();
          pushUrl();
        });
      })(els[i]);
    }

    var segBtns = document.querySelectorAll('.seg button[data-val]');
    for (var j = 0; j < segBtns.length; j++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var seg = btn.parentNode;
          var path = seg.getAttribute('data-k');
          var type = seg.getAttribute('data-type');
          var raw = btn.getAttribute('data-val');
          var val = type === 'bool' ? (raw === '1') : (type === 'num' ? parseFloat(raw) : raw);
          /* 6+ 처럼 범위를 여는 버튼: 처음 누르면 6, 이미 6 이상이면 하나씩 올린다 */
          var mn = btn.getAttribute('data-min');
          if (mn) {
            var cur = path.split('.').reduce(function (a, k) { return a ? a[k] : undefined; }, S);
            var c = toNum(cur, 0), m = toNum(mn, 6);
            val = c >= m ? Math.min(9, c + 1) : m;
          }
          setPath(path, val);
          /* 인원을 바꾸면 아직 손대지 않은 승객 구성의 '어른'도 같이 바뀐다 */
          if (path === 'trip.people') { syncPaxAdults(val); }
          /* 연료·충전 방식에 따라 평균 단가 기본값을 바군다 */
          if (path === 'trip.fuel' && FUEL_PRICE[val]) { S.trip.unit = FUEL_PRICE[val]; saveTune(); }
          if (path === 'trip.evSpeed' && EV_PRICE[val]) { S.trip.evUnit = EV_PRICE[val]; saveTune(); }
          writeInputs();
          render();
          pushUrl();
        });
      })(segBtns[j]);
    }
  }

  /* ---------- 상단 탭 ---------- */
  var PANES = ['paneRoute', 'paneChoose', 'paneModeDetail', 'paneTransitDetail', 'paneCalendar', 'paneWeather', 'paneAccount', 'paneWish', 'paneBook', 'paneWishDetail', 'panePlan', 'panePlanDetail', 'paneTravelLog', 'paneBudget'];
  var TAB_NOW = 'paneRoute';

  /* ---------- 하위 화면 히스토리 (앱 전체 공통) ----------
     화면을 한 단계 들어갈 때 history.pushState 1회, 나올 때 history.back() 1회.
     iOS 사파리의 뒤로가기 스와이프와 화면 안의 ‹ 버튼이 같은 함수를 쓴다.
     하단 시트(달력·내 차 설정·정렬 등)는 화면 스택이 아니라 대상이 아니다. */
  var NAV_DEPTH = 0;   /* 앱이 history에 쌓아 둔 하위 화면 단계 수 */
  var NAV_QUIET = 0;   /* 앱이 스스로 되돌린 단계 수 — 그 popstate는 화면 전환에 쓰지 않는다 */
  var NAV_CLEAR = 0;   /* 탭 전환처럼 여러 단계를 한 번에 걷어낸 경우 */
  var NAV_UP = 0;      /* 다음 화면 전환이 '한 단계 위로' 가는 이동임을 알리는 표시 */
  var NAV_IN = 0;      /* 다음 화면 전환이 '한 단계 아래로' 가는 이동임을 알리는 표시 */
  /* 하위 화면 → 바로 위 화면 (스와이프·브라우저 뒤로가기가 돌아갈 곳) */
  var NAV_PARENT = {
    paneModeDetail: 'paneChoose',
    paneTransitDetail: 'paneModeDetail',
    paneWish: 'paneAccount',
    paneWishDetail: 'paneWish',
    panePlan: 'paneAccount',
    panePlanDetail: 'panePlan',
    paneTravelLog: 'paneAccount',
    paneBudget: 'paneAccount',
    paneBook: 'paneAccount'
  };
  function navPush() {
    try {
      if (typeof history !== 'undefined' && history.pushState) {
        history.pushState({ mwotaPane: TAB_NOW || '' }, '');
        NAV_DEPTH++;
        NAV_IN++;
      }
    } catch (e) {}
  }
  /* 앱이 쌓은 한 단계를 조용히 되돌린다 (화면 안의 ‹ 버튼) */
  function navPopQuiet() {
    if (NAV_DEPTH <= 0) { return; }
    NAV_DEPTH--;
    NAV_QUIET++;
    NAV_UP++;
    try {
      if (typeof history !== 'undefined' && history.back) { history.back(); }
      else { NAV_QUIET--; NAV_UP--; }
    } catch (e) { NAV_QUIET--; NAV_UP--; }
  }
  /* ‹·스와이프가 아닌 길로 하위 화면을 떠날 때(탭 전환 등) 쌓아 둔 단계를 걷어낸다.
     남겨 두면 다음에 뒤로가기 한 번에 앱 첫 화면까지 튕긴다. */
  function navClear() {
    if (NAV_DEPTH <= 0) { return; }
    var n = NAV_DEPTH;
    NAV_DEPTH = 0;
    if (typeof history === 'undefined' || !history.go) { return; }
    NAV_CLEAR++;
    try { history.go(-n); } catch (e) { NAV_CLEAR--; }
  }

  /* ---------- 시트·팝업 히스토리 (iOS 뒤로가기 스와이프로 닫기) ----------
     시트(결과 팝업·일정 시트·N빵·앱 선택·내 차·화면 설정 등)를 열 때 history 칸을 하나 쌓고,
     스와이프·브라우저 뒤로가기(popstate)가 오면 열려 있는 시트만 닫는다(탭은 그대로).
     X·바깥 탭·닫기 버튼으로 닫을 때는 그 칸을 한 번 되돌려, 뒤로가기가 두 번 걸리지 않게 한다.
     시트끼리 갈아탈 때(예: 결과 팝업 위에 일정 시트)는 칸을 그대로 이어받아 뒤로가기가 꼬이지 않게 한다. */
  var SHEET_STACK = [];   /* 히스토리에 쌓은 시트 id (아래 칸을 먼저 닫으면 그 자리는 '') */
  var SHEET_ON = '';      /* 마지막으로 연 시트 id */
  var SHEET_QUIET = 0;    /* 앱이 스스로 되돌린 시트 칸 수 */
  var SHEET_REUSE = false;/* 다음 시트가 갈아탈 칸을 그대로 쓴다 */
  var SHEET_CLOSERS = {
    paneResult: function () { closeResultSheet(); },
    profSheet: function () { closeProf(); },
    carSheet: function () { closeCarSheet(); },
    quickSheet: function () { closeQuick(); },
    pwaSheet: function () { closePwa(); },
    dispSheet: function () { dispClose(); },
    bkSheet: function () { bkClose(); },
    calSheet: function () { calSheetClose(); },
    pickSheet: function () { closePickSheet(); },
    nbreadSheet: function () { nbreadClose(); },
    lgSheet: function () { ledgerSheetClose(); },
    calMonthPop: function () { calPopClose(); },
    rtAc: function () {
      AC_SHEET = false;
      closeAllAc();
      try {
        var ae = document.activeElement;
        if (ae && ae.blur && ae.classList && ae.classList.contains('rt-in')) { ae.blur(); }
      } catch (e) {}
    }
  };
  /* 시트 열기 — 히스토리 칸을 쌓는다 (같은 시트를 다시 그리면 칸을 새로 만들지 않는다) */
  function sheetHistPush(id) {
    if (!id) { return; }
    var top = SHEET_STACK.length ? SHEET_STACK[SHEET_STACK.length - 1] : null;
    SHEET_ON = id;
    try {
      if (typeof history === 'undefined' || !history.pushState) { return; }
      if (top === id) {
        history.replaceState({ mwotaSheet: id }, '');
      } else if (SHEET_REUSE && top !== null) {
        SHEET_STACK[SHEET_STACK.length - 1] = id;
        history.replaceState({ mwotaSheet: id }, '');
      } else {
        history.pushState({ mwotaSheet: id }, '');
        SHEET_STACK.push(id);
      }
    } catch (e) {} finally { SHEET_REUSE = false; }
  }
  /* 시트 닫기 — 그 시트의 칸이 맨 위일 때만 한 번 되돌린다 */
  function sheetHistPop(id) {
    if (!id) { return; }
    if (SHEET_ON === id) { SHEET_ON = ''; }
    var i = SHEET_STACK.lastIndexOf(id);
    if (i < 0) { return; }
    if (i !== SHEET_STACK.length - 1) { SHEET_STACK[i] = ''; return; }  /* 아래 칸: 칸만 비워 둔다 */
    SHEET_STACK.pop();
    SHEET_ON = SHEET_STACK.length ? SHEET_STACK[SHEET_STACK.length - 1] : '';
    SHEET_QUIET++;
    try {
      if (typeof history !== 'undefined' && history.back) { history.back(); }
      else { SHEET_QUIET--; }
    } catch (e) { SHEET_QUIET--; }
  }
  /* 시트끼리 갈아타기 — 화면에서만 치우고 히스토리 칸은 다음 시트가 이어받는다 */
  function sheetSwapClose(id) {
    var el = $(id);
    if (el) { el.hidden = true; }
    if (SHEET_ON === id) { SHEET_ON = ''; }
    var i = SHEET_STACK.lastIndexOf(id);
    if (i >= 0 && i === SHEET_STACK.length - 1) { SHEET_STACK[i] = ''; SHEET_REUSE = true; }
    else if (i >= 0) { SHEET_STACK[i] = ''; }
  }
  /* popstate — 맨 위 시트를 히스토리 조작 없이 닫는다. 한 칸을 처리했으면 true */
  function sheetHistBack() {
    if (!SHEET_STACK.length) { SHEET_ON = ''; return false; }
    var id = SHEET_STACK.pop();
    SHEET_ON = SHEET_STACK.length ? SHEET_STACK[SHEET_STACK.length - 1] : '';
    if (!id) { return true; }   /* 이미 닫힌 칸 — 한 단계만 소모하고 화면은 그대로 */
    var fn = SHEET_CLOSERS[id];
    if (fn) { try { fn(); } catch (e) {} }
    return true;
  }

  /* 결과 팝업 열기/닫기 — 어디로 화면 위에 덮어서 띄운다 */
  function goResults() {
    var rs = $('paneResult');
    if (rs) {
      rs.hidden = false;
      var body = rs.querySelector('.ressheet-body');
      if (body) { body.scrollTop = 0; }
    }
    /* iOS 뒤로가기 스와이프로 결과 팝업만 닫히게 */
    sheetHistPush('paneResult');
  }
  function closeResultSheet() {
    var rs = $('paneResult');
    if (rs) { rs.hidden = true; }
    sheetHistPop('paneResult');
  }
  /* 수단별 바로 예매·길찾기 링크 (여러 선택지가 있는 수단은 고르는 창을 띄운다) */
  function modeOptionsOf(key) {
    var f = bookFrom(), t = bookTo();
    var kUrl = kakaoRouteUrl(f, t) || 'https://map.kakao.com/';
    var nUrl = naverRouteWebUrl(f, t) || 'https://map.naver.com/';
    if (key === 'car' || key === 'ev') {
      return [
        { name: '카카오맵 길찾기', sub: '지도 · 경로 안내', url: kUrl },
        { name: '네이버지도 길찾기', sub: '지도 · 경로 안내', url: nUrl },
        { name: '티맵(TMAP) 길찾기', sub: '앱 열기 · 미설치 시 스토어', app: 'tmap', url: storeUrl('tmap') || 'https://www.tmap.co.kr/' }
      ];
    }
    if (key === 'cbus' || key === 'sub') {
      return [
        { name: '카카오맵 대중교통', sub: '버스 · 지하철 노선', url: kUrl },
        { name: '네이버지도 대중교통', sub: '버스 · 지하철 노선', url: nUrl }
      ];
    }
    if (key === 'bus') {
      return [
        { name: '고속버스 티머니', sub: '고속버스 공식 예매', url: 'https://www.kobus.co.kr/' },
        { name: '버스타고', sub: '시외버스 공식 예매', url: 'https://www.bustago.or.kr/' }
      ];
    }
    if (key === 'air') {
      return [
        { name: '스카이스캐너', sub: '항공사 최저가 비교', url: 'https://www.skyscanner.co.kr/flights' },
        { name: '네이버 항공권', sub: '국내선 가격 비교', url: 'https://flight.naver.com/' }
      ];
    }
    return null;
  }
  function closePickSheet() {
    var ps = $('pickSheet');
    if (ps) { ps.hidden = true; }
    sheetHistPop('pickSheet');
  }
  function openModePicker(key) {
    var opts = modeOptionsOf(key), ps = $('pickSheet'), list = $('pickSheetList'), ttl = $('pickSheetTitle');
    if (!opts || !ps || !list) { return; }
    var titles = { car: '길찾기 앱 고르기', ev: '길찾기 앱 고르기', cbus: '대중교통 앱 고르기', sub: '지하철 노선 앱 고르기', bus: '버스 예매처 고르기', air: '항공권 예매처 고르기' };
    if (ttl) { ttl.textContent = titles[key] || '어디서 볼까요?'; }
    var html = [], i;
    for (i = 0; i < opts.length; i++) {
      var o = opts[i];
      if (o.app) {
        html.push('<button type="button" class="picksheet-opt" data-pickapp="' + escHtml(o.app) + '"><span>' + escHtml(o.name) + '</span><small>' + escHtml(o.sub) + ' ↗</small></button>');
      } else {
        html.push('<a class="picksheet-opt" style="text-decoration:none" href="' + escHtml(o.url) + '" target="_blank" rel="noopener" data-pickgo="1"><span>' + escHtml(o.name) + '</span><small>' + escHtml(o.sub) + ' ↗</small></a>');
      }
    }
    list.innerHTML = html.join('');
    ps.hidden = false;
    sheetHistPush('pickSheet');
  }
  function modeActionOf(key) {
    if (key === 'ktx') { return { label: '코레일 예매', url: 'https://www.korail.com/' }; }
    if (key === 'srt') { return { label: 'SRT 예매', url: 'https://etk.srail.kr/main.do' }; }
    if (key === 'taxi') { return { label: '카카오 T', url: storeUrl('kakaotaxi') || 'https://apps.apple.com/kr/app/id981110422' }; }
    if (key === 'bus') { return { label: '버스 예매', multi: true }; }
    if (key === 'air') { return { label: '항공권 예매', multi: true }; }
    if (key === 'car' || key === 'ev') { return { label: '길찾기', multi: true }; }
    if (key === 'cbus' || key === 'sub') { return { label: '노선 보기', multi: true }; }
    return null;
  }

  /* 마지막으로 보던 탭·서브화면·캘린더 선택·스크롤 위치 — sessionStorage(같은 세션에서만).
     잠깐 다른 앱에 다녀오면 그대로, 앱을 완전히 끄고 다시 열면 '어디로' 첫 화면으로 돌아간다. */
  var UI_STATE_KEY = 'trip.ui.v1';
  var UI_RESTORING = false;
  function loadUiState() {
    try {
      var raw = sessGet(UI_STATE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveUiState() {
    if (UI_RESTORING) { return; }
    try {
      sessSet(UI_STATE_KEY, JSON.stringify({
        tab: (TAB_NOW === 'paneModeDetail' || TAB_NOW === 'paneTransitDetail') ? 'paneChoose' : (TAB_NOW === 'paneBook' || TAB_NOW === 'paneWish' || TAB_NOW === 'paneWishDetail' || TAB_NOW === 'panePlan' || TAB_NOW === 'panePlanDetail' || TAB_NOW === 'paneTravelLog' || TAB_NOW === 'paneBudget') ? 'paneAccount' : (TAB_NOW || 'paneRoute'),
        calY: (typeof CAL !== 'undefined' && CAL.y) ? CAL.y : 0,
        calM: (typeof CAL !== 'undefined' && CAL.m) ? CAL.m : 0,
        calSel: (typeof CAL !== 'undefined' && CAL.sel) ? CAL.sel : '',
        scrollY: (typeof window !== 'undefined' && window.scrollY) ? Math.round(window.scrollY) : 0
      }));
    } catch (e) {}
  }

  function showTab(id, keepScroll) {
    closeResultSheet();
    var t = 'paneRoute', i;
    for (i = 0; i < PANES.length; i++) { if (PANES[i] === id) { t = id; } }
    var prev = TAB_NOW;
    /* 앱이 쌓은 하위 화면을 ‹·스와이프가 아닌 길로 떠나면(탭 전환 등) 남은 단계를 걷어낸다.
       ‹·스와이프로 한 단계 올라오는 이동은 NAV_UP으로 표시해 두어 그냥 지나간다. */
    if (NAV_UP > 0) { NAV_UP--; }
    else if (NAV_IN > 0) { NAV_IN--; }
    else if (NAV_DEPTH > 0 && NAV_PARENT[prev]) { navClear(); }
    TAB_NOW = t;
    /* 스크롤은 화면을 바꾸기 전에 애니메이션 없이 먼저 옮긴다.
       새 화면이 이미 위에서 시작한 채로 페이드 인 되고, 화면이 휙 올라가지 않는다. */
    if (!keepScroll && typeof window !== 'undefined' && window.scrollTo) {
      try { window.scrollTo(0, 0); } catch (e) {}
    }
    for (i = 0; i < PANES.length; i++) {
      var p = $(PANES[i]);
      if (p) {
        p.hidden = (PANES[i] !== t);
        if (PANES[i] !== t && p.classList) { p.classList.remove('is-in'); p.classList.remove('is-back'); }
      }
    }
    var tabKey = (t === 'paneBook' || t === 'paneWish' || t === 'paneWishDetail' || t === 'panePlan' || t === 'panePlanDetail' || t === 'paneTravelLog' || t === 'paneBudget') ? 'paneAccount' : ((t === 'paneModeDetail' || t === 'paneTransitDetail') ? 'paneChoose' : t);
    var tabs = document.querySelectorAll('.tabbar [data-tab]');
    for (i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-tab') === tabKey;
      tabs[i].className = 'tab' + (on ? ' is-on' : '');
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    /* 숨어 있는 동안 지도 영역 크기가 0이었을 수 있어 다시 잡는다 (값은 그대로) */
    if (t === 'paneWeather') { wakeMap(false); }
    var pane = $(t);
    if (pane) {
      pane.className = 'tabpane' + (t === 'paneRoute' ? ' tabpane-map' : ((t === 'paneAccount' || t === 'paneWish' || t === 'paneWishDetail' || t === 'panePlan' || t === 'panePlanDetail' || t === 'paneTravelLog' || t === 'paneBudget') ? ' acct-pane' : ''));
      /* 하위 화면(예약·찜·내 일정)에서 돌아올 때는 반대로 살짝 내려오게 */
      if (pane.classList) {
        if ((t === 'paneAccount' || t === 'paneWish' || t === 'panePlan' || t === 'paneTravelLog' || t === 'paneBudget') && (prev === 'paneBook' || prev === 'paneWish' || prev === 'paneWishDetail' || prev === 'panePlan' || prev === 'panePlanDetail' || prev === 'paneTravelLog' || prev === 'paneBudget')) { pane.classList.add('is-back'); }
        pane.classList.add('is-in');
      } else {
        pane.className += ' is-in';
      }
    }
    if (t === 'paneWeather') { wxSegSet('weather'); refreshDest(false); }
    if (t === 'paneCalendar') { calRender(); }
    var lgFabEl = $('lgFab');
    if (lgFabEl) { lgFabEl.hidden = (t !== 'paneCalendar'); }
    /* 내 위치 따라가기는 '어디로' 탭에 있을 때만 */
    if (t === 'paneRoute') { if (homeIsFromMine()) { homeWatchStart(); } }
    else { homeWatchStop(); }
    if (t === 'paneAccount') { acPaneRender(); savingsRender(); }
    if (t === 'paneWish') { acWishSync(); }
    if (t === 'panePlan' || t === 'panePlanDetail') { acPlanSync(); }
    if (t === 'paneTravelLog') { travelSync(); }
    if (t === 'paneBudget') { budgetSync(); }
    saveUiState();
  }

  function bindBasis() {
    var card = $('basisCard'), btn = $('basisToggle');
    if (!card || !btn) { return; }
    btn.addEventListener('click', function () {
      var on = !(' ' + card.className + ' ').match(/ is-open /);
      card.className = 'foot-card basis-card' + (on ? ' is-open' : '');
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
  }

  function bindTabs() {
    /* iOS는 터치 핸들러가 걸려 있어야 :active 눌림이 보인다 — 빈 리스너 하나로 켜 둔다 */
    if (document.addEventListener) {
      try { document.addEventListener('touchstart', function () {}, { passive: true }); } catch (e) { document.addEventListener('touchstart', function () {}, false); }
    }
    var tabs = document.querySelectorAll('.tabbar [data-tab]');
    for (var i = 0; i < tabs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { showTab(btn.getAttribute('data-tab')); });
      })(tabs[i]);
    }
    var rs = $('paneResult'), rx = $('resSheetX');
    if (rx) { rx.addEventListener('click', closeResultSheet); }
    if (rs) {
      rs.addEventListener('click', function (ev) {
        if (ev && ev.target === rs) { closeResultSheet(); }
      });
    }
    if (document.addEventListener) {
      document.addEventListener('keydown', function (ev) {
        if (ev && ev.key === 'Escape') { closeResultSheet(); }
      });
    }
  }

  /* ================= 상단 돋보기 · ☰ 메뉴 · 화면 설정 ================= */
  var UI_KEY = 'yeoga.ui.v1';
  var THEME_META = { light: '#F2F2F7', dark: '#000000' };
  var THEMES = /^(signature|yellow|blue|green|pink|orange|purple|red|white|black)$/;
  var MODES = /^(light|dark)$/;
  var FONTS = /^(gothic|round|serif|gowun|modern)$/;
  var UI = { fs: 'n', font: 'gothic', theme: 'signature', mode: 'light' };
  var FONT_ONCE = {};

  function storeGet(k) {
    try { if (typeof localStorage !== 'undefined' && localStorage) { return localStorage.getItem(k); } } catch (e) {}
    return null;
  }
  function storeSet(k, v) {
    try { if (typeof localStorage !== 'undefined' && localStorage) { localStorage.setItem(k, v); } } catch (e) {}
  }

  function uiLoad() {
    var raw = storeGet(UI_KEY);
    if (!raw) { return; }
    try {
      var o = JSON.parse(raw) || {};
      if (o.fs === 'n' || o.fs === 'lg' || o.fs === 'xl') { UI.fs = o.fs; }
      if (FONTS.test(String(o.font || ''))) { UI.font = o.font; }
      /* 화면 색에서 뺀 예전 '다크' — 색은 뭐타, 화면만 어둡게로 옮긴다 */
      var th = String(o.theme || '');
      if (th === 'dark') { UI.theme = 'signature'; UI.mode = 'dark'; }
      else if (THEMES.test(th)) { UI.theme = th; }
      if (MODES.test(String(o.mode || ''))) { UI.mode = o.mode; }
    } catch (e) {}
  }

  var FONT_HREF = {
    round: 'https://fonts.googleapis.com/css2?family=Jua&display=swap',
    serif: 'https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700&display=swap',
    gowun: 'https://fonts.googleapis.com/css2?family=Gowun+Dodum&display=swap',
    modern: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700&display=swap'
  };

  function ensureFont(kind) {
    if (kind === 'gothic' || FONT_ONCE[kind] || !FONT_HREF[kind]) { return; }
    if (typeof document === 'undefined' || !document.createElement || !document.head) { return; }
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.setAttribute('data-yg-font', kind);
    l.href = FONT_HREF[kind];
    document.head.appendChild(l);
    FONT_ONCE[kind] = 1;
  }

  function uiApply(save) {
    UI.fs = (UI.fs === 'lg' || UI.fs === 'xl') ? UI.fs : 'n';
    UI.font = FONTS.test(String(UI.font)) ? UI.font : 'gothic';
    UI.theme = THEMES.test(String(UI.theme)) ? UI.theme : 'signature';
    UI.mode = MODES.test(String(UI.mode)) ? UI.mode : 'light';
    var h = (typeof document !== 'undefined') ? document.documentElement : null;
    if (h && h.setAttribute) {
      h.setAttribute('data-fs', UI.fs);
      h.setAttribute('data-font', UI.font);
      h.setAttribute('data-theme', UI.theme);
      h.setAttribute('data-mode', UI.mode);
      h.style.backgroundColor = (UI.mode === 'dark') ? '#000000' : '#F2F2F7';
    }
    ensureFont(UI.font);
    if (typeof document !== 'undefined' && document.querySelector) {
      var meta = document.querySelector('meta[name=theme-color]');
      if (meta) { meta.setAttribute('content', THEME_META[UI.mode] || '#F2F2F7'); }
    }
    uiPaint();
    if (save) { storeSet(UI_KEY, JSON.stringify(UI)); }
  }

  function uiPaint() {
    var groups = [['uiFs', 'data-fs', UI.fs], ['uiFont', 'data-font', UI.font], ['uiTheme', 'data-mode', UI.mode], ['uiColors', 'data-theme', UI.theme]];
    for (var g = 0; g < groups.length; g++) {
      var box = $(groups[g][0]);
      if (!box || !box.querySelectorAll) { continue; }
      var btns = box.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute(groups[g][1]) === groups[g][2];
        btns[i].className = on ? 'is-on' : '';
        btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
  }

  function bindUI() {
    var map = [['uiFs', 'fs', 'data-fs'], ['uiFont', 'font', 'data-font'], ['uiTheme', 'theme', 'data-theme']];
    for (var i = 0; i < map.length; i++) {
      (function (id, key, attr) {
        var box = $(id);
        if (!box) { return; }
        box.addEventListener('click', function (ev) {
          var t = ev.target;
          while (t && t !== box) {
            if (t.getAttribute) {
              var v = t.getAttribute(attr);
              if (v) { UI[key] = v; uiApply(true); return; }
            }
            t = t.parentNode;
          }
        });
      })(map[i][0], map[i][1], map[i][2]);
    }
    var rs = $('uiReset');
    if (rs) {
      rs.addEventListener('click', function () {
        UI.fs = 'n'; UI.font = 'gothic'; UI.theme = 'signature'; UI.mode = 'light';
        uiApply(true);
        toast('화면 설정을 처음으로 되돌렸어요');
      });
    }
  }

  /* ---------- 계정 로그인 (auth.js 연결) ---------- */
  var ACCT_PREV = '';
  var ACCT_BUSY = false;
  var ACCT_LAST_ERR = '';
  /* 계정에 저장한 이름·사진(users/{uid} 문서) — 구글 프로필보다 우선한다 */
  var PROF = { name: '', photo: '' };
  var PROF_LOADED = false;   /* 계정 문서를 한 번 읽었는지 */
  var PROF_UID = '';         /* 어느 계정의 문서를 읽었는지 */
  /* 마지막으로 읽은 계정 이름·사진 — 새로고침 직후 이름이 잠깐 바뀌지 않게 */
  var PROF_CACHE = null;
  try { PROF_CACHE = JSON.parse(localStorage.getItem('yeoga.profile.v1') || 'null'); } catch (e) { PROF_CACHE = null; }
  function acctView(u) {
    if (!u) { return null; }
    var saved = (PROF_CACHE && PROF_CACHE.uid === u.uid) ? PROF_CACHE : null;
    return {
      name: PROF.name || (saved && saved.name) || u.name || '',
      email: u.email || '',
      photo: PROF.photo || (saved && saved.photo) || u.photo || ''
    };
  }

  function acctInitial(u) {
    var n = String((u && u.name) || (u && u.email) || '');
    return n ? n.trim().charAt(0).toUpperCase() : '?';
  }

  function avatarInto(id, u) {
    var box = $(id);
    if (!box) { return; }
    box.innerHTML = '';
    var photo = (u && u.photo) ? String(u.photo) : '';
    if (!photo) { box.textContent = acctInitial(u); return; }
    var img = document.createElement('img');
    img.alt = '';
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.addEventListener('error', function () {
      box.innerHTML = '';
      box.textContent = acctInitial(u);
    });
    img.src = photo;
    box.appendChild(img);
  }
  function startSignIn(provider) {
    var A = window.MwotaAuth;
    if (!A) { toast('로그인 기능을 아직 불러오지 못했어요'); return; }
    if (ACCT_BUSY) { return; }
    ACCT_BUSY = true;
    var id = String(provider || 'google');
    var label = { google: '구글', kakao: '카카오', naver: '네이버' }[id] || '구글';
    A.signIn(id).then(function (r) {
      if (r && r.mode === 'redirect') { toast(label + ' 로그인 화면으로 이동해요'); }
    }).catch(function (err) {
      toast((A.errorMessage && A.errorMessage(err)) || '로그인하지 못했어요');
    }).then(function () { ACCT_BUSY = false; });
  }

  function doSignOut(btn) {
    var A = window.MwotaAuth;
    if (!A) { return; }
    if (btn) { btn.disabled = true; }
    A.signOut().then(function () { toast('로그아웃했어요'); })
      .catch(function () { toast('로그아웃하지 못했어요'); })
      .then(function () { if (btn) { btn.disabled = false; } });
  }

  /* ---------- 내 계정 탭 ---------- */
  function acmeSyncRender(s) {
    var el = $('acmeSync');
    if (!el) { return; }
    var st = (s && s.status) || 'idle';
    if (!s || !s.signedIn) { el.hidden = true; el.textContent = ''; return; }
    var msg = st === 'loading' ? '계정에서 불러오는 중…'
      : (st === 'saving' ? '계정에 저장하는 중…'
      : (st === 'error' ? '계정에 저장하지 못했어요' : '계정에 저장됨'));
    el.textContent = msg;
    el.hidden = false;
  }

  function acSavedRender() {
    var box = $('acSavedList');
    if (!box) { return; }
    var arr = loadSaved();
    box.innerHTML = '';
    if (!arr.length) {
      box.innerHTML = '<p class="aclist-empty">저장한 길이 없어요. 「어디로」에서 구간을 고른 뒤 저장해 보세요.</p>';
      return;
    }
    for (var i = 0; i < arr.length; i++) {
      (function (r) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'acitem';
        var tx = document.createElement('span');
        tx.className = 'acitem-tx';
        var t1 = document.createElement('b');
        t1.textContent = r.label || ((r.from && r.from.name ? r.from.name : '') + ' → ' + (r.to && r.to.name ? r.to.name : ''));
        var t2 = document.createElement('em');
        t2.textContent = (r.km ? r.km + 'km' : '') + (r.toll ? ' · 톨비 ' + comma(r.toll) + '원' : '');
        tx.appendChild(t1); tx.appendChild(t2); b.appendChild(tx);
        b.addEventListener('click', function () {
          if (applySavedByKey(r.id)) { showTab('paneRoute'); toast('저장한 길을 불러왔어요'); }
        });
        box.appendChild(b);
      })(arr[i]);
    }
  }

  function acRecentRender() {
    var box = $('acRecentList');
    if (!box) { return; }
    var arr = [];
    try { var raw = storeGet('trip.recent.v1'); arr = raw ? JSON.parse(raw) : []; } catch (e) { arr = []; }
    if (!Array.isArray(arr)) { arr = []; }
    box.innerHTML = '';
    if (!arr.length) {
      box.innerHTML = '<p class="aclist-empty">최근 검색이 없어요.</p>';
      return;
    }
    for (var i = 0; i < arr.length; i++) {
      (function (r) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'acitem';
        var tx = document.createElement('span');
        tx.className = 'acitem-tx';
        var t1 = document.createElement('b');
        t1.textContent = r.fn + ' → ' + r.tn;
        var t2 = document.createElement('em');
        t2.textContent = '다시 계산하기';
        tx.appendChild(t1); tx.appendChild(t2); b.appendChild(tx);
        b.addEventListener('click', function () {
          GEO.from = { name: r.fn, addr: '', lat: r.fla, lng: r.fln, kind: '최근 검색' };
          GEO.to = { name: r.tn, addr: '', lat: r.tla, lng: r.tln, kind: '최근 검색' };
          if ($('geoFrom')) { $('geoFrom').value = r.fn; }
          if ($('geoTo')) { $('geoTo').value = r.tn; }
          if ($('bigSearchTxt')) { $('bigSearchTxt').textContent = r.fn + ' → ' + r.tn; }
          if (typeof applyGeoRoute === 'function') { applyGeoRoute(); } else { render(); }
          showTab('paneRoute');
          toast('최근 검색 구간을 불러왔어요');
        });
        box.appendChild(b);
      })(arr[i]);
    }
  }

  /* ---------- 내 계정 > 찜 ----------
     여행 > '저장한 곳'과 같은 저장소(trip.foodFavs.v1)를 그대로 읽는다. 새 키를 만들지 않는다. */
  function acWishList() {
    /* 계정 동기화 등으로 저장값이 바뀌었을 수 있으니 캐시를 비우고 다시 읽는다 */
    try { if (typeof FOOD !== 'undefined' && FOOD) { FOOD.favs = null; } } catch (e) {}
    return (typeof foodFavLoad === 'function') ? foodFavLoad() : [];
  }

  function acWishRender() {
    var box = $('wishList');
    if (!box) { return; }
    var arr = acWishList(), i;
    box.innerHTML = '';
    if (!arr.length) {
      box.innerHTML = '<p class="wish-empty">찜한 곳이 없어요.<br>여행 &gt; 맛집에서 별표를 눌러 담아 보세요.</p>';
    } else {
      for (i = 0; i < arr.length; i++) {
        (function (f) {
          var row = document.createElement('div');
          row.className = 'acitem wishitem';
          var a = document.createElement('button');
          a.type = 'button';
          a.className = 'wish-open';
          a.setAttribute('aria-label', f.name + ' 자세히 보기');
          var tx = document.createElement('span');
          tx.className = 'acitem-tx';
          var t1 = document.createElement('b');
          t1.textContent = f.name;
          var tag = document.createElement('i');
          tag.className = 'wish-cat';
          tag.textContent = (f.kind === 'cafe') ? '카페' : (f.cat || '맛집');
          t1.appendChild(tag);
          tx.appendChild(t1);
          var t2txt = f.dest ? (f.dest + ' 기준') : (f.addr || '');
          if (t2txt) {
            var t2 = document.createElement('em');
            t2.textContent = t2txt;
            tx.appendChild(t2);
          }
          a.appendChild(tx);
          a.addEventListener('click', function () { acWishOpen(f.id); });
          row.appendChild(a);
          var x = document.createElement('button');
          x.type = 'button';
          x.className = 'wish-x';
          x.setAttribute('aria-label', f.name + ' 찜 해제');
          x.textContent = '✕';
          x.addEventListener('click', function (ev) {
            if (ev && ev.preventDefault) { ev.preventDefault(); }
            if (ev && ev.stopPropagation) { ev.stopPropagation(); }
            acWishRemove(f.id);
          });
          row.appendChild(x);
          box.appendChild(row);
        })(arr[i]);
      }
    }
    var go = document.createElement('button');
    go.type = 'button';
    go.className = 'acwish-go';
    go.textContent = '여행 탭에서 보기';
    go.addEventListener('click', function () {
      /* 찜 화면에서 나가면 앱이 쌓은 뒤로가기 단계도 함께 정리한다 */
      acWishPopQuiet();
      showTab('paneWeather');
    });
    box.appendChild(go);
  }

  /* 찜 해제 — 저장값에서 그 id만 빼고 목록·부제를 바로 맞춘다 */
  function acWishRemove(id) {
    id = String(id || '');
    if (!id) { return; }
    var arr = acWishList(), out = [], i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id !== id) { out.push(arr[i]); } }
    if (out.length === arr.length) { return; }
    tombAdd('fav', id);
    foodFavSave(out);
    acWishSync();
    toast('찜을 해제했어요');
  }

  /* 부제·목록을 실제 저장값과 맞춘다 (탭 이동·boot·해제 뒤) */
  function acWishSync() {
    var n = acWishList().length;
    setTxt('acRowWishSub', n ? ('찜한 곳 ' + n + '곳 · 눌러서 보기') : '찜한 곳이 없어요');
    setTxt('wishListSub', n ? ('찜한 곳 ' + n + '곳') : '찜한 곳이 없어요');
    if (TAB_NOW === 'paneWish') { acWishRender(); }
  }

  /* ---------- 찜 하위 화면 (찜 목록 · 상세 — 예약 화면과 같은 방식) ----------
     내 계정의 '찜'을 누르면 목록을 그 자리에서 펼치지 않고 화면을 한 단계 들어간다.
     뒤로가기는 상세 → 찜 목록 → 내 계정 순서. */
  var WISH_SEL = '';

  /* 화면 한 단계 쌓기·되돌리기는 앱 공통 히스토리(navPush·navPopQuiet)를 쓴다 */
  function acWishPushState() { navPush(); }
  function acWishPopQuiet() { navPopQuiet(); }

  function acWishFind(id) {
    var arr = acWishList(), i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id === String(id)) { return arr[i]; } }
    return null;
  }

  function acWishDetailRender(f) {
    if (!f) { return; }
    setTxt('wishDName', f.name || '찜한 곳');
    var lbl = (f.kind === 'cafe') ? '카페' : (f.cat || '맛집');
    setTxt('wishDSub', (f.cat && f.cat !== lbl) ? (lbl + ' · ' + f.cat) : lbl);
    var addrRow = $('wishDAddrRow');
    if (addrRow) { addrRow.hidden = !f.addr; }
    setTxt('wishDAddr', f.addr || '');
    var telRow = $('wishDTelRow'), tel = String(f.tel || '');
    if (telRow) {
      telRow.hidden = !tel;
      if (tel) {
        telRow.setAttribute('href', 'tel:' + tel.replace(/[^0-9+]/g, ''));
        setTxt('wishDTel', tel);
      }
    }
    var destRow = $('wishDDestRow');
    if (destRow) { destRow.hidden = !f.dest; }
    setTxt('wishDDest', f.dest || '');
    var map = $('wishDMap');
    /* 여행 탭의 '카카오맵'과 같은 주소 규칙 + 네이버지도·티맵 */
    if (map) { map.href = 'https://place.map.kakao.com/' + encodeURIComponent(f.id); }
    var wIt = { name: f.name, lat: f.lat, lng: f.lng };
    var wNv = $('wishDNaver');
    if (wNv) {
      wNv.href = naverPlaceWeb(wIt);
      setMapBtn(wNv, naverPlaceApp(wIt), '', naverPlaceWeb(wIt));
    }
    var wTm = $('wishDTmap');
    if (wTm) {
      wTm.href = tmapPlaceHref();
      setMapBtn(wTm, tmapPlaceApp(wIt), storeUrl('tmap'), '');
    }
  }

  /* 내 계정 → 찜 목록 화면 */
  function acWishOpenList() {
    WISH_SEL = '';
    acWishPushState();
    showTab('paneWish');
  }

  /* 찜 목록 → 내 계정 */
  function acWishListBack() {
    acWishPopQuiet();
    showTab('paneAccount');
  }

  /* 찜 목록 → 상세 */
  function acWishOpen(id) {
    var f = acWishFind(id);
    if (!f) { return; }
    WISH_SEL = f.id;
    acWishDetailRender(f);
    /* 브라우저 뒤로가기가 상세 → 찜 목록으로 돌아오게 한 단계 쌓는다 */
    acWishPushState();
    showTab('paneWishDetail');
  }

  /* 상세 → 찜 목록 (뒤로가기 버튼·찜 해제 뒤) */
  function acWishBackToList() {
    acWishPopQuiet();
    showTab('paneWish');
  }

  function acWishRemoveHere() {
    if (!WISH_SEL) { return; }
    var id = WISH_SEL;
    WISH_SEL = '';
    acWishRemove(id);
    acWishBackToList();
  }

  /* ---------- 내 계정 > 내 일정 (목록 · 상세) ----------
     일정은 캘린더 탭이 쓰는 trip.calendar.v1을, 가계부는 trip.ledger.v1을 그대로 읽고 쓴다.
     여행 준비 리스트만 새 키 trip.prep.v1(일정 id별)을 쓴다.
     화면 흐름은 찜과 같다: 내 계정 → 내 일정 목록 → 일정 상세, 뒤로가기는 역순. */
  var PLAN_SEL = '';
  var PLAN_DEST_PICK = null;   /* 도착지 추천에서 고른 값 {name, addr, lat, lng} */
  var PLAN_DEST_ITEMS = [];
  var PLAN_DEST_TMR = 0;
  var PLAN_PREP_KEY = 'trip.prep.v1';

  function planModeText(ev) {
    if (!ev) { return ''; }
    var t = (ev.mode && CAL_MODE_NAME[ev.mode]) ? CAL_MODE_NAME[ev.mode] : '';
    if (ev.mode === 'car' && ev.fuelName) { t = '내 차(' + ev.fuelName + ')'; }
    return t;
  }
  function planFromName(ev) { return (ev && ev.from && ev.from.name) ? String(ev.from.name) : ''; }
  function planToName(ev) { return (ev && ev.to && ev.to.name) ? String(ev.to.name) : ''; }
  /* 출발지·도착지는 저장값에 있는 만큼만 보여 준다. 없는 값은 추측해 만들지 않는다. */
  function planRouteText(ev) {
    var f = planFromName(ev), t = planToName(ev);
    if (f && t) { return f + ' → ' + t; }
    if (t) { return t; }
    if (f) { return f + ' → 도착지 없음'; }
    return '도착지 없음';
  }
  function planFullDate(ds) {
    var p = calParse(ds);
    if (!p) { return String(ds || ''); }
    return p.y + '년 ' + calDateText(ds, true);
  }
  function planWhenLine(ev) {
    var out = planFullDate(ev.date) + ' · ' + calDtext(calDiffDays(ev.date));
    var m = planModeText(ev);
    if (m) { out += ' · ' + m; }
    return out;
  }
  function planSorted(arr) {
    var out = arr.slice(0);
    out.sort(function (a, b) {
      if (a.date !== b.date) { return a.date < b.date ? -1 : 1; }
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    return out;
  }
  /* 오늘 이후(오늘 포함)는 다가오는 일정, 그 전은 지난 일정 — 지난 일정은 최근 것부터 */
  function planGroups() {
    var arr = planSorted(calLoad()), today = calTodayStr(), up = [], past = [], i;
    for (i = 0; i < arr.length; i++) { (arr[i].date >= today ? up : past).push(arr[i]); }
    past.reverse();
    return { up: up, past: past };
  }
  function planRowHtml(ev, past) {
    var id = escHtml(String(ev.id));
    var title = ev.title || planRouteText(ev) || '일정';
    var money = (calNum(ev.cost) && ev.cost > 0) ? ('이동비 ' + comma(Math.round(ev.cost)) + '원') : '';
    return '<button class="acitem planitem' + (past ? ' is-past' : '') + '" type="button" data-plan-id="' + id + '">' +
      '<span class="acitem-tx">' +
        '<b>' + escHtml(title) + '</b>' +
        '<em class="plan-when">' + escHtml(planWhenLine(ev)) + '</em>' +
        '<em>' + escHtml(planRouteText(ev)) + '</em>' +
        (money ? ('<em class="plan-money">' + escHtml(money) + '</em>') : '') +
      '</span>' +
      '<span class="acrow-chev" aria-hidden="true">›</span>' +
    '</button>';
  }
  function planRenderList() {
    var box = $('planList'), empty = $('planEmpty'), sub = $('planListSub');
    if (!box) { return; }
    var g = planGroups(), n = g.up.length + g.past.length, html = [], i;
    if (sub) { sub.textContent = n ? ('다가오는 ' + g.up.length + '개 · 지난 ' + g.past.length + '개') : '저장한 일정이 없어요'; }
    if (!n) {
      box.innerHTML = '';
      if (empty) { empty.hidden = false; }
      return;
    }
    if (empty) { empty.hidden = true; }
    if (g.up.length) {
      html.push('<div class="plan-head">다가오는 일정<span>' + g.up.length + '</span></div>');
      for (i = 0; i < g.up.length; i++) { html.push(planRowHtml(g.up[i], false)); }
    }
    if (g.past.length) {
      html.push('<div class="plan-head is-past">지난 일정<span>' + g.past.length + '</span></div>');
      for (i = 0; i < g.past.length; i++) { html.push(planRowHtml(g.past[i], true)); }
    }
    box.innerHTML = html.join('');
  }
  /* 부제·목록·상세를 실제 저장값과 맞춘다 (탭 이동·일정 담기/지우기 뒤) */
  function acPlanSync() {
    var n = calLoad().length;
    setTxt('acRowPlanSub', n ? ('저장한 일정 ' + n + '개 · 눌러서 보기') : '저장한 일정이 없어요');
    /* 열어 둔 일정이 사라졌으면(고치는 시트에서 지우거나 캘린더 카드에서 지움) 목록으로 돌아간다 */
    if (TAB_NOW === 'panePlanDetail' && (!PLAN_SEL || !calFind(PLAN_SEL))) {
      PLAN_SEL = '';
      acPlanPopQuiet();
      showTab('panePlan');
      return;
    }
    if (TAB_NOW === 'panePlan') { planRenderList(); }
    if (TAB_NOW === 'panePlanDetail') { planRenderDetail(); }
  }

  /* ---- 화면 이동 (앱 공통 히스토리) ---- */
  function acPlanPushState() { navPush(); }
  function acPlanPopQuiet() { navPopQuiet(); }
  function acPlanOpenList() {
    PLAN_SEL = '';
    acPlanPushState();
    showTab('panePlan');
  }
  function acPlanListBack() {
    acPlanPopQuiet();
    showTab('paneAccount');
  }
  function acPlanOpen(id) {
    var ev = calFind(id);
    if (!ev) { acPlanSync(); return; }
    PLAN_SEL = String(ev.id);
    PLAN_DEST_PICK = null;
    planRenderDetail();
    acPlanPushState();
    showTab('panePlanDetail');
  }
  function acPlanBackToList() {
    PLAN_SEL = '';
    acPlanPopQuiet();
    showTab('panePlan');
  }

  /* ---------- 내 계정 > 여행 기록 ----------
     캘린더 일정(trip.calendar.v1) 가운데 **날짜가 지난 일정만**(오늘보다 이전) 모아 자동으로 기록한다.
     오늘 일정은 '다녀온 여행'이 아니므로 넣지 않고, 날짜가 지나면 다음에 열 때 저절로 넘어온다.
     거리는 일정에 저장된 편도 km를 왕복이면 2배로, 편도는 그대로 더하고,
     교통비는 일정에 저장된 예상 이동비(ev.cost)를 그대로 더한다. 사진은 저장하지 않는다.
     한 줄 메모만 새 키 trip.travelMemo.v1(일정 id별)에 남긴다 — 계정 동기화(trip.*)에도 함께 올라간다. */
  var TRAVEL_MEMO_KEY = 'trip.travelMemo.v1';
  var TRAVEL_VIEW = 'all';      /* all | year */
  var TRAVEL_MEMO_TMR = 0;

  function travelMemoLoad() {
    var o = {}, out = {}, k, t;
    try {
      var raw = storeGet(TRAVEL_MEMO_KEY);
      var p = raw ? JSON.parse(raw) : null;
      if (p && typeof p === 'object' && !Array.isArray(p)) { o = p; }
    } catch (e) { o = {}; }
    for (k in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) { continue; }
      t = String(o[k] == null ? '' : o[k]).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 60);
      if (t) { out[String(k)] = t; }
    }
    return out;
  }
  function travelMemoSave(o) {
    try { storeSet(TRAVEL_MEMO_KEY, JSON.stringify(o)); } catch (e) {}
  }
  function travelMemoPut(id, text) {
    if (!id) { return; }
    var o = travelMemoLoad();
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 60);
    if (t) { o[String(id)] = t; } else { delete o[String(id)]; }
    travelMemoSave(o);
  }
  /* 메모 입력: 타자를 칠 때는 잠깐 멈추면(0.5초) 저장하고, 칸을 떠날 때(change)는 바로 저장한다 */
  function travelMemoInput(el) {
    if (!el || !el.getAttribute) { return; }
    var id = el.getAttribute('data-tl-memo');
    if (!id) { return; }
    if (TRAVEL_MEMO_TMR) { clearTimeout(TRAVEL_MEMO_TMR); }
    TRAVEL_MEMO_TMR = setTimeout(function () {
      TRAVEL_MEMO_TMR = 0;
      travelMemoPut(id, el.value);
      travelMemoFlash(id);
    }, 500);
  }
  function travelMemoCommit(el) {
    if (!el || !el.getAttribute) { return; }
    var id = el.getAttribute('data-tl-memo');
    if (!id) { return; }
    if (TRAVEL_MEMO_TMR) { clearTimeout(TRAVEL_MEMO_TMR); TRAVEL_MEMO_TMR = 0; }
    travelMemoPut(id, el.value);
    travelMemoFlash(id);
  }
  function travelMemoFlash(id) {
    var box = $('travelList');
    if (!box || !box.querySelectorAll) { return; }
    var els = box.querySelectorAll('.tl-memo-ok'), i, el = null;
    for (i = 0; i < els.length; i++) { if (els[i].getAttribute('data-tl-ok') === String(id)) { el = els[i]; } }
    if (!el) { return; }
    el.classList.add('is-on');
    if (el.__okTmr) { clearTimeout(el.__okTmr); }
    el.__okTmr = setTimeout(function () { el.classList.remove('is-on'); el.__okTmr = 0; }, 1400);
  }

  /* 날짜가 지난 일정만 — view가 'year'면 올해 것만. 최신 날짜가 위로 온다 */
  function travelPast(view) {
    var arr = calLoad(), today = calTodayStr(), y = String(calTodayParts().y), out = [], i, ev;
    for (i = 0; i < arr.length; i++) {
      ev = arr[i];
      if (!ev || !(String(ev.date) < today)) { continue; }
      if (view === 'year' && String(ev.date).slice(0, 4) !== y) { continue; }
      out.push(ev);
    }
    out.sort(function (a, b) {
      if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    return out;
  }
  function travelRank(map) {
    var out = [], k;
    for (k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)) { out.push({ name: k, n: map[k] }); }
    }
    out.sort(function (a, b) { return (b.n - a.n) || (a.name < b.name ? -1 : (a.name > b.name ? 1 : 0)); });
    return out;
  }
  /* 횟수 · 왕복 포함 총거리 · 총 교통비 · 가장 많이 간 곳 · 많이 이용한 수단 */
  function travelStats(list) {
    var s = { n: list.length, km: 0, kmN: 0, cost: 0, costN: 0, dest: [], modes: [] };
    var dN = {}, mN = {}, i, ev, km, t;
    for (i = 0; i < list.length; i++) {
      ev = list[i];
      km = (calNum(ev.km) && ev.km > 0) ? (Math.round(ev.km) * (ev.round ? 2 : 1)) : 0;
      if (km > 0) { s.km += km; s.kmN++; }
      if (calNum(ev.cost) && ev.cost > 0) { s.cost += Math.round(ev.cost); s.costN++; }
      t = planToName(ev);
      if (t) { dN[t] = (dN[t] || 0) + 1; }
      t = (ev.mode && CAL_MODE_NAME[ev.mode]) ? CAL_MODE_NAME[ev.mode] : '';
      if (t) { mN[t] = (mN[t] || 0) + 1; }
    }
    s.dest = travelRank(dN);
    s.modes = travelRank(mN);
    return s;
  }
  function travelCardHtml(ev) {
    var p = calParse(ev.date), ty = calTodayParts().y;
    var when = (p && p.y !== ty ? p.y + '년 ' : '') + calMonthDayText(ev.date);
    var mode = (ev.mode && CAL_MODE_NAME[ev.mode]) ? CAL_MODE_NAME[ev.mode] : '';
    var kmOne = (calNum(ev.km) && ev.km > 0) ? Math.round(ev.km) : 0;
    var dist = kmOne ? ((ev.round ? '왕복 ' : '편도 ') + comma(kmOne * (ev.round ? 2 : 1)) + 'km') : '거리 미입력';
    var cost = (calNum(ev.cost) && ev.cost > 0) ? (comma(Math.round(ev.cost)) + '원') : '이동비 미입력';
    var ppl = (calNum(ev.people) && ev.people >= 2) ? (ev.people + '명') : '';
    var route = planRouteText(ev);
    var title = String(ev.title || '');
    var showTitle = !!title && title !== route && title !== '일정';
    return '<div class="tl-card">' +
      '<div class="tl-card-h"><b>' + escHtml(when) + '</b><span>' + escHtml(mode || '수단 미입력') + '</span></div>' +
      (showTitle ? ('<p class="tl-title">' + escHtml(title) + '</p>') : '') +
      '<p class="tl-route">' + escHtml(route) + '</p>' +
      '<div class="tl-meta"><span>' + escHtml(dist) + '</span><span>' + escHtml(cost) + '</span>' +
        (ppl ? ('<span>' + escHtml(ppl) + '</span>') : '') + '</div>' +
      '<div class="tl-memo">' +
        '<input class="tl-memo-in" type="text" inputmode="text" maxlength="60" autocomplete="off" data-tl-memo="' + escHtml(String(ev.id)) + '" placeholder="한 줄 메모" aria-label="' + escHtml(when) + ' 여행 메모">' +
        '<span class="tl-memo-ok" data-tl-ok="' + escHtml(String(ev.id)) + '" aria-hidden="true">저장됨</span>' +
      '</div>' +
    '</div>';
  }

  function travelRowSync() {
    var st = travelStats(travelPast('all'));
    setTxt('acRowTravelSub', st.n ? ('총 ' + st.n + '회' + (st.kmN ? (' · ' + comma(st.km) + 'km') : '')) : '다녀온 여행을 모아 봐요');
  }

  function travelSetView(v) {
    TRAVEL_VIEW = (v === 'year') ? 'year' : 'all';
    travelRender();
  }

  function travelRender() {
    var all = travelPast('all');
    var list = (TRAVEL_VIEW === 'year') ? travelPast('year') : all;
    var st = travelStats(list), i;
    var bA = $('travelViewAll'), bY = $('travelViewYear');
    if (bA) { bA.className = (TRAVEL_VIEW === 'all') ? 'is-on' : ''; bA.setAttribute('aria-pressed', TRAVEL_VIEW === 'all' ? 'true' : 'false'); }
    if (bY) { bY.className = (TRAVEL_VIEW === 'year') ? 'is-on' : ''; bY.setAttribute('aria-pressed', TRAVEL_VIEW === 'year' ? 'true' : 'false'); }
    /* 부제 */
    var sub = '다녀온 여행을 모아 봐요';
    if (st.n) {
      sub = (TRAVEL_VIEW === 'year' ? '올해 다녀온 여행 ' : '다녀온 여행 ') + st.n + '회' +
        (st.kmN ? (' · 총 ' + comma(st.km) + 'km') : '');
    } else if (TRAVEL_VIEW === 'year' && all.length) {
      sub = '올해 다녀온 여행이 없어요 · 전체 ' + all.length + '회';
    }
    setTxt('travelSub', sub);

    /* 요약 카드 */
    var sum = $('travelSum');
    if (sum) { sum.hidden = !st.n; }
    setTxt('tlCount', String(st.n));
    setTxt('tlKm', st.kmN ? (comma(st.km) + 'km') : '—');
    setTxt('tlCost', st.costN ? (comma(st.cost) + '원') : '—');
    var top = [], mline = [];
    for (i = 0; i < st.dest.length && i < 3; i++) {
      top.push('<span class="tl-chip"><i>' + escHtml(st.dest[i].name) + '</i><em>' + st.dest[i].n + '회</em></span>');
    }
    if (!top.length) { top.push('<span class="tl-chip is-plain"><i>도착지를 적은 기록이 없어요</i></span>'); }
    var chipsBox = $('tlTopChips');
    if (chipsBox) { chipsBox.innerHTML = top.join(''); }
    for (i = 0; i < st.modes.length && i < 3; i++) {
      mline.push(st.modes[i].name + ' ' + st.modes[i].n + '회');
    }
    var mEl = $('tlModes');
    if (mEl) {
      mEl.hidden = !mline.length;
      mEl.textContent = mline.length ? ('주로 이용한 수단 · ' + mline.join(' · ')) : '';
    }

    /* 다녀온 여행 목록 (최신 날짜순) */
    var box = $('travelList'), html = [];
    for (i = 0; i < list.length; i++) { html.push(travelCardHtml(list[i])); }
    if (box) {
      box.innerHTML = html.join('');
      /* input value는 속성으로 넣지 않고 값으로 채운다 (따옴표·꺾쇠가 있어도 안전하게) */
      var memos = travelMemoLoad(), ins = box.querySelectorAll('.tl-memo-in'), j, id;
      for (j = 0; j < ins.length; j++) {
        id = ins[j].getAttribute('data-tl-memo');
        if (id && memos[id]) { ins[j].value = memos[id]; }
      }
    }

    /* 빈 화면 안내 */
    var em = $('travelEmpty'), btn = $('travelGoCal');
    if (em) {
      em.hidden = !!st.n;
      if (!st.n) {
        if (TRAVEL_VIEW === 'year' && all.length) {
          setTxt('travelEmptyT', '올해 다녀온 여행이 없어요');
          setTxt('travelEmptyB', '전체로 보면 ' + all.length + '회가 있어요. 위의 「전체」를 눌러 보세요.');
          if (btn) { btn.hidden = true; }
        } else {
          setTxt('travelEmptyT', '아직 다녀온 여행이 없어요');
          setTxt('travelEmptyB', '캘린더에 일정을 담으면 날짜가 지난 뒤 자동으로 기록돼요.');
          if (btn) { btn.hidden = false; }
        }
      }
    }
  }

  function travelSync() {
    travelRowSync();
    if (TAB_NOW === 'paneTravelLog') { travelRender(); }
  }

  /* 화면 이동 — 찜·내 일정과 같은 앱 공통 히스토리 */
  function travelOpen() {
    navPush();
    showTab('paneTravelLog');
  }
  function travelBack() {
    navPopQuiet();
    showTab('paneAccount');
  }

  function bindTravel() {
    var row = $('acRowTravelLog');
    if (row) { row.addEventListener('click', travelOpen); }
    var back = $('travelBack');
    if (back) { back.addEventListener('click', travelBack); }
    var gc = $('travelGoCal');
    if (gc) {
      gc.addEventListener('click', function () {
        navPopQuiet();
        showTab('paneCalendar');
      });
    }
    var pane = $('paneTravelLog');
    if (pane) {
      pane.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== pane && t.getAttribute) {
          var v = t.getAttribute('data-tlview');
          if (v) { travelSetView(v); return; }
          t = t.parentNode;
        }
      });
      pane.addEventListener('input', function (ev) {
        var t = ev.target;
        if (t && t.getAttribute && t.getAttribute('data-tl-memo')) { travelMemoInput(t); }
      });
      pane.addEventListener('change', function (ev) {
        var t = ev.target;
        if (t && t.getAttribute && t.getAttribute('data-tl-memo')) { travelMemoCommit(t); }
      });
    }
  }

  /* ---------- 내 계정 > 예산 ----------
     지출은 캘린더 탭 가계부(trip.ledger.v1)를 읽기만 한다.
     예산·N빵 인원만 새 키 trip.budget.v1에 저장한다. */
  var BUDGET_KEY = 'trip.budget.v1';
  var BUDGET_CATS = ['식비', '교통비', '여가/취미', '생활용품', '쇼핑'];
  var BUD_VIEW = { view: 'month', y: 0, m: 0, wk: '', edit: '', nbAll: false };

  function budgetLoad() {
    var o = {};
    try {
      var raw = storeGet(BUDGET_KEY);
      var p = raw ? JSON.parse(raw) : null;
      if (p && typeof p === 'object' && !Array.isArray(p)) { o = p; }
    } catch (e) { o = {}; }
    o.monthTotal = Math.max(0, Math.round(Number(o.monthTotal) || 0));
    if (!o.cats || typeof o.cats !== 'object' || Array.isArray(o.cats)) { o.cats = {}; }
    if (!o.split || typeof o.split !== 'object' || Array.isArray(o.split)) { o.split = {}; }
    if (!o.nb || typeof o.nb !== 'object' || Array.isArray(o.nb)) { o.nb = {}; }
    if (o.view !== 'week') { o.view = 'month'; }
    return o;
  }
  function budgetSave(o) {
    try { localStorage.setItem(BUDGET_KEY, JSON.stringify(o)); } catch (e) {}
  }

  /* 예산도 찜·내 일정과 같은 방식(앱 공통 히스토리)을 쓴다 */
  function acBudgetPushState() { navPush(); }
  function acBudgetPopQuiet() { navPopQuiet(); }
  function budgetOpen() {
    acBudgetPushState();
    showTab('paneBudget');
  }
  function budgetBack() {
    acBudgetPopQuiet();
    showTab('paneAccount');
  }

  /* ---------- 내 계정 > 예약 ----------
     예약은 한 화면(안에서 길찾기·예매·주차·숙소를 고르는 구획)이라 단계는 1개다.
     찜·예산과 같은 방식으로 쌓고, ‹ 버튼과 스와이프가 같은 자리(내 계정)로 돌아온다. */
  function acBookOpen() {
    navPush();
    showTab('paneBook');
  }
  function acBookBack() {
    navPopQuiet();
    showTab('paneAccount');
  }

  /* ---- 날짜·기간 도우미 ---- */
  function budAddDays(ds, n) {
    var p = calParse(ds);
    if (!p) { return ds; }
    var d = new Date(p.y, p.m - 1, p.d + (Number(n) || 0));
    return d.getFullYear() + '-' + calPad(d.getMonth() + 1) + '-' + calPad(d.getDate());
  }
  function budDiff(a, b) {
    var pa = calParse(a), pb = calParse(b);
    if (!pa || !pb) { return 0; }
    return Math.round((new Date(pb.y, pb.m - 1, pb.d) - new Date(pa.y, pa.m - 1, pa.d)) / 86400000);
  }
  function budWeekStart(ds) {
    var p = calParse(ds);
    if (!p) { return ds; }
    return budAddDays(ds, -((calDow(p.y, p.m, p.d) + 6) % 7)); /* 월요일 시작 */
  }
  function budWeekLabel(from) {
    var p = calParse(from), q = calParse(budAddDays(from, 6));
    if (!p || !q) { return ''; }
    return p.m + '.' + p.d + ' – ' + (q.m === p.m ? String(q.d) : (q.m + '.' + q.d));
  }
  function budPeriodRange(isWeek, y, m, wk) {
    if (isWeek) {
      var from = wk || budWeekStart(calTodayStr());
      return { from: from, to: budAddDays(from, 6), label: budWeekLabel(from) };
    }
    var f = y + '-' + calPad(m) + '-01';
    var t = y + '-' + calPad(m) + '-' + calPad(calDaysInMonth(y, m));
    var tp = calTodayParts();
    return { from: f, to: t, label: (y !== tp.y ? y + '년 ' : '') + m + '월' };
  }
  function budEachDay(from, to, fn) {
    var ds = from, n = 0;
    while (ds <= to && n < 400) { fn(ds); ds = budAddDays(ds, 1); n++; }
  }
  function budDigits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, '').slice(0, 9); } /* 최대 999,999,999원 */
  function budInt(v) { var d = budDigits(v); return d ? Math.min(999999999999, Math.round(Number(d))) : 0; }
  function budPct(n) { return Math.max(0, Math.min(999, Math.round(Number(n) || 0))); }

  /* ---- 가계부 읽기 (trip.ledger.v1 — 쓰지 않는다) ---- */
  function budLedgerAll() {
    try {
      var raw = storeGet('trip.ledger.v1');
      var d = raw ? JSON.parse(raw) : {};
      return (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
    } catch (e) { return {}; }
  }
  /* ---- N빵 정산 상태 (trip.budget.v1.nb{날짜:{on, ppl, off}}) ----
     on: 그 날 N빵으로 정산했는지 · ppl: 나눌 인원 · off: 정산에서 뺀 항목 키.
     항목 키는 가계부 'lg:<id>', 일정 이동비 'auto:fuel:<일정id>'처럼 가계부와 같은 값을 쓴다.
     예전 저장값에는 nb가 없으므로 '정산 안 함'(총액 기준)으로 읽는다. */
  function nbStateOf(ds, o) {
    o = o || budgetLoad();
    var nb = (o.nb && typeof o.nb === 'object' && !Array.isArray(o.nb)) ? o.nb[ds] : null;
    if (!nb || typeof nb !== 'object') { return { on: false, has: false, ppl: 1, off: {} }; }
    /* 기본은 1명 — 나누는 사람이 있을 때만 2명 이상으로 올린다 */
    var ppl = Math.round(Number(nb.ppl) || Number((o.split || {})[ds]) || 1);
    if (!(ppl >= 1)) { ppl = 1; }
    return { on: !!nb.on, has: true, ppl: Math.min(50, ppl), off: (nb.off && typeof nb.off === 'object' && !Array.isArray(nb.off)) ? nb.off : {} };
  }
  /* 한 항목이 예산·가계부에 들어갈 내 몫 — 정산 안 한 날, 뺀 항목, 일정 인원 1명은 총액 그대로 */
  function nbMineWith(st, key, amount, evPeople) {
    var a = Math.max(0, Math.round(Number(amount) || 0));
    if (!st || !st.on || a <= 0) { return a; }
    if (key && st.off && st.off[key]) { return a; }
    if (evPeople != null && !(Number(evPeople) >= 2)) { return a; }
    var p = Math.round(Number(st.ppl) || 1);
    if (!(p >= 2)) { return a; }   /* 1명이면 나누지 않는다 — 1인당 절반으로 보이지 않게 */
    return Math.round(a / Math.min(50, p));
  }
  function nbMine(ds, key, amount, evPeople, o) {
    return nbMineWith(nbStateOf(ds, o), key, amount, evPeople);
  }
  /* 하루 지출: 지출 항목(수입 제외·체크 해제 제외) + 일정의 기름값·톨비·주차비(교통비) */
  function budDaySpend(ds, all, o) {
    o = o || budgetLoad();
    var out = [], i, raw = all ? all[ds] : null, items = [], autoOff = {};
    if (Array.isArray(raw)) {
      items = raw;
    } else if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.items)) { items = raw.items; }
      if (raw.autoOff && typeof raw.autoOff === 'object') { autoOff = raw.autoOff; }
    }
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || typeof it !== 'object') { continue; }
      if (it.type === 'income') { continue; }
      if (it.checked === false) { continue; }
      var amt = Math.max(0, Math.round(Number(it.amount) || 0));
      if (!amt) { continue; }
      var ikey = 'lg:' + String(it.id || '');
      out.push({ cat: String(it.cat || '').trim() || '기타', amount: amt, key: ikey, mine: nbMine(ds, ikey, amt, null, o) });
    }
    var autos = [];
    try { autos = (typeof ledgerAutoItems === 'function') ? (ledgerAutoItems(ds) || []) : []; } catch (e) { autos = []; }
    for (i = 0; i < autos.length; i++) {
      var au = autos[i];
      if (!au || autoOff[au.key]) { continue; }
      var a2 = Math.max(0, Math.round(Number(au.amount) || 0));
      if (!a2) { continue; }
      out.push({ cat: '교통비', amount: a2, key: au.key, mine: nbMine(ds, au.key, a2, au.evPeople, o) });
    }
    return out;
  }
  /* 예산 합계 — total은 내 몫 합계, gross는 총액 합계 (N빵 정산한 항목만 작아진다) */
  function budAgg(from, to) {
    var all = budLedgerAll(), o = budgetLoad(), byCat = {}, grossByCat = {};
    var total = 0, gross = 0, days = 0, nbDays = 0, nbItems = 0;
    budEachDay(from, to, function (ds) {
      var items = budDaySpend(ds, all, o), dayNb = false, i;
      if (items.length) { days++; }
      for (i = 0; i < items.length; i++) {
        total += items[i].mine;
        gross += items[i].amount;
        byCat[items[i].cat] = (byCat[items[i].cat] || 0) + items[i].mine;
        grossByCat[items[i].cat] = (grossByCat[items[i].cat] || 0) + items[i].amount;
        if (items[i].mine > 0 && items[i].mine < items[i].amount) { dayNb = true; nbItems++; }
      }
      if (dayNb) { nbDays++; }
    });
    return { total: total, gross: gross, byCat: byCat, grossByCat: grossByCat, days: days, nbDays: nbDays, nbItems: nbItems };
  }

  /* ---- 화면 ---- */
  function budgetRowSync() {
    var el = $('acRowBudgetSub');
    if (!el) { return; }
    try {
      var o = budgetLoad(), tp = calTodayParts();
      var r = budPeriodRange(false, tp.y, tp.m, '');
      var total = budAgg(r.from, r.to).total;
      var b = Number(o.monthTotal) || 0;
      if (!b) {
        el.textContent = total ? ('이번 달 ' + comma(total) + '원') : '예산 미설정 · 눌러서 관리';
        return;
      }
      var left = b - total;
      el.textContent = '이번 달 ' + comma(total) + '원 · ' + (left < 0 ? '예산 초과' : budPct(left / b * 100) + '% 남음');
    } catch (e) {}
  }

  function budgetSync() {
    var o = budgetLoad();
    if (!BUD_VIEW.y) {
      var tp = calTodayParts();
      BUD_VIEW.y = tp.y;
      BUD_VIEW.m = tp.m;
      BUD_VIEW.wk = budWeekStart(calTodayStr());
      BUD_VIEW.view = o.view === 'week' ? 'week' : 'month';
    }
    budgetRender();
  }

  function budGaugeHtml(spent, budget) {
    var R = 62, C = 2 * Math.PI * R;
    if (!budget) {
      return '<div class="bud-ring is-empty"><svg viewBox="0 0 150 150" aria-hidden="true"><circle class="trk" cx="75" cy="75" r="' + R + '" fill="none" stroke-width="12"/></svg>' +
        '<div class="bud-ring-c"><b>—</b><span>예산 없음</span></div></div>';
    }
    var left = budget - spent, over = left < 0;
    var ratio = over ? 1 : Math.max(0, Math.min(1, left / budget));
    var dash = C * ratio;
    var pct = over ? budPct((-left) / budget * 100) : budPct(left / budget * 100);
    return '<div class="bud-ring' + (over ? ' is-over' : '') + '">' +
      '<svg viewBox="0 0 150 150" aria-hidden="true">' +
        '<circle class="trk" cx="75" cy="75" r="' + R + '" fill="none" stroke-width="12"/>' +
        '<circle class="val" cx="75" cy="75" r="' + R + '" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C - dash).toFixed(1) + '"/>' +
      '</svg>' +
      '<div class="bud-ring-c"><b>' + pct + '%</b><span>' + (over ? '초과' : '남음') + '</span></div></div>';
  }

  function budCatIcon(cat) {
    var open = '<svg viewBox="0 0 24 24" fill="none">', close = '</svg>';
    if (cat === '식비') {
      return open + '<path d="M6.4 3.6v6.2a2 2 0 0 0 4 0V3.6M8.4 3.6v16.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M16.6 3.6c1.6 1.2 2.4 3 2.4 5.2 0 1.6-.9 2.6-2.4 2.9v8.7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' + close;
    }
    if (cat === '교통비') {
      return open + '<rect x="3.6" y="4.4" width="16.8" height="12.4" rx="3" stroke="currentColor" stroke-width="1.7"/><path d="M3.6 11h16.8" stroke="currentColor" stroke-width="1.7"/><circle cx="7.2" cy="14.2" r="1" fill="currentColor"/><circle cx="16.8" cy="14.2" r="1" fill="currentColor"/><path d="M7 19.6v1M17 19.6v1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' + close;
    }
    if (cat === '여가/취미') {
      return open + '<rect x="3.4" y="6.6" width="17.2" height="13" rx="3" stroke="currentColor" stroke-width="1.7"/><path d="M8.4 6.6l1.2-2.4h4.8l1.2 2.4" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" stroke="currentColor" stroke-width="1.7"/>' + close;
    }
    if (cat === '생활용품') {
      return open + '<path d="M5.6 8.4h12.8l-1 10.2a2.2 2.2 0 0 1-2.2 2H8.8a2.2 2.2 0 0 1-2.2-2z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 8.4V6.6a3 3 0 0 1 6 0v1.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' + close;
    }
    if (cat === '쇼핑') {
      return open + '<path d="M4.6 8h14.8l-1.2 11.2a1.8 1.8 0 0 1-1.8 1.6H7.6a1.8 1.8 0 0 1-1.8-1.6z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.8 8V6.2a3.2 3.2 0 0 1 6.4 0V8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' + close;
    }
    return open + '<circle cx="6.4" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="17.6" cy="12" r="1.3" fill="currentColor"/>' + close;
  }

  function budgetRender() {
    var pane = $('paneBudget');
    if (!pane) { return; }
    var o = budgetLoad();
    var isWeek = BUD_VIEW.view === 'week';
    var r = budPeriodRange(isWeek, BUD_VIEW.y, BUD_VIEW.m, BUD_VIEW.wk);
    var agg = budAgg(r.from, r.to);
    var budget = isWeek ? Math.round((Number(o.monthTotal) || 0) / 4) : (Number(o.monthTotal) || 0);
    var today = calTodayStr();
    var inPeriod = today >= r.from && today <= r.to;
    var label = r.label;

    /* 기간·보기 토글 */
    setTxt('budPeriod', label);
    var wb = $('budViewWeek'), mb = $('budViewMonth');
    if (wb) { wb.className = isWeek ? 'is-on' : ''; wb.setAttribute('aria-pressed', isWeek ? 'true' : 'false'); }
    if (mb) { mb.className = isWeek ? '' : 'is-on'; mb.setAttribute('aria-pressed', isWeek ? 'false' : 'true'); }

    /* 지출 요약 */
    setTxt('budSumT', inPeriod ? (isWeek ? '이번 주 지출' : '이번 달 지출') : (label + ' 지출'));
    setTxt('budSpent', comma(agg.total));
    var grossEl = $('budGross');
    if (grossEl) {
      grossEl.hidden = !(agg.gross > agg.total);
      grossEl.textContent = agg.gross > agg.total ? ('총 ' + comma(agg.gross) + '원 · N빵 정산 전 금액') : '';
    }
    var g = $('budGauge');
    if (g) { g.innerHTML = budGaugeHtml(agg.total, budget); }

    var left = budget - agg.total, over = budget > 0 && left < 0;
    var duo = $('budDuo');
    if (duo) {
      duo.innerHTML =
        '<div><span>' + (isWeek ? '주 기준 예산' : '예산') + '</span><b>' + (budget ? comma(budget) + '원' : '미설정') + '</b></div>' +
        '<div><span>' + (over ? '넘은 돈' : '남은 예산') + '</span><b' + (over ? ' class="is-over"' : '') + '>' + (budget ? comma(Math.abs(left)) + '원' : '—') + '</b></div>';
    }

    var cta = $('budSetTotal');
    if (cta) {
      cta.textContent = budget ? (isWeek ? '월 예산 수정' : '예산 수정') : (isWeek ? '월 예산 입력' : '예산 입력');
    }
    var editTotal = BUD_VIEW.edit === 'total';
    var te = $('budTotalEdit'), tn = $('budTotalNote'), ti = $('budTotalIn');
    if (te) { te.hidden = !editTotal; }
    if (tn) { tn.hidden = !editTotal; }
    if (ti && editTotal && document.activeElement !== ti) { ti.value = o.monthTotal ? comma(o.monthTotal) : ''; }

    /* 주 평균 · 하루 평균 */
    var foot = '';
    if (!budget) {
      foot = isWeek ? '한 달 예산을 정하면 주 기준으로 나눠 남은 돈을 보여 드려요.' : '예산을 정하면 남은 돈과 쓸 수 있는 비율을 보여 드려요.';
    } else if (over) {
      foot = '예산을 ' + comma(-left) + '원 넘었어요.';
    } else {
      var endDs = r.to < today ? r.to : (r.from > today ? r.from : today);
      var elapsed = Math.max(1, budDiff(r.from, endDs) + 1);
      if (isWeek) {
        var perDay = Math.round(agg.total / elapsed);
        var remain = (today >= r.from && today < r.to) ? (budDiff(today, r.to)) : 0;
        foot = agg.total ? ('하루 평균 ' + comma(perDay) + '원' + (remain > 0 ? (' · 남은 ' + remain + '일') : '')) : '이번 주에 적은 지출이 아직 없어요.';
      } else {
        var perWeek = Math.round(agg.total / (elapsed / 7));
        foot = agg.total ? ('주 평균 ' + comma(perWeek) + '원 · ' + agg.days + '일 기록') : '이번 기간에 적은 지출이 아직 없어요.';
      }
    }
    setTxt('budFoot', foot);
    var nbHintEl = $('budNbHint');
    if (nbHintEl) { nbHintEl.hidden = !(agg.nbItems > 0); }

    /* 카테고리별 예산 */
    setTxt('budCatSub', inPeriod ? (isWeek ? '이번 주' : '이번 달') : label);
    var cats = BUDGET_CATS.slice(), k;
    for (k in agg.byCat) {
      if (BUDGET_CATS.indexOf(k) < 0) { cats.push(k); }
    }
    var html = [], i;
    for (i = 0; i < cats.length; i++) {
      var cat = cats[i];
      var spent = agg.byCat[cat] || 0;
      var catGross = agg.grossByCat[cat] || 0;
      var cb = Math.max(0, Math.round(Number(o.cats[cat]) || 0));
      var tgt = isWeek ? Math.round(cb / 4) : cb;
      var isOver = tgt > 0 && spent > tgt;
      var pct = tgt > 0 ? budPct(spent / tgt * 100) : 0;
      var editing = BUD_VIEW.edit === ('cat:' + cat);
      var sub = tgt > 0
        ? ('예산 ' + comma(tgt) + '원 · ' + (isOver ? ('<span class="bud-over">' + comma(spent - tgt) + '원 초과</span>') : (comma(tgt - spent) + '원 남음')))
        : '예산 정하기 ›';
      html.push('<div class="bud-catwrap">');
      html.push('<button type="button" class="bud-catrow' + (isOver ? ' is-over' : '') + '" data-budcat="' + escHtml(cat) + '" aria-label="' + escHtml(cat) + ' 예산 ' + (tgt ? '수정' : '정하기') + '">');
      html.push('<span class="bud-cat-top"><span class="bud-cat-ic" aria-hidden="true">' + budCatIcon(cat) + '</span>' +
        '<span class="bud-cat-n">' + escHtml(cat) + '</span>' +
        '<span class="bud-cat-a">' + comma(spent) + '원' +
          (catGross > spent ? ('<small>총 ' + comma(catGross) + '원</small>') : '') + '</span></span>');
      if (tgt > 0) {
        html.push('<span class="bud-cat-bar"><i style="width:' + Math.min(100, pct) + '%"></i></span>');
      }
      html.push('<span class="bud-cat-sub' + (tgt > 0 ? '' : ' is-go') + '">' + sub + '</span>');
      html.push('</button>');
      if (editing) {
        html.push('<div class="bud-edit">' +
          '<input class="bud-input" id="budCatIn" type="text" inputmode="numeric" autocomplete="off" maxlength="11" value="' + (cb ? comma(cb) : '') + '" placeholder="예: 300,000" aria-label="' + escHtml(cat) + ' 한 달 예산">' +
          '<button type="button" class="bud-save" data-budsave="cat:' + escHtml(cat) + '">저장</button>' +
          '<button type="button" class="bud-cancel" data-budcancel="1">취소</button></div>');
        html.push('<p class="bud-edit-note">비우고 저장하면 이 카테고리 예산이 없어져요.</p>');
      }
      html.push('</div>');
    }
    var catBox = $('budCats');
    if (catBox) { catBox.innerHTML = html.join(''); }

    /* N빵 정산 — 정산한 날은 내 몫, 정산 전 날은 총액 */
    var rows = [], sumPer = 0, settled = 0;
    budEachDay(r.from, r.to, function (ds) {
      var built;
      try { built = (typeof nbreadBuildItems === 'function') ? nbreadBuildItems(ds, o) : null; } catch (e) { built = null; }
      if (!built || !built.items || !built.items.length) { return; }
      var st = nbStateOf(ds, o), sum = 0, per = 0, cnt = 0, j;
      for (j = 0; j < built.items.length; j++) {
        var it = built.items[j];
        if (!(it.amount > 0)) { continue; }
        sum += it.amount;
        /* 뺀 항목은 내가 다 낸 것으로 보고, 내 몫에는 그대로 더한다 */
        per += nbMineWith(st, it.key, it.amount, it.evPeople);
        cnt++;
      }
      if (!cnt || !sum) { return; }
      var ppl = st.on ? st.ppl : Math.max(1, Math.min(50, Math.round(Number(o.split[ds]) || Number(built.people) || 1)));
      rows.push({ ds: ds, total: sum, ppl: ppl, per: per, on: st.on });
      if (st.on) { settled++; sumPer += per; }
    });
    rows.sort(function (a, b) { return a.ds < b.ds ? 1 : (a.ds > b.ds ? -1 : 0); });
    setTxt('budNbSub', rows.length
      ? ((settled ? (rows.length + '일 중 ' + settled + '일 정산 · ') : '') + (settled ? ('내 몫 합계 ' + comma(sumPer) + '원') : '아직 정산 안 함'))
      : '정산할 내역 없음');
    var show = BUD_VIEW.nbAll ? rows : rows.slice(0, 8);
    var nh = [], n;
    for (n = 0; n < show.length; n++) {
      var row = show[n];
      nh.push('<button type="button" class="bud-nb' + (row.on ? '' : ' is-off') + '" data-budnb="' + escHtml(row.ds) + '" aria-label="' + escHtml(calDateText(row.ds, true)) + ' N빵 정산 열기">' +
        (row.on
          ? ('<span class="bud-nb-l"><b>' + escHtml(calMonthDayText(row.ds)) + '</b><em>' + row.ppl + '명 · 내 몫 ' + comma(row.per) + '원</em></span>' +
             '<span class="bud-nb-r"><b>총 ' + comma(row.total) + '원</b><em>정산됨 ›</em></span>')
          : ('<span class="bud-nb-l"><b>' + escHtml(calMonthDayText(row.ds)) + '</b><em>정산 전 · 누르면 나눠요</em></span>' +
             '<span class="bud-nb-r"><b>' + comma(row.total) + '원</b><em>정산하기 ›</em></span>')) +
        '</button>');
    }
    if (rows.length > show.length) {
      nh.push('<button type="button" class="bud-more" data-budnbmore="1">' + (rows.length - show.length) + '일 더 보기</button>');
    }
    var nbBox = $('budNbs');
    if (nbBox) { nbBox.innerHTML = nh.join(''); }
    var nbEmpty = $('budNbEmpty');
    if (nbEmpty) { nbEmpty.hidden = rows.length > 0; }
    var nbFoot = $('budNbFoot');
    if (nbFoot) {
      nbFoot.hidden = rows.length === 0;
      nbFoot.textContent = 'N빵 창에서 정산을 켜면 그 날 지출이 내 몫으로 예산에 들어가요. 인원·뺄 항목도 함께 기억해 둬요.';
    }
  }

  function budNav(dir) {
    if (BUD_VIEW.view === 'week') {
      var base = BUD_VIEW.wk || budWeekStart(calTodayStr());
      if (dir === 'prev') { BUD_VIEW.wk = budAddDays(base, -7); }
      else if (dir === 'next') { BUD_VIEW.wk = budAddDays(base, 7); }
      else { BUD_VIEW.wk = budWeekStart(calTodayStr()); }
    } else {
      if (dir === 'prev') { BUD_VIEW.m--; if (BUD_VIEW.m < 1) { BUD_VIEW.m = 12; BUD_VIEW.y--; } }
      else if (dir === 'next') { BUD_VIEW.m++; if (BUD_VIEW.m > 12) { BUD_VIEW.m = 1; BUD_VIEW.y++; } }
      else { var tp = calTodayParts(); BUD_VIEW.y = tp.y; BUD_VIEW.m = tp.m; }
    }
    BUD_VIEW.edit = '';
    BUD_VIEW.nbAll = false;
    budgetRender();
  }

  function budSetView(v) {
    var nv = v === 'week' ? 'week' : 'month';
    if (nv === BUD_VIEW.view) { return; }
    BUD_VIEW.view = nv;
    var o = budgetLoad();
    o.view = nv;
    budgetSave(o);
    if (nv === 'week') {
      var tp = calTodayParts();
      var ds = (BUD_VIEW.y === tp.y && BUD_VIEW.m === tp.m) ? calTodayStr() : (BUD_VIEW.y + '-' + calPad(BUD_VIEW.m) + '-01');
      BUD_VIEW.wk = budWeekStart(ds);
    } else {
      var p = calParse(BUD_VIEW.wk || calTodayStr());
      if (p) { BUD_VIEW.y = p.y; BUD_VIEW.m = p.m; }
    }
    BUD_VIEW.edit = '';
    BUD_VIEW.nbAll = false;
    budgetRender();
  }

  function budgetOpenEdit(kind) {
    if (BUD_VIEW.edit === kind) { BUD_VIEW.edit = ''; budgetRender(); return; }
    BUD_VIEW.edit = kind;
    budgetRender();
    var inp = (kind.indexOf('cat:') === 0) ? $('budCatIn') : $('budTotalIn');
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
    }
  }

  function budSaveEdit(kind) {
    var o = budgetLoad();
    if (kind === 'total') {
      var v = budInt($('budTotalIn') ? $('budTotalIn').value : '');
      o.monthTotal = v;
      budgetSave(o);
      BUD_VIEW.edit = '';
      budgetRender();
      budgetRowSync();
      toast(v ? ('예산을 ' + comma(v) + '원으로 저장했어요') : '예산을 지웠어요');
      return;
    }
    if (kind.indexOf('cat:') === 0) {
      var cat = kind.slice(4);
      if (!cat) { return; }
      var v2 = budInt($('budCatIn') ? $('budCatIn').value : '');
      if (v2) { o.cats[cat] = v2; } else { delete o.cats[cat]; }
      budgetSave(o);
      BUD_VIEW.edit = '';
      budgetRender();
      budgetRowSync();
      toast(v2 ? (cat + ' 예산을 ' + comma(v2) + '원으로 저장했어요') : (cat + ' 예산을 지웠어요'));
    }
  }

  function budOpenNbread(ds) {
    if (typeof nbreadOpen !== 'function') { return; }
    try { nbreadOpen(ds); } catch (e) {}
  }

  /* N빵 창의 정산 여부·인원·뺀 항목을 trip.budget.v1에 저장하고 화면을 맞춘다 */
  function nbPersistNow() {
    try {
      if (!NB_STATE || !NB_STATE.ds) { return; }
      var ds = NB_STATE.ds, i, off = {};
      for (i = 0; i < NB_STATE.items.length; i++) {
        var it = NB_STATE.items[i];
        if (it && it.key && it.checked === false) { off[it.key] = 1; }
      }
      var p = Math.max(1, Math.min(50, Math.round(Number(NB_STATE.people) || 1)));
      var o = budgetLoad();
      if (!o.nb || typeof o.nb !== 'object' || Array.isArray(o.nb)) { o.nb = {}; }
      o.nb[ds] = { on: NB_STATE.on ? 1 : 0, ppl: p, off: off };
      o.split[ds] = p;
      budgetSave(o);
      nbRefreshViews();
    } catch (e) {}
  }
  /* N빵 상태가 바뀌면 예산·달력·가계부 숫자를 다시 그린다 */
  function nbRefreshViews() {
    try { if (TAB_NOW === 'paneBudget') { budgetRender(); } } catch (e) {}
    try { budgetRowSync(); } catch (e) {}
    try { calRenderGrid(); } catch (e) {}
    try { calRenderDay(); } catch (e) {}
    try { calRenderSummary(); } catch (e) {}
    try { ledgerRender(); } catch (e) {}
  }
  function budPersistSplit() {
    /* N빵 창의 인원 버튼 처리가 끝난 뒤에 읽는다 */
    setTimeout(nbPersistNow, 0);
  }

  function bindBudget() {
    var row = $('acRowBudget');
    if (row) { row.addEventListener('click', budgetOpen); }
    var back = $('budgetBack');
    if (back) { back.addEventListener('click', budgetBack); }
    var pane = $('paneBudget');
    if (pane) {
      pane.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== pane && t.getAttribute) {
          if (t.getAttribute('data-budnav')) { budNav(t.getAttribute('data-budnav')); return; }
          if (t.getAttribute('data-budview')) { budSetView(t.getAttribute('data-budview')); return; }
          if (t.getAttribute('data-budedit')) { budgetOpenEdit(t.getAttribute('data-budedit')); return; }
          if (t.getAttribute('data-budcat')) { budgetOpenEdit('cat:' + t.getAttribute('data-budcat')); return; }
          if (t.getAttribute('data-budsave')) { budSaveEdit(t.getAttribute('data-budsave')); return; }
          if (t.getAttribute('data-budcancel')) { BUD_VIEW.edit = ''; budgetRender(); return; }
          if (t.getAttribute('data-budnb')) { budOpenNbread(t.getAttribute('data-budnb')); return; }
          if (t.getAttribute('data-budnbmore')) { BUD_VIEW.nbAll = true; budgetRender(); return; }
          t = t.parentNode;
        }
      });
      pane.addEventListener('input', function (ev) {
        var t = ev.target;
        if (!t || !t.className || String(t.className).indexOf('bud-input') < 0) { return; }
        var d = budDigits(t.value);
        var shown = d ? comma(Number(d)) : '';
        if (t.value !== shown) { t.value = shown; }
      });
      pane.addEventListener('keydown', function (ev) {
        var t = ev.target;
        if (!t || !t.className || String(t.className).indexOf('bud-input') < 0) { return; }
        if (ev.key === 'Enter' || ev.keyCode === 13) {
          ev.preventDefault();
          if (BUD_VIEW.edit) { budSaveEdit(BUD_VIEW.edit); }
        } else if (ev.key === 'Escape' || ev.keyCode === 27) {
          BUD_VIEW.edit = '';
          budgetRender();
        }
      });
    }
    /* N빵 창 인원 변경 → 이 기기에 저장 */
    var ppl = $('nbPeople'), mi = $('nbPplMinus'), pl = $('nbPplPlus');
    if (ppl) {
      ppl.addEventListener('input', budPersistSplit);
      ppl.addEventListener('change', budPersistSplit);
    }
    if (mi) { mi.addEventListener('click', budPersistSplit); }
    if (pl) { pl.addEventListener('click', budPersistSplit); }
  }

  /* ---- 일정 상세 ---- */
  function planRenderDetail() {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    setTxt('planDTitle', ev.title || planRouteText(ev) || '일정');
    setTxt('planDSub', planWhenLine(ev));
    setTxt('planDDay', calDtext(calDiffDays(ev.date)));
    setTxt('planDDate', planFullDate(ev.date));
    var fRow = $('planDFromRow');
    if (fRow) { fRow.hidden = !planFromName(ev); }
    setTxt('planDFrom', planFromName(ev));
    setTxt('planDDest', planToName(ev) || '도착지 없음');
    setTxt('planDMode', planModeText(ev) || '이동수단 정보 없음');
    var cost = '';
    if (calNum(ev.cost) && ev.cost > 0) {
      cost = '약 ' + comma(Math.round(ev.cost)) + '원';
      if (ev.people >= 2) { cost += ' · ' + ev.people + '명 ' + (ev.round ? '왕복' : '편도'); }
    }
    setTxt('planDCost', cost || '저장된 예상비 없음');
    var inp = $('planDestIn');
    if (inp && document.activeElement !== inp) { inp.value = planToName(ev); }
    planDestAcClose();
    planLedgerRender();
    planPrepRender();
  }

  /* ---- 도착지 정하기 · 바꾸기 (앱의 도착지 검색·저장값을 그대로 쓴다) ---- */
  function planDestAcClose() {
    var box = $('planDestAc');
    PLAN_DEST_ITEMS = [];
    if (box) { box.innerHTML = ''; box.className = 'ac calac'; box.hidden = true; }
  }
  function planDestAcRender(items) {
    var box = $('planDestAc');
    PLAN_DEST_ITEMS = (items || []).slice(0, 6);
    if (!box) { return; }
    if (!PLAN_DEST_ITEMS.length) {
      box.innerHTML = '<li class="ac-empty">검색 결과가 없어요. 이름을 직접 적고 저장해도 돼요.</li>';
      box.className = 'ac calac is-open';
      box.hidden = false;
      return;
    }
    var html = [], i;
    for (i = 0; i < PLAN_DEST_ITEMS.length; i++) {
      var it = PLAN_DEST_ITEMS[i];
      html.push('<li role="option" data-planac-i="' + i + '">' +
        '<span class="ac-n"><b>' + escHtml(it.name) + '</b><em>' + escHtml(it.kind || '장소') + '</em></span>' +
        (it.addr && it.addr !== it.name ? ('<span class="ac-a">' + escHtml(it.addr) + '</span>') : '') +
        '</li>');
    }
    box.innerHTML = html.join('');
    box.className = 'ac calac is-open';
    box.hidden = false;
  }
  function planDestChoose(i) {
    var it = PLAN_DEST_ITEMS[i];
    if (!it) { return; }
    PLAN_DEST_PICK = { name: it.name, addr: it.addr || '', lat: it.lat, lng: it.lng };
    var inp = $('planDestIn');
    if (inp) { inp.value = it.name; }
    planDestAcClose();
  }
  /* 일정(trip.calendar.v1)의 도착지만 바꾼다. 나머지 저장값은 건드리지 않는다. */
  function planSaveEventDest(ev, to) {
    var arr = calLoad(), i, hit = false;
    for (i = 0; i < arr.length; i++) {
      if (String(arr[i].id) !== String(ev.id)) { continue; }
      if (to && to.name) {
        var o = { name: String(to.name) };
        if (to.addr) { o.addr = String(to.addr); }
        if (isNum(to.lat) && isNum(to.lng)) { o.lat = to.lat; o.lng = to.lng; }
        arr[i].to = o;
      } else {
        arr[i].to = null;
      }
      arr[i].updated = Date.now();
      hit = true;
    }
    if (!hit) { return false; }
    return calPersist(arr);
  }
  /* 앱(어디로·뭐타)의 현재 도착지를 이 일정의 도착지로 맞춘다 */
  function planApplyAppDest(to) {
    if (!to || !to.name) { return false; }
    var hasXY = isNum(to.lat) && isNum(to.lng);
    try {
      if (hasXY) {
        setGeo('to', { name: String(to.name), addr: to.addr ? String(to.addr) : '', lat: to.lat, lng: to.lng, kind: '내 일정' });
      } else {
        /* 이름만 아는 도착지 — 지도에 점을 찍지 않고 입력칸 이름만 맞춘다 */
        GEO.to = null;
        GEO_LBL.to = String(to.name);
        syncGeoInputs();
        writeInputs();
        render();
        drawGeo();
        pushUrl();
        if (typeof syncRouteUI === 'function') { syncRouteUI(); }
      }
      return true;
    } catch (e) { return false; }
  }
  function planDestSave() {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var inp = $('planDestIn');
    var txt = inp ? String(inp.value || '').replace(/^\s+|\s+$/g, '') : '';
    var pick = PLAN_DEST_PICK;
    var to = null;
    if (txt) {
      if (pick && pick.name === txt) { to = { name: pick.name, addr: pick.addr || '', lat: pick.lat, lng: pick.lng }; }
      else { to = { name: txt }; }   /* 직접 적은 이름만 — 좌표는 추측하지 않는다 */
    }
    if (!planSaveEventDest(ev, to)) { toast('이 브라우저에 저장하지 못했어요'); return; }
    PLAN_DEST_PICK = null;
    planDestAcClose();
    if (to) {
      var ok = planApplyAppDest(to);
      toast(ok ? '도착지를 저장했어요 · 앱 도착지도 바뀌었어요' : '도착지를 저장했어요');
    } else {
      toast('일정의 도착지를 지웠어요');
    }
    planRenderDetail();
    planRenderList();
  }

  /* 내 일정 상세에서 바로 고치기 — 캘린더 탭과 같은 '일정 고치기' 시트를 그대로 연다 */
  function planEditOpen() {
    var ev = calFind(PLAN_SEL);
    if (!ev) { toast('일정을 찾을 수 없어요'); return; }
    calSheetOpen(ev.id, ev.date, false);
  }

  /* ---- 그 날 가계부 (trip.ledger.v1 — 캘린더 탭과 같은 저장소) ---- */
  function planLedgerRender() {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var ds = ev.date, d = ledgerGetDay(ds), autos = ledgerAutoItems(ds);
    var st = nbStateOf(ds);
    var list = $('planLedgerList'), html = [], total = 0, mine = 0, i;
    setTxt('planLedgerDate', calDateText(ds, true));
    if (!list) { return; }
    for (i = 0; i < autos.length; i++) {
      var au = autos[i], on = !d.autoOff[au.key];
      if (on) { total += au.amount; mine += nbMineWith(st, au.key, au.amount, au.evPeople); }
      html.push('<li class="' + (on ? '' : 'is-off') + '">' +
        '<label><input type="checkbox" data-planled-chk="' + escHtml(au.key) + '"' + (on ? ' checked' : '') + '><span>' + escHtml(au.name) + '</span></label>' +
        '<em>' + escHtml(comma(au.amount) + '원') + (on && nbMineWith(st, au.key, au.amount, au.evPeople) < au.amount ? ('<small>내 몫 ' + escHtml(comma(nbMineWith(st, au.key, au.amount, au.evPeople)) + '원') + '</small>') : '') + '</em>' +
        '</li>');
    }
    for (i = 0; i < d.items.length; i++) {
      var it = d.items[i], chk = it.checked !== false, amt = Math.max(0, Math.round(Number(it.amount) || 0));
      var iMine = nbMineWith(st, 'lg:' + it.id, amt, null);
      if (chk) { total += amt; mine += iMine; }
      html.push('<li class="lg-item' + (chk ? '' : ' is-off') + '">' +
        '<label class="lg-chk"><input type="checkbox" data-planled-chk="' + escHtml(it.id) + '"' + (chk ? ' checked' : '') +
          ' aria-label="' + escHtml(it.name) + ' 합계에 넣기"></label>' +
        '<button type="button" class="lg-i-btn" data-planled-edit="' + escHtml(it.id) + '" aria-label="' + escHtml(it.name) + ' 고치기">' +
        '<span class="lg-i-main"><span class="lg-i-name">' + escHtml(it.name) + '</span></span>' +
        '<em>' + escHtml(comma(amt) + '원') + (chk && iMine < amt ? ('<small>내 몫 ' + escHtml(comma(iMine) + '원') + '</small>') : '') + '</em>' +
        '</button>' +
        '<button type="button" class="pack-del" data-planled-del="' + escHtml(it.id) + '" aria-label="' + escHtml(it.name) + ' 지우기">×</button>' +
        '</li>');
    }
    list.innerHTML = html.join('');
    var empty = $('planLedgerEmpty');
    if (empty) { empty.hidden = (autos.length + d.items.length) > 0; }
    var hint2 = $('planLedgerHint');
    if (hint2) { hint2.hidden = d.items.length <= 0; }
    setTxt('planLedgerTotal', comma(total) + '원');
    var nbEl = $('planLedgerNb');
    if (nbEl) {
      nbEl.hidden = !(st.on && mine < total);
      nbEl.textContent = (st.on && mine < total) ? ('· 내 몫 ' + comma(mine) + '원') : '';
    }
  }
  /* 가계부 저장값이 바뀌면 캘린더 탭 화면도 같이 맞춘다 (읽기 방식 그대로 재렌더만) */
  function planRefreshCalendar() {
    try { if (typeof ledgerRender === 'function') { ledgerRender(); } } catch (e) {}
    try { if (typeof calRenderDay === 'function') { calRenderDay(); } } catch (e) {}
    try { if (typeof calRenderUpcoming === 'function') { calRenderUpcoming(); } } catch (e) {}
    try { if (typeof calRenderMonthSum === 'function') { calRenderMonthSum(); } } catch (e) {}
  }
  function planLedgerAdd() {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var nEl = $('planLedgerName'), aEl = $('planLedgerAmt');
    var name = nEl ? String(nEl.value || '').replace(/^\s+|\s+$/g, '') : '';
    var amt = Math.max(0, Math.round(Number(aEl ? aEl.value : '') || 0));
    if (!name) { toast('이름을 입력해 주세요'); return; }
    if (!amt) { toast('금액을 입력해 주세요'); return; }
    var d = ledgerGetDay(ev.date);
    d.items.push({ id: 'lg' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36), name: name, amount: amt, checked: true });
    ledgerSetDay(ev.date, d);
    if (nEl) { nEl.value = ''; }
    if (aEl) { aEl.value = ''; }
    planLedgerRender();
    planRefreshCalendar();
    planRenderList();
    toast('가계부에 추가했어요');
  }
  function planLedgerToggle(key) {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var d = ledgerGetDay(ev.date), i;
    if (String(key).indexOf('auto:') === 0) {
      d.autoOff[key] = !d.autoOff[key];
    } else {
      for (i = 0; i < d.items.length; i++) {
        if (String(d.items[i].id) === String(key)) { d.items[i].checked = (d.items[i].checked === false); break; }
      }
    }
    ledgerSetDay(ev.date, d);
    planLedgerRender();
    planRefreshCalendar();
  }
  function planLedgerDel(id) {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var d = ledgerGetDay(ev.date), out = [], i;
    for (i = 0; i < d.items.length; i++) { if (String(d.items[i].id) !== String(id)) { out.push(d.items[i]); } }
    d.items = out;
    tombAdd('ledger', id);
    ledgerSetDay(ev.date, d);
    planLedgerRender();
    planRefreshCalendar();
    planRenderList();
  }

  /* ---- 여행 준비 리스트 (일정 id별 — trip.prep.v1, 캘린더 일정 카드와 같은 저장소) ---- */
  function planPrepAll() {
    return prepStoreRead();
  }
  function planPrepList(id) {
    /* 캘린더 카드와 같은 목록 — 일정에 남아 있는 옛 준비물(ev.packs)도 같이 읽어 온다 */
    return prepListOf(calFind(id));
  }
  function planPrepWrite(id, arr) {
    /* 저장소·일정·캘린더 카드를 한 번에 맞춘다 */
    return prepSaveOf(calFind(id), arr);
  }
  function planPrepRender() {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    if (PACK_EDIT) { PACK_EDIT = null; }
    var arr = planPrepList(ev.id), list = $('planPrepList'), html = [], done = 0, i;
    for (i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (it.done) { done++; }
      html.push('<li class="' + (it.done ? 'is-done' : '') + '" data-planprepid="' + escHtml(it.id) + '">' +
        '<label class="plan-chk"><input type="checkbox" data-planprep-chk="' + escHtml(it.id) + '"' + (it.done ? ' checked' : '') + ' aria-label="' + escHtml(it.text) + ' 챙김"></label>' +
        '<button type="button" class="pack-txt" data-planprep-edit="' + escHtml(it.id) + '" aria-label="' + escHtml(it.text) + ' 고치기">' +
        '<span>' + escHtml(it.text) + '</span>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17.2V20h2.8L17 9.8l-2.8-2.8L4 17.2Zm14.9-9.6 1.4-1.4a1.3 1.3 0 0 0 0-1.9l-.6-.6a1.3 1.3 0 0 0-1.9 0l-1.4 1.4 2.5 2.5Z"/></svg>' +
        '</button>' +
        '<button type="button" class="pack-del" data-planprep-del="' + escHtml(it.id) + '" aria-label="' + escHtml(it.text) + ' 지우기">×</button>' +
        '</li>');
    }
    if (list) { list.innerHTML = html.join(''); }
    var empty = $('planPrepEmpty');
    if (empty) { empty.hidden = arr.length > 0; }
    var hint = $('planPrepHint');
    if (hint) { hint.hidden = arr.length === 0; }
    var dflt = $('planPrepDefault');
    if (dflt) { dflt.hidden = arr.length > 0; }
    setTxt('planPrepProg', done + '/' + arr.length);
  }
  function planPrepAdd(text) {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return false; }
    var tx = String(text || '').replace(/^\s+|\s+$/g, '');
    if (!tx) { return false; }
    var arr = planPrepList(ev.id);
    arr.push({ id: 'q' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36), text: tx.slice(0, 40), done: false });
    planPrepWrite(ev.id, arr);
    planPrepRender();
    return true;
  }
  function planPrepToggle(id) {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var arr = planPrepList(ev.id), i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id === String(id)) { arr[i].done = !arr[i].done; break; } }
    planPrepWrite(ev.id, arr);
    planPrepRender();
  }
  function planPrepDel(id) {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var arr = planPrepList(ev.id), out = [], i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id !== String(id)) { out.push(arr[i]); } }
    tombAdd('prep', id);
    planPrepWrite(ev.id, out);
    planPrepRender();
  }
  /* 이름 고치기 — 체크박스는 토글, 글자를 눌러 고치기 */
  function planPrepRename(id, text) {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return 'gone'; }
    var t = String(text == null ? '' : text).replace(/^\s+|\s+$/g, '').slice(0, 40);
    var arr = planPrepList(ev.id), i, idx = -1;
    for (i = 0; i < arr.length; i++) { if (arr[i].id === String(id)) { idx = i; } }
    if (idx < 0) { return 'gone'; }
    if (!t) { return 'empty'; }
    if (arr[idx].text === t) { return 'same'; }
    for (i = 0; i < arr.length; i++) { if (i !== idx && arr[i].text === t) { return 'dup'; } }
    arr[idx].text = t;
    planPrepWrite(ev.id, arr);
    return 'ok';
  }
  function planPrepBeginEdit(id) {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var arr = planPrepList(ev.id), old = null, i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id === String(id)) { old = arr[i].text; } }
    var row = packElRow('planPrepList', 'data-planprepid', id);
    if (old === null || !row) { return; }
    packEditStart({ row: row, old: old, apply: function (v) { return planPrepRename(id, v); }, redraw: planPrepRender });
  }
  function planPrepDefaults() {
    var ev = calFind(PLAN_SEL);
    if (!ev) { return; }
    var base = ['신분증', '충전기', '우산', '상비약'], arr = planPrepList(ev.id), i;
    for (i = 0; i < base.length; i++) {
      arr.push({ id: 'q' + Date.now().toString(36) + i + Math.floor(Math.random() * 100).toString(36), text: base[i], done: false });
    }
    planPrepWrite(ev.id, arr);
    planPrepRender();
    toast('기본 준비물을 넣었어요 — 필요 없는 건 지워 주세요');
  }

  function bindPlan() {
    var row = $('acRowPlan');
    if (row) { row.addEventListener('click', acPlanOpenList); }
    var lb = $('planListBack');
    if (lb) { lb.addEventListener('click', acPlanListBack); }
    var bk = $('planBack');
    if (bk) { bk.addEventListener('click', acPlanBackToList); }
    var editBtn = $('planDEdit');
    if (editBtn) { editBtn.addEventListener('click', planEditOpen); }
    var gc = $('planGoCal');
    if (gc) {
      gc.addEventListener('click', function () {
        acPlanPopQuiet();
        showTab('paneCalendar');
      });
    }
    var lp = $('panePlan');
    if (lp) {
      lp.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== lp && t.getAttribute) {
          var id = t.getAttribute('data-plan-id');
          if (id !== null) { acPlanOpen(id); return; }
          t = t.parentNode;
        }
      });
    }
    var dp = $('panePlanDetail');
    if (dp) {
      dp.addEventListener('change', function (ev) {
        var t = ev.target;
        if (!t || !t.getAttribute) { return; }
        var ck = t.getAttribute('data-planled-chk');
        if (ck !== null) { planLedgerToggle(ck); return; }
        var pc = t.getAttribute('data-planprep-chk');
        if (pc !== null) { planPrepToggle(pc); return; }
      });
      dp.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== dp && t.getAttribute) {
          var ld = t.getAttribute('data-planled-del');
          if (ld !== null) { planLedgerDel(ld); return; }
          var le = t.getAttribute('data-planled-edit');
          if (le !== null) {
            var lev = calFind(PLAN_SEL);
            ledgerSheetEdit(lev ? lev.date : packDay(), le);
            return;
          }
          var pd = t.getAttribute('data-planprep-del');
          if (pd !== null) { planPrepDel(pd); return; }
          var pe = t.getAttribute('data-planprep-edit');
          if (pe !== null) { planPrepBeginEdit(pe); return; }
          t = t.parentNode;
        }
      });
    }
    var save = $('planDestSave');
    if (save) { save.addEventListener('click', planDestSave); }
    var di = $('planDestIn');
    if (di) {
      di.addEventListener('input', function () {
        PLAN_DEST_PICK = null;
        var q = String(di.value || '').replace(/^\s+|\s+$/g, '');
        if (PLAN_DEST_TMR && typeof clearTimeout === 'function') { clearTimeout(PLAN_DEST_TMR); }
        if (q.length < 2) { planDestAcClose(); return; }
        PLAN_DEST_TMR = setTimeout(function () {
          if (String(di.value || '').replace(/^\s+|\s+$/g, '') !== q) { return; }
          if (K.ready && typeof searchWhich === 'function') {
            searchWhich('to', q, function (items) {
              if (String(di.value || '').replace(/^\s+|\s+$/g, '') !== q) { return; }
              planDestAcRender((items && items.length) ? items : calAcFallback(q));
            });
          } else {
            planDestAcRender(calAcFallback(q));
          }
        }, 260);
      });
      di.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) { e.preventDefault(); planDestSave(); }
      });
      di.addEventListener('focus', function () {
        if (typeof setTimeout !== 'function' || !di.scrollIntoView) { return; }
        setTimeout(function () { try { di.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }, 220);
      });
      di.addEventListener('blur', function () {
        if (typeof setTimeout === 'function') { setTimeout(planDestAcClose, 200); }
        else { planDestAcClose(); }
      });
    }
    var dac = $('planDestAc');
    if (dac) {
      var pick = function (ev) {
        var t = ev.target;
        while (t && t !== dac && t.getAttribute) {
          var ii = t.getAttribute('data-planac-i');
          if (ii !== null) {
            if (ev.preventDefault) { ev.preventDefault(); }
            planDestChoose(parseInt(ii, 10));
            return;
          }
          t = t.parentNode;
        }
      };
      dac.addEventListener('mousedown', pick);
      dac.addEventListener('click', pick);
    }
    var la = $('planLedgerAdd'), ln = $('planLedgerName'), lam = $('planLedgerAmt');
    if (la) { la.addEventListener('click', planLedgerAdd); }
    if (lam) {
      lam.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) { e.preventDefault(); planLedgerAdd(); }
      });
    }
    if (ln) {
      ln.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) { e.preventDefault(); if (lam && !lam.value) { lam.focus(); } else { planLedgerAdd(); } }
      });
    }
    var pa = $('planPrepAdd'), pin = $('planPrepIn'), pdft = $('planPrepDefault');
    if (pa) {
      pa.addEventListener('click', function () {
        if (planPrepAdd(pin ? pin.value : '')) { if (pin) { pin.value = ''; } toast('준비물에 담았어요'); }
      });
    }
    if (pin) {
      pin.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) { e.preventDefault(); if (planPrepAdd(pin.value)) { pin.value = ''; toast('준비물에 담았어요'); } }
      });
    }
    if (pdft) { pdft.addEventListener('click', planPrepDefaults); }
  }

  function acPaneRender() {
    var s = window.__mwotaAuth || null;
    /* 아직 확인 전(idle·loading·connecting)에는 로그인 카드를 뒤집지 않고 지금 화면을 그대로 둔다 */
    var known = !!(s && (s.status === 'signedIn' || s.status === 'signedOut' || s.status === 'unavailable'));
    var on = known && s.status === 'signedIn' && !!s.user;
    var inn = $('acmeIn'), out = $('acmeOut'), lo = $('acmeLogout');
    if (known) {
      if (inn) { inn.hidden = !on; }
      if (out) { out.hidden = !!on; }
      if (lo) { lo.hidden = !on; }
    }
    if (on) {
      var v = acctView(s.user);
      setTxt('acmeName', v.name || String(v.email || '').split('@')[0] || '내 계정');
      var uidNow2 = (s.user && s.user.uid) || '';
      var via = /^kakao:/.test(uidNow2) ? '카카오 계정' : (/^naver:/.test(uidNow2) ? '네이버 계정' : (/^apple:/.test(uidNow2) ? '애플 계정' : ''));
      setTxt('acmeMail', v.email || via || '');
      avatarInto('acmeAv', v);
    }
    /* 계정 문서(이름·사진)를 한 번 읽어온다 — 이벤트 순서에 기대지 않는다 */
    var uidNow = on ? (s.user.uid || '') : '';
    if (on && !PROF_LOADED && PROF_UID !== uidNow) {
      PROF_LOADED = true;
      var C = window.MwotaCloud;
      if (C && C.profile) {
        C.profile().then(function (p) {
          if (!p) { PROF_LOADED = false; PROF_UID = ''; return; }   /* 아직 로그인 전이면 다음에 다시 */
          PROF_UID = uidNow;
          PROF = { name: p.name || '', photo: p.photo || '' };
          acPaneRender();
        })['catch'](function () { PROF_LOADED = false; PROF_UID = ''; });
      } else {
        PROF_LOADED = false;
      }
    }
    if (known && !on) { PROF_LOADED = false; PROF_UID = ''; PROF = { name: '', photo: '' }; }
    if (known) {
      var ed = $('acmeEdit'), wd = $('acmeWithdraw');
      if (ed) { ed.hidden = !on; }
      if (wd) { wd.hidden = !on; }
    }
    acWishSync();
    acPlanSync();
    travelRowSync();
    budgetRowSync();
    bkSyncNow();
    acmeSyncRender(window.__mwotaCloud);
    syncToolCarSub();
    notifyRender();
    setFsRender();
  }

  /* ---------- 계정 탭 · 설정 ---------- */
  var NOTIFY_KEY = 'trip.notify.v1';
  var APP_VER = '2026.12.2';
  /* 알림 시점은 '며칠 전'만 쓴다 — 하루 전(1) / 3일 전(3) / 1주일 전(7) */
  var NOTIFY_LEAD_DAYS = { '1d': 1, '3d': 3, '7d': 7 };
  var NOTIFY_WHEN_LABEL = { '1d': '하루 전', '3d': '3일 전', '7d': '1주일 전' };

  function notifyLeadDays(when) {
    return NOTIFY_LEAD_DAYS[when] || NOTIFY_LEAD_DAYS['1d'];
  }
  /* 출발 시각(departMs)에서 설정한 만큼 앞당긴 알림 시각 — 같은 시각의 D-1·D-3·D-7 */
  function notifyAt(departMs, when) {
    var t = Number(departMs);
    if (!isFinite(t) || !t) { return null; }
    var d = new Date(t);
    d.setDate(d.getDate() - notifyLeadDays(when));
    return d.getTime();
  }
  /* 알림 시점을 저장하는 곳이 여기 하나라서, 옛 값(3시간 전·1시간 전·1달 전 등)은
     '하루 전'으로 정규화하고 저장값도 새 형식으로 다시 써 둔다. */
  function notifyLoad() {
    var o = { on: false, when: '1d' };
    try {
      var raw = storeGet(NOTIFY_KEY);
      var p = raw ? JSON.parse(raw) : null;
      if (p && typeof p === 'object') {
        o.on = !!p.on;
        if (Object.prototype.hasOwnProperty.call(NOTIFY_LEAD_DAYS, p.when)) {
          o.when = p.when;
        } else if (p.when) {
          try { storeSet(NOTIFY_KEY, JSON.stringify({ on: o.on, when: o.when })); } catch (e2) {}
        }
      }
    } catch (e) {}
    return o;
  }
  function notifySave(o) {
    var when = Object.prototype.hasOwnProperty.call(NOTIFY_LEAD_DAYS, o && o.when) ? o.when : '1d';
    storeSet(NOTIFY_KEY, JSON.stringify({ on: !!(o && o.on), when: when }));
  }
  /* 앱 빌드·다른 화면에서도 같은 계산을 쓰도록 노출 */
  window.mwotaNotifyAt = notifyAt;

  /* ---------- 출발 전 알림 실제 발송 ----------
     저장한 일정(캘린더)의 날짜를 출발일로 보고, 설정한 만큼 앞선 날에 브라우저 알림을 띄운다.
     앱(탭)이 열려 있는 동안에만 동작한다. 푸시 서버가 없어 앱을 닫으면 배경 알림은 못 보낸다.
     나중에 Capacitor 같은 앱 빌드로 옮기면 이 타이머 대신 로컬 알림 플러그인을 쓰면 된다. */
  var NOTIFY_SENT_KEY = 'trip.notifySent.v1';
  var NOTIFY_DEPART_HOUR = 9;            /* 일정에 시각이 없으면 그날 오전 9시 출발로 본다 */
  var NOTIFY_TICK_MS = 60 * 1000;        /* 1분마다 도래한 알림이 있는지 확인 */
  var NOTIFY_GRACE_MS = 10 * 60 * 1000;  /* 앱이 잠깐 멈춰도 10분 안에 확인했으면 보낸다 */
  var NOTIFY_WATCH = { t: null };

  function notifySentLoad() {
    try {
      var raw = storeGet(NOTIFY_SENT_KEY);
      var o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  function notifySentSave(o) { storeSet(NOTIFY_SENT_KEY, JSON.stringify(o || {})); }

  /* 일정의 출발 시각(ms) — 날짜 + (있으면) 시각, 없으면 그날 오전 9시 */
  function notifyDepartMs(ev) {
    if (!ev || !ev.date) { return null; }
    var p = calParse(ev.date);
    if (!p) { return null; }
    var h = (ev.hour === undefined || ev.hour === null || !isFinite(Number(ev.hour))) ? NOTIFY_DEPART_HOUR : Math.max(0, Math.min(23, Math.round(Number(ev.hour))));
    var mi = (ev.min === undefined || ev.min === null || !isFinite(Number(ev.min))) ? 0 : Math.max(0, Math.min(59, Math.round(Number(ev.min))));
    return new Date(p.y, p.m - 1, p.d, h, mi, 0, 0).getTime();
  }

  function notifyBodyText(ev, when, departMs) {
    var d = new Date(departMs);
    var md = (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    var rel = (when === '3d') ? '3일 뒤' : ((when === '7d') ? '1주일 뒤' : '내일');
    var name = (ev && ev.title) ? String(ev.title) : '일정';
    return rel + '(' + md + ') ' + name + ' 출발이에요';
  }

  function notifyReady() {
    return (typeof Notification !== 'undefined') && Notification.permission === 'granted';
  }

  /* 서비스 워커 알림을 쓰면 누르고 앱을 열 수 있다. 없으면 페이지 알림으로 대신한다. */
  function notifyFire(title, body, tag) {
    var opts = { body: body, tag: tag, icon: './icon-192.png', badge: './icon-192.png', data: { url: './' } };
    try {
      if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg && reg.showNotification) { reg.showNotification(title, opts); }
          else { new Notification(title, opts); }
        }).catch(function () { try { new Notification(title, opts); } catch (e) {} });
        return true;
      }
    } catch (e) {}
    try { new Notification(title, opts); return true; } catch (e) { return false; }
  }

  /* 지금 도래한 알림을 보낸다. 보낸 것은 id|시점으로 기록해 다시 띄우지 않는다. */
  function notifyScan(nowMs) {
    var out = [];
    var o = notifyLoad();
    if (!o.on || !notifyReady()) { return out; }
    var now = (nowMs === undefined || nowMs === null) ? Date.now() : Number(nowMs);
    if (!isFinite(now)) { return out; }
    var sent = notifySentLoad(), changed = false;
    var arr = calLoad();
    for (var i = 0; i < arr.length; i++) {
      var ev = arr[i];
      var dep = notifyDepartMs(ev);
      if (!dep) { continue; }
      var at = notifyAt(dep, o.when);
      if (!at) { continue; }
      var key = String(ev.id) + '|' + o.when;
      if (sent[key]) { continue; }
      /* 아직 이르거나, 앱을 닫아 둔 사이에 지나간 알림은 띄우지 않는다 */
      if (now < at || (now - at) > NOTIFY_GRACE_MS) { continue; }
      var body = notifyBodyText(ev, o.when, dep);
      if (!notifyFire('출발 전 알림', body, key)) { continue; }
      sent[key] = now;
      changed = true;
      out.push({ id: String(ev.id), when: o.when, at: at, title: '출발 전 알림', body: body });
    }
    if (changed) { notifySentSave(sent); }
    return out;
  }

  function notifyWatchStart() {
    if (NOTIFY_WATCH.t || typeof setInterval !== 'function') { return; }
    NOTIFY_WATCH.t = setInterval(function () { notifyScan(Date.now()); }, NOTIFY_TICK_MS);
    notifyScan(Date.now());
  }

  /* 같은 페이지에서 알림 동작을 직접 확인할 때 쓰는 창구 */
  window.mwotaNotify = {
    at: notifyAt, departMs: notifyDepartMs, body: notifyBodyText,
    scan: notifyScan, start: notifyWatchStart, sent: notifySentLoad
  };

  function setSegRender(box, attr, val) {
    if (!box || !box.querySelectorAll) { return; }
    var bs = box.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute(attr) === val;
      bs[i].className = on ? 'is-on' : '';
      bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function notifyRender() {
    var o = notifyLoad();
    var sw = $('setNotifySw');
    if (sw) { sw.setAttribute('aria-checked', o.on ? 'true' : 'false'); }
    setSegRender($('setNotifyWhen'), 'data-when', o.when);
    var note = $('setNotifyNote');
    if (!note) { return; }
    var perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    var lab = NOTIFY_WHEN_LABEL[o.when] || '하루 전';
    if (!o.on) {
      note.textContent = '켜 두면 저장한 일정에 맞춰 출발 ' + lab + '에 알려 드려요. 앱을 열어 둔 동안에만 떠요.';
    } else if (perm === 'granted') {
      note.textContent = '켜져 있어요 · 출발 ' + lab + '에 알려 드려요. 일정 날짜의 오전 9시를 출발 시각으로 보고, 앱을 열어 둔 동안에만 떠요.';
    } else if (perm === 'denied') {
      note.textContent = '브라우저가 알림을 막고 있어요. 주소창 옆 사이트 설정에서 알림을 허용하면 출발 ' + lab + '에 떠요.';
    } else if (perm === 'unsupported') {
      note.textContent = '이 브라우저에서는 알림을 띄울 수 없어 알림 시점만 저장돼요.';
    } else {
      note.textContent = '알림을 허용하면 출발 ' + lab + '에 알려 드려요. 앱을 열어 둔 동안에만 떠요.';
    }
  }

  function setFsRender() {
    setSegRender($('setFs'), 'data-fs', UI.fs);
    setSegRender($('setTheme'), 'data-mode', UI.mode);
    setSegRender($('setColors'), 'data-theme', UI.theme);
    setSegRender($('setFont'), 'data-font', UI.font);
    var sub = $('setDisplaySub');
    if (sub) {
      sub.textContent = '글자 ' + (DISP_FS_NAME[UI.fs] || '보통') + ' · ' + (DISP_COLOR_NAME[UI.theme] || '뭐타') + (UI.mode === 'dark' ? ' · 어둡게' : '') + ' · ' + (DISP_FONT_NAME[UI.font] || '기본 고딕');
    }
  }

  /* 화면 설정 시트 — 글자 크기·테마·색·글꼴을 한곳에서 */
  var DISP_FS_NAME = { n: '보통', lg: '크게', xl: '아주 크게' };
  var DISP_COLOR_NAME = { signature: '뭐타', yellow: '노랑', blue: '파랑', green: '초록', pink: '핑크', orange: '주황', purple: '보라', red: '빨강', white: '흰색', black: '검정' };
  var DISP_FONT_NAME = { gothic: '기본 고딕', round: '둥근 체', serif: '명조 체', gowun: '고운돋움', modern: '모던 체' };

  function dispOpen() {
    var sh = $('dispSheet');
    if (!sh) { return; }
    setFsRender();
    sh.hidden = false;
    var btn = $('setDisplay');
    if (btn) { btn.setAttribute('aria-expanded', 'true'); }
    var pan = $('dispPanel');
    if (pan && pan.focus) { try { pan.focus(); } catch (e) {} }
    sheetHistPush('dispSheet');
  }

  function dispClose() {
    var sh = $('dispSheet');
    if (sh) { sh.hidden = true; }
    var btn = $('setDisplay');
    if (btn) { btn.setAttribute('aria-expanded', 'false'); }
    sheetHistPop('dispSheet');
  }

  function shareInvite() {
    var url = 'https://bnm1347-hue.github.io/car-cost-calculator/';
    var text = '내 차·택시·버스·지하철 vs KTX·SRT·고속버스·항공, 총비용과 시간을 한 번에 비교하는 뭐타';
    mwotaShare({ title: '뭐타 — 이동 비용 비교', text: text, url: url, dialogTitle: '친구에게 공유' }).then(function (r) {
      if (r.cancelled) { return; }
      if (r.method === 'clipboard') { toast(r.ok ? '초대 링크를 복사했어요' : '초대 링크를 복사하지 못했어요'); }
    });
  }

  /* ---------- 내 정보 수정 시트 ---------- */
  var PROF_DRAFT = { name: '', photo: '' };

  function profRenderAv() {
    var u = (window.__mwotaAuth && window.__mwotaAuth.user) || null;
    var v = { name: PROF_DRAFT.name || (u && u.name) || '', email: (u && u.email) || '', photo: PROF_DRAFT.photo || ((u && u.photo) || '') };
    avatarInto('profAv', v);
  }

  function openProf() {
    var u = (window.__mwotaAuth && window.__mwotaAuth.user) || null;
    if (!u) { return; }
    PROF_DRAFT = { name: PROF.name || u.name || '', photo: PROF.photo || '' };
    var inp = $('profName');
    if (inp) { inp.value = PROF_DRAFT.name; }
    profRenderAv();
    sheetSwapClose('quickSheet');
    var sh = $('profSheet');
    if (sh) { sh.hidden = false; }
    var pan = $('profPanel');
    if (pan && pan.focus) { try { pan.focus(); } catch (e) {} }
    sheetHistPush('profSheet');
  }

  function closeProf() {
    var sh = $('profSheet');
    if (sh) { sh.hidden = true; }
    sheetHistPop('profSheet');
  }

  function shrinkPhoto(file, cb) {
    var img = new Image();
    var url = URL.createObjectURL(file);
    img.onload = function () {
      try {
        var side = Math.min(img.width, img.height) || 1;
        var c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
        URL.revokeObjectURL(url);
        cb(c.toDataURL('image/jpeg', 0.82));
      } catch (e) {
        URL.revokeObjectURL(url);
        toast('사진을 바꾸지 못했어요');
      }
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('사진을 읽지 못했어요'); };
    img.src = url;
  }

  function saveProf() {
    var C = window.MwotaCloud;
    var inp = $('profName');
    var name = String((inp && inp.value) || '').trim().slice(0, 20);
    if (name.length < 1) { toast('이름을 한 글자 이상 적어 주세요'); return; }
    if (!C || !C.saveProfile) { toast('지금은 저장할 수 없어요'); return; }
    var btn = $('profSave');
    if (btn) { btn.disabled = true; }
    C.saveProfile({ name: name, photo: PROF_DRAFT.photo }).then(function (p) {
      PROF = { name: p.name, photo: p.photo };
      acPaneRender();
      closeProf();
      toast('내 정보를 저장했어요');
    }).catch(function () {
      toast('저장하지 못했어요. 잠시 뒤 다시 눌러 주세요');
    }).then(function () { if (btn) { btn.disabled = false; } });
  }

  var WITHDRAW_ARMED = false;
  var WITHDRAW_TIMER = null;

  function armWithdraw(btn) {
    if (!WITHDRAW_ARMED) {
      WITHDRAW_ARMED = true;
      btn.className = 'acct-withdraw is-armed';
      btn.textContent = '정말 탈퇴할까요? 한 번 더 누르면 계정 저장 데이터와 계정이 모두 지워져요 (되돌릴 수 없어요)';
      WITHDRAW_TIMER = setTimeout(function () {
        WITHDRAW_ARMED = false;
        btn.className = 'acct-withdraw';
        btn.textContent = '회원 탈퇴';
      }, 6000);
      return;
    }
    if (WITHDRAW_TIMER) { clearTimeout(WITHDRAW_TIMER); WITHDRAW_TIMER = null; }
    WITHDRAW_ARMED = false;
    btn.disabled = true;
    var C = window.MwotaCloud;
    if (!C || !C.deleteAccount) { btn.disabled = false; return; }
    C.deleteAccount().then(function () {
      PROF = { name: '', photo: '' };
      btn.className = 'acct-withdraw';
      btn.textContent = '회원 탈퇴';
      acPaneRender();
      toast('탈퇴했어요. 계정 저장 데이터를 지웠어요');
    }).catch(function (err) {
      var code = (err && err.code) || '';
      btn.className = 'acct-withdraw';
      btn.textContent = '회원 탈퇴';
      toast(code === 'auth/requires-recent-login'
        ? '보안을 위해 로그아웃 후 다시 로그인하고 탈퇴해 주세요'
        : '탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요');
    }).then(function () { btn.disabled = false; });
  }

  function bindAccountPane() {
    ['acmeLoginGoogle', 'acmeLoginKakao', 'acmeLoginNaver'].forEach(function (id) {
      var b = $(id);
      if (b) { b.addEventListener('click', function () { startSignIn(b.getAttribute('data-provider')); }); }
    });
    /* 예전 id 로 남은 참조가 있어도 구글 로그인이 되게 */
    var lg = $('acmeLogin'); if (lg) { lg.addEventListener('click', function () { startSignIn('google'); }); }
    var ed = $('acmeEdit'); if (ed) { ed.addEventListener('click', openProf); }
    var px = $('profX'); if (px) { px.addEventListener('click', closeProf); }
    var pc = $('profCancel'); if (pc) { pc.addEventListener('click', closeProf); }
    var ps = $('profSave'); if (ps) { ps.addEventListener('click', saveProf); }
    var psh = $('profSheet');
    if (psh) { psh.addEventListener('click', function (ev) { if (ev.target === psh) { closeProf(); } }); }
    var pbtn = $('profPhotoBtn'), pin = $('profPhotoIn');
    if (pbtn && pin) {
      pbtn.addEventListener('click', function () { pin.value = ''; pin.click(); });
      pin.addEventListener('change', function () {
        var f = pin.files && pin.files[0];
        if (!f) { return; }
        shrinkPhoto(f, function (data) { PROF_DRAFT.photo = data; profRenderAv(); });
      });
    }
    var pclr = $('profPhotoClear');
    if (pclr) { pclr.addEventListener('click', function () { PROF_DRAFT.photo = ''; profRenderAv(); }); }
    var wd = $('acmeWithdraw'); if (wd) { wd.addEventListener('click', function () { armWithdraw(wd); }); }

    /* 설정 */
    var nsw = $('setNotifySw');
    if (nsw) {
      nsw.addEventListener('click', function () {
        var o = notifyLoad();
        o.on = !o.on;
        notifySave(o);
        if (o.on && ('Notification' in window) && Notification.permission === 'default') {
          try { Notification.requestPermission().then(function () { notifyRender(); notifyScan(Date.now()); }); } catch (e) {}
        }
        if (o.on) { notifyWatchStart(); }
        notifyRender();
        toast(o.on ? '출발 전 알림을 켰어요' : '출발 전 알림을 껐어요');
      });
    }
    var nw = $('setNotifyWhen');
    if (nw) {
      nw.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-when]') : null;
        if (!b) { return; }
        var o = notifyLoad();
        o.when = b.getAttribute('data-when');
        o.on = true;
        notifySave(o);
        notifyWatchStart();
        notifyRender();
        toast('출발 ' + (NOTIFY_WHEN_LABEL[o.when] || '하루 전') + '에 알려 드릴게요');
      });
    }
    var fsel = $('setFs');
    if (fsel) {
      fsel.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-fs]') : null;
        if (!b) { return; }
        UI.fs = b.getAttribute('data-fs');
        uiApply(true);
        setFsRender();
      });
    }
    var tsel = $('setTheme');
    if (tsel) {
      tsel.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-mode]') : null;
        if (!b) { return; }
        UI.mode = b.getAttribute('data-mode');
        uiApply(true);
        setFsRender();
      });
    }
    var inv = $('setInvite'); if (inv) { inv.addEventListener('click', shareInvite); }
    var trm = $('setTerms');
    if (trm) {
      trm.addEventListener('click', function () {
        var box = $('setTermsBody');
        if (!box) { return; }
        var open = box.hidden;
        box.hidden = !open;
        trm.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    var tc = $('toolCar'); if (tc) { tc.addEventListener('click', function () { openCarSheet(); }); }
    var ti = $('toolInstall'); if (ti) { ti.addEventListener('click', function () { openPwa(); }); }
    var tb = $('toolBasis'); if (tb) { tb.addEventListener('click', function () { openBasis(); }); }
    var col = $('setColors');
    if (col) {
      col.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-theme]') : null;
        if (!b) { return; }
        UI.theme = b.getAttribute('data-theme');
        uiApply(true);
        setFsRender();
      });
    }
    var fnt = $('setFont');
    if (fnt) {
      fnt.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-font]') : null;
        if (!b) { return; }
        UI.font = b.getAttribute('data-font');
        uiApply(true);
        setFsRender();
      });
    }
    var urs = $('setUiReset');
    if (urs) {
      urs.addEventListener('click', function () {
        UI.fs = 'n'; UI.font = 'gothic'; UI.theme = 'signature'; UI.mode = 'light';
        uiApply(true);
        setFsRender();
        toast('화면 설정을 처음으로 되돌렸어요');
      });
    }
    var sd = $('setDisplay'); if (sd) { sd.addEventListener('click', dispOpen); }
    var dx = $('dispX'); if (dx) { dx.addEventListener('click', dispClose); }
    var dd = $('dispDone'); if (dd) { dd.addEventListener('click', dispClose); }
    var dmask = $('dispSheet');
    if (dmask) {
      dmask.addEventListener('click', function (ev) { if (ev.target === dmask) { dispClose(); } });
    }
    if (document.addEventListener) {
      document.addEventListener('keydown', function (ev) {
        if (!ev || ev.key !== 'Escape') { return; }
        var sh = $('dispSheet');
        if (sh && !sh.hidden) { dispClose(); }
      });
    }
    var ver = $('setVersion');
    if (ver) { ver.textContent = '뭐타 웹 v' + APP_VER + ' · bnm1347@naver.com'; }
    var lo = $('acmeLogout'); if (lo) { lo.addEventListener('click', function () { doSignOut(lo); }); }
    var bk = $('acRowBook'); if (bk) { bk.addEventListener('click', function () { acBookOpen(); }); }
    var back = $('bookBack'); if (back) { back.addEventListener('click', function () { acBookBack(); }); }
    var bcal = $('calAddBook');
    if (bcal) { bcal.addEventListener('click', function () { calSheetOpen('', CAL.sel || calTodayStr(), true); }); }
    var wi = $('acRowWish');
    if (wi) { wi.addEventListener('click', function () { acWishOpenList(); }); }
    bindPlan();
    bindTravel();
    bindBudget();
    var wlb = $('wishListBack');
    if (wlb) { wlb.addEventListener('click', function () { acWishListBack(); }); }
    var wb = $('wishBack');
    if (wb) { wb.addEventListener('click', function () { acWishBackToList(); }); }
    var mdb = $('modeDetailBack');
    if (mdb) { mdb.addEventListener('click', function () { modeDetailBack(); }); }
    tdBind();
    var wr = $('wishDRemove');
    if (wr) { wr.addEventListener('click', function () { acWishRemoveHere(); }); }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('popstate', function () {
        /* 앱이 X·바깥 탭으로 스스로 닫은 시트 칸은 건너뛴다 */
        if (SHEET_QUIET > 0) { SHEET_QUIET--; return; }
        /* 열려 있는 시트가 있으면 그 시트만 닫고 탭은 그대로 둔다 */
        if (sheetHistBack()) { return; }
        /* 앱이 ‹ 버튼으로 스스로 되돌린 단계는 이미 화면을 옮겼으니 건너뛴다 */
        if (NAV_QUIET > 0) { NAV_QUIET--; return; }
        /* 탭 전환 때 여러 단계를 한 번에 걷어낸 경우 — 화면은 이미 옮겨져 있다 */
        if (NAV_CLEAR > 0) { NAV_CLEAR = 0; NAV_DEPTH = 0; return; }
        /* iOS 스와이프·브라우저 뒤로가기: 한 번에 한 단계만 위로 올라간다 */
        var cur = TAB_NOW;
        var up = NAV_PARENT[cur];
        if (!up) { NAV_DEPTH = 0; return; }
        if (NAV_DEPTH > 0) { NAV_DEPTH--; }
        if (cur === 'paneWishDetail') { WISH_SEL = ''; }
        if (cur === 'panePlanDetail') { PLAN_SEL = ''; PLAN_DEST_PICK = null; }
        NAV_UP++;
        showTab(up);
        if (cur === 'paneModeDetail') { mdRestoreScroll(); }
      });
    }
    if (document.addEventListener) {
      document.addEventListener('mwota:auth', function (ev) {
        var d = ev && ev.detail;
        /* 카카오·네이버에서 돌아온 실패는 화면이 새로 뜬 뒤라 여기서 한 번만 알려 준다 */
        if (d && d.error && (d.status === 'signedOut' || d.status === 'signedIn')) {
          var msg = (d.error && d.error.message) || '로그인하지 못했어요';
          if (msg && msg !== ACCT_LAST_ERR) { ACCT_LAST_ERR = msg; toast(msg); }
        }
        if (!d || !d.error) { ACCT_LAST_ERR = ''; }
        acPaneRender();
      });
      document.addEventListener('mwota:cloud', function (ev) {
        acmeSyncRender(ev.detail);
        var d = ev.detail || {};
        if (d.signedIn && d.status !== 'loading' && !PROF.name) {
          PROF_LOADED = false;
          acPaneRender();
        }
      });
      document.addEventListener('mwota:profile', function (ev) {
        PROF = (ev.detail && ev.detail.profile) || { name: '', photo: '' };
          acPaneRender();
      });
    }
    acPaneRender();
  }

  function applySavedByKey(key) {
    var arr = loadSaved();
    for (var i = 0; i < arr.length; i++) {
      if (String(arr[i].id) === String(key)) { applySaved(arr[i].id); return true; }
    }
    return false;
  }

  /* ---------- 메뉴: 지도 선택 (카카오 / 네이버) ---------- */
  function goCarSettings() {
    MODE.sel = 'car';
    openModeDetail('car');
    var el = $('segFuel') || $('panel_car');
    var run = function () {
      if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'center' }); } catch (e) {} }
      if (el && el.classList) {
        el.classList.add('ui-flash');
        setTimeout(function () { if (el.classList) { el.classList.remove('ui-flash'); } }, 1400);
      }
    };
    setTimeout(run, 220);
  }

  function openBasis() {
    var card = $('basisCard'), btn = $('basisToggle');
    if (card) { card.className = 'foot-card basis-card is-open'; }
    if (btn) { btn.setAttribute('aria-expanded', 'true'); }
    if (card && card.scrollIntoView) { try { card.scrollIntoView({ block: 'start' }); } catch (e) {} }
  }

  /* ---------- 내 차 · 유종 설정 시트 (내 계정 탭에서 바로) ---------- */
  function syncToolCarSub() {
    setTxt('toolCarSub', fuelName() + ' · 연비 ' + S.trip.eff + 'km/L · 유가 ' + comma(S.trip.unit) + '원/L');
  }

  /* 시트에서 고친 연비·유가를 뭐타 탭 입력칸에도 그대로 보이게 (치는 중인 칸은 건드리지 않는다) */
  function syncCarInputs(exceptEl) {
    var map = [['tEff', S.trip.eff], ['tUnit', S.trip.unit], ['sheetEff', S.trip.eff], ['sheetUnit', S.trip.unit]];
    for (var i = 0; i < map.length; i++) {
      var el = $(map[i][0]);
      if (!el || el === exceptEl) { continue; }
      var v = map[i][1];
      /* 같은 값이면 표기(13.0)를 건드리지 않는다 */
      if (el.value !== '' && Number(el.value) === Number(v)) { continue; }
      el.value = String(v);
    }
  }

  function openCarSheet() {
    sheetSwapClose('quickSheet'); sheetSwapClose('pwaSheet');
    writeInputs();
    syncToolCarSub();
    var s = $('carSheet');
    if (!s) { return; }
    s.hidden = false;
    var tc = $('toolCar');
    if (tc) { tc.setAttribute('aria-expanded', 'true'); }
    var pan = $('carPanel');
    if (pan) {
      if (pan.scrollTop) { pan.scrollTop = 0; }
      if (pan.focus) { try { pan.focus(); } catch (e) {} }
    }
    sheetHistPush('carSheet');
  }

  function closeCarSheet() {
    var s = $('carSheet');
    if (s) { s.hidden = true; }
    var tc = $('toolCar');
    if (tc) { tc.setAttribute('aria-expanded', 'false'); }
    syncToolCarSub();
    sheetHistPop('carSheet');
  }

  function openQuick() {
    sheetSwapClose('pwaSheet');
    fillQuick();
    var s = $('quickSheet');
    if (!s) { return; }
    s.hidden = false;
    var pan = $('quickPanel');
    if (pan && pan.focus) { try { pan.focus(); } catch (e) {} }
    sheetHistPush('quickSheet');
  }
  function closeQuick() {
    var s = $('quickSheet');
    if (s) { s.hidden = true; }
    sheetHistPop('quickSheet');
  }

  function fillQuick() {
    var now = routeSummary();
    setTxt('qNow', now || '아직 고르지 않았어요');
    var nEl = $('qNow');
    if (nEl) { nEl.className = now ? '' : 'is-empty'; }
    var box = $('qSaved');
    if (!box) { return; }
    box.innerHTML = '';
    var arr = loadSaved();
    if (!arr.length) {
      box.innerHTML = '<p class="qempty">저장된 길이 없어요. 아래에서 출발지·도착지를 바로 바꿔 보세요.</p>';
      return;
    }
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      var label = it.label || (it.from.name + ' → ' + it.to.name);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qchip';
      b.setAttribute('data-qs', it.id);
      b.innerHTML = '<span>' + escHtml(label) + '</span>';
      box.appendChild(b);
    }
  }

  function quickJump(w) {
    closeQuick();
    showTab('paneRoute');
    setRouteOpen(true);
    var inp = $(w === 'to' ? 'geoTo' : 'geoFrom');
    var card = $('mapCard') || inp;
    var run = function () {
      if (card && card.scrollIntoView) { try { card.scrollIntoView({ block: 'center' }); } catch (e) {} }
      if (inp && inp.focus) { try { inp.focus(); } catch (e) {} }
    };
    setTimeout(run, 90);
  }

  function openPwa() {
    sheetSwapClose('quickSheet');
    var s = $('pwaSheet');
    if (s) {
      s.hidden = false;
      var pan = $('pwaPanel');
      if (pan && pan.focus) { try { pan.focus(); } catch (e) {} }
      sheetHistPush('pwaSheet');
    }
  }
  function closePwa() {
    var s = $('pwaSheet');
    if (s) { s.hidden = true; }
    sheetHistPop('pwaSheet');
  }

  function bindOverlays() {
    var qb = $('btnQuick'); if (qb) { qb.addEventListener('click', openQuick); }
    var qx = $('quickX'); if (qx) { qx.addEventListener('click', closeQuick); }
    var qs = $('quickSheet');
    if (qs) { qs.addEventListener('click', function (ev) { if (ev.target === qs) { closeQuick(); } }); }
    var qf = $('qFrom'); if (qf) { qf.addEventListener('click', function () { quickJump('from'); }); }
    var qt = $('qTo'); if (qt) { qt.addEventListener('click', function () { quickJump('to'); }); }
    var ql = $('qSaved');
    if (ql) {
      ql.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== ql) {
          var k = t.getAttribute && t.getAttribute('data-qs');
          if (k) {
            if (applySavedByKey(k)) { closeQuick(); showTab('paneRoute'); toast('자주 가는 길을 불러왔어요'); }
            return;
          }
          t = t.parentNode;
        }
      });
    }
    /* 내 차 · 유종 설정 시트 — 닫기 · 바깥 탭 · 차종 칩 · 값이 바뀌면 자막 즉시 갱신 */
    var cx = $('carX'); if (cx) { cx.addEventListener('click', closeCarSheet); }
    var cdn = $('carDone'); if (cdn) { cdn.addEventListener('click', closeCarSheet); }
    var csh = $('carSheet');
    if (csh) {
      csh.addEventListener('click', function (ev) {
        if (ev.target === csh) { closeCarSheet(); return; }
        var t = ev.target;
        while (t && t !== csh) {
          var dv = t.getAttribute && t.getAttribute('data-eff');
          if (dv) {
            var si = $('sheetEff');
            if (si) { si.value = dv; si.dispatchEvent(new Event('input', { bubbles: true })); }
            return;
          }
          t = t.parentNode;
        }
        setTimeout(syncToolCarSub, 0);
      });
      csh.addEventListener('input', function (ev) {
        syncToolCarSub();
        var t = ev.target, p = (t && t.getAttribute) ? t.getAttribute('data-k') : '';
        if (p === 'trip.eff' || p === 'trip.unit') { syncCarInputs(t); }
      });
    }
    var px = $('pwaX'); if (px) { px.addEventListener('click', closePwa); }
    var po = $('pwaOk'); if (po) { po.addEventListener('click', closePwa); }
    var ps = $('pwaSheet');
    if (ps) { ps.addEventListener('click', function (ev) { if (ev.target === ps) { closePwa(); } }); }
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('keydown', function (ev) {
        if (!ev || ev.key !== 'Escape') { return; }
        var q = $('quickSheet'), w = $('pwaSheet'), pr = $('profSheet'), cr = $('carSheet');
        if (cr && !cr.hidden) { closeCarSheet(); return; }
        if (q && !q.hidden) { closeQuick(); return; }
        if (pr && !pr.hidden) { closeProf(); return; }
        if (w && !w.hidden) { closePwa(); }
      });
    }
  }


  /* ================= 도착지 날씨 · 주차 · 역 ================= */
  var WX = { key:'', days:null, err:false, loading:false, parkKey:'', hubKey:'', note:'' };
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  var WX_TONE = { sun:'#D97706', cloudsun:'#D97706', cloud:'#475569', rain:'#0369A1', snow:'#0284C7', storm:'#7C3AED', fog:'#64748B' };

  function destPlace() {
    var p = placeOf('to');
    if (!p || typeof p.lat !== 'number' || typeof p.lng !== 'number' || !isFinite(p.lat) || !isFinite(p.lng)) { return null; }
    return p;
  }

  function wxKeyOf(p) { return p ? (p.lat.toFixed(3) + ',' + p.lng.toFixed(3)) : ''; }

  function wxDate(dstr) {
    if (!dstr) { return null; }
    var a = String(dstr).split('-');
    if (a.length !== 3) { return null; }
    return new Date(+a[0], (+a[1]) - 1, +a[2]);
  }

  function wxInfo(code) {
    code = toNum(code, 0);
    if (code === 0) { return { ic:'sun', t:'맑음', tone:WX_TONE.sun }; }
    if (code === 1) { return { ic:'sun', t:'대체로 맑음', tone:WX_TONE.sun }; }
    if (code === 2) { return { ic:'cloudsun', t:'구름 조금', tone:WX_TONE.cloudsun }; }
    if (code === 3) { return { ic:'cloud', t:'흐림', tone:WX_TONE.cloud }; }
    if (code === 45 || code === 48) { return { ic:'fog', t:'안개', tone:WX_TONE.fog }; }
    if (code >= 51 && code <= 57) { return { ic:'rain', t:'이슬비', tone:WX_TONE.rain }; }
    if (code >= 61 && code <= 67) { return { ic:'rain', t:'비', tone:WX_TONE.rain }; }
    if (code === 71 || code === 73 || code === 75 || code === 77) { return { ic:'snow', t:'눈', tone:WX_TONE.snow }; }
    if (code >= 80 && code <= 82) { return { ic:'rain', t:'소나기', tone:WX_TONE.rain }; }
    if (code === 85 || code === 86) { return { ic:'snow', t:'소나기 눈', tone:WX_TONE.snow }; }
    if (code >= 95) { return { ic:'storm', t:'천둥번개', tone:WX_TONE.storm }; }
    return { ic:'cloud', t:'흐림', tone:WX_TONE.cloud };
  }

  function wxAdvice(code, tmax, tmin, pop) {
    code = toNum(code, 0);
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) { return '눈 예보가 있어요. KTX·대중교통이 편할 수 있어요.'; }
    if (toNum(pop, 0) >= 60 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
      return '비 예보가 있어요. 우산을 챙기고 KTX·대중교통이 편할 수 있어요.';
    }
    if (toNum(pop, 0) >= 40) { return '비 올 가능성이 있어요. 우산을 챙기면 좋아요.'; }
    if (toNum(tmax, 0) >= 33) { return '무더위 예보예요. 물과 그늘을 챙기세요.'; }
    if (toNum(tmax, 0) <= 3) { return '쌀쌀해요. 따뜻하게 입으세요.'; }
    return '이동하기 무난한 날씨예요.';
  }

  /* 비·눈이 올 것 같은 날인지 (아이콘 판단과 같은 기준) */
  function isWet(code, pop) {
    code = toNum(code, 0);
    if (toNum(pop, 0) >= 60) { return true; }
    if (code >= 51 && code <= 67) { return true; }
    if (code >= 71 && code <= 77) { return true; }
    if (code >= 80 && code <= 86) { return true; }
    return code >= 95;
  }

  function fmtTemp(v) {
    if (v === null || v === undefined) { return '-'; }
    var n = Math.round(toNum(v, 0));
    return (n > 0 ? n : n) + '°';
  }

  function fmtDistM(m) {
    m = toNum(m, 0);
    if (!m) { return ''; }
    if (m < 1000) { return Math.round(m) + 'm'; }
    return (Math.round(m / 100) / 10).toFixed(1) + 'km';
  }

  function weatherFetch(force) {
    var p = destPlace();
    var list = $('wxList');
    if (!p) {
      WX.days = null; WX.err = false; WX.key = '';
      renderWeather();
      return;
    }
    var key = wxKeyOf(p);
    if (!force && WX.key === key && (WX.days || WX.err || WX.loading)) { return; }
    WX.key = key; WX.loading = true; WX.err = false; WX.days = null;
    renderWeather();
    var done = function (days) {
      if (WX.key !== key) { return; }
      WX.loading = false;
      WX.days = days;
      WX.err = !days;
      renderWeather();
      renderWxBadge();
    };
    if (typeof fetch !== 'function') { done(null); return; }
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lng +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&timezone=Asia%2FSeoul&forecast_days=7';
    /* 응답이 오지 않으면 8초 뒤 그만 기다리고 안내로 바꾼다 */
    var ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
    var timer = null;
    if (ctrl && typeof setTimeout === 'function') {
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 8000);
    }
    try {
      fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) { return r.json(); }).then(function (j) {
        if (timer && typeof clearTimeout === 'function') { clearTimeout(timer); }
        var d = j && j.daily;
        if (!d || !d.time || !d.time.length) { done(null); return; }
        var out = [], i;
        for (i = 0; i < d.time.length; i++) {
          out.push({
            date: d.time[i],
            code: d.weather_code ? d.weather_code[i] : 0,
            tmax: d.temperature_2m_max ? d.temperature_2m_max[i] : null,
            tmin: d.temperature_2m_min ? d.temperature_2m_min[i] : null,
            pop: d.precipitation_probability_max ? d.precipitation_probability_max[i] : null
          });
        }
        done(out);
      })['catch'](function () { done(null); });
    } catch (e) { done(null); }
  }

  function renderWeather() {
    var p = destPlace(), list = $('wxList'), title = $('wxTitle'), sub = $('wxSub');
    var nowIc = $('wxNowIc'), note = $('wxNote'), retry = $('btnWxRetry');
    if (title) { title.textContent = p ? String(p.name) : '도착지를 먼저 정해 주세요'; }
    if (nowIc) { nowIc.innerHTML = ''; }
    if (retry) { retry.hidden = !(p && WX.err); }
    if (!p) {
      if (sub) { sub.textContent = '지도에서 도착지를 고르면 오늘부터 이번 주 날씨가 나와요'; }
      if (list) { list.innerHTML = '<p class="wx-skel">도착지를 정하면 날씨가 채워져요.</p>'; }
      if (note) { note.hidden = true; }
      return;
    }
    if (WX.loading) {
      if (sub) { sub.textContent = '날씨를 불러오는 중…'; }
      if (list) { list.innerHTML = '<p class="wx-skel">날씨를 불러오는 중…</p>'; }
      if (note) { note.hidden = true; }
      return;
    }
    if (WX.err || !WX.days || !WX.days.length) {
      if (sub) { sub.textContent = '날씨 정보를 불러오지 못했어요'; }
      if (list) { list.innerHTML = '<p class="wx-skel">날씨 정보를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>'; }
      if (note) { note.hidden = true; }
      return;
    }
    var d0 = WX.days[0], i0 = wxInfo(d0.code);
    if (nowIc) { nowIc.innerHTML = ico(i0.ic); nowIc.style.color = i0.tone; }
    if (sub) {
      sub.textContent = '오늘 ' + i0.t + ' ' + fmtTemp(d0.tmin) + '~' + fmtTemp(d0.tmax) +
        (d0.pop !== null && d0.pop !== undefined ? ' · 강수 ' + Math.round(toNum(d0.pop, 0)) + '%' : '');
    }
    if (note) {
      /* 오늘 조언 + 이번 주에 비·눈이 오는 날을 한 줄로 */
      var wet = [], wd, wi;
      for (wi = 1; wi < WX.days.length; wi++) {
        wd = WX.days[wi];
        if (!isWet(wd.code, wd.pop)) { continue; }
        var wdt = wxDate(wd.date);
        var wl = (wi === 1) ? '내일' : (wdt ? WEEK[wdt.getDay()] + '요일' : '');
        if (wl) { wet.push(wl); }
      }
      var wetTxt = '';
      if (wet.length) {
        wetTxt = ' 이번 주 비·눈: ' + wet.slice(0, 3).join('·') +
          (wet.length > 3 ? ' 외 ' + (wet.length - 3) + '일' : '');
      }
      WX.note = wxAdvice(d0.code, d0.tmax, d0.tmin, d0.pop) + wetTxt;
      note.textContent = WX.note;
      note.hidden = false;
    }
    if (!list) { return; }
    var html = '';
    for (var i = 0; i < WX.days.length; i++) {
      var d = WX.days[i], inf = wxInfo(d.code), dt = wxDate(d.date);
      var day = i === 0 ? '오늘' : (i === 1 ? '내일' : (dt ? WEEK[dt.getDay()] + '요일' : ''));
      var md = dt ? ((dt.getMonth() + 1) + '/' + dt.getDate()) : '';
      if (day === '오늘' || day === '내일') {
        html += '<div class="wx-row' + (i === 0 ? ' is-today' : '') + '">' +
          '<span class="wx-day">' + day + '<em>' + md + ' ' + (dt ? WEEK[dt.getDay()] : '') + '</em></span>' +
          '<span class="wx-ic" style="color:' + inf.tone + '">' + ico(inf.ic) + '</span>' +
          '<span class="wx-tx">' + inf.t + '</span>' +
          '<span class="wx-temp">' + fmtTemp(d.tmin) + ' ~ ' + fmtTemp(d.tmax) + '</span>' +
          '<span class="wx-pop">' + (d.pop === null || d.pop === undefined ? '-' : Math.round(toNum(d.pop, 0)) + '%') + '</span>' +
          '</div>';
      } else {
        html += '<div class="wx-row">' +
          '<span class="wx-day">' + day + '<em>' + md + '</em></span>' +
          '<span class="wx-ic" style="color:' + inf.tone + '">' + ico(inf.ic) + '</span>' +
          '<span class="wx-tx">' + inf.t + '</span>' +
          '<span class="wx-temp">' + fmtTemp(d.tmin) + ' ~ ' + fmtTemp(d.tmax) + '</span>' +
          '<span class="wx-pop">' + (d.pop === null || d.pop === undefined ? '-' : Math.round(toNum(d.pop, 0)) + '%') + '</span>' +
          '</div>';
      }
    }
    list.innerHTML = html;
  }

  function renderWxBadge() {
    var el = $('wxBadge'), tx = $('wxBadgeTx'), ic = $('wxBadgeIc');
    if (!el) { return; }
    var p = destPlace();
    if (!p || !WX.days || !WX.days.length) { el.hidden = true; return; }
    var d = WX.days[0], inf = wxInfo(d.code);
    if (ic) { ic.innerHTML = ico(inf.ic); ic.style.color = inf.tone; }
    if (tx) {
      tx.textContent = p.name + ' 오늘 ' + inf.t + ' ' + fmtTemp(d.tmin) + '~' + fmtTemp(d.tmax);
    }
    el.hidden = false;
  }

  function placesReady() {
    return typeof kakao !== 'undefined' && !!kakao && !!kakao.maps && !!K.places && !!K.ready &&
      !!kakao.maps.services && !!kakao.maps.services.Status;
  }

  function parkNotice(msg) {
    var list = $('parkList'), empty = $('parkEmpty');
    WX.parkRes = null;
    if (list) { list.innerHTML = ''; }
    if (empty) { empty.textContent = msg; empty.hidden = false; }
    var sub = $('parkSub');
    if (sub) { sub.textContent = '가까운 공영주차장'; }
    try { foodMapSync(); } catch (e) {}
  }

  function parkFetch(force) {
    var p = destPlace();
    if (!p) { parkNotice('도착지를 정하면 주변 공영주차장을 찾아 드려요.'); return; }
    var key = wxKeyOf(p);
    if (!force && WX.parkKey === key) { return; }
    if (!placesReady()) { parkNotice('지도를 불러오면 주변 공영주차장도 찾아볼 수 있어요.'); return; }
    WX.parkKey = key;
    var list = $('parkList'), empty = $('parkEmpty');
    if (list) { list.innerHTML = '<p class="wx-skel">주변 공영주차장을 찾는 중…</p>'; }
    if (empty) { empty.hidden = true; }
    var loc = new kakao.maps.LatLng(p.lat, p.lng);
    var sortBy = null;
    try { sortBy = kakao.maps.services.SortBy.DISTANCE; } catch (e0) {}
    var opts = { location: loc, radius: 3000, size: 8 };
    if (sortBy) { opts.sort = sortBy; }
    var fill = function (res) {
      WX.parkRes = res;
      if (list) { list.innerHTML = parkRowsHtml(res, 'P'); }
      if (empty) { empty.hidden = !!(res && res.length); }
      var sub = $('parkSub');
      if (sub) { sub.textContent = (res && res.length ? '가까운 ' + Math.min(5, res.length) + '곳' : '가까운 공영주차장'); }
      /* 목록이 채워지면 같은 목록으로 지도 마커도 맞춘다 */
      try { foodMapSync(); } catch (eM) {}
    };
    var fail = function () { WX.parkKey = ''; parkNotice('도착지 주변에서 공영주차장을 찾지 못했어요.'); };
    try {
      K.places.keywordSearch('공영주차장', function (res, st) {
        if (st === kakao.maps.services.Status.OK && res && res.length) { fill(res); return; }
        try {
          K.places.categorySearch('PK6', function (r2, s2) {
            if (s2 === kakao.maps.services.Status.OK && r2 && r2.length) { fill(r2); } else { fail(); }
          }, opts);
        } catch (e2) { fail(); }
      }, opts);
    } catch (e) { fail(); }
  }

  /* 카카오 장소 결과 하나 → 카드와 지도 마커가 같이 쓰는 항목.
     좌표가 없는 항목은 lat/lng를 null로 두어 마커만 건너뛰고 카드에는 남긴다. */
  function placeItem(r, kind, distM) {
    var la = parseFloat(r && r.y), ln = parseFloat(r && r.x);
    var nm = String((r && r.place_name) || '');
    var id = String((r && r.id) || '');
    var d = distM;
    if (!isFinite(d) && isNum(la) && isNum(ln)) {
      var p = destPlace();
      if (p) { d = haversineKm({ lat: p.lat, lng: p.lng }, { lat: la, lng: ln }) * 1000; }
    }
    return {
      id: id || nm, name: nm, kind: kind,
      cat: kind === 'bus' ? '버스터미널' : (kind === 'rail' ? '기차역' : '주차장'),
      addr: String((r && (r.road_address_name || r.address_name)) || ''),
      dist: fmtDistM(d),
      lat: isNum(la) ? la : null,
      lng: isNum(ln) ? ln : null,
      /* 카카오 장소 ID가 있으면 장소 페이지, 없으면 이름 검색으로 연다(없는 ID를 만들지 않는다) */
      kUrl: id ? ('https://place.map.kakao.com/' + encodeURIComponent(id))
        : (String((r && r.place_url) || '') || ('https://map.kakao.com/?q=' + encodeURIComponent(nm)))
    };
  }

  /* 주차장 카드에 보이는 순서·이름 중복 제거 그대로 지도 마커도 같은 목록을 쓴다 */
  function parkItems(res) {
    var out = [], seen = {}, i, r;
    for (i = 0; res && i < res.length && out.length < 5; i++) {
      r = res[i];
      if (!r || !r.place_name || seen[r.place_name]) { continue; }
      seen[r.place_name] = 1;
      out.push(placeItem(r, 'park', parseFloat(r.distance)));
    }
    return out;
  }

  /* 역·터미널 카드도 같은 항목으로 — 종류(기차역/버스터미널)를 구분해 둔다 */
  function hubItems(rows) {
    var out = [], i, row;
    for (i = 0; rows && i < rows.length; i++) {
      row = rows[i];
      if (!row || !row.r) { continue; }
      out.push(placeItem(row.r, row.term ? 'bus' : 'rail', row.km * 1000));
    }
    return out;
  }

  /* 모두의주차장 — 공식 딥링크(URI 스킴)가 공개돼 있지 않고 app.modu.kr 에도
     유니버설 링크가 걸려 있지 않아(apple-app-site-association 404) HTTPS 지도 주소로 보낸다.
     app.modu.kr/map 은 lat·lng 를 받아 그 지점을 중심으로 지도를 연다.
     zoom·q·keyword 는 넣어도 화면이 같아 무시되므로 붙이지 않는다. */
  function moduMapHref(it) {
    if (!it || !isNum(it.lat) || !isNum(it.lng)) { return 'https://app.modu.kr/map'; }
    return 'https://app.modu.kr/map?lat=' + it.lat.toFixed(6) + '&lng=' + it.lng.toFixed(6);
  }

  /* 카드 아래 지도 앱 버튼 — 맛집 카드와 같은 클래스(.food-links/.food-link)와
     같은 딥링크 규칙(naverPlaceApp·tmapPlaceApp·mapBtnAttrs)을 그대로 쓴다.
     주차장 카드만 모두의주차장 버튼을 하나 더 붙인다(4개 → 2×2). */
  function mapLinksHtml(it, withModu) {
    var nvApp = naverPlaceApp(it), nvWeb = naverPlaceWeb(it), tmApp = tmapPlaceApp(it);
    return '<div class="food-links' + (withModu ? ' is-four' : '') + '">' +
      '<a class="food-link is-kakao" href="' + escHtml(it.kUrl) + '" target="_blank" rel="noopener">카카오맵</a>' +
      '<a class="food-link" href="' + escHtml(nvWeb) + '"' + mapBtnAttrs(nvApp, '', nvWeb) + '>네이버지도</a>' +
      '<a class="food-link" href="' + escHtml(tmapPlaceHref()) + '"' + mapBtnAttrs(tmApp, storeUrl('tmap'), '') + '>티맵</a>' +
      (withModu ? ('<a class="food-link" href="' + escHtml(moduMapHref(it)) + '" target="_blank" rel="noopener">모두의주차장</a>') : '') +
      '</div>';
  }

  function parkRowsHtml(res, label, icon) {
    var items = parkItems(res), out = '', i, it;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      out += '<div class="parkrow">' +
        '<span class="park-ic' + (label === 'P' ? '' : ' is-hub') + '" aria-hidden="true">' + (icon ? ico(icon) : escHtml(label)) + '</span>' +
        '<span class="park-tx"><b>' + escHtml(it.name) + '</b>' +
        '<span>' + (it.dist ? it.dist + ' · ' : '') + escHtml(it.addr) + '</span></span>' +
        mapLinksHtml(it, true) +
        '</div>';
    }
    return out;
  }

  function hubRowsHtml(rows) {
    var items = hubItems(rows), html = '', i, it;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      html += '<div class="parkrow">' +
        '<span class="park-ic is-hub" aria-hidden="true">' + ico(it.kind === 'bus' ? 'bus' : 'ktx') + '</span>' +
        '<span class="park-tx"><b>' + escHtml(it.name) + '</b>' +
        '<span>' + (it.dist ? it.dist + ' · ' : '') + escHtml(it.addr) + '</span></span>' +
        mapLinksHtml(it) +
        '</div>';
    }
    return html;
  }

  function hubFetch(force) {
    var p = destPlace();
    var list = $('hubList'), empty = $('hubEmpty'), sub = $('hubSub');
    if (!p) {
      WX.hubRows = null;
      if (list) { list.innerHTML = ''; }
      if (empty) { empty.textContent = '도착지를 정하면 가까운 KTX역·기차역·버스터미널을 찾아 드려요.'; empty.hidden = false; }
      try { foodMapSync(); } catch (e) {}
      return;
    }
    var key = wxKeyOf(p);
    if (!force && WX.hubKey === key) { return; }
    if (!placesReady()) {
      WX.hubRows = null;
      if (list) { list.innerHTML = ''; }
      if (empty) { empty.textContent = '지도를 불러오면 가까운 역·터미널도 찾아볼 수 있어요.'; empty.hidden = false; }
      try { foodMapSync(); } catch (e) {}
      return;
    }
    WX.hubKey = key;
    if (list) { list.innerHTML = '<p class="wx-skel">가까운 역·터미널을 찾는 중…</p>'; }
    if (empty) { empty.hidden = true; }
    /* 전국 이름 검색(정확도) → 도착지에서의 직선거리를 직접 계산해 25km 안만 남긴다 */
    var words = ['기차역', '고속버스터미널'];
    var rh = railHint(p);
    if (rh && rh.station) { words.push(rh.station); }
    var got = [], left = words.length;
    var fin = function () {
      left = left - 1;
      if (left > 0) { return; }
      var pool = [], g, i;
      for (g = 0; g < got.length; g++) {
        var r = got[g];
        var cat = String(r.category_name || '');
        var okCat = cat.indexOf('기차역') >= 0 || cat.indexOf('터미널') >= 0 || cat.indexOf('고속버스') >= 0;
        var la = parseFloat(r.y), ln = parseFloat(r.x);
        if (!okCat || !isFinite(la) || !isFinite(ln)) { continue; }
        var km = haversineKm({ lat: p.lat, lng: p.lng }, { lat: la, lng: ln });
        if (!isFinite(km) || km > 25) { continue; }
        pool.push({ r: r, km: km, term: cat.indexOf('터미널') >= 0 || cat.indexOf('고속버스') >= 0 });
      }
      /* 이름이 겹치는 곳('서울역 KTX' vs '서울역')은 가까운 하나만 */
      pool.sort(function (a, b) { return a.km - b.km; });
      var rows = [], j;
      for (i = 0; i < pool.length && rows.length < 4; i++) {
        var nm = String(pool[i].r.place_name || '');
        if (!nm) { continue; }
        var dup = false;
        for (j = 0; j < rows.length; j++) {
          var kn = String(rows[j].r.place_name || '');
          if (kn === nm || kn.indexOf(nm) >= 0 || nm.indexOf(kn) >= 0) { dup = true; break; }
        }
        if (!dup) { rows.push(pool[i]); }
      }
      /* 터미널이 하나도 안 들어갔으면 가장 가까운 터미널로 마지막 칸을 바꾼다 */
      var hasTerm = false, firstTerm = null;
      for (i = 0; i < pool.length; i++) {
        if (!pool[i].term) { continue; }
        if (!firstTerm) { firstTerm = pool[i]; }
        for (j = 0; j < rows.length; j++) { if (rows[j] === pool[i]) { hasTerm = true; } }
      }
      if (!hasTerm && firstTerm && rows.length >= 2) { rows[rows.length - 1] = firstTerm; }
      WX.hubRows = rows;
      if (list) { list.innerHTML = hubRowsHtml(rows); }
      if (empty) { empty.hidden = rows.length > 0; }
      if (sub) { sub.textContent = rows.length ? '가까운 ' + rows.length + '곳' : '도착지 기준'; }
      /* 목록이 채워지면 같은 목록으로 지도 마커도 맞춘다 */
      try { foodMapSync(); } catch (eM) {}
    };
    for (var w = 0; w < words.length; w++) {
      (function (word) {
        try {
          K.places.keywordSearch(word, function (res, st) {
            if (st === kakao.maps.services.Status.OK && res) {
              for (var i = 0; i < res.length; i++) { got.push(res[i]); }
            }
            fin();
          }, { size: 15 });
        } catch (e) { fin(); }
      })(words[w]);
    }
  }

  function updateParkLinks() {
    var p = destPlace();
    var q = p ? (p.name + ' 공영주차장') : '공영주차장';
    var naver = mapProviderNow() === 'naver';
    var k = $('parkKakao');
    if (k) {
      k.href = naver
        ? 'https://map.naver.com/p/search/' + encodeURIComponent(q)
        : 'https://map.kakao.com/?q=' + encodeURIComponent(q);
      k.textContent = naver ? '네이버지도에서 보기' : '카카오맵에서 보기';
    }
    var w = $('parkWeb');
    if (w) { w.href = moduMapHref(p); }
  }

  /* 지도를 바꾸면 화면 밖으로 나가는 지도·길찾기 버튼을 한 번에 다시 맞춘다 */
  function syncMapLinks() {
    try { updateRouteLink(); } catch (e1) {}
    try { updateParkLinks(); } catch (e2) {}
    try {
      var pl = $('parkList');
      if (pl && WX.parkRes) { pl.innerHTML = parkRowsHtml(WX.parkRes, 'P'); }
    } catch (e3) {}
    try {
      var hl = $('hubList');
      if (hl && WX.hubRows) { hl.innerHTML = hubRowsHtml(WX.hubRows); }
    } catch (e4) {}
    try { renderBooking(); } catch (e5) {}
  }

  /* 도착지가 바뀌었을 때만 실제로 부른다 (키가 같으면 즉시 반환) */
  function refreshDest(force) {
    /* 지도 SDK·날씨 API가 없거나 막혀도 계산·화면은 그대로 굴러가야 한다 */
    try { updateParkLinks(); } catch (e1) {}
    try { weatherFetch(force); } catch (e2) {}
    try { foodFetch(force); } catch (e6) {}
    try { parkFetch(force); } catch (e3) {}
    try { hubFetch(force); } catch (e4) {}
  }

  /* 여행 탭 안 4개 묶음 — 날씨 · 맛집 · 주차장 · 역·터미널 */
  var WXSEG = 'weather';
  function wxSegSet(key) {
    if (key !== 'food' && key !== 'park' && key !== 'hub') { key = 'weather'; }
    WXSEG = key;
    var pane = $('paneWeather');
    if (pane) {
      var gs = pane.querySelectorAll('[data-wxgrp]'), i;
      for (i = 0; i < gs.length; i++) {
        gs[i].hidden = gs[i].getAttribute('data-wxgrp') !== key;
      }
    }
    var seg = $('wxTabs');
    if (seg) {
      var bs = seg.querySelectorAll('[data-wxg]'), j;
      for (j = 0; j < bs.length; j++) {
        var on = bs[j].getAttribute('data-wxg') === key;
        bs[j].className = on ? 'is-on' : '';
        bs[j].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    /* 맛집 묶음이면 도착지 중심 기본 확대 + 마커, 다른 묶음이면 구간 전체 보기로 */
    try { foodMapSeg(key); } catch (e) {}
  }

  function bindWxSeg() {
    var seg = $('wxTabs');
    if (!seg) { return; }
    seg.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-wxg]') : null;
      if (!b) { return; }
      wxSegSet(b.getAttribute('data-wxg'));
      /* 도착지가 그대로면 즉시 돌아오고, 카드만 다시 그려 빈 화면이 안 보이게 */
      try { refreshDest(false); } catch (e) {}
    });
  }

  function bindWeatherTab() {
    var badge = $('wxBadge');
    if (badge) { badge.addEventListener('click', function () { showTab('paneWeather'); }); }
    var retry = $('btnWxRetry');
    if (retry) {
      retry.addEventListener('click', function () {
        WX.key = '';
        refreshDest(true);
      });
    }
  }

  /* ================= 도착지 반경 맛집·카페 (카카오 FD6·CE7 · 반경 5km · 블로그 언급 수 순) ================= */
  var FOOD = { key:'', res:null, loading:false, bad:false, sort:'blog', byId:{}, favs:null, kind:'food', cache:{}, shown:[], type:'all', noChain:true, fopen:false };
  var FOOD_FAV_KEY = 'trip.foodFavs.v1';
  var FOOD_FAV_MAX = 120;
  var FOOD_RADIUS = 5000;   /* 도착지 반경 5km */
  var FOOD_CAND = 45;       /* 카카오에서 받아 오는 후보(최대 45) — 관련도 3페이지 + 필요하면 가까운 순 1페이지 */
  var FOOD_MAX = 15;        /* 화면에 보여 주는 곳 */

  /* 묶음 설정 — 음식점 FD6 / 카페 CE7. 정렬은 '가까운 순' + (이름순 | 추천순) */
  var FOOD_KINDS = {
    food: {
      code: 'FD6', word: '맛집',
      sorts: { dist: '가까운 순', name: '이름순' },
      find: '도착지를 정하면 주변 맛집을 찾아 드려요.',
      loading: '도착지 주변 맛집을 찾는 중…',
      empty: '도착지 반경 5km에 음식점이 없어요',
      note: '거리는 도착지에서 직선으로 잰 값이에요. 평점·영업시간은 카카오맵에서 확인하세요.'
    },
    cafe: {
      code: 'CE7', word: '카페',
      sorts: { dist: '가까운 순', acc: '추천순' },
      find: '도착지를 정하면 주변 카페를 찾아 드려요.',
      loading: '도착지 주변 카페를 찾는 중…',
      empty: '도착지 반경 5km에 카페가 없어요',
      note: '카카오 지도 노출 순서 기준이에요 · 평점 정보는 제공되지 않아요.'
    }
  };

  /* 종류 칩 — 카카오 category_name만 보고 즉시 거른다(추가 조회 없음) */
  var FOOD_TYPES = {
    food: [['all','전체'],['한식','한식'],['일식','일식'],['중식','중식'],['양식','양식'],['기타','기타']],
    cafe: [['all','전체'],['커피','커피/로스터리'],['디저트','디저트/베이커리'],['브런치','브런치/뷰']]
  };

  /* 전국 대형 체인 — 이름이 이 브랜드로 시작하면 프랜차이즈로 본다(짧은 브랜드는 앞에 붙은 경우만) */
  var FOOD_CHAIN = ('스타벅스,투썸플레이스,투썸,이디야,메가MGC커피,메가커피,컴포즈커피,컴포즈,빽다방,파리바게뜨,뚜레쥬르,' +
    '배스킨라빈스,던킨,크리스피크림,설빙,엔제리너스,탐앤탐스,할리스,커피빈,폴바셋,더벤티,매머드커피,달콤커피,요거프레소,샐러디,퀴즈노스,' +
    '맥도날드,버거킹,롯데리아,KFC,맘스터치,노브랜드버거,서브웨이,써브웨이,이삭토스트,한솥도시락,본죽,김밥천국,김밥나라,놀부,죽이야기,' +
    '미스터피자,도미노피자,피자헛,파파존스,피자스쿨,반올림피자,애슐리,빕스,아웃백,TGI,쿠우쿠우,서가앤쿡,교촌,BHC,BBQ,푸라닭,처갓집,굽네,' +
    '네네치킨,페리카나,멕시카나,봉구스밥버거,홍콩반점,역전우동,고봉민김밥,청년다방,신전떡볶이,엽기떡볶이').split(',');

  function foodNorm(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }
  var FOOD_CHAIN_N = (function () { var a = [], i; for (i = 0; i < FOOD_CHAIN.length; i++) { a.push(foodNorm(FOOD_CHAIN[i])); } return a; })();
  function foodChainOf(name) {
    var n = foodNorm(name), i, b;
    if (!n) { return false; }
    for (i = 0; i < FOOD_CHAIN_N.length; i++) {
      b = FOOD_CHAIN_N[i];
      if (!b) { continue; }
      if (n.indexOf(b) === 0) { return true; }
      /* '부산스타벅스하단점'처럼 동네가 앞에 붙은 경우 — 긴 브랜드만 본다 */
      if (b.length >= 4 && n.indexOf(b) > 0) { return true; }
    }
    return false;
  }

  function foodTypeOf(r, it, kind) {
    var cn = String((r && r.category_name) || ''), nm = String((it && it.name) || '');
    if (kind === 'cafe') {
      if (/브런치/.test(cn) || /브런치|오션뷰|바다뷰|루프탑|전망|정원|가든/.test(nm)) { return '브런치'; }
      if (/빵|베이커리|제과|디저트|케이크|마카롱|도넛|와플|아이스크림|빙수|젤라또|푸딩/.test(cn + ' ' + nm)) { return '디저트'; }
      return '커피';
    }
    if (/한식|국밥|찌개|백반|냉면|육류|고기|구이|해산물|해물/.test(cn)) { return '한식'; }
    if (/일식|초밥|돈까스|라멘|우동|이자카야|횟집|사시미|덮밥/.test(cn)) { return '일식'; }
    if (/중식|중화|마라탕|양꼬치/.test(cn)) { return '중식'; }
    if (/양식|이탈리안|프렌치|스테이크|멕시칸|파스타|피자|브런치/.test(cn)) { return '양식'; }
    return '기타';
  }

  function foodCard() { return $('foodCard'); }
  function foodNum(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function foodKindCfg() { return FOOD_KINDS[FOOD.kind] || FOOD_KINDS.food; }
  function foodSortKeys() { return (FOOD.kind === 'cafe') ? ['blog', 'dist', 'acc'] : ['blog', 'dist', 'name']; }

  /* ---------- 네이버 블로그 언급 수 (중계 Worker를 거쳐 조회) ----------
   * 목록 뼈대는 카카오가 주고, 각 가게의 '가게 이름 + 도착지 동네'를 네이버 블로그 검색으로
   * 몇 건 언급됐는지 세서 순서를 다시 매긴다. 중계가 없거나 실패하면 조용히 카카오 순서. */
  var BLOG_KEY = 'trip.blogrank.v1';   /* { '<도착지>|<종류>': { at, n:{ placeId: 건수 } } } */
  var BLOG_API = 'https://motta-blog.bnm1347-hue.workers.dev/blogcount';
  var BLOG_TTL = 72 * 3600 * 1000;     /* 같은 도착지·종류는 3일 동안 재사용 (Worker 가게별 캐시 7일과 맞물려 한도 보호) */
  var BLOG_MIN = 3;                    /* 이보다 적게 언급된 곳은 '블로그 많은 순'에서 뺀다 */
  var BLOG_KEEP = 3;                   /* 그래도 최소 이만큼은 남긴다 */
  var BLOG_PAR = 3;                    /* 동시에 보내는 요청 수 — Worker가 알아서 초당 8회 아래로 늦춘다 */
  var BLOG_MAX_ENT = 16;               /* 기기에 들고 다니는 도착지 기록 수 */
  /* 가게 묶음 한 번에 받기 — 건수 + 한 줄 평(블로그 스니펫 / Gemini). 실패하면 예전 /blogcount로 */
  var ENRICH_API = 'https://motta-blog.bnm1347-hue.workers.dev/places-enrich';
  /* 저장해 둔 한 줄 평 항목의 모양 버전 — tie·cap·rk(동점 보정) 필드가 생긴 2 로 올린다.
     예전 버전으로 저장된 항목(v 없음)은 다음에 한 번 새로 받아 온다(Worker 캐시 적중이면 NAVER 호출 0건). */
  var ENRICH_VER_C = 2;
  var BLOG = { map: {} };

  /* 카테고리 이름('음식점 > 한식 > 국밥')에서 둘째 칸만. 카페는 '카페' 다음 칸(커피전문점 등) */
  function foodCatOf(r, kind) {
    var parts = String((r && r.category_name) || '').split('>'), i, s, cat = '';
    if (kind === 'cafe') {
      for (i = 0; i < parts.length; i++) {
        if (String(parts[i]).replace(/^\s+|\s+$/g, '') === '카페') {
          cat = String(parts[i + 1] || '').replace(/^\s+|\s+$/g, '');
          break;
        }
      }
      return cat.split(',')[0].slice(0, 8) || '카페';
    }
    for (i = 0; i < parts.length; i++) {
      s = String(parts[i]).replace(/^\s+|\s+$/g, '');
      if (!s || s === '음식점') { continue; }
      return s.split(',')[0].slice(0, 8);
    }
    return '음식점';
  }

  /* 카페 목록에서 빼는 업종 — 만화카페·보드게임카페·PC방·안마·룸카페
     카카오가 그냥 '카페'로 분류하는 보드게임카페(레드버튼 등)는 상호·보드카페 표기로도 거른다 */
  var FOOD_CAFE_BAN = /만화카페|만화\s*카페|보드게임|보드카페|레드버튼|PC방|PC\s*방|피시방|안마|룸카페|룸\s*카페|키즈카페|키즈룸|키즈|놀이방|놀이터|스터디카페|스터디룸|독서실|당구|오락|노래방|만화방|사주|타로|공방|체험관|방탈출/;

  /* 여행지 맛집으로 볼 수 없는 업종 — 구내식당·직원식당·단체급식·푸드코트·장례식장.
     카카오가 음식점(FD6)으로 분류해 45곳 안에 섞여 들어오므로 카테고리·상호로 걸러 낸다. */
  var FOOD_BAN = /구내식당|사내식당|직원식당|교직원식당|학생식당|기숙사식당|단체급식|위탁급식|급식소|푸드\s*코트|푸드코트|장례식장|장례식|상조회관|추모관|병원식당|구내매점/;

  function foodDistText(m) {
    if (!isFinite(m) || m < 0) { return ''; }
    if (m < 1000) { return Math.max(1, Math.round(m)) + 'm'; }
    return (Math.round(m / 100) / 10).toFixed(1) + 'km';
  }

  /* 저장한 곳 — trip.* 키라서 로그인하면 계정(users/{uid}/kv)에도 함께 남는다 */
  function foodFavClean(arr) {
    var out = [], i;
    if (!arr || typeof arr.length !== 'number') { return out; }
    for (i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (!it || !it.id || !it.name) { continue; }
      out.push({
        id: String(it.id).slice(0, 64),
        kind: (it.kind === 'cafe') ? 'cafe' : 'food',   /* 옛 저장 항목(kind 없음)은 맛집으로 */
        name: String(it.name).slice(0, 80),
        cat: String(it.cat || '음식점').slice(0, 12),
        addr: String(it.addr || '').slice(0, 140),
        tel: String(it.tel || '').slice(0, 32),
        lat: isNum(it.lat) ? it.lat : null,
        lng: isNum(it.lng) ? it.lng : null,
        dest: String(it.dest || '').slice(0, 40),
        at: toNum(it.at, 0)
      });
    }
    return out.slice(0, FOOD_FAV_MAX);
  }
  function foodFavLoad() {
    if (FOOD.favs) { return FOOD.favs; }
    var raw = storeGet(FOOD_FAV_KEY), arr = null;
    try { arr = raw ? JSON.parse(raw) : null; } catch (e) { arr = null; }
    FOOD.favs = tombDrop('fav', foodFavClean(arr), tombIdOf).arr;
    return FOOD.favs;
  }
  function foodFavSave(arr) {
    FOOD.favs = foodFavClean(arr);
    storeSet(FOOD_FAV_KEY, JSON.stringify(FOOD.favs));
  }
  function foodFavHas(id) {
    var arr = foodFavLoad(), i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id === String(id)) { return true; } }
    return false;
  }
  function foodSignedIn() {
    var a = (typeof window !== 'undefined') ? window.__mwotaAuth : null;
    return !!(a && a.status === 'signedIn' && a.user);
  }

  function foodItemOf(r, p, kind) {
    var la = foodNum(r.y), ln = foodNum(r.x), m = foodNum(r.distance);
    if (!m && isFinite(la) && isFinite(ln) && p && isFinite(p.lat) && isFinite(p.lng)) {
      m = haversineKm({ lat: p.lat, lng: p.lng }, { lat: la, lng: ln }) * 1000;
    }
    var nm = String(r.place_name || '');
    var addr = String(r.road_address_name || r.address_name || '');
    var id = String(r.id || '');
    return {
      id: id, name: nm, kind: (kind === 'cafe') ? 'cafe' : 'food', cat: foodCatOf(r, kind),
      addr: addr, tel: String(r.phone || ''),
      m: m, dist: foodDistText(m), lat: la, lng: ln, dest: p ? String(p.name || '') : '',
      kUrl: id ? ('https://place.map.kakao.com/' + encodeURIComponent(id)) : String(r.place_url || 'https://map.kakao.com/')
    };
  }

  /* 맛집 카드의 지도 버튼 — 네이버지도는 좌표에 마커(nmap://place), 티맵은 좌표로 길안내(tmap://route).
     폰에서만 앱 스킴을 먼저 부르고, 앱이 없으면 네이버는 모바일 웹 검색, 티맵은 앱스토어로 넘긴다.
     (티맵은 웹 지도가 없어 웹 대체 주소를 두지 않았다.) */
  var MAPBTN_APPNAME = 'https://bnm1347-hue.github.io/car-cost-calculator/';
  function naverPlaceApp(it) {
    var nm = String((it && it.name) || '');
    if (!it || !isNum(it.lat) || !isNum(it.lng)) {
      /* 좌표가 없는 찜 항목은 이름 검색으로 연다 */
      return nm ? ('nmap://search?query=' + encodeURIComponent(nm) +
        '&appname=' + encodeURIComponent(MAPBTN_APPNAME)) : '';
    }
    return 'nmap://place?lat=' + it.lat.toFixed(6) + '&lng=' + it.lng.toFixed(6) +
      '&name=' + encodeURIComponent(nm || '장소') + '&appname=' + encodeURIComponent(MAPBTN_APPNAME);
  }
  function naverPlaceWeb(it) {
    var nm = String((it && it.name) || '');
    if (!nm) { return 'https://m.map.naver.com/'; }
    /* 폰에서는 실제 검색 결과가 뜨는 모바일 웹, PC에서는 데스크톱 지도 검색 */
    return isMobileApp()
      ? ('https://m.map.naver.com/search?query=' + encodeURIComponent(nm))
      : ('https://map.naver.com/p/search/' + encodeURIComponent(nm));
  }
  function tmapPlaceApp(it) {
    /* 좌표가 없는 찜 항목은 목적지 없이 앱만 연다(예약·길찾기 카드와 같은 방식) */
    if (!it || !isNum(it.lat) || !isNum(it.lng)) { return 'tmap://'; }
    return tmapAppUrl({ name: it.name, lat: it.lat, lng: it.lng });
  }
  function tmapPlaceHref() {
    return isMobileApp() ? (storeUrl('tmap') || STORE.tmap.ios) : 'https://www.tmapmobility.com/';
  }
  /* 앱 버튼 공통 속성 — 앱이 있는 폰에서만 data-mapapp을 달아 앱 스킴을 먼저 부른다 */
  function mapBtnAttrs(deep, store, web) {
    var extra = '';
    if (isMobileApp() && deep) {
      extra = ' data-mapapp="' + escHtml(deep) + '" data-store="' + escHtml(store || '') +
        '" data-web="' + escHtml(web || '') + '"';
    }
    return ' target="_blank" rel="noopener"' + extra;
  }
  function setMapBtn(el, deep, store, web) {
    if (!el || !el.setAttribute) { return; }
    if (isMobileApp() && deep) {
      el.setAttribute('data-mapapp', deep);
      el.setAttribute('data-store', store || '');
      el.setAttribute('data-web', web || '');
    } else {
      el.removeAttribute('data-mapapp');
      el.removeAttribute('data-store');
      el.removeAttribute('data-web');
    }
  }
  /* 카드의 지도 앱 버튼 — 앱 스킴을 먼저 부르고, 안 열렸을 때만 스토어·웹으로 넘어간다 */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== document && !(el.getAttribute && el.getAttribute('data-mapapp'))) { el = el.parentNode; }
      if (!el || el === document) { return; }
      var app = el.getAttribute('data-mapapp');
      if (!app) { return; }
      if (ev.preventDefault) { ev.preventDefault(); }
      if (ev.stopPropagation) { ev.stopPropagation(); }
      openDeepLink(app, el.getAttribute('data-store') || '', el.getAttribute('data-web') || '');
    }, true);
  }

  /* ---------- 블로그 언급 수 조회 ---------- */
  function blogStoreRead() {
    var raw = storeGet(BLOG_KEY), o = null;
    try { o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    return (o && typeof o === 'object') ? o : {};
  }
  function blogStoreWrite(o) {
    var keys = [], i, now = Date.now(), k;
    for (k in o) {
      if (!o.hasOwnProperty(k)) { continue; }
      if (!o[k] || typeof o[k] !== 'object' || (now - toNum(o[k].at, 0)) > (BLOG_TTL * 3)) { delete o[k]; continue; }
      keys.push(k);
    }
    keys.sort(function (a, b) { return toNum(o[a].at, 0) - toNum(o[b].at, 0); });
    while (keys.length > BLOG_MAX_ENT) { delete o[keys.shift()]; }
    try { storeSet(BLOG_KEY, JSON.stringify(o)); } catch (e) {}
  }

  /* 검색어에 붙일 동네 — 도착지 이름이 짧고 깨끗하면 그대로, 아니면 주소의 구·동 */
  function blogArea(p) {
    var nm = String((p && p.name) || '').replace(/\s+/g, ' ').trim();
    if (nm && nm.length <= 16 && !/[0-9]/.test(nm)) { return nm; }
    var a = String((p && p.addr) || '').split(/\s+/), out = [], i;
    for (i = 0; i < a.length; i++) { if (/(구|군|동|읍|면)$/.test(a[i])) { out.push(a[i]); } }
    return out.slice(0, 2).join(' ');
  }
  function blogQueryOf(it, area) {
    var nm = String((it && it.name) || '').replace(/["'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return area ? (area + ' ' + nm) : nm;
  }

  function blogSetOf(dk, kind) {
    var key = dk + '|' + kind, st = BLOG.map[key];
    if (st) { return st; }
    var saved = blogStoreRead()[key];
    st = BLOG.map[key] = {
      key: key,
      at: saved ? toNum(saved.at, 0) : 0,
      n: (saved && saved.n && typeof saved.n === 'object') ? saved.n : {},
      s: (saved && saved.s && typeof saved.s === 'object') ? saved.s : {},   /* id → {sum,tags,local,ad,src} */
      ai: !!(saved && saved.ai),
      loading: false, fails: 0
    };
    return st;
  }

  function blogHasAny(o) {
    var k;
    if (!o || typeof o !== 'object') { return false; }
    for (k in o) { if (o.hasOwnProperty(k)) { return true; } }
    return false;
  }

  function blogPersist(st) {
    if (!st) { return; }
    var o = blogStoreRead();
    o[st.key] = { at: st.at, n: st.n, s: st.s || {}, ai: !!st.ai };
    blogStoreWrite(o);
  }

  function blogOne(q, cb) {
    var done = false, ctrl = null, timer = null;
    var finish = function (total) {
      if (done) { return; }
      done = true;
      if (timer) { clearTimeout(timer); }
      cb((typeof total === 'number' && isFinite(total)) ? total : null);
    };
    timer = setTimeout(function () { try { if (ctrl) { ctrl.abort(); } } catch (e) {} finish(null); }, 7000);
    try {
      ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      fetch(BLOG_API + '?q=' + encodeURIComponent(q), {
        signal: ctrl ? ctrl.signal : undefined,
        cache: 'no-store',
        headers: { 'Accept': 'application/json' }
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { finish(j && typeof j.total === 'number' ? j.total : null); })
        .catch(function () { finish(null); });
    } catch (e) { finish(null); }
  }

  /* ---------- 한 번에 받기: 가게 묶음 건수 + 한 줄 평 ----------
   * Worker가 가게 15곳의 블로그 검색을 대신 돌려 {id,total,summary,tags,local,ad}를 한 번에 준다.
   * AI 키가 없어도 블로그 제목·요약에서 뽑은 키워드를 주므로 카드가 비지 않는다.
   * 이 통로가 막히면(옛 Worker·오프라인) 조용히 예전 방식(건수만, blogStart)으로 돌아간다. */
  /* 서버에 AI 키가 들어갔는지 — 한 시간에 한 번만 확인하고 기억한다.
     키를 방금 넣었다면, 스니펫으로 받아 둔 요약을 한 번 새로 받아 AI 요약으로 바꾼다. */
  var AI_ST = { at: 0, on: false };
  function blogAiKnown(cb) {
    var now = Date.now();
    if (AI_ST.at && (now - AI_ST.at) < 3600000) { cb(AI_ST.on); return; }
    try {
      fetch(ENRICH_API.replace('/places-enrich', '/health'), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { AI_ST.on = !!(j && j.ai); AI_ST.at = Date.now(); cb(AI_ST.on); })
        .catch(function () { AI_ST.at = Date.now(); cb(false); });
    } catch (e) { cb(false); }
  }

  function blogEnrich(p, items, st, force) {
    if (!st || st.loading || !ENRICH_API) { return false; }
    var now = Date.now();
    if (st.dead && (now - st.dead) < 300000) { return false; }
    if (!force && st.ai === false && blogHasAny(st.s) && !st.aiChk) {
      st.aiChk = 1;
      blogAiKnown(function (on) {
        if (!on) { return; }
        var again = function () {
          if (st.loading) { setTimeout(again, 1500); return; }
          try { blogEnrich(p, items, st, true); } catch (e) {}
        };
        again();
      });
    }
    var area = blogArea(p), todo = [], seen = {}, i;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.id || seen[it.id]) { continue; }
      /* 건수(또는 '조회했는데 없음' 표시)와 한 줄 평이 이미 있으면 이번엔 안 부른다.
         종류 칩으로 새 가게가 드러나면 그 가게만 따로 더 부른다. */
      if (!force && typeof st.n[it.id] === 'number' && st.s && st.s[it.id] && st.s[it.id].v === ENRICH_VER_C) { continue; }
      seen[it.id] = 1;
      todo.push({ id: it.id, name: String(it.name || '').slice(0, 40), cat: String(it.cat || '').slice(0, 24) });
      if (todo.length >= 45) { break; }
    }
    if (!todo.length) { if (blogHasAny(st.n)) { st.at = now; } return true; }
    st.loading = true; st.fails = 0; st.at = now;
    var done = false, ctrl = null, timer = null, applied = 0;
    var finish = function (ok) {
      if (done) { return; }
      done = true;
      if (timer) { clearTimeout(timer); }
      st.loading = false;
      if (!ok) { st.at = 0; ENRICH_API = ''; }   /* 이번 방문에는 예전 방식(건수만)으로 */
      blogPersist(st);
      foodRender();
      if (!ok) { try { blogStart(p, items, st, true); } catch (e) {} }
    };
    var apply = function (j) {
      if (!j || !j.results || !j.results.length) { return; }
      var k, r2;
      for (k = 0; k < j.results.length; k++) {
        r2 = j.results[k];
        if (!r2 || !r2.id) { continue; }
        /* 네이버 호출이 실패한 가게는 -1로 표시해 두고, 다음에 다시 부르지 않는다 */
        st.n[r2.id] = (typeof r2.total === 'number') ? r2.total : -1;
        st.s[r2.id] = {
          sum: String(r2.summary || '').slice(0, 80),
          tags: (r2.tags && r2.tags.length ? r2.tags : []).slice(0, 3).map(function (t) { return String(t).slice(0, 12); }),
          local: (typeof r2.local === 'number') ? r2.local : null,
          ad: (typeof r2.ad === 'number') ? r2.ad : null,
          src: (r2.src === 'ai') ? 'ai' : 'snippet',
          v: ENRICH_VER_C,
          /* 2027-01-25 이후 total 200 상한 동점 보정 — Worker 가 주는 무료 메타 점수 */
          tie: (typeof r2.tieScore === 'number') ? r2.tieScore : null,
          cap: r2.capped ? 1 : 0,
          rk: (typeof r2.rankScore === 'number') ? r2.rankScore : null
        };
        applied++;
      }
      st.ai = (j.ai === 'gemini');
    };
    var ctls = [];
    timer = setTimeout(function () {
      var q;
      for (q = 0; q < ctls.length; q++) { try { ctls[q].abort(); } catch (e) {} }
      finish(false);
    }, 22000);
    /* Worker는 한 번에 20곳까지 — 후보 45곳은 나눠서 동시에 보낸다(도착하는 대로 채운다) */
    var chunks = [], c0;
    for (c0 = 0; c0 < todo.length; c0 += 18) { chunks.push(todo.slice(c0, c0 + 18)); }
    var pending = chunks.length;
    var settle = function () {
      if (done) { return; }
      pending--;
      if (pending > 0) { return; }
      finish(applied > 0);
    };
    for (c0 = 0; c0 < chunks.length; c0++) {
      (function (chunk) {
        try {
          var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
          if (ctl) { ctls.push(ctl); }
          fetch(ENRICH_API, {
            method: 'POST',
            signal: ctl ? ctl.signal : undefined,
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ area: area, kind: FOOD.kind, places: chunk })
          }).then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) { apply(j); blogRenderSoon(); settle(); })
            .catch(function () { settle(); });
        } catch (e) { settle(); }
      })(chunks[c0]);
    }
    return true;
  }

  /* 새 통로를 먼저, 막히면 옛 통로 */
  function blogGo(p, items, st, force) {
    if (blogEnrich(p, items, st, force)) { return; }
    blogStart(p, items, st, force);
  }

  /* 한 화면 분량을 받는 대로 화면에 반영한다. 전부 실패하면 캐시 시각을 비워 다음에 다시 시도한다 */
  var BLOG_AT = 0, BLOG_TIMER = null;
  function blogRenderSoon() {
    var now = Date.now();
    if (BLOG_TIMER) { return; }
    if (now - BLOG_AT > 600) { BLOG_AT = now; foodRender(); return; }
    BLOG_TIMER = setTimeout(function () { BLOG_TIMER = null; BLOG_AT = Date.now(); foodRender(); }, 620);
  }

  function blogStart(p, items, st, force) {
    if (!st || st.loading || !BLOG_API) { return; }
    var now = Date.now();
    if (!force && st.at && (now - st.at) < BLOG_TTL) { return; }
    /* 전부 실패한 직후에는 잠시 쉬었다가 다시 시도한다(화면은 카카오 순서 그대로) */
    if (st.dead && (now - st.dead) < 300000) { return; }
    var area = blogArea(p), todo = [], seen = {}, i;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.id || seen[it.id]) { continue; }
      if (!force && typeof st.n[it.id] === 'number') { continue; }
      seen[it.id] = 1;
      todo.push({ id: it.id, q: blogQueryOf(it, area) });
    }
    if (!todo.length) { st.at = now; return; }
    st.loading = true; st.fails = 0; st.at = now;
    var idx = 0, active = 0, done = 0;
    var finish = function () {
      st.loading = false;
      if (st.fails >= todo.length) { st.at = 0; st.dead = Date.now(); }   /* 전부 실패 — 잠시 뒤 다시 시도 */
      blogPersist(st);
      foodRender();
    };
    var pump = function () {
      while (active < BLOG_PAR && idx < todo.length) {
        (function (cur) {
          active++;
          blogOne(cur.q, function (total) {
            active--; done++;
            if (typeof total === 'number') { st.n[cur.id] = total; } else { st.fails++; }
            if (done % 6 === 0) { blogPersist(st); }
            blogRenderSoon();                                   /* 도착하는 대로 배지·순위를 채운다 */
            if (done >= todo.length) { finish(); } else { pump(); }
          });
        })(todo[idx++]);
      }
    };
    pump();
  }

  /* 순위 점수 — 블로그 건수가 기본이고, 광고·체험단 글 비중이 높으면 조금 내리고
     내돈내산·재방문 같은 실제 후기가 많으면 조금 올린다(가중치는 ±20% 안쪽).
     Worker 가 주는 tieScore(0~1)가 있으면 ×(0.85~1.0)를 더해, total 이 같은(특히 200 상한으로
     모두 200이 된) 가게끼리 고유 블로거·최근 글·상호명 일치·비광고·local 이 높은 쪽이 위로 온다.
     total 이 큰 가게가 작은 가게를 앞서는 대분류는 유지된다(tieScore 는 1 미만이라 최대 +15%). */
  function blogScore(it) {
    var b = (typeof it.blogs === 'number') ? it.blogs : 0;
    var lo = (typeof it.local === 'number') ? it.local : 0.5;
    var ad = (typeof it.ad === 'number') ? it.ad : 0;
    var s = b * (0.7 + 0.4 * lo) * (1 - 0.4 * ad);
    if (typeof it.tieScore === 'number' && isFinite(it.tieScore)) {
      s *= (0.85 + 0.15 * Math.max(0, Math.min(1, it.tieScore)));
    }
    return s;
  }

  /* '블로그 많은 순' — 언급이 많은 곳을 앞에, 그래도 15곳을 채운다.
     건수를 못 받은 가게(조회 실패)는 '글이 적은 가게'와 달리 목록에서 빼지 않고 거리순으로 뒤에 붙인다.
     이렇게 하지 않으면 조회가 일부만 성공한 날 목록이 3~4곳으로 줄어든다. */
  function blogRank(items) {
    var rated = [], unk = [], low = [], i, keep = [], used = {};
    for (i = 0; i < items.length; i++) {
      if (typeof items[i].blogs === 'number' && items[i].blogs >= 0) { rated.push(items[i]); }
      else { unk.push(items[i]); }
    }
    rated.sort(function (a, b) {
      var ra = (typeof a.rankScore === 'number') ? a.rankScore : a.blogs;
      var rb = (typeof b.rankScore === 'number') ? b.rankScore : b.blogs;
      return (blogScore(b) - blogScore(a)) || (rb - ra) || (a.m - b.m);
    });
    unk.sort(function (a, b) { return a.m - b.m; });
    for (i = 0; i < rated.length; i++) {
      if (rated[i].blogs >= BLOG_MIN) { keep.push(rated[i]); used[rated[i].id] = 1; }
      else { low.push(rated[i]); }
    }
    /* 건수를 못 받은 곳으로 빈자리를 채운다 — 있는 15곳보다 적게 보이지 않게 */
    for (i = 0; i < unk.length && keep.length < FOOD_MAX; i++) { keep.push(unk[i]); used[unk[i].id] = 1; }
    /* 그래도 모자라면 언급이 적은 곳으로 채운다 */
    for (i = 0; i < low.length && keep.length < FOOD_MAX; i++) {
      if (!used[low[i].id]) { keep.push(low[i]); used[low[i].id] = 1; }
    }
    return keep;
  }

  function foodRowsHtml(items, isFav) {
    var html = '', i;
    for (i = 0; i < items.length; i++) {
      var it = items[i], on = foodFavHas(it.id), bits = [];
      var nvApp = naverPlaceApp(it), nvWeb = naverPlaceWeb(it), tmApp = tmapPlaceApp(it);
      if (isFav && it.dest) { bits.push(escHtml(it.dest)); }
      if (it.dist) { bits.push('<b>' + escHtml(it.dist) + '</b>'); }
      if (typeof it.blogs === 'number') { bits.push('<em class="food-blog">블로그 ' + it.blogs.toLocaleString('ko-KR') + '건</em>'); }
      if (it.tel) { bits.push('<a href="tel:' + escHtml(it.tel.replace(/[^0-9+]/g, '')) + '">' + escHtml(it.tel) + '</a>'); }
      /* 저장 목록은 맛집·카페가 섞이므로 종류 라벨을 앞에 붙인다 */
      var tags = isFav
        ? '<em class="food-kind">' + (it.kind === 'cafe' ? '카페' : '맛집') + '</em><em>' + escHtml(it.cat) + '</em>'
        : '<em>' + escHtml(it.cat) + '</em>';
      var rank = (typeof it.rank === 'number')
        ? '<em class="food-rank' + (it.rank <= 3 ? ' is-top' : '')
          + '" aria-label="' + it.rank + '위">' + it.rank + '</em>'
        : '';
      /* 한 줄 평 — AI가 요약했으면 문장, 아니면 블로그 제목·요약에서 뽑은 키워드 */
      var aiSum = '';
      if (!isFav) {
        var tg = (it.tags && it.tags.length) ? it.tags : [], th = '', j;
        if (it.src === 'ai' && it.sum) {
          aiSum += '<span class="food-sum"><em class="food-aib is-ai">AI</em><span>' + escHtml(it.sum) + '</span></span>';
        }
        if (tg.length) {
          for (j = 0; j < tg.length; j++) {
            th += '<em class="food-tag' + (it.src === 'ai' ? '' : ' is-kw') + '">' + escHtml(tg[j]) + '</em>';
          }
          aiSum += '<span class="food-tags">' + (it.src === 'ai' ? '' : '<em class="food-aib">블로그 키워드</em>') + th + '</span>';
        }
      }
      html += '<div class="foodrow">' +
        '<div class="food-top"><div class="food-main">' +
          '<span class="food-name">' + rank + '<b>' + escHtml(it.name) + '</b>' + tags + '</span>' +
          (bits.length ? '<span class="food-meta">' + bits.join(' · ') + '</span>' : '') +
          (it.addr ? '<span class="food-addr">' + escHtml(it.addr) + '</span>' : '') +
          aiSum +
        '</div>' +
        '<button type="button" class="food-fav' + (on ? ' is-on' : '') + '" data-foodfav="' + escHtml(it.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + escHtml(it.name + (on ? ' 저장 취소' : ' 저장')) + '">' + ico('star') + '</button>' +
        '</div>' +
        '<div class="food-links">' +
          '<a class="food-link is-kakao" href="' + escHtml(it.kUrl) + '" target="_blank" rel="noopener">카카오맵</a>' +
          '<a class="food-link" href="' + escHtml(nvWeb) + '"' + mapBtnAttrs(nvApp, '', nvWeb) + '>네이버지도</a>' +
          '<a class="food-link" href="' + escHtml(tmapPlaceHref()) + '"' + mapBtnAttrs(tmApp, storeUrl('tmap'), '') + '>티맵</a>' +
        '</div>' +
      '</div>';
    }
    return html;
  }

  /* 맛집/카페 세그먼트 + 정렬 칩 상태를 한 번에 맞춘다 */
  function foodSortBtns() {
    var card = foodCard();
    if (!card || !card.querySelectorAll) { return; }
    var cfg = foodKindCfg(), keys = foodSortKeys(), i;
    var kb = card.querySelectorAll('[data-foodkind]');
    for (i = 0; i < kb.length; i++) {
      var onK = kb[i].getAttribute('data-foodkind') === FOOD.kind;
      kb[i].className = onK ? 'is-on' : '';
      kb[i].setAttribute('aria-pressed', onK ? 'true' : 'false');
    }
    var btns = card.querySelectorAll('[data-foodsort]');
    /* 묶음에 따라 마지막 칩은 이름순 ↔ 추천순 */
    for (i = 0; i < btns.length; i++) {
      var k0 = btns[i].getAttribute('data-foodsort');
      if (k0 === 'name' || k0 === 'acc') {
        if (k0 !== keys[2]) { btns[i].setAttribute('data-foodsort', keys[2]); btns[i].textContent = cfg.sorts[keys[2]]; }
        break;
      }
    }
    for (i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-foodsort') === FOOD.sort;
      btns[i].className = 'chip' + (on ? ' is-on' : '');
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    /* 종류 칩 — 맛집·카페마다 다른 목록이라 묶음이 바뀔 때만 다시 그린다 */
    var box = $('foodTypes');
    if (box) {
      var list = FOOD_TYPES[FOOD.kind] || FOOD_TYPES.food, sig = FOOD.kind + '|' + list.length;
      box.className = 'food-sorts food-types' + (FOOD.kind === 'cafe' ? ' is-cafe' : '');
      if (box.getAttribute('data-sig') !== sig) {
        var th = '';
        for (i = 0; i < list.length; i++) {
          th += '<button type="button" class="chip" data-foodtype="' + escHtml(list[i][0]) + '" aria-pressed="false">' + escHtml(list[i][1]) + '</button>';
        }
        box.innerHTML = th;
        box.setAttribute('data-sig', sig);
        box.setAttribute('aria-label', cfg.word + ' 종류');
      }
      var tb = box.querySelectorAll('[data-foodtype]');
      for (i = 0; i < tb.length; i++) {
        var onT = tb[i].getAttribute('data-foodtype') === FOOD.type;
        tb[i].className = 'chip' + (onT ? ' is-on' : '');
        tb[i].setAttribute('aria-pressed', onT ? 'true' : 'false');
      }
    }
    var nc = $('foodNoChain');
    if (nc) {
      nc.className = 'chip' + (FOOD.noChain ? ' is-on' : '');
      nc.setAttribute('aria-pressed', FOOD.noChain ? 'true' : 'false');
    }
    /* 접혀 있는 필터 줄에 지금 고른 상태를 한 줄로 적는다 */
    var fs = $('foodFilterSum');
    if (fs) { fs.textContent = foodFilterSummary(); }
  }

  /* 접힌 버튼 한 줄의 요약 — '한식 · 프랜차이즈 제외 · 블로그 순' */
  function foodFilterSummary() {
    var list = FOOD_TYPES[FOOD.kind] || FOOD_TYPES.food, tl = '전체', i;
    for (i = 0; i < list.length; i++) { if (list[i][0] === FOOD.type) { tl = list[i][1]; break; } }
    /* 한 줄에 다 들어가게 카페는 칩 이름의 앞말만 적는다(디저트/베이커리 → 디저트) */
    tl = String(tl).split('/')[0];
    var sl = '블로그 순';
    if (FOOD.sort === 'dist') { sl = '가까운 순'; }
    else if (FOOD.sort === 'name') { sl = '이름순'; }
    else if (FOOD.sort === 'acc') { sl = '추천순'; }
    var parts = [tl];
    if (FOOD.noChain) { parts.push('프랜차이즈 제외'); }
    parts.push(sl);
    return parts.join(' · ');
  }

  /* 필터·정렬 펼침·접힘 — 기본은 접힌 채로 두어 가게 카드가 바로 보이게 한다 */
  function foodSetFilterOpen(on) {
    FOOD.fopen = !!on;
    var btn = $('foodFilterBtn'), box = $('foodFilterPanel');
    if (btn) { btn.setAttribute('aria-expanded', FOOD.fopen ? 'true' : 'false'); }
    if (box) { box.hidden = !FOOD.fopen; }
    var fs = $('foodFilterSum');
    if (fs) { fs.textContent = foodFilterSummary(); }
  }
  function foodToggleFilter() { foodSetFilterOpen(!FOOD.fopen); }

  /* 여행 탭 '저장한 곳' 카드는 삭제됨 — 찜 목록은 내 계정 > 찜에서 본다.
     저장값(foodFavLoad/foodFavSave)과 별표 토글은 그대로 살아 있다. */

  /* 목록 아래 한 줄 — 지금 정렬·중계 상태를 사실대로 적는다 */
  function foodNoteText(cfg, known, hasSum, ai) {
    var s;
    if (FOOD.sort === 'blog') {
      var bst = null;
      try { var dp0 = destPlace(); bst = dp0 ? blogSetOf(wxKeyOf(dp0), FOOD.kind) : null; } catch (e1) {}
      if (known) {
        s = '네이버 블로그 언급 수로 매긴 참고 순위예요 · 도착지 반경 5km · 거리는 직선';
      } else if (bst && bst.loading) {
        s = '블로그 언급 수를 받는 중이에요 · 그동안은 가까운 순 · 도착지 반경 5km';
      } else {
        s = '지금은 블로그 통계를 못 받아 가까운 순으로 보여 드려요 · 도착지 반경 5km';
      }
    } else if (FOOD.sort === 'dist') {
      s = '도착지에서 가까운 순서예요 · 반경 5km · 거리는 직선으로 잰 값';
    } else if (FOOD.sort === 'acc') {
      s = '카카오 지도 노출 순서예요 · 평점 정보는 제공되지 않아요';
    } else {
      s = '이름 가나다순이에요 · 도착지 반경 5km';
    }
    if (FOOD.noChain) { s += ' · 프랜차이즈 제외'; }
    s += ' · 구내식당·푸드코트 제외';
    if (hasSum) {
      s += ai ? ' · 한 줄 평은 AI 요약' : ' · 키워드는 블로그 글에서';
    }
    return s;
  }

  /* 거른 결과가 비었을 때 이유를 짚어 준다 */
  function foodEmptyText(cfg) {
    var ga = (FOOD.kind === 'cafe') ? '가' : '이';
    if (FOOD.type !== 'all' && FOOD.noChain) {
      return '이 종류에 남는 ' + cfg.word + ga + ' 없어요 · 다른 종류를 눌러 보세요';
    }
    if (FOOD.type !== 'all') { return '이 종류로는 찾지 못했어요 · 다른 종류를 눌러 보세요'; }
    if (FOOD.noChain) { return '프랜차이즈를 빼면 남는 곳이 없어요 · 위 칩을 끄면 보여 드려요'; }
    return cfg.empty;
  }

  function foodRenderBody() {
    var card = foodCard(), list = $('foodList'), empty = $('foodEmpty'), sub = $('foodSub'), note = $('foodNote');
    var title = $('foodTitle'), sorts = $('foodSorts');
    FOOD.shown = [];
    if (!card) { return; }
    var cfg = foodKindCfg();
    if (title) { title.textContent = '도착지 주변 ' + cfg.word; }
    if (sorts && sorts.setAttribute) { sorts.setAttribute('aria-label', cfg.word + ' 정렬'); }
    if (FOOD.bad) { card.hidden = true; return; }
    var p = destPlace(), i, items, rows;
    var sortLabel = (FOOD.sort === 'blog') ? '블로그 많은 순' : (cfg.sorts[FOOD.sort] || cfg.sorts.dist);
    card.hidden = false;
    FOOD.byId = {};
    if (!p) {
      if (list) { list.innerHTML = ''; }
      if (empty) { empty.textContent = cfg.find; empty.hidden = false; }
      if (sub) { sub.textContent = '반경 5km · ' + sortLabel; }
      if (note) { note.hidden = true; }
      foodSortBtns();
      return;
    }
    if (FOOD.loading) {
      if (list) { list.innerHTML = '<p class="wx-skel">' + escHtml(cfg.loading) + '</p>'; }
      if (empty) { empty.hidden = true; }
      if (sub) { sub.textContent = '반경 5km · 찾는 중'; }
      if (note) { note.hidden = true; }
      foodSortBtns();
      return;
    }
    rows = FOOD.res || []; var all = [], seen = {};
    for (i = 0; i < rows.length && all.length < FOOD_CAND; i++) {
      var it = foodItemOf(rows[i], p, FOOD.kind);
      if (!it.name || !it.id || seen[it.id]) { continue; }
      /* 카페에 섞여 오는 만화카페·보드게임카페·PC방·안마·룸카페는 뺀다 */
      if (FOOD.kind === 'cafe' && FOOD_CAFE_BAN.test(String(rows[i].category_name || '') + ' ' + it.name)) { continue; }
      /* 구내식당·직원식당·푸드코트·장례식장처럼 여행지 맛집과 무관한 곳은 뺀다 */
      if (FOOD_BAN.test(String(rows[i].category_name || '') + ' ' + it.name)) { continue; }
      it.type = foodTypeOf(rows[i], it, FOOD.kind);
      it.chain = foodChainOf(it.name);
      seen[it.id] = 1;
      all.push(it);
      FOOD.byId[it.id] = it;
    }
    /* 블로그 언급 수·한 줄 평 — 받아 둔 게 있으면 붙이고, 없거나 하루 지났으면 뒤에서 조회를 시작한다 */
    var bs = blogSetOf(wxKeyOf(p), FOOD.kind), known = 0, sumCount = 0, bi, stale = 0;
    for (i = 0; i < all.length; i++) {
      all[i].blogs = (typeof bs.n[all[i].id] === 'number' && bs.n[all[i].id] >= 0) ? bs.n[all[i].id] : null;
      if (all[i].blogs !== null) { known++; }
      bi = (bs.s && bs.s[all[i].id]) || null;
      all[i].sum = (bi && bi.sum) ? bi.sum : '';
      all[i].tags = (bi && bi.tags && bi.tags.length) ? bi.tags : [];
      all[i].local = (bi && typeof bi.local === 'number') ? bi.local : null;
      all[i].ad = (bi && typeof bi.ad === 'number') ? bi.ad : null;
      all[i].src = (bi && bi.src) ? bi.src : '';
      all[i].tieScore = (bi && typeof bi.tie === 'number') ? bi.tie : null;
      all[i].capped = !!(bi && bi.cap);
      all[i].rankScore = (bi && typeof bi.rk === 'number') ? bi.rk : null;
      if (!bi || bi.v !== ENRICH_VER_C) { stale++; }   /* 예전 모양으로 저장된 항목 — 한 번 새로 받는다 */
      if (bi && bi.sum) { sumCount++; }
      /* 카페는 동네 상호가 '카페'뿐이라 카테고리로는 디저트·브런치를 가를 수 없다.
         블로그 키워드에 디저트·브런치 낱말이 있으면 그쪽으로 옮겨 준다(카카오 분류가 '카페'뿐일 때만). */
      if (FOOD.kind === 'cafe' && all[i].type === '커피') {
        var kw = String(all[i].sum || '') + ' ' + (all[i].tags || []).join(' ');
        if (/브런치|팬케이크|프렌치토스트|오믈렛|샌드위치|토스트/.test(kw)) { all[i].type = '브런치'; }
        else if (/디저트|케이크|마카롱|도넛|와플|베이커리|빵집|스콘|쿠키|타르트|빙수|아이스크림|젤라또/.test(kw)) { all[i].type = '디저트'; }
      }
    }
    /* 종류 칩 + 프랜차이즈 제외 — 카카오가 준 목록에서 바로 거른다. 지도 마커도 이 목록을 쓴다 */
    items = [];
    for (i = 0; i < all.length; i++) {
      if (FOOD.type !== 'all' && all[i].type !== FOOD.type) { continue; }
      if (FOOD.noChain && all[i].chain) { continue; }
      items.push(all[i]);
    }
    /* '추천순'(카페)은 카카오가 준 순서를 그대로 둔다 */
    if (FOOD.sort === 'name') {
      items.sort(function (a, b) {
        try { return a.name.localeCompare(b.name, 'ko'); } catch (e) { return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0); }
      });
    } else if (FOOD.sort === 'blog') {
      /* 아직 한 건도 못 받았으면 조용히 가까운 순으로 보여 준다 */
      items = known ? blogRank(items) : items.sort(function (a, b) { return a.m - b.m; });
    } else if (FOOD.sort === 'dist') {
      items.sort(function (a, b) { return a.m - b.m; });
    }
    items = items.slice(0, FOOD_MAX);
    for (i = 0; i < items.length; i++) { items[i].rank = i + 1; }   /* 지금 정렬 기준 그대로 1위부터 */
    FOOD.shown = items;   /* 지도 마커가 쓰는 '지금 화면에 보이는 목록' (순서 = 순위) */
    if (list) { list.innerHTML = items.length ? foodRowsHtml(items, false) : ''; }
    if (empty) {
      empty.textContent = rows.length ? foodEmptyText(cfg) : cfg.empty;
      empty.hidden = items.length > 0;
    }
    if (sub) { sub.textContent = '반경 5km · ' + (items.length ? items.length + '곳' : sortLabel); }
    if (note) {
      note.textContent = foodNoteText(cfg, known, sumCount, !!(bs && bs.ai));
      note.hidden = items.length === 0;
    }
    /* 후보 45곳 전체의 건수를 받아 둬야 종류 칩으로 거를 때도 숫자·순위가 비지 않는다.
       정렬을 바꾸면 후보가 달라지므로, 건수를 못 받은 후보가 있으면 그때도 채운다 */
    var miss = 0;
    for (i = 0; i < all.length; i++) { if (all[i].blogs === null) { miss++; } }
    if (!bs.loading && (!bs.at || (Date.now() - bs.at) > BLOG_TTL || miss > 0 || stale > 0)) { blogGo(p, all, bs, false); }
    foodSortBtns();
  }

  /* 카드 목록을 그린 뒤 지도 위 마커도 같은 목록·정렬로 맞춘다 */
  function foodRender() {
    foodRenderBody();
    try { foodMapSync(); } catch (e) {}
  }

  function foodSetSort(s) {
    var keys = foodSortKeys();
    s = (s === keys[1] || s === keys[2] || s === 'blog') ? s : 'blog';
    if (s === FOOD.sort) { foodRender(); return; }
    FOOD.sort = s;
    FOOD.key = '';
    FOOD.res = null;
    FOOD.loading = false;
    FOOD.bad = false;
    foodFetch(false);
  }

  /* 종류 칩 — 받아 둔 카카오 목록을 그 자리에서 거른다(다시 조회하지 않는다) */
  function foodSetType(t) {
    t = String(t || 'all');
    var list = FOOD_TYPES[FOOD.kind] || FOOD_TYPES.food, ok = false, i;
    for (i = 0; i < list.length; i++) { if (list[i][0] === t) { ok = true; break; } }
    FOOD.type = ok ? t : 'all';
    foodRender();
  }
  function foodToggleChain() {
    FOOD.noChain = !FOOD.noChain;
    foodRender();
  }

  function foodSetKind(k) {
    k = (k === 'cafe') ? 'cafe' : 'food';
    if (k === FOOD.kind) { return; }
    FOOD.kind = k;
    FOOD.type = 'all';
    FOOD.sort = 'blog';
    FOOD.key = '';
    FOOD.res = null;
    FOOD.loading = false;
    FOOD.bad = false;
    foodFetch(false);
  }

  function foodToggleFav(id) {
    id = String(id || '');
    if (!id) { return; }
    var arr = foodFavLoad(), out = [], found = false, i;
    for (i = 0; i < arr.length; i++) {
      if (arr[i].id === id) { found = true; } else { out.push(arr[i]); }
    }
    var label = FOOD.kind === 'cafe' ? '카페' : '맛집';
    if (!found) {
      var it = FOOD.byId[id];
      if (!it) { return; }
      label = (it.kind === 'cafe') ? '카페' : '맛집';
      out.unshift({ id: it.id, kind: it.kind, name: it.name, cat: it.cat, addr: it.addr, tel: it.tel,
        lat: it.lat, lng: it.lng, dest: it.dest, at: Date.now() });
      if (out.length > FOOD_FAV_MAX) { out = out.slice(0, FOOD_FAV_MAX); }
    } else {
      tombAdd('fav', id);
    }
    foodFavSave(out);
    toast(found ? '저장을 취소했어요' : (label + (label === '카페' ? '를' : '을') + ' 저장했어요'));
    foodRender();
  }

  function foodFetch(force) {
    var p = destPlace(), card = foodCard(), cfg = foodKindCfg(), key, ent, dk, ks;
    if (!p) {
      FOOD.key = ''; FOOD.res = null; FOOD.loading = false; FOOD.bad = false;
      foodRender();
      return;
    }
    dk = wxKeyOf(p);
    /* '블로그 많은 순'은 카카오 '관련도(인기) 순'으로 후보를 받는다.
       거리순으로 받으면 도착지 건물 코앞(구내식당·지하상가)만 45곳이 차서, 그 안에서 몇 곳만
       블로그 건수가 잡히면 목록이 3~4곳으로 줄어든다. 관련도 순이면 반경 안 대표 맛집이 후보가 된다. */
    ks = (FOOD.sort === 'blog') ? 'acc' : FOOD.sort;
    key = dk + '|' + FOOD.kind + '|' + ks;
    ent = FOOD.cache[key];
    if (!force && ent) {
      FOOD.key = key; FOOD.res = ent.res; FOOD.loading = ent.loading; FOOD.bad = ent.bad;
      foodRender();
      return;
    }
    /* 도착지가 바뀌면 다른 곳의 조회 결과는 버린다 */
    for (var k2 in FOOD.cache) {
      if (FOOD.cache.hasOwnProperty(k2) && FOOD.cache[k2] && FOOD.cache[k2].d !== dk) { delete FOOD.cache[k2]; }
    }
    if (!placesReady()) {
      /* SDK가 아직 안 떴을 수 있으니 결과를 캐시하지 않고, 다음 기회에 다시 시도한다 */
      FOOD.key = ''; FOOD.res = null; FOOD.loading = false; FOOD.bad = true;
      foodRender();
      return;
    }
    FOOD.key = key; FOOD.res = null; FOOD.loading = true; FOOD.bad = false;
    FOOD.cache[key] = { d: dk, res: null, loading: true, bad: false };
    if (card) { card.hidden = false; }
    foodRender();
    var finish = function (res, err) {
      FOOD.cache[key] = { d: dk, res: err ? null : (res || []), loading: false, bad: !!err };
      if (FOOD.key !== key) { return; }
      FOOD.loading = false;
      if (err) { FOOD.bad = true; FOOD.res = null; foodRender(); return; }
      FOOD.res = res || [];
      foodRender();
    };
    try {
      /* 카카오는 한 번에 15곳까지만 주므로 페이지를 넘겨 모은다.
         '블로그 많은 순'은 관련도(ACCURACY) 순으로 받고, 45곳이 안 차는 작은 동네에서는
         '가까운 순' 1페이지를 더해 채운다(중복은 id로 거른다). */
      var all = [], seenId = {}, lastSt = null;
      var keep = function (arr) {
        for (var j = 0; j < arr.length; j++) {
          var rid = String((arr[j] && arr[j].id) || '');
          if (!rid || seenId[rid]) { continue; }
          seenId[rid] = 1; all.push(arr[j]);
        }
      };
      var readPage = function (sortKey, page, cb) {
        var opts = { location: new kakao.maps.LatLng(p.lat, p.lng), radius: FOOD_RADIUS, size: 15, page: page };
        try { opts.sort = (sortKey === 'acc') ? kakao.maps.services.SortBy.ACCURACY : kakao.maps.services.SortBy.DISTANCE; } catch (e0) {}
        K.places.categorySearch(cfg.code, function (res, st) {
          var arr = (st === kakao.maps.services.Status.OK && res) ? res : [];
          keep(arr);
          cb(arr.length, st);
        }, opts);
      };
      var readSort = function (sortKey, maxPages, done) {
        var page = 1;
        var step = function () {
          readPage(sortKey, page, function (got, st) {
            lastSt = st;
            if (got === 15 && page < maxPages && all.length < FOOD_CAND) {
              page++;
              setTimeout(step, 120);
              return;
            }
            done();
          });
        };
        step();
      };
      var settle = function () {
        if (all.length) { finish(all, false); return; }
        if (lastSt === kakao.maps.services.Status.ZERO_RESULT) { finish([], false); return; }
        finish(null, true);
      };
      readSort(ks, 3, function () {
        if (ks === 'acc' && all.length < FOOD_CAND) { readSort('dist', 1, settle); return; }
        settle();
      });
    } catch (e) { finish(null, true); }
  }

  function bindFood() {
    var card = foodCard();
    if (card) {
      card.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== card && t.getAttribute) {
          var kd = t.getAttribute('data-foodkind');
          if (kd) { foodSetKind(kd); return; }
          if (t.getAttribute('data-foodflt')) { foodToggleFilter(); return; }
          var tp = t.getAttribute('data-foodtype');
          if (tp) { foodSetType(tp); return; }
          if (t.getAttribute('data-foodnochain')) { foodToggleChain(); return; }
          var s = t.getAttribute('data-foodsort');
          if (s) { foodSetSort(s); return; }
          var f = t.getAttribute('data-foodfav');
          if (f) { foodToggleFav(f); return; }
          t = t.parentNode;
        }
      });
    }
  }
  /* ---------- 예약·길찾기 (확인된 웹 링크만) ---------- */
  var BOOK = { tab: 'route' };
  var BOOK_KEY = 'trip.booktab.v1';
  var BOOK_TABS = { route: '길찾기', ticket: '예매', park: '주차·차량', stay: '숙소' };

  function loadBookTab() {
    try {
      var v = sessGet(BOOK_KEY);
      if (BOOK_TABS[v]) { BOOK.tab = v; }
    } catch (e) {}
  }

  function saveBookTab() {
    try { sessSet(BOOK_KEY, BOOK.tab); } catch (e) {}
  }

  function syncBookTab() {
    var seg = $('segBook');
    if (!seg) { return; }
    var bs = seg.querySelectorAll('button[data-book]');
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute('data-book') === BOOK.tab;
      bs[i].className = on ? 'is-on' : '';
      bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function setBookTab(t) {
    if (!BOOK_TABS[t]) { return; }
    BOOK.tab = t;
    saveBookTab();
    syncBookTab();
    renderBooking();
  }
  function bookFrom() {
    if (GEO.from) { return { name: GEO.from.name, lat: GEO.from.lat, lng: GEO.from.lng }; }
    if (GEO_LBL.from) { return { name: GEO_LBL.from, lat: null, lng: null }; }
    return null;
  }

  function bookTo() {
    if (GEO.to) { return { name: GEO.to.name, lat: GEO.to.lat, lng: GEO.to.lng }; }
    if (GEO_LBL.to) { return { name: GEO_LBL.to, lat: null, lng: null }; }
    return null;
  }

  function kakaoRouteUrl(f, t) {
    if (!f || !t || !isNum(f.lat) || !isNum(f.lng) || !isNum(t.lat) || !isNum(t.lng)) { return ''; }
    return 'https://map.kakao.com/link/from/' + encodeURIComponent(f.name || '출발지') + ',' +
      f.lat.toFixed(6) + ',' + f.lng.toFixed(6) +
      '/to/' + encodeURIComponent(t.name || '도착지') + ',' + t.lat.toFixed(6) + ',' + t.lng.toFixed(6);
  }

  /* 카카오맵 앱 딥링크 — 공식 문서: kakaomap://route?sp=위도,경도&ep=위도,경도&by=car */
  function kakaoAppUrl(f, t) {
    if (!f || !t || !isNum(f.lat) || !isNum(f.lng) || !isNum(t.lat) || !isNum(t.lng)) { return ''; }
    var q = 'sp=' + f.lat.toFixed(6) + ',' + f.lng.toFixed(6);
    var v = GEO.via;
    if (v && isNum(v.lat) && isNum(v.lng)) { q += '&vp=' + v.lat.toFixed(6) + ',' + v.lng.toFixed(6); }
    q += '&ep=' + t.lat.toFixed(6) + ',' + t.lng.toFixed(6) + '&by=car';
    return 'kakaomap://route?' + q;
  }

  /* 네이버지도 앱 딥링크 — 공식 문서: nmap://route/car?dlat&dlng&dname&appname(필수) */
  function naverAppUrl(f, t) {
    if (!t || !isNum(t.lat) || !isNum(t.lng)) { return ''; }
    var p = [];
    if (f && isNum(f.lat) && isNum(f.lng)) {
      p.push('slat=' + f.lat.toFixed(6), 'slng=' + f.lng.toFixed(6), 'sname=' + encodeURIComponent(f.name || '출발지'));
    }
    p.push('dlat=' + t.lat.toFixed(6), 'dlng=' + t.lng.toFixed(6), 'dname=' + encodeURIComponent(t.name || '도착지'));
    p.push('appname=' + encodeURIComponent('https://bnm1347-hue.github.io/car-cost-calculator/'));
    return 'nmap://route/car?' + p.join('&');
  }

  /* 네이버지도 웹 길찾기 — 출발/도착/경유지/이동수단을 경로 칸으로 나눠 담는다.
     지점 칸은 '경도,위도,이름,장소ID,종류' 순이고, 없는 칸은 '-'로 둔다. */
  function naverSpotWeb(pt) {
    if (!pt || !isNum(pt.lat) || !isNum(pt.lng)) { return '-'; }
    return pt.lng.toFixed(6) + ',' + pt.lat.toFixed(6) + ',' +
      encodeURIComponent(pt.name || '지점') + ',,';
  }
  function naverRouteWebUrl(f, t) {
    if (!t || !isNum(t.lat) || !isNum(t.lng)) { return ''; }
    var via = '-';
    if (GEO.via && isNum(GEO.via.lat) && isNum(GEO.via.lng)) { via = naverSpotWeb(GEO.via); }
    return 'https://map.naver.com/p/directions/' + naverSpotWeb(f) + '/' + naverSpotWeb(t) + '/' + via + '/car';
  }

  /* 네이버 지도 대중교통 길찾기 — 마지막 구간이 /transit */
  function naverTransitWebUrl(f, t) {
    if (!t || !isNum(t.lat) || !isNum(t.lng)) { return ''; }
    return 'https://map.naver.com/p/directions/' + naverSpotWeb(f) + '/' + naverSpotWeb(t) + '/-/transit';
  }

  /* 장소 하나를 여는 링크 — 고른 지도에 맞춰 네이버 검색 / 카카오 장소로 */
  function mapPlaceUrl(name, kakaoUrl) {
    var nm = String(name || '');
    if (mapProviderNow() === 'naver') { return 'https://map.naver.com/p/search/' + encodeURIComponent(nm); }
    return String(kakaoUrl || ('https://map.kakao.com/?q=' + encodeURIComponent(nm)));
  }
  function mapPlaceLabel() { return mapProviderNow() === 'naver' ? '네이버지도' : '카카오맵'; }

  /* 티맵 앱 딥링크 — 이름과 좌표만 넣는다(확실치 않은 파라미터는 뺐다). 좌표가 없으면 앱만 연다 */
  function tmapAppUrl(t) {
    if (!t || !isNum(t.lat) || !isNum(t.lng)) { return 'tmap://'; }
    var name = encodeURIComponent(t.name || '도착지');
    if (/iPhone|iPad|iPod/i.test(uaText())) {
      return 'tmap://route?rGoName=' + name + '&rGoX=' + t.lng.toFixed(6) + '&rGoY=' + t.lat.toFixed(6);
    }
    return 'tmap://route?goalname=' + name +
      '&goalx=' + t.lng.toFixed(6) + '&goaly=' + t.lat.toFixed(6);
  }

  /* 수단별 앱 선택 창(#pickSheet)에서 고른 앱을 연다 — 지금은 티맵뿐.
     앱이 없으면 잠시 뒤 스토어로 넘긴다. */
  function openBookApp(app, f, t) {
    var to = t || ((typeof GEO !== 'undefined') ? GEO.to : null);
    if (app === 'tmap') {
      var url = tmapAppUrl(to);
      var storeHref = storeUrl('tmap') || 'https://www.tmap.co.kr/';
      var left = false, tmr = null;
      var bail = function () { left = true; if (tmr) { clearTimeout(tmr); } };
      try { document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { bail(); } }); } catch (e) {}
      try { window.addEventListener('pagehide', bail); } catch (e) {}
      tmr = setTimeout(function () { if (!left) { try { location.href = storeHref; } catch (e) {} } }, 1400);
      try { location.href = url; } catch (e) { return false; }
      return true;
    }
    return false;
  }

  /* 도시 이름 → 가까운 역·터미널 (확인된 이름만) */
  var RAIL_HINT = [
    {w:['부산'], station:'부산역', terminal:'부산종합버스터미널'},
    {w:['대구'], station:'동대구역', terminal:'동대구복합환승센터'},
    {w:['강남','서초'], station:'수서역', terminal:'서울경부고속버스터미널'},
    {w:['서울','용산','중구'], station:'서울역', terminal:'서울경부고속버스터미널'},
    {w:['대전','유성'], station:'대전역', terminal:'대전복합터미널'},
    {w:['광주'], station:'광주송정역', terminal:'광주종합버스터미널'},
    {w:['강릉'], station:'강릉역', terminal:'강릉고속버스터미널'},
    {w:['울산'], station:'울산역', terminal:'울산고속버스터미널'},
    {w:['창원','마산'], station:'창원중앙역', terminal:'마산고속버스터미널'},
    {w:['김해'], station:'김해공항역', terminal:'김해여객자동차터미널'}
  ];

  function railHint(place) {
    var nm = place ? String(place.name || place.addr || '') : '';
    if (!nm) { return null; }
    for (var i = 0; i < RAIL_HINT.length; i++) {
      for (var j = 0; j < RAIL_HINT[i].w.length; j++) {
        if (nm.indexOf(RAIL_HINT[i].w[j]) >= 0) { return RAIL_HINT[i]; }
      }
    }
    return null;
  }

  function renderBooking() {
    var box = $('bookList');
    if (!box) { return; }
    syncBookTab();
    var f = bookFrom(), t = bookTo();
    var route = (f && t) ? (f.name + ' → ' + t.name) : '';
    var sub = $('bookSub');
    if (sub) {
      sub.textContent = route
        ? route + (GEO.via ? ' (경유 ' + GEO.via.name + ')' : '') + ' 기준으로 링크를 만들어요'
        : '출발·도착을 먼저 정하면 좌표까지 채워서 열어요';
    }
    var hf = railHint(f), ht = railHint(t);
    var stFrom = hf ? hf.station : (f ? f.name : '');
    var stTo = ht ? ht.station : (t ? t.name : '');
    var tmFrom = hf ? hf.terminal : '';
    var tmTo = ht ? ht.terminal : '';
    var kUrl = kakaoRouteUrl(f, t);
    var kApp = kakaoAppUrl(f, t);
    var nUrl = t ? 'https://map.naver.com/p/search/' + encodeURIComponent(t.name) : '';
    var nApp = naverAppUrl(f, t);
    var tApp = tmapAppUrl(t);
    var near = nearNow(S.trip.km);
    var all = [
      { key: 'kakaotaxi', sym: 'taxi', bg: '#F3D14C', fg: '#3E2A0B', tab: 'route',
        t: '카카오 T 택시',
        d: t ? '도착지 "' + t.name + '" · 앱에서 출발지·도착지를 확인하고 호출' : '택시 호출 앱으로 이동',
        web: '', deep: '' },
      { key: 'kakao', sym: 'kakao', bg: '#F3D14C', fg: '#3E2A0B', tab: 'route',
        t: '카카오맵 길찾기',
        d: kUrl ? route + (near ? ' · 좌표로 길찾기 (대중교통은 앱에서)' : ' · 좌표로 바로 길찾기') : (t ? '도착지 "' + t.name + '" · 출발지를 정하면 바로 길찾기' : '출발·도착을 정하면 좌표까지 채워서 열려요'),
        web: kUrl || 'https://map.kakao.com/', deep: kApp },
      { key: 'naver', sym: 'naver', bg: '#3F9B62', fg: '#FFFFFF', tab: 'route',
        t: '네이버지도',
        d: nApp ? '도착지 "' + t.name + '" · 앱 길찾기로 열기' : '도착지를 정하면 검색어가 채워져요',
        web: nUrl || 'https://map.naver.com/', deep: nApp },
      { key: 'tmap', sym: 'tmap', bg: '#3F6CB4', fg: '#FFFFFF', tab: 'route',
        t: '티맵',
        d: t ? '도착지 "' + t.name + '" · 앱에서 경로 확인' : '앱을 열어 경로를 확인하세요',
        web: '', deep: tApp },
      { key: 'korail', sym: 'korail', bg: '#2C4A7C', fg: '#FFFFFF', tab: 'ticket', far: true,
        t: '코레일 (KTX 예매)',
        d: (stFrom && stTo)
          ? stFrom + ' → ' + stTo + ' 근처로 열어요 · 역·날짜·인원은 예매 화면에서'
          : '출발·도착 역은 예매 화면에서 골라 주세요',
        web: 'https://www.korail.com/', deep: '' },
      { key: 'srt', sym: 'srt', bg: '#2A7F87', fg: '#FFFFFF', tab: 'ticket', far: true,
        t: 'SRT 예매',
        d: stTo
          ? '수서역 출발 기준 · 수서 → ' + stTo + ' · 역은 앱에서 확인'
          : '수서역 출발 기준으로 예매 화면이 열려요',
        web: 'https://www.korail.com/', deep: '' },
      { key: 'tmoney', sym: 'tmoney', bg: '#BE5750', fg: '#FFFFFF', tab: 'ticket', far: true,
        t: '고속버스 예매 (티머니)',
        d: (tmFrom && tmTo)
          ? tmFrom + ' → ' + tmTo + ' 근처로 골라 주세요 · 날짜는 예매 화면에서'
          : '출발·도착 터미널은 예매 화면에서 골라 주세요',
        web: '', deep: '' },
      { key: 'bustago', sym: 'bus', bg: '#1B6CA8', fg: '#FFFFFF', tab: 'ticket', far: true,
        t: '시외버스 (버스타고)',
        d: '출발·도착 시외버스 터미널은 예매 화면에서 골라 주세요',
        web: 'https://www.bustago.or.kr/', deep: '' },
      { key: 'skyscanner', sym: 'air', bg: '#0770E3', fg: '#FFFFFF', tab: 'ticket', far: true,
        t: '국내선 항공 (스카이스캐너)',
        d: t ? '"' + t.name + '" 항공권 최저가 비교 · 날짜·인원은 앱에서' : '출발·도착 도시를 골라 항공권 최저가 비교',
        web: 'https://www.skyscanner.co.kr/flights', deep: '' },
      { key: 'yeogi', sym: 'pin', bg: '#FF3478', fg: '#FFFFFF', tab: 'stay',
        t: '여기어때',
        d: t ? '"' + t.name + '" 도착지 기준 · 호텔·펜션·모텔 찾기' : '도착지 주변 숙소 검색',
        web: t ? 'https://www.yeogi.com/domestic-accommodations?keyword=' + encodeURIComponent(t.name) : 'https://www.yeogi.com/', deep: 'goodchoice://' },
      { key: 'yanolja', sym: 'pin', bg: '#FF2D55', fg: '#FFFFFF', tab: 'stay',
        t: '야놀자',
        d: t ? '"' + t.name + '" 도착지 기준 · 숙소·레저 예약' : '도착지 주변 숙소·레저 검색',
        web: t ? 'https://www.yanolja.com/search/' + encodeURIComponent(t.name) : 'https://www.yanolja.com/', deep: 'yanolja://' },
      { key: 'airbnb', sym: 'pin', bg: '#FF5A5F', fg: '#FFFFFF', tab: 'stay',
        t: '에어비앤비',
        d: t ? '"' + t.name + '" 도착지 기준 · 감성 숙소·독채 찾기' : '도착지 주변 에어비앤비 숙소 검색',
        web: t ? 'https://www.airbnb.co.kr/s/' + encodeURIComponent(t.name) + '/homes' : 'https://www.airbnb.co.kr/', deep: 'airbnb://' },
      { key: 'parking', sym: 'parking', bg: '#2C6E8E', fg: '#FFFFFF', tab: 'park',
        t: '모두의주차장',
        d: t ? '"' + t.name + '" 도착지 기준 · 주변 주차장' : '도착지 주변 주차장 검색',
        web: moduMapHref(t), deep: '' },
      { key: 'socar', sym: 'car', bg: '#C25A54', fg: '#FFFFFF', tab: 'park',
        t: '쏘카 (카셰어링)',
        d: t ? '"' + t.name + '" 도착지 기준 · 주변 쏘카 차량' : '도착지 주변 쏘카 차량 검색',
        web: 'https://www.socar.kr/', deep: '' },
      { key: 'greencar', sym: 'key', bg: '#12A150', fg: '#FFFFFF', tab: 'park',
        t: '그린카 (카셰어링)',
        d: t ? '"' + t.name + '" 도착지 기준 · 주변 그린카(G car) 차량' : '도착지 주변 그린카(G car) 차량 검색',
        web: 'https://www.greencar.co.kr/', deep: '' },
      { key: 'evmap', sym: 'plug', bg: '#0D9488', fg: '#FFFFFF', tab: 'park',
        t: '전기차 충전소',
        d: t ? '"' + t.name + '" 주변 충전소 찾기 · 무공해차 통합누리집' : '지역을 골라 충전소 찾기 · 무공해차 통합누리집',
        web: 'https://ev.or.kr/nportal/monitor/evMap.do', deep: '' }
    ];
    /* 탭(길찾기/예매/주차·차량) + 근거리·장거리로 거른다 */
    var rows = [];
    for (var q = 0; q < all.length; q++) {
      if (all[q].tab !== BOOK.tab) { continue; }
      if (near && all[q].far === true) { continue; }
      if (!near && all[q].near === true) { continue; }
      rows.push(all[q]);
    }
    /* 지금 쓰는 지도(카카오맵/네이버지도) 카드를 맨 위로 올리고 '선택됨'을 붙인다 */
    var curMap = mapProviderNow();
    var selRow = [], otherRow = [];
    for (var s2 = 0; s2 < rows.length; s2++) {
      var rk = rows[s2].key;
      if ((rk === 'kakao' || rk === 'naver') && rk === curMap) { selRow.push(rows[s2]); }
      else { otherRow.push(rows[s2]); }
    }
    rows = selRow.concat(otherRow);
    var empty = $('bookEmpty');
    if (empty) { empty.hidden = rows.length > 0; }
    if (box) { box.hidden = rows.length === 0; box.innerHTML = ''; }
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var isCurMap = (r.key === 'kakao' || r.key === 'naver') && r.key === curMap;
      /* 앱이 있는 항목만 앱 버튼 — 스킴이 확인되면 앱을 바로, 아니면 스토어 앱 페이지로 */
      var store = storeUrl(r.key) || (STORE[r.key] ? STORE[r.key].ios : '');
      var deep = (isMobileApp() && r.deep) ? r.deep : '';
      var appHref = deep || store;
      var primary = appHref || r.web;
      var linkAttr = deep
        ? ' data-deep="' + escHtml(deep) + '" data-web="' + escHtml(r.web) + '" data-store="' + escHtml(store) + '"'
        : ' target="_blank" rel="noopener"';
      var appNote = '';
      if (!appHref) {
        appNote = '<span class="book-d book-d2">앱이 확인되지 않아 사이트로 열려요</span>';
      } else if (!deep) {
        appNote = '<span class="book-d book-d2">스토어에서 앱을 열어요</span>';
      }
      var acts = '';
      if (deep) {
        acts += '<button class="bookbtn is-app" type="button" data-deep="' + escHtml(deep) +
          '" data-web="' + escHtml(r.web) + '" data-store="' + escHtml(store) +
          '" aria-label="' + escHtml(r.t) + ' 앱으로 열기">' + ico('app') + '<span>앱</span></button>';
      } else if (store) {
        acts += '<a class="bookbtn is-app" href="' + escHtml(store) +
          '" target="_blank" rel="noopener" aria-label="' + escHtml(r.t) + ' 앱 열기">' + ico('app') + '<span>앱</span></a>';
      }
      if (r.web) {
        acts += '<a class="bookbtn is-web" href="' + escHtml(r.web) +
          '" target="_blank" rel="noopener" aria-label="' + escHtml(r.t) + ' 사이트로 열기">' + ico('globe') + '<span>웹</span></a>';
      }
      html += '<div class="bookcard">' +
        '<a class="bookmain" href="' + escHtml(primary) + '"' + linkAttr + '>' +
          '<span class="tile book-ic" style="--tile-bg:' + r.bg + ';--tile-fg:' + r.fg + '" aria-hidden="true">' + ico(r.sym) + '</span>' +
          '<span class="book-tx"><span class="book-t">' + escHtml(r.t) +
            (isCurMap ? '<span class="book-badge">선택됨</span>' : '') + '</span>' +
          '<span class="book-d">' + escHtml(r.d) + '</span>' + appNote + '</span>' +
          (appHref ? '' : '<span class="book-chev" aria-hidden="true">' + ico('web') + '</span>') +
        '</a>' +
        '<span class="bookacts">' + acts + '</span>' +
        '</div>';
    }
    box.innerHTML = html;
  }

  /* 카드를 누르면 앱 스킴을 먼저 부른다 — 웹으로는 자동으로 보내지 않는다.
     앱이 열리면 페이지가 hidden/blur 되므로 그때는 아무것도 하지 않고,
     끝내 안 열렸을 때만 앱스토어로 안내한다. 웹은 「웹」 칩으로만 연다. */
  var BOOK_AWAY = false;
  var BOOK_TIMER = null;
  function markBookAway() { BOOK_AWAY = true; }
  function openDeepLink(app, store, web) {
    BOOK_AWAY = false;
    /* iOS Safari는 사용자 제스처 안에서 동기로 호출해야 앱을 연다 */
    window.location.href = app;
    if (BOOK_TIMER && typeof clearTimeout === 'function') { clearTimeout(BOOK_TIMER); }
    BOOK_TIMER = null;
    /* 앱이 안 열렸을 때만 — 앱스토어 → (그래도 안 되면) 사이트 순서로 조용히 넘어간다 */
    var next = store || web;
    if (!next) { return; }
    BOOK_TIMER = setTimeout(function () {
      BOOK_TIMER = null;
      if (BOOK_AWAY || document.hidden || document.visibilityState === 'hidden') { return; }
      window.location.href = next;
      if (!store || !web) { return; }
      BOOK_TIMER = setTimeout(function () {
        BOOK_TIMER = null;
        if (BOOK_AWAY || document.hidden || document.visibilityState === 'hidden') { return; }
        window.location.href = web;
      }, 1500);
    }, 1500);
  }
  function bindBookLinks() {
    var box = $('bookList');
    if (!box || !box.addEventListener) { return; }
    if (document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden || document.visibilityState === 'hidden') { markBookAway(); }
      });
      document.addEventListener('blur', markBookAway);
      document.addEventListener('pagehide', markBookAway);
    }
    box.addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== box && !(el.getAttribute && el.getAttribute('data-deep'))) { el = el.parentNode; }
      if (!el || el === box) { return; }
      var app = el.getAttribute('data-deep');
      if (!app) { return; }
      if (ev.preventDefault) { ev.preventDefault(); }
      openDeepLink(app, el.getAttribute('data-store') || '', el.getAttribute('data-web') || '');
    });
  }

  /* ---------- 비교 화면 정렬 ---------- */
  var SORT = { by: 'cheap' };
  var SORT_KEY = 'trip.sort.v1';
  var SORT_NAMES = { cheap: '최저가 순', fast: '빠른 순', per: '1인당 순' };

  function loadSort() {
    try {
      var v = sessGet(SORT_KEY);
      if (SORT_NAMES[v]) { SORT.by = v; }
    } catch (e) {}
  }

  function saveSort() {
    try { sessSet(SORT_KEY, SORT.by); } catch (e) {}
  }

  /* 정렬 목록을 펼치고 접는다 (값은 항목을 눌렀을 때만 바뀐다) */
  function sortOpen(v) {
    var list = $('sortList'), btn = $('chipSort');
    if (!list) { return; }
    var open = (v === undefined) ? !!list.hidden : !!v;
    list.hidden = !open;
    if (btn) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    return open;
  }

  function setSort(by) {
    if (!SORT_NAMES[by]) { return; }
    SORT.by = by;
    saveSort();
    syncSortLabel();
    sortOpen(false);
    render();
  }

  function fuelName() { return S.trip.fuel === 'diesel' ? '경유' : (S.trip.fuel === 'lpg' ? 'LPG' : '휘발유'); }

  function evSpeedName() {
    var m = { slow: '완속', mid: '중속', fast: '급속', ultra: '초급속' };
    return m[S.trip.evSpeed] || '급속';
  }

  function syncSortLabel() {
    var c = $('chipSort');
    if (c) { c.textContent = SORT_NAMES[SORT.by] || SORT_NAMES.cheap; }
    var chs = document.querySelectorAll('#segChooseSort [data-chsort]');
    for (var k = 0; k < chs.length; k++) {
      var on2 = chs[k].getAttribute('data-chsort') === SORT.by;
      chs[k].className = on2 ? 'is-on' : '';
      chs[k].setAttribute('aria-checked', on2 ? 'true' : 'false');
    }
    var opts = document.querySelectorAll('#sortList [data-sort]');
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute('data-sort') === SORT.by;
      opts[i].className = 'sortopt' + (on ? ' is-on' : '');
      opts[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  function bindCompareUI() {
    var st = $('chipSort');
    if (st) {
      st.addEventListener('click', function (ev) {
        if (ev && ev.preventDefault) { ev.preventDefault(); }
        sortOpen();
      });
    }
    var list = $('sortList');
    if (list) {
      list.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== list && !(t.getAttribute && t.getAttribute('data-sort'))) { t = t.parentNode; }
        if (!t || t === list) { return; }
        setSort(t.getAttribute('data-sort'));
      });
    }
    /* 뭐 타고 갈까 탭의 정렬 선택 — 위 드롭다운과 같은 값을 쓴다 */
    var chsort = $('segChooseSort');
    if (chsort) {
      chsort.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== chsort && !(t.getAttribute && t.getAttribute('data-chsort'))) { t = t.parentNode; }
        if (!t || t === chsort) { return; }
        if (ev.preventDefault) { ev.preventDefault(); }
        setSort(t.getAttribute('data-chsort'));
      });
    }
    /* 바깥을 누르거나 Esc를 누르면 닫기만 한다 (정렬 값은 그대로) */
    if (document.addEventListener) {
      document.addEventListener('click', function (ev) {
        var wrap = $('sortWrap');
        if (!wrap || !wrap.contains || !ev.target) { return; }
        if (wrap.contains(ev.target)) { return; }
        sortOpen(false);
      });
      document.addEventListener('keydown', function (ev) {
        if (ev && ev.key === 'Escape') { sortOpen(false); }
      });
    }
    /* 접힌 묶음 바 — 목록은 매번 다시 그리므로 위임으로 걷는다 */
    var bars = $('tripBars');
    if (bars) {
      bars.addEventListener('click', function (ev) {
        var el = ev.target;
        while (el && el !== bars) {
          if (el.getAttribute && (el.getAttribute('data-bookgo') || el.tagName === 'A')) { return; }
          el = el.parentNode;
        }
        var t = ev.target;
        while (t && t !== bars && !(t.getAttribute && t.getAttribute('data-more'))) { t = t.parentNode; }
        if (!t || t === bars) { return; }
        BAR_OPEN = !BAR_OPEN;
        render();
      });
      /* 비교 목록의 줄을 누르면 그 수단 상세를 연다 (KTX·SRT는 주요 정보 요약도 함께) */
      bars.addEventListener('click', function (ev) {
        var k = pickModeOf(ev.target, bars);
        if (!k) { return; }
        pickMode(k);
      });
      bars.addEventListener('keydown', function (ev) {
        if (!ev || (ev.key !== 'Enter' && ev.key !== ' ')) { return; }
        var k = pickModeOf(ev.target, bars);
        if (!k) { return; }
        if (ev.preventDefault) { ev.preventDefault(); }
        pickMode(k);
      });
    }
  }

  /* 비교 목록 줄의 수단 키 (없으면 '') — 예매·길찾기 버튼 클릭은 제외 */
  function pickModeOf(node, box) {
    var t = node;
    while (t && t !== box) {
      if (t.tagName === 'A' || (t.getAttribute && t.getAttribute('data-bookgo'))) { return ''; }
      if (t.getAttribute && t.getAttribute('data-pick')) { return t.getAttribute('data-pick'); }
      t = t.parentNode;
    }
    return '';
  }

  /* 수단 상세 — 목록 카드를 누르면 상세 계산·설정 화면이 새 화면으로 열린다.
     이미 골라져 있는 카드를 다시 눌러도 늘 새로 열린다. */
  var MD_NAME = { car: '내 차', ev: '전기차', ktx: 'KTX', srt: 'SRT', bus: '고속버스', air: '국내선 항공', taxi: '택시', cbus: '시내버스', sub: '지하철' };
  var MD_SCROLL = 0;     /* 상세를 열기 전 목록의 스크롤 위치 — 돌아올 때 그 자리로 */
  var MD_ORIGIN = 'paneChoose';   /* 상세를 연 화면 — ‹ 버튼이 그 화면으로 돌려놓는다 */

  function openModeDetail(k) {
    if (!k) { return; }
    var already = (TAB_NOW === 'paneModeDetail');
    /* 어디로 탭의 추천 카드에서 열었으면 ‹·뒤로가기도 어디로로 돌아간다 */
    if (!already) {
      MD_ORIGIN = (TAB_NOW === 'paneRoute') ? 'paneRoute' : 'paneChoose';
      NAV_PARENT.paneModeDetail = MD_ORIGIN;
    }
    MODE.sel = k;
    render();
    if (already) { return; }   /* 이미 이 화면 — 값만 다시 그려 준다 */
    MD_SCROLL = (typeof window !== 'undefined' && window.pageYOffset) || 0;
    /* 결과 팝업이 떠 있었으면 닫고, 그 히스토리 칸을 이 화면이 이어받는다
       (뒤로가기 한 번에 목록으로 돌아오고, 사람이 뒤로가기를 두 번 하지 않게) */
    var reused = false;
    if (SHEET_STACK.length) {
      for (var i = SHEET_STACK.length - 1; i >= 0; i--) {
        var sid = SHEET_STACK[i], sel = sid ? $(sid) : null;
        if (sel) { sel.hidden = true; }
      }
      if (SHEET_STACK.length === 1) { reused = true; }
      SHEET_STACK.length = 0;
      SHEET_ON = '';
      SHEET_QUIET = 0;
      SHEET_REUSE = false;
    }
    if (reused) {
      try { if (typeof history !== 'undefined' && history.replaceState) { history.replaceState({ mwotaPane: 'paneChoose' }, ''); } } catch (e) {}
    } else {
      navPush();
    }
    showTab('paneModeDetail');
  }

  /* 상세 화면 머리 — 지금 고른 수단 이름·기준·합계 */
  function updateModeDetailHead(trip, map) {
    var nameEl = $('mdName');
    if (!nameEl) { return; }
    var k = MODE.sel || 'car';
    var o = map ? map[k] : null;
    var ic = $('mdIco');
    if (ic) { ic.innerHTML = MODE_IMG[k] ? modeIco(k) : (ICO[k] ? ico(k, 'ic') : ''); }
    nameEl.textContent = MD_NAME[k] || ((o && o.name) ? o.name : '수단');
    var sub = '';
    if (trip) {
      sub = trip.people + '명 ' + (trip.round ? '왕복' : '편도') + ' · ' + comma(trip.dist) + 'km';
    }
    setTxt('mdSub', sub || '상세 계산');
    setTxt('mdPrice', o ? manText1(o.cost) : '-');
    /* 소요 시간 — 금액 바로 아래. 수단·설정(왕복·인원)에 따라 calcTrip이 낸 값을 그대로 쓴다 */
    var tEl = $('mdTime');
    if (tEl) {
      tEl.textContent = (o && isFinite(o.time)) ? timeText(o.time) : '-';
      tEl.setAttribute('aria-label', '예상 소요 시간 ' + ((o && isFinite(o.time)) ? timeText(o.time) : '모름'));
    }
    /* 요금 출처 — 같은 배지 + 이 금액이 무엇을 기준으로 나온 값인지 한 줄 */
    var srcEl = $('mdSrc');
    if (srcEl) {
      if (o) {
        srcEl.hidden = false;
        srcEl.innerHTML = srcBadgeOf(k, o) + '<span>' + escHtml(srcDescOf(k, o)) + '</span>';
      } else {
        srcEl.hidden = true;
        srcEl.innerHTML = '';
      }
    }
    var mdb = $('modeDetailBack');
    if (mdb) {
      var lbl = (MD_ORIGIN === 'paneRoute') ? '어디로' : '뭐타';
      mdb.setAttribute('aria-label', lbl + ' 화면으로 돌아가기');
      mdb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' + lbl;
    }
  }

  /* 상세 화면 ‹ 뭐타 — 목록으로 돌아온다 (앱 공통 히스토리) */
  function modeDetailBack() {
    if (TAB_NOW !== 'paneModeDetail') { return; }
    var up = (MD_ORIGIN === 'paneRoute') ? 'paneRoute' : 'paneChoose';
    if (NAV_DEPTH > 0) {
      navPopQuiet();
      showTab(up);
      mdRestoreScroll();
    } else {
      /* 결과 팝업 칸을 이어받은 경우 — 그 칸을 되돌린다 */
      try { if (typeof history !== 'undefined' && history.back) { history.back(); return; } } catch (e) {}
      showTab(up);
      mdRestoreScroll();
    }
  }
  function mdRestoreScroll() {
    try { if (typeof window !== 'undefined' && window.scrollTo) { window.scrollTo(0, MD_SCROLL || 0); } } catch (e) {}
  }

  /* ================= 대중교통 실제 노선·환승 (ODsay) =================
     Basic 요금제가 하루 30건이라 자동으로 부르지 않는다 — 상세 화면의 버튼을 눌렀을 때만.
     같은 출발·도착(소수 4자리)은 localStorage 에 24시간 저장해 다시 부르지 않는다. */
  var TRANSIT_API = 'https://motta-transit.bnm1347-hue.workers.dev/transit';
  var TD_STORE = 'motta.transit.v1';
  var TD_TTL = 24 * 60 * 60 * 1000;
  var TD_ST = { key: '', data: null, loading: false, err: '', msg: '', open: 0, f: null, t: null };

  /* 지하철 노선 타입(ODsay subwayCode)별 색 */
  var TD_SUB_COLOR = {
    1: '#0052A4', 2: '#00A84D', 3: '#EF7C1C', 4: '#00A5DE', 5: '#996CAC', 6: '#CD7C2F', 7: '#747F00', 8: '#E6186C', 9: '#BDB092',
    91: '#9A6FB0', 101: '#0090D2', 102: '#E3A600', 104: '#77C4A3', 107: '#56AD9E', 108: '#178C72', 109: '#D4003B',
    110: '#FDA600', 112: '#0054A6', 113: '#B7C452', 114: '#8CAD50', 115: '#A17800', 116: '#F5A200', 117: '#6789CA',
    21: '#7CA8D5', 22: '#ED8B00', 31: '#007448', 41: '#D93E23', 42: '#00A84D', 43: '#FFB100', 48: '#6E8B3D',
    51: '#009088', 71: '#F06A00', 72: '#81BF48', 73: '#BB8C00', 74: '#217DCB', 78: '#0055A5', 79: '#A0A0A0'
  };
  /* 버스 노선 타입(ODsay type)별 색·이름 */
  var TD_BUS_COLOR = {
    1: '#3D5BAB', 2: '#3D5BAB', 3: '#5BAF4C', 4: '#D63A2E', 5: '#0065B3', 6: '#3D5BAB', 10: '#6E7A88',
    11: '#3D5BAB', 12: '#5BAF4C', 13: '#E0A106', 14: '#D63A2E', 15: '#D63A2E', 16: '#7E57C2',
    20: '#5BAF4C', 22: '#D63A2E', 26: '#3D5BAB', 30: '#2F6FB2'
  };
  var TD_BUS_NAME = {
    1: '일반', 2: '좌석', 3: '마을', 4: '직행좌석', 5: '공항', 6: '간선급행', 10: '외곽',
    11: '간선', 12: '지선', 13: '순환', 14: '광역', 15: '급행', 16: '관광', 20: '농어촌', 22: '시외형', 26: '급행간선', 30: '한강'
  };

  function tdSubColor(code) { return TD_SUB_COLOR[code] || '#5C6B7A'; }
  function tdBusColor(type) { return TD_BUS_COLOR[type] || '#3D5BAB'; }
  function tdLineName(name) { return String(name || '').replace(/^\s+/, ''); }
  /* 배지에 짧게 넣을 이름 — '수도권 2호선' → '2', '공항철도' → '공항' */
  function tdLineShort(name) {
    var s = String(name || '');
    var m = s.match(/(\d+)\s*호선/);
    if (m) { return m[1]; }
    var map = { '공항철도': '공항', '자기부상': '자기', '경의중앙': '경의', '에버라인': '에버', '경춘': '경춘', '신분당': '신분당',
      '의정부': '의정', '경강': '경강', '우이신설': '우이', '서해': '서해', '김포골드': '김포', '수인분당': '수인',
      '신림': '신림', '동해': '동해', '김해': '김해', 'GTX': 'GTX' };
    for (var k in map) { if (map.hasOwnProperty(k) && s.indexOf(k) >= 0) { return map[k]; } }
    var t = s.replace(/^(수도권|부산|인천|대구|대전|광주|경기|서울)\s*/, '').replace(/호선$/, '').trim();
    return t ? t.slice(0, 4) : '지하철';
  }
  function tdPathLabel(p) {
    if (p.bus && p.subway) { return '버스+지하철'; }
    if (p.subway) { return '지하철'; }
    return '버스';
  }
  function tdWaitMin(p) { return Math.max(0, (p.bus || 0) + (p.subway || 0) - 1); }
  /* 심야 전용 노선(반딧불이·N버스) — 낮에 타는 경로로 권하지 않도록 표시한다 */
  function tdIsNight(no) { return /심야/.test(String(no || '')) || /^N\d/i.test(String(no || '')); }
  function tdPathNight(p) {
    for (var i = 0; i < p.steps.length; i++) {
      var s = p.steps[i];
      if (s.k === 'bus' && tdIsNight(s.no)) { return true; }
    }
    return false;
  }

  function tdCoordKey(f, t) {
    function n(v) { return (Math.round(v * 10000) / 10000).toFixed(4); }
    return n(f.lat) + ',' + n(f.lng) + '>' + n(t.lat) + ',' + n(t.lng);
  }
  function tdCacheRead(key) {
    try {
      var raw = sessGet(TD_STORE);
      if (!raw) { return null; }
      var o = JSON.parse(raw) || {};
      var e = o[key];
      if (!e || !e.t || !e.d) { return null; }
      if (Date.now() - e.t > TD_TTL) { return null; }
      return e.d;
    } catch (e) { return null; }
  }
  function tdCacheWrite(key, d) {
    try {
      var o = {};
      try { o = JSON.parse(sessGet(TD_STORE) || '{}') || {}; } catch (e0) { o = {}; }
      var now = Date.now(), clean = {}, ks = Object.keys(o), i;
      for (i = 0; i < ks.length; i++) {
        if (o[ks[i]] && o[ks[i]].t && now - o[ks[i]].t < TD_TTL) { clean[ks[i]] = o[ks[i]]; }
      }
      clean[key] = { t: now, d: d };
      var all = Object.keys(clean);
      if (all.length > 12) {
        all.sort(function (a, b) { return (clean[b].t || 0) - (clean[a].t || 0); });
        for (i = 12; i < all.length; i++) { delete clean[all[i]]; }
      }
      sessSet(TD_STORE, JSON.stringify(clean));
      TD_SYNC.key = '';   /* 방금 받은 값이 목록·추천에 바로 반영되게 메모를 비운다 */
    } catch (e) {}
  }

  /* ---------- 실제 노선 → 뭐타 목록·어디로 추천 자동 반영 ----------
     사용자가 '실제 노선·환승 보기'를 눌러 localStorage 에 받아 둔 구간만 쓴다(자동 호출 없음).
     그 구간의 실제 최단 경로에서 시내버스·지하철의 시간과 요금을 꺼낸다. */
  function tdFastest(list) {
    var best = null, i;
    for (i = 0; i < list.length; i++) {
      if (!best || list[i].totalTime < best.totalTime) { best = list[i]; }
    }
    return best;
  }
  function tdSyncOf(paths) {
    /* 심야 전용 노선(반딧불이·N버스)은 낮에 타는 경로로 권하지 않는다 — 다른 경로가 있을 때만 뺀다 */
    var day = [], i, p;
    for (i = 0; i < paths.length; i++) { if (!tdPathNight(paths[i])) { day.push(paths[i]); } }
    if (!day.length) { day = paths; }
    var busOnly = [], busAny = [], subAny = [];
    for (i = 0; i < day.length; i++) {
      p = day[i];
      if (p.bus > 0) {
        busAny.push(p);
        if (!(p.subway > 0)) { busOnly.push(p); }
      }
      if (p.subway > 0) { subAny.push(p); }
    }
    /* 버스는 버스만 타는 경로를 먼저 보고, 없으면 버스가 낀 복합 경로까지 본다 */
    var bp = tdFastest(busOnly.length ? busOnly : busAny);
    var sp = tdFastest(subAny);
    function info(x) {
      if (!x) { return null; }
      var rides = Math.max(0, toNum(x.bus, 0) + toNum(x.subway, 0));
      return {
        min: Math.round(toNum(x.totalTime, 0)),
        fare: Math.round(toNum(x.payment, 0)),
        transfers: Math.max(0, rides - 1),
        mixed: !!(toNum(x.bus, 0) > 0 && toNum(x.subway, 0) > 0)
      };
    }
    var bus = info(bp), sub = info(sp);
    if (!bus && !sub) { return null; }
    return { paths: paths.length, bus: bus, sub: sub };
  }
  var TD_SYNC = { key: '', val: null };
  /* 지금 출발·도착의 실제 노선 캐시 → calcTrip 입력값 (없으면 null) */
  function transitCachedNow() {
    var f = bookFrom(), t = bookTo();
    if (!f || !t || !isNum(f.lat) || !isNum(f.lng) || !isNum(t.lat) || !isNum(t.lng)) { return null; }
    var key = tdCoordKey(f, t);
    if (TD_SYNC.key === key) { return TD_SYNC.val; }
    var d = tdCacheRead(key);
    var val = (d && d.ok && d.paths && d.paths.length) ? tdSyncOf(d.paths) : null;
    TD_SYNC.key = key; TD_SYNC.val = val;
    return val;
  }

  /* 뭐타 상세 → 실제 노선 화면 열기 */
  function openTransitDetail() {
    if (TAB_NOW === 'paneTransitDetail') { return; }
    navPush();
    showTab('paneTransitDetail');
    tdStart();
  }
  function transitBack() {
    if (TAB_NOW !== 'paneTransitDetail') { return; }
    if (NAV_DEPTH > 0) { navPopQuiet(); showTab('paneModeDetail'); }
    else { showTab('paneModeDetail'); }
  }

  function tdStart() {
    var f = bookFrom(), t = bookTo();
    var fromEl = $('tdFrom'), toEl = $('tdTo'), subEl = $('tdSub');
    if (fromEl) { fromEl.textContent = (f && f.name) ? f.name : '출발지'; }
    if (toEl) { toEl.textContent = (t && t.name) ? t.name : '도착지'; }
    if (subEl) { subEl.textContent = 'ODsay 실시간 대중교통 노선'; }
    var nv = $('tdNaver'), kk = $('tdKakao');
    var nUrl = naverTransitWebUrl(f, t), kUrl = kakaoRouteUrl(f, t);
    if (nv) { nv.href = nUrl || 'https://map.naver.com/'; }
    if (kk) { kk.href = kUrl || 'https://map.kakao.com/'; }
    TD_ST.open = null;
    TD_ST.data = null;
    TD_ST.err = '';
    TD_ST.msg = '';
    if (!f || !t || !isNum(f.lat) || !isNum(f.lng) || !isNum(t.lat) || !isNum(t.lng)) {
      TD_ST.f = f; TD_ST.t = t; TD_ST.loading = false; TD_ST.err = 'nocord';
      tdPaint();
      return;
    }
    TD_ST.f = f; TD_ST.t = t;
    var key = tdCoordKey(f, t);
    TD_ST.key = key;
    var hit = tdCacheRead(key);
    if (hit && hit.ok) {
      TD_ST.data = hit; TD_ST.loading = false; TD_ST.err = '';
      tdPaint();
      return;
    }
    TD_ST.loading = true;
    tdPaint();
    tdFetch(f, t, key);
  }

  function tdFetch(f, t, key) {
    var url = TRANSIT_API + '?SX=' + f.lng.toFixed(5) + '&SY=' + f.lat.toFixed(5)
      + '&EX=' + t.lng.toFixed(5) + '&EY=' + t.lat.toFixed(5);
    var ctrl = null;
    try { if (typeof AbortController !== 'undefined') { ctrl = new AbortController(); } } catch (e) { ctrl = null; }
    var timer = null;
    if (ctrl && typeof setTimeout === 'function') {
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 15000);
    }
    function done(ok, j) {
      if (timer) { clearTimeout(timer); }
      if (TD_ST.key !== key) { return; }
      TD_ST.loading = false;
      if (ok) { TD_ST.data = j; TD_ST.err = ''; TD_ST.msg = ''; tdCacheWrite(key, j); }
      else { TD_ST.err = (j && j.error) || 'network'; TD_ST.msg = (j && j.message) || ''; }
      tdPaint();
      /* 방금 받은 실제 노선을 뭐타 목록·어디로 추천·수단 카드에도 바로 반영한다.
         화면은 이 노선 화면 그대로 두고 뒤쪽만 다시 계산한다. */
      if (ok) { try { render(); } catch (e) {} }
    }
    try {
      fetch(url, ctrl ? { signal: ctrl.signal, cache: 'no-store' } : { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.ok) { done(true, j); } else { done(false, j || { error: 'bad_json' }); }
        })
        .catch(function () { done(false, { error: 'network' }); });
    } catch (e) { done(false, { error: 'network' }); }
  }

  function tdMiniHtml(p) {
    var out = '', i;
    for (i = 0; i < p.steps.length; i++) {
      var s = p.steps[i];
      if (s.k === 'walk') { continue; }
      var isSub = (s.k === 'sub');
      var col = isSub ? tdSubColor(s.code) : tdBusColor(s.type);
      var label = isSub ? tdLineShort(s.name) : (s.no || '버스');
      if (out) { out += '<span class="td-gt" aria-hidden="true">›</span>'; }
      out += '<span class="td-mb' + (isSub && label.length <= 2 ? ' is-sub' : '') + '" style="background:' + col + '">' + escHtml(label) + '</span>';
    }
    return out ? '<div class="td-mini">' + out + '</div>' : '';
  }

  function tdBarHtml(p) {
    var out = '', i;
    for (i = 0; i < p.steps.length; i++) {
      var s = p.steps[i];
      var w = Math.max(1, s.min || 1);
      if (s.k === 'walk') {
        out += '<span class="is-walk" style="flex:' + w + ' 1 0"></span>';
        continue;
      }
      var c = (s.k === 'sub') ? tdSubColor(s.code) : tdBusColor(s.type);
      out += '<span style="flex:' + w + ' 1 0;background:' + c + '"></span>';
    }
    return '<div class="td-bar" aria-hidden="true">' + out + '</div>';
  }

  function tdStepsHtml(p) {
    var out = '', i, n = p.steps.length, rideSeen = 0;
    for (i = 0; i < n; i++) {
      var s = p.steps[i];
      if (s.k === 'walk') {
        if (!s.min && !s.dist) { continue; }
        var isLast = (i === n - 1);
        var isFirst = (i === 0);
        var lead = isFirst ? '도보' : (isLast ? '도착까지 도보' : '환승 도보');
        out += '<li class="td-step is-walk"><span class="td-mark"></span><div class="td-in">'
          + '<span class="td-walktx">' + lead + ' ' + timeText(s.min)
          + (s.dist ? '<em>' + comma(s.dist) + 'm</em>' : '') + '</span>'
          + '</div></li>';
        continue;
      }
      rideSeen++;
      var isSub = (s.k === 'sub');
      var col = isSub ? tdSubColor(s.code) : tdBusColor(s.type);
      var short = isSub ? tdLineShort(s.name) : '';
      var badge = isSub
        ? '<span class="td-badge' + (short.length <= 2 ? ' is-sub' : '') + '" style="background:' + col + '">' + escHtml(short) + '</span>'
        : '<span class="td-badge" style="background:' + col + '">' + escHtml(s.no || '버스') + '</span>';
      var lineName = isSub ? tdLineName(s.name) : (TD_BUS_NAME[s.type] || '');
      out += '<li class="td-step is-ride"><span class="td-mark" style="background:' + col + '"></span><div class="td-in">'
        + '<div class="td-bd"><b>' + escHtml(s.start) + '</b><span>승차</span></div>'
        + '<div class="td-ln">' + badge
        + (lineName ? '<span class="td-lnname">' + escHtml(lineName) + '</span>' : '')
        + (tdIsNight(s.no) ? '<span class="td-night">심야</span>' : '')
        + '<span class="td-lnmeta">' + (s.stops || 0) + '정거장 · ' + timeText(s.min) + '</span></div>'
        + '<div class="td-bd"><b>' + escHtml(s.end) + '</b><span>하차</span></div>'
        + '</div></li>';
    }
    return '<ol class="td-tl" aria-label="노선 타임라인">' + out + '</ol>';
  }

  function tdTags(paths) {
    var tags = {}, i, fi = -1, ci = -1, mi = -1, pick = [];
    /* 심야 전용 노선만 있는 게 아니면 '최단'은 낮에 탈 수 있는 경로에 준다 */
    for (i = 0; i < paths.length; i++) { if (!tdPathNight(paths[i])) { pick.push(i); } }
    if (!pick.length) { for (i = 0; i < paths.length; i++) { pick.push(i); } }
    fi = pick[0]; ci = pick[0]; mi = pick[0];
    for (i = 0; i < pick.length; i++) {
      var k = pick[i];
      if (paths[k].totalTime < paths[fi].totalTime) { fi = k; }
      if (paths[k].payment < paths[mi].payment) { mi = k; }
      if (tdWaitMin(paths[k]) < tdWaitMin(paths[ci])) { ci = k; }
    }
    tags[fi] = '최단';
    if (ci !== fi && tdWaitMin(paths[ci]) < tdWaitMin(paths[fi])) { tags[ci] = '최소환승'; }
    if (mi !== fi && mi !== ci) { tags[mi] = '최저요금'; }
    return tags;
  }

  function tdPaint() {
    var body = $('tdBody');
    if (!body) { return; }
    if (TD_ST.loading) {
      body.innerHTML = '<div class="td-state"><div class="td-spin" aria-hidden="true"></div><b>노선을 찾고 있어요</b>'
        + '<p>ODsay에서 이 구간의 버스·지하철 경로를 불러오는 중이에요.</p></div>';
      return;
    }
    var data = TD_ST.data;
    if (TD_ST.err || !data || !data.ok || !data.paths || !data.paths.length) {
      var title = '실시간 노선을 불러오지 못했어요';
      var why = '지도 앱에서 바로 확인해 보세요.';
      var e = String(TD_ST.err || '');
      if (e === 'nocord') { title = '출발·도착 좌표가 없어요'; why = '지도에서 출발지와 도착지를 검색해 고르면 실제 노선을 볼 수 있어요.'; }
      else if (e === 'too_close') { title = '출발지와 도착지가 너무 가까워요'; why = '조금 멀리 찍고 다시 시도해 보세요.'; }
      else if (e === 'no_path') { title = '이 구간은 대중교통 경로가 없어요'; why = '걸어가거나 다른 수단을 이용해야 해요.'; }
      else if (/limit|exceed|quota|daily/i.test(e + ' ' + String(TD_ST.msg || ''))) {
        title = '오늘 무료 조회를 다 썼어요'; why = 'ODsay 무료 조회는 하루 30건이에요. 내일 다시 되거나, 지도 앱에서 확인해 보세요.';
      }
      body.innerHTML = '<div class="td-state"><b>' + escHtml(title) + '</b><p>' + escHtml(why) + '</p></div>';
      return;
    }
    var paths = data.paths, tags = tdTags(paths), out = '', i;
    /* 처음 열면 '최단' 경로를 펼쳐 보여 준다 (사람이 접고 펼친 뒤에는 그대로) */
    if (TD_ST.open === null || TD_ST.open === undefined) {
      TD_ST.open = 0;
      for (i = 0; i < paths.length; i++) { if (tags[i] === '최단') { TD_ST.open = i; break; } }
    }
    for (i = 0; i < paths.length; i++) {
      (function (p, idx) {
        var open = (TD_ST.open === idx);
        var wait = tdWaitMin(p);
        out += '<section class="td-card' + (open ? ' is-open' : '') + '">'
          + '<button class="td-cardbtn" type="button" data-td="' + idx + '" aria-expanded="' + (open ? 'true' : 'false') + '">'
          + '<div class="td-top"><b class="td-time">' + timeText(p.totalTime) + '</b>'
          + '<span class="td-fare">' + comma(p.payment) + '원</span>'
          + '<span class="srcb srcb-live" title="ODsay 실제 대중교통 조회 요금">실시간 조회</span>'
          + (tags[idx] ? '<span class="td-chip">' + tags[idx] + '</span>' : '')
          + '</div>'
          + '<div class="td-meta">' + tdPathLabel(p) + ' · ' + (wait ? '환승 ' + wait + '회' : '환승 없음') + ' · 도보 ' + timeText(p.walkMin)
          + (tdPathNight(p) ? ' <i>· 심야 노선</i>' : '') + '</div>'
          + (open ? '' : tdMiniHtml(p))
          + tdBarHtml(p)
          + '</button>'
          + (open ? tdStepsHtml(p) : '')
          + '</section>';
      })(paths[i], i);
    }
    body.innerHTML = out;
  }

  function tdBind() {
    var b1 = $('btnTransitCbus'), b2 = $('btnTransitSub');
    if (b1) { b1.addEventListener('click', openTransitDetail); }
    if (b2) { b2.addEventListener('click', openTransitDetail); }
    var back = $('tdBack');
    if (back) { back.addEventListener('click', transitBack); }
    var body = $('tdBody');
    if (body) {
      body.addEventListener('click', function (ev) {
        var t = ev && ev.target;
        while (t && t !== body) {
          if (t.getAttribute) {
            var v = t.getAttribute('data-td');
            if (v !== null && v !== '' && v !== undefined) {
              var i = parseInt(v, 10);
              TD_ST.open = (TD_ST.open === i) ? -1 : i;
              tdPaint();
              return;
            }
          }
          t = t.parentNode;
        }
      });
    }
  }

  /* 비교 결과 목록의 줄을 누를 때 — 그 수단 상세를 새 화면으로 연다 */
  function pickMode(k) {
    if (!k) { return; }
    openModeDetail(k);
  }

  /* 택시·시내버스·지하철 요금 직접 수정 (0이면 거리로 자동 계산) */
  function bindLocalFares() {
    var pairs = [['tTaxi', 'taxiFix'], ['tCbus', 'cbusFix'], ['tSub', 'subFix']];
    for (var i = 0; i < pairs.length; i++) {
      (function (id, key) {
        var el = $(id);
        if (!el) { return; }
        el.addEventListener('input', function () {
          var v = parseFloat(el.value);
          S.trip[key] = (isFinite(v) && v > 0) ? v : 0;
          render();
          pushUrl();
        });
      })(pairs[i][0], pairs[i][1]);
    }
  }

  /* ---------- 지도 화면 UI (접힘·칩·큰 버튼) ---------- */
  var ROUTE_OPEN = false;

  function routeSummary() {
    if (GEO.from && GEO.to) {
      var names = [GEO.from.name], i;
      for (i = 0; i < GEO_VIAS.length; i++) { if (GEO_VIAS[i]) { names.push(GEO_VIAS[i].name); } }
      names.push(GEO.to.name);
      return names.join(' → ');
    }
    if (GEO_LBL.from && GEO_LBL.to) { return GEO_LBL.from + ' → ' + GEO_LBL.to; }
    if (GEO.from) { return GEO.from.name + ' → 도착지?'; }
    return '';
  }

  /* 어디로 히어로 — 출발지·도착지 두 줄에 지금 고른 곳을 적는다 */
  function placeLabelOf(w) {
    var g = (w === 'from') ? GEO.from : GEO.to;
    if (g && g.name) { return String(g.name); }
    var lbl = (w === 'from') ? GEO_LBL.from : GEO_LBL.to;
    return lbl ? String(lbl) : '';
  }
  function syncRouteHero() {
    /* 줄 자체가 입력칸이다 — 값은 syncGeoInputs가 채운다 */
    syncGeoInputs();
  }

  function syncRouteUI() {
    var sum = routeSummary();
    var txt = $('bigSearchTxt'), btn = $('bigSearch'), chev = $('bigSearchChev');
    if (txt) {
      if (sum) {
        /* 출발 / → 도착을 두 줄로 — 칸이 좁아도 어디서 어디로인지 다 보이게 */
        var ix = sum.indexOf(' → ');
        if (ix > 0) {
          txt.innerHTML = '<span class="bs-l">' + escHtml(sum.slice(0, ix)) + '</span><span class="bs-l">→ ' + escHtml(sum.slice(ix + 3)) + '</span>';
        } else {
          txt.textContent = sum;
        }
      } else {
        txt.textContent = '어디서 어디로 갈까요?';
      }
    }
    if (btn) {
      btn.className = 'bigsearch' + (sum ? '' : ' is-ph');
      btn.setAttribute('aria-expanded', ROUTE_OPEN ? 'true' : 'false');
    }
    if (chev) { chev.className = 'bigsearch-chev' + (ROUTE_OPEN ? ' is-up' : ''); }
    var cr = $('chipRound');
    if (cr) {
      cr.textContent = S.trip.round ? '↔ 왕복' : '→ 편도';
      cr.className = 'chip' + (S.trip.round ? ' is-on' : '');
      cr.setAttribute('aria-pressed', S.trip.round ? 'true' : 'false');
    }
    var cp = $('chipPeople');
    if (cp) {
      cp.textContent = '인원 ' + S.trip.people + '명';
      cp.className = 'chip' + (S.trip.people > 1 ? ' is-on' : '');
      var pl = $('peopleList');
      cp.setAttribute('aria-expanded', (pl && !pl.hidden) ? 'true' : 'false');
      cp.setAttribute('aria-label', '인원 ' + S.trip.people + '명, 누르면 1~9명 목록');
      cp.title = '누르면 1~9명에서 고르기';
    }
    var cv = $('chipVia');
    if (cv) {
      cv.textContent = VIA_OPEN ? '경유지 사용 중' : '+ 경유지';
      cv.className = 'chip' + (VIA_OPEN ? ' is-on' : '');
      cv.setAttribute('aria-pressed', VIA_OPEN ? 'true' : 'false');
      cv.setAttribute('aria-label', VIA_OPEN ? '경유지 사용 중, 누르면 경유지 빼기' : '경유지 추가');
    }
    /* 상세 설정 칩(톨비·평일 요금·문 앞까지)은 화면에서 뺐다 */
    syncRangeChip();
    syncPeopleUI();
    syncSortLabel();
    syncRouteHero();
  }

  /* 상단에 작게 — 근거리/장거리와 거리·예상 시간
     S.trip.km은 언제나 '편도' 기준이다. 왕복을 고르면 표시에서만 두 배로 보여 준다.
     (금액과 소요 시간은 calcTrip이 이미 왕복을 곱해 계산하므로 여기서는 계산을 건드리지 않는다) */
  function syncRangeChip() {
    var el = $('rangeChip');
    if (!el) { return; }
    var band = tripBand(S.trip.km);
    var round = !!S.trip.round;
    var one = Math.max(0, Math.round(toNum(S.trip.km, 0)));
    var mins = DIST.min > 0 ? Math.round(DIST.min) : driveMinOf(S.trip.km);
    if (round) { mins = mins * 2; }
    el.innerHTML = BAND_NAME[band] + ' · ' + (round ? '왕복' : '편도') +
      ' 약 <b>' + comma(round ? one * 2 : one) + 'km</b> · ' + timeText(mins);
    el.className = 'rangebar' + (band === 'long' ? ' is-far' : '');
    el.hidden = false;
    /* 이동 조건의 거리 입력칸은 편도 기준이므로, 왕복일 때 왕복 총거리를 라벨에 같이 적는다 */
    var lb = $('tKmLabel');
    if (lb) { lb.textContent = '편도 거리' + (round ? ' (왕복 총 ' + comma(one * 2) + 'km)' : ''); }
  }

  /* 예전 '펼침 패널'은 없앴다 — 히어로의 줄이 곧 검색칸이다 (2026-12-03).
     남은 호출은 '검색을 닫아라' 정도의 뜻으로만 쓴다. */
  function setRouteOpen(v) {
    ROUTE_OPEN = !!v;
    if (!ROUTE_OPEN) { closeAllAc(); }
    syncRouteUI();
  }

  function toggleRoute() {
    if (ROUTE_OPEN) { setRouteOpen(false); return; }
    var inp = $('geoFrom');
    if (inp && inp.focus) { try { inp.focus(); } catch (e) {} geoBeginEdit('from'); }
  }

  function bindChips() {
    var r = $('chipRound');
    if (r) {
      r.addEventListener('click', function () {
        S.trip.round = !S.trip.round;
        writeInputs(); render(); pushUrl();
      });
    }
    var p = $('chipPeople');
    if (p) {
      /* 한 번 누르면 1~9명 목록이 바로 내려온다. 고르면 setPeople이 목록을 닫고 계산을 다시 그린다. */
      p.addEventListener('click', function (ev) {
        if (ev && ev.preventDefault) { ev.preventDefault(); }
        peopleOpen('peopleList');
        syncRouteUI();
      });
      /* 목록 밖을 누르면 접는다 */
      document.addEventListener('click', function (ev) {
        var list = $('peopleList');
        if (!list || list.hidden) { return; }
        var t = ev.target;
        while (t && t !== document) {
          if (t === list || t === p || (t.getAttribute && t.getAttribute('data-people'))) { return; }
          t = t.parentNode;
        }
        peopleOpen('peopleList', false);
        syncRouteUI();
      });
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') { peopleOpen('peopleList', false); syncRouteUI(); }
      });
    }
    var v = $('chipVia');
    if (v) {
      v.addEventListener('click', function () {
        if (VIA_OPEN) {
          /* 경유지 사용 중에 다시 누르면 해제 (같은 칩으로 끄기) */
          removeStop();
        } else {
          setRouteOpen(true);
          addStop();
        }
        syncRouteUI();
      });
    }
    /* 상세 설정 칩(출발 시간·톨비·평일 요금·문 앞까지)은 화면에서 뺐다. 값은 resetOptionChips()가 기본으로 고정한다. */
    /* 히어로의 출발지·도착지 줄 클릭은 bindGeo에서 칸별로 연결한다 */
    /* 추천 카드 — 그 수단의 상세 화면으로 바로 */
    var rc = $('recoCheap');
    if (rc) { rc.addEventListener('click', function () { if (RECO.cheap) { openModeDetail(RECO.cheap); } }); }
    var rf = $('recoFast');
    if (rf) { rf.addEventListener('click', function () { if (RECO.fast) { openModeDetail(RECO.fast); } }); }
    var rcar = $('recoCarCard');
    if (rcar) { rcar.addEventListener('click', function () { if (RECO.car) { openModeDetail(RECO.car); } }); }
    var bs = $('bigSearch');
    if (bs) { bs.addEventListener('click', toggleRoute); }
    var bc = $('btnBigCalc');
    if (bc) { bc.addEventListener('click', function () { goResults(); }); }
  }

  /* 사라진 상세 설정 칩이 남긴 값 — 계산이 평균값에서 벗어나지 않게 기본으로 되돌린다 */
  function resetOptionChips() {
    S.trip.tollFree = false;
    S.trip.depTime = 'normal';
    S.trip.door = false;
    var wk = false;
    try {
      var t = new Date();
      var ds = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
      wk = (t.getDay() === 0 || t.getDay() === 6) || (typeof CAL_HOL !== 'undefined' && CAL_HOL && !!CAL_HOL[ds]);
    } catch (e) { wk = false; }
    S.trip.dayType = wk ? 'weekend' : 'weekday';
  }

  /* ---------- 지도 조작 ---------- */
  function mapZoom(d) {
    if (!activeMapReady()) { toast('지도를 불러오지 못했어요'); return; }
    if (provider() === 'naver') {
      NK.map.setZoom(clampNum(NK.map.getZoom() - d, 1, 21));
      return;
    }
    K.map.setLevel(clampNum(K.map.getLevel() + d, 1, 14));
  }

  function mapLocate() {
    var nav = (typeof navigator !== 'undefined') ? navigator : null;
    if (!nav || !nav.geolocation) { toast('이 브라우저에서는 위치를 쓸 수 없어요'); return; }
    try {
      nav.geolocation.getCurrentPosition(function (p) {
        if (!activeMapReady()) { return; }
        if (provider() === 'naver') {
          NK.map.setCenter(new naver.maps.LatLng(p.coords.latitude, p.coords.longitude));
          NK.map.setZoom(naverZoomFromLevel(7));
        } else {
          K.map.setCenter(new kakao.maps.LatLng(p.coords.latitude, p.coords.longitude));
          K.map.setLevel(7);
        }
        toast('현재 위치로 옮겼어요');
      }, function () { toast('위치를 가져오지 못했어요'); }, { timeout: 6000 });
    } catch (e) { toast('위치를 가져오지 못했어요'); }
  }

  function mapReset() {
    if (!activeMapReady()) { toast('지도를 불러오지 못했어요'); return; }
    if (GEO.from || GEO.to) { paintGeo(true); }
    else {
      VIEW.bounds = null;
      VIEW.center = { lat: MAP_HOME.lat, lng: MAP_HOME.lng };
      VIEW.level = 6;
      if (provider() === 'naver') {
        NK.map.setCenter(new naver.maps.LatLng(MAP_HOME.lat, MAP_HOME.lng));
        NK.map.setZoom(naverZoomFromLevel(6));
      } else {
        K.map.setCenter(new kakao.maps.LatLng(MAP_HOME.lat, MAP_HOME.lng));
        K.map.setLevel(6);
      }
    }
    toast('지도 위치를 맞췄어요');
  }

  var MAP_PAN = true;
  /* 기본은 지도 움직임 — 한 손가락으로 끌고 두 손가락으로 확대·축소한다.
     고정하고 싶을 때만 setMapPan(false). 두 지도 모두 같게. */
  function applyPanMode() {
    var box = document.querySelector('.mapscreen');
    if (box) { box.className = 'mapscreen' + (MAP_PAN ? ' pan-on' : '') + (ROUTE_OPEN ? ' is-route' : ''); }
    var btn = $('btnMapPan');
    if (btn) {
      btn.className = 'mbtn' + (MAP_PAN ? ' is-on' : '');
      btn.setAttribute('aria-pressed', MAP_PAN ? 'true' : 'false');
    }
    if (K && K.map) {
      if (K.map.setDraggable) { K.map.setDraggable(MAP_PAN); }
      if (K.map.setZoomable) { K.map.setZoomable(MAP_PAN); }
    }
    if (NK && NK.map && NK.map.setOptions) {
      /* 네이버도 고정 상태에서는 한 손가락 끌기·핀치를 막아 페이지가 스크롤되게 */
      NK.map.setOptions({
        draggable: MAP_PAN, pinchZoom: MAP_PAN, scrollWheel: false,
        disableDoubleClickZoom: !MAP_PAN, keyboardShortcuts: false
      });
    }
  }

  function setMapPan(on) {
    MAP_PAN = !!on;
    applyPanMode();
  }

  function bindMapCtl() {
    var zin = $('btnZoomIn'), zout = $('btnZoomOut'), loc = $('btnLocate'), rst = $('btnMapReset');
    if (zin) { zin.addEventListener('click', function () { mapZoom(-1); }); }
    if (zout) { zout.addEventListener('click', function () { mapZoom(1); }); }
    if (loc) { loc.addEventListener('click', mapLocate); }
    if (rst) { rst.addEventListener('click', mapReset); }
    var pan = $('btnMapPan');
    if (pan) {
      pan.addEventListener('click', function () {
        setMapPan(!MAP_PAN);
        if (MAP_PAN) { toast('지도를 움직일 수 있어요 · 다시 누르면 고정'); }
      });
    }
    var mok = $('mapOptKakao'), mnv = $('mapOptNaver');
    if (mok) { mok.addEventListener('click', function () { setProvider('kakao'); }); }
    if (mnv) { mnv.addEventListener('click', function () { setProvider('naver'); }); }
  }

  /* ---------- rendering ---------- */
  function heroNum(n) {
    var m = n / 10000;
    if (m >= 1000) { return comma(m); }
    return (Math.round(m * 10) / 10).toFixed(1);
  }

  function renderHero(trip) {
    /* 추천은 그 구간에서 실제로 타는 수단(core)에서만 고른다 — 접힌 장거리/시내 수단은 뺀다 */
    var pool = trip.core || trip.options;
    var cheap = pool[0], fast = pool[0], car = pool[0];
    for (var i = 1; i < pool.length; i++) {
      var o = pool[i];
      if (o.cost < cheap.cost) { cheap = o; }
      if (o.time < fast.time) { fast = o; }
    }
    for (var j = 0; j < trip.options.length; j++) {
      if (trip.options[j].key === 'car') { car = trip.options[j]; }
    }

    if (cheap.cost >= 10000) {
      rollNum($('heroOpt'), heroNum(cheap.cost));
      $('heroUnit').textContent = '만원';
    } else {
      rollNum($('heroOpt'), comma(cheap.cost));
      $('heroUnit').textContent = '원';
    }
    $('heroTag').textContent = trip.people + '명 ' + (trip.round ? '왕복' : '편도') + ' · ' + comma(trip.dist) + 'km';
    $('heroSub').innerHTML = srcBadgeOf(cheap.key, cheap) + ' ' + kIco(cheap.key) + escHtml(cheap.name) + ' · ' + trip.people + '명 ' +
      (trip.round ? '왕복' : '편도') + (trip.people > 1 ? ' · 1인 ' + manText1(cheap.perPerson) : '');
    $('heroCheap').innerHTML = kIco(cheap.key) + escHtml(cheap.name) + ' ' + manText1(cheap.cost);
    $('heroFast').innerHTML = kIco(fast.key) + escHtml(fast.name) + ' ' + timeText(fast.time);
    /* 내 차가 가장 저렴할 때는 같은 값이 두 번 보이지 않도록 다음 후보(KTX→버스→항공)를 보여준다 */
    var alt = car;
    if (cheap.key === 'car') {
      var order = ['ev', 'taxi', 'cbus', 'sub', 'ktx', 'srt', 'bus', 'air'];
      for (var k = 0; k < order.length; k++) {
        for (var m = 0; m < pool.length; m++) {
          if (pool[m].key === order[k]) { alt = pool[m]; break; }
        }
        if (alt !== car) { break; }
      }
    }
    $('heroAltK').textContent = (alt.key === 'car') ? '내 차' : alt.name;
    $('heroCar').innerHTML = kIco(alt.key) + manText1(alt.cost);
    /* 왕복이면 칩에는 어느 수단의 금액인지 이름을 같이 적는다 — '왕복이면 43.5만원'만으로는
       어떤 수단인지 알 수 없다. 편도를 골랐으면 '고속버스 왕복', 왕복을 골랐으면 'KTX 1인'. */
    if ($('heroPerK')) {
      $('heroPerK').textContent = trip.round
        ? (cheap.name + (trip.people > 1 ? ' 1인' : ' 총액'))
        : (cheap.name + ' 왕복');
    }
    $('heroPer').textContent = manText1(trip.round ? cheap.perPerson : cheap.cost * 2);
    if ($('goCheapAmt')) {
      $('goCheapAmt').textContent = trip.people > 1
        ? ('전체 ' + manText1(cheap.cost) + ' (1인 ' + manText1(cheap.perPerson) + ')')
        : manText1(cheap.cost);
    }
    /* 통행료(톨비)를 접힌 카드에서도 보이게 */
    var tollEl = $('goCheapToll');
    if (tollEl) {
      var carOpt = null, ci;
      for (ci = 0; ci < trip.options.length; ci++) { if (trip.options[ci].key === 'car') { carOpt = trip.options[ci]; break; } }
      var tollV = (carOpt && carOpt.parts) ? toNum(carOpt.parts.toll, 0) : 0;
      var fuelV = (carOpt && carOpt.parts) ? toNum(carOpt.parts.fuel, 0) : 0;
      if (S.trip && S.trip.tollFree) {
        tollEl.innerHTML = '무료도로 기준 · 톨비 <b>0원</b>';
        tollEl.hidden = false;
      } else if (tollV > 0) {
        tollEl.innerHTML = '톨비 <b>' + escHtml(comma(Math.round(tollV)) + '원') + '</b>' +
          (fuelV > 0 ? (' · 기름값 ' + escHtml(comma(Math.round(fuelV)) + '원')) : '');
        tollEl.hidden = false;
      } else {
        tollEl.innerHTML = '';
        tollEl.hidden = true;
      }
    }
    if ($('breakEven')) { $('breakEven').textContent = breakEvenText(trip); }
  }

  /* ---------- 요금 출처 배지 — 실시간 조회 · 공식 요금 기준 · 평균 예상 요금 ----------
     카드의 금액이 어디서 왔는지 한눈에 알 수 있게 붙인다(2026-12-03 지인 피드백).
     실시간 조회는 카카오내비 예상 택시요금이 실제로 들어온 카드에만 붙인다. */
  var SRC_LABEL = { live: '실시간 조회', official: '공식 요금 기준', avg: '평균 예상 요금', custom: '직접 입력' };
  function priceSrcOf(k, o) {
    if (k === 'taxi') {
      if (toNum(S.trip.taxiFix, 0) > 0) { return 'custom'; }
      return (o && o.liveOn) ? 'live' : 'avg';
    }
    /* 내 차·전기차는 카카오내비 실시간 톨비가 들어가도 유류비·전비는 평균 계산이라 늘 예상 */
    if (k === 'car' || k === 'ev' || k === 'air') { return 'avg'; }
    if (k === 'cbus') { return toNum(S.trip.cbusFix, 0) > 0 ? 'custom' : ((o && o.live) ? 'live' : 'official'); }
    if (k === 'sub') { return toNum(S.trip.subFix, 0) > 0 ? 'custom' : ((o && o.live) ? 'live' : 'official'); }
    return fareSrcNow(k) === 'official' ? 'official' : (fareSrcNow(k) === 'custom' ? 'custom' : 'avg');
  }
  /* 공시 요금표(프리셋 구간)와 지금 요금이 같은지 — 저장·링크로 들어온 값도 이 기준으로 판정한다 */
  function fareSrcNow(mode) {
    if (FARE_SRC[mode] === 'custom') { return 'custom'; }
    var cor = knownRouteFares(S.trip.km);
    var v = (mode === 'ktx') ? S.trip.ktx : (mode === 'srt' ? S.trip.srt : S.trip.bus);
    if (cor && isNum(cor[mode]) && Math.abs(toNum(v, 0) - cor[mode]) < 1) { return 'official'; }
    return 'est';
  }
  /* 요금 기준 줄에 쓰는 짧은 말 — '공시 요금' · '직접 넣은 요금' · '평균값' */
  function fareSrcLabel(mode) {
    var s = fareSrcNow(mode);
    return s === 'official' ? '공시 요금' : (s === 'custom' ? '직접 넣은 요금' : '평균값');
  }
  function srcDescOf(k, o) {
    var s = priceSrcOf(k, o);
    if (s === 'custom') { return '직접 넣은 요금이에요'; }
    if (s === 'live') {
      if (k === 'cbus' || k === 'sub') { return 'ODsay 실제 대중교통 노선 조회 요금 · 환승 포함'; }
      return '카카오내비 실시간 예상 요금 · 실제 통행료 기준';
    }
    if (k === 'ktx') { return s === 'official' ? '한국철도공사 공시 요금 기준 · 등급·할인은 평균' : '공시 구간이 아니라 거리 기준 평균 운임으로 계산'; }
    if (k === 'srt') { return s === 'official' ? 'KTX 통합운임 공시 요금 기준 · 등급·할인은 평균' : '공시 구간이 아니라 거리 기준 평균 운임으로 계산'; }
    if (k === 'bus') { return s === 'official' ? '고속버스 공시 요금 기준 · 등급 배율은 평균' : '공시 구간이 아니라 거리 기준 평균 운임으로 계산'; }
    if (k === 'cbus') { return '지자체 고시 교통카드 요금 기준'; }
    if (k === 'sub') { return '도시철도 고시 운임 기준'; }
    if (k === 'car') { return '평균 연비·주유소 평균 유가 기반 예상'; }
    if (k === 'ev') { return '평균 전비·충전 단가 기반 예상'; }
    if (k === 'air') { return '구간 평균 운임으로 계산한 예상'; }
    return '평균값으로 계산한 예상 요금';
  }
  function srcBadgeOf(k, o) {
    var s = priceSrcOf(k, o);
    return '<span class="srcb srcb-' + s + '" title="' + escHtml(srcDescOf(k, o)) + '">' + SRC_LABEL[s] + '</span>';
  }
  function fillSrcBadge(id, k, o) {
    var e = $(id);
    if (!e) { return; }
    var s = priceSrcOf(k, o);
    e.className = 'srcb srcb-' + s;
    e.textContent = SRC_LABEL[s];
    e.title = srcDescOf(k, o);
    e.setAttribute('aria-label', SRC_LABEL[s] + ' · ' + srcDescOf(k, o));
  }

  /* ---------- 어디로: 추천 이동 방법 3장 — 지금 조건으로 계산한 값을 그대로 보여 준다 ---------- */
  var RECO = { cheap: '', fast: '', car: '' };
  function recoMoney(n) { return comma(Math.max(0, Math.round(toNum(n, 0)))) + '원'; }
  function renderReco(trip) {
    if (!trip || !trip.options || !trip.options.length) { return; }
    var pool = trip.core || trip.options;
    var cheap = null, fast = null, car = null, i, o;
    for (i = 0; i < pool.length; i++) {
      o = pool[i];
      if (!cheap || o.cost < cheap.cost) { cheap = o; }
      if (!fast || o.time < fast.time) { fast = o; }
      if (o.key === 'car') { car = o; }
    }
    if (!cheap || !fast) { return; }
    RECO.cheap = cheap.key;
    RECO.fast = fast.key;
    RECO.car = car ? car.key : '';
    var basis = $('recoBasis');
    if (basis) {
      basis.textContent = trip.people + '명 ' + (trip.round ? '왕복' : '편도') + ' · ' + comma(trip.dist) + 'km';
    }

    setTxt('recoCheapBig', recoMoney(cheap.cost));
    fillSrcBadge('recoCheapSrc', cheap.key, cheap);
    var csub = cheap.name + ' · 예상 ' + timeText(cheap.time);
    if (trip.people > 1) { csub += ' · 1인 ' + manText1(cheap.perPerson); }
    setTxt('recoCheapSub', csub);

    setTxt('recoFastBig', timeText(fast.time));
    fillSrcBadge('recoFastSrc', fast.key, fast);
    setTxt('recoFastSub', fast.name + ' · 약 ' + recoMoney(fast.cost));

    var carCard = $('recoCarCard');
    if (carCard) { carCard.hidden = !car; }
    if (car) {
      var fuel = toNum(car.parts && car.parts.fuel, 0);
      var toll = toNum(car.parts && car.parts.toll, 0);
      fillSrcBadge('recoCarSrc', 'car', car);
      setTxt('recoCarBig', '약 ' + recoMoney(car.cost));
      setTxt('recoCarSub', '기름값 ' + recoMoney(fuel) + (toll > 0 ? ' + 톨비 ' + recoMoney(toll) : '') +
        ' · ' + comma(trip.dist) + 'km');
    }
  }

  /* 몇 명부터 차(전기차)가 대중교통보다 싼지 — 1인당 요금과 차 총액 비교 */
  function breakEvenText(trip) {
    var pool = trip.core || trip.options;
    var veh = null, transit = null, i, o;
    for (i = 0; i < pool.length; i++) {
      o = pool[i];
      if ((o.key === 'car' || o.key === 'ev') && (!veh || o.cost < veh.cost)) { veh = o; }
      if (o.key !== 'car' && o.key !== 'ev' && o.key !== 'taxi' && o.perPerson > 0 && (!transit || o.perPerson < transit.perPerson)) { transit = o; }
    }
    if (!veh || !transit) { return ''; }
    var need = Math.ceil(veh.cost / transit.perPerson);
    var carWinsNow = trip.people * transit.perPerson >= veh.cost;
    var head = carWinsNow
      ? '지금 ' + trip.people + '명은 ' + veh.name + '가 더 싸요'
      : '지금 ' + trip.people + '명은 ' + transit.name + '가 더 저렴해요';
    var tail;
    if (need <= 1) { tail = veh.name + '가 적은 인원에서도 유리해요'; }
    else if (need > 8) { tail = '인원이 몇 명이어도 ' + transit.name + '가 유리해요'; }
    else if (need <= trip.people) { tail = '지금 인원이면 ' + veh.name + '가 유리해요'; }
    else { tail = need + '명부터는 ' + veh.name + '가 싸요'; }
    return head + ' · ' + tail;
  }

  /* 문 앞까지(대기·접근)를 켰을 때 카드 부제에 붙는 배지 */
  function doorBadge(o, cls) {
    if (!o || !o.doorOne) { return ''; }
    return '<span class="' + (cls || 'tr-door') + '" title="문 앞에서 문 앞까지 — 접근·대기 시간 포함">문 앞 +' + o.doorOne + '분</span>';
  }
  /* 상세 패널 시간 줄 앞에 붙는 "문 앞 +40분 · " */
  function doorLead(o) {
    return (o && o.doorOne) ? ('문 앞 +' + o.doorOne + '분 · ') : '';
  }

  /* 비교 목록 — 그 구간에서 실제로 타는 수단을 먼저 보이고,
     단거리의 장거리 수단·장거리의 시내 수단은 맨 아래 접이식 바 안으로 접어 둔다 */
  var BAR_OPEN = false;
  var BAR_BAND = '';
  function barTextOf(band, n) {
    var what = (band === 'long') ? '단거리·시내 수단' : '장거리 수단';
    return BAR_OPEN ? (what + ' 접어 두기') : (what + ' ' + n + '개 접힘 · 눌러서 보기');
  }

  /* 수단 카드·막대에 붙는 짧은 상태 문구 */
  function modeState(o) {
    if (o.key === 'car') { return fuelName(); }
    if (o.key === 'ev') { return evSpeedName(); }
    if (o.key === 'taxi') { return (o.regionName || '부산') + (o.night ? ' · 심야' : ' · 주간') + (o.outOn ? ' · 시외' : ''); }
    if (o.key === 'cbus') { return (o.regionName || '부산') + ' 버스'; }
    if (o.key === 'sub') { return (o.zoneName || '') + ' 도시철도'; }
    if (o.key === 'srt') { return gradeName('srt') + ' · 수서 출발'; }
    return gradeName(o.key);
  }

  function renderTrip(trip) {
    var sum = $('tripSumText');
    var arr = trip.options.slice();
    /* 1인당 = 총액 ÷ 인원수 (calcTrip이 만든 perPerson을 그대로 쓴다) */
    if (SORT.by === 'fast') {
      arr.sort(function (a, b) { return (a.time - b.time) || (a.cost - b.cost); });
    } else if (SORT.by === 'per') {
      arr.sort(function (a, b) { return (a.perPerson - b.perPerson) || (a.cost - b.cost); });
    } else {
      arr.sort(function (a, b) { return (a.cost - b.cost) || (a.time - b.time); });
    }
    var minPer = null;
    var coreArr = [], foldArr = [], q;
    for (q = 0; q < arr.length; q++) {
      if (arr[q].folded) { foldArr.push(arr[q]); continue; }
      coreArr.push(arr[q]);
      if (minPer === null || arr[q].perPerson < minPer.perPerson) { minPer = arr[q]; }
    }
    /* 거리 묶음(시내/중거리/장거리)이 바뀌면 접힘은 다시 닫아 둔다 */
    if (BAR_BAND !== trip.band) { BAR_BAND = trip.band; BAR_OPEN = false; }
    var html = '', i;
    for (i = 0; i < coreArr.length; i++) {
      html += tripRowHtml(coreArr[i], trip, '', minPer);
    }
    if (foldArr.length) {
      html += '<button class="barmore" type="button" id="btnBarMore" data-more="1" aria-expanded="' +
        (BAR_OPEN ? 'true' : 'false') + '">' + barTextOf(trip.band, foldArr.length) + '</button>';
      for (i = 0; i < foldArr.length; i++) {
        html += tripRowHtml(foldArr[i], trip, ' is-fold', minPer);
      }
    }
    /* 실제 노선(ODsay)에 지하철이 닿는 경로가 하나도 없으면 41분 같은 거리 추정 대신 안내를 남긴다 */
    if (trip.subNone) {
      var st = MODE_TILE.sub || MODE_TILE.car;
      var sbHint = (trip.subNone.busMin > 0)
        ? ('버스 최단 ' + timeText(trip.subNone.busMin * trip.trips))
        : '버스 경로도 없어요';
      html += '<div class="trow is-none mode-sub" role="note" aria-label="지하철 경로 없음">' +
        '<div class="tr-main">' +
        '<span class="tr-ic" style="--tile-bg:' + st.bg + ';--tile-fg:' + st.fg + '" aria-hidden="true">' + kIco('sub') + '</span>' +
        '<div class="tr-body">' +
        '<span class="tr-name">지하철<span class="tr-badges"><span class="srcb srcb-live">실시간 조회</span></span></span>' +
        '<span class="tr-sub"><b>경로 없음</b><i class="dot" aria-hidden="true"></i>' +
        '<span class="tr-grade">' + escHtml(sbHint) + '</span></span>' +
        '</div>' +
        '<div class="tr-right"><span class="tr-cost">—</span></div>' +
        '</div>' +
        '</div>';
    }
    var bars = $('tripBars');
    if (bars) {
      bars.className = 'trip-bars' + (BAR_OPEN ? ' is-open' : '');
      bars.innerHTML = html;
    }

    /* 비교 목록 한 줄 — 접힌 묶음은 is-fold를 붙여 두고 바를 누를 때 보인다 */
    function tripRowHtml(o, trip, foldCls, minPer) {
      /* 맨 앞에 요금 출처 배지 — 줄마다 같은 자리에 붙어 서로 비교되게 */
      var badges = srcBadgeOf(o.key, o);
      if (SORT.by === 'per') {
        if (minPer && o.key === minPer.key) { badges += '<span class="tbadge money">최저 1인</span>'; }
      } else if (o.isCheapest) {
        badges += '<span class="tbadge money">최저가</span>';
      }
      if (o.isFastest) { badges += '<span class="tbadge time">최단 시간</span>'; }
      if (o.key === 'taxi' && o.outOn) { badges += '<span class="tbadge">시외할증 ' + Math.round(o.outRate) + '%</span>'; }
      else if (o.key === 'taxi' && trip.range === 'far') { badges += '<span class="tbadge">참고용·시외할증 별도</span>'; }
      var state = cardGrade(o.key, o);
      var tile = MODE_TILE[o.key] || MODE_TILE.car;
      var extra = '';
      if (o.key === 'taxi' && o.taxis > 1) { extra = ' · 택시 ' + o.taxis + '대'; }
      if (o.key === 'cbus' && o.transfer && !o.live) { extra = ' · 환승 1회'; }
      var act = modeActionOf(o.key);
      return '<div class="trow' + (foldCls || '') + ' mode-' + o.key + (o.isCheapest ? ' is-best' : '') + (o.isFastest && !o.isCheapest ? ' is-fast' : '') + '"' +
        ' data-pick="' + o.key + '" role="button" tabindex="0" aria-label="' + escHtml(o.name) + ' 상세 보기">' +
        '<div class="tr-main">' +
        '<span class="tr-ic" style="--tile-bg:' + tile.bg + ';--tile-fg:' + tile.fg + '" aria-hidden="true">' + kIco(o.key) + '</span>' +
        '<div class="tr-body">' +
        '<span class="tr-name">' + escHtml(o.name) + '<span class="tr-badges">' + badges + '</span></span>' +
        '<span class="tr-sub"><b>' + timeText(o.time) + '</b>' + doorBadge(o) + '<i class="dot" aria-hidden="true"></i>' +
        '<span class="tr-grade">' + escHtml(state) + '</span><i class="dot" aria-hidden="true"></i>' +
        '<span class="tr-when">' + (trip.round ? '왕복' : '편도') + extra + '</span></span>' +
        '</div>' +
        '<div class="tr-right"><span class="tr-cost">' + manText1(o.cost) + '</span>' +
        (trip.people > 1 ? '<span class="tr-per">1인 ' + manText1(o.perPerson) + '</span>' : '') +
        (act ? (act.multi ? '<button type="button" class="tr-book" data-modepick="' + o.key + '">' + escHtml(act.label) + '</button>' : '<a class="tr-book" href="' + escHtml(act.url) + '" target="_blank" rel="noopener" data-bookgo="' + o.key + '">' + escHtml(act.label) + '</a>') : '') +
        '</div>' +
        '</div>' +
        '<div class="tr-bar"><i class="bar-fill" style="width:' + Math.max(4, Math.round(o.barPct)) + '%"></i></div>' +
        '</div>';
    }

    sum.innerHTML = '<b>' + trip.people + '명 ' + (trip.round ? '왕복' : '편도') + ' · ' + comma(trip.dist) + 'km</b> 기준 — ' +
      '가장 저렴한 건 <b>' + trip.cheapestName + '</b>(' + manText1(trip.cheapestCost) + '), ' +
      '가장 빠른 건 <b>' + trip.fastestName + '</b>(' + timeText(trip.fastestTime) + ')';

    var toll = trip.options[0].parts.toll;
    $('hToll').innerHTML = (trip.round ? '왕복' : '편도') + ' 톨비 <b>' + manText1(toll) + '</b>' +
      ' (1종 승용, 편도 ' + comma(S.trip.toll) + '원)';

    var bandNote = (trip.band === 'short')
      ? '15km 이내 시내 구간이라 내 차·전기차·택시·시내버스·지하철로 비교했어요. KTX·SRT·고속버스·항공은 목록 맨 아래에 접어 뒀어요.'
      : ((trip.band === 'long')
        ? ('100km 이상 장거리라 내 차·전기차·택시·KTX·SRT·고속버스' + (trip.airAvailable ? '·항공' : '') +
          '으로 비교했어요. 시내버스·지하철은 목록 맨 아래에 접어 뒀어요.' +
          (trip.airAvailable ? '' : ' 300km 미만이라 항공편은 뺐어요.'))
        : '중거리(15~100km) 구간이라 접힘 없이 탈 수 있는 수단을 보여 줘요.');
    $('tripNote').textContent = bandNote +
      ' 고속도로를 타는 것으로 보고 거리만큼 톨비를 넣었어요(무료 도로로 가면 톨비를 직접 고칠 수 있어요).' +
      (trip.door ? ' 문 앞까지 이동·대기 시간도 소요 시간에 넣었어요.' : '') +
      ' 감가상각·보험·정비는 빼고 순수 이동비만 비교합니다.';
    $('hAir').textContent = trip.km >= 300
      ? '지금 설정은 항공 요금 ' + comma(fareOf('air')) + '원으로 계산해요. 0원이면 비교에서 빠집니다.'
      : '300km 미만 구간은 항공이 빠져요. 직접 넣으면 다시 포함됩니다.';
    if ($('hEv')) {
      $('hEv').textContent = (trip.round ? '왕복 ' : '편도 ') + comma(trip.dist) + 'km ÷ ' + S.trip.evEff + 'km/kWh × ' + comma(S.trip.evUnit) + '원';
    }
    var setSrc = function (id, isCustom) {
      var el = $(id);
      if (!el) { return; }
      el.textContent = isCustom ? '직접 수정' : '기본값';
      el.style.background = isCustom ? '#fef3c7' : 'var(--bg2)';
      el.style.color = isCustom ? '#92400e' : 'var(--ink2)';
    };
    setSrc('srcEff', Math.abs(Number(S.trip.eff) - AVERAGE.eff) > 0.01);
    setSrc('srcUnit', Math.round(Number(S.trip.unit)) !== (FUEL_PRICE[S.trip.fuel] || AVERAGE.unit));
    setSrc('srcEvEff', Math.abs(Number(S.trip.evEff) - AVERAGE.evEff) > 0.01);
    setSrc('srcEvUnit', Math.round(Number(S.trip.evUnit)) !== (EV_PRICE[S.trip.evSpeed] || AVERAGE.evUnit));
  }

  /* ---------- 무료 스마트 요약 — 지금 인원의 최저가 비교 + 인원이 늘면 뒤집히는 지점 ---------- */
  var SMART_TRANSIT = {ktx: 1, srt: 1, bus: 1, air: 1, cbus: 1, sub: 1};
  var SMART_VEHICLE = {car: 1, ev: 1};
  function smartText() {
    var trip = calcTrip(buildTripInput());
    var pool = trip.core || trip.options;
    var arr = [], i, o;
    for (i = 0; i < pool.length; i++) {
      o = pool[i];
      if (o && isFinite(o.cost) && o.cost > 0) { arr.push(o); }
    }
    if (arr.length < 2) { return null; }
    arr.sort(function (a, b) { return (a.cost - b.cost) || (a.time - b.time); });
    var first = arr[0];
    /* 2위는 '다른 갈래'에서 고른다 — 내 차와 전기차끼리 비교하지 않게 */
    var second = null;
    for (i = 1; i < arr.length; i++) {
      if (!!SMART_VEHICLE[arr[i].key] !== !!SMART_VEHICLE[first.key]) { second = arr[i]; break; }
    }
    if (!second) { second = arr[1]; }
    var diff = Math.max(0, second.cost - first.cost);
    var pax = trip.people;
    /* 차(내 차·전기차 중 싼 쪽)와 대중교통 1인당 최저 — 인원이 늘면 언제 뒤집히나 */
    var veh = null, tr = null;
    for (i = 0; i < arr.length; i++) {
      o = arr[i];
      if (SMART_VEHICLE[o.key]) {
        if (!veh || o.cost < veh.cost) { veh = o; }
      } else if (SMART_TRANSIT[o.key] && o.perPerson > 0) {
        if (!tr || o.perPerson < tr.perPerson) { tr = o; }
      }
    }
    var cross = null;
    if (veh && tr) {
      for (var n = 2; n <= 9; n++) {
        if (veh.cost <= tr.perPerson * n) { cross = n; break; }
      }
    }
    var main, sub = '';
    if (diff <= 0) {
      main = '지금 <b>' + pax + '명</b> 기준 <b>' + escHtml(first.name) + '</b>와 <b>' + escHtml(second.name) + '</b>가 거의 같아요!';
    } else if (pax === 1 && cross && !SMART_VEHICLE[first.key]) {
      main = '혼자서는 <b>' + escHtml(first.name) + '</b>가 가장 싸지만, <b>' + cross + '명</b>부터는 <b>' +
        escHtml(veh.name) + '</b>가 싸져요!';
    } else {
      main = '지금 <b>' + pax + '명</b> 기준 <b>' + escHtml(first.name) + '</b>가 <b>' + escHtml(second.name) +
        '</b>보다 <b>' + manText1(diff) + '</b> 저렴해요!';
      if (cross && cross > pax && !SMART_VEHICLE[first.key]) { sub = cross + '명부터는 ' + escHtml(veh.name) + '가 더 저렴해져요'; }
    }
    return {main: main, sub: sub};
  }
  function renderSmartTip() {
    var t = smartText(), html = '';
    if (t) {
      html = '<span class="st-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M13 3 5 14h5l-1 7 8-11h-5l1-7z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></span>' +
        '<span class="st-tx">' + t.main + (t.sub ? '<span class="st-sub">' + t.sub + '</span>' : '') + '</span>';
    }
    var a = $('smartTip'), b = $('smartTip2');
    if (a) { a.innerHTML = html; }
    if (b) { b.innerHTML = html; }
  }

  function render() {
    var trip = calcTrip(buildTripInput());
    renderHero(trip);
    renderReco(trip);
    renderTrip(trip);
    renderChoose(trip);
    renderSmartTip();
    syncRouteUI();
    syncTollUI();
    syncGoCheap();
    updateMapStat();
    renderBooking();
    refreshDest(false);
    saveBandRender();
  }

  /* ---------- KTX·SRT 주요 정보 요약 (상세 패널 맨 위, 비교 목록에서도 같은 블록) ---------- */
  /* 코레일 운임표 기준일 — 요금 자동 갱신 작업이 이 한 곳을 고친다(상세 패널 '요금 기준' 줄에 쓰임) */
  var RAIL_FARE_DATE = '2026.9.1 통합운임';
  function railStationOf(place) {
    var h = railHint(place);
    if (h && h.station) { return h.station; }
    return place ? String(place.name || place.addr || '') : '';
  }
  function railSummaryOf(mode, o) {
    var fromSt = railStationOf(placeOf('from')), toSt = railStationOf(placeOf('to'));
    var route;
    if (mode === 'srt') {
      route = toSt ? ('수서역 → ' + toSt) : '도착역을 정하면 역 이름이 나와요';
    } else {
      route = (fromSt && toSt) ? (fromSt + ' → ' + toSt) : '출발·도착을 정하면 역 이름이 나와요';
    }
    return {
      route: route,
      time: o ? ('약 ' + timeText(o.time)) : '-',
      basis: gradeName(mode) + ' · ' + RAIL_FARE_DATE + ' ' + fareSrcLabel(mode) + ' · 1인 편도'
    };
  }
  function renderRailSummary(ktx, srt) {
    var k = railSummaryOf('ktx', ktx), s = railSummaryOf('srt', srt);
    setTxt('sumKtxRoute', k.route);
    setTxt('sumKtxTime', k.time);
    setTxt('sumKtxBasis', k.basis);
    setTxt('sumSrtRoute', s.route);
    setTxt('sumSrtTime', s.time);
    setTxt('sumSrtBasis', s.basis);
    /* 아래 주의 문구도 출처에 맞춘다 — 공시 요금인데 '평균값 기준'이라고 두면 서로 어긋난다 */
    setTxt('cauKtxK', fareSrcLabel('ktx') + ' 기준');
    setTxt('cauSrtK', fareSrcLabel('srt') + ' 기준');
    setTxt('cauBusK', fareSrcLabel('bus') + ' 기준');
  }

  /* 카드 순서 — 최저가(총액) · 빠른(시간) · 1인당(1인 금액), 동률이면 총액 → 시간 */
  function sortModeKeys(map) {
    var keys = ['car', 'ev', 'ktx', 'srt', 'bus', 'air', 'taxi', 'cbus', 'sub'];
    var arr = [];
    for (var i = 0; i < keys.length; i++) { if (map[keys[i]]) { arr.push(map[keys[i]]); } }
    if (SORT.by === 'fast') {
      arr.sort(function (a, b) { return (a.time - b.time) || (a.cost - b.cost); });
    } else if (SORT.by === 'per') {
      arr.sort(function (a, b) { return (a.perPerson - b.perPerson) || (a.cost - b.cost) || (a.time - b.time); });
    } else {
      arr.sort(function (a, b) { return (a.cost - b.cost) || (a.time - b.time); });
    }
    return arr;
  }

  /* ---------- 뭐 타고 갈까? 4개 선택 + 상세 패널 ---------- */
  function setTxt(id, v) { var e = $(id); if (e) { e.textContent = v; } }
  function setHtml(id, v) { var e = $(id); if (e) { e.innerHTML = v; } }
  function setLocalVal(id, v) {
    var e = $(id);
    if (!e) { return; }
    var s = String(v);
    if (e.value !== s) { e.value = s; }
  }

  /* 카드 둘째 줄에 붙는 한 단어 등급 (일반실·급속·부산 …) */
  function cardGrade(k, o) {
    if (k === 'taxi') { return (o.regionName || '부산') + (o.night ? ' · 심야' : ' · 주간') + (o.outOn ? ' · 시외' : ''); }
    if (k === 'cbus') { return o.regionName || '부산'; }
    if (k === 'sub') { return o.zoneName || '도시철도'; }
    return modeState(o);
  }

  /* 뭐타 탭 목록의 접힘 — 단거리의 장거리 수단 / 장거리의 시내 수단을 맨 아래 바 안에 둔다.
     null이면 '고른 수단이 접힌 묶음에 있으면 펼침' 자동, true/false면 사용자가 누른 값을 따른다. */
  var MODE_MORE = null, MODE_MORE_BAND = '';
  function modeFoldNames(band) { return (band === 'long') ? '단거리·시내 수단' : '장거리 수단'; }
  function syncModeFold(trip, map, keys) {
    var grid = $('modeGrid'), more = $('btnModeMore');
    var foldMap = trip.folded || {}, n = 0, i, card;
    for (i = 0; i < keys.length; i++) {
      card = $('mc_' + keys[i]);
      if (foldMap[keys[i]] && card && !card.hidden) { n++; }
    }
    var auto = (!!MODE.sel && !!foldMap[MODE.sel]);
    var open = !!n && ((MODE_MORE === null) ? auto : !!MODE_MORE);
    if (grid) { grid.className = 'mode-grid' + (open ? ' is-open' : ''); }
    if (more) {
      more.hidden = !n;
      more.setAttribute('aria-expanded', open ? 'true' : 'false');
      more.textContent = !n ? '' : (open
        ? (modeFoldNames(trip.band) + ' 접어 두기')
        : (modeFoldNames(trip.band) + ' ' + n + '개 접힘 · 눌러서 보기'));
    }
    return open;
  }

  /* 목록을 내려 보지 않아도 결론이 보이게 — 가장 싼 것 / 가장 빠른 것 2단 요약 */
  function renderChooseSummary(trip, map) {
    var basis = $('chooseBasis');
    if (basis) {
      basis.textContent = trip.people + '명 ' + (trip.round ? '왕복' : '편도') + ' · ' +
        comma(trip.dist) + 'km 기준 · 2026-12-02 평균 요금';
    }
    var sum = $('chooseSum');
    if (!sum) { return; }
    var cheap = null, fast = null, i, o;
    var pool = trip.core || trip.options;
    for (i = 0; i < pool.length; i++) {
      o = pool[i];
      if (!map[o.key]) { continue; }
      if (!cheap || o.cost < cheap.cost) { cheap = o; }
      if (!fast || o.time < fast.time) { fast = o; }
    }
    var html = '';
    if (cheap) {
      var ct = MODE_TILE[cheap.key] || MODE_TILE.car;
      html += '<div class="cs-card" style="--mode:' + ct.fg + '">' +
        '<span class="cs-k">가장 싼 것</span>' +
        '<span class="cs-v">' + escHtml(cheap.name) + '</span>' +
        '<span class="cs-n">' + manText1(cheap.cost) + '</span></div>';
    }
    if (fast) {
      var ft = MODE_TILE[fast.key] || MODE_TILE.car;
      html += '<div class="cs-card" style="--mode:' + ft.fg + '">' +
        '<span class="cs-k">가장 빠른 것</span>' +
        '<span class="cs-v">' + escHtml(fast.name) + '</span>' +
        '<span class="cs-n">' + timeText(fast.time) + '</span></div>';
    }
    sum.innerHTML = html;
  }

  function renderChoose(trip) {
    var map = {}, i, k;
    for (i = 0; i < trip.options.length; i++) { map[trip.options[i].key] = trip.options[i]; }
    var keys = ['car', 'ev', 'ktx', 'srt', 'bus', 'air', 'taxi', 'cbus', 'sub'];
    var near = trip.range === 'near';
    var foldMap = trip.folded || {};
    /* 거리 묶음이 바뀌면 접힘은 다시 닫고, 접힌 묶음에 있던 선택은 가장 싼 수단으로 옮긴다 */
    var bandChanged = (MODE_MORE_BAND !== trip.band);
    if (bandChanged) { MODE_MORE_BAND = trip.band; MODE_MORE = null; }

    /* 고른 수단이 이번 구간에 없거나 방금 접힌 묶음으로 옮겨졌으면 최저 비용으로 되돌린다 */
    if (!MODE.sel || !map[MODE.sel] || (bandChanged && !!foldMap[MODE.sel])) { MODE.sel = trip.cheapestKey; }

    /* 카드 순서도 「한눈에 비교」와 같은 정렬을 따른다 */
    var ordered = sortModeKeys(map);
    for (i = 0; i < ordered.length; i++) {
      var oc = $('mc_' + ordered[i].key);
      /* 접힌 묶음은 정렬과 상관없이 맨 아래(접이식 바 뒤)에 둔다 */
      if (oc) { oc.style.order = String(i + (foldMap[ordered[i].key] ? 1000 : 0)); }
    }

    for (i = 0; i < keys.length; i++) {
      k = keys[i];
      var o = map[k];
      var card = $('mc_' + k), panel = $('panel_' + k);
      var folded = !!foldMap[k];
      /* 지하철은 두 지점이 같은 권역이 아니면 '노선 없음'으로 보여준다 (장거리에선 접힌 묶음이라 숨긴다) */
      var off = (!o && k === 'sub' && !folded && near);
      if (card) {
        card.hidden = (!o && !off);
        var on = (k === MODE.sel) && !!o;
        card.className = 'mcard mode-' + k + (on ? ' is-on' : '') + (off ? ' is-off' : '') + (folded ? ' is-fold' : '');
        card.setAttribute('aria-selected', on ? 'true' : 'false');
        /* 값이 없는 안내 카드는 순위 맨 뒤로 — 싼 순서 사이를 가로막지 않게 */
        if (off) { card.style.order = String(ordered.length + 1); }
        if (o) {
          rollNum($('mcost_' + k), manText1(o.cost));
          var perEl = $('mper_' + k);
          if (perEl) {
            perEl.hidden = trip.people < 2;
            perEl.textContent = '1인 ' + manText1(o.perPerson);
          }
          /* 소요 시간은 굵게, 등급은 한 단어만 — '버스 요금 × 승객' 같은 반복 문구는 넣지 않는다 */
          var descHtml = '<b>' + escHtml(timeText(o.time)) + '</b>' + doorBadge(o, 'mc-door') +
            '<i class="dot" aria-hidden="true"></i><span class="mc-grade">' + escHtml(cardGrade(k, o)) + '</span>';
          if ((k === 'car' || k === 'ev') && o.parts && toNum(o.parts.toll, 0) > 0) {
            descHtml += '<span class="mc-toll">톨비 ' + escHtml(manText1(toNum(o.parts.toll, 0))) + '</span>';
          }
          setHtml('mdesc_' + k, descHtml);
          var tags = srcBadgeOf(k, o);
          if (o.isCheapest) { tags += '<span class="tbadge money">최저가</span>'; }
          else if (o.isFastest) { tags += '<span class="tbadge time">최단 시간</span>'; }
          if (k === 'taxi' && o.outOn) { tags += '<span class="tbadge">시외할증 ' + Math.round(o.outRate) + '%</span>'; }
          else if (k === 'taxi' && !near) { tags += '<span class="tbadge">참고용·시외할증 별도</span>'; }
          if ($('mbadge_' + k)) { $('mbadge_' + k).innerHTML = tags; }
        } else if (off) {
          setTxt('mcost_' + k, ''); if ($('mcost_' + k)) { $('mcost_' + k).__rollFrom = null; $('mcost_' + k).__rollTarget = null; }
          var perEl2 = $('mper_' + k);
          if (perEl2) { perEl2.hidden = true; perEl2.textContent = ''; }
          /* ODsay 실제 노선에 지하철이 닿지 않으면 그 사실과 버스 최단을 같이 알려 준다 */
          var offNote = '이 구간엔 지하철 노선이 없어요';
          if (trip.subNone) {
            offNote = (trip.subNone.busMin > 0)
              ? ('지하철 경로 없음 · 버스 ' + timeText(trip.subNone.busMin * trip.trips))
              : '지하철 경로 없음';
          }
          setHtml('mdesc_' + k, '<span class="mc-note" title="' + escHtml(offNote) + '">' + escHtml(offNote) + '</span>');
          if ($('mbadge_' + k)) { $('mbadge_' + k).innerHTML = ''; }
        }
      }
      if (panel) {
        panel.hidden = (k !== MODE.sel) || !o;
        if (!panel.hidden && typeof document !== 'undefined' && document.createElement) {
          var pact = modeActionOf(k);
          var pwrap = panel.querySelector('.panel-book-wrap');
          if (pact) {
            if (!pwrap) {
              pwrap = document.createElement('div');
              pwrap.className = 'panel-book-wrap';
              panel.appendChild(pwrap);
            }
            pwrap.innerHTML = (pact.multi
              ? '<button type="button" class="panel-book" data-modepick="' + k + '">' + escHtml(pact.label + ' · 앱 선택 ↗') + '</button>'
              : '<a class="panel-book" href="' + escHtml(pact.url) + '" target="_blank" rel="noopener">' + escHtml(pact.label + ' 바로가기 ↗') + '</a>') +
              '<div class="calsaverow" style="margin-top:8px;margin-bottom:0">' +
                '<button type="button" class="calsave" data-panel-cal="1"><span>캘린더에 담기</span></button>' +
                '<button type="button" class="calsave is-sub" data-panel-share="1"><span>친구에게 공유</span></button>' +
              '</div>';
          } else if (pwrap) {
            pwrap.innerHTML = '';
          }
        }
      }
    }
    renderChooseSummary(trip, map);
    updateModeDetailHead(trip, map);
    syncModeFold(trip, map, keys);

    var t = S.trip, trips = trip.round ? 2 : 1;
    var naviLive = liveFor(S.trip.km) ? DIST.live : null;
    var car = map.car;
    if (car) {
      setTxt('pdCarFuelSub', (trip.round ? '왕복 ' : '편도 ') + comma(trip.km * trips) + 'km ÷ ' + t.eff + 'km/L × ' + comma(t.unit) + '원');
      setTxt('pdCarFuel', manText1(car.parts.fuel));
      setTxt('pdCarTollSub', '편도 ' + comma(t.toll) + '원 × ' + trips + ((naviLive && t.tollAuto !== false && !t.tollFree) ? ' · 카카오내비 실시간' : ''));
      setTxt('pdCarToll', manText1(car.parts.toll));
      setTxt('pdCarTimeSub', naviLive ? '카카오내비 실시간 교통 반영' : (doorLead(car) + '고속도로 평균 90km/h'));
      setTxt('pdCarTime', timeText(car.time));
      setTxt('pdCarPer', '1인 ' + manText1(car.perPerson));
      setTxt('pdCarTotal', manText1(car.cost));
    }

    var rows = [
      { k: 'ktx', pre: 'Ktx', tsub: '역 접근·대기 50분 포함' },
      { k: 'srt', pre: 'Srt', tsub: '수서·동탄 접근 별도' },
      { k: 'bus', pre: 'Bus', tsub: '터미널 접근 10분 포함' },
      { k: 'air', pre: 'Air', tsub: '공항 수속·이동 200분 포함' }
    ];
    var ev = map.ev;
    if (ev) {
      setTxt('pdEvChargeSub', (trip.round ? '왕복 ' : '편도 ') + comma(trip.dist) + 'km ÷ ' + t.evEff + 'km/kWh × ' + comma(t.evUnit) + '원');
      setTxt('pdEvCharge', manText1(ev.parts.charge));
      setTxt('pdEvTollSub', '편도 ' + comma(t.evToll) + '원 × ' + trips + ((naviLive && t.evTollAuto !== false && !t.tollFree) ? ' · 카카오내비 실시간' : ''));
      setTxt('pdEvToll', manText1(ev.parts.toll));
      setTxt('pdEvStops', ev.stops > 0
        ? '급속 ' + ev.stops + '회 × ' + EV_CHARGE_MIN + '분 (만충 출발, 1회 ' + EV_RANGE_KM + 'km 기준)'
        : '만충 출발하면 충전 없이 왕복 가능');
      setTxt('pdEvChargeMin', ev.stops > 0 ? timeText(ev.chargeMin) : '0분');
      setTxt('pdEvTimeSub', naviLive ? '카카오내비 실시간 교통 반영 + 충전' : (doorLead(ev) + '고속도로 평균 90km/h + 충전'));
      setTxt('pdEvTime', timeText(ev.time));
      setTxt('pdEvPer', '1인 ' + manText1(ev.perPerson));
      setTxt('pdEvTotal', manText1(ev.cost));
    }
    for (i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!map[r.k]) { continue; }
      var fare = toNum(map[r.k].fare, 0);
      setTxt('pd' + r.pre + 'Grade', gradeName(r.k));
      setTxt('pd' + r.pre + 'Fare', comma(fare) + '원');
      setTxt('pd' + r.pre + 'Mul', paxText(r.k) + ' × ' + trips + (trip.round ? ' (왕복)' : ' (편도)'));
      setTxt('pd' + r.pre + 'Total', manText1(map[r.k].cost));
      setTxt('pd' + r.pre + 'Per', manText1(map[r.k].perPerson));
      setTxt('pd' + r.pre + 'PerL', (trip.round ? '왕복' : '편도') + ' 기준');
      setTxt('pd' + r.pre + 'Time', timeText(map[r.k].time));
      setTxt('pd' + r.pre + 'TimeSub', doorLead(map[r.k]) + (r.tsub || ''));
    }
    /* KTX·SRT는 상세 맨 위에 구간·소요 시간·요금 기준 요약을 보여 준다 (비교 목록에서 눌러도 같은 패널) */
    renderRailSummary(map.ktx, map.srt);

    /* ---------- 택시 · 시내버스 · 지하철 상세 ---------- */
    var tx = map.taxi;
    if (tx) {
      var tReg = TAXI_REGIONS[tx.region] || TAXI_REGIONS.busan;
      var txFix = toNum(S.trip.taxiFix, 0) > 0;
      /* 카카오내비 실시간 예상이 쓰이면 기본·거리·시외 줄 대신 한 줄로 보여 준다 */
      var liveTx = !!(tx.liveOn && !txFix);
      var lineBase = $('pdTaxiBaseLine'), lineUnit = $('pdTaxiUnitLine'), lineOut = $('pdTaxiOutLine'), lineLive = $('pdTaxiLiveLine');
      if (lineBase) { lineBase.hidden = liveTx; }
      if (lineUnit) { lineUnit.hidden = liveTx; }
      if (lineOut) { lineOut.hidden = liveTx; }
      if (lineLive) { lineLive.hidden = !liveTx; }
      if (liveTx) {
        setTxt('pdTaxiLiveSub', '실시간 교통·시외할증 반영');
        setTxt('pdTaxiLive', comma(tx.liveBase) + '원');
        setTxt('pdTaxiNightSub', tx.night ? ('심야 ' + tReg.nightFrom + ' +' + Math.round(tReg.nightLow * 100) + '%') : ('주간 · 심야 ' + tReg.nightFrom + ' +' + Math.round(tReg.nightLow * 100) + '%'));
        setTxt('pdTaxiNight', tx.night ? '+' + comma(tx.liveNightAdd) + '원' : '0원');
      } else {
        setTxt('pdTaxiBaseSub', tx.baseKm + 'km까지 · ' + tx.regionName);
        setTxt('pdTaxiBase', comma(tx.base) + '원');
        setTxt('pdTaxiUnitSub', comma(tx.units) + '구간 × ' + comma(tx.unitWon) + '원 (' + tReg.unitM + 'm마다)');
        setTxt('pdTaxiUnit', comma(tx.distCost) + '원');
        setTxt('pdTaxiNightSub', tx.night ? ('심야 ' + tReg.nightFrom + ' +' + Math.round(tx.nightRate * 100) + '%') : ('주간 · 심야 ' + tReg.nightFrom + ' +' + Math.round(tReg.nightLow * 100) + '%'));
        setTxt('pdTaxiNight', tx.night ? '+' + Math.round(tx.nightRate * 100) + '%' : '0원');
      }
      /* 시외(시계외) 할증 — 자동 감지 결과와 금액을 함께 보여 준다 */
      var txPair = (tx.outFrom && tx.outTo) ? (tx.outFrom + '→' + tx.outTo) : '';
      var outSub;
      if (txFix) {
        outSub = '직접 넣은 요금';
      } else if (liveTx) {
        outSub = '카카오내비 포함';
      } else if (tx.outOn) {
        outSub = '시외 +' + Math.round(tx.outRate) + '%' + ((txPair && tx.outAuto) ? ' · ' + txPair : '');
      } else if (tx.outMode === 'off') {
        outSub = '꺼짐 · 붙지 않음';
      } else if (tx.outKnown) {
        outSub = '자동 · 같은 시' + (txPair ? ' (' + txPair + ')' : '');
      } else {
        outSub = '자동 · 시·군 판단 불가';
      }
      setTxt('pdTaxiOutSub', outSub);
      setTxt('pdTaxiOut', (txFix || liveTx || !tx.outOn) ? '0원' : '+' + comma(tx.outAdd) + '원');
      var tollEl = $('pdTaxiTollLine');
      if (tollEl) { tollEl.hidden = !(tx.outToll > 0); }
      if (tx.outToll > 0) {
        setTxt('pdTaxiTollSub', tx.tollLive
          ? '카카오내비 실제 통행료 · 1대'
          : ((tx.outFrom && tx.outTo) ? (tx.outFrom + '→' + tx.outTo + ' 고속도로 · 1대') : '고속도로 · 1대'));
        setTxt('pdTaxiToll', '+' + comma(tx.outToll) + '원');
      }
      var hOut = $('hTaxiOut');
      if (hOut) {
        hOut.textContent = liveTx
          ? '카카오내비 예상 택시요금에는 시외 할증이 이미 들어 있어요. 「꺼짐」을 누르면 미터 근사로 다시 계산합니다.' + (tx.outToll > 0 ? ' 통행료는 1대 몫으로 따로 더했어요.' : '')
          : (tx.outOn
            ? (tx.outMode === 'on'
              ? '시외 할증을 직접 켰어요 — 미터기 요금에 +' + Math.round(tx.outRate) + '%를 더해요.' + (tx.outToll > 0 ? ' 고속도로 통행료도 1대 몫으로 넣었어요.' : '')
              : '자동 감지: 다른 시·군(' + (txPair || '출발 → 도착') + ')이라 시계외 할증 +' + Math.round(tx.outRate) + '%를 넣었어요.' + (tx.outToll > 0 ? ' 통행료도 함께 넣었어요.' : ''))
            : (tx.outMode === 'off'
              ? '시외 할증을 껐어요 — 미터기 요금과 심야 할증만 넣습니다.'
              : (tx.outKnown
                ? '자동 감지: 같은 시·군(' + (txPair || '출발 → 도착') + ')이라 시외 할증이 없어요.'
                : '주소에서 시·군을 알아내지 못했어요. 다른 시·군으로 가면 「켜짐」을 눌러 주세요.')));
      }
      setTxt('pdTaxiCarsSub', '정원 ' + TAXI_SEATS + '명');
      setTxt('pdTaxiCars', tx.taxis + '대');
      setTxt('pdTaxiTimeSub', naviLive ? '카카오내비 실시간 교통 반영'
        : (tx.speed >= 80 ? '시외 평균 ' + tx.speed + 'km/h'
          : (tx.speed > LOCAL_SPEED.taxi ? '시내외 평균 ' + tx.speed + 'km/h' : '시내 평균 ' + tx.speed + 'km/h')));
      setTxt('pdTaxiTime', timeText(tx.time));
      setTxt('pdTaxiPer', '1인 ' + manText1(tx.perPerson));
      setTxt('pdTaxiTotal', manText1(tx.cost));
      setLocalVal('tTaxi', S.trip.taxiFix > 0 ? S.trip.taxiFix : tx.taxiOne);
      setTxt('hTaxi', S.trip.taxiFix > 0
        ? '직접 넣은 요금으로 계산 중이에요. 지우고 0을 넣으면 거리로 다시 계산합니다.'
        : (liveTx
          ? '카카오내비 실시간 예상 택시요금(통행료 포함)이에요. 고치면 그 값으로 계산합니다.'
          : '거리로 계산한 값이에요. 고치면 그 값으로 계산합니다.'));
    }

    var cb = map.cbus;
    if (cb) {
      var bReg = BUS_REGIONS[cb.region] || BUS_REGIONS.busan;
      setTxt('pdCbusFareSub', cb.live
        ? 'ODsay 실제 노선 · 환승 포함'
        : (cb.regionName + ' ' + (cb.regionKind || '일반버스') + ' · 교통카드'));
      setTxt('pdCbusFare', comma(cb.fare) + '원');
      setTxt('pdCbusMul', trip.people + '명 · ' + (trip.round ? '왕복' : '편도'));
      setTxt('pdCbusTotal', manText1(cb.cost));
      setTxt('pdCbusPerL', (trip.round ? '왕복' : '편도') + ' 기준');
      setTxt('pdCbusPer', manText1(cb.perPerson));
      setTxt('pdCbusTime', timeText(cb.time));
      setTxt('pdCbusTimeSub', doorLead(cb) + (cb.live ? 'ODsay 실제 노선 최단' : '시내버스 평균 19km/h'));
      setTxt('pdCbusTransferSub', cb.live
        ? 'ODsay 실제 경로'
        : (cb.transfer ? '8km 이상 · 환승 1회 예상' : '8km 미만 · 환승 없이'));
      setTxt('pdCbusTransfer', cb.live
        ? (cb.liveTransfers > 0 ? cb.liveTransfers + '회' : '없음')
        : (cb.transfer ? '1회' : '없음'));
      setLocalVal('tCbus', S.trip.cbusFix > 0 ? S.trip.cbusFix : cb.fare);
      setTxt('hCbus', S.trip.cbusFix > 0
        ? '직접 넣은 요금으로 계산 중이에요. 0을 넣으면 지역 기본요금으로 돌아갑니다.'
        : (cb.live
          ? 'ODsay 실제 노선에서 받은 요금이에요. 고치면 그 값으로 계산합니다.'
          : '지역 기본요금이에요. 고치면 그 값으로 계산합니다.'));
      setHtml('tipCbus', cb.live
        ? '<b>ODsay 실제 노선</b> ' + (cb.liveMixed ? '버스·지하철이 섞인 최단 경로' : '버스 최단 경로') + '의 시간과 요금을 그대로 써요. 환승 ' +
          (cb.liveTransfers > 0 ? cb.liveTransfers + '회' : '없음') + ' 기준이라 처음 탄 요금에 환승 요금이 더해져 있어요.' +
          ' 청소년 ' + (bReg.youth ? comma(bReg.youth) + '원' : '무료') + ' · 어린이 ' + (bReg.child ? comma(bReg.child) + '원' : '무료') + '이에요.'
        : '<b>교통카드 · 성인 기준</b> ' + cb.regionName + ' 기본요금을 쓰고 있어요. 청소년 ' +
          (bReg.youth ? comma(bReg.youth) + '원' : '무료') + ' · 어린이 ' + (bReg.child ? comma(bReg.child) + '원' : '무료') +
          '이에요. 8km가 넘으면 환승 1회를 예상값으로 보여 주고, 요금은 1회 승차 기준이라 환승 요금은 따로 붙지 않아요.');
    }

    var sb = map.sub;
    if (sb) {
      var sReg = SUBWAY_REGIONS[sb.zone] || {};
      setTxt('pdSubBaseSub', sb.live
        ? 'ODsay 실제 노선 · 환승 포함'
        : ((sReg.baseKm ? sReg.baseKm + 'km까지 · ' : '전 구간 · ') + sb.zoneName));
      setTxt('pdSubBase', comma(sb.live ? sb.fare : sb.sBase) + '원');
      setTxt('pdSubExtraSub', sb.live ? 'ODsay 실제 경로' : (sReg.kind || '추가운임 없음'));
      setTxt('pdSubExtra', sb.live ? (sb.liveTransfers > 0 ? '환승 ' + sb.liveTransfers + '회' : '환승 없음')
        : (sb.sExtra > 0 ? comma(sb.sExtra) + '원' : '0원'));
      setTxt('pdSubMul', trip.people + '명 · ' + (trip.round ? '왕복' : '편도'));
      setTxt('pdSubTotal', manText1(sb.cost));
      setTxt('pdSubTime', timeText(sb.time));
      setTxt('pdSubTimeSub', doorLead(sb) + (sb.live ? 'ODsay 실제 노선 최단' : '표정속도 34km/h + 대기 4분'));
      setTxt('pdSubPerL', (trip.round ? '왕복' : '편도') + ' 기준');
      setTxt('pdSubPer', manText1(sb.perPerson));
      setLocalVal('tSub', S.trip.subFix > 0 ? S.trip.subFix : sb.fare);
      setTxt('hSub', S.trip.subFix > 0
        ? '직접 넣은 운임으로 계산 중이에요. 0을 넣으면 거리로 다시 계산합니다.'
        : (sb.live
          ? 'ODsay 실제 노선에서 받은 운임이에요. 고치면 그 값으로 계산합니다.'
          : '거리로 계산한 운임이에요. 고치면 그 값으로 계산합니다.'));
      setHtml('tipSub', sb.live
        ? '<b>ODsay 실제 노선</b> ' + (sb.liveMixed ? '버스·지하철이 섞인 최단 경로' : '지하철 최단 경로') + '의 시간과 운임을 그대로 써요. 환승 ' +
          (sb.liveTransfers > 0 ? sb.liveTransfers + '회' : '없음') + ' 기준이고, 요금은 교통카드 성인 기준이에요.'
        : '<b>교통카드 · 성인 기준</b> ' + sb.zoneName + ' 운임을 쓰고 있어요. 청소년 ' +
          (sb.sYouth ? comma(sb.sYouth) + '원' : '무료') + ' · 어린이 ' + (sb.sChild ? comma(sb.sChild) + '원' : '무료') +
          '(65세 이상 무임)이에요.');
    }
  }

  /* ---------- URL state ---------- */
  var QMAP = {
    tp: ['trip.preset', 's'], rd: ['trip.round', 'b'], tkm: ['trip.km', 'n'], pp: ['trip.people', 'n'],
    te: ['trip.eff', 'n'], tu: ['trip.unit', 'n'],
    tt: ['trip.toll', 'n'],
    dr: ['trip.door', 'b'],
    fk: ['trip.ktx', 'n'], fs: ['trip.srt', 'n'], fb: ['trip.bus', 'n'], fa: ['trip.air', 'n'],
    ee: ['trip.evEff', 'n'], eu: ['trip.evUnit', 'n'], et: ['trip.evToll', 'n'],
    gk: ['trip.gKtx', 's'], gs: ['trip.gSrt', 's'], gb: ['trip.gBus', 's'], ga: ['trip.gAir', 's'],
    fl: ['trip.fuel', 's'], es: ['trip.evSpeed', 's'],
    txr: ['trip.taxiRegion', 's'], txn: ['trip.taxiNight', 'b'], txf: ['trip.taxiFix', 'n'], txo: ['trip.taxiOut', 's'],
    cbr: ['trip.cbusRegion', 's'], cbf: ['trip.cbusFix', 'n'],
    sbr: ['trip.subRegion', 's'], sbf: ['trip.subFix', 'n']
  };

  var urlTimer = null;

  var QDEF = {
    tp: 'busan_seoul', tkm: 400, pp: 1, rd: 0,
    te: 10.4, tu: 1853, tt: 18600,
    dr: 0,
    fk: 54400, fs: 52900, fb: 43300, fa: 70000,
    ee: 4.3, eu: 326, et: 18600,
    gk: 'normal', gs: 'normal', gb: 'normal', ga: 'normal',
    fl: 'gasoline', es: 'fast',
    txr: 'auto', txn: 0, txf: 0, txo: 'auto',
    cbr: 'auto', cbf: 0,
    sbr: 'auto', sbf: 0
  };

  function pushUrl() {
    saveState();
    if (typeof history === 'undefined' || !history.replaceState || typeof location === 'undefined') { return; }
    if (urlTimer && typeof clearTimeout === 'function') { clearTimeout(urlTimer); }
    var run = function () {
      try {
        var parts = [];
        for (var key in QMAP) {
          if (!QMAP.hasOwnProperty(key)) { continue; }
          var path = QMAP[key][0], type = QMAP[key][1];
          var v = path.split('.').reduce(function (acc, k) { return acc ? acc[k] : undefined; }, S);
          if (v === undefined) { continue; }
          if (type === 'b') { v = v ? 1 : 0; }
          if (QDEF.hasOwnProperty(key) && String(v) === String(QDEF[key])) { continue; }
          parts.push(key + '=' + encodeURIComponent(v));
        }
        history.replaceState(null, '', location.pathname + (parts.length ? '?' + parts.join('&') : ''));
      } catch (e) { /* file:// 등에서 실패해도 계산은 계속 */ }
    };
    if (typeof setTimeout === 'function') { urlTimer = setTimeout(run, 350); } else { run(); }
  }

  function readUrl() {
    if (typeof location === 'undefined' || !location.search) { return; }
    var q = location.search.replace(/^\?/, '').split('&');
    var map = {};
    for (var i = 0; i < q.length; i++) {
      if (!q[i]) { continue; }
      var kv = q[i].split('=');
      map[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    }
    /* tp만 있는 링크는 프리셋의 공시 거리·요금까지 복원한다 */
    if (map.tp !== undefined && TRIP_PRESETS[map.tp] && map.tp !== 'custom' && map.tkm === undefined) {
      var pp = TRIP_PRESETS[map.tp];
      S.trip.km = pp.km;
      applyFares(pp.km, pp.ktx, pp.bus, pp.air, pp.toll, pp.srt);
    }
    /* 내 차 값이 링크에 실려 와도, 이 기기에 저장된 설정이 있으면 그게 우선이다 —
       링크·예전 주소가 내 유종·연비·유가를 덮지 않게 링크 값은 버린다. */
    if (STATE_LOADED) {
      for (var ck in CAR_URL_KEYS) { if (CAR_URL_KEYS.hasOwnProperty(ck)) { delete map[ck]; } }
    }
    /* 예전 두 탭 시절 공유 링크(t=trip)도 그대로 열리도록 t는 무시한다 */
    for (var key in QMAP) {
      if (!QMAP.hasOwnProperty(key) || map[key] === undefined) { continue; }
      var path = QMAP[key][0], type = QMAP[key][1], raw = map[key];
      var val;
      if (type === 'n') { val = parseFloat(raw); if (!isFinite(val)) { continue; } }
      else if (type === 'b') { val = raw === '1' || raw === 'true'; }
      else { val = raw; }
      if (path === 'trip.preset' && !TRIP_PRESETS[val] && String(val).indexOf('saved:') !== 0) { continue; }
      if (path === 'trip.taxiOut' && ['auto', 'on', 'off'].indexOf(val) < 0) { continue; }
      setPath(path, val);
    }
    /* 프리셋 이름만 있고 거리가 다른 링크는 '직접 입력'으로 본다 */
    var pp2 = TRIP_PRESETS[S.trip.preset];
    if (pp2 && pp2.from && pp2.to && isFinite(S.trip.km) && Math.abs(S.trip.km - pp2.km) > 1) {
      S.trip.preset = 'custom';
    }
    /* 링크에 적힌 톨비가 거리 자동 계산값과 다르면 직접 넣은 값으로 본다 */
    var est0 = tripFareEstimate(S.trip.km);
    if (map.tt !== undefined && Math.abs(toNum(S.trip.toll, est0.toll) - est0.toll) > 1) { S.trip.tollAuto = false; }
    if (map.et !== undefined && Math.abs(toNum(S.trip.evToll, est0.toll) - est0.toll) > 1) { S.trip.evTollAuto = false; }
    /* 링크가 들고 온 톨비는 이 거리에서만 유효 — 거리가 바뀌면 applyFares가 다시 계산한다 */
    if ((map.tt !== undefined || map.et !== undefined) && (S.trip.tollAuto === false || S.trip.evTollAuto === false)) {
      S.trip.tollLinkKm = S.trip.km;
    }
  }

  /* ---------- share / toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    if (!t) { return; }
    t.textContent = msg;
    t.className = 'toast is-on';
    if (typeof setTimeout === 'function') {
      if (toastTimer) { clearTimeout(toastTimer); }
      toastTimer = setTimeout(function () { t.className = 'toast'; }, 2200);
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) { savingsRecordNow(); }
      toast(ok ? '링크와 요약을 복사했어요!' : '주소창의 링크를 복사해 주세요');
    } catch (e) {
      toast('주소창의 링크를 복사해 주세요');
    }
  }

  /* ================= 공유 문구 (2026-12-03 상황별 상세 개편) =================
     카톡으로 보냈을 때 위에서부터 ① 구간 ② 조건(편도·왕복 / 인원 / 경유)
     ③ 결론(최저가·최단) ④ 수단별 총액·1인당·소요시간·세부 ⑤ 기준·링크 순으로 읽히게 만든다.
     숫자는 화면과 같은 calcTrip 결과를 그대로 쓴다 — 화면 글자를 긁어오지 않는다. */
  var SHARE_RATE_DATE = '2026-12-02';
  var SHARE_CANON = 'https://bnm1347-hue.github.io/car-cost-calculator/';
  var SHARE_ICO = { car: '🚗', ev: '⚡', taxi: '🚕', cbus: '🚌', bus: '🚍', sub: '🚇', ktx: '🚄', srt: '🚅', air: '✈️' };

  function shareWon(n) { return comma(Math.round(toNum(n, 0))) + '원'; }

  /* 출발·경유·도착 이름 — 지도에서 고른 곳이 우선, 직접 입력한 이름도 살린다 */
  function shareRouteParts() {
    var f = '', v = '', t = '';
    if (GEO.from) { f = GEO.from.name || ''; } else if (GEO_LBL.from) { f = GEO_LBL.from; }
    if (GEO_VIAS.length) {
      var vs = [], i;
      for (i = 0; i < GEO_VIAS.length; i++) { if (GEO_VIAS[i]) { vs.push(GEO_VIAS[i].name || ''); } }
      v = vs.join(' · ');
    } else if (VIA_OPEN && GEO_LBL.via) { v = GEO_LBL.via; }
    if (GEO.to) { t = GEO.to.name || ''; } else if (GEO_LBL.to) { t = GEO_LBL.to; }
    return { from: f, via: v, to: t };
  }

  function shareHead() {
    var r = shareRouteParts();
    var head = (r.from && r.to) ? (r.from + ' → ' + r.to) : (typeof routeSummary === 'function' ? routeSummary() : '');
    return '[뭐타] ' + (head || '이동 비용 비교');
  }

  /* 수단 하나의 계산 근거 — 상세 패널과 같은 값(기름값/충전비·톨비·요금·대수) */
  function shareModeDetail(o, trip) {
    var people = trip.people, trips = trip.trips, bits = [];
    if (o.key === 'car' || o.key === 'ev') {
      var tollV = toNum(o.parts.toll, 0);
      var main = (o.key === 'car') ? ('기름값 ' + shareWon(o.parts.fuel)) : ('충전비 ' + shareWon(o.parts.charge));
      bits.push(main + (tollV > 0 ? ' + 톨비 ' + shareWon(tollV) : ' + 톨비 0원'));
      if (o.key === 'car') {
        bits.push(fuelName() + ' ' + comma(S.trip.unit) + '원/L · ' + S.trip.eff + 'km/L');
      } else {
        bits.push(S.trip.evEff + 'km/kWh · ' + comma(S.trip.evUnit) + '원/kWh' +
          (o.stops > 0 ? ' · 급속 ' + o.stops + '회 ' + o.chargeMin + '분' : ' · 만충 출발'));
      }
      bits.push(comma(trip.dist) + 'km 주행');
    } else if (o.key === 'taxi') {
      bits.push((o.regionName || '부산') + (o.night ? ' 심야' : ' 주간') + ' 중형택시' +
        (o.liveOn ? ' · 카카오내비 예상' : (o.outOn ? (' · 시외 +' + Math.round(o.outRate) + '%') : '')));
      /* 미터 요금(기본+거리+심야+시외)과 통행료를 나눠 적는다 — 직접 넣은 요금·카카오 예상이면 그 값 하나만 */
      var oneMeter = toNum(o.meter, 0) + toNum(o.nightAdd, 0) + toNum(o.outAdd, 0);
      if (toNum(S.trip.taxiFix, 0) > 0 || oneMeter <= 0 || o.liveOn) {
        bits.push('편도 1대 ' + shareWon(o.taxiOne) + (trips > 1 ? ' × 왕복' : ''));
      } else {
        bits.push('편도 1대 ' + shareWon(oneMeter) +
          (toNum(o.outToll, 0) > 0 ? ' + 통행료 ' + shareWon(o.outToll) : '') +
          (trips > 1 ? ' × 왕복' : ''));
      }
      if (o.taxis > 1) { bits.push('4인승이라 ' + o.taxis + '대'); }
    } else if (o.key === 'cbus' || o.key === 'sub') {
      bits.push((o.key === 'cbus' ? ((o.regionName || '부산') + ' 시내버스') : ((o.zoneName || '') + ' 도시철도').trim()) +
        ' 1회 ' + shareWon(o.fare));
      bits.push(people + '명' + (trips > 1 ? ' × 왕복' : ''));
    } else {
      /* KTX·SRT·고속버스·국내선 항공 — 1인 편도 요금 × 인원 */
      bits.push((typeof gradeName === 'function' ? gradeName(o.key) : (o.good || '')) +
        ' 1인 편도 ' + shareWon(o.fare) + ' × ' + (o.paxN || people) + '명' + (trips > 1 ? ' × 왕복' : ''));
      /* 승객 구성 — 어린이·청소년·경로 할인이 들어갔을 때만 그 내역을 적는다 */
      if (o.paxMix && S.trip && S.trip.pax && S.trip.pax[o.key]) {
        var paxRows = S.trip.pax[o.key], paxLab = { adult: '어른', youth: '청소년', senior: '경로', child: '어린이' };
        var mixBits = [], disc = false, pk;
        for (pk in paxRows) {
          if (!paxRows.hasOwnProperty(pk)) { continue; }
          var pn = Math.round(toNum(paxRows[pk], 0));
          if (pn > 0 && paxLab[pk]) {
            mixBits.push(paxLab[pk] + ' ' + pn);
            if (pk !== 'adult') { disc = true; }
          }
        }
        if (disc && mixBits.length) { bits.push(mixBits.join('·') + ' 할인 반영'); }
      }
      if (o.key === 'air') {
        var ex = [];
        if (S.trip.airAccess) { ex.push('공항 접근비 15,000원'); }
        if (S.trip.airBag) { ex.push('수하물 10,000원'); }
        if (ex.length) { bits.push(ex.join(' + ') + '/인'); }
      }
    }
    if (o.doorOne) { bits.push('문 앞 대기 ' + o.doorOne + '분 포함'); }
    return '└ ' + bits.join(' · ');
  }

  /* 이 구간에서 비교하지 않은 수단 — 왜 빠졌는지 한 줄로 */
  function shareSkippedText(trip) {
    var have = {}, all = {}, names = { ktx: 'KTX', srt: 'SRT', bus: '고속버스' }, miss = [], i, bits = [];
    for (i = 0; i < trip.options.length; i++) { all[trip.options[i].key] = true; }
    var pool = trip.core || trip.options;
    for (i = 0; i < pool.length; i++) { have[pool[i].key] = true; }
    for (i = 0; i < 3; i++) {
      var k = ['ktx', 'srt', 'bus'][i];
      if (!all[k]) { miss.push(names[k]); }
    }
    if (trip.band === 'short') {
      bits.push('15km 이내 시내 구간이라 KTX·SRT·고속버스·국내선 항공은 목록 아래에 접어 뒀어요(앱에서 펼쳐 볼 수 있어요)');
      if (!have.sub) {
        bits.push(trip.subNone
          ? '지하철은 실제 노선(ODsay)에 닿는 경로가 없어 뺐어요'
          : '지하철은 두 지점이 같은 도시철도 권역이 아니라 뺐어요');
      }
    } else if (trip.band === 'long') {
      bits.push('100km 이상 장거리라 시내버스·지하철은 목록 아래에 접어 뒀어요(앱에서 펼쳐 볼 수 있어요)');
      if (!have.air) { bits.push('국내선 항공은 요금이 없어(300km 미만) 뺐어요'); }
      if (miss.length) { bits.push(miss.join('·') + '는 요금이 비어 있어 뺐어요'); }
    } else {
      if (!have.air) { bits.push('국내선 항공은 요금이 없어(300km 미만) 뺐어요'); }
      if (miss.length) { bits.push(miss.join('·') + '는 요금이 비어 있어 뺐어요'); }
      if (!all.sub && !all.cbus) { bits.push('40km를 넘는 이 거리대에서는 시내버스·지하철을 뺐어요'); }
      else if (!all.sub) { bits.push('지하철은 두 지점이 같은 도시철도 권역이 아니라 뺐어요'); }
    }
    return bits.length ? ('ℹ️ ' + bits.join('\nℹ️ ')) : '';
  }

  /* 공유 문구 — 지금 고른 상황(편도/왕복·인원·경유·요일)을 모두 담는다 */
  function shareSummary() {
    var trip = (typeof calcTrip === 'function' && typeof buildTripInput === 'function')
      ? calcTrip(buildTripInput()) : null;
    var route = shareRouteParts();
    var lines = [shareHead()];
    if (route.via) { lines.push('🛣️ 경유: ' + route.via); }
    if (!trip || !trip.options || !trip.options.length) { return lines.join('\n'); }

    var people = trip.people, trips = trip.trips, round = !!trip.round;
    var carOpt = null, i;
    for (i = 0; i < trip.options.length; i++) { if (trip.options[i].key === 'car') { carOpt = trip.options[i]; } }

    /* ② 조건 — 편도/왕복 · 인원 · 거리 · 자차 시간 */
    var cond = [round ? '↔️ 왕복' : '➡️ 편도', '👥 ' + people + '명'];
    cond.push(round
      ? comma(trip.dist) + 'km(왕복 · 편도 ' + comma(trip.km) + 'km)'
      : comma(trip.km) + 'km');
    if (carOpt) { cond.push('자차 약 ' + timeText(carOpt.time)); }
    lines.push(cond.join(' · '));

    /* ②-b 화면에서 고른 조건이 기본값과 다를 때만 */
    var extra = [];
    if (S.trip.tollFree) { extra.push('무료도로(톨비 0원)'); }
    if (trip.door) { extra.push('문 앞까지 대기·접근 포함'); }
    if (S.trip.dayType === 'weekend') { extra.push('주말 요금'); }
    if (S.trip.depTime === 'rush') { extra.push('출퇴근 시간대'); }
    else if (S.trip.depTime === 'night') { extra.push('심야'); }
    if (extra.length) { lines.push('⚙️ ' + extra.join(' · ')); }

    /* ④ 수단별 — 싼 순서로 (접힌 묶음은 앱에서만 펼쳐 보이므로 여기선 뺐다) */
    var sorted = (trip.core || trip.options).slice().sort(function (a, b) { return (a.cost - b.cost) || (a.time - b.time); });
    var cheap = sorted[0], fast = sorted[0];
    for (i = 1; i < sorted.length; i++) { if (sorted[i].time < fast.time) { fast = sorted[i]; } }

    /* ③ 결론 */
    lines.push('');
    var cheapLine = '💰 최저가: ' + cheap.name + ' ' + shareWon(cheap.cost);
    if (people >= 2) { cheapLine += ' (1인 ' + shareWon(cheap.cost / people) + ')'; }
    cheapLine += ' · ' + timeText(cheap.time);
    lines.push(cheapLine);
    lines.push('⚡ 최단 시간: ' + fast.name + ' ' + timeText(fast.time));

    lines.push('');
    lines.push('📊 수단별 비교 (' + (people >= 2 ? '총액 · 1인' : '총액') + ')');
    for (i = 0; i < sorted.length; i++) {
      var o = sorted[i];
      if (!o || !isFinite(o.cost) || o.cost <= 0) { continue; }
      var tag = '';
      if (o.key === cheap.key) { tag += ' · 최저가'; }
      if (o.key === fast.key) { tag += ' · 최단'; }
      lines.push('• ' + (SHARE_ICO[o.key] || '•') + ' ' + o.name + ': ' + shareWon(o.cost) +
        (people >= 2 ? ' (1인 ' + shareWon(o.cost / people) + ')' : '') +
        ' · ' + timeText(o.time) + tag);
      lines.push('   ' + shareModeDetail(o, trip));
    }

    var skipped = shareSkippedText(trip);
    if (skipped) { lines.push(''); lines.push(skipped); }

    /* ⑤ 근거와 링크 */
    lines.push('');
    lines.push('────────────');
    lines.push('📅 기준: ' + SHARE_RATE_DATE + ' 평균 요금 (' + (S.trip.dayType === 'weekend' ? '주말' : '평일') + ')');
    lines.push('🚗 내 차·전기차는 기름값(충전비) + 통행료만 · 감가·보험·정비 제외');
    lines.push('⚠️ 실제 예매·주행하면 오차가 있을 수 있어요');
    lines.push('👇 같은 조건으로 바로 비교');
    return lines.join('\n');
  }

  /* 공유 링크 — 주소창 갱신(350ms 지연)을 기다리지 않고 지금 값으로 바로 만든다 */
  function shareQuery() {
    var parts = [];
    if (typeof QMAP === 'undefined' || typeof S === 'undefined' || !S || !S.trip) { return ''; }
    /* 거리로 계산한 톨비 — 공시 구간 톨비처럼 이 값과 다르면 링크에 꼭 담는다.
       안 담으면 친구 폰에서 거리 기준으로 다시 계산돼 금액이 달라진다. */
    var estToll = (typeof tripFareEstimate === 'function') ? tripFareEstimate(toNum(S.trip.km, 0)).toll : null;
    for (var key in QMAP) {
      if (!QMAP.hasOwnProperty(key)) { continue; }
      var path = QMAP[key][0], type = QMAP[key][1];
      var v = path.split('.').reduce(function (acc, k) { return acc ? acc[k] : undefined; }, S);
      if (v === undefined || v === null) { continue; }
      /* 저장한 길 이름(saved:…)은 친구 폰에서 열리지 않으니 거리·요금만 보낸다 */
      if (key === 'tp' && String(v).indexOf('saved:') === 0) { continue; }
      if (type === 'b') { v = v ? 1 : 0; }
      var keep = false;
      if ((key === 'tt' || key === 'et') && estToll !== null && Math.abs(toNum(v, 0) - estToll) > 1) { keep = true; }
      if (!keep && QDEF.hasOwnProperty(key) && String(v) === String(QDEF[key])) { continue; }
      parts.push(key + '=' + encodeURIComponent(v));
    }
    return parts.join('&');
  }

  function shareUrl() {
    var base = SHARE_CANON;
    try {
      var p = String(location.protocol || ''), host = String(location.host || '');
      if ((p === 'https:' || p === 'http:') && host &&
          host.indexOf('localhost') !== 0 && host.indexOf('127.0.0.1') !== 0 && host.indexOf('192.168.') !== 0) {
        base = String(location.origin || '') + String(location.pathname || '/').replace(/index\.html$/, '');
      }
    } catch (e) { base = SHARE_CANON; }
    var q = shareQuery();
    return base + (q ? '?' + q : '');
  }

  function sharePayload() {
    return { title: shareHead(), text: shareSummary(), url: shareUrl() };
  }

  /* ---------- 공유 공통 헬퍼 (v1.4) ----------
     안드로이드 앱(Capacitor WebView)에는 navigator.share 가 없어서 복사로만 떨어지던 문제를 고친다.
     ① Capacitor 네이티브 Share(@capacitor/share, 시스템 공유 시트) → ② Web Share API(navigator.share)
     → ③ 클립보드 복사 순서. 사용자가 시트를 닫은 취소는 토스트 없이 조용히 무시한다.
     opts: { title, text, url, copy(클립보드에 넣을 문자열, 기본 text+url), dialogTitle }
     반환: Promise<{ ok, cancelled, method }> — method: 'capacitor' | 'share' | 'clipboard' */
  function mwotaShareCancel(err) {
    if (!err) { return false; }
    var s = String((err && err.name) || '') + ' ' + String((err && err.message) || err || '');
    return /abort|cancel|dismiss/i.test(s);
  }
  function mwotaExecCopy(str) {
    try {
      var ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = !!(document.execCommand && document.execCommand('copy'));
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function mwotaWriteClipboard(str) {
    return new Promise(function (resolve) {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(str).then(function () { resolve(true); }, function () { resolve(mwotaExecCopy(str)); });
        return;
      }
      resolve(mwotaExecCopy(str));
    });
  }
  function mwotaShare(opts) {
    opts = opts || {};
    var title = opts.title ? String(opts.title) : '';
    var text = opts.text ? String(opts.text) : '';
    var url = opts.url ? String(opts.url) : '';
    var copyStr = (opts.copy != null) ? String(opts.copy) : (text + (url ? (text ? '\n' : '') + url : ''));
    var dialogTitle = opts.dialogTitle || '친구에게 공유';

    function copyFallback() {
      return mwotaWriteClipboard(copyStr).then(function (ok) {
        return { ok: !!ok, cancelled: false, method: 'clipboard' };
      });
    }
    function webPayload() {
      var o = {};
      if (title) { o.title = title; }
      if (text) { o.text = text; }
      if (url) { o.url = url; }
      return o;
    }
    function webShare() {
      if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') { return copyFallback(); }
      try {
        var ret = navigator.share(webPayload());
        if (ret && typeof ret.then === 'function') {
          return ret.then(function () { return { ok: true, cancelled: false, method: 'share' }; }, function (err) {
            if (mwotaShareCancel(err)) { return { ok: false, cancelled: true, method: 'share' }; }
            return copyFallback();
          });
        }
        return Promise.resolve({ ok: true, cancelled: false, method: 'share' });
      } catch (err) {
        if (mwotaShareCancel(err)) { return Promise.resolve({ ok: false, cancelled: true, method: 'share' }); }
        return copyFallback();
      }
    }

    /* ① 안드로이드 앱 — @capacitor/share 네이티브 공유 시트 (카톡·문자·인스타 등) */
    try {
      var cap = (typeof window !== 'undefined') ? window.Capacitor : null;
      var native = !!(cap && ((typeof cap.isNativePlatform === 'function') ? cap.isNativePlatform() : !!cap.isNative));
      var sp = (native && cap.Plugins) ? cap.Plugins.Share : null;
      if (sp && typeof sp.share === 'function') {
        var capData = webPayload();
        capData.dialogTitle = dialogTitle;
        var p = sp.share(capData);
        if (p && typeof p.then === 'function') {
          return p.then(function () { return { ok: true, cancelled: false, method: 'capacitor' }; }, function (err) {
            if (mwotaShareCancel(err)) { return { ok: false, cancelled: true, method: 'capacitor' }; }
            return webShare();
          });
        }
        return Promise.resolve({ ok: true, cancelled: false, method: 'capacitor' });
      }
    } catch (err) {}

    return webShare();
  }

  function copyShare() {
    var p = sharePayload();
    var full = p.text + (p.url ? '\n' + p.url : '');
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).then(function () { toast('링크와 요약을 복사했어요!'); savingsRecordNow(); }, function () { fallbackCopy(full); });
    } else {
      fallbackCopy(full);
    }
  }

  /* 친구에게 공유 — 앱은 Capacitor 네이티브 공유 시트, 웹은 Web Share API, 없거나 실패하면 복사 */
  function shareToFriend() {
    var p = sharePayload();
    mwotaShare({ title: p.title, text: p.text, url: p.url, dialogTitle: '친구에게 공유' }).then(function (r) {
      if (r.cancelled) { return; }
      if (r.ok) { savingsRecordNow(); }
      if (r.method === 'clipboard') {
        toast(r.ok ? '링크와 요약을 복사했어요!' : '주소창의 링크를 복사해 주세요');
      }
    });
  }

  /* 메뉴의 '현재 비교 링크 복사' — 같은 요약을 그대로 복사 */
  function share() {
    copyShare();
  }

  /* ================= 카카오맵 · 위치 검색 ================= */
  var GEO = { from: null, via: null, to: null };
  /* 좌표 없이 주소 이름만 저장한 구간(직접 입력)에서 입력칸에 보여줄 이름 */
  var GEO_LBL = { from: '', via: '', to: '' };
  var VIA_OPEN = false;
  var GEO_ROWS = [
    { k: 'from', inp: 'geoFrom', clr: 'clrFrom', hint: 'hFrom', ph: '출발지를 고르세요' },
    { k: 'to',   inp: 'geoTo',   clr: 'clrTo',   hint: 'hTo', ph: '도착지를 고르세요' }
  ];
  /* 칸을 누르면 지금 정해진 이름은 placeholder로만 남기고 입력값을 비운다 (2026-12-03 · 새로 검색) */
  var GEO_EDIT = {};
  /* 칸 값을 코드로 되돌려 넣은 직후 — 그때 따라오는 change로 장소가 바뀌지 않게 한다 */
  var GEO_SET_VAL = {};
  var GEO_ROW_PH = { from: '출발지를 고르세요', via: '경유지를 고르세요', to: '도착지를 고르세요' };
  function phOf(k) { return (k === 'from') ? GEO_ROW_PH.from : ((k === 'to') ? GEO_ROW_PH.to : GEO_ROW_PH.via); }
  /* 경유지 여러 곳 — GEO_VIAS가 순서의 기준. GEO.via는 첫 경유지(예전 저장 구간·공유 코드 호환) */
  var GEO_VIAS = [];
  var VIA_MAX = 5;
  function viaKeyOf(i) { return 'via' + i; }
  function isViaKey(k) { return /^via[0-9]+$/.test(String(k)); }
  function viaIdxOf(k) { return parseInt(String(k).slice(3), 10); }
  function fieldElOf(k) { return $(k === 'from' ? 'rtFieldFrom' : (k === 'to' ? 'rtFieldTo' : ('rtFieldVia' + viaIdxOf(k)))); }
  /* 한 칸이라도 고쳐 쓰는 중이면 카드에 is-editing — ⇄ 바꾸기 버튼을 감춰 입력칸이 폭을 다 쓴다 */
  function syncEditState() {
    var rows = $('rtRows');
    if (!rows || !rows.classList) { return; }
    var keys = geoKeys(), any = false, i;
    for (i = 0; i < keys.length; i++) { if (GEO_EDIT[keys[i]]) { any = true; break; } }
    if (any) { rows.classList.add('is-editing'); } else { rows.classList.remove('is-editing'); }
  }
  function geoOf(k) {
    if (k === 'from') { return GEO.from; }
    if (k === 'to') { return GEO.to; }
    var i = viaIdxOf(k);
    return (i >= 0 && i < GEO_VIAS.length) ? GEO_VIAS[i] : null;
  }
  function setGeoOf(k, g) {
    if (k === 'from') { GEO.from = g; }
    else if (k === 'to') { GEO.to = g; }
    else { var i = viaIdxOf(k); if (i >= 0 && i < GEO_VIAS.length) { GEO_VIAS[i] = g; } }
    GEO.via = GEO_VIAS[0] || null;
    VIA_OPEN = GEO_VIAS.length > 0;
  }
  /* 출발 → 경유지들 → 도착 순서의 키·좌표 */
  function geoKeys() {
    var out = ['from'], i;
    for (i = 0; i < GEO_VIAS.length; i++) { out.push(viaKeyOf(i)); }
    out.push('to');
    return out;
  }
  function geoPts() {
    var out = [], i;
    if (GEO.from) { out.push(GEO.from); }
    for (i = 0; i < GEO_VIAS.length; i++) { if (GEO_VIAS[i]) { out.push(GEO_VIAS[i]); } }
    if (GEO.to) { out.push(GEO.to); }
    return out;
  }
  function setVias(arr) {
    GEO_VIAS = [];
    if (arr && arr.length) { for (var i = 0; i < arr.length; i++) { if (arr[i]) { GEO_VIAS.push(arr[i]); } } }
    GEO.via = GEO_VIAS[0] || null;
    VIA_OPEN = GEO_VIAS.length > 0;
  }
  var GEO_RECENT_KEY = 'trip.recentPlaces.v1';
  var GEO_TAP = null;   /* 칸을 누른 손가락/마우스 위치 — pointerup이 탭인지 스크롤인지 가른다 */
  var K = {
    ready: false, fail: false, bound: false,
    map: null, geocoder: null, places: null, line: null, circle: null, area: null,
    mk: { from: null, via: null, to: null }, ov: { from: null, via: null, to: null }, ovBelow: {}
  };
  var AC = { from: [], via: [], to: [] };
  var AC_CUR = { from: -1, via: -1, to: -1 };
  var AC_TIMER = { from: null, via: null, to: null };
  /* 이번 세션에서만 쓰는 검색 결과 캐시 (질문→결과). 새로 열면 사라진다. */
  var AC_CACHE = {};
  var AC_SEQ = { from: 0, via: 0, to: 0 };
  function acSeqNext(k) { var n = (AC_SEQ[k] || 0) + 1; AC_SEQ[k] = n; return n; }
  function acCacheGet(q) {
    var v = AC_CACHE['k:' + String(q).toLowerCase()];
    return v || null;
  }
  function acCacheSet(q, items) {
    var n = 0;
    for (var x in AC_CACHE) { if (AC_CACHE.hasOwnProperty(x)) { n++; } }
    if (n > 60) { AC_CACHE = {}; }
    AC_CACHE['k:' + String(q).toLowerCase()] = items;
  }
  function acSpin(w, on) {
    var inp = geoInput(w);
    var iw = inp && inp.parentNode;
    if (!iw || !iw.classList) { return; }
    if (on) { iw.classList.add('is-loading'); } else { iw.classList.remove('is-loading'); }
  }
  /* 지금 열려 있는 추천 목록 (from/via0/to …) — 키보드가 올라오면 높이를 다시 맞춘다 */
  var AC_OPEN_W = '';
  /* 검색 상자를 히스토리에 쌓았는지 — 아이폰 뒤로가기 스와이프로 닫기 */
  var AC_SHEET = false;
  /* 어느 검색칸에 커서가 있는지 (검색 중에는 지도 위 알약을 숨긴다) */
  var GEO_FOCUS = '';

  function syncGoCheap() {
    /* 지도 알약(z-index 위에 떠 있던 버튼)을 없애면서 숨김 처리도 필요 없어졌다. */
    var el = $('btnGoCompare');
    if (!el) { return; }
    el.className = 'cheapbar';
  }

  function escHtml(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function hasKakao() {
    return typeof kakao !== 'undefined' && !!kakao && !!kakao.maps &&
      typeof kakao.maps.Map === 'function' && !!kakao.maps.services;
  }

  function geoInput(k) { return $(k === 'from' ? 'geoFrom' : (k === 'to' ? 'geoTo' : ('geoVia' + viaIdxOf(k)))); }
  function acBox(k) { return $(k === 'from' ? 'acFrom' : (k === 'to' ? 'acTo' : ('acVia' + viaIdxOf(k)))); }
  function postLabel(k) {
    if (k === 'from') { return '출발지'; }
    if (k === 'to') { return '도착지'; }
    return (GEO_VIAS.length > 1) ? ('경유지 ' + (viaIdxOf(k) + 1)) : '경유지';
  }
  function clearElOf(k) { return $(k === 'from' ? 'clrFrom' : (k === 'to' ? 'clrTo' : ('clrVia' + viaIdxOf(k)))); }
  function hintElOf(k) { return $(k === 'from' ? 'hFrom' : (k === 'to' ? 'hTo' : '')); }

  /* ---------- 칸을 누르면 새로 검색 (2026-12-03) ----------
     이미 정해진 이름·이전에 친 글자가 칸에 남아 있으면 그 위에 이어 쓰게 되어 불편하다.
     누른 순간 입력값을 비우고, 정해진 이름은 회색 placeholder로만 남긴다. */
  function geoReadRecentPlaces() {
    try {
      var raw = sessGet(GEO_RECENT_KEY);
      var obj = raw ? JSON.parse(raw) : null;
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) { return {}; }
  }
  /* 칸별 최근 장소 — 따로 저장한 목록이 없으면 최근 검색 구간(trip.recent.v1)에서 이름만 가져온다 */
  function geoRecentList(w) {
    var out = [], seen = {}, i;
    var push = function (it) {
      if (!it || !it.name || !isFinite(it.lat) || !isFinite(it.lng)) { return; }
      var key = String(it.name);
      if (seen[key]) { return; }
      seen[key] = 1; out.push(it);
    };
    var saved = geoReadRecentPlaces()[w];
    if (saved && typeof saved.length === 'number') { for (i = 0; i < saved.length; i++) { push(saved[i]); } }
    try {
      var raw = sessGet('trip.recent.v1');
      var routes = raw ? JSON.parse(raw) : [];
      if (raw && !(routes && typeof routes.length === 'number')) { routes = []; }
      for (i = 0; i < routes.length; i++) {
        var r = routes[i] || {};
        if (w === 'from') { push({ name: r.fn, addr: '', lat: r.fla, lng: r.fln }); }
        else { push({ name: r.tn, addr: '', lat: r.tla, lng: r.tln }); }
      }
    } catch (e) {}
    return out.slice(0, 5);
  }
  function geoRecentRemember(w, g) {
    try {
      if (!g || !g.name || !isFinite(g.lat) || !isFinite(g.lng) || g.kind === '내 위치') { return; }
      var all = geoReadRecentPlaces();
      var arr = (all[w] && typeof all[w].length === 'number') ? all[w] : [];
      var out = [], i;
      for (i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (!it || !it.name) { continue; }
        if (String(it.name) === String(g.name)) { continue; }
        out.push(it);
      }
      out.unshift({ name: String(g.name), addr: String(g.addr || ''), lat: Number(g.lat), lng: Number(g.lng) });
      all[w] = out.slice(0, 5);
      sessSet(GEO_RECENT_KEY, JSON.stringify(all));
    } catch (e) {}
  }
  /* 누른 직후: 입력값을 비우고, 정해진 이름을 placeholder로만 남긴다.
     최근 검색 목록은 화면에서 뺐다(2026-12-03) — 바로 그 자리에서 새로 검색한다. */
  function geoBeginEdit(k) {
    if (GEO_EDIT[k]) { return; }
    var inp = geoInput(k);
    if (!inp) { return; }
    var g = geoOf(k);
    var name = (k === 'from') ? GEO_LBL.from : (k === 'to' ? GEO_LBL.to : '');
    var label = String(inp.value || '').replace(/^\s+|\s+$/g, '') || (g ? String(g.name || '') : (name || ''));
    GEO_EDIT[k] = true;
    inp.value = '';
    inp.placeholder = label || phOf(k);
    try { if (typeof inp.setSelectionRange === 'function') { inp.setSelectionRange(0, 0); } } catch (e) {}
    var fd = fieldElOf(k);
    if (fd && fd.classList) { fd.classList.add('is-on'); }
    syncEditState();
    closeAc(k);
    syncGoCheap();
  }
  /* 칸에서 빠져나올 때: 아무것도 안 쳤으면 정해진 이름을 그대로 되돌려 보여준다 */
  function geoEndEdit(k) {
    if (!GEO_EDIT[k]) { return; }
    GEO_EDIT[k] = false;
    var inp = geoInput(k);
    var fd = fieldElOf(k);
    if (fd && fd.classList) { fd.classList.remove('is-on'); }
    syncEditState();
    if (!inp) { return; }
    inp.placeholder = phOf(k);
    var q = String(inp.value || '').replace(/^\s+|\s+$/g, '');
    var g = geoOf(k);
    if (!q || !g || String(g.name) !== q) { syncGeoInputs(); }
  }

  /* 검색 결과·주소에서 보여줄 짧은 이름 (시/도 + 구/군 + 도로명 정도) */
  function shortAddr(a) {
    var s = String(a || '').replace(/^대한민국\s*/, '').replace(/\s+/g, ' ').trim();
    var t = s ? s.split(' ') : [];
    if (t.length > 3) { return t.slice(0, 3).join(' '); }
    return s;
  }

  function syncPresetGeo() {
    var p = TRIP_PRESETS[S.trip.preset];
    GEO_LBL.from = ''; GEO_LBL.via = ''; GEO_LBL.to = '';
    if (p && p.from && p.to) {
      GEO.from = { name: p.from.name, addr: '', lat: p.from.lat, lng: p.from.lng, kind: '빠른 구간' };
      GEO.to = { name: p.to.name, addr: '', lat: p.to.lat, lng: p.to.lng, kind: '빠른 구간' };
    } else {
      GEO.from = null; GEO.to = null;
    }
    syncGeoInputs();
  }

  /* 한 칸(출발지·경유지·도착지)의 값·지우기 버튼·부제를 지금 상태로 맞춘다 */
  function syncField(k, ph) {
    var g = geoOf(k);
    var name = (k === 'from') ? GEO_LBL.from : (k === 'to' ? GEO_LBL.to : '');
    var label = g ? g.name : (name || '');
    var inp = geoInput(k), clr = clearElOf(k), h = hintElOf(k), fd = fieldElOf(k);
    if (inp) {
      /* 고쳐 쓰는 중인 칸은 입력값을 건드리지 않는다 — 정해진 이름은 placeholder로만 보인다 */
      if (GEO_EDIT[k]) { inp.placeholder = label || ph || ''; }
      else {
        if (String(inp.value || '') !== String(label || '')) { GEO_SET_VAL[k] = true; }
        inp.value = label; inp.placeholder = ph || '';
      }
    }
    if (clr) { clr.hidden = !(label || String((inp && inp.value) || '').trim()); }
    if (fd && fd.classList) {
      if (GEO_EDIT[k]) { fd.classList.add('is-on'); } else { fd.classList.remove('is-on'); }
    }
    syncEditState();
    if (h) {
      /* 내 위치는 이름이 도로명+번지라 부제에 동 이름을, 정확도가 나쁘면 한 줄 더 보여 준다 */
      var sub = '';
      if (g) {
        if (g.kind === '내 위치') {
          if (g.dong && String(g.name).indexOf(g.dong) !== 0) { sub = g.dong; }
        } else if (g.addr && g.addr !== g.name && String(g.name).indexOf(g.addr) < 0) { sub = g.addr; }
      }
      var warn = (k === 'from' && g && g.kind === '내 위치' && HOME.acc && HOME.acc > 500) ? '위치 정확도 낮음 · 대략적인 위치예요' : '';
      if (!g || (!sub && !warn)) { h.hidden = true; h.innerHTML = ''; }
      else {
        h.hidden = false;
        h.innerHTML = (sub ? ('<b>' + escHtml(g.name) + '</b> · ' + escHtml(sub)) : ('<b>' + escHtml(g.name) + '</b>'))
          + (warn ? '<span class="geo-acc">' + escHtml(warn) + '</span>' : '');
      }
    }
  }

  /* 경유지 줄 — '+ 경유지'를 누른 그 순간 출발지와 도착지 사이에 생긴다 */
  function viaRowHtml(i, n) {
    var k = viaKeyOf(i);
    var lab = (n > 1) ? ('경유지 ' + (i + 1)) : '경유지';
    return '<div class="rt-field" id="rtFieldVia' + i + '" data-k="' + k + '" data-via="' + i + '">' +
      '<div class="rt-vlab"><label class="rt-k" for="geoVia' + i + '">' + lab + '</label>' +
      '<button class="rt-vdel" type="button" data-vdel="' + i + '" aria-label="' + lab + ' 삭제" title="' + lab + ' 삭제">' +
      '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button></div>' +
      '<div class="rt-gw">' +
        '<input class="rt-in" id="geoVia' + i + '" type="text" autocomplete="off" spellcheck="false" placeholder="경유지를 고르세요" aria-autocomplete="list" aria-expanded="false" aria-controls="acVia' + i + '">' +
        '<button class="rt-x" id="clrVia' + i + '" type="button" aria-label="' + lab + ' 지우기" hidden><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>' +
      '</div></div><span class="rt-div" aria-hidden="true"></span>';
  }

  /* 경유지 줄 수를 GEO_VIAS에 맞춘다 — 수가 같으면 그대로 두고(입력 중인 칸 보호) 이름만 고친다 */
  function syncViaRows() {
    var slot = $('rtViaRows');
    if (!slot) { return; }
    var n = GEO_VIAS.length;
    var have = slot.querySelectorAll('.rt-field[data-via]').length;
    if (have === n) {
      var labs = slot.querySelectorAll('.rt-field[data-via] .rt-k');
      for (var q = 0; q < labs.length; q++) { labs[q].textContent = (n > 1) ? ('경유지 ' + (q + 1)) : '경유지'; }
      return;
    }
    var html = '', i;
    for (i = 0; i < n; i++) { html += viaRowHtml(i, n); }
    slot.innerHTML = html;
    /* 경유지용 검색 결과 상자 — #rtSug 안에 붙인다 */
    var sug = $('rtSug');
    if (sug) {
      var olds = sug.querySelectorAll('ul.ac[data-via]');
      for (i = 0; i < olds.length; i++) { olds[i].parentNode.removeChild(olds[i]); }
      for (i = 0; i < n; i++) {
        var ul = document.createElement('ul');
        ul.className = 'ac';
        ul.id = 'acVia' + i;
        ul.setAttribute('role', 'listbox');
        ul.setAttribute('data-k', viaKeyOf(i));
        ul.setAttribute('data-via', '1');
        ul.setAttribute('aria-label', '경유지 ' + (i + 1) + ' 검색 결과');
        sug.appendChild(ul);
      }
    }
    for (i = 0; i < n; i++) { bindGeoField(viaKeyOf(i)); }
    var dels = slot.querySelectorAll('[data-vdel]');
    for (i = 0; i < dels.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function (ev) {
          if (ev.preventDefault) { ev.preventDefault(); }
          if (ev.stopPropagation) { ev.stopPropagation(); }
          removeVia(Number(btn.getAttribute('data-vdel')));
        });
      })(dels[i]);
    }
    layoutSwap();
  }

  function syncGeoInputs() {
    syncViaRows();
    var i;
    for (i = 0; i < GEO_ROWS.length; i++) { syncField(GEO_ROWS[i].k, GEO_ROWS[i].ph); }
    for (i = 0; i < GEO_VIAS.length; i++) { syncField(viaKeyOf(i), '경유지를 고르세요'); }
    layoutSwap();
  }

  /* ⇄ 바꾸기 버튼은 도착지 줄 오른쪽에 붙는다 — 경유지 줄이 늘고 줄어도 자리가 어긋나지 않게 */
  function layoutSwap() {
    var sw = $('btnSwap'), f = $('rtFieldTo'), rows = $('rtRows');
    if (!sw || !f || !rows || !rows.getBoundingClientRect) { return; }
    var rr = rows.getBoundingClientRect(), fr = f.getBoundingClientRect();
    var top = Math.round(fr.top - rr.top + (fr.height / 2) - 17);
    sw.style.top = top + 'px';
  }

  /* ---------- 검색 (주소 + 장소) ---------- */
  function showAcMsg(w, msg) {
    var box = acBox(w), inp = geoInput(w);
    AC[w] = []; AC_CUR[w] = -1;
    if (!box) { return; }
    box.innerHTML = '<li class="ac-empty">' + escHtml(msg) + '</li>';
    box.className = 'ac is-on';
    AC_OPEN_W = w;
    fitAc(w);
    syncGoCheap();
    if (inp) { inp.setAttribute('aria-expanded', 'true'); }
  }

  function closeAc(w) {
    var box = acBox(w), inp = geoInput(w);
    if (box) { box.className = 'ac'; box.innerHTML = ''; box.style.maxHeight = ''; }
    AC[w] = []; AC_CUR[w] = -1;
    if (AC_OPEN_W === w) { AC_OPEN_W = ''; }
    if (inp) { inp.setAttribute('aria-expanded', 'false'); }
    syncSugPanel();
    syncGoCheap();
  }

  function closeAllAc() {
    var keys = geoKeys(), i;
    for (i = 0; i < keys.length; i++) { closeAc(keys[i]); }
    var panel = $('rtSug');
    if (panel) { panel.hidden = true; }
  }

  /* 검색 결과 상자(#rtSug)를 지금 검색 중인 줄 바로 아래에 붙인다.
     상자는 카드 위에 겹쳐 뜨므로 줄이 밀리지 않고, 높이는 탭바·키보드 위까지만 쓴다. */
  function syncSugPanel() {
    var panel = $('rtSug');
    if (!panel) { return; }
    var onList = panel.querySelectorAll('ul.ac.is-on');
    if (!onList.length) {
      panel.hidden = true;
      if (AC_SHEET) { AC_SHEET = false; try { sheetHistPop('rtAc'); } catch (e) {} }
      return;
    }
    if (!AC_SHEET) { AC_SHEET = true; try { sheetHistPush('rtAc'); } catch (e) {} }
    var ul = onList[0];
    var k = ul.getAttribute('data-k');
    var fd = fieldElOf(k), card = $('mapCard');
    if (!fd || !card || !fd.getBoundingClientRect || !card.getBoundingClientRect) { panel.hidden = true; return; }
    var fr = fd.getBoundingClientRect(), cr = card.getBoundingClientRect();
    panel.hidden = false;
    panel.style.top = Math.round(fr.bottom - cr.top) + 'px';
    var vv = (typeof window !== 'undefined' && window.visualViewport) ? window.visualViewport : null;
    var bottom = vv ? (vv.offsetTop + vv.height) : ((typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 812);
    var tb = document.querySelector('.tabbar');
    if (tb && tb.getBoundingClientRect) {
      var tr = tb.getBoundingClientRect();
      if (tr.top > 0 && tr.top < bottom) { bottom = tr.top; }
    }
    var room = bottom - fr.bottom - 14;
    ul.style.maxHeight = Math.round(Math.max(126, Math.min(318, room))) + 'px';
    var i;
    for (i = 0; i < onList.length; i++) { if (onList[i] !== ul) { onList[i].className = 'ac'; } }
  }

  function fitAc(w) { syncSugPanel(); }

  /* ---------- 검색 결과 줄 세우기 — 이름이 잘 맞는 것 먼저, 같은 조건이면 지금 있는 곳에서 가까운 것 먼저 ----------
     '서면'처럼 전국에 여럿 있는 이름을 치면 충남 서천군 서면 같은 먼 행정구역이 맨 위에 오던 것을,
     카카오가 준 정확도 순서는 그대로 두고 거리로 한 번 더 줄을 세워 바로잡는다. */
  function acNorm(t) { return String(t || '').replace(/\s+/g, '').toLowerCase(); }

  /* 0 똑같음 · 1 이름이 검색어로 시작(주소는 '경남 창원시'처럼 지역 이름이 검색어로 시작) ·
     2 이름 안에 들어 있음 · 3 낱말이 전부 주소까지 들어 있음 · 4 그 밖 */
  function acNameTier(q, it) {
    var qn = acNorm(q), nm = acNorm(it && it.name), toks, words = [], hay, i, j;
    if (!qn) { return 4; }
    if (nm === qn) { return 0; }
    if (nm.indexOf(qn) === 0) { return 1; }
    if (it && it.kind === '주소') {
      toks = String(it.name || '').replace(/\s+/g, ' ').split(' ');
      for (i = 0; i < toks.length; i++) {
        if (toks[i] && acNorm(toks[i]).indexOf(qn) === 0) { return 1; }
      }
    }
    if (nm.indexOf(qn) >= 0) { return 2; }
    toks = String(q || '').replace(/\s+/g, ' ').replace(/^ | $/g, '').split(' ');
    for (i = 0; i < toks.length; i++) { if (acNorm(toks[i])) { words.push(acNorm(toks[i])); } }
    if (words.length > 1) {
      hay = acNorm(String(it.name || '') + ' ' + String(it.addr || ''));
      for (j = 0; j < words.length; j++) { if (hay.indexOf(words[j]) < 0) { return 4; } }
      return 3;
    }
    return 4;
  }

  /* 기준 좌표에서의 거리 단계 — 10·30·80·200km 로 나눠 서열만 매긴다(정확도 순서를 흔들지 않게) */
  function acKmStep(ref, it) {
    if (!ref || !it || !isNum(it.lat) || !isNum(it.lng)) { return 0; }
    var km = haversineKm(ref, it);
    return km <= 10 ? 0 : km <= 30 ? 1 : km <= 80 ? 2 : km <= 200 ? 3 : 4;
  }

  /* 검색 기준 좌표 — 도착·경유를 찾을 때는 출발지, 그다음 지금 위치, 지도 중심.
     아무것도 없으면 null 을 돌려 거리 가중 없이 카카오 정확도 순서만 쓴다. */
  function acRefPoint(w) {
    var c = null, cc;
    if (w !== 'from' && GEO.from && isNum(GEO.from.lat) && isNum(GEO.from.lng)) { c = GEO.from; }
    if (!c && HOME.last && isNum(HOME.last.lat) && isNum(HOME.last.lng)) { c = HOME.last; }
    if (!c) {
      try {
        if (K.map && typeof K.map.getCenter === 'function') {
          cc = K.map.getCenter();
          if (cc && isNum(cc.getLat()) && isNum(cc.getLng())) { c = { lat: cc.getLat(), lng: cc.getLng() }; }
        }
      } catch (e) { c = null; }
    }
    return (c && isNum(c.lat) && isNum(c.lng)) ? { lat: Number(c.lat), lng: Number(c.lng) } : null;
  }

  /* ---------- 전국 동네 좌표 사전 (window.DONG_DICT) ----------
     시·군·구별 묶음 + 기준점 대비 정수(1/10000도)로 심어 두고, 처음 쓸 때 펼친다.
     {"서울 성동구":[375436,1270428,"성수동1가\t0\t0|성수동2가\t120\t120"]} — tools/dong-dict/emit.py
     카카오가 막혔거나 늦게 붙는 곳(지하·비행기모드·미니앱 웹뷰 등)에서도
     ‘여좌동’·‘성수동’·‘둔산동’ 같은 동·읍·면 이름이 바로 후보로 뜨게 한다. */
  var DONG_ALL = null;
  function readDongDict() {
    if (DONG_ALL) { return DONG_ALL; }
    var o = (typeof window !== 'undefined' && window.DONG_DICT) || null, out = [];
    DONG_ALL = out;
    if (!o) { return out; }
    for (var city in o) {
      if (!Object.prototype.hasOwnProperty.call(o, city)) { continue; }
      var v = o[city];
      if (!v || v.length < 3) { continue; }
      var bl = +v[0], bg = +v[1], list = String(v[2]).split('|');
      for (var i = 0; i < list.length; i++) {
        if (!list[i]) { continue; }
        var p = list[i].split('\t');
        out.push({ name: p[0], addr: city, lat: (bl + (+p[1])) / 1e4, lng: (bg + (+p[2])) / 1e4, kind: '지역' });
      }
    }
    return out;
  }

  /* 같은 이름이 전국에 몇 곳인지 — ‘중앙동’이 전국에 34곳이에요 같은 안내에 쓴다 */
  var DONG_NAME_CNT = {};
  function dongNameCount(nm) {
    var k = acNorm(nm);
    if (DONG_NAME_CNT[k] == null) {
      var all = readDongDict(), n = 0;
      for (var i = 0; i < all.length; i++) { if (acNorm(all[i].name) === k) { n++; } }
      DONG_NAME_CNT[k] = n;
    }
    return DONG_NAME_CNT[k];
  }
  function dongSameCount(q) { return acNorm(q) ? dongNameCount(q) : 0; }

  /* 같은 이름이 여럿이면 사람들이 실제로 찾는 곳부터 — 서울 → 경기·인천 → 광역시 → 그 밖 */
  var DONG_TIER = { '서울': 0, '경기': 1, '인천': 1, '부산': 2, '대구': 2, '광주': 2, '대전': 2, '울산': 2, '세종': 2 };
  function dongTier(city) { var h = String(city || '').split(' ')[0]; return DONG_TIER[h] == null ? 3 : DONG_TIER[h]; }
  /* 시·도 이름만 쳤을 때 중심점을 줄 이름들 */
  var DONG_PROV = { '서울': 1, '부산': 1, '대구': 1, '인천': 1, '광주': 1, '대전': 1, '울산': 1, '세종': 1,
    '경기': 1, '강원': 1, '충북': 1, '충남': 1, '전북': 1, '전남': 1, '경북': 1, '경남': 1, '제주': 1 };

  /* 검색어에 맞는 동·읍·면·시군구 후보 — 이름이 잘 맞는 것 → 가까운 곳 → 큰 도시 순.
     낱말을 띄어 쓴 입력(‘진해 여좌동’, ‘부산 중앙동’)도 마지막 낱말을 이름으로 본다. */
  function dongCandidates(q, ref) {
    var all = readDongDict(), qn = acNorm(q), out = [];
    if (!all.length || qn.length < 2) { return out; }
    var toks = String(q || '').replace(/^\s+|\s+$/g, '').split(/\s+/).map(acNorm).filter(Boolean);
    var lastTok = toks.length ? toks[toks.length - 1] : qn;
    var i, t, p, at, ok;
    for (i = 0; i < all.length; i++) {
      var d = all[i], nn = acNorm(d.name), full = acNorm(d.addr + ' ' + d.name);
      ok = true; at = -1;
      for (t = 0; t < toks.length; t++) {
        p = full.indexOf(toks[t]);
        if (p < 0) { ok = false; break; }
        if (at < 0 || p < at) { at = p; }
      }
      if (!ok) { continue; }
      /* 0 이름이 꼭 맞음 · 1 이름이 검색어로 시작 · 2 이름 안에 들어 있음 · 3 그 밖(주소만 맞음) */
      var nameHit = (nn === qn || nn === lastTok) ? 0 : (nn.indexOf(lastTok) === 0 ? 1 : (nn.indexOf(lastTok) > 0 ? 2 : 3));
      out.push({ d: d, nm: nameHit, exact: (nn === qn || nn === lastTok) ? 0 : 1, len: nn.length, tier: dongTier(d.addr), at: at, i: i });
    }
    if (!out.length) { return out; }
    var best = 3;
    for (i = 0; i < out.length; i++) { if (out[i].nm < best) { best = out[i].nm; } }
    /* 이름이 하나도 안 맞고 주소(시·도)만 걸린 경우는 후보로 치지 않는다 —
       ‘부산’처럼 시 이름만 친 때 부산 동네 수백 개가 쏟아지는 것을 막는다.
       다만 ‘서울’·‘부산’처럼 시·도 이름만 친 경우는 그 시·도의 중심 한 점을 준다. */
    if (best >= 3) {
      if (!DONG_PROV[qn]) { return []; }
      var sl = 0, sg = 0, sn = 0;
      for (i = 0; i < all.length; i++) {
        if (acNorm(String(all[i].addr).split(' ')[0]) !== qn) { continue; }
        sl += all[i].lat; sg += all[i].lng; sn++;
      }
      if (!sn) { return []; }
      var pn = String(q || '').replace(/^\s+|\s+$/g, '');
      return [{ name: pn, addr: pn, lat: sl / sn, lng: sg / sn, kind: '지역', full: pn, dup: false }];
    }
    out = out.filter(function (r) { return r.nm === best; });
    if (ref) {
      for (i = 0; i < out.length; i++) {
        var it = out[i].d;
        out[i].km = Math.abs(it.lat - ref.lat) * 111 + Math.abs(it.lng - ref.lng) * 88;
      }
    }
    out.sort(function (a, b) {
      return a.exact - b.exact ||
        (a.km == null || b.km == null ? 0 : (a.km < 40 ? 0 : a.km < 120 ? 1 : 2) - (b.km < 40 ? 0 : b.km < 120 ? 1 : 2)) ||
        a.tier - b.tier || a.len - b.len || a.i - b.i;
    });
    var res = [];
    for (i = 0; i < out.length && i < 30; i++) {
      var dd = out[i].d;
      res.push({ name: dd.name, addr: dd.addr, lat: dd.lat, lng: dd.lng, kind: '지역',
        full: dd.addr + ' ' + dd.name, dup: dongNameCount(dd.name) > 1 });
    }
    return res;
  }

  function searchWhich(w, q, cb) {
    var items = [], seen = {}, pending = 2, ref = acRefPoint(w), i, j;
    /* ① 전국 동네 사전을 먼저 깔아 둔다 — 카카오가 0건이거나 늦어도 동·읍·면은 남는다 */
    var dongs = dongCandidates(q, ref);
    /* 카카오 주소가 사전에 이미 있는 동네를 또 주면(같은 곳) 한 줄로 남긴다 */
    function dongDupOf(it) {
      var k;
      if (!dongs.length || !it || it.kind !== '주소') { return false; }
      var toks = String(it.addr || '').replace(/\s+/g, ' ').replace(/^ | $/g, '').split(' ');
      if (toks.length < 2) { return false; }
      var tail = acNorm(toks[toks.length - 1]), hay = acNorm(it.addr || '');
      for (k = 0; k < dongs.length; k++) {
        var dn = acNorm(dongs[k].name);
        if (dn !== tail && dn !== acNorm(toks[toks.length - 2] + toks[toks.length - 1])) { continue; }
        var ct = dongs[k].addr.split(' '), cok = true;
        for (var m = 0; m < ct.length; m++) { if (hay.indexOf(acNorm(ct[m])) < 0) { cok = false; break; } }
        if (cok) { return true; }
      }
      return false;
    }
    function add(it) {
      if (!it || !isFinite(it.lat) || !isFinite(it.lng)) { return; }
      if (dongDupOf(it)) { return; }
      var key = it.lat.toFixed(4) + ',' + it.lng.toFixed(4), at = seen[key];
      if (at !== undefined) {
        /* 같은 자리면 이름이 더 잘 맞는 쪽을 남긴다 */
        if (acNameTier(q, it) < acNameTier(q, items[at])) { items[at] = it; }
        return;
      }
      seen[key] = items.length; items.push(it);
    }
    for (i = 0; i < dongs.length; i++) { add(dongs[i]); }
    /* ① 검색어와의 일치 → ② 기준 좌표에서의 거리 → ③ 기준이 있으면 지역(주소) 먼저, 없으면 장소 먼저 → ④ 카카오가 준 순서 */
    function rankItems(list) {
      var rows = [], out = [], r;
      for (i = 0; i < list.length; i++) {
        rows.push({ it: list[i], t: acNameTier(q, list[i]), d: acKmStep(ref, list[i]),
          k: (list[i].kind === '주소') ? 0 : 1, n: i });
      }
      rows.sort(function (a, b) {
        if (a.t !== b.t) { return a.t - b.t; }
        if (a.d !== b.d) { return a.d - b.d; }
        var ka = ref ? a.k : 1 - a.k, kb = ref ? b.k : 1 - b.k;
        if (ka !== kb) { return ka - kb; }
        return a.n - b.n;
      });
      for (j = 0; j < rows.length; j++) { out.push(rows[j].it); }
      return out;
    }
    function fin() {
      pending = pending - 1;
      if (pending === 0) { cb(rankItems(items).slice(0, 8)); }
    }
    function isOk(st) { return !!kakao.maps.services.Status && st === kakao.maps.services.Status.OK; }

    try {
      K.geocoder.addressSearch(q, function (res, st) {
        if (isOk(st) && res) {
          for (var i = 0; i < res.length; i++) {
            var r = res[i];
            var full = r.address_name ||
              (r.road_address && r.road_address.address_name) ||
              (r.address && r.address.address_name) || '';
            add({ name: shortAddr(full) || full, addr: full, lat: parseFloat(r.y), lng: parseFloat(r.x), kind: '주소' });
          }
        }
        fin();
      });
    } catch (e) { fin(); }

    try {
      K.places.keywordSearch(q, function (res, st) {
        if (isOk(st) && res) {
          for (var i = 0; i < res.length; i++) {
            var r = res[i];
            add({
              name: r.place_name, addr: r.road_address_name || r.address_name || '',
              lat: parseFloat(r.y), lng: parseFloat(r.x), kind: '장소'
            });
          }
        }
        fin();
      }, { size: 15 });
    } catch (e) { fin(); }
  }

  function renderAc(w, items) {
    var box = acBox(w), inp = geoInput(w), html = '', i;
    AC[w] = items || [];
    AC_CUR[w] = -1;
    if (!AC[w].length) { showAcMsg(w, '검색 결과가 없어요. 동·구 이름으로 다시 찾아보세요.'); return; }
    /* 같은 이름이 전국에 여럿이면(중앙동 34곳 등) 목록 맨 위에서 시·구를 보고 고르라고 알린다 */
    var q = String((inp && inp.value) || '').replace(/^\s+|\s+$/g, '');
    var same = q ? dongSameCount(q) : 0;
    if (same > 1) {
      html += '<li class="ac-lb" role="presentation">‘' + escHtml(q) + '’이 전국에 ' + same + '곳이에요 — 시·구를 보고 골라 주세요</li>';
    }
    for (i = 0; i < AC[w].length; i++) {
      var it = AC[w][i];
      html += '<li role="option" data-i="' + i + '">' +
        '<span class="ac-n"><b>' + escHtml(it.name) + '</b><em>' + escHtml(it.kind) + '</em></span>' +
        (it.addr && it.addr !== it.name ? '<span class="ac-a">' + escHtml(it.addr) + '</span>' : '') +
        '</li>';
    }
    if (box) { box.innerHTML = html; box.className = 'ac is-on'; }
    AC_OPEN_W = w;
    fitAc(w);
    syncGoCheap();
    if (inp) { inp.setAttribute('aria-expanded', 'true'); }
  }

  function markAc(w) {
    var box = acBox(w);
    if (!box) { return; }
    var lis = box.querySelectorAll('li[data-i]');
    for (var i = 0; i < lis.length; i++) {
      var on = (i === AC_CUR[w]);
      lis[i].className = on ? 'is-cur' : '';
      if (on && lis[i].scrollIntoView) { lis[i].scrollIntoView({ block: 'nearest' }); }
    }
  }

  function chooseAc(w, idx) {
    var it = AC[w] && AC[w][idx];
    if (!it) { return; }
    acSeqNext(w);
    acSpin(w, false);
    closeAc(w);
    /* 전국에 같은 이름이 여럿인 동네는 고른 뒤에도 ‘서울 관악구 중앙동’처럼 시·구를 남긴다 */
    setGeo(w, { name: (it.dup && it.full) ? it.full : it.name, addr: it.addr || it.name, lat: it.lat, lng: it.lng, kind: it.kind });
  }

  function manualSearch(w) {
    var inp = geoInput(w);
    var q = ((inp && inp.value) || '').trim();
    if (!q) { return; }
    if (!K.ready) {
      /* 지도 SDK가 없어도 전국 동네 사전으로 찾는다 — 엔터로 바로 고를 수 있게 */
      var local = calAcFallback(q);
      if (local.length) { renderAc(w, local); return; }
      toast('장소 검색을 불러오지 못했어요. 아래에서 거리를 직접 입력해 주세요.'); return;
    }
    showAcMsg(w, '찾는 중…');
    searchWhich(w, q, function (items) { renderAc(w, items); });
  }

  /* ---------- 좌표 상태 ---------- */
  function setGeo(k, g) {
    setGeoOf(k, g);
    if (k === 'from') { GEO_LBL.from = ''; }
    else if (k === 'to') { GEO_LBL.to = ''; }
    GEO_EDIT[k] = false;
    if (g && (k === 'from' || k === 'to')) { geoRecentRemember(k, g); }
    /* 출발을 직접 골랐으면 내 위치 자동 갱신을 멈춘다 */
    if (k === 'from' && (!g || g.kind !== '내 위치')) { HOME.following = false; homeWatchStop(); }
    /* 주소를 골랐으니 검색을 끝낸다 — 목록을 닫고 키보드도 내린다 */
    if (GEO_FOCUS === k) { GEO_FOCUS = ''; }
    closeAc(k);
    /* 새로 고른 구간은 항상 편도에서 시작 (왕복은 이번 세션에서 직접 고른 경우만) */
    S.trip.round = false;
    syncGeoInputs();
    recalcFromGeo();
    drawGeo();
    pushUrl();
    syncRouteUI();
    var inp = geoInput(k);
    if (inp && document.activeElement === inp && inp.blur) { try { inp.blur(); } catch (e) {} }
  }

  /* 출발·경유지들·도착을 차례로 이은 직선거리 합 */
  function geoStraightKm() {
    var pts = geoPts();
    var sum = 0;
    for (var j = 1; j < pts.length; j++) { sum += haversineKm(pts[j - 1], pts[j]); }
    return { sum: sum, n: pts.length };
  }

  /* 출발·도착이 모두 잇혔을 때만 거리·요금을 다시 계산한다 */
  function recalcFromGeo() {
    if (!GEO.from || !GEO.to) { return; }
    var g = geoStraightKm();
    var km = roadKmFromStraight(g.sum);
    S.trip.km = km;
    /* 지도에서 고른 구간은 공시 요금이 없으니 '직접 입력'으로 본다 */
    S.trip.preset = 'custom';
    DIST.src = 'approx'; DIST.key = ''; DIST.min = 0; DIST.live = null;
    applyFares(km);
    writeInputs();
    render();
    fetchRoadKm(GEO.from, GEO_VIAS, GEO.to);
  }

  /* 지금 GEO(출발·경유·도착)를 화면·계산·URL에 반영한다 — 최근 검색·이전 구간 되살리기 공통 */
  function applyGeoRoute() {
    VIA_OPEN = GEO_VIAS.length > 0;
    syncGeoInputs();
    if (GEO.from && GEO.to) { recalcFromGeo(); }
    else { writeInputs(); render(); }
    drawGeo();
    pushUrl();
    syncRouteUI();
    return true;
  }

  /* ---------- 내 위치 (기본 출발지 · 따라가기) 2026-12-03 ---------- */
  var HOME_KEY = 'trip.homePos.v1';
  var HOME = { watchId: null, last: null, pending: null, following: false, acc: null };
  function homePosLoad() {
    try {
      var raw = localStorage.getItem(HOME_KEY);
      var d = raw ? JSON.parse(raw) : null;
      if (!d || !isFinite(d.lat) || !isFinite(d.lng)) { return null; }
      return { name: String(d.name || '현재 위치'), addr: String(d.addr || ''), dong: String(d.dong || ''), lat: Number(d.lat), lng: Number(d.lng), savedAt: d.savedAt || 0 };
    } catch (e) { return null; }
  }
  function homePosSave(o) {
    try { localStorage.setItem(HOME_KEY, JSON.stringify(o)); } catch (e) {}
  }
  function homeIsDefaultFrom() {
    return !GEO.from || GEO.from.kind === '빠른 구간';
  }
  function homeIsFromMine() { return !!(GEO.from && GEO.from.kind === '내 위치'); }
  function homeApplyFrom(hp) {
    GEO.from = { name: hp.name || '현재 위치', addr: hp.addr || '', dong: hp.dong || '', lat: hp.lat, lng: hp.lng, kind: '내 위치' };
    GEO_LBL.from = '';
    if (GEO_FOCUS === 'from') { GEO_FOCUS = ''; }
    syncGeoInputs();
    recalcFromGeo();
    drawGeo();
    pushUrl();
    syncRouteUI();
  }
  /* 좌표 → 도로명 주소 이름 (카카오 역지오코딩, 못 찾으면 빈 문자열)
     이름은 도로명+건물번호(예: 용원로 123), 부제는 동 이름(예: 진해구 용원동).
     addr에는 전체 주소를 그대로 두고, 부제용 dong을 덧붙인다(trip.homePos.v1 구조 유지). */
  /* '부산광역시 서구 부민동3가 76-2' → '서구 부민동3가 76-2' (시·도 이름만 뗀다) */
  function homeAddrShort(t, city) {
    var parts = String(t || '').replace(/\s+/g, ' ').trim().split(' ');
    if (parts.length > 1 && (/(시|도)$/.test(parts[0]) || (city && String(city).indexOf(parts[0]) === 0))) { parts.shift(); }
    return parts.join(' ');
  }
  function homeNameShort(t) {
    var v = String(t || '').replace(/\s+/g, ' ').trim();
    return (v.length > 40) ? (v.slice(0, 40) + '…') : v;
  }
  function homeNameFromGeo(lat, lng, cb) {
    var done = false;
    function fin(name, addr, dong) { if (done) { return; } done = true; cb(homeNameShort(name), addr || '', dong || ''); }
    try {
      if (K.ready && K.geocoder && K.geocoder.coord2Address) {
        K.geocoder.coord2Address(lng, lat, function (res, st) {
          var r = (res && res.length) ? res[0] : null;
          if (!r) { fin('', '', ''); return; }
          var a = r.address || {};
          var ra = r.road_address || null;   /* 산·들처럼 도로명 주소가 없는 좌표는 null */
          var dong = [a.region_2depth_name, a.region_3depth_name].filter(Boolean).join(' ');
          var roadName = (ra && ra.road_name) ? String(ra.road_name) : '';
          var main = (ra && ra.main_building_no) ? String(ra.main_building_no) : '';
          var sub = (ra && ra.sub_building_no) ? String(ra.sub_building_no) : '';
          var num = main ? (main + (sub ? '-' + sub : '')) : '';
          var roadAddr = (ra && ra.address_name) ? String(ra.address_name) : '';
          var jibun = a.address_name ? String(a.address_name) : '';
          var under = (ra && String(ra.underground_yn || '').toUpperCase() === 'Y') ? '지하 ' : '';
          /* 도로명+번지 → 없으면 지번(시·도 이름은 떼고) → 없으면 동 이름 */
          var nm = (roadName && num) ? (roadName + ' ' + under + num) : (roadName || homeAddrShort(jibun, a.region_1depth_name) || dong);
          fin(nm, roadAddr || jibun || dong, dong);
        });
      } else { fin('', '', ''); }
    } catch (e) { fin('', '', ''); }
    if (typeof setTimeout === 'function') { setTimeout(function () { fin('', '', ''); }, 2600); }
  }
  /* 위치 한 건 반영. follow(따라가기)일 때는 100m 이상 움직였을 때만 이름을 새로 찾는다.
     좌표가 바뀌면 이전 이름을 재사용하지 않고 그 자리에서 다시 역지오코딩한다. */
  function homeOnPos(pos, follow, done) {
    if (!pos || !pos.coords) { return; }
    var lat = Number(pos.coords.latitude), lng = Number(pos.coords.longitude);
    if (!isFinite(lat) || !isFinite(lng)) { return; }
    var acc = Number(pos.coords.accuracy);
    var accWasRough = !!(HOME.acc && HOME.acc > 500);
    if (isFinite(acc) && acc > 0) { HOME.acc = Math.round(acc); }
    /* 정확도 안내가 켜지거나 꺼지는 순간에는 부제를 다시 그린다 */
    if (follow && homeIsFromMine() && accWasRough !== !!(HOME.acc && HOME.acc > 500)) { syncGeoInputs(); }
    var prev = HOME.last;
    if (prev && follow) {
      var moved = haversineKm({ lat: lat, lng: lng }, { lat: prev.lat, lng: prev.lng }) * 1000;
      if (moved < 100) { return; }   /* 100m 미만 변화는 무시 — 배터리·통신 아끼기 */
    }
    HOME.last = { lat: lat, lng: lng };
    var commit = function (name, addr, dong) {
      var hp = {
        name: name || (prev && prev.name) || '현재 위치',
        addr: addr || (prev && prev.addr) || '',
        dong: dong || (prev && prev.dong) || '',
        lat: lat, lng: lng, savedAt: Date.now()
      };
      homePosSave(hp);
      HOME.last = hp;
      HOME.pending = hp;
      if (follow) {
        if (!homeIsFromMine()) { HOME.following = false; }
        else { homeApplyFrom(hp); }
      }
      if (typeof done === 'function') { done(hp); }
    };
    /* SDK(지오코더)가 아직 준비 전이면 잠깐 뒤 한두 번 더 시도한다 */
    var geoTries = 0;
    function lookup() {
      homeNameFromGeo(lat, lng, function (name, addr, dong) {
        if (!name && geoTries < 2 && !(K.ready && K.geocoder) && typeof setTimeout === 'function') { geoTries++; setTimeout(lookup, 1200); return; }
        commit(name, addr, dong);
      });
    }
    lookup();
  }
  function homeWatchStart() {
    if (HOME.watchId !== null) { return; }
    if (typeof navigator === 'undefined' || !navigator.geolocation) { return; }
    try {
      HOME.watchId = navigator.geolocation.watchPosition(
        function (pos) { homeOnPos(pos, true); },
        function () {},
        { enableHighAccuracy: false, maximumAge: 45000, timeout: 25000 }
      );
    } catch (e) { HOME.watchId = null; }
  }
  function homeWatchStop() {
    if (HOME.watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      try { navigator.geolocation.clearWatch(HOME.watchId); } catch (e) {}
    }
    HOME.watchId = null;
  }
  /* 정확도 높은 위치를 한 번 — 정확도가 300m보다 나쁘면 짧게 두 번 더 시도한다.
     실패해도 조용히 넘어간다(권한 팝업·오류 안내 없음). */
  function homeRequestOnce(force, done) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { if (done) { done(null); } return; }
    var tries = 0;
    function attempt() {
      tries++;
      try {
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            var acc = Number(pos.coords.accuracy);
            if (isFinite(acc) && acc > 300 && tries < 3 && typeof setTimeout === 'function') { setTimeout(attempt, 1200); return; }
            homeOnPos(pos, false, function (hp) {
              if (hp && (force || homeIsFromMine() || homeIsDefaultFrom())) { homeApplyFrom(hp); homeWatchStart(); }
              if (done) { done(hp); }
            });
          },
          function () {
            if (tries < 2 && typeof setTimeout === 'function') { setTimeout(attempt, 1000); return; }
            if (done) { done(null); }
          },
          { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
        );
      } catch (e) { if (done) { done(null); } }
    }
    attempt();
  }
  /* '내 위치로' — 누를 때마다 새 좌표를 새로 역지오코딩한다(저장된 이름 재사용 안 함) */
  function homeUseNow() {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      homeRequestOnce(true, function (hp) {
        if (hp) { return; }
        var saved = homePosLoad();
        if (saved) { homeApplyFrom(saved); homeWatchStart(); }
      });
      return;
    }
    var hp = homePosLoad();
    if (hp) { homeApplyFrom(hp); homeWatchStart(); }
  }
  function homeInit() {
    var saved = homePosLoad();
    if (saved) { HOME.last = saved; }
    if (saved && homeIsDefaultFrom()) { homeApplyFrom(saved); homeWatchStart(); return; }
    if (!saved && homeIsDefaultFrom()) { homeRequestOnce(); return; }
    /* 저장된 이름이 동 단위던 시절 값이면 한 번 새로 찾아 도로명+번지로 맞춘다 */
    if (homeIsFromMine()) { homeRequestOnce(); }
  }

  /* ---------- 실제 도로 거리 (브라우저에서 바로 부를 수 있는 경로 조회, 실패하면 근사치) ---------- */
  var DIST = { src: 'public', min: 0, key: '', coords: null, live: null, at: 0 };
  /* 카카오모빌리티 길찾기 중계(Cloudflare Worker) — 키는 Worker 시크릿에만 있고 앱은 좌표만 보낸다 */
  var NAVI_WORKER = 'https://motta-navi.bnm1347-hue.workers.dev/directions';
  var NAVI_TTL = 5 * 60 * 1000;   /* 같은 구간은 5분간 다시 부르지 않는다 */
  var ROUTE_MEM = {};             /* key → {live, coords, at} */

  function naviPt(p) {
    return (p && isFinite(p.lng) && isFinite(p.lat)) ? (Number(p.lng).toFixed(5) + ',' + Number(p.lat).toFixed(5)) : '';
  }

  function naviWps(v) {
    var out = [], i;
    if (!v) { return ''; }
    if (Object.prototype.toString.call(v) === '[object Array]') {
      for (i = 0; i < v.length; i++) { if (v[i]) { out.push(naviPt(v[i])); } }
    } else { out.push(naviPt(v)); }
    return out.filter(function (s) { return !!s; }).join('|');
  }

  /* 지금 화면 구간에 맞는 카카오내비 실시간 값 — 거리가 다르면 쓰지 않는다 */
  function liveFor(km) {
    var L = DIST.live, i, pts = [], k;
    if (!L || !(L.distance > 0)) { return null; }
    if (GEO.from) { pts.push(GEO.from); }
    for (i = 0; i < GEO_VIAS.length; i++) { if (GEO_VIAS[i]) { pts.push(GEO_VIAS[i]); } }
    if (GEO.to) { pts.push(GEO.to); }
    k = [];
    for (i = 0; i < pts.length; i++) { k.push(pts[i].lng.toFixed(4) + ',' + pts[i].lat.toFixed(4)); }
    if (DIST.key !== k.join(';')) { return null; }
    if (km !== undefined && km !== null && Math.abs(toNum(km, 0) - L.distance / 1000) > 0.8) { return null; }
    return L;
  }

  function liveTollFor(km) {
    var L = liveFor(km);
    return (L && L.toll >= 0) ? L.toll : null;
  }

  function liveFareNow() {
    var L = liveFor(S.trip.km);
    if (!L || !(L.taxi > 0)) { return null; }
    return {taxi: L.taxi, toll: L.toll, distance: L.distance, duration: L.duration};
  }

  function distKey(f, v, t) {
    var pts = [], i;
    if (f) { pts.push(f); }
    if (v) {
      if (Object.prototype.toString.call(v) === '[object Array]') {
        for (i = 0; i < v.length; i++) { if (v[i]) { pts.push(v[i]); } }
      } else { pts.push(v); }
    }
    if (t) { pts.push(t); }
    var out = [];
    for (i = 0; i < pts.length; i++) { out.push(pts[i].lng.toFixed(4) + ',' + pts[i].lat.toFixed(4)); }
    return out.join(';');
  }

  function setDistBadge(txt) {
    var b = $('distBadge');
    if (b) {
      b.textContent = txt;
      b.hidden = !txt;
    }
    var ws = $('whereShareRow');
    if (ws) { ws.hidden = !txt; }
  }

  function applyRoadKm(km, min) {
    km = clampNum(Math.round(km), 5, 1200);
    DIST.src = 'real';
    DIST.min = Math.round(min || 0);
    S.trip.km = km;
    S.trip.preset = 'custom';
    applyFares(km);
    writeInputs();
    render();
    /* 실시간 톨비·거리로 바뀌면 안내 문구도 바로 맞춘다 */
    syncTollUI();
    updateMapStat();
    pushUrl();
  }

  /* 도로 경로 조회 — 카카오모빌리티(Worker) 실시간 경로를 먼저 쓰고,
     실패하면 OSRM 실측, 그것도 실패하면 직선×1.28 근사치를 그대로 둔다. */
  var ROAD_CTRL = null;

  function applyLiveRoute(key, live, coords, drawOnly) {
    if (DIST.key !== key) { return; }
    if (coords && coords.length >= 2) { DIST.coords = coords; drawGeo(); }
    if (drawOnly) { return; }
    /* 새로고침하며 주소에 실려 온 톨비가 방금 받은 실시간 톨비와 같으면 '직접 입력'이 아니라
       '자동'으로 되돌린다 — 링크 값 때문에 이후 실시간 톨비가 막히지 않게 */
    if (S.trip.tollAuto === false && S.trip.tollLinkKm !== undefined && S.trip.tollLinkKm !== null &&
        Math.abs(toNum(S.trip.tollLinkKm, 0) - live.distance / 1000) <= 1 &&
        Math.abs(toNum(S.trip.toll, 0) - toNum(live.toll, 0)) < 100) {
      S.trip.tollAuto = true;
      if (S.trip.evTollAuto === false) { S.trip.evTollAuto = true; }
      S.trip.tollLinkKm = null;
    }
    /* 카카오 duration 은 실시간 교통이 반영된 값이라 +22%·+10% 보정을 하지 않는다 */
    applyRoadKm(live.distance / 1000, live.duration / 60);
  }

  /* 폴백 — 공개 OSRM (좌표만 전송). 성공하면 실측 거리·경로, 실패하면 근사치 유지 */
  function fetchOsrmRoute(key, drawOnly) {
    var url = 'https://router.project-osrm.org/route/v1/driving/' + key + '?overview=simplified&geometries=geojson&alternatives=false';
    var ctrl = null, timer = null;
    try {
      if (typeof AbortController === 'function') {
        ctrl = new AbortController();
        ROAD_CTRL = ctrl;
      }
    } catch (e) { ctrl = null; }
    if (ctrl && typeof setTimeout === 'function') {
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 7000);
    }
    var opt = ctrl ? { signal: ctrl.signal } : undefined;
    try {
      fetch(url, opt).then(function (r) { return r.json(); }).then(function (j) {
        if (timer && typeof clearTimeout === 'function') { clearTimeout(timer); }
        acSpin('from', false); acSpin('to', false);
        if (DIST.key !== key) { return; }
        var rt = j && j.routes && j.routes[0];
        if (!rt || !isFinite(rt.distance) || rt.distance <= 0) { if (!drawOnly) { updateMapStat(); } return; }
        if (rt.geometry && rt.geometry.coordinates && rt.geometry.coordinates.length >= 2) {
          var pts = [];
          for (var i = 0; i < rt.geometry.coordinates.length; i++) {
            var c = rt.geometry.coordinates[i];
            pts.push([c[1], c[0]]);
          }
          DIST.coords = pts;
          drawGeo();
        }
        if (!drawOnly) {
          var rkm = rt.distance / 1000, rmin = rt.duration / 60;
          var adjMin = rmin * ((rkm <= 80 || rmin <= 70) ? 1.22 : 1.10);
          applyRoadKm(rkm, adjMin);
        }
      })['catch'](function () {
        if (timer && typeof clearTimeout === 'function') { clearTimeout(timer); }
        acSpin('from', false); acSpin('to', false);
        if (DIST.key !== key) { return; }
        if (!drawOnly) { updateMapStat(); }
      });
    } catch (e) { if (!drawOnly) { DIST.src = 'approx'; updateMapStat(); } }
  }

  function fetchRoadKm(f, v, t, drawOnly) {
    if (!f || !t) { return; }
    if (!drawOnly) { acSpin('from', true); acSpin('to', true); }
    if (!drawOnly && typeof window.saveRecentRoute === 'function') { window.saveRecentRoute(f, t); }
    if (typeof fetch !== 'function') { if (!drawOnly) { DIST.src = 'approx'; updateMapStat(); } return; }
    var key = distKey(f, v, t);
    if (DIST.key === key && DIST.src === 'real' && DIST.coords && DIST.coords.length >= 2) { return; }
    if (!drawOnly) { DIST.src = 'approx'; }
    if (DIST.key !== key) { DIST.coords = null; DIST.live = null; }
    DIST.key = key;

    /* 5분 메모리 캐시 — 화면을 오가며 같은 구간을 다시 물어도 Worker 를 부르지 않는다 */
    var memo = ROUTE_MEM[key];
    if (memo && (Date.now() - memo.at) < NAVI_TTL) {
      DIST.live = memo.live; DIST.at = memo.at;
      acSpin('from', false); acSpin('to', false);
      applyLiveRoute(key, memo.live, memo.coords, drawOnly);
      return;
    }

    var wps = naviWps(v);
    var url = NAVI_WORKER + '?origin=' + naviPt(f) + '&destination=' + naviPt(t) + (wps ? '&waypoints=' + wps : '');
    var ctrl = null, timer = null;
    try {
      if (typeof AbortController === 'function') {
        if (ROAD_CTRL) { try { ROAD_CTRL.abort(); } catch (e) {} }
        ctrl = new AbortController();
        ROAD_CTRL = ctrl;
      }
    } catch (e) { ctrl = null; }
    if (ctrl && typeof setTimeout === 'function') {
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 6500);
    }
    var opt = ctrl ? { signal: ctrl.signal } : undefined;
    try {
      fetch(url, opt).then(function (r) { return r.json(); }).then(function (j) {
        if (timer && typeof clearTimeout === 'function') { clearTimeout(timer); }
        if (DIST.key !== key) { return; }
        if (!j || !j.ok || !(j.distance > 0)) { throw new Error(j && j.error ? j.error : 'navi'); }
        var live = {distance: j.distance, duration: j.duration, toll: Math.max(0, toNum(j.toll, 0)), taxi: Math.max(0, toNum(j.taxi, 0)), at: Date.now()};
        var coords = [], i;
        if (j.roads && j.roads.length) {
          for (i = 0; i < j.roads.length; i++) {
            var c = j.roads[i];
            if (c && c.length >= 2 && isFinite(c[0]) && isFinite(c[1])) { coords.push([c[0], c[1]]); }
          }
        }
        DIST.live = live; DIST.at = live.at;
        ROUTE_MEM[key] = {live: live, coords: (coords.length >= 2 ? coords : null), at: live.at};
        /* 오래된 구간이 쌓이지 않게 80개를 넘으면 만료된 것부터 지운다 */
        var mk = [];
        for (var rk in ROUTE_MEM) { if (ROUTE_MEM.hasOwnProperty(rk)) { mk.push(rk); } }
        if (mk.length > 80) {
          for (var mi = 0; mi < mk.length; mi++) {
            if (Date.now() - ROUTE_MEM[mk[mi]].at > NAVI_TTL) { delete ROUTE_MEM[mk[mi]]; }
          }
        }
        acSpin('from', false); acSpin('to', false);
        applyLiveRoute(key, live, coords, drawOnly);
      })['catch'](function () {
        if (timer && typeof clearTimeout === 'function') { clearTimeout(timer); }
        if (DIST.key !== key) { return; }
        /* 카카오 실패 → OSRM 폴백. 실패한 값이 남아 요금에 섞이지 않게 지운다 */
        DIST.live = null;
        fetchOsrmRoute(key, drawOnly);
      });
    } catch (e) { if (!drawOnly) { DIST.src = 'approx'; updateMapStat(); } }
  }

  /* 출발지 ↔ 도착지 바꾸기 — 좌표까지 통째로 바꾸고 다시 계산한다.
     경유지 순서는 그대로 둔다(출발지·도착지만 자리를 맞바꾼다). */
  function swapGeo() {
    closeAllAc();
    GEO_EDIT.from = false;
    GEO_EDIT.to = false;
    var f = GEO.from, t = GEO.to;
    GEO.from = t;
    GEO.to = f;
    var lf = GEO_LBL.from;
    GEO_LBL.from = GEO_LBL.to;
    GEO_LBL.to = lf;
    S.trip.round = false;
    syncGeoInputs();
    if (GEO.from && GEO.to) { recalcFromGeo(); } else { render(); }
    drawGeo();
    pushUrl();
    syncRouteUI();
    if (GEO.from && GEO.to) { toast('출발지와 도착지를 바꿨어요'); }
    else { toast('바꿀 출발지·도착지를 먼저 골라 주세요'); }
  }

  /* '+ 경유지' — 누른 그 순간 출발지와 도착지 사이에 빈 경유지 줄이 생기고 바로 검색된다 */
  function addStop() {
    if (GEO_VIAS.length >= VIA_MAX) { toast('경유지는 ' + VIA_MAX + '곳까지 넣을 수 있어요'); return; }
    if (GEO_EDIT.from || GEO_EDIT.to) { /* 검색 중이면 먼저 접는다 */ }
    closeAllAc();
    GEO_VIAS.push(null);
    GEO.via = GEO_VIAS[0] || null;
    VIA_OPEN = true;
    syncGeoInputs();
    updateMapStat();
    var k = viaKeyOf(GEO_VIAS.length - 1);
    var inp = geoInput(k);
    if (inp && inp.focus) { try { inp.focus(); } catch (e) {} }
    geoBeginEdit(k);
    var fd = fieldElOf(k);
    if (fd && fd.scrollIntoView) { try { fd.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }

  /* 경유지 한 줄만 지우기 — 지운 자리 뒤의 경유지가 순서대로 올라온다 */
  function removeVia(i) {
    if (i < 0 || i >= GEO_VIAS.length) { return; }
    closeAllAc();
    GEO_EDIT = {};
    GEO_VIAS.splice(i, 1);
    GEO.via = GEO_VIAS[0] || null;
    VIA_OPEN = GEO_VIAS.length > 0;
    syncGeoInputs();
    if (GEO.from && GEO.to) { recalcFromGeo(); }
    else { drawGeo(); }
    pushUrl();
    syncRouteUI();
    toast('경유지를 뺐어요');
  }

  /* 예전 한 칸짜리 '경유지 빼기' — 마지막 경유지를 뺀다 */
  function removeStop() {
    if (!GEO_VIAS.length) { VIA_OPEN = false; syncGeoInputs(); return; }
    removeVia(GEO_VIAS.length - 1);
  }

  /* ================= 지도 선택 (카카오 / 네이버) ================= */
  /* 네이버 지도(NCP Maps) JavaScript Client ID — 코드에 내장.
     '네이버지도' 버튼을 처음 누를 때만 SDK를 내려받고, 실패하면 카카오맵으로 남는다. */
  var NAVER_MAP_KEY = '9933xzwly2';
  var NAVER_SDK_BASE = 'https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=';
  var NAVER_LOADED_KEY = '';
  var MAP_SEL_KEY = 'trip.mapProvider.v1';
  var MP = { provider: 'kakao', busy: false, naverFail: '' };
  var NK = { ready: false, map: null, line: null, circle: null, area: null, mk: { from: null, via: null, to: null }, ov: { from: null, via: null, to: null }, ovBelow: {} };
  var NAVER_LOAD = { state: 'idle', cb: null };
  /* 두 지도가 같이 보는 시점 — 카카오 레벨(1 가까움 ~ 14 멀리) 기준 */
  var VIEW = { center: { lat: 35.1047, lng: 128.9743 }, level: 6, bounds: null };

  function naverKeyNow() {
    return String(NAVER_MAP_KEY || '').replace(/\s+/g, '');
  }
  function hasNaverKey() { return !!naverKeyNow(); }

  /* 지금 화면에 보이는 지도 — 네이버는 키가 있고, 실패한 적이 없고, 실제로 준비된 때만.
     여는 중에는 카카오맵을 그대로 두어 구간을 고쳐도 화면이 비지 않는다. */
  function provider() {
    return (MP.provider === 'naver' && hasNaverKey() && !MP.naverFail && NK.ready && !!NK.map) ? 'naver' : 'kakao';
  }

  function activeMapReady() {
    return provider() === 'naver' ? (NK.ready && !!NK.map) : (K.ready && !!K.map);
  }

  /* 화면 밖으로 나가는 길찾기·지도 보기 링크가 따라갈 지도.
     사용자가 네이버지도를 골랐으면 SDK를 여는 동안에도 링크는 네이버로 맞춘다
     (열지 못해 카카오맵으로 돌아가면 MP.provider도 함께 되돌아온다). */
  function mapProviderNow() {
    return (MP.provider === 'naver' && hasNaverKey()) ? 'naver' : 'kakao';
  }

  function naverSdkPresent() {
    return typeof naver !== 'undefined' && !!naver && !!naver.maps &&
      typeof naver.maps.Map === 'function' && !!naver.maps.LatLng;
  }

  function naverZoomFromLevel(lv) { return clampNum(20 - clampNum(lv, 1, 14), 1, 21); }
  function levelFromNaverZoom(z) { return clampNum(20 - z, 1, 14); }

  function loadMapSel() {
    if (!storageOk()) { return 'kakao'; }
    try { return localStorage.getItem(MAP_SEL_KEY) === 'naver' ? 'naver' : 'kakao'; } catch (e) { return 'kakao'; }
  }

  function saveMapSel(p) {
    if (!storageOk()) { return; }
    try { localStorage.setItem(MAP_SEL_KEY, p === 'naver' ? 'naver' : 'kakao'); } catch (e) {}
  }

  function syncMapSelUi() {
    var wrap = $('mapSel'), k = $('mapOptKakao'), n = $('mapOptNaver'), note = $('mapSelNote');
    var cur = provider();
    if (wrap) { wrap.hidden = !hasNaverKey(); }
    if (k) {
      k.className = 'mapopt' + (cur === 'kakao' ? ' is-on' : '');
      k.setAttribute('aria-pressed', cur === 'kakao' ? 'true' : 'false');
    }
    if (n) {
      n.className = 'mapopt' + (cur === 'naver' ? ' is-on' : '');
      n.setAttribute('aria-pressed', cur === 'naver' ? 'true' : 'false');
    }
    if (note) {
      var msg = '';
      if (MP.busy) { msg = '네이버 지도를 여는 중…'; }
      else if (MP.naverFail) { msg = '네이버 지도는 지금 열 수 없어요'; }
      note.textContent = msg;
      note.hidden = !msg;
    }
  }

  /* 네이버 SDK는 필요할 때만 — 실패하면 조용히 카카오맵으로 남는다 */
  function loadNaverSdk(cb) {
    if (naverSdkPresent()) { NAVER_LOAD.state = 'ready'; cb(true); return; }
    if (NAVER_LOAD.state === 'loading') { NAVER_LOAD.cb = cb; return; }
    if (NAVER_LOAD.state === 'fail') { cb(false); return; }
    if (!hasNaverKey() || typeof document === 'undefined') { cb(false); return; }
    NAVER_LOAD.state = 'loading';
    NAVER_LOAD.cb = cb;
    var finish = function (ok) {
      NAVER_LOAD.state = ok ? 'ready' : 'fail';
      var f = NAVER_LOAD.cb;
      NAVER_LOAD.cb = null;
      if (f) { f(ok); }
    };
    /* 키·도메인 인증이 틀리면 SDK가 이 전역 함수를 부른다 */
    try { window.navermap_authFailure = function () { naverAuthFail(); }; } catch (e) {}
    var s = null;
    try { s = document.createElement('script'); } catch (e) { s = null; }
    if (!s) { finish(false); return; }
    s.type = 'text/javascript';
    s.async = true;
    NAVER_LOADED_KEY = naverKeyNow();
    s.src = NAVER_SDK_BASE + encodeURIComponent(NAVER_LOADED_KEY);
    try { s.setAttribute('data-naver-maps', '1'); } catch (e) {}
    s.onload = function () { finish(naverSdkPresent()); };
    s.onerror = function () { finish(false); };
    try { (document.head || document.body).appendChild(s); } catch (e) { finish(false); }
  }

  /* 키를 새로 넣었을 때 — 지도 상태만 비운다. 이미 내려받은 SDK는 그대로 두어
     그 스크립트의 뒤늦은 콜백이 오류를 내지 않게 한다(키가 바뀌면 새로고침해서 연다). */
  function resetNaverSdk() {
    NAVER_LOAD.state = 'idle';
    NAVER_LOAD.cb = null;
    NK.ready = false;
    NK.map = null;
    MP.naverFail = '';
    MP.busy = false;
  }

  function naverAuthFail() {
    MP.naverFail = 'auth';
    if (MP.provider === 'naver') { MP.provider = 'kakao'; saveMapSel('kakao'); showMap(); }
    syncMapSelUi();
    toast('네이버 지도를 열 수 없어 카카오맵으로 보여드려요');
  }

  function setProvider(p, quiet) {
    var want = (p === 'naver') ? 'naver' : 'kakao';
    if (want === 'naver') {
      if (!hasNaverKey()) {
        if (!quiet) { toast('네이버 지도는 지금 열 수 없어요'); }
        return;
      }
      if (MP.naverFail) {
        if (!quiet) { toast('네이버 지도는 지금 열 수 없어요 · 카카오맵으로 보여드릴게요'); }
        return;
      }
      if (!NK.ready) {
        MP.provider = 'naver';
        MP.busy = true;
        syncMapSelUi();
        syncMapLinks();   /* 지도를 여는 동안에도 길찾기·지도 보기 버튼은 네이버로 */
        loadNaverSdk(function (ok) {
          MP.busy = false;
          if (!ok || !initNaverMap()) {
            MP.naverFail = 'load';
            MP.provider = 'kakao';
            saveMapSel('kakao');
            showMap();
            if (!quiet) { toast('네이버 지도를 열지 못해 카카오맵으로 보여드려요'); }
            return;
          }
          saveMapSel('naver');
          showMap();
        });
        return;
      }
    }
    MP.provider = want;
    saveMapSel(want);
    showMap();
  }

  function showMap() {
    var cur = provider();
    /* 지금 보이던 지도의 실제 중심·축척을 먼저 기록해 두 지도가 같은 자리를 보게 한다 */
    try {
      var kv = $('kmap'), nv = $('nmap');
      if (K.ready && K.map && kv && !kv.hidden) { readViewKakao(); }
      else if (NK.ready && NK.map && nv && !nv.hidden) { readViewNaver(); }
    } catch (e) {}
    var kmap = $('kmap'), nmap = $('nmap');
    if (kmap) { kmap.hidden = (cur === 'naver'); }
    if (nmap) { nmap.hidden = (cur !== 'naver'); }
    syncMapSelUi();
    if (typeof syncMenuMap === 'function') { syncMenuMap(); }
    syncMapLinks();
    if (cur === 'naver' && NK.ready) {
      try { naver.maps.Event.trigger(NK.map, 'resize'); } catch (e) {}
      paintGeo(false);
      return;
    }
    if (K.ready) { paintGeo(false); }
  }

  function initNaverMap() {
    var box = $('nmap');
    if (!box || !naverSdkPresent()) { return false; }
    /* 숨김 상태에서 만들면 크기가 0이 되므로 잠시 보이게 두고 만든다 */
    var wasHidden = !!box.hidden;
    box.hidden = false;
    try {
      NK.map = new naver.maps.Map(box, {
        center: new naver.maps.LatLng(VIEW.center.lat, VIEW.center.lng),
        zoom: naverZoomFromLevel(VIEW.level),
        zoomControl: false, mapTypeControl: false, scaleControl: false,
        logoControl: true, mapDataControl: false, keyboardShortcuts: false,
        draggable: MAP_PAN, scrollWheel: false, pinchZoom: MAP_PAN, disableDoubleClickZoom: !MAP_PAN
      });
      NK.ready = true;
    } catch (e) { NK.map = null; NK.ready = false; box.hidden = wasHidden; return false; }
    try { naver.maps.Event.addListener(NK.map, 'idle', function () {
      readViewNaver();
      try { foodMapZoom(); } catch (e) {}
    }); } catch (e) {}
    try { naver.maps.Event.addListener(NK.map, 'click', function () {
      try { fmkInfoClose(); fmkMarkSel(); } catch (e) {}
    }); } catch (e) {}
    try { naver.maps.Event.trigger(NK.map, 'resize'); } catch (e) {}
    applyPanMode();
    return true;
  }

  /* ---------- 지도 그리기 ---------- */
  function drawGeo() {
    updateRouteLink();
    updateMapStat();
    renderBooking();
    paintGeo(true);
  }

  /* 고른 지도에 마커·폴리라인을 그리고 시점을 맞춘다 (fit=구간에 맞추기) */
  function paintGeo(fit) {
    syncMapHint();
    /* 맛집·주차장·역·터미널 묶음에서는 구간 전체 보기로 되돌리지 않는다 — 도착지 확대를 지킨다 */
    if (WXSEG !== 'weather' && GEO.to) { fit = false; }
    var mkKeys = geoKeys(), mi;
    if (provider() === 'naver') {
      if (!NK.ready || !NK.map) { return; }
      for (mi = 0; mi < mkKeys.length; mi++) { ndrawMarker(mkKeys[mi]); }
      ndrawDestArea();
      if (GEO.from && GEO.to) { ndrawLine(); } else if (NK.line) { NK.line.setMap(null); }
      if (fit) { fitViewNaver(); } else { applyViewNaver(); }
      syncToPin();
      try { foodMapSync(); } catch (e) {}
      return;
    }
    if (!K.ready || !K.map) { return; }
    for (mi = 0; mi < mkKeys.length; mi++) { drawMarker(mkKeys[mi]); }
    drawDestArea();
    if (GEO.from && GEO.to) { drawLine(); } else if (K.line) { K.line.setMap(null); }
    if (fit) { fitViewKakao(); } else { applyViewKakao(); }
    syncToPin();
    try { foodMapSync(); } catch (e) {}
  }

  /* 출발지·도착지 이름표 — 도착지가 지도 위쪽에 붙을 때는 핀을 가리지 않게 아래로 내린다 */
  var PIN_BELOW_TO = false;
  function kpinHtml(w) {
    var below = (w === 'to') && PIN_BELOW_TO;
    return '<div style="transform:translate(-50%,' + (below ? '0' : '-100%') + ');' +
      (below ? 'padding-top:54px;' : '') + '">' +
      '<div class="kpin' + (w === 'to' ? ' to' : '') + '">' + postLabel(w) + '</div></div>';
  }

  function syncToPin() {
    var sc = $('mapScreen');
    if (!sc || !GEO.to) { return; }
    var pre = (provider() === 'naver') ? '#nmap' : '#kmap';
    var el = document.querySelector(pre + ' .kpin.to');
    if (!el) { return; }
    var top = Math.round(el.getBoundingClientRect().top - sc.getBoundingClientRect().top);
    var want = PIN_BELOW_TO;
    if (!want && top < 2) { want = true; }
    else if (want && top > 60) { want = false; }
    if (want === PIN_BELOW_TO) { return; }
    PIN_BELOW_TO = want;
    if (provider() === 'naver') { ndrawMarker('to'); } else { drawMarker('to'); }
  }

  /* 아무것도 정하지 않았을 때 보여줄 기본 시점 — 부산 사하구 */
  var MAP_HOME = { lat: 35.1047, lng: 128.9743 };

  /* 지도 위 안내 알약 — 출발·도착이 비어 있을 때만 */
  function syncMapHint() {
    var h = $('mapHint');
    if (!h) { return; }
    var empty = !GEO.from && !GEO_VIAS.length && !GEO.to;
    h.hidden = !empty;
    if (empty) { h.textContent = '출발지·도착지를 정하면 경로가 표시돼요'; }
  }

  /* 도착지 주변 1km 표시 — 온은한 골드 원 + '도착지 주변' 라벨 (보조 표시) */
  var AREA_KM = 1;
  /* 라벨은 원의 동쪽 가장자리에 — 도착지 핀(위)과 경로선(아래)을 가리지 않게 */
  function areaTop(g) { return { lat: g.lat, lng: g.lng + 0.0110 * AREA_KM }; }

  function drawDestArea() {
    var g = GEO.to;
    if (!g || !isNum(g.lat) || !isNum(g.lng)) {
      if (K.circle) { K.circle.setMap(null); K.circle = null; }
      if (K.area) { K.area.setMap(null); K.area = null; }
      return;
    }
    var c = new kakao.maps.LatLng(g.lat, g.lng);
    if (!K.circle) {
      K.circle = new kakao.maps.Circle({
        center: c, radius: 1000 * AREA_KM,
        strokeWeight: 1.5, strokeColor: '#D9A21B', strokeOpacity: 0.65, strokeStyle: 'dashed',
        fillColor: '#FFB703', fillOpacity: 0.10, zIndex: 1
      });
    } else {
      K.circle.setOptions({ center: c });
    }
    K.circle.setMap(K.map);
    var top = areaTop(g);
    var html = '<div class="darea">도착지 주변</div>';
    if (!K.area) {
      K.area = new kakao.maps.CustomOverlay({ position: new kakao.maps.LatLng(top.lat, top.lng), content: html, xAnchor: 0, yAnchor: 0, zIndex: 5 });
    } else {
      K.area.setPosition(new kakao.maps.LatLng(top.lat, top.lng));
      K.area.setContent(html);
    }
    K.area.setMap(K.map);
  }

  function ndrawDestArea() {
    var g = GEO.to;
    if (!g || !isNum(g.lat) || !isNum(g.lng)) {
      if (NK.circle) { NK.circle.setMap(null); NK.circle = null; }
      if (NK.area) { NK.area.setMap(null); NK.area = null; }
      return;
    }
    var c = new naver.maps.LatLng(g.lat, g.lng);
    var opt = {
      center: c, radius: 1000 * AREA_KM,
      strokeWeight: 1.5, strokeColor: '#D9A21B', strokeOpacity: 0.65, strokeStyle: 'dashed',
      fillColor: '#FFB703', fillOpacity: 0.10, zIndex: 1
    };
    if (!NK.circle) {
      opt.map = NK.map;
      NK.circle = new naver.maps.Circle(opt);
    } else {
      NK.circle.setOptions(opt);
      NK.circle.setMap(NK.map);
    }
    var top = areaTop(g);
    var ll = new naver.maps.LatLng(top.lat, top.lng);
    var html = '<div class="darea">도착지 주변</div>';
    if (!NK.area) {
      NK.area = new naver.maps.Marker({
        position: ll, map: NK.map, clickable: false, zIndex: 5,
        icon: { content: html, anchor: new naver.maps.Point(0, 0) }
      });
    } else {
      NK.area.setPosition(ll);
      NK.area.setIcon({ content: html, anchor: new naver.maps.Point(0, 0) });
      NK.area.setMap(NK.map);
    }
  }

  /* 출발·경유지들·도착을 모두 담는 좌표 범위 */
  function geoBounds() {
    var pts = geoPts(), n = 0;
    var b = { minLat: 90, maxLat: -90, minLng: 180, maxLng: -180 };
    for (var i = 0; i < pts.length; i++) {
      var g = pts[i];
      if (!g || !isNum(g.lat) || !isNum(g.lng)) { continue; }
      n++;
      if (g.lat < b.minLat) { b.minLat = g.lat; }
      if (g.lat > b.maxLat) { b.maxLat = g.lat; }
      if (g.lng < b.minLng) { b.minLng = g.lng; }
      if (g.lng > b.maxLng) { b.maxLng = g.lng; }
    }
    return n ? b : null;
  }

  function viewFromBounds(b) {
    if (!b) { return; }
    VIEW.bounds = b;
    VIEW.center = { lat: (b.minLat + b.maxLat) / 2, lng: (b.minLng + b.maxLng) / 2 };
  }

  function readViewKakao() {
    if (!K.ready || !K.map) { return; }
    try {
      var c = K.map.getCenter ? K.map.getCenter() : null;
      if (c && typeof c.getLat === 'function') { VIEW.center = { lat: c.getLat(), lng: c.getLng() }; }
      if (K.map.getLevel) { VIEW.level = clampNum(K.map.getLevel(), 1, 14); }
      var b = K.map.getBounds ? K.map.getBounds() : null;
      if (b && typeof b.getSouthWest === 'function' && typeof b.getNorthEast === 'function') {
        var sw = b.getSouthWest(), ne = b.getNorthEast();
        VIEW.bounds = { minLat: sw.getLat(), maxLat: ne.getLat(), minLng: sw.getLng(), maxLng: ne.getLng() };
      }
    } catch (e) {}
  }

  function readViewNaver() {
    if (!NK.ready || !NK.map) { return; }
    try {
      var c = NK.map.getCenter ? NK.map.getCenter() : null;
      if (c) {
        var lat = (typeof c.lat === 'function') ? c.lat() : c.y;
        var lng = (typeof c.lng === 'function') ? c.lng() : c.x;
        if (isNum(lat) && isNum(lng)) { VIEW.center = { lat: lat, lng: lng }; }
      }
      if (NK.map.getZoom) { VIEW.level = levelFromNaverZoom(NK.map.getZoom()); }
      var b = NK.map.getBounds ? NK.map.getBounds() : null;
      if (b && typeof b.getMin === 'function' && typeof b.getMax === 'function') {
        var mn = b.getMin(), mx = b.getMax();
        VIEW.bounds = { minLat: mn.lat(), maxLat: mx.lat(), minLng: mn.lng(), maxLng: mx.lng() };
      }
    } catch (e) {}
  }

  function bindKakaoView() {
    if (K.bound) { return; }
    K.bound = true;
    try {
      if (typeof kakao !== 'undefined' && kakao.maps && kakao.maps.event && kakao.maps.event.addListener) {
        kakao.maps.event.addListener(K.map, 'idle', function () {
          readViewKakao();
          try { foodMapZoom(); } catch (e) {}
        });
        /* 마커 밖을 누르면 열린 맛집 정보를 닫는다 */
        kakao.maps.event.addListener(K.map, 'click', function () {
          try { fmkInfoClose(); fmkMarkSel(); } catch (e) {}
        });
      }
    } catch (e) {}
  }

  /* ---------- 네이버 지도에 그리기 ---------- */
  function nLatLng(g) { return new naver.maps.LatLng(g.lat, g.lng); }

  function ndrawMarker(w) {
    var g = geoOf(w);
    if (!g) {
      if (NK.mk[w]) { NK.mk[w].setMap(null); NK.mk[w] = null; }
      if (NK.ov[w]) { NK.ov[w].setMap(null); NK.ov[w] = null; }
      return;
    }
    var ll = nLatLng(g);
    if (!NK.mk[w]) {
      NK.mk[w] = new naver.maps.Marker({ position: ll, map: NK.map, title: postLabel(w), clickable: false, zIndex: (w === 'to' ? 4 : 4) });
    } else {
      NK.mk[w].setPosition(ll);
      NK.mk[w].setMap(NK.map);
    }
    /* 이름표는 카카오 CustomOverlay와 같은 모양(.kpin)으로 얹는다 */
    var nbelow = (w === 'to') && PIN_BELOW_TO;
    var html = kpinHtml(w);
    if (NK.ov[w] && NK.ovBelow[w] !== nbelow) { NK.ov[w].setMap(null); NK.ov[w] = null; }
    if (!NK.ov[w]) {
      NK.ov[w] = new naver.maps.Marker({
        position: ll, map: NK.map, clickable: false,
        icon: { content: html, anchor: new naver.maps.Point(0, 0) }
      });
      NK.ovBelow[w] = nbelow;
    } else {
      NK.ov[w].setPosition(ll);
      NK.ov[w].setMap(NK.map);
    }
  }

  function ndrawLine() {
    var path = [];
    if (GEO.from && GEO.to && DIST.coords && DIST.coords.length >= 2 && DIST.key === distKey(GEO.from, GEO_VIAS, GEO.to)) {
      for (var c = 0; c < DIST.coords.length; c++) {
        path.push(new naver.maps.LatLng(DIST.coords[c][0], DIST.coords[c][1]));
      }
    } else {
      var pts = geoPts();
      for (var i = 0; i < pts.length; i++) { path.push(nLatLng(pts[i])); }
    }
    if (!NK.line) {
      NK.line = new naver.maps.Polyline({
        map: NK.map, path: path, strokeWeight: 5, strokeColor: '#FF8500',
        strokeOpacity: 0.9, strokeStyle: 'solid'
      });
    } else {
      NK.line.setPath(path);
      NK.line.setMap(NK.map);
    }
  }

  /* 출발 → (경유) → 도착 순서의 좌표 목록 (실제 도로 경로 우선, 없으면 직선 폴백) */
  function routePath() {
    var path = [];
    if (GEO.from && GEO.to && DIST.coords && DIST.coords.length >= 2 && DIST.key === distKey(GEO.from, GEO_VIAS, GEO.to)) {
      for (var c = 0; c < DIST.coords.length; c++) {
        path.push(new kakao.maps.LatLng(DIST.coords[c][0], DIST.coords[c][1]));
      }
      return path;
    }
    var pts = geoPts();
    for (var i = 0; i < pts.length; i++) { path.push(new kakao.maps.LatLng(pts[i].lat, pts[i].lng)); }
    return path;
  }

  function drawMarker(w) {
    var g = geoOf(w);
    if (!g) {
      if (K.mk[w]) { K.mk[w].setMap(null); K.mk[w] = null; }
      if (K.ov[w]) { K.ov[w].setMap(null); K.ov[w] = null; }
      return;
    }
    var ll = new kakao.maps.LatLng(g.lat, g.lng);
    if (!K.mk[w]) {
      /* 핀은 표시용 — 아래에 깔린 맛집 마커를 가리지 않게 클릭을 통과시킨다 */
      K.mk[w] = new kakao.maps.Marker({ position: ll, map: K.map, title: postLabel(w), clickable: false });
    } else {
      K.mk[w].setPosition(ll); K.mk[w].setMap(K.map);
    }
    var below = (w === 'to') && PIN_BELOW_TO;
    if (K.ov[w] && K.ovBelow[w] !== below) { K.ov[w].setMap(null); K.ov[w] = null; }
    var html = kpinHtml(w);
    if (!K.ov[w]) {
      K.ov[w] = new kakao.maps.CustomOverlay({ position: ll, content: html, xAnchor: 0, yAnchor: 0, zIndex: 4 });
      K.ovBelow[w] = below;
    } else {
      K.ov[w].setPosition(ll); K.ov[w].setContent(html);
    }
    K.ov[w].setMap(K.map);
  }

  function drawLine() {
    var path = routePath();
    if (!K.line) {
      K.line = new kakao.maps.Polyline({
        map: K.map, path: path, strokeWeight: 5, strokeColor: '#FF8500',
        strokeOpacity: 0.9, strokeStyle: 'solid'
      });
    } else {
      K.line.setPath(path); K.line.setMap(K.map);
    }
  }

  function fitViewKakao() {
    if (!K.ready || !K.map) { return; }
    if (GEO.from && GEO.to) {
      var b = new kakao.maps.LatLngBounds();
      var pts = geoPts();
      for (var i = 0; i < pts.length; i++) { b.extend(new kakao.maps.LatLng(pts[i].lat, pts[i].lng)); }
      K.map.setBounds(b, 56, 66, 56, 56);
      viewFromBounds(geoBounds());
      return;
    }
    var one = GEO.from || GEO_VIAS[0] || GEO.to;
    if (one) {
      K.map.setCenter(new kakao.maps.LatLng(one.lat, one.lng));
      if (K.map.getLevel() > 7) { K.map.setLevel(7); }
      VIEW.center = { lat: one.lat, lng: one.lng };
      if (K.map.getLevel() <= 7) { VIEW.level = K.map.getLevel(); }
      return;
    }
    /* 아무 지점도 없을 때 — 부산 사하구 기본 시점 */
    K.map.setCenter(new kakao.maps.LatLng(MAP_HOME.lat, MAP_HOME.lng));
    if (K.map.getLevel() !== 6) { K.map.setLevel(6); }
    VIEW.center = { lat: MAP_HOME.lat, lng: MAP_HOME.lng };
    VIEW.level = 6;
    VIEW.bounds = null;
  }

  function fitViewNaver() {
    if (!NK.ready || !NK.map) { return; }
    var b = geoBounds();
    if (GEO.from && GEO.to && b) {
      try {
        NK.map.fitBounds(new naver.maps.LatLngBounds(
          new naver.maps.LatLng(b.minLat, b.minLng),
          new naver.maps.LatLng(b.maxLat, b.maxLng)
        ), { top: 56, right: 56, bottom: 66, left: 56 });
        viewFromBounds(b);
      } catch (e) {}
      return;
    }
    var one = GEO.from || GEO_VIAS[0] || GEO.to;
    if (one) {
      NK.map.setCenter(new naver.maps.LatLng(one.lat, one.lng));
      if (NK.map.getZoom() < naverZoomFromLevel(7)) { NK.map.setZoom(naverZoomFromLevel(7)); }
      VIEW.center = { lat: one.lat, lng: one.lng };
      VIEW.level = 7;
      return;
    }
    NK.map.setCenter(new naver.maps.LatLng(MAP_HOME.lat, MAP_HOME.lng));
    NK.map.setZoom(naverZoomFromLevel(6));
    VIEW.center = { lat: MAP_HOME.lat, lng: MAP_HOME.lng };
    VIEW.level = 6;
    VIEW.bounds = null;
  }

  /* 다른 지도로 넘어갈 때 같은 자리를 보여주기 — 지금 보던 중심·축척을 그대로 옮긴다 */
  function applyViewKakao() {
    if (!K.ready || !K.map) { return; }
    K.map.setCenter(new kakao.maps.LatLng(VIEW.center.lat, VIEW.center.lng));
    K.map.setLevel(clampNum(VIEW.level, 1, 14));
  }

  function applyViewNaver() {
    if (!NK.ready || !NK.map) { return; }
    NK.map.setCenter(new naver.maps.LatLng(VIEW.center.lat, VIEW.center.lng));
    if (NK.map.setZoom) { NK.map.setZoom(naverZoomFromLevel(VIEW.level)); }
  }

  /* ================= 지도 위 도착지 주변 맛집 마커 =================
     여행 > 맛집 묶음에서 도착지 반경 1km 맛집·카페(카드 목록과 같은 최대 15곳)를
     지도에 작은 점 + 이름으로 얹는다. 목록은 다시 조회하지 않고 FOOD.shown을 쓴다. */
  var FMK = {
    items: [], seg: '', destKey: '', sig: '', built: '', vis: false, needFocus: false, sel: '', fitFor: '', retries: 0,
    kk: [], nn: [], infoK: null, infoN: null
  };
  var FMK_LEVEL = 4;      /* '맛집'을 누를 때 기본 확대 — 목록이 모여 있으면 더 당긴다 (level 3~6 사이로 맞춤) */
  var FMK_MAXLV = 6;      /* 이 레벨까지 확대했을 때만 마커를 보여준다 (맛집·카페) */
  var FMK_PARKLV = 7;     /* 주차장은 도착지 반경 3km까지라 한 단계 더 멀리서 */
  var FMK_HUBLV = 10;     /* 역·터미널은 6~25km 떨어진 곳도 목록에 들어온다 */

  function fmkShort(n) {
    n = String(n || '');
    return n.length > 9 ? n.slice(0, 9) + '…' : n;
  }

  function fmkLevel() {
    if (provider() === 'naver') {
      return (NK.map && NK.map.getZoom) ? levelFromNaverZoom(NK.map.getZoom()) : VIEW.level;
    }
    return (K.map && K.map.getLevel) ? K.map.getLevel() : VIEW.level;
  }

  /* 마커를 보여줄 최대 확대 레벨 — 주차장·역·터미널은 목록이 넓게 퍼져 있어 더 멀리서도 보여준다 */
  function fmkMaxLevel() {
    if (WXSEG === 'hub') { return FMK_HUBLV; }
    if (WXSEG === 'park') { return FMK_PARKLV; }
    return FMK_MAXLV;
  }
  /* 확대 범위에 넣을 항목의 최대 거리(km) — 역·터미널은 가까운 무리(8km)에 맞춘다 */
  function fmkFitKm() { return WXSEG === 'hub' ? 8 : 5; }
  /* 확대 여백 — 작은 지도(200px)에서 맛집은 기존 52px, 주차장·역은 조금 좁게 */
  function fmkPad() { return WXSEG === 'food' ? 52 : 34; }

  function fmkZoomOk() {
    if (!activeMapReady()) { return false; }
    return clampNum(fmkLevel(), 1, 14) <= fmkMaxLevel();
  }

  function fmkInfoClose() {
    FMK.sel = '';
    if (FMK.infoK) { try { FMK.infoK.setMap(null); } catch (e) {} FMK.infoK = null; }
    if (FMK.infoN) { try { FMK.infoN.setMap(null); } catch (e) {} FMK.infoN = null; }
  }

  /* SDK가 화면 밖으로 나간 오버레이를 캐시해 두면 setMap(null) 뒤에도 DOM이 남을 때가 있다.
     지도 판 안에 남은 이름표를 한 번 더 걷어내 마커가 겹쳐 쌓이지 않게 한다. */
  function fmkDropDom(pre) {
    var pane = document.querySelector(pre), ns, i, w;
    if (!pane || !pane.querySelectorAll) { return; }
    ns = pane.querySelectorAll('.fmk');
    for (i = 0; i < ns.length; i++) {
      w = ns[i].parentNode;
      if (w && w.parentNode) { w.parentNode.removeChild(w); }
    }
  }

  function fmkClearK() {
    var i;
    for (i = 0; i < FMK.kk.length; i++) { try { FMK.kk[i].setMap(null); } catch (e) {} }
    FMK.kk = [];
    fmkDropDom('#kmap');
  }
  function fmkClearN() {
    var i;
    for (i = 0; i < FMK.nn.length; i++) { try { FMK.nn[i].setMap(null); } catch (e) {} }
    FMK.nn = [];
    fmkDropDom('#nmap');
  }

  function foodMapClear() {
    fmkClearK();
    fmkClearN();
    fmkInfoClose();
    FMK.vis = false;
    FMK.sig = '';
    FMK.built = '';
    fmkUi(false);
  }

  /* 맛집 마커가 떠 있는 동안 지도 화면에 표시 (원 가장자리 칩 숨김 등) */
  function fmkUi(on) {
    var sc = $('mapScreen');
    if (!sc || !sc.classList) { return; }
    if (on) { sc.classList.add('is-food'); } else { sc.classList.remove('is-food'); }
  }

  function fmkNode(it) {
    var d = document.createElement('div'), dot, nm;
    d.className = 'fmk' + (FMK.sel === it.id ? ' is-on' : '');
    d.setAttribute('data-fmk', it.id);
    d.setAttribute('role', 'button');
    d.setAttribute('aria-label', it.name + (it.cat ? ' · ' + it.cat : ''));
    dot = document.createElement('span'); dot.className = 'fmk-dot';
    nm = document.createElement('span'); nm.className = 'fmk-nm'; nm.textContent = fmkShort(it.name);
    d.appendChild(dot); d.appendChild(nm);
    d.addEventListener('click', function (ev) {
      if (ev && ev.stopPropagation) { ev.stopPropagation(); }
      fmkPick(it.id);
    });
    return d;
  }

  function fmkInfoHtml(it) {
    var bits = [];
    if (it.cat) { bits.push(escHtml(it.cat)); }
    if (it.dist) { bits.push('<b>' + escHtml(it.dist) + '</b>'); }
    return '<b class="fmi-nm">' + escHtml(it.name) + '</b>' +
      (bits.length ? '<span class="fmi-meta">' + bits.join(' · ') + '</span>' : '') +
      (it.tel ? '<a class="fmi-tel" href="tel:' + escHtml(String(it.tel).replace(/[^0-9+]/g, '')) + '">' + escHtml(it.tel) + '</a>' : '') +
      '<button type="button" class="fmi-x" aria-label="닫기">✕</button>';
  }

  function fmkMarkSel() {
    var ns = document.querySelectorAll('.fmk'), i, on, flip;
    for (i = 0; i < ns.length; i++) {
      on = ns[i].getAttribute('data-fmk') === FMK.sel;
      flip = (' ' + ns[i].className + ' ').indexOf(' is-left ') >= 0 ? ' is-left' : '';
      ns[i].className = 'fmk' + flip + (on ? ' is-on' : '');
    }
  }

  function fmkPick(id) {
    var it = null, i;
    for (i = 0; i < FMK.items.length; i++) {
      if (FMK.items[i].id === id) { it = FMK.items[i]; break; }
    }
    if (!it) { return; }
    FMK.sel = id;
    fmkMarkSel();
    fmkInfoOpen(it);
    fmkFitLabelsSoon();
  }

  function fmkInfoOpen(it) {
    fmkInfoClose();
    FMK.sel = it.id;
    var html = fmkInfoHtml(it), box, x;
    if (provider() === 'naver') {
      if (!NK.ready || !NK.map) { return; }
      box = document.createElement('div');
      box.className = 'fmi';
      box.innerHTML = html;
      FMK.infoN = new naver.maps.Marker({
        position: new naver.maps.LatLng(it.lat, it.lng), map: NK.map, clickable: true, zIndex: 9,
        icon: { content: box, anchor: new naver.maps.Point(0, 0) }
      });
      naver.maps.Event.addListener(FMK.infoN, 'click', function () { fmkInfoClose(); fmkMarkSel(); });
      fmkInfoFit(box, '#nmap');
      return;
    }
    if (!K.ready || !K.map) { return; }
    box = document.createElement('div');
    box.className = 'fmi';
    box.innerHTML = html;
    x = box.querySelector('.fmi-x');
    if (x) {
      x.addEventListener('click', function (ev) {
        if (ev && ev.stopPropagation) { ev.stopPropagation(); }
        fmkInfoClose();
        fmkMarkSel();
      });
    }
    FMK.infoK = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(it.lat, it.lng), content: box,
      xAnchor: 0, yAnchor: 0, zIndex: 9
    });
    FMK.infoK.setMap(K.map);
    fmkInfoFit(box, '#kmap');
  }

  /* 정보 상자가 지도 위·아래로 잘리면 아래로 뒤집고, 좌우로 넘치면 안으로 당긴다 */
  function fmkInfoFit(box, sel) {
    if (typeof setTimeout !== 'function') { return; }
    setTimeout(function () {
      try {
        var mp = document.querySelector(sel);
        if (!box || !mp || !box.getBoundingClientRect) { return; }
        var r = box.getBoundingClientRect(), m = mp.getBoundingClientRect(), dx = 0;
        if (r.top < m.top + 4) { box.className = 'fmi is-below'; r = box.getBoundingClientRect(); }
        if (r.left < m.left + 4) { dx = (m.left + 4) - r.left; }
        else if (r.right > m.right - 4) { dx = -((r.right) - (m.right - 4)); }
        if (dx) { box.style.marginLeft = Math.round(dx) + 'px'; }
      } catch (e) {}
    }, 0);
  }

  /* SDK가 아직 안 떴을 때 한 개도 못 붙이는 경우가 드물게 있어 한 번만 다시 시도한다 */
  function fmkRetry(items, made) {
    if (made || !items.length || typeof setTimeout !== 'function') { FMK.retries = 0; return; }
    var i, has = false;
    for (i = 0; i < items.length; i++) {
      if (isNum(items[i].lat) && isNum(items[i].lng)) { has = true; break; }
    }
    if (!has || FMK.retries >= 2) { return; }
    FMK.retries = FMK.retries + 1;
    FMK.sig = '';
    setTimeout(function () { try { foodMapSync(); } catch (e) {} }, 320);
  }

  function fmkDrawK(items) {
    fmkClearK();
    fmkClearN();
    var i, it, ov, made = 0;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (!isNum(it.lat) || !isNum(it.lng)) { continue; }
      try {
        ov = new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(it.lat, it.lng), content: fmkNode(it),
          xAnchor: 0, yAnchor: 0, zIndex: 6
        });
        try { ov.getContent().__fmkOv = ov; } catch (e) {}
        ov.setMap(K.map);
        FMK.kk.push(ov);
        made = made + 1;
      } catch (eD) {}
    }
    FMK.retries = 0;
    fmkFitLabelsSoon();
    fmkRetry(items, made);
  }

  function fmkDrawN(items) {
    fmkClearN();
    fmkClearK();
    var i, it, made = 0;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (!isNum(it.lat) || !isNum(it.lng)) { continue; }
      (function (item) {
        try {
        var m = new naver.maps.Marker({
          position: new naver.maps.LatLng(item.lat, item.lng), map: NK.map, clickable: true, zIndex: 6,
          icon: {
            content: '<div class="fmk' + (FMK.sel === item.id ? ' is-on' : '') + '" data-fmk="' + escHtml(item.id) + '">' +
              '<span class="fmk-dot"></span><span class="fmk-nm">' + escHtml(fmkShort(item.name)) + '</span></div>',
            anchor: new naver.maps.Point(0, 0)
          }
        });
        naver.maps.Event.addListener(m, 'click', function () {
          FMK.sel = item.id;
          fmkMarkSel();
          fmkInfoOpen(item);
          fmkFitLabelsSoon();
        });
        m.__id = item.id;
        FMK.nn.push(m);
        made = made + 1;
        } catch (eD) {}
      })(it);
    }
    FMK.retries = 0;
    fmkFitLabelsSoon();
    fmkRetry(items, made);
  }

  /* 이름표끼리·도착 핀과 겹치면 뒤에 오는 이름만 숨긴다(점은 그대로) — 가까운 곳이 먼저 보인다 */
  function fmkFitLabels() {
    var pre = (provider() === 'naver') ? '#nmap' : '#kmap';
    var box = document.querySelector(pre);
    if (!box) { return; }
    var ns = box.querySelectorAll('.fmk'), keep = [], i, j, r, ok, br = box.getBoundingClientRect(), ov;
    if (provider() === 'naver') {
      for (i = 0; i < FMK.nn.length; i++) {
        if (!FMK.nn[i].__id) { continue; }
        var el = box.querySelector('.fmk[data-fmk="' + FMK.nn[i].__id + '"]');
        if (el && !el.__fmkOv) { el.__fmkOv = FMK.nn[i]; }
      }
    }
    var reserved = box.querySelectorAll('.kpin.to, .kpin.from');
    for (i = 0; i < reserved.length; i++) {
      try { keep.push(reserved[i].getBoundingClientRect()); } catch (e) {}
    }
    for (i = 0; i < ns.length; i++) {
      var nm = ns[i].querySelector('.fmk-nm');
      if (!nm) { continue; }
      nm.style.visibility = '';
      /* 지도 오른쪽으로 넘치면 이름표를 점 왼쪽으로 뒤집는다 */
      ns[i].className = 'fmk' + (ns[i].getAttribute('data-fmk') === FMK.sel ? ' is-on' : '');
      try { r = nm.getBoundingClientRect(); } catch (e) { continue; }
      if (r.right > br.right - 4) {
        ns[i].className = 'fmk is-left' + (ns[i].getAttribute('data-fmk') === FMK.sel ? ' is-on' : '');
        try { r = nm.getBoundingClientRect(); } catch (e2) {}
      }
      ok = true;
      for (j = 0; j < keep.length; j++) {
        if (!(r.left > keep[j].right - 2 || r.right < keep[j].left + 2 || r.top > keep[j].bottom - 1 || r.bottom < keep[j].top + 1)) { ok = false; break; }
      }
      if (ok) { keep.push(r); if (ns[i].__fmkOv && ns[i].__fmkOv.setZIndex) { ns[i].__fmkOv.setZIndex(12); } } else {
        nm.style.visibility = 'hidden';
        if (ns[i].__fmkOv && ns[i].__fmkOv.setZIndex) { ns[i].__fmkOv.setZIndex(6); }
      }
    }
  }

  function fmkFitLabelsSoon() {
    if (typeof setTimeout !== 'function') { return; }
    setTimeout(function () { try { fmkFitLabels(); } catch (e) {} }, 0);
  }

  /* 지도를 도착지 중심으로, 목록이 모인 만큼 당겨서 맞춘다 (level 3~6 사이)
     지금 목록이 이 도착지 주변이 아니면(조회가 아직 안 끝났거나 다른 동네면) 지도를 건드리지 않는다. */
  function fmkFocus(p, items) {
    var box = null, i, it, near = [];
    items = items || [];
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (!isNum(it.lat) || !isNum(it.lng)) { continue; }
      /* 역·터미널은 25km 안까지 목록에 들어온다 — 너무 먼 곳까지 범위에 넣으면
         확대가 풀려 가까운 마커까지 안 보이므로 가까운 곳만 범위에 넣는다 */
      if (haversineKm({ lat: p.lat, lng: p.lng }, { lat: it.lat, lng: it.lng }) > fmkFitKm()) { continue; }
      near.push(it);
    }
    if (!near.length) { return false; }
    if (near.length > 1 && typeof kakao !== 'undefined' && kakao.maps && kakao.maps.LatLngBounds) {
      try {
        box = new kakao.maps.LatLngBounds();
        box.extend(new kakao.maps.LatLng(p.lat, p.lng));
        for (i = 0; i < near.length; i++) { box.extend(new kakao.maps.LatLng(near[i].lat, near[i].lng)); }
      } catch (e) { box = null; }
    }
    if (provider() === 'naver') {
      if (!NK.ready || !NK.map) { return false; }
      if (box) {
        try {
          NK.map.fitBounds(new naver.maps.LatLngBounds(
            new naver.maps.LatLng(box.getSouthWest().getLat(), box.getSouthWest().getLng()),
            new naver.maps.LatLng(box.getNorthEast().getLat(), box.getNorthEast().getLng())
          ), { top: fmkPad(), right: 46, bottom: fmkPad(), left: 46 });
        } catch (e2) { NK.map.fitBounds ? NK.map.fitBounds(box, {}) : null; }
      } else {
        NK.map.setCenter(new naver.maps.LatLng(p.lat, p.lng));
        if (NK.map.setZoom) { NK.map.setZoom(naverZoomFromLevel(FMK_LEVEL)); }
      }
      if (NK.map.setZoom && NK.map.getZoom) {
        var zmin = naverZoomFromLevel(fmkMaxLevel()), zmax = naverZoomFromLevel(4), z = NK.map.getZoom();
        if (z < zmin) { NK.map.setZoom(zmin); } else if (z > zmax) { NK.map.setZoom(zmax); }
      }
    } else {
      if (!K.ready || !K.map) { return false; }
      if (box) {
        try { K.map.setBounds(box, fmkPad(), 46, fmkPad(), 46); } catch (e3) {}
      } else {
        K.map.setCenter(new kakao.maps.LatLng(p.lat, p.lng));
        if (K.map.setLevel) { K.map.setLevel(FMK_LEVEL); }
      }
      if (K.map.getLevel && K.map.setLevel) {
        var lv = K.map.getLevel();
        if (lv > fmkMaxLevel()) { K.map.setLevel(fmkMaxLevel()); } else if (lv < 4) { K.map.setLevel(4); }
      }
    }
    if (!box) {
      VIEW.center = { lat: p.lat, lng: p.lng };
      VIEW.level = FMK_LEVEL;
    }
    FMK.needFocus = false;
    return true;
  }

  /* 도착지 기준으로 지도에 얹는 묶음인가 (날씨만 구간 전체 보기) */
  function fmkNearSeg() { return WXSEG === 'food' || WXSEG === 'park' || WXSEG === 'hub'; }

  /* 묶음별로 지도에 얹을 도착지 주변 항목 — 목록 카드와 같은 배열을 그대로 쓴다 */
  function fmkSource() {
    if (WXSEG === 'food') { return FOOD.shown || []; }
    if (WXSEG === 'park') { return parkItems(WX.parkRes); }
    if (WXSEG === 'hub') { return hubItems(WX.hubRows); }
    return [];
  }

  /* 카드 목록과 지도 마커를 맞춘다. 같은 목록·같은 지도면 다시 그리지 않는다. */
  function foodMapSync() {
    try {
      var p = destPlace(), items = fmkNearSeg() ? fmkSource() : [], idl = [], i, dk, fk, sig, prov;
      if (!fmkNearSeg() || !p) { foodMapClear(); if (!p) { FMK.destKey = ''; FMK.fitFor = ''; } return; }
      if (!activeMapReady()) { return; }
      dk = wxKeyOf(p);
      fk = WXSEG + '|' + dk;
      if (dk !== FMK.destKey) { FMK.destKey = dk; FMK.needFocus = true; FMK.sig = ''; }
      if (items.length && (FMK.needFocus || FMK.fitFor !== fk)) {
        /* 지도를 옮기기 전에 이전 마커를 먼저 지운다 — 화면 밖으로 밀린 뒤에는 SDK가 남길 수 있다 */
        fmkClearK();
        fmkClearN();
        fmkInfoClose();
        FMK.sig = '';
        if (fmkFocus(p, items)) { FMK.fitFor = fk; }
        try { syncToPin(); } catch (e) {}
      }
      if (!items.length) { foodMapClear(); return; }
      if (!fmkZoomOk()) { foodMapClear(); return; }
      for (i = 0; i < items.length; i++) { idl.push(items[i].id); }
      sig = WXSEG + '|' + dk + '|' + (WXSEG === 'food' ? FOOD.kind : '') + '|' + fmkLevel() + '|' + idl.join(',');
      prov = provider();
      if (sig === FMK.sig && prov === FMK.built && FMK.vis) { return; }
      FMK.items = items;
      FMK.sig = sig;
      FMK.built = prov;
      if (prov === 'naver') { fmkDrawN(items); } else { fmkDrawK(items); }
      FMK.vis = true;
      fmkUi(true);
    } catch (e) {}
  }

  /* 확대 수준이 바뀔 때 — 축소하면 마커를 숨기고 다시 확대하면 보인다 */
  function foodMapZoom() {
    if (!fmkNearSeg()) { return; }
    if (!fmkZoomOk()) { foodMapClear(); return; }
    foodMapSync();
    /* SDK가 레벨을 늦게 적용하고 idle을 한 번 더 보낼 때가 있어 한 번 더 맞춰 둔다 */
    if (typeof setTimeout === 'function') {
      setTimeout(function () { try { foodMapSync(); } catch (e) {} }, 280);
    }
  }

  /* 여행 탭 묶음을 바꿀 때 — 맛집·주차장·역·터미널이면 도착지 확대 + 마커, 날씨면 구간 전체 보기 */
  function foodMapSeg(key) {
    var prev = FMK.seg;
    FMK.seg = key;
    if (key === 'food' || key === 'park' || key === 'hub') {
      FMK.needFocus = true;
      FMK.sig = '';
      foodMapSync();
      return;
    }
    foodMapClear();
    if (prev === 'food' || prev === 'park' || prev === 'hub') { try { paintGeo(true); } catch (e) {} }
  }

  /* ---------- 안내 문구 · 길찾기 링크 ---------- */
  /* 지도 아래 거리 문구 — 왕복이면 왕복 총거리와 편도 거리를 같이 적는다 (S.trip.km은 편도 기준) */
  function kmPhrase(approx) {
    var one = Math.max(0, Math.round(toNum(S.trip.km, 0)));
    if (!S.trip.round) { return (approx ? '약 ' : '') + '<b>' + comma(one) + 'km</b>'; }
    return '왕복 ' + (approx ? '약 ' : '') + '<b>' + comma(one * 2) + 'km</b> (편도 ' + comma(one) + 'km)';
  }
  /* 자차 예상 시간 — 편도 소식을 왕복일 때만 두 배로 (calcTrip의 소요 시간 규칙과 같게) */
  function driveTimePhrase() {
    if (!(DIST.min > 0)) { return ''; }
    var m = Math.round(DIST.min);
    return ' · 약 ' + timeText(S.trip.round ? m * 2 : m);
  }

  function updateMapStat() {
    var el = $('mapStat');
    if (!el) { return; }
    if (GEO.from && GEO.to) {
      var g = geoStraightKm();
      var p = TRIP_PRESETS[S.trip.preset];
      if (p && p.from && p.to && S.trip.preset !== 'custom') {
        setDistBadge('공시');
        el.innerHTML = '<b>' + escHtml(p.name) + '</b> 예시 구간 · 공시 거리 ' + kmPhrase() + '로 계산 중 (직선 ' + Math.round(g.sum) + 'km) — 출발지·도착지를 검색하면 바뀝니다';
      } else if (DIST.src === 'real' && DIST.live && liveFor(S.trip.km)) {
        setDistBadge('카카오내비');
        el.innerHTML = '카카오내비 실시간 경로 ' + kmPhrase() + driveTimePhrase() +
          ' · 통행료 ' + comma(DIST.live.toll) + '원' +
          (DIST.live.taxi > 0 ? ' · 예상 택시 ' + comma(DIST.live.taxi) + '원' : '') +
          (GEO_VIAS.length ? ' (경유지 ' + GEO_VIAS.length + '곳 포함)' : '');
      } else if (DIST.src === 'real') {
        setDistBadge('실측');
        el.innerHTML = '실제 도로 거리 ' + kmPhrase() + driveTimePhrase() +
          (driveTimePhrase() ? '으로' : '로') + ' 계산했어요 · 요금·시간도 이 거리 기준' +
          (GEO_VIAS.length ? ' (경유지 ' + GEO_VIAS.length + '곳 포함)' : '');
      } else if (GEO_VIAS.length) {
        setDistBadge('근사');
        el.innerHTML = '출발→경유→도착 직선 ' + g.sum.toFixed(1) + 'km × 1.28 → <b>도로 ' + kmPhrase(true) + '</b> (근사치)';
      } else {
        setDistBadge('근사');
        el.innerHTML = '직선 ' + g.sum.toFixed(1) + 'km × 1.28 → <b>도로 ' + kmPhrase(true) + '</b> (근사치)';
      }
      return;
    }
    if (GEO_LBL.from && GEO_LBL.to) {
      setDistBadge('입력 거리');
      el.innerHTML = '<b>' + escHtml(GEO_LBL.from) + ' → ' + escHtml(GEO_LBL.to) + '</b> · 입력한 거리 ' + kmPhrase() + '로 계산 중 (지도 위치 없음)';
      return;
    }
    if (GEO.from || GEO_VIAS.length || GEO.to) {
      setDistBadge('');
      el.innerHTML = (GEO.from ? '도착지' : '출발지') + '를 정하면 거리와 요금을 계산해요.';
      return;
    }
    setDistBadge('');
    el.innerHTML = '출발지와 도착지를 검색하면 거리와 요금이 자동으로 채워져요.';
  }

  function updateRouteLink() {
    /* 길찾기 링크는 어디로 탭 한 곳만 둔다 — 수단 상세는 「길찾기 · 앱 선택」 하나로 */
    var list = [$('kakaoRoute')];
    if (!GEO.from || !GEO.to) {
      for (var i = 0; i < list.length; i++) { if (list[i]) { list[i].hidden = true; } }
      return;
    }
    var f = GEO.from, t = GEO.to;
    var naver = mapProviderNow() === 'naver';
    var url = naver ? naverRouteWebUrl(f, t) : kakaoRouteUrl(f, t);
    if (!url) { return; }
    var tx = naver ? '네이버지도 길찾기' : '카카오맵 길찾기';
    for (var j = 0; j < list.length; j++) {
      var el = list[j];
      if (!el) { continue; }
      el.href = url;
      el.hidden = false;
      var sp = null;
      try { sp = el.querySelector('.maplink-tx'); } catch (e) { sp = null; }
      if (sp) { sp.textContent = tx; }
    }
  }

  /* ---------- 지도 초기화 · 실패 시 대비 ---------- */
  function mapFail() {
    if (K.fail) { return; }
    K.fail = true; K.ready = false;
    /* 카카오 지도가 죽어도 네이버 지도가 살아 있으면 그걸로 보여준다 */
    if (NK.ready && hasNaverKey()) { MP.provider = 'naver'; showMap(); return; }
    var f = $('mapFail'), m = $('kmap');
    if (m) { m.style.display = 'none'; }
    if (f) { f.className = 'mapfail is-on'; }
    /* 지도 화면이 없어졌으니 입력을 막지 않는다 — 검색만 안 되고 거리는 직접 넣을 수 있다 */
    if (!K.places) {
      var stp = $('geoStep');
      if (stp) { stp.textContent = '거리 직접 입력'; stp.hidden = false; }
      var ms = $('mapStat');
      if (ms) { ms.textContent = '장소 검색을 불러오지 못했어요 · 아래에서 편도 거리를 직접 넣어 계산할 수 있어요.'; }
    }
  }

  function initMap() {
    /* 지도 화면은 걷어냈지만, 장소 검색·지오코딩은 같은 SDK를 쓰므로 서비스는 그대로 준비한다. */
    var box = $('kmap');
    var svcTries = 0;
    var go = function () {
      /* SDK는 떴는데 services 라이브러리가 늦게 붙는 경우가 있어 잠깐 기다린다 */
      if (!(kakao.maps && kakao.maps.services)) {
        svcTries = svcTries + 1;
        if (svcTries > 25) { mapFail(); return; }
        if (typeof setTimeout === 'function') { setTimeout(go, 200); }
        return;
      }
      try {
        K.geocoder = new kakao.maps.services.Geocoder();
        K.places = new kakao.maps.services.Places();
        K.ready = true;
        if (box && mapPaneVisible()) {
          createKakaoMap();
        }
        drawGeo();
        if (GEO.from && GEO.to) { fetchRoadKm(GEO.from, GEO_VIAS, GEO.to, S.trip.preset !== 'custom'); }
        refreshDest(false);
      } catch (e) { mapFail(); }
    };
    try {
      if (kakao.maps && typeof kakao.maps.load === 'function') { kakao.maps.load(go); } else { go(); }
    } catch (e) { mapFail(); }
  }

  /* 여행 탭이 보이는 중일 때만 지도를 만든다 — 숨겨진 0px 컨테이너에서 만들면 깨진다 */
  function mapPaneVisible() {
    var p = $('paneWeather');
    if (!p || p.hidden) { return false; }
    var sc = $('mapScreen');
    return !!(sc && sc.offsetHeight > 0);
  }

  function createKakaoMap() {
    var box = $('kmap');
    if (!box || K.map) { return false; }
    try {
      K.map = new kakao.maps.Map(box, {
        center: new kakao.maps.LatLng(VIEW.center.lat, VIEW.center.lng), level: clampNum(VIEW.level, 1, 14),
        draggable: MAP_PAN, scrollwheel: false, disableDoubleClickZoom: !MAP_PAN
      });
      try { K.map.relayout(); } catch (e) {}
      applyPanMode();
      bindKakaoView();
      return true;
    } catch (e) { K.map = null; return false; }
  }

  /* 여행 탭을 열 때·창 크기가 바뀔 때 지도를 깨우고 크기를 다시 잡는다 */
  function wakeMap(fit) {
    if (!$('paneWeather')) { return; }
    if (!K.ready) { return; }
    if (K.map && !mapPaneVisible()) { return; }
    var made = false;
    if (!K.map && !K.fail) { made = createKakaoMap(); }
    if (!K.map) { return; }
    try { K.map.relayout(); } catch (e) {}
    if (provider() === 'naver' && NK.ready && NK.map) {
      try { naver.maps.Event.trigger(NK.map, 'resize'); } catch (e) {}
    }
    showMap();
    if (fit || made) { paintGeo(true); }
  }

  function bootMap() {
    var tries = 0;
    (function retry() {
      if (hasKakao()) { initMap(); return; }
      tries = tries + 1;
      if (tries > 12) { mapFail(); return; }
      if (typeof setTimeout === 'function') { setTimeout(retry, 400); }
    })();
  }

  /* ---------- 입력 연결 ---------- */
  function bindGeoFocus() { /* 칸별 연결은 bindGeoField가 한다 */ }

  /* 입력칸을 눌렀을 때 보여줄 후보 — 지금 값으로 바로 검색 */
  function geoPrimeAc(w) {
    var inp = geoInput(w);
    var q = String((inp && inp.value) || '').replace(/^\s+|\s+$/g, '');
    if (q.length < 1) { return; }
    var show = function (items) {
      var cur = String((inp && inp.value) || '').replace(/^\s+|\s+$/g, '');
      if (cur !== q) { return; }
      renderAc(w, items);
    };
    var hit = acCacheGet(q);
    if (hit && hit.length) { renderAc(w, hit); return; }
    var local = (typeof calAcFallback === 'function') ? calAcFallback(q) : [];
    if (local.length) { renderAc(w, local); }
    if (!K.ready || typeof searchWhich !== 'function') { return; }
    var seq = acSeqNext(w);
    searchWhich(w, q, function (items) {
      if (seq !== AC_SEQ[w]) { return; }
      if (inp && String(inp.value || '').replace(/^\s+|\s+$/g, '') !== q) { return; }
      acCacheSet(q, items);
      show((items && items.length) ? items : local);
    });
  }

  /* 추천을 안 누르고 이름만 써서 확정했을 때 좌표를 찾아 구간을 다시 계산한다 */
  function geoResolveTyped(w, q) {
    var want = String(q || '').replace(/^\s+|\s+$/g, '');
    if (!want) { return; }
    var inp = geoInput(w);
    var apply = function (it) {
      if (!it || !isFinite(it.lat) || !isFinite(it.lng)) { return false; }
      if (inp && String(inp.value || '').replace(/^\s+|\s+$/g, '') !== want) { return false; }
      setGeo(w, { name: it.name || want, addr: it.addr || '', lat: it.lat, lng: it.lng, kind: it.kind || '장소' });
      return true;
    };
    var tryLocal = function () {
      var base = (typeof calAcFallback === 'function') ? calAcFallback(want) : [], i;
      for (i = 0; i < base.length; i++) { if (String(base[i].name) === want) { return apply(base[i]); } }
      for (i = 0; i < base.length; i++) { if (apply(base[i])) { return true; } }
      return false;
    };
    var cached = acCacheGet(want);
    if (cached && cached.length && apply(cached[0])) { return; }
    if (!K.ready || typeof searchWhich !== 'function') { tryLocal(); return; }
    searchWhich(w, want, function (items) {
      var arr = items || [], pick = null, i;
      for (i = 0; i < arr.length; i++) { if (String(arr[i].name) === want) { pick = arr[i]; break; } }
      if (!pick && arr.length) { pick = arr[0]; }
      if (pick && apply(pick)) { return; }
      tryLocal();
    });
  }

  /* 한 칸(출발지·경유지·도착지)의 입력 연결 — 경유지 줄이 새로 생길 때마다 그 줄만 따로 부른다 */
  function bindGeoField(k) {
    var inp = geoInput(k), box = acBox(k);
    if (!inp || inp.getAttribute('data-bound') === '1') { return; }
    inp.setAttribute('data-bound', '1');
    if (AC_CUR[k] === undefined) { AC_CUR[k] = -1; }
    inp.addEventListener('focus', function () {
      GEO_FOCUS = k; syncGoCheap();
      if (GEO_TAP && GEO_TAP.w === k) { return; }
      if (GEO_EDIT[k]) { return; }
      var g = geoOf(k);
      var cur = String(inp.value || '').replace(/^\s+|\s+$/g, '');
      if (!cur) { return; }
      if (g && String(g.name) === cur) { return; }
      geoPrimeAc(k);
    });
    inp.addEventListener('blur', function () {
      if (GEO_FOCUS === k) { GEO_FOCUS = ''; }
      GEO_TAP = null;
      geoEndEdit(k);
      if (typeof setTimeout === 'function') {
        setTimeout(function () { closeAc(k); syncGoCheap(); }, 180);
      } else { closeAc(k); syncGoCheap(); }
    });
    /* 칸을 누르면 이전 글자를 지우고 바로 새로 칠 수 있게 — 마우스·아이폰 손가락 공통 */
    inp.addEventListener('pointerdown', function (ev) {
      GEO_TAP = { w: k, x: Number(ev.clientX) || 0, y: Number(ev.clientY) || 0 };
    });
    inp.addEventListener('pointerup', function (ev) {
      if (!GEO_TAP || GEO_TAP.w !== k) { return; }
      var dx = (Number(ev.clientX) || 0) - GEO_TAP.x, dy = (Number(ev.clientY) || 0) - GEO_TAP.y;
      GEO_TAP = null;
      if (dx * dx + dy * dy > 144) { return; }   /* 12px 넘게 움직였으면 스크롤로 본다 */
      geoBeginEdit(k);
    });
    inp.addEventListener('pointercancel', function () { if (GEO_TAP && GEO_TAP.w === k) { GEO_TAP = null; } });
    inp.addEventListener('click', function () { geoBeginEdit(k); });
    inp.addEventListener('input', function () {
      var q = (inp.value || '').trim();
      if (AC_TIMER[k] && typeof clearTimeout === 'function') { clearTimeout(AC_TIMER[k]); }
      if (q.length < 2) { closeAc(k); acSpin(k, false); return; }
      if (!K.ready) {
        var loc = (typeof calAcFallback === 'function') ? calAcFallback(q) : [];
        if (loc.length) { renderAc(k, loc); }
        return;
      }
      var hit = acCacheGet(q);
      if (hit) { renderAc(k, hit); acSpin(k, false); return; }
      var seq = acSeqNext(k);
      AC_TIMER[k] = setTimeout(function () {
        if (seq !== AC_SEQ[k]) { return; }
        acSpin(k, true);
        searchWhich(k, q, function (items) {
          if (seq !== AC_SEQ[k]) { return; }   /* 늦게 온 응답은 목록을 덮지 않는다 */
          acSpin(k, false);
          acCacheSet(q, items);
          if ((inp.value || '').trim() !== q) { return; }
          renderAc(k, items);
        });
      }, 110);
    });
    inp.addEventListener('keydown', function (ev) {
      var key = ev.key;
      if (key === 'Enter') {
        if (ev.preventDefault) { ev.preventDefault(); }
        if (AC_CUR[k] >= 0) { chooseAc(k, AC_CUR[k]); return; }
        if (AC[k] && AC[k].length) { chooseAc(k, 0); return; }
        manualSearch(k);
        return;
      }
      if (key === 'Escape') { closeAc(k); geoEndEdit(k); return; }
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        if (ev.preventDefault) { ev.preventDefault(); }
        var n = AC[k] ? AC[k].length : 0;
        if (!n) { return; }
        AC_CUR[k] = key === 'ArrowDown' ? (AC_CUR[k] + 1) % n : (AC_CUR[k] - 1 + n) % n;
        markAc(k);
      }
    });
    inp.addEventListener('change', function () {
      if (GEO_SET_VAL[k]) { GEO_SET_VAL[k] = false; return; }
      var q = String(inp.value || '').replace(/^\s+|\s+$/g, '');
      var cur = geoOf(k);
      if (cur && String(cur.name) === q) { return; }
      /* 목록에서 고르지 않고 칸을 떠났으면 정해진 이름으로 되돌린다 (검색 취소) */
      syncGeoInputs();
    });
    if (box) {
      var pickFromBox = function (ev) {
        var t = ev.target, idx = null;
        while (t && t !== box) {
          if (t.getAttribute && t.getAttribute('data-i') !== null) { idx = t.getAttribute('data-i'); break; }
          t = t.parentNode;
        }
        if (idx !== null && idx !== undefined) {
          if (ev.preventDefault) { ev.preventDefault(); }
          chooseAc(k, parseInt(idx, 10));
        }
      };
      box.addEventListener('mousedown', pickFromBox);
      box.addEventListener('click', pickFromBox);
    }
    var fd = fieldElOf(k);
    if (fd && fd.getAttribute('data-fbound') !== '1') {
      fd.setAttribute('data-fbound', '1');
      fd.addEventListener('click', function (ev) {
        var t = ev.target;
        if (t && t.closest && (t.closest('.rt-x') || t.closest('.rt-vdel'))) { return; }
        var ip = geoInput(k);
        if (!ip) { return; }
        if (document.activeElement !== ip) { try { ip.focus(); } catch (e) {} }
        geoBeginEdit(k);
      });
    }
    var clr = clearElOf(k);
    if (clr) {
      clr.addEventListener('click', function (ev) {
        if (ev.preventDefault) { ev.preventDefault(); }
        if (ev.stopPropagation) { ev.stopPropagation(); }
        setGeoOf(k, null);
        if (k === 'from') { GEO_LBL.from = ''; }
        else if (k === 'to') { GEO_LBL.to = ''; }
        GEO_EDIT[k] = false;
        closeAc(k);
        syncGeoInputs();
        if (GEO.from && GEO.to) { recalcFromGeo(); } else { render(); }
        drawGeo();
        pushUrl();
        syncRouteUI();
      });
    }
  }

  function bindGeo() {
    bindGeoField('from');
    bindGeoField('to');
    var sw = $('btnSwap');
    if (sw) { sw.addEventListener('click', swapGeo); }
    var addS = $('btnAddStop');
    if (addS) { addS.addEventListener('click', addStop); }
    /* 카드 바깥을 누르면 검색을 닫는다 */
    if (document.addEventListener) {
      document.addEventListener('pointerdown', function (ev) {
        var t = ev.target;
        if (!t || !t.closest) { return; }
        if (t.closest('.rt-card')) { return; }
        closeAllAc();
      }, true);
    }
    /* 화면 폭이 바뀌면 ⇄ 자리와 결과 상자 높이를 다시 잡는다 */
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', function () { layoutSwap(); syncSugPanel(); });
      window.addEventListener('orientationchange', function () { setTimeout(function () { layoutSwap(); syncSugPanel(); }, 250); });
    }
  }

  /* ================= 자주 가는 길 (localStorage) ================= */
  var SAVED_KEY = 'trip.savedRoutes.v1';
  var SAVED_MAX = 9;
  var SAVED_NODES = [];

  function storageOk() {
    try { return typeof localStorage !== 'undefined' && !!localStorage; } catch (e) { return false; }
  }

  function loadSaved() {
    if (!storageOk()) { return []; }
    try {
      var raw = localStorage.getItem(SAVED_KEY);
      if (!raw) { return []; }
      var arr = JSON.parse(raw);
      if (!arr || typeof arr.length !== 'number') { return []; }
      var out = [];
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (!it || !it.id || !it.from || !it.to || !it.from.name || !it.to.name) { continue; }
        if (!isFinite(it.km)) { continue; }
        var okF = isNum(it.from.lat) && isNum(it.from.lng);
        var okT = isNum(it.to.lat) && isNum(it.to.lng);
        /* 좌표가 없어도 주소를 직접 적어 담은 구간(manual)은 허용한다 */
        if (!(okF && okT) && !it.manual) { continue; }
        out.push(it);
      }
      return tombDrop('route', out, tombIdOf).arr.slice(0, SAVED_MAX);
    } catch (e) { return []; }
  }

  function persistSaved(arr) {
    if (!storageOk()) { return false; }
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(arr)); return true; } catch (e) { return false; }
  }

  /* 좌표로 구간을 식별 — 같은 구간을 또 담으면 새로 늘리지 않고 갱신 */
  function routeId(f, v, t) {
    var okF = f && isNum(f.lat) && isNum(f.lng);
    var okT = t && isNum(t.lat) && isNum(t.lng);
    if (!okF || !okT) {
      var s = 'm|' + String((f && f.name) || '') + '|' + String((v && v.name) || '') + '|' + String((t && t.name) || '');
      var h = 0;
      for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) % 1000000007; }
      return 'm' + h;
    }
    var s2 = 'r' + Math.round(f.lat * 1000) + '-' + Math.round(f.lng * 1000);
    if (v && isNum(v.lat) && isNum(v.lng)) { s2 += '-v' + Math.round(v.lat * 1000) + '-' + Math.round(v.lng * 1000); }
    return s2 + '-' + Math.round(t.lat * 1000) + '-' + Math.round(t.lng * 1000);
  }

  /* 좌표(마지막 지점)로 남는 거리 — 출발→(경유)→도착 직선 × 1.28 */
  function straightKmOf(f, v, t) {
    var pts = [];
    if (f) { pts.push(f); }
    if (v) { pts.push(v); }
    if (t) { pts.push(t); }
    var sum = 0;
    for (var i = 1; i < pts.length; i++) { sum += haversineKm(pts[i - 1], pts[i]); }
    return roadKmFromStraight(sum);
  }

  /* ================= 자주 가는 길 추가 패널 (인라인) ================= */
  var AR_IDS = { from: 'arFrom', via: 'arVia', to: 'arTo' };
  var AR_ACS = { from: 'acArFrom', via: 'acArVia', to: 'acArTo' };
  var AR_CLR = { from: 'clrArFrom', via: 'clrArVia', to: 'clrArTo' };
  var AR_HNT = { from: 'hArFrom', via: 'hArVia', to: 'hArTo' };
  var AR_KEYS = ['from', 'via', 'to'];
  var AR = { open: false, mode: 'search', vopen: false, from: null, via: null, to: null };
  var AR_AC = { from: [], via: [], to: [] };
  var AR_CUR = { from: -1, via: -1, to: -1 };
  var AR_TM = { from: null, via: null, to: null };

  function arInp(w) { return $(AR_IDS[w]); }
  function arBox(w) { return $(AR_ACS[w]); }

  function arSync() {
    for (var i = 0; i < AR_KEYS.length; i++) {
      var w = AR_KEYS[i], g = AR[w], h = $(AR_HNT[w]), clr = $(AR_CLR[w]);
      if (clr) { clr.className = 'gclear' + (g ? ' is-on' : ''); }
      if (h) {
        if (!g || !g.addr || g.addr === g.name) { h.hidden = true; h.innerHTML = ''; }
        else { h.hidden = false; h.innerHTML = '<b>' + escHtml(g.name) + '</b> · ' + escHtml(g.addr); }
      }
    }
    var row = $('arStopRow'), wrap = $('arStopWrap');
    if (row) { row.hidden = !AR.vopen; }
    if (wrap) { wrap.hidden = AR.vopen; }
  }

  function arSetMode(mode) {
    AR.mode = (mode === 'manual') ? 'manual' : 'search';
    var seg = $('segArMode');
    if (seg) {
      var bs = seg.querySelectorAll('button[data-armode]');
      for (var i = 0; i < bs.length; i++) {
        var on = bs[i].getAttribute('data-armode') === AR.mode;
        bs[i].className = on ? 'is-on' : '';
        bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    var kw = $('arKmWrap');
    if (kw) { kw.hidden = AR.mode !== 'manual'; }
    var sub = $('apSub');
    if (sub && AR.view === 'form') {
      sub.textContent = AR.mode === 'manual'
        ? '주소를 직접 적고, 필요하면 거리도 직접'
        : '출발·도착을 새로 골라 담아요';
    }
    var pf = arInp('from'), pv = arInp('via'), pt = arInp('to');
    if (pf) { pf.setAttribute('placeholder', AR.mode === 'manual' ? '예: 부산 사하구 하단동' : '예: 부산 사하구'); }
    if (pv) { pv.setAttribute('placeholder', AR.mode === 'manual' ? '예: 대전 유성구 봉명동' : '예: 대전 유성구'); }
    if (pt) { pt.setAttribute('placeholder', AR.mode === 'manual' ? '예: 서울 강남구 역삼동' : '예: 서울 강남구'); }
  }

  function arClose(w) {
    var box = arBox(w), inp = arInp(w);
    if (box) { box.className = 'ac'; box.innerHTML = ''; }
    AR_AC[w] = []; AR_CUR[w] = -1;
    if (inp) { inp.setAttribute('aria-expanded', 'false'); }
  }

  function arMark(w) {
    var box = arBox(w);
    if (!box) { return; }
    var lis = box.querySelectorAll('li[data-i]');
    for (var i = 0; i < lis.length; i++) {
      lis[i].className = (i === AR_CUR[w]) ? 'is-cur' : '';
    }
  }

  function arShowMsg(w, msg) {
    var box = arBox(w), inp = arInp(w);
    AR_AC[w] = []; AR_CUR[w] = -1;
    if (!box) { return; }
    box.innerHTML = '<li class="ac-empty">' + escHtml(msg) + '</li>';
    box.className = 'ac is-on';
    fitAcBox(box, inp);
    if (inp) { inp.setAttribute('aria-expanded', 'true'); }
  }

  function arRender(w, items) {
    var box = arBox(w), inp = arInp(w), html = '', i;
    AR_AC[w] = items || []; AR_CUR[w] = -1;
    if (!AR_AC[w].length) { arShowMsg(w, '검색 결과가 없어요. 주소를 직접 적어도 담을 수 있어요.'); return; }
    for (i = 0; i < AR_AC[w].length; i++) {
      var it = AR_AC[w][i];
      html += '<li role="option" data-i="' + i + '">' +
        '<span class="ac-n"><b>' + escHtml(it.name) + '</b><em>' + escHtml(it.kind) + '</em></span>' +
        (it.addr && it.addr !== it.name ? '<span class="ac-a">' + escHtml(it.addr) + '</span>' : '') +
        '</li>';
    }
    if (box) { box.innerHTML = html; box.className = 'ac is-on'; }
    fitAcBox(box, inp);
    if (inp) { inp.setAttribute('aria-expanded', 'true'); }
  }

  function arChoose(w, idx) {
    var it = AR_AC[w] && AR_AC[w][idx];
    if (!it) { return; }
    AR[w] = { name: it.name, addr: it.addr || it.name, lat: it.lat, lng: it.lng, kind: it.kind };
    arClose(w);
    var inp = arInp(w);
    if (inp) { inp.value = it.name; }
    arSync();
  }

  function resetAr() {
    AR.from = null; AR.via = null; AR.to = null;
    AR.vopen = false;
    for (var i = 0; i < AR_KEYS.length; i++) {
      var w = AR_KEYS[i], inp = arInp(w);
      if (inp) { inp.value = ''; }
      arClose(w);
    }
    var km = $('arKm');
    if (km) { km.value = ''; }
    arSetMode('search');
    arSync();
  }

  function openAddPanel() {
    var p = $('addRoutePanel'), btn = $('btnAddRoute');
    if (!p) { return; }
    resetAr();
    p.hidden = false;
    AR.open = true;
    if (btn) { btn.setAttribute('aria-expanded', 'true'); btn.className = 'addroute is-open'; }
    apView('pick');
    syncSaveNow();
    if (p.scrollIntoView) { try { p.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }

  /* 패널의 두 갈래 — '지금 구간 저장'(기본) / '직접 입력'(폼 펼치기) */
  function apView(v) {
    var form = $('apForm'), man = $('btnApManual'), sub = $('apSub');
    var showForm = (v === 'form');
    AR.view = showForm ? 'form' : 'pick';
    if (form) { form.hidden = !showForm; }
    if (man) {
      man.className = 'appick' + (showForm ? ' is-on' : '');
      man.setAttribute('aria-expanded', showForm ? 'true' : 'false');
    }
    if (sub) {
      sub.textContent = showForm
        ? (AR.mode === 'manual' ? '주소를 직접 적고, 필요하면 거리도 직접' : '출발·도착을 새로 골라 담아요')
        : '지금 구간을 저장하거나, 새로 입력해서 추가할 수 있어요';
    }
    if (showForm) {
      var inp = arInp('from');
      if (inp && inp.focus) { try { inp.focus(); } catch (e) {} }
    }
  }

  /* 지금 화면 구간의 이름 (저장 버튼에 그대로 보여 준다) */
  function nowRouteName() {
    var f = placeOf('from'), t = placeOf('to');
    if (!f || !t) { return ''; }
    var bits = [f.name], i;
    for (i = 0; i < GEO_VIAS.length; i++) { if (GEO_VIAS[i]) { bits.push(GEO_VIAS[i].name); } }
    bits.push(t.name);
    return bits.join(' → ');
  }

  function syncSaveNow() {
    var btn = $('btnSaveNow'), nm = $('apNowName'), qk = $('btnFavQuick'), fi = $('favInFormWrap');
    var name = nowRouteName();
    if (nm) { nm.textContent = name || '위에서 구간을 먼저 골라 주세요'; }
    if (btn) { btn.disabled = !name; }
    if (qk) { qk.hidden = false; qk.disabled = false; }
    if (fi) { fi.hidden = false; }
  }

  /* 저장해 둔 경유지(한 곳 또는 배열)를 지도 위 GEO 객체로 */
  function savedNodeList(arr) {
    var out = [], i;
    if (!arr) { return out; }
    var list = (Object.prototype.toString.call(arr) === '[object Array]') ? arr : [arr];
    for (i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v || !v.name) { continue; }
      out.push({ name: v.name, addr: v.addr, lat: v.lat, lng: v.lng, kind: '자주 가는 길' });
    }
    return out;
  }

  function hasSavedId(id) {
    var arr = loadSaved();
    for (var i = 0; i < arr.length; i++) { if (String(arr[i].id) === String(id)) { return true; } }
    return false;
  }

  /* 지금 구간을 그대로 담는다 — 지금 계산 중인 거리·요금을 유지 */
  function commitNow(f, v, t, vias) {
    if (!storageOk()) { toast('이 브라우저에서는 저장할 수 없어요'); return false; }
    if (!f || !t) { toast('위에서 출발지와 도착지를 먼저 골라 주세요'); return false; }
    var id = routeId(f, v, t);
    if (hasSavedId(id)) { toast('이미 저장된 길이에요'); return false; }
    var vlist = [], nameBits = [f.name], i;
    if (vias && vias.length) { for (i = 0; i < vias.length; i++) { vlist.push(vias[i]); } }
    else if (v) { vlist.push(v); }
    var vsave = [];
    for (i = 0; i < vlist.length; i++) {
      if (!vlist[i] || !isNum(vlist[i].lat) || !isNum(vlist[i].lng)) { continue; }
      vsave.push({ name: vlist[i].name, addr: vlist[i].addr || vlist[i].name, lat: vlist[i].lat, lng: vlist[i].lng });
      nameBits.push(vlist[i].name);
    }
    nameBits.push(t.name);
    var item = {
      id: id,
      label: nameBits.join(' → '),
      from: { name: f.name, addr: f.addr || f.name, lat: f.lat, lng: f.lng },
      via: vsave.length ? vsave[0] : null,
      vias: vsave,
      to: { name: t.name, addr: t.addr || t.name, lat: t.lat, lng: t.lng },
      km: S.trip.km, toll: S.trip.toll, ktx: S.trip.ktx, bus: S.trip.bus, air: S.trip.air,
      manual: !(isNum(f.lat) && isNum(f.lng) && isNum(t.lat) && isNum(t.lng))
    };
    if (!upsertSaved(item)) { toast('저장에 실패했어요'); return false; }
    closeAddPanel();
    renderSaved();
    applySaved(item.id);
    toast('자주 가는 길에 담았어요');
    return true;
  }

  function saveNow() {
    var f = GEO.from, v = GEO.via, t = GEO.to;
    if (!f || !t) {
      if (GEO_LBL.from && GEO_LBL.to) {
        var mk = function (name) { return { name: name, addr: name, lat: NaN, lng: NaN }; };
        return commitNow(mk(GEO_LBL.from), null, mk(GEO_LBL.to));
      }
      toast('위에서 출발지와 도착지를 먼저 골라 주세요');
      return false;
    }
    return commitNow(f, v, t, GEO_VIAS);
  }

  /* 저장한 길 이름 바꾸기 (비우면 이름 없이 자동 이름으로) */
  function renameSaved(id, label) {
    var arr = loadSaved(), hit = null;
    for (var i = 0; i < arr.length; i++) { if (String(arr[i].id) === String(id)) { hit = arr[i]; } }
    if (!hit) { return ''; }
    var name = (label === undefined || label === null) ? '' : String(label).replace(/\s+/g, ' ').trim();
    if (name) { hit.label = name.slice(0, 40); } else { delete hit.label; }
    persistSaved(arr);
    renderSaved();
    return hit.label || '';
  }

  function closeAddPanel() {
    var p = $('addRoutePanel'), btn = $('btnAddRoute');
    AR.open = false;
    if (p) { p.hidden = true; }
    if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.className = 'addroute'; }
    resetAr();
  }

  function arSearch(w, q) {
    searchWhich(w, q, function (items) {
      var inp = arInp(w);
      if (inp && (inp.value || '').trim() !== q) { return; }
      arRender(w, items);
    });
  }

  /* 좌표가 없는 입력은 주소로 한 번 더 찾아본다 */
  function arResolve(w, text, cb) {
    if (AR[w]) { cb(AR[w]); return; }
    if (!text || !K.ready) { cb(null); return; }
    var done = false;
    try {
      searchWhich(w, text, function (items) {
        if (done) { return; }
        done = true;
        cb(items && items.length ? items[0] : null);
      });
    } catch (e) { if (!done) { done = true; cb(null); } }
  }

  function arReadKm() {
    var el = $('arKm');
    if (!el) { return null; }
    var raw = String(el.value === undefined || el.value === null ? '' : el.value).trim();
    if (raw === '') { return null; }
    var v = parseFloat(raw);
    return isFinite(v) ? v : null;
  }

  function arNames() {
    var f = arInp('from'), t = arInp('to'), v = arInp('via');
    return {
      from: f ? String(f.value || '').trim() : '',
      to: t ? String(t.value || '').trim() : '',
      via: (AR.vopen && v) ? String(v.value || '').trim() : ''
    };
  }

  function upsertSaved(item) {
    var arr = loadSaved(), out = [], i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id !== item.id) { out.push(arr[i]); } }
    out.unshift(item);
    out = out.slice(0, SAVED_MAX);
    return persistSaved(out);
  }

  function arCommit(f, v, t, km) {
    if (!storageOk()) { toast('이 브라우저에서는 저장할 수 없어요'); return; }
    km = clampNum(Math.round(toNum(km, 200)), 5, 1200);
    var est = tripFareEstimate(km);
    var cor = knownRouteFares(km, f ? (String(f.name || '') + ' ' + String(f.addr || '')) : '',
                              t ? (String(t.name || '') + ' ' + String(t.addr || '')) : '');
    if (cor) {
      if (cor.ktx) { est.ktx = cor.ktx; }
      if (cor.bus) { est.bus = cor.bus; }
    }
    var okF = f && isNum(f.lat) && isNum(f.lng);
    var okT = t && isNum(t.lat) && isNum(t.lng);
    var item = {
      id: routeId(f, v, t),
      from: { name: f.name, addr: f.addr || f.name, lat: f.lat, lng: f.lng },
      via: (v && isNum(v.lat) && isNum(v.lng))
        ? { name: v.name, addr: v.addr || v.name, lat: v.lat, lng: v.lng } : null,
      to: { name: t.name, addr: t.addr || t.name, lat: t.lat, lng: t.lng },
      km: km, toll: est.toll, ktx: est.ktx, bus: est.bus, air: est.air,
      manual: !(okF && okT)
    };
    if (!upsertSaved(item)) { toast('저장에 실패했어요'); return; }
    closeAddPanel();
    renderSaved();
    applySaved(item.id);
    toast('자주 가는 길에 담고 화면에도 적용했어요');
  }

  function saveAr() {
    var n = arNames();
    if (!n.from || !n.to) { toast('출발지와 도착지를 입력해 주세요'); return; }
    if (AR.mode === 'search' && (!AR.from || !AR.to)) {
      toast('검색 목록에서 출발지와 도착지를 골라 주세요');
      return;
    }
    var kmIn = arReadKm();
    if (AR.from && AR.to) {
      arCommit(AR.from, AR.via, AR.to, kmIn !== null ? kmIn : straightKmOf(AR.from, AR.via, AR.to));
      return;
    }
    /* 직접 입력: 좌표가 없는 쪽은 주소로 한 번 더 찾아보고, 그래도 없으면 입력한 거리로 담는다 */
    arResolve('from', n.from, function (f) {
      arResolve('to', n.to, function (t) {
        var kIn = arReadKm();
        if (f && t) {
          var vObj = AR.via;
          arCommit(f, vObj, t, kIn !== null ? kIn : straightKmOf(f, vObj, t));
          return;
        }
        if (kIn !== null) {
          var mk = function (name) { return { name: name, addr: name, kind: '직접 입력', lat: NaN, lng: NaN }; };
          arCommit(f || mk(n.from), null, t || mk(n.to), kIn);
          return;
        }
        toast('주소를 찾지 못했어요. 거리(km)를 넣으면 그래도 담을 수 있어요');
      });
    });
  }

  function bindAr() {
    for (var i = 0; i < AR_KEYS.length; i++) {
      (function (w) {
        var inp = arInp(w), box = arBox(w), clr = $(AR_CLR[w]);
        if (inp) {
          inp.addEventListener('input', function () {
            AR[w] = null;
            var q = (inp.value || '').trim();
            if (AR_TM[w]) { clearTimeout(AR_TM[w]); }
            if (q.length < 2) { arClose(w); return; }
            if (!K.ready) { return; }
            AR_TM[w] = setTimeout(function () { arSearch(w, q); }, 320);
          });
          inp.addEventListener('keydown', function (ev) {
            var k = ev.key;
            if (k === 'Enter') {
              if (ev.preventDefault) { ev.preventDefault(); }
              if (AR_CUR[w] >= 0) { arChoose(w, AR_CUR[w]); return; }
              if (AR_AC[w] && AR_AC[w].length) { arChoose(w, 0); return; }
              return;
            }
            if (k === 'Escape') { arClose(w); return; }
            if (k === 'ArrowDown' || k === 'ArrowUp') {
              if (ev.preventDefault) { ev.preventDefault(); }
              var n = AR_AC[w] ? AR_AC[w].length : 0;
              if (!n) { return; }
              AR_CUR[w] = k === 'ArrowDown' ? (AR_CUR[w] + 1) % n : (AR_CUR[w] - 1 + n) % n;
              arMark(w);
            }
          });
          inp.addEventListener('blur', function () {
            if (typeof setTimeout === 'function') { setTimeout(function () { arClose(w); }, 180); } else { arClose(w); }
          });
        }
        if (box) {
          box.addEventListener('mousedown', function (ev) {
            var t = ev.target, idx = null;
            while (t && t !== box) {
              if (t.getAttribute && t.getAttribute('data-i') !== null) { idx = t.getAttribute('data-i'); break; }
              t = t.parentNode;
            }
            if (idx !== null && idx !== undefined) {
              if (ev.preventDefault) { ev.preventDefault(); }
              arChoose(w, parseInt(idx, 10));
            }
          });
        }
        if (clr) {
          clr.addEventListener('click', function () {
            AR[w] = null;
            if (w === 'via') { AR.vopen = false; }
            if (inp) { inp.value = ''; }
            arClose(w);
            arSync();
          });
        }
      })(AR_KEYS[i]);
    }

    var addS = $('btnArAddStop');
    if (addS) {
      addS.addEventListener('click', function () {
        AR.vopen = true; arSync();
        var v = arInp('via');
        if (v && v.focus) { try { v.focus(); } catch (e) {} }
      });
    }
    var delS = $('btnArDelStop');
    if (delS) {
      delS.addEventListener('click', function () {
        AR.vopen = false; AR.via = null;
        var v = arInp('via');
        if (v) { v.value = ''; }
        arSync();
      });
    }
    var segB = $('segBook');
    if (segB) {
      segB.addEventListener('click', function (ev) {
        var tb = ev.target;
        while (tb && tb !== segB) {
          if (tb.getAttribute) {
            var bk = tb.getAttribute('data-book');
            if (bk) { setBookTab(bk); return; }
          }
          tb = tb.parentNode;
        }
      });
    }
    var seg = $('segArMode');
    if (seg) {
      seg.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== seg) {
          if (t.getAttribute) {
            var m = t.getAttribute('data-armode');
            if (m) { arSetMode(m); return; }
          }
          t = t.parentNode;
        }
      });
    }
    var opener = $('btnAddRoute');
    if (opener) {
      opener.addEventListener('click', function () {
        if (AR.open) { closeAddPanel(); } else { openAddPanel(); }
      });
    }
    var cancel = $('btnArCancel');
    if (cancel) { cancel.addEventListener('click', function () { closeAddPanel(); }); }
    var save = $('btnArSave');
    if (save) { save.addEventListener('click', saveAr); }
    var now = $('btnSaveNow');
    if (now) { now.addEventListener('click', function () { saveNow(); }); }
    var favQ = $('btnFavQuick'), favF = $('btnFavInForm');
    if (favQ) {
      favQ.addEventListener('click', function () {
        if (!nowRouteName()) { toast('출발지·도착지를 먼저 골라 주세요'); return; }
        saveNow();
      });
    }
    if (favF) {
      favF.addEventListener('click', function () {
        if (!nowRouteName()) { toast('출발지·도착지를 먼저 골라 주세요'); return; }
        saveNow();
      });
    }
    var ps = $('pickSheet'), px = $('pickSheetX'), pl = $('pickSheetList');
    if (px) { px.addEventListener('click', closePickSheet); }
    if (ps) { ps.addEventListener('click', function (ev) { if (ev.target === ps) { closePickSheet(); } }); }
    if (pl) {
      pl.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== pl && t.getAttribute) {
          var app = t.getAttribute('data-pickapp');
          if (app) {
            closePickSheet();
            openBookApp(app, bookFrom(), bookTo());
            return;
          }
          if (t.getAttribute('data-pickgo')) { closePickSheet(); return; }
          t = t.parentNode;
        }
      });
    }
    if (document.addEventListener) {
      document.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== document && t.getAttribute) {
          var mp = t.getAttribute('data-modepick');
          if (mp) {
            if (ev.stopPropagation) { ev.stopPropagation(); }
            openModePicker(mp);
            return;
          }
          if (t.getAttribute('data-panel-cal')) {
            if (ev.stopPropagation) { ev.stopPropagation(); }
            calSheetOpen('', '', true);
            return;
          }
          if (t.getAttribute('data-panel-share')) {
            if (ev.stopPropagation) { ev.stopPropagation(); }
            shareToFriend();
            return;
          }
          t = t.parentNode;
        }
      }, true);
    }
    var man = $('btnApManual');
    if (man) {
      man.addEventListener('click', function () {
        apView(AR.view === 'form' ? 'pick' : 'form');
      });
    }
  }

  function removeSaved(id) {
    var arr = loadSaved(), out = [];
    for (var i = 0; i < arr.length; i++) { if (arr[i].id !== id) { out.push(arr[i]); } }
    tombAdd('route', id);
    persistSaved(out);
    if (String(S.trip.preset) === 'saved:' + id) { S.trip.preset = 'custom'; pushUrl(); }
    renderSaved();
    toast('자주 가는 길에서 뺐어요');
  }

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function savedHasGeo(it) {
    return !!(it && it.from && it.to && isNum(it.from.lat) && isNum(it.from.lng) &&
      isNum(it.to.lat) && isNum(it.to.lng));
  }

  function applySaved(id) {
    var arr = loadSaved(), it = null;
    for (var i = 0; i < arr.length; i++) { if (arr[i].id === id) { it = arr[i]; break; } }
    if (!it) { renderSaved(); return; }
    var sv = it.vias ? it.vias : (it.via ? [it.via] : []);
    VIA_OPEN = sv.length > 0;
    if (savedHasGeo(it)) {
      setVias(savedNodeList(sv));
      GEO.from = { name: it.from.name, addr: it.from.addr, lat: it.from.lat, lng: it.from.lng, kind: '자주 가는 길' };
      GEO.to = { name: it.to.name, addr: it.to.addr, lat: it.to.lat, lng: it.to.lng, kind: '자주 가는 길' };
      GEO_LBL.from = ''; GEO_LBL.via = ''; GEO_LBL.to = '';
    } else {
      /* 주소만 적어 담은 구간 — 좌표 없이 이름과 거리만 적용 */
      setVias([]);
      GEO.from = null; GEO.to = null;
      GEO_LBL.from = it.from.name; GEO_LBL.to = it.to.name;
      GEO_LBL.via = it.via ? it.via.name : '';
    }
    S.trip.preset = 'saved:' + it.id;
    S.trip.km = it.km;
    S.trip.round = false;
    applyFares(it.km, it.ktx, it.bus, it.air, it.toll);
    syncGeoInputs();
    writeInputs();
    render();
    drawGeo();
    pushUrl();
  }

  function savedChip(it) {
    var auto = it.from.name + ' → ' + it.to.name;
    if (it.via) { auto = it.from.name + ' → ' + it.via.name + ' → ' + it.to.name; }
    var label = it.label || auto;
    var on = ('saved:' + it.id) === S.trip.preset;
    var el = document.createElement('li');
    el.className = 'svitem';
    el.setAttribute('data-dyn', '1');
    el.innerHTML =
      '<button class="svbtn' + (on ? ' is-on' : '') + '" type="button" data-sv="' + escHtml(it.id) + '" title="' +
        escHtml(label + ' · ' + comma(it.km) + 'km') + '">' +
        '<span class="sv-main">' +
          '<b class="sv-name">' + escHtml(label) + '</b>' +
          '<span class="sv-meta">' + comma(it.km) + 'km · 톨비 ' + manText1(it.toll) +
            (it.manual ? ' · 주소 직접 입력' : '') + '</span>' +
        '</span>' +
        '<span class="sv-chev" aria-hidden="true">›</span>' +
      '</button>' +
      '<button class="svdel svren" type="button" data-ren="' + escHtml(it.id) + '" aria-label="' + escHtml(label) + ' 이름 바꾸기"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15.4 5.6l3 3M6.2 17.8l.8-3.2 7.6-7.6a1.5 1.5 0 0 1 2.1 0l.9.9a1.5 1.5 0 0 1 0 2.1l-7.6 7.6-3.2.8z" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<button class="svdel" type="button" data-del="' + escHtml(it.id) + '" aria-label="' +
        escHtml(label) + ' 삭제"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg></button>';
    return el;
  }

  function renderSaved() {
    var box = $('tripPresets');
    if (!box) { return; }
    for (var i = 0; i < SAVED_NODES.length; i++) {
      if (SAVED_NODES[i].parentNode && SAVED_NODES[i].parentNode.removeChild) {
        SAVED_NODES[i].parentNode.removeChild(SAVED_NODES[i]);
      }
    }
    SAVED_NODES = [];
    var arr = loadSaved();
    for (var j = 0; j < arr.length; j++) {
      var node = savedChip(arr[j]);
      SAVED_NODES.push(node);
      box.appendChild(node);
    }
    var em = $('savedEmpty');
    if (em) { em.hidden = arr.length > 0; }
    syncChips();
    var add = $('btnAddRoute');
    if (add) {
      var ok = storageOk();
      add.disabled = !ok;
      if (add.textContent !== undefined) {
        add.textContent = ok ? '+ 자주 가는 길 추가' : '이 브라우저에서는 저장할 수 없어요';
      }
    }
  }

  /* 마지막에 보던 출발·경유·도착 구간을 화면에 되살린다 (저장값은 saveState) */
  function calGeoPointOf(p, kind) {
    if (!p || !p.name) { return null; }
    var o = { name: String(p.name) };
    if (p.addr) { o.addr = String(p.addr); }
    if (isNum(p.lat) && isNum(p.lng)) { o.lat = p.lat; o.lng = p.lng; }
    o.kind = kind || '이전 구간';
    return o;
  }
  function restoreGeoState() {
    var g = GEO_SAVED;
    GEO_SAVED = null;
    if (!g || typeof g !== 'object') { return false; }
    /* 저장한 길·프리셋 구간은 각자의 좌표를 쓰므로 건드리지 않는다 */
    if (String(S.trip.preset || '').indexOf('saved:') === 0) { return false; }
    if (S.trip.preset !== 'custom') { return false; }
    var lbl = (g.lbl && typeof g.lbl === 'object') ? g.lbl : {};
    GEO.from = calGeoPointOf(g.from, '이전 구간');
    setVias([calGeoPointOf(g.via, '이전 구간')]);
    GEO.to = calGeoPointOf(g.to, '이전 구간');
    GEO_LBL.from = (!GEO.from && lbl.from) ? String(lbl.from) : '';
    GEO_LBL.via = (!GEO.via && lbl.via) ? String(lbl.via) : '';
    GEO_LBL.to = (!GEO.to && lbl.to) ? String(lbl.to) : '';
    VIA_OPEN = GEO_VIAS.length > 0;
    syncGeoInputs();
    return true;
  }

  /* URL로 들어온 경우 저장된 구간 좌표를 복원 */
  function restoreSavedGeo() {
    if (String(S.trip.preset || '').indexOf('saved:') !== 0) { return; }
    var id = String(S.trip.preset).slice(6);
    var arr = loadSaved(), it = null;
    for (var i = 0; i < arr.length; i++) { if (arr[i].id === id) { it = arr[i]; break; } }
    if (!it) { S.trip.preset = 'custom'; syncGeoInputs(); return; }
    var sv2 = it.vias ? it.vias : (it.via ? [it.via] : []);
    VIA_OPEN = sv2.length > 0;
    if (savedHasGeo(it)) {
      setVias(savedNodeList(sv2));
      GEO.from = { name: it.from.name, addr: it.from.addr, lat: it.from.lat, lng: it.from.lng, kind: '자주 가는 길' };
      GEO.to = { name: it.to.name, addr: it.to.addr, lat: it.to.lat, lng: it.to.lng, kind: '자주 가는 길' };
      GEO_LBL.from = ''; GEO_LBL.via = ''; GEO_LBL.to = '';
    } else {
      setVias([]);
      GEO.from = null; GEO.to = null;
      GEO_LBL.from = it.from.name; GEO_LBL.to = it.to.name;
    }
    syncGeoInputs();
  }

  function bindSaved() {
    var grid = $('modeGrid');
    if (grid) {
      grid.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== grid) {
          if (t.getAttribute) {
            var m = t.getAttribute('data-mode');
            if (m) { openModeDetail(m); return; }
          }
          t = t.parentNode;
        }
      });
    }
    /* 접힌 묶음 펼치기/접기 — 목록은 매번 다시 그리므로 상태만 바꾸고 render */
    var more = $('btnModeMore');
    if (more) {
      more.addEventListener('click', function () {
        var g = $('modeGrid');
        var open = !!(g && (' ' + g.className + ' ').indexOf(' is-open ') >= 0);
        MODE_MORE = !open;
        render();
      });
    }
    var box = $('tripPresets');
    if (!box) { return; }
    box.addEventListener('click', function (ev) {
      var t = ev.target;
      while (t && t !== box) {
        if (t.getAttribute) {
          var ren = t.getAttribute('data-ren');
          if (ren) {
            var cur = '', all = loadSaved();
            for (var k = 0; k < all.length; k++) {
              if (String(all[k].id) === String(ren)) { cur = all[k].label || (all[k].from.name + ' → ' + all[k].to.name); }
            }
            var v = (typeof window !== 'undefined' && window.prompt) ? window.prompt('이 길의 이름', cur) : null;
            if (v !== null && v !== undefined) { renameSaved(ren, v); toast('이름을 바꿨어요'); }
            return;
          }
          var del = t.getAttribute('data-del');
          if (del) { removeSaved(del); return; }
          var sv = t.getAttribute('data-sv');
          if (sv) { applySaved(sv); return; }
        }
        t = t.parentNode;
      }
    });
  }

  /* ---------- 진입 스플래시 ----------
     앱을 열면 로고·이름·한 줄 소개를 보여 주고, 화면이 준비되면 약 0.78초 뒤 사라진다.
     스플래시는 끝까지 완전 불투명하게 두고(뒤 화면이 비치면 두 화면이 겹쳐 보인다) 내용만 짧게 걷은 뒤 한 번에 없앤다.
     뒤로가기 히스토리에는 쌓지 않고, 떠 있는 동안에도 아래에서 초기화는 그대로 진행된다. */
  var MSP_HIDE_MS = 780;
  var MSP_SKIP_KEY = 'yeoga.splash.skip';
  function splashStart() {
    var el = $('msp');
    if (!el) { return; }
    /* 자동 새로고침 직후에는 스플래시를 건너뛴다 — 업데이트 때 스플래시가 두 번 뜨지 않게 */
    var skip = false;
    try {
      skip = window.__mspSkip === true || sessionStorage.getItem(MSP_SKIP_KEY) === '1';
      if (skip) { sessionStorage.removeItem(MSP_SKIP_KEY); }
    } catch (e) {}
    if (skip) {
      if (el.parentNode) { el.parentNode.removeChild(el); }
      return;
    }
    var done = false;
    function hide() {
      if (done) { return; }
      done = true;
      /* 배경은 불투명한 채로 두고 내용만 사라진 뒤, 스플래시를 한 프레임에 걷어낸다 */
      el.className = 'msp is-out';
      el.style.pointerEvents = 'none';
      el.setAttribute('aria-hidden', 'true');
      var kill = function () {
        if (el && el.parentNode) { el.parentNode.removeChild(el); }
      };
      if (typeof setTimeout === 'function') { setTimeout(kill, 170); } else { kill(); }
    }
    /* 탭하면 기다리지 않고 바로 넘어간다 */
    if (el.addEventListener) {
      el.addEventListener('click', hide, { passive: true });
      el.addEventListener('touchstart', hide, { passive: true });
    }
    if (typeof setTimeout === 'function') { setTimeout(hide, MSP_HIDE_MS); } else { hide(); }
  }

  /* ---------- boot ---------- */
  function boot() {
    splashStart();
    loadTune();
    loadSort();
    loadBookTab();
    STATE_LOADED = loadState();
    dropLegacyLocal();   /* 예전 localStorage 에 남은 임시값 정리 — 이제 sessionStorage 만 쓴다 */
    MP.provider = loadMapSel();
    readUrl();
    /* 화면에서 빼 상세 설정 칩의 값은 기본으로 고정 (예전 링크·저장값으로 요금이 달라지지 않게) */
    resetOptionChips();
    /* 이동 방식(편도·왕복)은 마지막에 고른 값을 그대로 이어 쓴다. 처음 쓰는 사람은 편도가 기본값이고,
       예전 버전이 브라우저에 남긴 trip.round 계열 키만 아래에서 지운다. */
    syncPaxAdults(S.trip.people);
    if (storageOk()) {
      try {
        localStorage.removeItem('trip.round');
        localStorage.removeItem('trip.round.v1');
        localStorage.removeItem('trip.round.v2');
      } catch (e) {}
    }
    ensureGrades();
    /* 주소로 넘어온 거리만 있고 톨비를 직접 안 고쳤으면 그 거리 기준으로 다시 계산 (근거리면 0원) */
    if (S.trip.tollAuto !== false) { S.trip.toll = tollEstimate(S.trip.km).toll; }
    if (S.trip.evTollAuto !== false) { S.trip.evToll = tollEstimate(S.trip.km).toll; }
    writeInputs();
    bindInputs();
    bindGeo();
    bindGeoFocus();
    bindSaved();
    bindAr();
    bindPax();
    bindTabs();
    bindChips();
    bindPeople();
    bindMapCtl();
    bindToll();
    bindBasis();
    uiLoad();
    uiApply(false);
    bindUI();
    bindAccountPane();
    bindOverlays();
    bindWeatherTab();
    bindWxSeg();
    bindFood();
    bindCalendar();
    if (S.trip.basisOpen) {
      var bc = $('basisCard'), bt = $('basisToggle');
      if (bc) { bc.className = 'foot-card basis-card is-open'; }
      if (bt) { bt.setAttribute('aria-expanded', 'true'); }
    }
    bindCompareUI();
    bindLocalFares();
    mountIcons();
    initSlidePills();
    bindBookLinks();
    /* 키보드가 올라와 화면이 줄면 열린 추천 목록 높이를 다시 맞춘다.
       iOS에서는 페이지를 스크롤할 때도 visualViewport scroll이 매 프레임 오기 때문에,
       그대로 두면 스크롤하는 동안 매 프레임 레이아웃을 다시 계산해 끊긴다.
       → 한 프레임에 한 번만(rAF로 묶음) + 화면 높이·위치가 실제로 바뀔 때만 다시 맞춘다. */
    if (typeof window !== 'undefined' && window.visualViewport && window.visualViewport.addEventListener) {
      var refitPend = false, refitSig = '';
      var refitNow = function () {
        refitPend = false;
        var vv = window.visualViewport;
        if (!vv) { return; }
        var sig = Math.round(vv.height) + ':' + Math.round(vv.offsetTop);
        if (sig === refitSig) { return; }
        refitSig = sig;
        if (AC_OPEN_W) { fitAc(AC_OPEN_W); }
      };
      var refit = function () {
        if (refitPend) { return; }
        refitPend = true;
        if (typeof requestAnimationFrame === 'function') { requestAnimationFrame(refitNow); }
        else if (typeof setTimeout === 'function') { setTimeout(refitNow, 16); }
        else { refitNow(); }
      };
      /* 스크롤·리사이즈 반응은 preventDefault를 쓰지 않으므로 passive로 걸어 둔다
         (passive가 아니면 iOS가 스크롤 시작을 기다리는 동안 메인 스레드 작업을 막는다) */
      try {
        window.visualViewport.addEventListener('resize', refit, { passive: true });
        window.visualViewport.addEventListener('scroll', refit, { passive: true });
      } catch (e) {
        window.visualViewport.addEventListener('resize', refit);
        window.visualViewport.addEventListener('scroll', refit);
      }
    }
    syncPresetGeo();
    restoreSavedGeo();
    restoreGeoState();
    var meBtn = $('geoMe');
    if (meBtn) { meBtn.addEventListener('click', homeUseNow); }
    homeInit();
    renderSaved();
    syncMapSelUi();
    if ($('btnResetDefaults')) { $('btnResetDefaults').addEventListener('click', resetTune); }
    render();
    pushUrl();
    drawGeo();
    bootMap();
    /* 창 크기가 바뀌면 지도 크기를 다시 잡는다 (여행 탭이 열려 있을 때만) */
    if (typeof window !== 'undefined' && window.addEventListener) {
      var mapRz = null;
      window.addEventListener('resize', function () {
        if (mapRz && typeof clearTimeout === 'function') { clearTimeout(mapRz); }
        mapRz = setTimeout(function () { if (mapPaneVisible()) { wakeMap(false); } }, 200);
      });
    }
    /* 앱을 새로 열면 늘 '어디로' 탭에서 시작한다 — 직전에 보던 탭은 되살리지 않는다.
       같은 세션(잠깐 다른 앱에 다녀온 경우)이면 sessionStorage 에서 캘린더에서 고른 달·날짜와
       어디로 탭에서 보던 스크롤 위치를 이어 쓰고, 완전히 종료했으면 비어 있어 기본 화면으로 시작한다. */
    var savedUi = loadUiState();
    if (savedUi) {
      UI_RESTORING = true;
      if (savedUi.calY && savedUi.calM) { CAL.y = savedUi.calY; CAL.m = savedUi.calM; }
      if (savedUi.calSel) { CAL.sel = savedUi.calSel; }
      /* 같은 세션이면 보던 탭도 그대로 — 완전히 끄고 다시 열면 savedUi 가 없어 '어디로' 로 시작 */
      if (savedUi.tab && savedUi.tab !== 'paneRoute' && PANES.indexOf(savedUi.tab) >= 0) {
        try { showTab(savedUi.tab, true); } catch (e0) {}
      }
      if (savedUi.scrollY > 0 && typeof setTimeout === 'function' && window.scrollTo) {
        setTimeout(function () {
          try { window.scrollTo(0, savedUi.scrollY); } catch (e) {}
        }, 60);
      }
      UI_RESTORING = false;
      saveUiState();
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('pagehide', saveUiState);
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'hidden') { saveUiState(); }
          /* 화면으로 돌아오면 그동안 도래한 알림을 바로 확인한다 */
          else { notifyScan(Date.now()); }
        });
      }
    }
    /* 출발 전 알림 — 앱을 열어 둔 동안 1분마다 도래한 알림을 확인한다 */
    notifyWatchStart();
    /* 지운 일정·항목이 저장값에 남아 있으면 한 번 청소한다 */
    try { tombPurgeAll(); } catch (e) {}
    /* 계정에서 예전 복사본을 내려받은 뒤에도 지운 항목은 다시 꺼내지 않는다 */
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('mwota:cloud', function (ev) {
        var st = ev && ev.detail ? ev.detail.status : '';
        if (st !== 'ready' && st !== 'saved' && st !== 'idle') { return; }
        tombRefresh();
        var n = 0;
        try { n = tombPurgeAll(); } catch (e2) { n = 0; }
        if (!n) { return; }
        try { if (TAB_NOW === 'paneCalendar') { calRender(); } } catch (e3) {}
        try { acPlanSync(); } catch (e4) {}
        try { acWishSync(); } catch (e5) {}
        try { renderSaved(); } catch (e6) {}
        try { packRender(); } catch (e7) {}
        try { ledgerRender(); } catch (e8) {}
      });
    }
  }

  /* ================= 지운 항목은 되살아나지 않는다 (지운 id 남기기) =================
     앱을 다시 열거나 계정에 저장된 예전 복사본을 새로 내려받아도, 사용자가 지운 일정·항목이
     다시 나타나지 않도록 '지운 id'를 이 기기에 남긴다. 화면을 그릴 때마다 이 목록에 있는
     항목은 빼고 읽고, 저장값도 한 번 청소해 둔다. */
  var TOMB_KEY = 'trip.deleted.v1';
  var TOMB_MAX = 300;          /* 종류별로 남겨 두는 지운 id 최대 개수 */
  var TOMB = null;             /* 메모리 사본 — 매번 JSON을 읽지 않게 */

  function tombAll() {
    if (TOMB) { return TOMB; }
    var o = null;
    try { o = JSON.parse(storeGet(TOMB_KEY) || 'null'); } catch (e) { o = null; }
    TOMB = (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    return TOMB;
  }
  function tombSaveAll() {
    var o = tombAll(), k, i, ids, keys;
    for (k in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) { continue; }
      ids = o[k];
      if (!ids || typeof ids !== 'object' || Array.isArray(ids)) { delete o[k]; continue; }
      keys = Object.keys(ids);
      if (keys.length > TOMB_MAX) {
        keys.sort(function (a, b) { return (Number(ids[b]) || 0) - (Number(ids[a]) || 0); });
        for (i = TOMB_MAX; i < keys.length; i++) { delete ids[keys[i]]; }
      }
    }
    storeSet(TOMB_KEY, JSON.stringify(o));
  }
  function tombAdd(kind, id) {
    var o = tombAll(), bag;
    if (id === undefined || id === null || id === '') { return false; }
    bag = o[kind] || (o[kind] = {});
    bag[String(id)] = Date.now();
    tombSaveAll();
    return true;
  }
  function tombHas(kind, id) {
    var bag = tombAll()[kind];
    return !!(bag && bag[String(id)]);
  }
  function tombAny(kind) {
    var bag = tombAll()[kind];
    return !!(bag && Object.keys(bag).length);
  }
  /* 목록에서 지운 id를 뺀다. { arr, dropped } */
  function tombDrop(kind, arr, idOf) {
    if (!arr || typeof arr.length !== 'number' || !tombAny(kind)) { return { arr: arr, dropped: 0 }; }
    var out = [], dropped = 0, i, id;
    for (i = 0; i < arr.length; i++) {
      id = idOf ? idOf(arr[i], i) : arr[i];
      if (id !== undefined && id !== null && id !== '' && tombHas(kind, id)) { dropped++; continue; }
      out.push(arr[i]);
    }
    return { arr: out, dropped: dropped };
  }
  function tombIdOf(it) { return (it && typeof it === 'object') ? (it.id !== undefined ? it.id : '') : it; }
  /* 계정 동기화로 예전 복사본이 들어오면 메모리 사본을 다시 읽는다 */
  function tombRefresh() { TOMB = null; }

  /* 저장값에서 지운 항목을 실제로 걷어낸다 (지운 것이 없으면 아무것도 쓰지 않는다) */
  function tombPurgeCal() {
    var raw = storeGet(CAL_KEY), arr, r, i, out;
    if (!raw) { return 0; }
    try { arr = JSON.parse(raw); } catch (e) { return 0; }
    if (!arr || typeof arr.length !== 'number') { return 0; }
    out = [];
    var dropped = 0;
    for (i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].id && tombHas('cal', arr[i].id)) { dropped++; continue; }
      out.push(arr[i]);
    }
    if (!dropped) { return 0; }
    calPersist(out);
    return dropped;
  }
  function tombPurgeLedger() {
    var raw = storeGet(LEDGER_KEY), all, k, d, i, out, dropped = 0;
    if (!raw || !tombAny('ledger')) { return 0; }
    try { all = JSON.parse(raw); } catch (e) { return 0; }
    if (!all || typeof all !== 'object' || Array.isArray(all)) { return 0; }
    for (k in all) {
      if (!Object.prototype.hasOwnProperty.call(all, k)) { continue; }
      d = all[k];
      if (!d || !Array.isArray(d.items)) { continue; }
      out = [];
      for (i = 0; i < d.items.length; i++) {
        if (d.items[i] && d.items[i].id && tombHas('ledger', d.items[i].id)) { dropped++; continue; }
        out.push(d.items[i]);
      }
      if (out.length !== d.items.length) { d.items = out; }
    }
    if (dropped) { ledgerSaveAll(all); }
    return dropped;
  }
  function tombPurgeList(key, kind, cap) {
    var raw = storeGet(key), arr, i, out, dropped = 0;
    if (!raw || !tombAny(kind)) { return 0; }
    try { arr = JSON.parse(raw); } catch (e) { return 0; }
    if (!arr || typeof arr.length !== 'number') { return 0; }
    out = [];
    for (i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].id && tombHas(kind, arr[i].id)) { dropped++; continue; }
      out.push(arr[i]);
    }
    if (!dropped) { return 0; }
    storeSet(key, JSON.stringify(cap ? out.slice(0, cap) : out));
    return dropped;
  }
  function tombPurgePrep() {
    var raw = storeGet(PLAN_PREP_KEY), all, k, a, i, out, dropped = 0, changed = false;
    if (!raw || !tombAny('prep')) { return 0; }
    try { all = JSON.parse(raw); } catch (e) { return 0; }
    if (!all || typeof all !== 'object' || Array.isArray(all)) { return 0; }
    for (k in all) {
      if (!Object.prototype.hasOwnProperty.call(all, k)) { continue; }
      a = all[k];
      if (!a || typeof a.length !== 'number') { continue; }
      out = [];
      for (i = 0; i < a.length; i++) {
        if (a[i] && a[i].id && tombHas('prep', a[i].id)) { dropped++; continue; }
        out.push(a[i]);
      }
      if (out.length !== a.length) { all[k] = out; changed = true; }
    }
    if (changed) { storeSet(PLAN_PREP_KEY, JSON.stringify(all)); }
    return dropped;
  }
  function tombPurgeAll() {
    var n = 0;
    try { n += tombPurgeCal(); } catch (e) {}
    try { n += tombPurgeLedger(); } catch (e) {}
    try { n += tombPurgeList(PACK_LIST_KEY, 'pack', 0); } catch (e) {}
    try { n += tombPurgeList(SAVED_KEY, 'route', SAVED_MAX); } catch (e) {}
    try {
      if (tombAny('fav')) {
        var raw = storeGet(FOOD_FAV_KEY), arr = null, i, out = [], dropped = 0;
        try { arr = raw ? JSON.parse(raw) : null; } catch (e2) { arr = null; }
        if (arr && typeof arr.length === 'number') {
          for (i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].id && tombHas('fav', arr[i].id)) { dropped++; continue; }
            out.push(arr[i]);
          }
          if (dropped) { storeSet(FOOD_FAV_KEY, JSON.stringify(out)); }
          n += dropped;
        }
        FOOD.favs = null;
      }
    } catch (e) {}
    try { n += tombPurgePrep(); } catch (e) {}
    return n;
  }

  /* ================= 캘린더 · 일정 저장 (localStorage) ================= */
  var CAL_KEY = 'trip.calendar.v1';
  var CAL_MAX = 200;
  var CAL_WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  var CAL = { y: 0, m: 0, sel: '', editId: '', snap: null };
  /* 이동비 직접 수정 — manual이면 자동 계산이 덮어쓰지 않는다 */
  var CAL_COST = {
    manual: false,     /* 직접 입력한 금액을 쓰는 중 */
    saved: false,      /* 저장된 일정을 열어 금액을 그대로 보여 주는 중 */
    total: null, fuel: null, toll: null, park: null,
    auto: { total: null, fuel: null, toll: null, park: null }
  };
  var CAL_PACK_OPEN = {};
  var CAL_MODE_NAME = {
    car: '내 차', ev: '전기차', ktx: 'KTX', srt: 'SRT', bus: '고속버스',
    air: '비행기', taxi: '택시', cbus: '시내버스', sub: '지하철'
  };

  /* 2026년 12월 ~ 2027년 대한민국 공휴일·대체공휴일 (짧은 이름 / 달력 표시용) */
  var CAL_HOL = {
    '2026-12-25': ['성탄절', '성탄절'],
    '2027-01-01': ['신정', '신정'],
    '2027-02-06': ['설날 연휴', '설연휴'],
    '2027-02-07': ['설날', '설날'],
    '2027-02-08': ['설날 연휴', '설연휴'],
    '2027-02-09': ['대체공휴일(설날)', '대체'],
    '2027-03-01': ['삼일절', '삼일절'],
    '2027-05-01': ['노동절', '노동절'],
    '2027-05-03': ['대체공휴일(노동절)', '대체'],
    '2027-05-05': ['어린이날', '어린이날'],
    '2027-05-13': ['부처님오신날', '부처님'],
    '2027-06-06': ['현충일', '현충일'],
    '2027-07-17': ['제헌절', '제헌절'],
    '2027-07-19': ['대체공휴일(제헌절)', '대체'],
    '2027-08-15': ['광복절', '광복절'],
    '2027-08-16': ['대체공휴일(광복절)', '대체'],
    '2027-09-14': ['추석 연휴', '추석연휴'],
    '2027-09-15': ['추석', '추석'],
    '2027-09-16': ['추석 연휴', '추석연휴'],
    '2027-10-03': ['개천절', '개천절'],
    '2027-10-04': ['대체공휴일(개천절)', '대체'],
    '2027-10-09': ['한글날', '한글날'],
    '2027-10-11': ['대체공휴일(한글날)', '대체'],
    '2027-12-25': ['성탄절', '성탄절'],
    '2027-12-27': ['대체공휴일(성탄절)', '대체']
  };

  function calPad(n) { return (n < 10 ? '0' : '') + n; }
  function calLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function calDaysInMonth(y, m) {
    var t = [31, (calLeap(y) ? 29 : 28), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return t[m - 1] || 30;
  }
  function calKey(y, m, d) { return y + '-' + calPad(m) + '-' + calPad(d); }
  function calParse(ds) {
    var a = String(ds || '').split('-');
    if (a.length !== 3) { return null; }
    var y = +a[0], m = +a[1], d = +a[2];
    if (!isFinite(y) || !isFinite(m) || !isFinite(d)) { return null; }
    if (m < 1 || m > 12 || d < 1 || d > calDaysInMonth(y, m)) { return null; }
    return { y: y, m: m, d: d };
  }
  function calDow(y, m, d) { return new Date(y, m - 1, d).getDay(); }
  function calTodayParts() {
    var n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  }
  function calTodayStr() { var t = calTodayParts(); return calKey(t.y, t.m, t.d); }
  function calDateText(ds, withDow) {
    var p = calParse(ds);
    if (!p) { return String(ds || ''); }
    return p.m + '월 ' + p.d + '일' + (withDow ? ' (' + CAL_WEEK[calDow(p.y, p.m, p.d)] + ')' : '');
  }
  function calMonthDayText(ds) {
    var p = calParse(ds);
    if (!p) { return String(ds || ''); }
    return p.m + '.' + p.d + ' (' + CAL_WEEK[calDow(p.y, p.m, p.d)] + ')';
  }
  function calDiffDays(ds) {
    var p = calParse(ds);
    if (!p) { return 0; }
    var t = calTodayParts();
    var a = new Date(p.y, p.m - 1, p.d).getTime();
    var b = new Date(t.y, t.m - 1, t.d).getTime();
    return Math.round((a - b) / 86400000);
  }
  function calDtext(n) { return n > 0 ? ('D-' + n) : (n === 0 ? 'D-DAY' : 'D+' + (-n)); }
  /* 출발일 기준 1개월 전 (그 달에 같은 날짜가 없으면 그 달 마지막 날) */
  function calMinusMonth(ds) {
    var p = calParse(ds);
    if (!p) { return ''; }
    var y = p.y, m = p.m - 1;
    if (m < 1) { m = 12; y -= 1; }
    return calKey(y, m, Math.min(p.d, calDaysInMonth(y, m)));
  }
  function calHolOf(ds) { return CAL_HOL[ds] || null; }

  function calLoad() {
    if (!storageOk()) { return []; }
    try {
      var raw = localStorage.getItem(CAL_KEY);
      if (!raw) { return []; }
      var arr = JSON.parse(raw);
      if (!arr || typeof arr.length !== 'number') { return []; }
      var out = [];
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (!it || !it.id || !calParse(it.date)) { continue; }
        if (!it.checks || typeof it.checks !== 'object') { it.checks = {}; }
        /* 일정 안에서 지운 지출 항목도 되살아나지 않게 */
        if (it.items && it.items.length && tombAny('calitem')) {
          var kItems = [], ki;
          for (ki = 0; ki < it.items.length; ki++) {
            if (it.items[ki] && tombHas('calitem', String(it.id) + '|' + String(it.items[ki].id))) { continue; }
            kItems.push(it.items[ki]);
          }
          it.items = kItems;
        }
        out.push(it);
      }
      /* 사용자가 지운 일정은 예전 저장값·계정 복사본에 남아 있어도 보이지 않게 */
      out = tombDrop('cal', out, tombIdOf).arr;
      out.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
      return out.slice(0, CAL_MAX);
    } catch (e) { return []; }
  }
  function calPersist(arr) {
    if (!storageOk()) { return false; }
    try { localStorage.setItem(CAL_KEY, JSON.stringify(arr)); return true; } catch (e) { return false; }
  }
  function calFind(id) {
    var arr = calLoad();
    for (var i = 0; i < arr.length; i++) { if (String(arr[i].id) === String(id)) { return arr[i]; } }
    return null;
  }
  function calNewId() {
    return 'c' + String(Date.now().toString(36)) + Math.floor(Math.random() * 1296).toString(36);
  }

  /* 지금 화면의 구간·인원·수단·예상 금액을 담을 모양으로 */
  function calPlaceSnap(p) {
    if (!p || !p.name) { return null; }
    var o = { name: String(p.name) };
    if (p.addr) { o.addr = String(p.addr); }
    if (isNum(p.lat) && isNum(p.lng)) { o.lat = p.lat; o.lng = p.lng; }
    return o;
  }
  function calSnap() {
    var trip = calcTrip(buildTripInput());
    var map = {}, i;
    for (i = 0; i < trip.options.length; i++) { map[trip.options[i].key] = trip.options[i]; }
    var key = MODE.sel || trip.cheapestKey;
    var o = map[key] || null;
    var f = placeOf('from'), v = placeOf('via'), t = placeOf('to');
    var fname = (f && f.name) ? f.name : '출발지';
    var tname = (t && t.name) ? t.name : '도착지';
    var tollOne = S.trip.tollFree ? 0 : toNum(S.trip.toll, 0);
    var isVeh = (key === 'car' || key === 'ev');
    var tollTot = isVeh ? tollOne * (S.trip.round ? 2 : 1) : 0;
    var totCost = o ? Math.round(o.cost) : null;
    if (totCost !== null && tollTot > totCost) { tollTot = Math.max(0, totCost); }
    var fuelTot = (totCost !== null && isVeh) ? Math.max(0, totCost - tollTot) : null;
    return {
      from: calPlaceSnap(f), via: calPlaceSnap(v), to: calPlaceSnap(t),
      km: S.trip.km, people: S.trip.people, round: !!S.trip.round,
      mode: key || '',
      fuelName: (key === 'car' && typeof fuelName === 'function') ? fuelName() : (key === 'ev' ? '전기' : ''),
      cost: totCost,
      fuelCost: fuelTot,
      tollCost: isVeh ? tollTot : null,
      parkCost: isVeh ? 0 : null,
      door: !!(S.trip && S.trip.door),
      label: fname + ' → ' + tname,
      fares: { ktx: fareOf('ktx'), srt: fareOf('srt'), bus: fareOf('bus'), air: fareOf('air'), toll: S.trip.toll }
    };
  }

  /* ---------- 담기 시트 ---------- */
  var CAL_SHEET_PACK = [];
  var CAL_AC_PICK = { from: null, to: null };
  var CAL_AC_ITEMS = { from: [], to: [] };
  function calSheetPackPool(ds) {
    var all = packAll(), seen = {}, out = [], i, k;
    function pushList(arr) {
      if (!arr) { return; }
      for (i = 0; i < arr.length; i++) {
        var tx = arr[i] && arr[i].text ? String(arr[i].text) : '';
        if (tx && !seen[tx]) { seen[tx] = true; out.push(tx); }
      }
    }
    if (ds && all[ds]) { pushList(all[ds]); }
    for (k in all) {
      if (Object.prototype.hasOwnProperty.call(all, k) && k !== ds) { pushList(all[k]); }
    }
    return out;
  }
  function calSheetRenderPack(ds) {
    var box = $('calSheetPackChips'), em = $('calSheetPackEmpty');
    if (!box) { return; }
    var pool = calSheetPackPool(ds), i;
    for (i = 0; i < CAL_SHEET_PACK.length; i++) {
      if (pool.indexOf(CAL_SHEET_PACK[i]) < 0) { pool.push(CAL_SHEET_PACK[i]); }
    }
    if (!pool.length) {
      box.innerHTML = '';
      if (em) { em.hidden = false; }
      return;
    }
    if (em) { em.hidden = true; }
    var html = [];
    for (i = 0; i < pool.length; i++) {
      var tx = pool[i], on = CAL_SHEET_PACK.indexOf(tx) >= 0;
      html.push('<button type="button" class="calpack-chip' + (on ? ' is-on' : '') + '" data-calpack="' + escHtml(tx) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? '✓ ' : '') + escHtml(tx) + '</button>');
    }
    box.innerHTML = html.join('');
  }
  function calAcClose(side) {
    var box = $(side === 'from' ? 'calFromAc' : 'calToAc');
    if (box) { box.hidden = true; box.className = 'ac calac'; box.innerHTML = ''; }
    CAL_AC_ITEMS[side] = [];
  }
  function calAcRender(side, items) {
    var box = $(side === 'from' ? 'calFromAc' : 'calToAc');
    if (!box) { return; }
    CAL_AC_ITEMS[side] = (items || []).slice(0, 6);
    if (!CAL_AC_ITEMS[side].length) { calAcClose(side); return; }
    var html = [], i;
    for (i = 0; i < CAL_AC_ITEMS[side].length; i++) {
      var it = CAL_AC_ITEMS[side][i];
      html.push('<div class="ac-it" role="option" data-calac-i="' + i + '">' +
        '<div><b>' + escHtml(it.name) + '</b><small>' + escHtml(it.addr || '') + '</small></div>' +
        '<span class="ac-tag">' + escHtml(it.kind || '장소') + '</span></div>');
    }
    box.innerHTML = html.join('');
    box.hidden = false;
    box.className = 'ac calac is-open';
  }
  function calAcFallback(q) {
    var base = [
      { name: '부산역', addr: '부산광역시 동구 중앙대로 206', kind: '기차역', lat: 35.1152, lng: 129.0422 },
      { name: '부산 사하구', addr: '부산광역시 사하구', kind: '지역', lat: 35.1045, lng: 128.9748 },
      { name: '부산 해운대', addr: '부산광역시 해운대구', kind: '지역', lat: 35.1631, lng: 129.1636 },
      { name: '부산 서면', addr: '부산광역시 부산진구', kind: '지역', lat: 35.1578, lng: 129.0592 },
      { name: '서울역', addr: '서울특별시 용산구 한강대로 405', kind: '기차역', lat: 37.5547, lng: 126.9707 },
      { name: '서울 강남구', addr: '서울특별시 강남구', kind: '지역', lat: 37.5172, lng: 127.0473 },
      { name: '대구 동대구역', addr: '대구광역시 동구 동대구로 550', kind: '기차역', lat: 35.8774, lng: 128.6285 },
      { name: '대전역', addr: '대전광역시 동구 중앙로 215', kind: '기차역', lat: 36.3325, lng: 127.4342 },
      { name: '광주송정역', addr: '광주광역시 광산구 상무대로 201', kind: '기차역', lat: 35.1376, lng: 126.7908 },
      { name: '제주공항', addr: '제주특별자치도 제주시 공항로 2', kind: '공항', lat: 33.5066, lng: 126.4929 }
    ];
    var out = [], i;
    for (i = 0; i < base.length; i++) {
      if (base[i].name.indexOf(q) >= 0 || base[i].addr.indexOf(q) >= 0) { out.push(base[i]); }
    }
    /* 전국 동네 사전 — 카카오가 막혔거나 늦게 붙는 곳에서도 동·읍·면이 잡히게 */
    var dg = (typeof dongCandidates === 'function') ? dongCandidates(q, null) : [];
    for (i = 0; i < dg.length && out.length < 12; i++) {
      var dup = false;
      for (var j = 0; j < out.length; j++) {
        if (out[j].name === dg[i].name && String(out[j].addr || '') === String(dg[i].addr || '')) { dup = true; break; }
      }
      if (!dup) { out.push(dg[i]); }
    }
    return out;
  }
  function calUpdateNbreadPreview() {
    var box = $('calNbreadPreview'), cEl = $('calCost'), pEl = $('calPeople');
    if (!box) { return; }
    var cost = cEl && cEl.value !== '' ? Math.max(0, Math.round(Number(cEl.value) || 0)) : 0;
    var ppl = pEl ? Math.max(1, Math.min(50, Math.round(Number(pEl.value) || 1))) : 1;
    if (cost > 0 && ppl >= 2) {
      var per = Math.round(cost / ppl);
      box.hidden = false;
      box.innerHTML = '<span>' + ppl + '명 N빵</span><b>1인 ' + escHtml(comma(per) + '원') + '</b>';
    } else {
      box.hidden = true;
      box.innerHTML = '';
    }
  }
  function calIsWeekendOrHol(ds) {
    var p = calParse(ds);
    if (!p) { return false; }
    var d = new Date(p.y, p.m - 1, p.d).getDay();
    return d === 0 || d === 6 || !!calHolOf(ds);
  }
  function calAutoEstimateCost() {
    var cEl = $('calCost'), pEl = $('calPeople'), dEl = $('calDate');
    if (!cEl || (cEl.dataset && cEl.dataset.manual === '1')) { return; }
    var f = CAL_AC_PICK.from, t = CAL_AC_PICK.to;
    if (!f || !t || !isFinite(f.lat) || !isFinite(t.lat)) { return; }
    var km = roadKmFromStraight(haversineKm({ lat: f.lat, lng: f.lng }, { lat: t.lat, lng: t.lng }));
    var ppl = pEl ? Math.max(1, Math.min(50, Math.round(Number(pEl.value) || 1))) : 1;
    var ds = dEl ? dEl.value : (CAL.sel || calTodayStr());
    var cfC = calFaresFor(km, calPlaceText(f), calPlaceText(t)) || tripFareEstimate(km);
    var est = calcTrip({
      km: km, people: ppl, round: !!(S && S.trip && S.trip.round),
      dayType: calIsWeekendOrHol(ds) ? 'weekend' : 'weekday',
      eff: (S && S.trip ? S.trip.eff : 10.4), unit: (S && S.trip ? S.trip.unit : 1853),
      toll: cfC.toll, ktx: cfC.ktx, srt: cfC.srt, bus: cfC.bus, air: cfC.air,
      evEff: (S && S.trip ? S.trip.evEff : 4.3), evUnit: (S && S.trip ? S.trip.evUnit : 326),
      evToll: cfC.toll,
      taxi: {region: autoRegion(), out: taxiOutPick(calPlaceText(f), calPlaceText(t))}
    });
    var best = est && est.cheapest ? Math.round(est.cheapest.total) : 0;
    if (best > 0) {
      cEl.value = String(best);
      calUpdateNbreadPreview();
    }
  }
  var CAL_SHEET_OPTS = {};
  /* 시트 안에서 고른 편도(0)·왕복(1) — 시트를 열 때 저장된 일정·현재 화면 값으로 채운다 */
  var CAL_TRIP_ROUND = 0;
  function calTripPplVal() {
    var el = $('calPeople');
    if (!el) { return 1; }
    var n = Math.round(Number(String(el.value || '').replace(/[^0-9]/g, '')) || 1);
    return Math.max(1, Math.min(PEOPLE_MAX, n || 1));
  }
  function calTripPplSet(n) {
    var v = Math.max(1, Math.min(PEOPLE_MAX, Math.round(Number(n) || 1)));
    var el = $('calPeople');
    if (el) { el.value = String(v); }
    return v;
  }
  function calTripChrome() {
    var seg = $('calRoundSeg');
    if (seg && seg.querySelectorAll) {
      var bs = seg.querySelectorAll('[data-calround]'), i;
      for (i = 0; i < bs.length; i++) {
        var on = (String(bs[i].getAttribute('data-calround')) === (CAL_TRIP_ROUND ? '1' : '0'));
        bs[i].classList.toggle('is-on', on);
        bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    var ppl = calTripPplVal(), mi = $('calPplMinus'), pl = $('calPplPlus');
    if (mi) { mi.disabled = ppl <= 1; }
    if (pl) { pl.disabled = ppl >= PEOPLE_MAX; }
  }
  /* 승객 구성(어른·청소년·경로·어린이)은 인원과 합이 맞을 때만 그대로 쓰고, 아니면 어른 N명으로 맞춘다 */
  function calPaxFit(pax, ppl) {
    var modes = ['ktx', 'srt', 'bus', 'air'], out = {}, i, k;
    for (i = 0; i < modes.length; i++) {
      var m = modes[i], src = pax && pax[m], o = {}, n = 0;
      if (src && typeof src === 'object') {
        for (k in src) {
          if (!Object.prototype.hasOwnProperty.call(src, k)) { continue; }
          var c = Math.max(0, Math.round(toNum(src[k], 0)));
          if (c > 0) { o[k] = c; n += c; }
        }
      }
      out[m] = (n === ppl) ? o : { adult: ppl };
    }
    return out;
  }
  /* 편도↔왕복·인원이 바뀌면 수단 요금·이동비·상세 금액·요약을 바로 다시 계산한다 */
  function calTripChanged() {
    calTripChrome();
    calSyncModeSelect(undefined, 'trip');
  }
  /* 두 장소가 같은 곳인가 — 이름이 같거나 좌표가 거의 같으면 같은 곳 */
  function calPlaceSame(a, b) {
    if (!a || !b) { return false; }
    if (a.name && b.name && String(a.name) === String(b.name)) { return true; }
    return (isFinite(a.lat) && isFinite(a.lng) && isFinite(b.lat) && isFinite(b.lng)
      && Math.abs(Number(a.lat) - Number(b.lat)) < 0.0008 && Math.abs(Number(a.lng) - Number(b.lng)) < 0.0008);
  }
  function calComputeOptions(ds, ev) {
    var f = CAL_AC_PICK.from || (CAL.snap && CAL.snap.from) || (ev && ev.from) || placeOf('from');
    var t = CAL_AC_PICK.to || (CAL.snap && CAL.snap.to) || (ev && ev.to) || placeOf('to');
    var coordKm = (f && t && isFinite(f.lat) && isFinite(f.lng) && isFinite(t.lat) && isFinite(t.lng))
      ? roadKmFromStraight(haversineKm({ lat: Number(f.lat), lng: Number(f.lng) }, { lat: Number(t.lat), lng: Number(t.lng) })) : 0;
    /* 저장해 둔 거리(snap·ev)는 출발·도착이 그대로일 때만 쓴다.
       시트에서 주소를 바꿨는데 예전 거리(예: 5km)가 남아 요금·수단이 그대로 나오던 문제 수정 */
    var baseKm = 0, baseRoute = null;
    if (CAL.snap && isFinite(CAL.snap.km) && CAL.snap.km > 0) { baseKm = CAL.snap.km; baseRoute = CAL.snap; }
    else if (ev && isFinite(ev.km) && ev.km > 0) { baseKm = ev.km; baseRoute = ev; }
    var sameRoute = !!(baseRoute && calPlaceSame(baseRoute.from, f) && calPlaceSame(baseRoute.to, t));
    var km = (baseKm > 0 && sameRoute) ? baseKm
      : (coordKm > 0 ? coordKm
      : (baseKm > 0 ? baseKm : ((S && S.trip && S.trip.km) || 400)));
    var pplBase = (ev && calNum(ev.people)) ? ev.people : ((CAL.snap && calNum(CAL.snap.people)) ? CAL.snap.people : ((S && S.trip && S.trip.people) || 1));
    var roundBase = ev ? !!ev.round : (CAL.snap ? !!CAL.snap.round : !!(S && S.trip && S.trip.round));
    /* 시트의 편도·왕복·인원 칸이 떠 있으면 그 값을 쓴다 — 바꾸는 즉시 요금이 따라온다 */
    var pIn = $('calPeople');
    var ppl = pIn ? calTripPplVal() : pplBase;
    var round = pIn ? !!CAL_TRIP_ROUND : roundBase;
    var baseIn = buildTripInput();
    if (baseIn.taxi && f && t && !(f === placeOf('from') && t === placeOf('to'))) {
      baseIn.taxi.out = taxiOutPick(calPlaceText(f), calPlaceText(t));
    }
    baseIn.km = km;
    baseIn.people = ppl;
    baseIn.round = round;
    baseIn.pax = calPaxFit(baseIn.pax, ppl);
    baseIn.dayType = calIsWeekendOrHol(ds) ? 'weekend' : 'weekday';
    if (f === placeOf('from') && t === placeOf('to') && DIST.min > 0) {
      baseIn.driveMin = DIST.min;
      baseIn.range = tripRange(km, DIST.min);
    } else {
      baseIn.driveMin = 0;
      /* 캘린더에서 다른 구간을 고르면 지금 화면의 카카오내비 실시간 값은 쓰지 않는다 */
      baseIn.live = null;
      baseIn.range = tripRange(km, 0);
      /* 어디로 탭과 같은 공시 구간 톨비·요금을 쓴다 — 같은 구간인데 화면마다 금액이 달라지지 않게 */
      var tf = calFaresFor(km, calPlaceText(f), calPlaceText(t)) || tripFareEstimate(km);
      var calToll = tf.toll;
      if (S && S.trip && S.trip.tollFree) { calToll = 0; }
      baseIn.toll = calToll;
      baseIn.evToll = baseIn.toll;
      baseIn.ktx = tf.ktx;
      baseIn.srt = tf.srt;
      baseIn.bus = tf.bus;
      baseIn.air = tf.air;
    }
    var res = calcTrip(baseIn);
    return { km: km, people: ppl, round: round, options: (res && res.options) ? res.options : [] };
  }
  function calSyncModeSelect(keepMode, reason) {
    var sel = $('calModeSel'), dEl = $('calDate'), sum = $('calSheetSum');
    if (!sel) { return; }
    var pIn = $('calPeople');
    var ds = dEl ? dEl.value : (CAL.sel || calTodayStr());
    var ev = CAL.editId ? calFind(CAL.editId) : null;
    var fIn = $('calFrom') ? $('calFrom').value.trim() : '';
    var tIn = $('calTo') ? $('calTo').value.trim() : '';
    var hasRoute = !!(CAL.snap || (ev && (ev.from || ev.to || (ev.km > 0))) || (CAL_AC_PICK.from && CAL_AC_PICK.to) || (fIn && tIn));
    if (!hasRoute) {
      var list = [
        ['car', typeof fuelName === 'function' ? ('내 차(' + fuelName() + ')') : '내 차'],
        ['ev', '전기차'], ['taxi', '택시'], ['ktx', 'KTX'], ['srt', 'SRT'], ['bus', '고속버스'], ['air', '국내선 항공']
      ];
      var cur0 = keepMode || sel.value || 'car';
      sel.innerHTML = list.map(function (it) {
        return '<option value="' + it[0] + '">' + escHtml(it[1]) + '</option>';
      }).join('');
      sel.value = cur0;
      CAL_SHEET_OPTS = { km: 0, people: pIn ? calTripPplVal() : 1, round: pIn ? !!CAL_TRIP_ROUND : false, map: {}, pending: true };
      if (sum) {
        sum.hidden = false;
        sum.innerHTML = '<b>예상 이동비</b><span>' +
          escHtml(CAL_SHEET_OPTS.people + '명 ' + (CAL_SHEET_OPTS.round ? '왕복' : '편도') + ' · 출발지·도착지를 입력하면 평균 금액이 계산돼요') + '</span>';
      }
      /* 경로가 없으면 자동 계산값도 없다 — 직접 입력한 금액은 그대로 둔다 */
      CAL_COST.auto = { total: null, fuel: null, toll: null, park: null };
      if (!CAL_COST.manual) {
        CAL_COST.total = null; CAL_COST.fuel = null; CAL_COST.toll = null; CAL_COST.park = null;
      }
      calCostRender();
      return;
    }
    var calc = calComputeOptions(ds, ev);
    var opts = calc.options, i, map = {};
    var cur = keepMode || sel.value || (ev && ev.mode) || (CAL.snap && CAL.snap.mode) || '';
    var html = [];
    for (i = 0; i < opts.length; i++) {
      var o = opts[i];
      if (!o || o.disabled || !isFinite(o.cost)) { continue; }
      map[o.key] = o;
      var lbl = o.name;
      if (o.key === 'car' && typeof fuelName === 'function') { lbl = '내 차(' + fuelName() + ')'; }
      var amt = Math.round(o.cost);
      html.push('<option value="' + escHtml(o.key) + '">' + escHtml(lbl + ' · ' + comma(amt) + '원') + '</option>');
    }
    CAL_SHEET_OPTS = { km: calc.km, people: calc.people, round: calc.round, map: map };
    sel.innerHTML = html.join('');
    if (cur && map[cur]) { sel.value = cur; }
    else if (opts.length && sel.options.length) { sel.selectedIndex = 0; }
    calApplyModePick(reason);
  }
  /* ---------- 이동비 직접 수정 ---------- */
  /* 입력칸 숫자만 남기고 콤마(천 단위)로 다시 쓴다. 커서는 숫자 개수 기준으로 되돌린다. */
  function calMoneyDigits(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[^0-9]/g, '').slice(0, 11);
  }
  function calMoneyFmt(el) {
    if (!el) { return null; }
    var raw = String(el.value || '');
    var caret = (typeof el.selectionStart === 'number') ? el.selectionStart : raw.length;
    var before = raw.slice(0, caret).replace(/[^0-9]/g, '').length;
    var d = calMoneyDigits(raw);
    var n = d ? parseInt(d, 10) : null;
    if (n !== null && !isFinite(n)) { n = null; }
    el.value = (n === null) ? '' : comma(n);
    if (n !== null && el.setSelectionRange) {
      var pos = 0, seen = 0;
      for (var i = 0; i < el.value.length && seen < before; i++) {
        var ch = el.value.charAt(i);
        if (ch >= '0' && ch <= '9') { seen++; pos = i + 1; }
      }
      if (seen < before) { pos = el.value.length; }
      try { el.setSelectionRange(pos, pos); } catch (e) {}
    }
    return n;
  }
  function calCostNote(msg) {
    var el = $('calCostNote');
    if (!el) { return; }
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  function calCostSetVal(el, n) {
    if (!el) { return; }
    if (el === document.activeElement) { return; }
    el.value = (n === null || n === undefined) ? '' : comma(Math.round(n));
  }
  function calCostIsCar() {
    var sel = $('calModeSel');
    var key = sel ? String(sel.value || '') : (CAL.snap ? String(CAL.snap.mode || '') : '');
    return key === 'car' || key === 'ev';
  }
  function calCostChrome() {
    var box = $('calCostBox'), src = $('calCostSrc'), tog = $('calCostToggle');
    var el = $('calCost'), isCar = calCostIsCar(), manual = !!CAL_COST.manual;
    if (el) { el.readOnly = !manual; el.dataset.manual = manual ? '1' : ''; }
    if (box) { box.classList.toggle('is-manual', manual); }
    if (src) {
      src.textContent = manual ? '직접 입력한 금액' : '자동 계산';
      src.className = 'calcost-src' + (manual ? ' is-manual' : '');
    }
    if (tog) {
      tog.textContent = manual ? '자동 계산으로' : '직접 입력';
      tog.setAttribute('aria-pressed', manual ? 'true' : 'false');
    }
    var sel = $('calModeSel'), fl = $('calCostFuelLbl');
    if (fl) { fl.textContent = (sel && sel.value === 'ev') ? '충전비' : '기름값'; }
    var more = $('calCostMore'), det = $('calCostDetail'), em = $('calCostMoreSum');
    if (more) { more.hidden = !isCar; }
    if (det && !isCar) { det.hidden = true; if (more) { more.setAttribute('aria-expanded', 'false'); } }
    if (em) {
      em.textContent = (manual && (CAL_COST.fuel !== null || CAL_COST.toll !== null))
        ? ('기름값 ' + comma(CAL_COST.fuel || 0) + ' · 톨비 ' + comma(CAL_COST.toll || 0))
        : '기름값·톨비·주차비';
    }
  }
  function calCostRender() {
    calCostSetVal($('calCost'), CAL_COST.total);
    calCostSetVal($('calCostFuel'), CAL_COST.fuel);
    calCostSetVal($('calCostToll'), CAL_COST.toll);
    calCostSetVal($('calCostPark'), CAL_COST.park);
    calCostChrome();
  }
  function calCostManualOn() {
    if (!CAL_COST.manual) {
      CAL_COST.manual = true;
      if (CAL_COST.total === null && CAL_COST.auto.total !== null) { CAL_COST.total = CAL_COST.auto.total; }
      calCostNote('');
    }
    CAL_COST.saved = false;
    calCostRender();
    calApplyModePick('cost');
  }
  function calCostManualOff(msg) {
    CAL_COST.manual = false;
    CAL_COST.saved = false;
    CAL_COST.total = CAL_COST.auto.total;
    CAL_COST.fuel = CAL_COST.auto.fuel;
    CAL_COST.toll = CAL_COST.auto.toll;
    CAL_COST.park = CAL_COST.auto.park;
    calCostNote(msg || '');
    calCostRender();
    calApplyModePick('cost');
  }
  function calCostSetAuto(a) {
    function n(v) { return (typeof v === 'number' && isFinite(v)) ? Math.round(v) : null; }
    CAL_COST.auto = {
      total: a ? n(a.total) : null,
      fuel: a ? n(a.fuel) : null,
      toll: a ? n(a.toll) : null,
      park: a ? n(a.park) : null
    };
  }
  /* 합계를 직접 고치면 톨비·주차비는 두고 기름값을 맞춘다 (입력 중에는 건드리지 않고 마무리할 때 정리) */
  function calCostTotalInput(el) {
    var v = calMoneyFmt(el);
    CAL_COST.total = v;
    CAL_COST.manual = true;
    CAL_COST.saved = false;
    calCostNote('');
    calCostChrome();
  }
  /* 합계와 구성(기름값·톨비·주차비)을 다시 맞춘다 */
  function calCostBalance() {
    var v = CAL_COST.total;
    if (v === null || !calCostIsCar()) { return; }
    if (CAL_COST.toll === null && CAL_COST.park === null && CAL_COST.fuel === null) {
      CAL_COST.fuel = v;
      calCostSetVal($('calCostFuel'), v);
      return;
    }
    var t = Math.min(v, CAL_COST.toll || 0);
    var p = Math.min(Math.max(0, v - t), CAL_COST.park || 0);
    CAL_COST.toll = t;
    CAL_COST.park = p;
    CAL_COST.fuel = Math.max(0, v - t - p);
    calCostSetVal($('calCostToll'), t);
    calCostSetVal($('calCostPark'), p);
    calCostSetVal($('calCostFuel'), CAL_COST.fuel);
  }
  function calCostPartInput(which, el) {
    var v = calMoneyFmt(el);
    CAL_COST[which] = v;
    CAL_COST.manual = true;
    CAL_COST.saved = false;
    calCostNote('');
    if (CAL_COST.fuel === null && CAL_COST.toll === null && CAL_COST.park === null) {
      CAL_COST.total = null;
      calCostSetVal($('calCost'), null);
    } else {
      CAL_COST.total = (CAL_COST.fuel || 0) + (CAL_COST.toll || 0) + (CAL_COST.park || 0);
      calCostSetVal($('calCost'), CAL_COST.total);
    }
    calCostChrome();
  }
  function calCostBlurTotal() {
    if (CAL_COST.total === null) {
      if (CAL_COST.auto.total !== null) { calCostManualOff('빈 값이라 자동 계산으로 돌아갔어요'); }
      else { calCostRender(); }
    } else {
      calCostBalance();
      calCostChrome();
    }
  }
  function calCostBlurPart() {
    if (CAL_COST.fuel === null && CAL_COST.toll === null && CAL_COST.park === null) {
      if (CAL_COST.auto.total !== null) { calCostManualOff('빈 값이라 자동 계산으로 돌아갔어요'); }
      else { CAL_COST.total = null; calCostRender(); }
    }
  }
  function calCostState() {
    var sel = $('calModeSel');
    var key = (sel && sel.value) || (CAL.snap && CAL.snap.mode) || '';
    var isCar = (key === 'car' || key === 'ev');
    var total = CAL_COST.total;
    if (total === null && !CAL_COST.manual) { total = CAL_COST.auto.total; }
    var fuel = CAL_COST.fuel, toll = CAL_COST.toll, park = CAL_COST.park;
    if (!isCar) { fuel = null; toll = null; park = null; }
    else if (total !== null && (fuel !== null || toll !== null || park !== null)) {
      var t = Math.min(total, toll || 0);
      var p = Math.min(Math.max(0, total - t), park || 0);
      toll = t; park = p; fuel = Math.max(0, total - t - p);
    }
    function r(v) { return (v === null || v === undefined || !isFinite(v)) ? null : Math.round(v); }
    return { key: key, isCar: isCar, total: r(total), fuel: r(fuel), toll: r(toll), park: r(park) };
  }
  function calApplyModePick(reason) {
    var sel = $('calModeSel'), sum = $('calSheetSum');
    if (!sel) { return; }
    if (CAL_SHEET_OPTS.pending) { return; }
    var key = sel.value;
    var o = CAL_SHEET_OPTS.map && CAL_SHEET_OPTS.map[key];
    if (!o) { return; }
    var cost = Math.round(o.cost);
    var fuelC = null, tollC = null, parkC = null;
    if (o.parts) {
      if (o.key === 'car') { fuelC = Math.round(o.parts.fuel || 0); tollC = Math.round(o.parts.toll || 0); parkC = Math.round(o.parts.park || 0); }
      else if (o.key === 'ev') { fuelC = Math.round(o.parts.charge || 0); tollC = Math.round(o.parts.toll || 0); parkC = Math.round(o.parts.park || 0); }
    }
    if (CAL.snap) {
      CAL.snap.mode = o.key;
      CAL.snap.fuelName = (o.key === 'car' && typeof fuelName === 'function') ? fuelName() : '';
      CAL.snap.cost = cost;
      CAL.snap.fuelCost = fuelC;
      CAL.snap.tollCost = tollC;
      CAL.snap.parkCost = parkC;
    } else if (!CAL.editId) {
      CAL.snap = {
        mode: o.key,
        fuelName: (o.key === 'car' && typeof fuelName === 'function') ? fuelName() : '',
        km: Math.round(CAL_SHEET_OPTS.km || 0),
        people: CAL_SHEET_OPTS.people || 1,
        round: !!CAL_SHEET_OPTS.round,
        cost: cost, fuelCost: fuelC, tollCost: tollC, parkCost: parkC
      };
    }
    calCostSetAuto({ total: cost, fuel: fuelC, toll: tollC, park: parkC });
    if (CAL_COST.manual && (reason === 'mode' || reason === 'route')) {
      /* 수단·경로를 바꾸면 평균값 기준으로 다시 계산한다는 것을 화면에서 알린다 */
      calCostManualOff(reason === 'mode' ? '수단을 바꿔 자동 계산했어요' : '출발·도착을 바꿔 자동 계산했어요');
    } else if (reason === 'trip') {
      if (CAL_COST.manual && !CAL_COST.saved) {
        /* 사용자가 직접 적어 둔 금액은 건드리지 않는다 — 바뀐 기준만 알린다 */
        calCostNote('편도·왕복·인원을 바꿨어요 · 직접 입력한 이동비는 그대로 뒀어요');
        calCostRender();
      } else {
        /* 저장된 일정 금액은 편도·인원을 바꾸면 새 기준으로 다시 계산한다 */
        calCostManualOff('편도·왕복·인원을 바꿔 자동 계산했어요');
      }
    } else if (!CAL_COST.manual) {
      CAL_COST.total = CAL_COST.auto.total;
      CAL_COST.fuel = CAL_COST.auto.fuel;
      CAL_COST.toll = CAL_COST.auto.toll;
      CAL_COST.park = CAL_COST.auto.park;
      if (reason === 'mode' || reason === 'route') { calCostNote(''); }
      calCostRender();
    } else {
      calCostRender();
    }
    if (sum) {
      var fEl = $('calFrom'), tEl = $('calTo');
      var fTxt = fEl ? String(fEl.value || '').trim() : '';
      var tTxt = tEl ? String(tEl.value || '').trim() : '';
      var titleTxt = (fTxt && tTxt) ? (fTxt + ' → ' + tTxt) : ((CAL.snap && CAL.snap.label) || '예상 이동비');
      var mLbl = (o.key === 'car' && typeof fuelName === 'function') ? ('내 차(' + fuelName() + ')') : o.name;
      sum.hidden = false;
      /* 금액은 바로 아래 이동비 칸에 크게 보이므로 요약에는 넣지 않는다 (직접 입력 때 옛 금액이 남지 않게) */
      sum.innerHTML = '<b>' + escHtml(titleTxt) + '</b>' + escHtml(mLbl + ' · ' + (CAL_SHEET_OPTS.people || 1) + '명 ' + (CAL_SHEET_OPTS.round ? '왕복' : '편도') + (CAL_COST.manual ? ' · 직접 입력' : ''));
    }
  }
  function calAcChoose(side, idx) {
    var list = CAL_AC_ITEMS[side] || [], it = list[idx];
    if (!it) { return; }
    var inp = $(side === 'from' ? 'calFrom' : 'calTo');
    if (inp) { inp.value = it.name; }
    CAL_AC_PICK[side] = { name: it.name, addr: it.addr || '', lat: it.lat, lng: it.lng };
    calAcClose(side);
    calAutoEstimateCost();
    calSyncModeSelect(undefined, 'route');
    if (side === 'to') { calNameFollowTo(); }
  }
  /* 추천을 누르지 않고 이름만 쓰고 빠져나갈 때 — 카카오 검색으로 좌표를 찾아 거리·요금을 다시 계산한다 */
  function calResolveTyped(side, q) {
    var inp = $(side === 'from' ? 'calFrom' : 'calTo');
    var want = String(q || '').replace(/^\s+|\s+$/g, '');
    if (!want) { CAL_AC_PICK[side] = null; return; }
    var cur = CAL_AC_PICK[side];
    if (cur && String(cur.name) === want) { return; }
    var list = CAL_AC_ITEMS[side] || [], i;
    for (i = 0; i < list.length; i++) {
      if (String(list[i].name) === want) { calAcChoose(side, i); return; }
    }
    var apply = function (it) {
      if (!it || !isFinite(it.lat) || !isFinite(it.lng)) { return false; }
      if (inp && String(inp.value || '').replace(/^\s+|\s+$/g, '') !== want) { return false; }
      CAL_AC_PICK[side] = { name: it.name, addr: it.addr || '', lat: it.lat, lng: it.lng };
      calAutoEstimateCost();
      calSyncModeSelect(undefined, 'route');
      return true;
    };
    var tryLocal = function () {
      var fb = calAcFallback(want), k;
      for (k = 0; k < fb.length; k++) {
        if (String(fb[k].name) === want || String(fb[k].name).indexOf(want) >= 0) { return apply(fb[k]); }
      }
      return false;
    };
    var search = (typeof searchWhich === 'function' && K && K.ready) ? searchWhich : null;
    if (!search) {
      if (!tryLocal()) { CAL_AC_PICK[side] = null; }
      return;
    }
    search(side, want, function (items) {
      var pick = null, j, arr = items || [];
      for (j = 0; j < arr.length; j++) { if (String(arr[j].name) === want) { pick = arr[j]; break; } }
      if (!pick && arr.length) { pick = arr[0]; }
      if (pick && apply(pick)) { return; }
      if (!tryLocal()) { CAL_AC_PICK[side] = null; }
    });
  }
  /* ---------- 일정 이름 기본값: 도착지 큰 도시 ----------
     '경남 창원시 진해구 신항10로 19' → '창원', '서울특별시 중구 세종대로 110' → '서울'.
     자세한 주소(시·군 아래 구·동·로·번지)는 버리고 큰 도시 이름만 남긴다. */
  var CAL_METRO_CITY = [
    ['서울특별시', '서울'], ['서울시', '서울'], ['서울', '서울'],
    ['부산광역시', '부산'], ['부산시', '부산'], ['부산', '부산'],
    ['대구광역시', '대구'], ['대구시', '대구'], ['대구', '대구'],
    ['인천광역시', '인천'], ['인천시', '인천'], ['인천', '인천'],
    ['광주광역시', '광주'], ['광주시', '광주'], ['광주', '광주'],
    ['대전광역시', '대전'], ['대전시', '대전'], ['대전', '대전'],
    ['울산광역시', '울산'], ['울산시', '울산'], ['울산', '울산'],
    ['세종특별자치시', '세종'], ['세종시', '세종'], ['세종', '세종']
  ];
  var CAL_PROVINCE_NAME = ['경기도', '경기', '강원특별자치도', '강원도', '강원', '충청북도', '충북', '충청남도', '충남',
    '전라북도', '전북특별자치도', '전북', '전라남도', '전남', '경상북도', '경북', '경상남도', '경남',
    '제주특별자치도', '제주도', '제주'];
  function calCityFromText(raw) {
    var s = String(raw || '').replace(/[(),·•\/]/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    if (!s) { return { city: '', strong: false }; }
    var toks = s.split(' '), i, j, t, m;
    /* 1) 광역시·특별시 — 도로명(…로·…길)은 건너뛴다 */
    for (i = 0; i < toks.length; i++) {
      t = toks[i];
      if (!t || /[0-9]/.test(t) || /(로|길)$/.test(t)) { continue; }
      for (j = 0; j < CAL_METRO_CITY.length; j++) {
        if (t.indexOf(CAL_METRO_CITY[j][0]) >= 0) { return { city: CAL_METRO_CITY[j][1], strong: true }; }
      }
    }
    /* 2) 도 + 시·군 → 시·군 이름 ('경남 창원시 진해구' → 창원, '경기 가평군' → 가평) */
    var rest = toks;
    if (CAL_PROVINCE_NAME.indexOf(toks[0]) >= 0) { rest = toks.slice(1); }
    for (i = 0; i < rest.length; i++) {
      m = /^(.{1,6}?)(시|군)$/.exec(rest[i]);
      if (m && m[1].indexOf('시') < 0 && m[1].indexOf('도') < 0) { return { city: m[1], strong: true }; }
    }
    /* 3) '강릉역'·'수원역'처럼 역 이름이면 역 이름만 */
    for (i = 0; i < toks.length; i++) {
      var st = /^(.{2,8})역$/.exec(toks[i]);
      if (st) { return { city: st[1], strong: true }; }
    }
    /* 4) 동·읍·면만 있으면 행정 접미사만 뗀다 */
    var t0 = toks[0] || '';
    if (/^[가-힣]{3,8}(구|동|읍|면)$/.test(t0)) { return { city: t0.replace(/(구|동|읍|면)$/, ''), strong: false }; }
    /* 5) 일반 장소명(에버랜드·석남사)은 그대로 */
    if (/^[가-힣]{2,8}$/.test(t0) && !/(로|길)$/.test(t0)) { return { city: t0, strong: false }; }
    return { city: '', strong: false };
  }
  /* 이름(name)에 도시가 없으면 주소(addr)에서 찾는다 — '에버랜드' + '경기도 용인시 …' → 용인 */
  function calBigCityOf(p) {
    var name = (p && p.name !== undefined) ? String(p.name || '') : (typeof p === 'string' ? p : '');
    var addr = (p && p.addr) ? String(p.addr) : '';
    var byName = calCityFromText(name), byAddr = calCityFromText(addr);
    if (byName.city && byName.strong) { return byName.city; }
    if (byAddr.city) { return byAddr.city; }
    return byName.city || '';
  }
  function calTripNameDefault(p) {
    var c = calBigCityOf(p);
    return c ? (c + ' 여행') : '';
  }
  var CAL_NAME_AUTO = false;
  /* 시트에서 도착지를 바꾸면, 이름을 직접 고치지 않은 경우에만 '{큰도시} 여행'으로 따라간다 */
  function calNameFollowTo() {
    if (!CAL_NAME_AUTO) { return; }
    var nEl = $('calName'), tEl = $('calTo');
    if (!nEl) { return; }
    var txt = tEl ? String(tEl.value || '').replace(/^\s+|\s+$/g, '') : '';
    var pick = CAL_AC_PICK.to || null;
    if (!txt) { pick = null; }
    else if (!pick || String(pick.name || '').replace(/^\s+|\s+$/g, '') !== txt) { pick = { name: txt }; }
    nEl.value = pick ? calTripNameDefault(pick) : '';
  }
  function calSheetOpen(id, ds, withSnap) {
    var sheet = $('calSheet');
    if (!sheet) { return; }
    var ev = id ? calFind(id) : null;
    CAL.editId = ev ? ev.id : '';
    CAL.snap = ev ? null : (withSnap ? calSnap() : null);
    CAL_AC_PICK = {
      from: ev && ev.from ? ev.from : (CAL.snap && CAL.snap.from ? CAL.snap.from : null),
      to: ev && ev.to ? ev.to : (CAL.snap && CAL.snap.to ? CAL.snap.to : null)
    };
    calAcClose('from'); calAcClose('to');
    setTxt('calSheetTitle', ev ? '일정 고치기' : '캘린더에 담기');
    var dEl = $('calDate'), fEl = $('calFrom'), tEl = $('calTo'), nEl = $('calName'), cEl = $('calCost'), pEl = $('calPeople'), sum = $('calSheetSum');
    var targetDs = ev ? ev.date : (ds || CAL.sel || calTodayStr());
    if (dEl) { dEl.value = targetDs; }
    if (fEl) { fEl.value = ev ? ((ev.from && ev.from.name) || '') : (CAL.snap && CAL.snap.from ? CAL.snap.from.name : ''); }
    if (tEl) { tEl.value = ev ? ((ev.to && ev.to.name) || '') : (CAL.snap && CAL.snap.to ? CAL.snap.to.name : ''); }
    /* 새 일정 이름은 도착지 큰 도시로 '서울 여행'처럼 채운다 — 고치던 일정의 이름은 그대로 둔다 */
    CAL_NAME_AUTO = !ev;
    if (nEl) { nEl.value = ev ? (ev.title || '') : calTripNameDefault(CAL.snap && CAL.snap.to); }
    if (cEl) {
      /* 금액 상태 초기화 — 저장된 일정은 그 금액을 그대로 쓰는 '직접 입력' 상태로 연다 */
      CAL_COST.manual = false;
      CAL_COST.saved = false;
      CAL_COST.total = null; CAL_COST.fuel = null; CAL_COST.toll = null; CAL_COST.park = null;
      CAL_COST.auto = { total: null, fuel: null, toll: null, park: null };
      calCostNote('');
      var detEl = $('calCostDetail'), moreEl = $('calCostMore');
      if (detEl) { detEl.hidden = true; }
      if (moreEl) { moreEl.setAttribute('aria-expanded', 'false'); }
      if (ev) {
        if (calNum(ev.cost)) {
          CAL_COST.total = Math.round(ev.cost);
          CAL_COST.fuel = calNum(ev.fuelCost) ? Math.round(ev.fuelCost) : null;
          CAL_COST.toll = calNum(ev.tollCost) ? Math.round(ev.tollCost) : null;
          CAL_COST.park = calNum(ev.parkCost) ? Math.round(ev.parkCost) : null;
          CAL_COST.manual = true;
          /* 저장된 금액은 사용자가 직접 적은 값이 아니라 그때 계산된 값 — 편도·인원을 바꾸면 다시 계산한다 */
          CAL_COST.saved = true;
        }
      } else if (CAL.snap && calNum(CAL.snap.cost)) {
        CAL_COST.total = Math.round(CAL.snap.cost);
        CAL_COST.fuel = calNum(CAL.snap.fuelCost) ? Math.round(CAL.snap.fuelCost) : null;
        CAL_COST.toll = calNum(CAL.snap.tollCost) ? Math.round(CAL.snap.tollCost) : null;
        CAL_COST.park = calNum(CAL.snap.parkCost) ? Math.round(CAL.snap.parkCost) : null;
      }
      calCostRender();
    }
    if (pEl) {
      var initPpl = ev ? (calNum(ev.people) && ev.people > 0 ? Math.round(ev.people) : 1) : ((CAL.snap && calNum(CAL.snap.people) && CAL.snap.people > 0) ? Math.round(CAL.snap.people) : ((S && S.trip && S.trip.people) || 1));
      pEl.value = String(initPpl);
    }
    /* 저장된 일정은 그 일정의 편도·왕복으로, 새로 담을 땐 지금 화면(어디로) 값으로 채운다 */
    var initRound = ev ? !!ev.round : (CAL.snap ? !!CAL.snap.round : !!(S && S.trip && S.trip.round));
    CAL_TRIP_ROUND = initRound ? 1 : 0;
    calTripChrome();
    calUpdateNbreadPreview();
    CAL_SHEET_PACK = ev ? prepListOf(ev).map(function (x) { return x.text; }) : [];
    calSheetRenderPack(targetDs);
    calSyncModeSelect(ev ? ev.mode : (CAL.snap ? CAL.snap.mode : ''), 'open');
    if (sum && !CAL_SHEET_OPTS.map) {
      var s = CAL.snap;
      if (ev && ev.from && ev.to) {
        sum.hidden = false;
        sum.innerHTML = '<b>' + escHtml(ev.from.name + ' → ' + ev.to.name) + '</b>' + escHtml(calMetaText(ev));
      } else if (s) {
        sum.hidden = false;
        sum.innerHTML = '<b>' + escHtml(s.label) + '</b>' + escHtml(calMetaText(s));
      } else {
        sum.hidden = true;
        sum.innerHTML = '';
      }
    }
    sheet.hidden = false;
    sheetHistPush('calSheet');
  }
  function calSheetClose() {
    var sheet = $('calSheet');
    if (sheet) { sheet.hidden = true; }
    CAL.editId = '';
    CAL.snap = null;
    sheetHistPop('calSheet');
  }
  function calNum(v) { return typeof v === 'number' && isFinite(v); }
  function calMetaText(o) {
    var parts = [], i;
    if (o.mode && CAL_MODE_NAME[o.mode]) { parts.push(CAL_MODE_NAME[o.mode]); }
    if (calNum(o.people)) { parts.push(o.people + '명 ' + (o.round ? '왕복' : '편도')); }
    if (calNum(o.km)) { parts.push(comma(o.km) + 'km'); }
    if (calNum(o.cost)) { parts.push('약 ' + manText1(o.cost)); }
    return parts.join(' · ');
  }
  function calFaresFor(km, fromText, toText) {
    if (!(km > 0)) { return null; }
    var tf = tripFareEstimate(km);
    var toll = tf.toll;
    var kt = (typeof knownRouteToll === 'function') ? knownRouteToll(km, fromText, toText) : null;
    if (kt !== null) { toll = kt; }
    /* 어디로·뭐타와 같은 공시 구간 요금 — 같은 구간인데 화면마다 금액이 달라지지 않게 */
    var cf = knownRouteFares(km, fromText, toText);
    return {
      ktx: (cf && cf.ktx) ? cf.ktx : tf.ktx,
      srt: (cf && cf.srt) ? cf.srt : ((cf && cf.ktx) ? cf.ktx : tf.srt),
      bus: (cf && cf.bus) ? cf.bus : tf.bus,
      air: tf.air, toll: toll
    };
  }
  /* 캘린더 장소 이름·주소로 톨비 지역을 판단할 때 쓰는 글자 */
  function calPlaceText(p) {
    if (!p) { return ''; }
    return String(p.name || '') + ' ' + String(p.addr || '');
  }
  function calRouteTitleOf(o) {
    if (!o) { return ''; }
    var f = o.from && o.from.name, t = o.to && o.to.name;
    return (f && t) ? (f + ' → ' + t) : (f || t || '');
  }
  function calSaveNow() {
    var dEl = $('calDate'), fEl = $('calFrom'), tEl = $('calTo'), nEl = $('calName'), cEl = $('calCost'), pEl = $('calPeople');
    var ds = dEl ? String(dEl.value || '') : '';
    if (!calParse(ds)) { toast('날짜를 골라 주세요'); return; }
    var fromTxt = fEl ? String(fEl.value || '').replace(/^\s+|\s+$/g, '') : '';
    var toTxt = tEl ? String(tEl.value || '').replace(/^\s+|\s+$/g, '') : '';
    var routeTitle = (fromTxt && toTxt) ? (fromTxt + ' → ' + toTxt) : (fromTxt || toTxt);
    var title = nEl ? String(nEl.value || '').replace(/^\s+|\s+$/g, '') : '';
    var cs = calCostState();
    var costNum = cs.total;
    var pplNum = pEl ? Math.max(1, Math.min(50, Math.round(Number(pEl.value) || 1))) : Math.max(1, Math.min(50, Math.round(Number(S.trip.people) || 1)));
    var arr = calLoad(), ev = CAL.editId ? calFind(CAL.editId) : null, wasEdit = !!ev;
    var prevKm = ev ? ev.km : null, prevRouteTitle = calRouteTitleOf(ev), prevTitle = ev ? String(ev.title || '') : '';
    if (ev) {
      ev.date = ds;
      if (fromTxt) {
        if (CAL_AC_PICK.from && CAL_AC_PICK.from.name === fromTxt) { ev.from = CAL_AC_PICK.from; }
        else if (!ev.from || ev.from.name !== fromTxt) { ev.from = { name: fromTxt }; }
      } else { ev.from = null; }
      if (toTxt) {
        if (CAL_AC_PICK.to && CAL_AC_PICK.to.name === toTxt) { ev.to = CAL_AC_PICK.to; }
        else if (!ev.to || ev.to.name !== toTxt) { ev.to = { name: toTxt }; }
      } else { ev.to = null; }
      var titleAuto = !prevTitle || prevTitle === prevRouteTitle;
      ev.title = (titleAuto && (!title || title === prevTitle) && routeTitle) ? routeTitle : (title || routeTitle || ev.title || '일정');
      /* 금액은 시트의 이동비 상태(자동 계산·직접 입력)를 그대로 따른다 */
      if (cs.key) {
        ev.mode = cs.key;
        ev.fuelName = (cs.key === 'car' && typeof fuelName === 'function') ? fuelName() : '';
      }
      ev.cost = costNum;
      ev.fuelCost = cs.isCar ? cs.fuel : null;
      ev.tollCost = cs.isCar ? cs.toll : null;
      ev.parkCost = cs.isCar ? cs.park : null;
      ev.people = pplNum;
      ev.round = $('calPeople') ? !!CAL_TRIP_ROUND : !!ev.round;
      var newKmE = (isFinite(CAL_SHEET_OPTS.km) && CAL_SHEET_OPTS.km > 0) ? Math.round(CAL_SHEET_OPTS.km) : ev.km;
      if (!calNum(prevKm) || Math.abs(Number(prevKm) - Number(newKmE)) > 0.5) {
        var faresE = calFaresFor(newKmE, calPlaceText(ev.from), calPlaceText(ev.to));
        if (faresE) { ev.fares = faresE; }
      }
      if (isFinite(newKmE) && newKmE > 0) { ev.km = Math.round(newKmE); }
      ev.packs = CAL_SHEET_PACK.slice();
      ev.updated = Date.now();
      for (var i = 0; i < arr.length; i++) {
        if (String(arr[i].id) === String(ev.id)) { arr[i] = ev; }
      }
    } else {
      var snap = CAL.snap || {};
      var fObj = fromTxt ? (CAL_AC_PICK.from || ((snap.from && snap.from.name === fromTxt) ? snap.from : { name: fromTxt })) : (snap.from || null);
      var tObj = toTxt ? (CAL_AC_PICK.to || ((snap.to && snap.to.name === toTxt) ? snap.to : { name: toTxt })) : (snap.to || null);
      var msN = $('calModeSel');
      var pickN = (msN && CAL_SHEET_OPTS.map && CAL_SHEET_OPTS.map[msN.value]) ? CAL_SHEET_OPTS.map[msN.value] : null;
      var sheetKm = (isFinite(CAL_SHEET_OPTS.km) && CAL_SHEET_OPTS.km > 0) ? Math.round(CAL_SHEET_OPTS.km) : (isFinite(snap.km) ? Math.round(snap.km) : null);
      var finalCost = cs.total;
      var modeV = cs.key || snap.mode || '', fuelNameV = snap.fuelName || '';
      if (cs.key === 'car' && typeof fuelName === 'function') { fuelNameV = fuelName(); }
      var tollC = cs.isCar ? cs.toll : null, parkC = cs.isCar ? cs.park : null, fuelC = cs.isCar ? cs.fuel : null;
      var routeChanged = (sheetKm !== null && (!isFinite(snap.km) || Math.abs(Number(snap.km) - Number(sheetKm)) > 0.5))
        || !!(CAL_AC_PICK.from && !calPlaceSame(snap.from, CAL_AC_PICK.from))
        || !!(CAL_AC_PICK.to && !calPlaceSame(snap.to, CAL_AC_PICK.to));
      var faresN = routeChanged ? calFaresFor(sheetKm, calPlaceText(fObj), calPlaceText(tObj)) : (snap.fares || calFaresFor(sheetKm, calPlaceText(fObj), calPlaceText(tObj)));
      ev = {
        id: calNewId(),
        date: ds,
        title: (!title || (snap.label && title === snap.label)) && routeTitle ? routeTitle : (title || routeTitle || snap.label || '일정'),
        from: fObj, via: snap.via || null, to: tObj,
        km: sheetKm,
        people: pplNum,
        round: $('calPeople') ? !!CAL_TRIP_ROUND : (CAL_SHEET_OPTS.map ? !!CAL_SHEET_OPTS.round : !!snap.round),
        mode: modeV,
        fuelName: fuelNameV,
        cost: finalCost,
        fuelCost: fuelC,
        tollCost: tollC,
        parkCost: parkC,
        fares: faresN,
        packs: CAL_SHEET_PACK.slice(),
        checks: { ticket: false, park: false },
        items: [],
        splitChecks: { fuel: true, toll: true, move: true },
        createdAt: Date.now()
      };
      arr.push(ev);
    }
    if (CAL_SHEET_PACK.length) {
      var pAll = packAll(), dPack = pAll[ds] ? pAll[ds].slice() : [], pi, pj;
      for (pi = 0; pi < CAL_SHEET_PACK.length; pi++) {
        var ptxt = CAL_SHEET_PACK[pi], pExists = false;
        for (pj = 0; pj < dPack.length; pj++) { if (dPack[pj].text === ptxt) { pExists = true; break; } }
        if (!pExists) {
          dPack.push({ id: 'p' + Date.now().toString(36) + pi + Math.floor(Math.random() * 100).toString(36), text: ptxt, done: false });
        }
      }
      pAll[ds] = dPack;
      packWrite(pAll);
    }
    arr.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
    /* 저장할 때는 자르지 않는다 — 오래된 일정이 말없이 사라지지 않게 */
    if (!calPersist(arr)) {
      toast('이 브라우저에 저장하지 못했어요');
      return;
    }
    /* 저장한 이동의 비교 결과를 절약 기록에 남긴다 (같은 날짜·같은 구간은 갱신) */
    savingsRecordEvent(ev);
    var p = calParse(ds);
    CAL.y = p.y; CAL.m = p.m; CAL.sel = ds;
    calSheetClose();
    /* 이 일정의 준비물도 시트에서 고른 목록으로 맞춘다 (체크 상태는 이름이 같으면 유지) */
    prepApplySheet(ev);
    calRender();
    /* 내 계정 > 내 일정 상세에서 고쳤으면 그 화면(제목·날짜·D-DAY·경로·수단·이동비)도 바로 다시 그린다 */
    try { acPlanSync(); } catch (e) {}
    toast(wasEdit ? '일정을 고쳤어요' : '캘린더에 담았어요');
  }

  /* ---------- 일정 → 1·2번 탭 / 날씨 탭으로 ---------- */
  function calApplyState(ev) {
    if (!ev) { return false; }
    var okF = !!(ev.from && isNum(ev.from.lat) && isNum(ev.from.lng));
    var okT = !!(ev.to && isNum(ev.to.lat) && isNum(ev.to.lng));
    if (okF && okT) {
      GEO.from = { name: ev.from.name, addr: ev.from.addr, lat: ev.from.lat, lng: ev.from.lng, kind: '캘린더 일정' };
      setVias((ev.via && isNum(ev.via.lat) && isNum(ev.via.lng))
        ? [{ name: ev.via.name, addr: ev.via.addr, lat: ev.via.lat, lng: ev.via.lng, kind: '캘린더 일정' }] : []);
      GEO.to = { name: ev.to.name, addr: ev.to.addr, lat: ev.to.lat, lng: ev.to.lng, kind: '캘린더 일정' };
      GEO_LBL.from = ''; GEO_LBL.via = ''; GEO_LBL.to = '';
      VIA_OPEN = GEO_VIAS.length > 0;
    } else {
      GEO.from = null; GEO.to = null; setVias([]);
      GEO_LBL.from = ev.from ? String(ev.from.name || '') : '';
      GEO_LBL.via = ev.via ? String(ev.via.name || '') : '';
      GEO_LBL.to = ev.to ? String(ev.to.name || '') : '';
    }
    S.trip.preset = 'custom';
    if (isFinite(ev.km) && ev.km > 0) { S.trip.km = ev.km; }
    if (isFinite(ev.people) && ev.people > 0) { S.trip.people = ev.people; }
    S.trip.round = !!ev.round;
    syncPaxAdults(S.trip.people);
    var f = ev.fares || {};
    applyFares(S.trip.km, f.ktx, f.bus, f.air, f.toll, f.srt);
    if (ev.mode) { MODE.sel = ev.mode; }
    syncGeoInputs();
    writeInputs();
    render();
    drawGeo();
    pushUrl();
    return true;
  }
  function calOpenTrip(id) {
    var ev = calFind(id);
    if (!ev) { return false; }
    calApplyState(ev);
    showTab('paneChoose');
    toast('일정에 담긴 구간·인원·수단을 1·2번 탭에 불러왔어요');
    return true;
  }
  function calOpenWeather(id) {
    var ev = calFind(id);
    if (!ev) { return false; }
    calApplyState(ev);
    showTab('paneWeather');
    return true;
  }
  function calRemove(id) {
    var ev = calFind(id);
    if (!ev) { return; }
    var ok = true;
    if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm('「' + (ev.title || '일정') + '」을(를) 캘린더에서 지울까요?');
    }
    if (!ok) { return; }
    var arr = calLoad(), out = [];
    for (var i = 0; i < arr.length; i++) { if (String(arr[i].id) !== String(id)) { out.push(arr[i]); } }
    /* 지운 id를 남겨 두어야 예전 복사본이 덮어써도 다시 나타나지 않는다 */
    tombAdd('cal', id);
    calPersist(out);
    /* 일정을 지우면 그 일정에만 붙어 있던 준비물 목록도 같이 지운다 */
    try {
      var pAll = prepStoreRead();
      if (Object.prototype.hasOwnProperty.call(pAll, String(id))) {
        delete pAll[String(id)];
        prepStoreWriteAll(pAll);
      }
    } catch (e) {}
    if (CAL.editId && String(CAL.editId) === String(id)) { calSheetClose(); }
    if (PLAN_SEL && String(PLAN_SEL) === String(id)) { PLAN_SEL = ''; }
    calRender();
    try { acPlanSync(); } catch (e) {}
    toast('일정을 지웠어요');
  }
  function calToggleCheck(id, key, on) {
    if (key !== 'ticket' && key !== 'park') { return; }
    var arr = calLoad();
    for (var i = 0; i < arr.length; i++) {
      if (String(arr[i].id) === String(id)) {
        if (!arr[i].checks) { arr[i].checks = {}; }
        arr[i].checks[key] = !!on;
      }
    }
    calPersist(arr);
    calRender();
  }
  /* 일정 카드의 '놀았던 비용'(항목) 추가·삭제와 기름값·톨비·주차비 체크 — 바로 저장한다 */
  function calAddItem(id, btn) {
    var ev = calFind(id);
    if (!ev) { return false; }
    var card = btn && btn.parentNode ? btn.parentNode : null;
    while (card && card !== document && !(card.querySelector && card.querySelector('[data-calitem-title]'))) { card = card.parentNode; }
    if (!card || !card.querySelector) { return false; }
    var tEl = card.querySelector('[data-calitem-title]'), cEl = card.querySelector('[data-calitem-cost]');
    var title = tEl ? String(tEl.value || '').replace(/^\s+|\s+$/g, '').slice(0, 30) : '';
    var cost = Math.max(0, Math.round(Number(cEl ? cEl.value : '') || 0));
    if (!title) { toast('지출 이름을 적어 주세요'); if (tEl) { try { tEl.focus(); } catch (e) {} } return false; }
    if (!cost) { toast('금액을 적어 주세요'); if (cEl) { try { cEl.focus(); } catch (e) {} } return false; }
    var arr = calLoad(), i, hit = false;
    for (i = 0; i < arr.length; i++) {
      if (String(arr[i].id) !== String(id)) { continue; }
      if (!arr[i].items || typeof arr[i].items.length !== 'number') { arr[i].items = []; }
      if (arr[i].items.length >= 30) { toast('지출 항목은 30개까지 담을 수 있어요'); return false; }
      arr[i].items.push({
        id: 'i' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36),
        title: title, cost: cost, checked: true, createdAt: Date.now()
      });
      arr[i].updated = Date.now();
      hit = true;
    }
    if (!hit) { return false; }
    if (!calPersist(arr)) { toast('이 브라우저에 저장하지 못했어요'); return false; }
    calRender();
    toast('지출을 담았어요');
    return true;
  }
  function calDelItem(id, itemId) {
    var arr = calLoad(), i, j, hit = false;
    for (i = 0; i < arr.length; i++) {
      if (String(arr[i].id) !== String(id)) { continue; }
      var items = arr[i].items || [], out = [];
      for (j = 0; j < items.length; j++) {
        if (String(items[j] && items[j].id) === String(itemId)) { hit = true; continue; }
        out.push(items[j]);
      }
      arr[i].items = out;
      arr[i].updated = Date.now();
    }
    if (!hit) { return false; }
    tombAdd('calitem', String(id) + '|' + String(itemId));
    if (!calPersist(arr)) { toast('이 브라우저에 저장하지 못했어요'); return false; }
    calRender();
    return true;
  }
  function calToggleSplitItem(id, kind, key, on) {
    var arr = calLoad(), i, j, hit = false;
    for (i = 0; i < arr.length; i++) {
      if (String(arr[i].id) !== String(id)) { continue; }
      if (kind === 'split') {
        if (!arr[i].splitChecks || typeof arr[i].splitChecks !== 'object') { arr[i].splitChecks = {}; }
        arr[i].splitChecks[key] = !!on;
      } else {
        var items = arr[i].items || [];
        for (j = 0; j < items.length; j++) {
          if (String(items[j] && items[j].id) === String(key)) { items[j].checked = !!on; }
        }
      }
      arr[i].updated = Date.now();
      hit = true;
    }
    if (!hit) { return false; }
    if (!calPersist(arr)) { toast('이 브라우저에 저장하지 못했어요'); return false; }
    calRender();
    return true;
  }

  /* ---------- 그리기 ---------- */
  function calRender() {
    calRenderHead();
    calRenderGrid();
    calRenderDay();
    calRenderUpcoming();
    calRenderMonthSum();
    calRenderSummary();
    ledgerRender();
    packRender();
  }
  function calRenderHead() {
    setTxt('calYm', CAL.y + '년 ' + CAL.m + '월');
    var t = calTodayParts();
    setTxt('calSub', '오늘 ' + calDateText(calTodayStr(), true) + ' · 공휴일·일정 표시');
    if (t.y !== CAL.y || t.m !== CAL.m) {
      setTxt('calSub', '공휴일·일정 표시 · 오늘은 ' + t.m + '월 ' + t.d + '일');
    }
  }
  function calRenderGrid() {
    var grid = $('calGrid');
    if (!grid) { return; }
    var y = CAL.y, m = CAL.m;
    var first = calDow(y, m, 1), dim = calDaysInMonth(y, m);
    var prevY = y, prevM = m - 1;
    if (prevM < 1) { prevM = 12; prevY = y - 1; }
    var prevDim = calDaysInMonth(prevY, prevM);
    var events = calLoad();
    var evBy = {}, bkBy = {}, i;
    for (i = 0; i < events.length; i++) {
      evBy[events[i].date] = (evBy[events[i].date] || 0) + 1;
      var b = calMinusMonth(events[i].date);
      if (b) { bkBy[b] = (bkBy[b] || 0) + 1; }
    }
    var today = calTodayStr();
    var lgMap = ledgerMonthMap(y, m);
    var total = Math.ceil((first + dim) / 7) * 7;
    if (total < 35) { total = 35; }
    var html = [];
    for (i = 0; i < total; i++) {
      var dnum, cy = y, cm = m, out = false;
      if (i < first) {
        dnum = prevDim - (first - 1 - i); cy = prevY; cm = prevM; out = true;
      } else if (i - first < dim) {
        dnum = i - first + 1;
      } else {
        dnum = i - first - dim + 1; cm = m + 1; cy = y;
        if (cm > 12) { cm = 1; cy = y + 1; }
        out = true;
      }
      var ds = calKey(cy, cm, dnum), dw = calDow(cy, cm, dnum);
      var hol = calHolOf(ds);
      var cls = 'calcell';
      if (out) { cls += ' is-out'; }
      if (dw === 0) { cls += ' is-sun'; }
      if (dw === 6) { cls += ' is-sat'; }
      if (hol) { cls += ' is-hol'; }
      if (ds === today) { cls += ' is-today'; }
      if (ds === CAL.sel) { cls += ' is-sel'; }
      var marks = '';
      if (bkBy[ds]) { marks += '<em class="cal-bk">예매</em>'; }
      if (evBy[ds]) { marks += '<i class="cal-e" aria-hidden="true"></i>'; }
      var lgRec = lgMap[ds], amtHtml = '';
      if (lgRec && (lgRec.out > 0 || lgRec.inc > 0)) {
        amtHtml = '<span class="cal-amts">' +
          (lgRec.out > 0 ? ('<span class="cal-amt">' + escHtml(lgAmtText(lgRec.out)) + '</span>') : '') +
          (lgRec.inc > 0 ? ('<span class="cal-amt is-in">+' + escHtml(lgAmtText(lgRec.inc)) + '</span>') : '') +
          '</span>';
      }
      var lgAria = '';
      if (lgRec && lgRec.out > 0) { lgAria += ' 지출 ' + comma(lgRec.out) + '원'; }
      if (lgRec && lgRec.inc > 0) { lgAria += ' 수입 ' + comma(lgRec.inc) + '원'; }
      html.push('<button class="' + cls + '" type="button" data-cal-day="' + ds + '"' +
        ' aria-label="' + escHtml(calDateText(ds, true) + (hol ? ' ' + hol[0] : '') + (evBy[ds] ? ' 일정 ' + evBy[ds] + '개' : '') + lgAria) + '">' +
        '<span class="cal-n">' + dnum + '</span>' +
        (hol ? '<span class="cal-h">' + escHtml(hol[1]) + '</span>' : '') +
        '<span class="cal-marks">' + marks + '</span>' +
        amtHtml +
        '</button>');
    }
    grid.innerHTML = html.join('');
  }
  function calSplitEntries(ev) {
    var out = [];
    if (!ev) { return out; }
    var sc = (ev.splitChecks && typeof ev.splitChecks === 'object') ? ev.splitChecks : {};
    var isCar = ev.mode === 'car' || ev.mode === 'ev';
    if (isCar && calNum(ev.fuelCost) && ev.fuelCost > 0) {
      out.push({ kind: 'split', key: 'fuel', label: ev.mode === 'ev' ? '충전비' : '기름비', cost: Math.round(ev.fuelCost), checked: sc.fuel !== false });
      if (calNum(ev.tollCost) && ev.tollCost > 0) {
        out.push({ kind: 'split', key: 'toll', label: '톨비', cost: Math.round(ev.tollCost), checked: sc.toll !== false });
      }
      if (calNum(ev.parkCost) && ev.parkCost > 0) {
        out.push({ kind: 'split', key: 'park', label: '주차비', cost: Math.round(ev.parkCost), checked: sc.park !== false });
      }
    } else if (calNum(ev.cost) && ev.cost > 0) {
      var mLabel = (ev.mode && CAL_MODE_NAME[ev.mode]) ? (CAL_MODE_NAME[ev.mode] + ' 요금') : '이동비';
      out.push({ kind: 'split', key: 'move', label: mLabel, cost: Math.round(ev.cost), checked: sc.move !== false });
    }
    var items = (ev.items && ev.items.length) ? ev.items : [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it) { continue; }
      out.push({ kind: 'item', id: String(it.id), label: String(it.title || '지출'), cost: Math.max(0, Math.round(Number(it.cost) || 0)), checked: it.checked !== false });
    }
    return out;
  }
  function calBudgetOf(ev) {
    var b = (ev && ev.budget && typeof ev.budget === 'object') ? ev.budget : {};
    var stay = Math.max(0, Number(b.stay) || 0);
    var food = Math.max(0, Number(b.food) || 0);
    var extra = Math.max(0, Number(b.extra) || 0);
    var entries = calSplitEntries(ev), i, move = 0, itemSum = 0, checkedSum = 0, checkedCount = 0;
    for (i = 0; i < entries.length; i++) {
      if (entries[i].kind === 'split') { move += entries[i].cost; }
      else { itemSum += entries[i].cost; }
      if (entries[i].checked) {
        checkedSum += entries[i].cost;
        checkedCount++;
      }
    }
    var total = checkedSum + stay + food + extra;
    var ppl = (ev && calNum(ev.people) && Number(ev.people) > 0) ? Number(ev.people) : 1;
    return { stay: stay, food: food, extra: extra, move: move, itemSum: itemSum, checkedSum: checkedSum, checkedCount: checkedCount, extraSum: stay + food + extra + itemSum, total: total, per: total / ppl, people: ppl, entries: entries };
  }
  function calItemsHtml(id, bg) {
    var rows = [], i;
    for (i = 0; i < bg.entries.length; i++) {
      var e = bg.entries[i];
      var chkAttr = e.kind === 'split'
        ? ('data-calsplit-chk="' + id + '|' + escHtml(e.key) + '"')
        : ('data-calitem-chk="' + id + '|' + escHtml(e.id) + '"');
      rows.push(
        '<div class="calev-item">' +
          '<label><input type="checkbox" ' + chkAttr + (e.checked ? ' checked' : '') + '><span>' + escHtml(e.label) + '</span></label>' +
          '<em>' + escHtml(comma(e.cost) + '원') + '</em>' +
          (e.kind === 'item' ? ('<button type="button" class="calev-item-del" data-calitem-del="' + id + '|' + escHtml(e.id) + '" aria-label="' + escHtml(e.label) + ' 지우기">×</button>') : '') +
        '</div>'
      );
    }
    return '<div class="calev-items">' + rows.join('') + '</div>' +
      '<div class="calev-item-add">' +
        '<input type="text" maxlength="30" placeholder="놀았던 비용 (예: 횟집, 카페)" data-calitem-title="' + id + '">' +
        '<input type="number" inputmode="numeric" min="0" step="1000" placeholder="금액" data-calitem-cost="' + id + '">' +
        '<button type="button" data-calitem-add="' + id + '">+ 추가</button>' +
      '</div>';
  }
  /* ---------- 합계 줄의 구성 (2026-12-03) ----------
     '이동비 110,600 + 가계부 25,000'처럼 뭉뚱그리지 않고, 이동비는 기름·톨비로,
     가계부는 카테고리(여가/취미·식비…)별로 나눠 적는다. 금액 계산은 건드리지 않는다. */
  function calTotPartHtml(k, v) {
    return '<span class="cal-tp"><span class="cal-tp-k">' + escHtml(k) + '</span><span class="cal-tp-v">' + escHtml(v) + '</span></span>';
  }
  /* 이동비 구성 — 내 차·전기차는 기름(충전)·톨비·주차비를 따로 쓴다.
     저장된 구성의 합이 이동비와 다르면(합계를 직접 고친 일정) 수단을 알 수 없으니 '이동비' 하나로 둔다. */
  function calMoveCostParts(ev, moveCost) {
    var out = [], f = 0, t = 0, p = 0;
    if (moveCost > 0 && (ev.mode === 'car' || ev.mode === 'ev')) {
      f = calNum(ev.fuelCost) ? Math.round(ev.fuelCost) : 0;
      t = calNum(ev.tollCost) ? Math.round(ev.tollCost) : 0;
      p = calNum(ev.parkCost) ? Math.round(ev.parkCost) : 0;
      if ((f > 0 || t > 0 || p > 0) && (f + t + p) === moveCost) {
        if (f > 0) { out.push({ k: ev.mode === 'ev' ? '충전' : '기름', v: comma(f) }); }
        if (t > 0) { out.push({ k: '톨비', v: comma(t) }); }
        if (p > 0) { out.push({ k: '주차비', v: comma(p) }); }
      }
    }
    if (!out.length && moveCost > 0) { out.push({ k: '이동비', v: comma(moveCost) }); }
    return out;
  }
  /* 가계부 항목을 카테고리별로 묶는다 — 저장된 cat 필드를 그대로 쓰고, 없으면 항목 이름을 쓴다.
     수입은 '수입' 한 줄로 모은다. 합계 숫자는 부르는 쪽이 따로 세므로 여기서는 표시용 합만 만든다. */
  function calLedgerCatParts(items) {
    var out = [], idx = {}, i;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || it.checked === false) { continue; }
      var amt = Math.max(0, Math.round(Number(it.amount) || 0));
      if (!amt) { continue; }
      var inc = ledgerTypeOf(it) === 'income';
      var cat = String(it.cat || '').replace(/^\s+|\s+$/g, '');
      var nm = String(it.name || '').replace(/^\s+|\s+$/g, '');
      var label = inc ? '수입' : (cat || nm || '지출');
      var key = (inc ? 'in|' : 'out|') + label;
      if (!idx[key]) { idx[key] = { k: label, v: 0 }; out.push(idx[key]); }
      idx[key].v += amt;
    }
    for (i = 0; i < out.length; i++) { out[i] = { k: out[i].k, v: comma(out[i].v) }; }
    return out;
  }
  function calCardHtml(ev, compact, hideLedgerLine) {
    var p = calParse(ev.date);
    if (!p) { return ''; }
    var id = escHtml(String(ev.id));
    var dn = calDiffDays(ev.date);
    var route = (ev.from && ev.to) ? (ev.from.name + ' → ' + ev.to.name) : '';
    var title = ev.title || route || '일정';
    var modeTxt = (ev.mode && CAL_MODE_NAME[ev.mode]) ? CAL_MODE_NAME[ev.mode] : '';
    if (ev.mode === 'car' && ev.fuelName) { modeTxt = '내 차(' + ev.fuelName + ')'; }
    var metaParts = [];
    if (modeTxt) { metaParts.push(modeTxt); }
    if (calNum(ev.people)) { metaParts.push(ev.people + '명 ' + (ev.round ? '왕복' : '편도')); }
    if (calNum(ev.km)) { metaParts.push(comma(ev.km) + 'km'); }
    var meta = metaParts.join(' · ') || (route ? route : '저장한 일정');
    var fuelTollParts = [];
    if (calNum(ev.fuelCost) && ev.fuelCost > 0) {
      fuelTollParts.push((ev.mode === 'ev' ? '충전비 ' : '기름값 ') + comma(Math.round(ev.fuelCost)) + '원');
    }
    if (calNum(ev.tollCost) && ev.tollCost > 0) {
      fuelTollParts.push('톨비 ' + comma(Math.round(ev.tollCost)) + '원');
    }
    if (calNum(ev.parkCost) && ev.parkCost > 0) {
      fuelTollParts.push('주차비 ' + comma(Math.round(ev.parkCost)) + '원');
    }
    var fuelTollTxt = fuelTollParts.join(' · ');
    var ld = ledgerGetDay(ev.date), li, lNames = [], lSum = 0;
    for (li = 0; li < ld.items.length; li++) {
      if (ld.items[li].checked !== false) {
        var la = Math.max(0, Math.round(Number(ld.items[li].amount) || 0));
        lSum += la;
        lNames.push(ld.items[li].name + ' ' + comma(la) + '원');
      }
    }
    var ledgerTxt = lNames.length ? ('가계부: ' + lNames.join(' · ')) : '';
    var moveCost = (calNum(ev.cost) && ev.cost > 0) ? Math.round(ev.cost) : 0;
    var grandTotal = moveCost + lSum;
    var totalTxt = '';
    var totalBig = '';
    var moveParts = [], partsShown = false;
    if (grandTotal > 0) {
      moveParts = calMoveCostParts(ev, moveCost);
      var allParts = moveParts.concat(calLedgerCatParts(ld.items));
      /* 조각이 둘 이상이면 아래에 나눠 적는다 — 하나뿐이면 위 큰 금액과 같은 말이라 적지 않는다 */
      partsShown = allParts.length >= 2 || (moveCost === 0 && allParts.length > 0);
      var partsHtml = '', pcs = [], pi;
      for (pi = 0; pi < allParts.length; pi++) { pcs.push(calTotPartHtml(allParts[pi].k, allParts[pi].v)); }
      if (partsShown) {
        partsHtml = '<em class="cal-totparts">' + pcs.join('<i class="cal-tppi" aria-hidden="true">+</i>') + '</em>';
      }
      var bigLabel = moveCost > 0 ? (lSum > 0 ? '합계' : '이동비') : '지출 합계';
      totalBig = '<div class="calev-total"><span>' + escHtml(bigLabel) + '</span><b>' + escHtml(comma(grandTotal) + '원') + '</b>' + partsHtml + '</div>';
      totalTxt = '합계 ' + comma(grandTotal) + '원';
    }
    /* 이동비 구성이 합계 줄에 이미 나왔으면 아래 '기름값 · 톨비' 줄은 두 번 쓰지 않는다 */
    var partsInTotal = partsShown && !(moveParts.length === 1 && moveParts[0].k === '이동비');
    var packsHtml = '';
    /* 준비물은 내 계정 > 내 일정 상세와 같은 목록(trip.prep.v1)을 본다 */
    var prepArr = prepListOf(ev);
    if (prepArr.length) {
      var packOpen = !!CAL_PACK_OPEN[String(ev.id)], pDoneCnt = 0, pChips = [], pi;
      for (pi = 0; pi < prepArr.length; pi++) {
        var pit = prepArr[pi], isPd = !!pit.done, isExtra = pi >= 3;
        if (isPd) { pDoneCnt++; }
        pChips.push('<button type="button" class="calev-pack-chip' + (isPd ? ' is-done' : '') + (isExtra ? ' is-extra' : '') + '"' +
          ((isExtra && !packOpen) ? ' hidden' : '') +
          ' data-calpack-toggle="' + id + '|' + escHtml(pit.id) + '">' + (isPd ? '✓ ' : '') + escHtml(pit.text) + '</button>');
      }
      var packMore = '';
      if (prepArr.length > 3) {
        packMore = '<button type="button" class="calev-pack-more" data-calpack-more="' + id + '" aria-expanded="' + (packOpen ? 'true' : 'false') + '">' + (packOpen ? '접기' : '+' + (prepArr.length - 3)) + '</button>';
      }
      packsHtml = '<div class="calev-packs"><span class="calev-packs-lbl">준비물 ' + pDoneCnt + '/' + prepArr.length + ' 챙김</span>' + pChips.join('') + packMore + '</div>';
    }
    var book = calMinusMonth(ev.date), bn = calDiffDays(book);
    var bcls = bn < 0 ? ' is-done' : (bn === 0 ? ' is-today' : '');
    var btx = bn > 0 ? ('예매 오픈 D-' + bn) : (bn === 0 ? '오늘 예매 오픈' : '예매 오픈 지남');
    var isRail = ev.mode === 'ktx' || ev.mode === 'srt';
    var extraHtml =
      '<details class="calev-more">' +
        '<summary>더 보기</summary>' +
        '<div class="calev-more-body">' +
          '<button type="button" class="calev-ics" data-calics="' + id + '">' +
            '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 9.5h17" stroke="currentColor" stroke-width="1.8"/><path d="M8 3.6v3M16 3.6v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12 12.4v4.2M10.2 14.8 12 16.6l1.8-1.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '<span>폰 캘린더에 추가</span>' +
          '</button>' +
          (isRail ? ('<button type="button" class="calev-alarm" data-calalarm="' + id + '">예매 알람 06:50</button>') : '') +
        '</div>' +
      '</details>';
    var simpleMeta = [modeTxt, calNum(ev.people) ? (ev.people + '명 ' + (ev.round ? '왕복' : '편도')) : '', grandTotal > 0 ? ('총 ' + comma(grandTotal) + '원') : ''].filter(Boolean).join(' · ') || (route || '저장한 일정');
    var actsHtml = '<div class="calev-acts">' +
        '<button type="button" data-calnbread="' + escHtml(ev.date) + '">N빵 정산</button>' +
        '<button type="button" data-caledit="' + id + '">수정</button>' +
        '<button type="button" class="is-del" data-caldel="' + id + '">삭제</button>' +
      '</div>';
    if (compact) {
      return '<li class="calev' + (dn === 0 ? ' is-today' : '') + '">' +
        '<div class="calev-top">' +
          '<span class="calev-date">' + escHtml(calMonthDayText(ev.date)) + '<br>' + calDtext(dn) + '</span>' +
          '<div class="calev-main"><b>' + escHtml(title) + '</b><span>' + escHtml(simpleMeta) + '</span></div>' +
        '</div>' +
        actsHtml +
      '</li>';
    }
    return '<li class="calev' + (dn === 0 ? ' is-today' : '') + '">' +
      '<div class="calev-top">' +
        '<span class="calev-date">' + escHtml(calMonthDayText(ev.date)) + '<br>' + calDtext(dn) + '</span>' +
        '<div class="calev-main">' +
          '<b>' + escHtml(title) + '</b>' +
          '<span class="calev-meta">' + escHtml(meta) + '</span>' +
        '</div>' +
      '</div>' +
      totalBig +
      (fuelTollTxt && !partsInTotal ? ('<div class="calev-parts">' + escHtml(fuelTollTxt) + '</div>') : '') +
      (ledgerTxt && !hideLedgerLine ? ('<div class="calev-ledger">' + escHtml(ledgerTxt) + '</div>') : '') +
      packsHtml +
      (isRail ? ('<div class="calev-book' + bcls + '"><span>' + escHtml(btx) + '</span><em>' + escHtml(calDateText(book) + ' 오전 7시') + '</em></div>') : '') +
      actsHtml +
      extraHtml +
    '</li>';
  }
  function calRenderDay() {
    var ds = CAL.sel || calTodayStr();
    var p = calParse(ds);
    if (!p) { return; }
    setTxt('calDayTitle', calDateText(ds, true));
    var dn = calDiffDays(ds);
    setTxt('calDayDday', dn === 0 ? '오늘' : calDtext(dn));
    var hol = calHolOf(ds);
    var holEl = $('calHolName');
    if (holEl) {
      holEl.hidden = !hol;
      holEl.textContent = hol ? hol[0] + ' · 공휴일' : '';
    }
    var dTot = ledgerDayTotals(ledgerLoadAll(), ds), sumEl = $('calDaySum');
    if (sumEl) {
      if (dTot.out > 0 || dTot.inc > 0) {
        var sums = [];
        if (dTot.out > 0) {
          sums.push('지출 <b>' + escHtml(comma(dTot.out) + '원') + '</b>' +
            (dTot.gross > dTot.out ? (' <span class="cal-dayg">N빵 내 몫 · 총 ' + escHtml(comma(dTot.gross) + '원') + '</span>') : ''));
        }
        if (dTot.inc > 0) { sums.push('수입 <b class="is-in">' + escHtml(comma(dTot.inc) + '원') + '</b>'); }
        sumEl.innerHTML = sums.join(' · ');
        sumEl.hidden = false;
      } else {
        sumEl.innerHTML = '';
        sumEl.hidden = true;
      }
    }
    var list = $('calDayList');
    var arr = calLoad(), html = [], i;
    for (i = 0; i < arr.length; i++) {
      if (arr[i].date === ds) { html.push(calCardHtml(arr[i], false, true)); }
    }
    if (list) { list.innerHTML = html.join(''); }
    /* 그 날 가계부에 적은 항목도 이 카드에 그대로 — 줄을 누르면 아래 가계부 목록과 같은 키패드 수정 시트가 열린다 */
    var lday = ledgerGetDay(ds), lItems = (lday && Array.isArray(lday.items)) ? lday.items : [];
    var lgEl = $('calDayLedger'), lgList = $('calDayLgList');
    if (lgEl && lgList) {
      if (lItems.length) {
        var lgs = nbStateOf(ds), lHtml = [], li, ln = 0;
        for (li = 0; li < lItems.length; li++) {
          var low = lItems[li];
          if (!low) { continue; }
          ln++;
          var lAmt = Math.max(0, Math.round(Number(low.amount) || 0));
          var lIn = ledgerTypeOf(low) === 'income';
          var lChk = low.checked !== false;
          var lMine = lIn ? lAmt : nbMineWith(lgs, 'lg:' + low.id, lAmt, null);
          var lName = String(low.name || '').replace(/^\s+|\s+$/g, '');
          var lCat = String(low.cat || '').replace(/^\s+|\s+$/g, '');
          var lTags = [];
          if (lCat && lCat !== lName) { lTags.push('<span class="cal-lgi-chip' + (lIn ? ' is-in' : '') + '">' + escHtml(lCat) + '</span>'); }
          if (!lIn && low.pay) { lTags.push('<span class="cal-lgi-pay">' + escHtml(low.pay) + '</span>'); }
          if (lChk && !lIn && lMine < lAmt) { lTags.push('<span class="cal-lgi-chip is-nb">N빵 ' + lgs.ppl + '명</span>'); }
          if (!lChk) { lTags.push('<span class="cal-lgi-chip">합계 제외</span>'); }
          lHtml.push('<li class="cal-lgi' + (lChk ? '' : ' is-off') + '">' +
            '<button type="button" class="cal-lgi-btn" data-ledgeredit="' + escHtml(low.id) + '" aria-label="' +
              escHtml((lName || lCat || (lIn ? '수입' : '지출')) + ' ' + comma(lAmt) + '원 고치기') + '">' +
              '<span class="cal-lgi-main"><span class="cal-lgi-name">' + escHtml(lName || lCat || (lIn ? '수입' : '지출')) + '</span>' +
              (lTags.length ? ('<span class="cal-lgi-tags">' + lTags.join('') + '</span>') : '') + '</span>' +
              '<em' + (lIn ? ' class="is-in"' : '') + '>' + escHtml((lIn ? '+' : '') + comma(lAmt) + '원') + '</em>' +
              '<svg class="cal-lgi-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.5 6.5l5.5 5.5-5.5 5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '</button></li>');
        }
        lgList.innerHTML = lHtml.join('');
        setTxt('calDayLgCount', ln + '건');
        lgEl.hidden = false;
      } else {
        lgList.innerHTML = '';
        setTxt('calDayLgCount', '');
        lgEl.hidden = true;
      }
    }
    var em = $('calDayEmpty');
    if (em) {
      var hasLg = lItems.length > 0;
      em.hidden = html.length > 0;
      em.textContent = hasLg ? '일정은 아직 없어요.' : '이 날 담긴 일정이 없어요.';
      em.classList.toggle('is-note', hasLg);
    }
  }
  function calRenderUpcoming() {
    var list = $('calUpList');
    if (!list) { return; } /* 캘린더 탭의 '다가오는 일정' 카드를 빼도 다른 화면 호출이 깨지지 않게 */
    var arr = calLoad().slice(), today = calTodayStr(), html = [], i;
    arr.sort(function (a, b) {
      if (a.date !== b.date) { return a.date < b.date ? -1 : 1; }
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    for (i = 0; i < arr.length; i++) {
      if (arr[i].date >= today) { html.push(calCardHtml(arr[i], true)); }
    }
    if (list) { list.innerHTML = html.join(''); }
    var em = $('calUpEmpty');
    if (em) { em.hidden = html.length > 0; }
    var c = $('calUpCount');
    if (c) { c.textContent = html.length ? (html.length + '개') : ''; }
  }

  /* ---------- 이번 달 예정 이동비·가계부 합계 ----------
     예정 이동비는 일정에 잡힌 이동비만 센다. 그날 가계부에 적은 지출(회식·카페 등)은
     여기 섞지 않고, 달력 위 가계부 요약(수입·지출·잔액)과 예산 합계에만 들어간다. */
  function calMonthStat(y, m) {
    var arr = calLoad(), pre = y + '-' + calPad(m) + '-';
    var n = 0, total = 0, perTotal = 0, perN = 0, i;
    for (i = 0; i < arr.length; i++) {
      if (arr[i].date.indexOf(pre) !== 0) { continue; }
      n++;
      if (calNum(arr[i].cost)) { total += Number(arr[i].cost); }
      if (calNum(arr[i].cost) && calNum(arr[i].people) && arr[i].people >= 2) {
        perTotal += Number(arr[i].cost) / Number(arr[i].people);
        perN++;
      }
    }
    /* 가계부 지출은 따로만 세어 둔다 (예정 이동비 합계에는 넣지 않는다) */
    var lAll = ledgerLoadAll(), lk, lTotal = 0, lDays = 0;
    for (lk in lAll) {
      if (Object.prototype.hasOwnProperty.call(lAll, lk) && lk.indexOf(pre) === 0) {
        var ld = lAll[lk], li, lsum = 0;
        if (ld && ld.items) {
          for (li = 0; li < ld.items.length; li++) {
            if (ledgerTypeOf(ld.items[li]) === 'income') { continue; }
            if (ld.items[li].checked !== false) { lsum += Math.max(0, Number(ld.items[li].amount) || 0); }
          }
        }
        if (lsum > 0) { lTotal += lsum; lDays++; }
      }
    }
    return { n: n, total: total, perTotal: perTotal, perN: perN, ledgerTotal: lTotal, ledgerDays: lDays };
  }
  function calRenderMonthSum() {
    var el = $('calMonthSum');
    if (!el) { return; }
    var st = calMonthStat(CAL.y, CAL.m);
    if (!st.n) { el.hidden = true; el.innerHTML = ''; return; }
    var html = CAL.m + '월 예정 이동비 <b>총 ' + escHtml(manText1(st.total)) + '</b>';
    html += '<em>' + st.n + '건</em>';
    if (st.perN && st.total > 0) {
      html += '<em>1인당 ' + escHtml(manText1(st.perTotal)) + '</em>';
    }
    el.innerHTML = html;
    el.hidden = false;
  }

  /* ---------- 폰 캘린더(.ics) 내보내기 ---------- */
  function icsEsc(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }
  function icsFold(line) {
    var out = [], s = String(line), i;
    for (i = 0; i < s.length; i += 74) { out.push((i ? ' ' : '') + s.slice(i, i + 74)); }
    return out.join('\r\n');
  }
  function icsDate(ds) { return String(ds || '').replace(/-/g, ''); }
  function icsNextDay(ds) {
    var p = calParse(ds);
    if (!p) { return icsDate(ds); }
    var d = new Date(p.y, p.m - 1, p.d + 1);
    return '' + d.getFullYear() + calPad(d.getMonth() + 1) + calPad(d.getDate());
  }
  function icsStamp() {
    var n = new Date();
    return n.getUTCFullYear() + calPad(n.getUTCMonth() + 1) + calPad(n.getUTCDate()) + 'T' +
      calPad(n.getUTCHours()) + calPad(n.getUTCMinutes()) + calPad(n.getUTCSeconds()) + 'Z';
  }
  function calIcsText(ev) {
    if (!ev || !calParse(ev.date)) { return ''; }
    var p = calParse(ev.date);
    var route = (ev.from && ev.to) ? (ev.from.name + ' → ' + ev.to.name) : '';
    var title = ev.title || route || '여행 일정';
    var meta = calMetaText({ mode: ev.mode, people: ev.people, round: ev.round, km: ev.km, cost: ev.cost });
    var where = ev.to && ev.to.name ? ev.to.name : '';
    var book = calMinusMonth(ev.date);
    var url = (typeof location !== 'undefined') ? location.href.split('#')[0] : '';
    var desc = [route, meta].filter(Boolean).join(' · ');
    /* 그 날짜에 담아 둔 준비물도 일정 설명에 함께 */
    var packItems = packFor(ev.date);
    if (packItems.length) {
      desc += (desc ? '\n' : '') + '준비물: ' + packItems.map(function (it) { return it.text; }).join(', ');
    }
    if (url) { desc += (desc ? '\n' : '') + '뭐타 비교: ' + url; }
    var L = [];
    L.push('BEGIN:VCALENDAR');
    L.push('VERSION:2.0');
    L.push('PRODID:-//뭐타//Mowta Trip//KO');
    L.push('CALSCALE:GREGORIAN');
    L.push('METHOD:PUBLISH');
    L.push('X-WR-CALNAME:뭐타 여행 일정');
    L.push('BEGIN:VTIMEZONE');
    L.push('TZID:Asia/Seoul');
    L.push('BEGIN:STANDARD');
    L.push('DTSTART:19700101T000000');
    L.push('TZOFFSETFROM:+0900');
    L.push('TZOFFSETTO:+0900');
    L.push('TZNAME:KST');
    L.push('END:STANDARD');
    L.push('END:VTIMEZONE');
    /* 1) 여행 당일 (종일) */
    L.push('BEGIN:VEVENT');
    L.push('UID:' + icsEsc(String(ev.id)) + '-trip@mowta');
    L.push('DTSTAMP:' + icsStamp());
    L.push('DTSTART;VALUE=DATE:' + icsDate(ev.date));
    L.push('DTEND;VALUE=DATE:' + icsNextDay(ev.date));
    L.push('SUMMARY:' + icsFold(icsEsc(title)));
    if (desc) { L.push('DESCRIPTION:' + icsFold(icsEsc(desc))); }
    if (where) { L.push('LOCATION:' + icsEsc(where)); }
    L.push('TRANSP:OPAQUE');
    L.push('END:VEVENT');
    /* 2) KTX·SRT 예매 오픈 (오전 7시 알림) */
    if (book) {
      var bp = calParse(book);
      L.push('BEGIN:VEVENT');
      L.push('UID:' + icsEsc(String(ev.id)) + '-book@mowta');
      L.push('DTSTAMP:' + icsStamp());
      L.push('DTSTART;TZID=Asia/Seoul:' + icsDate(book) + 'T070000');
      L.push('DTEND;TZID=Asia/Seoul:' + icsDate(book) + 'T073000');
      L.push('SUMMARY:' + icsFold(icsEsc('KTX·SRT 예매 오픈 — ' + (route || title))));
      L.push('DESCRIPTION:' + icsFold(icsEsc('출발 ' + (bp ? bp.m + '월 ' + bp.d + '일' : ev.date) + ' 1개월 전 오전 7시 예매 오픈' + (meta ? ' · ' + meta : ''))));
      L.push('BEGIN:VALARM');
      L.push('TRIGGER:-PT0M');
      L.push('ACTION:DISPLAY');
      L.push('DESCRIPTION:' + icsFold(icsEsc('KTX·SRT 예매 오픈 — ' + (route || title))));
      L.push('END:VALARM');
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }
  function calIcsDownload(id) {
    var ev = calFind(id);
    var text = calIcsText(ev);
    if (!text) { toast('일정을 찾지 못했어요'); return false; }
    var name = ('뭐타-' + (ev.title || ev.date)).replace(/[\\/:*?"<>|]/g, '').slice(0, 40) + '.ics';
    try {
      var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (typeof setTimeout === 'function') { setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 4000); }
      toast('폰 캘린더에 추가할 .ics 파일을 만들었어요');
      return true;
    } catch (e) {
      toast('이 브라우저에서는 파일을 만들지 못했어요');
      return false;
    }
  }
  function calAlarmIcsText(ev) {
    if (!ev || !calParse(ev.date)) { return ''; }
    var book = calMinusMonth(ev.date);
    if (!book) { return ''; }
    var route = (ev.from && ev.to) ? (ev.from.name + ' → ' + ev.to.name) : '';
    var title = ev.title || route || '열차 예매';
    var bp = calParse(book);
    var L = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//뭐타//Mowta Alarm//KO',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VTIMEZONE',
      'TZID:Asia/Seoul',
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0900',
      'TZOFFSETTO:+0900',
      'TZNAME:KST',
      'END:STANDARD',
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      'UID:' + icsEsc(String(ev.id)) + '-alarm0650@mowta',
      'DTSTAMP:' + icsStamp(),
      'DTSTART;TZID=Asia/Seoul:' + icsDate(book) + 'T065000',
      'DTEND;TZID=Asia/Seoul:' + icsDate(book) + 'T070500',
      'SUMMARY:' + icsFold(icsEsc('[예매 10분 전] ' + title)),
      'DESCRIPTION:' + icsFold(icsEsc('오전 7시 예매 오픈 10분 전 알림 (' + (bp ? bp.m + '월 ' + bp.d + '일' : book) + ')')),
      'BEGIN:VALARM',
      'TRIGGER:-PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + icsFold(icsEsc('[예매 10분 전] ' + title)),
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ];
    return L.join('\r\n') + '\r\n';
  }
  function calAlarmDownload(id) {
    var ev = calFind(id);
    var text = calAlarmIcsText(ev);
    if (!text) { toast('예매 알림을 만들지 못했어요'); return false; }
    var name = ('뭐타-예매알람-' + (ev.title || ev.date)).replace(/[\\/:*?"<>|]/g, '').slice(0, 40) + '.ics';
    try {
      var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      if (typeof setTimeout === 'function') { setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 4000); }
      toast('예매 오픈 10분 전(06:50) 알람 파일을 만들었어요');
      return true;
    } catch (e) {
      toast('이 브라우저에서는 파일을 만들지 못했어요');
      return false;
    }
  }
  function calUpdateBudget(id, field, val) {
    if (field !== 'stay' && field !== 'food' && field !== 'extra') { return; }
    var arr = calLoad(), target = null, i;
    for (i = 0; i < arr.length; i++) {
      if (String(arr[i].id) === String(id)) {
        if (!arr[i].budget || typeof arr[i].budget !== 'object') { arr[i].budget = {}; }
        arr[i].budget[field] = Math.max(0, Math.round(Number(val) || 0));
        target = arr[i];
      }
    }
    if (!target) { return; }
    calPersist(arr);
    var bg = calBudgetOf(target);
    var wraps = document.querySelectorAll('[data-calbwrap="' + String(id).replace(/"/g, '') + '"]');
    for (i = 0; i < wraps.length; i++) {
      var tx = wraps[i].querySelector('.calev-budget-tx');
      if (tx) {
        tx.innerHTML = bg.extraSum > 0
          ? ('총 예산 <b>' + escHtml(manText1(bg.total)) + '</b>' + (bg.people >= 2 ? ' · 1인 ' + escHtml(manText1(bg.per)) : ''))
          : '숙소·식비 더 적기';
      }
      var sum = wraps[i].querySelector('.calev-budget-sum strong');
      if (sum) {
        sum.textContent = manText1(bg.total) + (bg.people >= 2 ? ' (1인 ' + manText1(bg.per) + ')' : '');
      }
    }
  }
  function calShareSummaryText(ev) {
    if (!ev) { return ''; }
    var dn = calDiffDays(ev.date);
    var route = (ev.from && ev.to) ? (ev.from.name + ' → ' + ev.to.name) : '';
    var title = ev.title || route || '여행 일정';
    var meta = calMetaText({ mode: ev.mode, people: ev.people, round: ev.round, km: ev.km, cost: ev.cost });
    var lines = ['[' + title + '] ' + calDateText(ev.date, true) + ' (' + calDtext(dn) + ')'];
    if (route && title !== route) { lines.push('구간: ' + route); }
    if (meta) { lines.push('이동: ' + meta); }
    var bg = calBudgetOf(ev);
    if (bg.extraSum > 0) {
      lines.push('총 예산: ' + manText1(bg.total) + (bg.people >= 2 ? ' (1인 ' + manText1(bg.per) + ')' : '') +
        ' [숙소 ' + manText1(bg.stay) + ' / 식비 ' + manText1(bg.food) + ' / 기타 ' + manText1(bg.extra) + ']');
    }
    var packItems = packFor(ev.date), todo = [], i;
    for (i = 0; i < packItems.length; i++) {
      if (!packItems[i].done) { todo.push(packItems[i].text); }
    }
    if (todo.length) { lines.push('남은 준비물: ' + todo.join(', ')); }
    lines.push('뭐타에서 보기: ' + (typeof location !== 'undefined' ? location.href.split('#')[0] : ''));
    return lines.join('\n');
  }
  function calShareTrip(id) {
    var ev = calFind(id);
    var text = calShareSummaryText(ev);
    if (!text) { toast('공유할 일정을 찾지 못했어요'); return; }
    mwotaShare({ title: (ev.title || '뭐타 여행 일정'), text: text, copy: text, dialogTitle: '친구에게 공유' }).then(function (r) {
      if (r.cancelled) { return; }
      if (r.method === 'clipboard') { toast(r.ok ? '일정 요약 카드를 복사했어요' : '복사하지 못했어요'); }
    });
  }

  /* ================= 절약 기록 (trip.savings.v1) =================
     사용자가 실제로 「캘린더에 담기」로 일정을 저장하거나 「친구에게 공유」한 이동만 남긴다.
     한 줄에 그 이동의 비교 결과를 그대로 적는다 — 날짜·출발·도착·고른 수단·고른 금액·
     최저가·비교 최고가(내 차·택시·항공 등)와 그 차액. 금액은 앱이 그 자리에서 계산한 값만 쓴다.
     같은 날짜·같은 출발·도착이면 줄을 새로 만들지 않고 갱신한다(중복 합산 방지).
     기존 저장 키(일정·가계부·준비물)는 읽기만 하고 건드리지 않는다. */
  var SAVINGS_KEY = 'trip.savings.v1';
  var SAVINGS_MAX = 400;   /* 최근 400건만 남긴다 */
  function savingsObj(raw) {
    try {
      var o = JSON.parse(raw || 'null');
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  }
  function savingsLoad() {
    try { return savingsObj(storeGet(SAVINGS_KEY)); } catch (e) { return {}; }
  }
  function savingsSave(map) {
    try { storeSet(SAVINGS_KEY, JSON.stringify(map)); return true; } catch (e) { return false; }
  }
  function savingsKeyOf(ds, from, to) {
    return String(ds || '') + '|' + String(from || '') + '|' + String(to || '');
  }
  /* 비교 결과(options) → {k,n,c} 목록. 금액이 없거나 0원인 수단은 뺀다 */
  function savingsOptionList(list) {
    var out = [], i, o, c;
    if (!list || !list.length) { return out; }
    for (i = 0; i < list.length; i++) {
      o = list[i];
      if (!o) { continue; }
      c = Math.round(Number(o.cost !== undefined ? o.cost : o.c));
      if (!isFinite(c) || c <= 0) { continue; }
      out.push({
        k: String(o.key !== undefined ? o.key : (o.k || '')),
        n: String(o.name !== undefined ? o.name : (o.n || '')),
        c: c
      });
    }
    return out;
  }
  function savingsOptionListFromMap(map) {
    var arr = [], k;
    if (!map || typeof map !== 'object') { return arr; }
    for (k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)) { arr.push(map[k]); }
    }
    return savingsOptionList(arr);
  }
  function savingsRecord(d) {
    try {
      var r = d || {};
      var ds = String(r.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) { return false; }
      var from = String(r.from || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 60);
      var to = String(r.to || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 60);
      if (!from || !to) { return false; }
      var opts = savingsOptionList(r.options);
      if (opts.length < 2) { return false; }
      var chosen = Math.round(Number(r.chosen));
      if (!isFinite(chosen) || chosen <= 0) { return false; }
      /* 비교는 같은 조건에서 실제로 고를 만한 수단끼리 한다 — 택시는 문 앞까지 가는 프리미엄 수단이라
         다른 대안이 있으면 최고가 비교에서 뺀다(넣으면 모든 이동이 수십만 원 절약으로 보인다). */
      var cmp = [], i;
      for (i = 0; i < opts.length; i++) { if (opts[i].k !== 'taxi') { cmp.push(opts[i]); } }
      if (cmp.length < 2) { cmp = opts; }
      var lowest = cmp[0], highest = cmp[0];
      for (i = 1; i < cmp.length; i++) {
        if (cmp[i].c < lowest.c) { lowest = cmp[i]; }
        if (cmp[i].c > highest.c) { highest = cmp[i]; }
      }
      var mode = String(r.mode || ''), modeName = String(r.modeName || '');
      for (i = 0; i < opts.length; i++) {
        if (opts[i].k === mode) { if (!modeName) { modeName = opts[i].n; } }
      }
      var map = savingsLoad(), key = savingsKeyOf(ds, from, to);
      map[key] = {
        date: ds, from: from, to: to,
        mode: mode, modeName: modeName,
        people: Math.max(1, Math.round(Number(r.people) || 1)),
        round: !!r.round,
        km: Math.max(0, Math.round(Number(r.km) || 0)),
        chosen: chosen, lowest: lowest.c, highest: highest.c,
        lowName: lowest.n, highName: highest.n,
        save: Math.max(0, highest.c - chosen),
        updated: Date.now()
      };
      var keys = Object.keys(map);
      if (keys.length > SAVINGS_MAX) {
        keys.sort(function (a, b) { return (map[a].updated || 0) - (map[b].updated || 0); });
        for (i = 0; i < keys.length - SAVINGS_MAX; i++) { delete map[keys[i]]; }
      }
      if (savingsSave(map)) { savingsRender(); }
      return true;
    } catch (e) { return false; }
  }
  function savingsStats() {
    var map = savingsLoad(), k, e, s = { n: 0, save: 0, high: 0, chosen: 0, low: 0, km: 0, rate: 0, last: '' };
    for (k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) { continue; }
      e = map[k];
      if (!e || typeof e !== 'object') { continue; }
      s.n++;
      s.save += Math.max(0, Math.round(Number(e.save) || 0));
      s.high += Math.max(0, Math.round(Number(e.highest) || 0));
      s.chosen += Math.max(0, Math.round(Number(e.chosen) || 0));
      s.low += Math.max(0, Math.round(Number(e.lowest) || 0));
      s.km += Math.max(0, Math.round(Number(e.km) || 0));
      if (String(e.date || '') > s.last) { s.last = String(e.date || ''); }
    }
    s.rate = s.high > 0 ? Math.round(s.save / s.high * 100) : 0;
    return s;
  }
  /* 가계부 총지출 — 날짜별 지출 합계(가계부 항목 + 일정에서 따라온 이동비)를 모두 더한다 (읽기만) */
  function savingsSpendTotal() {
    var all = ledgerLoadAll(), seen = {}, list = [], k, i, ds, total = 0;
    for (k in all) {
      if (Object.prototype.hasOwnProperty.call(all, k) && /^\d{4}-\d{2}-\d{2}$/.test(k) && !seen[k]) { seen[k] = 1; list.push(k); }
    }
    var evs = calLoad();
    for (i = 0; i < evs.length; i++) {
      ds = evs[i] && evs[i].date;
      if (ds && /^\d{4}-\d{2}-\d{2}$/.test(ds) && !seen[ds]) { seen[ds] = 1; list.push(ds); }
    }
    for (i = 0; i < list.length; i++) {
      total += Math.max(0, ledgerDayTotals(all, list[i]).gross);
    }
    return total;
  }
  /* 내 계정 — 절약 배너 + 여행 통계 3칸 (기록이 없으면 지어내지 않고 빈 상태) */
  function savingsRender() {
    var tot = $('saveTotal');
    if (!tot) { return; }
    var st = savingsStats(), spend = 0;
    try { spend = savingsSpendTotal(); } catch (e2) { spend = 0; }
    var tEl = $('saveTrips'), sEl = $('saveSpend'), rEl = $('saveRate');
    if (st.n > 0) {
      tot.className = 'savehero-num';
      rollNum($('saveTotal'), comma(st.save) + '원');
      setTxt('saveSub', '기록된 이동 ' + st.n + '건 · 가장 비싼 대안 ' + comma(st.high) + '원 대신 골라서 아낀 금액');
    } else {
      tot.className = 'savehero-num is-empty';
      setTxt('saveTotal', '아직 기록이 없어요');
      setTxt('saveSub', '이동수단을 비교하고 캘린더에 담거나 공유하면 여기에 쌓여요.');
    }
    if (tEl) { tEl.className = st.n ? '' : 'is-empty'; rollNum(tEl, st.n ? (st.n + '회') : '기록 없음'); }
    if (sEl) { sEl.className = spend > 0 ? '' : 'is-empty'; rollNum(sEl, spend > 0 ? (comma(spend) + '원') : '기록 없음'); }
    if (rEl) { rEl.className = st.n ? '' : 'is-empty'; rEl.textContent = st.n ? (st.rate + '%') : '—'; }
  }
  /* 뭐타 탭 — 지금 비교에서 고른 수단이 가장 비싼 대안보다 얼마나 싼지 (구간이 있어야 보인다) */
  function saveBandRender() {
    var box = $('chooseSaveBand');
    if (!box) { return; }
    try {
      var f = placeOf('from'), t = placeOf('to');
      if (!f || !t) { box.hidden = true; return; }
      var trip = calcTrip(buildTripInput());
      var key = MODE.sel || trip.cheapestKey, o = null, i;
      for (i = 0; i < trip.options.length; i++) {
        if (trip.options[i].key === key) { o = trip.options[i]; break; }
      }
      var mx = savingsMaxOf(trip.options);
      var cost = o ? Math.round(Number(o.cost) || 0) : 0;
      if (!o || cost <= 0 || !mx || mx.cost <= cost) { box.hidden = true; return; }
      rollNum($('chooseSaveAmt'), comma(mx.cost - cost) + '원 아껴요');
      setTxt('chooseSaveSub', '가장 비싼 대안 ' + mx.name + ' ' + comma(mx.cost) + '원 대비');
      box.hidden = false;
    } catch (e) { box.hidden = true; }
  }
  /* 비교 최고가 대안 — 택시(프리미엄)는 다른 대안이 있으면 뺀다 */
  function savingsMaxOf(list) {
    var best = null, any = null, i, o, c;
    for (i = 0; i < (list || []).length; i++) {
      o = list[i];
      if (!o) { continue; }
      c = Math.round(Number(o.cost) || 0);
      if (!isFinite(c) || c <= 0) { continue; }
      if (!any || c > any.cost) { any = { cost: c, name: String(o.name || '') }; }
      if (o.key === 'taxi') { continue; }
      if (!best || c > best.cost) { best = { cost: c, name: String(o.name || '') }; }
    }
    return (best && best.cost > 0) ? best : any;
  }
  /* 공유 시점의 현재 비교 결과를 절약 기록에 남긴다 */
  function savingsRecordNow() {
    try {
      var trip = calcTrip(buildTripInput());
      var snap = calSnap();
      if (!snap || !snap.from || !snap.to) { return; }
      var key = snap.mode || trip.cheapestKey, nm = '', i;
      for (i = 0; i < trip.options.length; i++) {
        if (trip.options[i].key === key) { nm = trip.options[i].name; }
      }
      savingsRecord({
        date: CAL.sel || calTodayStr(), from: snap.from.name, to: snap.to.name,
        mode: key, modeName: nm, people: snap.people, round: snap.round, km: snap.km,
        chosen: snap.cost, options: trip.options
      });
    } catch (e) {}
  }
  /* 일정을 저장한 순간 — 저장한 일정의 비교 결과(시트에 계산된 수단별 금액)로 남긴다 */
  function savingsRecordEvent(ev) {
    if (!ev) { return; }
    savingsRecord({
      date: ev.date, from: ev.from && ev.from.name, to: ev.to && ev.to.name,
      mode: ev.mode, people: ev.people, round: ev.round, km: ev.km,
      chosen: ev.cost, options: savingsOptionListFromMap(CAL_SHEET_OPTS.map)
    });
  }

  /* ---------- 날짜별 가계부 + N빵 정산 ---------- */
  var LEDGER_KEY = 'trip.ledger.v1';
  var NB_STATE = { ds: '', items: [], people: 1, on: false };
  var LG_CUSTOM = '직접 입력';
  var LG_CATS = { expense: ['식비', '교통비', '여가/취미', '생활용품', '쇼핑', LG_CUSTOM], income: ['월급', '용돈', '부수입', LG_CUSTOM] };
  var LG_PAYS = ['카드', '체크카드', '현금'];
  var LG = { ds: '', type: 'expense', cat: '', pay: '', expr: '', custom: false, catName: '', open: false, undo: null, timer: 0, inlineTimer: 0, mode: 'new', editId: '', editDs: '', fresh: false };
  var CALPOP = { y: 0 };
  function ledgerLoadAll() {
    try {
      var raw = localStorage.getItem(LEDGER_KEY);
      var d = raw ? JSON.parse(raw) : {};
      return (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
    } catch (e) { return {}; }
  }
  function ledgerSaveAll(obj) {
    try { localStorage.setItem(LEDGER_KEY, JSON.stringify(obj)); return true; }
    catch (e) { return false; }
  }
  function ledgerGetDay(ds) {
    var all = ledgerLoadAll(), d = all[ds];
    if (!d || typeof d !== 'object') { return { people: 1, items: [], autoOff: {} }; }
    return {
      people: Math.max(1, Math.min(50, Math.round(Number(d.people) || 1))),
      items: Array.isArray(d.items) ? tombDrop('ledger', d.items, tombIdOf).arr : [],
      autoOff: (d.autoOff && typeof d.autoOff === 'object') ? d.autoOff : {}
    };
  }
  /* 예전 항목(type 없음)은 모두 지출로 본다 */
  function ledgerTypeOf(it) { return (it && it.type === 'income') ? 'income' : 'expense'; }
  function ledgerAutoItemsOf(arr, ds) {
    var out = [], i;
    for (i = 0; i < arr.length; i++) {
      var ev = arr[i];
      if (ev.date !== ds) { continue; }
      var label = ev.title || ((ev.from && ev.to) ? (ev.from.name + ' → ' + ev.to.name) : '일정');
      var modeTxt = (ev.mode && CAL_MODE_NAME[ev.mode]) ? CAL_MODE_NAME[ev.mode] : '';
      if (ev.mode === 'car' && ev.fuelName) { modeTxt = '내 차(' + ev.fuelName + ')'; }
      var hasFuel = calNum(ev.fuelCost) && ev.fuelCost > 0;
      var hasToll = calNum(ev.tollCost) && ev.tollCost > 0;
      var evPpl = (calNum(ev.people) && ev.people > 0) ? Math.round(ev.people) : 1;
      if (hasFuel) {
        out.push({ key: 'auto:fuel:' + ev.id, name: (ev.mode === 'ev' ? '충전비' : '기름값') + (modeTxt ? (' · ' + modeTxt) : '') + ' (' + label + ')', amount: Math.round(ev.fuelCost), evPeople: evPpl });
      }
      if (hasToll) {
        out.push({ key: 'auto:toll:' + ev.id, name: '톨비 (' + label + ')', amount: Math.round(ev.tollCost), evPeople: evPpl });
      }
      if (calNum(ev.parkCost) && ev.parkCost > 0) {
        out.push({ key: 'auto:park:' + ev.id, name: '주차비 (' + label + ')', amount: Math.round(ev.parkCost), evPeople: evPpl });
      }
      if (!hasFuel && !hasToll && calNum(ev.cost) && ev.cost > 0) {
        out.push({ key: 'auto:move:' + ev.id, name: (modeTxt || '이동비') + ' (' + label + ')', amount: Math.round(ev.cost), evPeople: evPpl });
      }
    }
    return out;
  }
  function ledgerAutoItems(ds) { return ledgerAutoItemsOf(calLoad(), ds); }
  function ledgerSetDay(ds, data) {
    var all = ledgerLoadAll();
    all[ds] = data;
    ledgerSaveAll(all);
  }
  /* 한 날의 지출·수입 합계 (체크된 항목만, 일정에서 따라온 이동비 포함)
     out은 N빵 정산한 항목의 내 몫, gross는 총액, inc는 수입 */
  function ledgerDayTotals(all, ds) {
    var d = (all && all[ds] && typeof all[ds] === 'object') ? all[ds] : null;
    var autoOff = (d && d.autoOff && typeof d.autoOff === 'object') ? d.autoOff : {};
    var bo = budgetLoad(), st = nbStateOf(ds, bo);
    var out = 0, gross = 0, inc = 0, i, autos = ledgerAutoItemsOf(calLoad(), ds);
    for (i = 0; i < autos.length; i++) {
      if (!autoOff[autos[i].key]) {
        var aa = Math.max(0, Math.round(Number(autos[i].amount) || 0));
        gross += aa;
        out += nbMineWith(st, autos[i].key, aa, autos[i].evPeople);
      }
    }
    if (d && Array.isArray(d.items)) {
      for (i = 0; i < d.items.length; i++) {
        var it = d.items[i];
        if (!it || it.checked === false) { continue; }
        var amt = Math.max(0, Math.round(Number(it.amount) || 0));
        if (!amt) { continue; }
        if (ledgerTypeOf(it) === 'income') { inc += amt; }
        else { gross += amt; out += nbMineWith(st, 'lg:' + it.id, amt, null); }
      }
    }
    return { out: out, gross: gross, inc: inc, total: out + inc };
  }
  /* 달력 한 달치 — { 'YYYY-MM-DD': {out, inc} } */
  function ledgerMonthMap(y, m) {
    var all = ledgerLoadAll(), bo = budgetLoad(), pre = y + '-' + calPad(m) + '-';
    var map = {}, k, i;
    for (k in all) {
      if (!Object.prototype.hasOwnProperty.call(all, k) || k.indexOf(pre) !== 0) { continue; }
      var d = all[k];
      if (!d || !Array.isArray(d.items)) { continue; }
      var st = nbStateOf(k, bo);
      for (i = 0; i < d.items.length; i++) {
        var it = d.items[i];
        if (!it || it.checked === false) { continue; }
        var amt = Math.max(0, Math.round(Number(it.amount) || 0));
        if (!amt) { continue; }
        var rec = map[k] || (map[k] = { out: 0, gross: 0, inc: 0 });
        if (ledgerTypeOf(it) === 'income') { rec.inc += amt; }
        else {
          rec.gross += amt;
          rec.out += nbMineWith(st, 'lg:' + it.id, amt, null);
        }
      }
    }
    var evs = calLoad(), autoOffBy = {};
    for (i = 0; i < evs.length; i++) {
      var ds = evs[i] && evs[i].date;
      if (!ds || ds.indexOf(pre) !== 0 || autoOffBy[ds]) { continue; }
      autoOffBy[ds] = true;
      var autos = ledgerAutoItemsOf(evs, ds), st2 = nbStateOf(ds, bo);
      var dd = all[ds], off = (dd && dd.autoOff && typeof dd.autoOff === 'object') ? dd.autoOff : {};
      for (k = 0; k < autos.length; k++) {
        if (off[autos[k].key]) { continue; }
        var a2 = Math.max(0, Math.round(Number(autos[k].amount) || 0));
        if (!a2) { continue; }
        var r2 = map[ds] || (map[ds] = { out: 0, gross: 0, inc: 0 });
        r2.gross += a2;
        r2.out += nbMineWith(st2, autos[k].key, a2, autos[k].evPeople);
      }
    }
    return map;
  }
  function ledgerAddItem(name, amt, opts) {
    var o = (opts && typeof opts === 'object') ? opts : {};
    var nm = String(name || '').replace(/^\s+|\s+$/g, '');
    var n = Math.max(0, Math.round(Number(amt) || 0));
    if (!nm) { toast('이름을 입력해 주세요'); return false; }
    if (!n) { toast('금액을 입력해 주세요'); return false; }
    var ds = o.date || packDay(), d = ledgerGetDay(ds);
    d.items.push({
      id: o.id || ('lg' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36)),
      name: nm, amount: n, checked: true,
      type: (o.type === 'income') ? 'income' : 'expense',
      cat: String(o.cat || ''), pay: String(o.pay || ''), createdAt: Date.now()
    });
    ledgerSetDay(ds, d);
    ledgerRender();
    calRenderDay();
    calRenderUpcoming();
    calRenderMonthSum();
    calRenderGrid();
    calRenderSummary();
    return true;
  }
  function ledgerToggleItem(id) {
    var ds = packDay(), d = ledgerGetDay(ds), i;
    if (String(id).indexOf('auto:') === 0) {
      d.autoOff[id] = !d.autoOff[id];
    } else {
      for (i = 0; i < d.items.length; i++) {
        if (String(d.items[i].id) === String(id)) { d.items[i].checked = (d.items[i].checked === false); break; }
      }
    }
    ledgerSetDay(ds, d);
    ledgerRender();
    calRenderDay();
    calRenderUpcoming();
    calRenderMonthSum();
    calRenderGrid();
    calRenderSummary();
  }
  function ledgerDelItem(id) {
    var ds = packDay(), d = ledgerGetDay(ds), out = [], i;
    for (i = 0; i < d.items.length; i++) {
      if (String(d.items[i].id) !== String(id)) { out.push(d.items[i]); }
    }
    d.items = out;
    tombAdd('ledger', id);
    ledgerSetDay(ds, d);
    ledgerRender();
    calRenderDay();
    calRenderUpcoming();
    calRenderMonthSum();
    calRenderGrid();
    calRenderSummary();
  }
  function ledgerRender() {
    var list = $('ledgerList'), ds = packDay(), d = ledgerGetDay(ds);
    if (!list) { return; }
    var badge = $('ledgerDateBadge');
    if (badge) { badge.textContent = calDateText(ds, true); }
    var autos = ledgerAutoItems(ds);
    var html = [], i, tout = 0, tinc = 0, tgross = 0;
    var st = nbStateOf(ds);
    for (i = 0; i < autos.length; i++) {
      var au = autos[i], achk = !d.autoOff[au.key];
      var aMine = nbMineWith(st, au.key, au.amount, au.evPeople);
      if (achk) { tout += aMine; tgross += au.amount; }
      html.push('<li class="' + (achk ? '' : 'is-off') + '">' +
        '<label><input type="checkbox" data-ledgerchk="' + escHtml(au.key) + '"' + (achk ? ' checked' : '') + '>' +
        '<span class="lg-i-main"><span class="lg-i-name">' + escHtml(au.name) + '</span>' +
        '<span class="lg-i-tags"><span class="lg-i-chip">일정</span><span class="lg-i-pay">이동비</span>' + (achk && aMine < au.amount ? '<span class="lg-i-chip is-nb">N빵 ' + st.ppl + '명</span>' : '') + '</span></span></label>' +
        '<em>' + escHtml(comma(au.amount) + '원') + (achk && aMine < au.amount ? ('<small>내 몫 ' + escHtml(comma(aMine) + '원') + '</small>') : '') + '</em>' +
        '</li>');
    }
    for (i = 0; i < d.items.length; i++) {
      var it = d.items[i], chk = it.checked !== false, amt = Math.max(0, Math.round(Number(it.amount) || 0));
      var isIn = ledgerTypeOf(it) === 'income';
      var iMine = isIn ? amt : nbMineWith(st, 'lg:' + it.id, amt, null);
      if (chk) { if (isIn) { tinc += amt; } else { tout += iMine; tgross += amt; } }
      var meta = [];
      if (it.cat) { meta.push('<span class="lg-i-chip' + (isIn ? ' is-in' : '') + '">' + escHtml(it.cat) + '</span>'); }
      if (it.pay) { meta.push('<span class="lg-i-pay">' + escHtml(it.pay) + '</span>'); }
      if (chk && !isIn && iMine < amt) { meta.push('<span class="lg-i-chip is-nb">N빵 ' + st.ppl + '명</span>'); }
      html.push('<li class="lg-item' + (chk ? '' : ' is-off') + '">' +
        '<label class="lg-chk"><input type="checkbox" data-ledgerchk="' + escHtml(it.id) + '"' + (chk ? ' checked' : '') +
          ' aria-label="' + escHtml(it.name) + ' 합계에 넣기"></label>' +
        '<button type="button" class="lg-i-btn" data-ledgeredit="' + escHtml(it.id) + '" aria-label="' + escHtml(it.name) + ' 고치기">' +
        '<span class="lg-i-main"><span class="lg-i-name">' + escHtml(it.name) + '</span>' +
        (meta.length ? ('<span class="lg-i-tags">' + meta.join('') + '</span>') : '') + '</span>' +
        '<em' + (isIn ? ' class="is-in"' : '') + '>' + escHtml((isIn ? '+' : '') + comma(amt) + '원') +
          (chk && !isIn && iMine < amt ? ('<small>내 몫 ' + escHtml(comma(iMine) + '원') + '</small>') : '') + '</em>' +
        '</button>' +
        '<button type="button" class="pack-del" data-ledgerdel="' + escHtml(it.id) + '" aria-label="' + escHtml(it.name) + ' 지우기">×</button>' +
        '</li>');
    }
    list.innerHTML = html.join('');
    var em = $('ledgerEmpty');
    if (em) { em.hidden = (autos.length + d.items.length) > 0; }
    var hint = $('ledgerHint');
    if (hint) { hint.hidden = d.items.length <= 0; }
    setTxt('ledgerTotal', comma(tout) + '원');
    var grossEl = $('ledgerGross');
    if (grossEl) {
      grossEl.hidden = !(tgross > tout);
      grossEl.textContent = '· 총 ' + comma(tgross) + '원';
    }
    var inEl = $('ledgerInSum');
    if (inEl) {
      inEl.textContent = '· 수입 ' + comma(tinc) + '원';
      inEl.hidden = tinc <= 0;
    }
  }

  /* ---------- 가계부 숫자 키패드 시트 ---------- */
  function lgAmtText(n) {
    n = Math.round(Number(n) || 0);
    if (n >= 100000000) { return (Math.round(n / 10000000) / 10) + '억'; }
    if (n >= 1000000) { return Math.round(n / 10000) + '만'; }
    return comma(n);
  }
  function lgTokens(expr) {
    var s = String(expr || ''), out = [], cur = '', i, ch;
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i);
      if (ch >= '0' && ch <= '9') { cur += ch; }
      else if (ch === '+' || ch === '-' || ch === '×' || ch === '÷') {
        if (cur) { out.push(Number(cur)); cur = ''; }
        out.push(ch);
      }
    }
    if (cur) { out.push(Number(cur)); }
    return out;
  }
  function lgEval(expr) {
    var t = lgTokens(expr), i;
    while (t.length && typeof t[0] === 'string') { t.shift(); }
    if (!t.length) { return 0; }
    var s1 = [], v;
    for (i = 0; i < t.length; i++) {
      v = t[i];
      if (v === '×' || v === '÷') {
        var a = s1.length ? s1.pop() : 0;
        var b = (typeof t[i + 1] === 'number') ? t[i + 1] : 0;
        if (typeof t[i + 1] === 'number') { i++; }
        if (typeof a !== 'number') { a = 0; }
        s1.push(v === '×' ? a * b : (b ? a / b : 0));
      } else { s1.push(v); }
    }
    var total = (typeof s1[0] === 'number') ? s1[0] : 0;
    for (i = 1; i < s1.length - 1; i += 2) {
      var op = s1[i], val = (typeof s1[i + 1] === 'number') ? s1[i + 1] : 0;
      if (op === '+') { total += val; } else if (op === '-') { total -= val; }
    }
    return Math.round(total);
  }
  function lgExprText(expr) {
    var t = lgTokens(expr), out = [], i;
    for (i = 0; i < t.length; i++) { out.push(typeof t[i] === 'number' ? comma(t[i]) : t[i]); }
    return out.join(' ');
  }
  function lgUpdateAmount() {
    var total = lgEval(LG.expr), hasOp = /[+\-×÷]/.test(LG.expr);
    var editing = (LG.mode === 'edit');
    var numEl = $('lgAmtNum'), boxEl = $('lgAmt'), exprEl = $('lgExpr'), saveEl = $('lgSave');
    if (numEl) { numEl.textContent = comma(Math.max(0, total)); }
    if (boxEl) { boxEl.className = 'lg-amt' + (total <= 0 ? ' is-zero' : '') + (LG.type === 'income' ? ' is-in' : ''); }
    if (exprEl) {
      if (hasOp) { exprEl.textContent = lgExprText(LG.expr) + (total > 0 ? (' = ' + comma(total) + '원') : ''); }
      else if (editing) { exprEl.textContent = LG.fresh ? '수정 중 · 숫자를 누르면 새로 입력돼요' : '수정 중'; }
      else { exprEl.textContent = ''; }
    }
    if (saveEl) {
      saveEl.disabled = total <= 0;
      saveEl.textContent = total > 0
        ? ('= ' + comma(total) + '원 ' + (editing ? '수정' : '저장'))
        : '금액을 입력하세요';
    }
  }
  function lgKeyPress(k) {
    if (k === 'del') {
      LG.fresh = false;
      LG.expr = LG.expr.slice(0, -1);
    } else if (k === '+' || k === '-' || k === '×' || k === '÷') {
      if (!LG.expr) { return; }
      LG.fresh = false;
      var last = LG.expr.slice(-1);
      if ('+-×÷'.indexOf(last) >= 0) { LG.expr = LG.expr.slice(0, -1) + k; }
      else { LG.expr += k; }
    } else {
      /* 수정 모드에서 처음 누른 숫자는 기존 금액을 지우고 새로 시작한다 */
      if (LG.fresh) { LG.expr = ''; LG.fresh = false; }
      var digits = LG.expr.replace(/[^0-9]/g, '');
      if (digits.length >= 12) { return; }
      var seg = LG.expr.split(/[+\-×÷]/).pop();
      if (seg === '0' && k !== '0' && k !== '00') { LG.expr = LG.expr.slice(0, -1) + k; }
      else if (seg === '0' && (k === '0' || k === '00')) { /* 0은 그대로 */ }
      else { LG.expr += k; }
    }
    lgUpdateAmount();
  }
  function lgSyncDate() {
    var b = $('lgDate');
    var p = calParse(LG.ds);
    if (b) { b.textContent = p ? (p.m + '.' + p.d) : LG.ds; }
    var din = $('lgDateInput');
    if (din && din.value !== LG.ds) { din.value = LG.ds; }
  }
  /* 직접 입력한 카테고리 이름 — 앞뒤 공백을 지우고 12자까지 */
  function lgCustomCat() {
    return String(LG.catName || '').replace(/^\s+|\s+$/g, '').slice(0, 12);
  }
  /* 저장에 쓸 실제 카테고리 값 (직접 입력이면 입력한 이름) */
  function lgCatValue() {
    if (LG.custom) { return lgCustomCat() || LG_CUSTOM; }
    return LG.cat || '';
  }
  function lgFocusCatName() {
    var el = $('lgCatName');
    if (!el) { return; }
    try { el.focus(); } catch (e) {}
    /* iOS에서 키보드가 올라와도 입력칸이 가려지지 않게 */
    setTimeout(function () {
      try { el.scrollIntoView({ block: 'center' }); } catch (e2) {}
    }, 280);
  }
  function lgShowCatInput() {
    LG.custom = true;
    lgRenderChips();
    lgFocusCatName();
  }
  function lgRenderChips() {
    var catBox = $('lgCat'), payBox = $('lgPay'), payLbl = $('lgPayLbl');
    var cats = LG_CATS[LG.type] || LG_CATS.expense, i, html = [];
    var customName = lgCustomCat();
    for (i = 0; i < cats.length; i++) {
      var c = cats[i], isCustom = (c === LG_CUSTOM);
      var on = isCustom ? !!LG.custom : (!LG.custom && c === LG.cat);
      var lbl = (isCustom && customName) ? customName : c;
      html.push('<button type="button" class="lg-chip' + (on ? ' is-on' : '') + (isCustom ? ' is-custom' : '') + '" data-lgcat="' + escHtml(c) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + escHtml(lbl) + '</button>');
    }
    if (catBox) { catBox.innerHTML = html.join(''); }
    var cin = $('lgCatName'), crow = $('lgCatInput');
    if (crow) { crow.hidden = !LG.custom; }
    if (cin) {
      if (document.activeElement !== cin) { cin.value = LG.catName || ''; }
      cin.placeholder = (LG.type === 'income') ? '예: 이자, 중고판매' : '예: 반려동물, 경조사';
    }
    html = [];
    for (i = 0; i < LG_PAYS.length; i++) {
      html.push('<button type="button" class="lg-chip' + (LG_PAYS[i] === LG.pay ? ' is-on' : '') + '" data-lgpay="' + escHtml(LG_PAYS[i]) + '" aria-pressed="' + (LG_PAYS[i] === LG.pay) + '">' + escHtml(LG_PAYS[i]) + '</button>');
    }
    if (payBox) { payBox.innerHTML = html.join(''); payBox.hidden = (LG.type === 'income'); }
    if (payLbl) { payLbl.hidden = (LG.type === 'income'); }
    var nm = $('lgName');
    if (nm) {
      nm.placeholder = LG.custom && customName
        ? customName
        : (LG.type === 'income' ? '월급' : '식비');
    }
  }
  function lgSyncType() {
    var box = $('lgType'), btns, i;
    if (box) {
      btns = box.querySelectorAll('[data-lgtype]');
      for (i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-lgtype') === LG.type;
        btns[i].className = on ? 'is-on' : '';
        btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    lgRenderChips();
  }
  function lgSetType(t) {
    var next = (t === 'income') ? 'income' : 'expense';
    if (next === LG.type) { return; }
    LG.type = next;
    LG.custom = false;
    LG.catName = '';
    var cats = LG_CATS[LG.type];
    if (cats.indexOf(LG.cat) < 0) { LG.cat = cats[0]; }
    lgSyncType();
    lgUpdateAmount();
  }
  function lgHideInline() {
    var el = $('lgInline');
    if (el) { el.hidden = true; }
    if (LG.inlineTimer) { clearTimeout(LG.inlineTimer); LG.inlineTimer = 0; }
  }
  function lgShowInline() {
    var el = $('lgInline');
    if (!el) { return; }
    el.hidden = false;
    if (LG.inlineTimer) { clearTimeout(LG.inlineTimer); }
    LG.inlineTimer = setTimeout(lgHideInline, 5000);
  }
  function lgHideToast() {
    var el = $('lgToast');
    if (el) { el.hidden = true; }
    if (LG.timer) { clearTimeout(LG.timer); LG.timer = 0; }
  }
  function lgToast(msg, undoable) {
    var el = $('lgToast'), m = $('lgToastMsg'), b = $('lgUndo');
    if (!el) { return; }
    if (m) { m.textContent = msg; }
    if (b) { b.hidden = !undoable; }
    el.hidden = false;
    if (LG.timer) { clearTimeout(LG.timer); }
    LG.timer = setTimeout(lgHideToast, 5200);
  }
  /* 수정 모드일 때는 하단에 삭제를, 새로 담을 때는 '+ 계속'을 보여 준다 */
  function lgSyncMode() {
    var editing = (LG.mode === 'edit');
    var del = $('lgDel'), cont = $('lgCont'), title = $('lgSheetTitle');
    if (del) { del.hidden = !editing; }
    if (cont) { cont.hidden = editing; }
    if (title) { title.textContent = editing ? '가계부 수정' : '가계부 입력'; }
  }
  /* 가계부 항목 하나를 id로 찾는다 — 날짜가 바뀌었거나 묵은 목록에서 눌렀으면 다른 날도 본다 */
  function ledgerItemFind(ds, id) {
    var sid = String(id), i, d = ledgerGetDay(ds);
    for (i = 0; i < d.items.length; i++) {
      if (String(d.items[i] && d.items[i].id) === sid) { return { ds: ds, item: d.items[i] }; }
    }
    var all = ledgerLoadAll(), k;
    for (k in all) {
      if (!Object.prototype.hasOwnProperty.call(all, k) || k === ds) { continue; }
      d = ledgerGetDay(k);
      for (i = 0; i < d.items.length; i++) {
        if (String(d.items[i] && d.items[i].id) === sid) { return { ds: k, item: d.items[i] }; }
      }
    }
    return null;
  }
  /* 가계부 저장값이 바뀌면 달력 칸·날짜 합계·월 요약·이 날 목록·내 일정 상세를 한 번에 다시 그린다 */
  function ledgerAfterChange(ds) {
    var p = calParse(ds);
    if (p) { CAL.y = p.y; CAL.m = p.m; CAL.sel = ds; }
    calRender();
    saveUiState();
    try { if (PLAN_SEL) { planLedgerRender(); planRenderList(); } } catch (e) {}
    try { if (TAB_NOW === 'paneBudget') { budgetRender(); } } catch (e2) {}
  }
  function ledgerSheetOpen(ds) {
    var sheet = $('lgSheet');
    if (!sheet) { return; }
    LG.mode = 'new'; LG.editId = ''; LG.editDs = ''; LG.fresh = false;
    LG.ds = ds || packDay() || calTodayStr();
    LG.type = 'expense';
    LG.cat = LG_CATS.expense[0];
    LG.custom = false;
    LG.catName = '';
    LG.pay = LG_PAYS[0];
    LG.expr = '';
    LG.undo = null;
    var nm = $('lgName');
    if (nm) { nm.value = ''; }
    lgSyncMode();
    lgSyncDate();
    lgSyncType();
    lgUpdateAmount();
    lgHideInline();
    sheet.hidden = false;
    LG.open = true;
    sheetHistPush('lgSheet');
  }
  /* 저장해 둔 항목을 눌렀을 때 — 같은 키패드 시트를 수정 모드로 열고 기존 값을 다 채운다 */
  function ledgerSheetEdit(ds, id) {
    var sheet = $('lgSheet');
    var hit = ledgerItemFind(ds || packDay(), id);
    if (!sheet || !hit) { toast('항목을 찾지 못했어요'); return false; }
    var it = hit.item;
    LG.mode = 'edit'; LG.editId = String(it.id); LG.editDs = hit.ds;
    LG.ds = hit.ds;
    LG.undo = null;
    LG.fresh = true;
    LG.type = ledgerTypeOf(it);
    var base = LG_CATS[LG.type] || LG_CATS.expense, cat = String(it.cat || '');
    if (cat && cat !== LG_CUSTOM && base.indexOf(cat) >= 0) { LG.custom = false; LG.cat = cat; LG.catName = ''; }
    else if (cat) { LG.custom = true; LG.cat = LG_CUSTOM; LG.catName = cat; }
    else { LG.custom = false; LG.cat = ''; LG.catName = ''; }
    var pay = String(it.pay || '');
    LG.pay = (LG.type !== 'income' && LG_PAYS.indexOf(pay) >= 0) ? pay : '';
    LG.expr = String(Math.max(0, Math.round(Number(it.amount) || 0)));
    var nm = $('lgName');
    if (nm) { nm.value = String(it.name || ''); }
    lgSyncMode();
    lgSyncDate();
    lgSyncType();
    lgUpdateAmount();
    lgHideInline();
    sheet.hidden = false;
    LG.open = true;
    sheetHistPush('lgSheet');
    return true;
  }
  function ledgerSheetClose() {
    var sheet = $('lgSheet');
    if (sheet) { sheet.hidden = true; }
    LG.open = false;
    sheetHistPop('lgSheet');
  }
  function lgSaveEntry(keepOpen) {
    var total = lgEval(LG.expr);
    if (total <= 0) {
      lgToast('금액을 입력해 주세요', false);
      return;
    }
    if (LG.custom && !lgCustomCat()) {
      lgToast('카테고리 이름을 입력해 주세요', false);
      lgShowCatInput();
      return;
    }
    var cat = lgCatValue();
    var nameEl = $('lgName');
    var name = nameEl ? String(nameEl.value || '').replace(/^\s+|\s+$/g, '') : '';
    if (!name) { name = cat || (LG.type === 'income' ? '수입' : '지출'); }
    if (LG.mode === 'edit' && LG.editId) { lgApplyEdit(name, cat, Math.round(total)); return; }
    var ds = LG.ds || packDay();
    var d = ledgerGetDay(ds);
    var item = {
      id: 'lg' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36),
      name: name.slice(0, 40), amount: Math.round(total), checked: true,
      type: LG.type, cat: cat, pay: (LG.type === 'income' ? '' : LG.pay),
      createdAt: Date.now()
    };
    d.items.push(item);
    ledgerSetDay(ds, d);
    LG.undo = { ds: ds, id: item.id };
    var p = calParse(ds);
    if (p) { CAL.y = p.y; CAL.m = p.m; CAL.sel = ds; }
    calRender();
    saveUiState();
    if (keepOpen) {
      LG.expr = '';
      if (nameEl) { nameEl.value = ''; }
      lgUpdateAmount();
      lgShowInline();
    } else {
      ledgerSheetClose();
      lgToast('저장했어요', true);
    }
  }
  /* 수정 모드 저장 — 새 항목을 더하지 않고 같은 id를 제자리에서 바꾼다.
     날짜를 바꿨으면 그 날로 옮긴다. */
  function lgApplyEdit(name, cat, amount) {
    var id = String(LG.editId), hit = ledgerItemFind(LG.editDs, id);
    if (!hit) { lgToast('항목을 찾지 못했어요', false); ledgerSheetClose(); return false; }
    var fromDs = hit.ds, toDs = LG.ds || fromDs, prev = hit.item;
    var next = {
      id: (prev.id !== undefined ? prev.id : id),
      name: String(name).slice(0, 40), amount: amount, checked: prev.checked !== false,
      type: LG.type, cat: cat, pay: (LG.type === 'income' ? '' : LG.pay),
      createdAt: prev.createdAt || Date.now(), updated: Date.now()
    };
    if (fromDs === toDs) {
      var d = ledgerGetDay(toDs), out = [], i;
      for (i = 0; i < d.items.length; i++) {
        out.push((String(d.items[i] && d.items[i].id) === id) ? next : d.items[i]);
      }
      d.items = out;
      ledgerSetDay(toDs, d);
    } else {
      var dOld = ledgerGetDay(fromDs), keep = [], j;
      for (j = 0; j < dOld.items.length; j++) {
        if (String(dOld.items[j] && dOld.items[j].id) !== id) { keep.push(dOld.items[j]); }
      }
      dOld.items = keep;
      ledgerSetDay(fromDs, dOld);
      var dNew = ledgerGetDay(toDs);
      dNew.items.push(next);
      ledgerSetDay(toDs, dNew);
    }
    LG.undo = { kind: 'edit', ds: fromDs, toDs: toDs, id: id, prev: prev };
    ledgerSheetClose();
    ledgerAfterChange(toDs);
    lgToast('수정했어요', true);
    return true;
  }
  /* 수정 모드에서 시트 안 삭제 — 기존 × 버튼(ledgerDelItem)과 같은 저장소·지운 기록을 쓴다 */
  function lgDeleteEditing() {
    var id = String(LG.editId), hit = ledgerItemFind(LG.editDs, id);
    if (!hit) { lgToast('항목을 찾지 못했어요', false); ledgerSheetClose(); return false; }
    var d = ledgerGetDay(hit.ds), out = [], i;
    for (i = 0; i < d.items.length; i++) {
      if (String(d.items[i] && d.items[i].id) !== id) { out.push(d.items[i]); }
    }
    d.items = out;
    tombAdd('ledger', id);
    ledgerSetDay(hit.ds, d);
    LG.undo = { kind: 'delete', ds: hit.ds, id: id, prev: hit.item };
    ledgerSheetClose();
    ledgerAfterChange(hit.ds);
    lgToast('지웠어요', true);
    return true;
  }
  function lgUndoLast() {
    var u = LG.undo;
    if (!u) { return; }
    LG.undo = null;
    var i, d, out;
    /* 수정을 되돌린다 — 바뀐 자리에서 빼고 원래 날짜·값으로 다시 넣는다 */
    if (u.kind === 'edit' && u.prev) {
      var eid = String(u.id);
      d = ledgerGetDay(u.toDs); out = [];
      for (i = 0; i < d.items.length; i++) {
        if (String(d.items[i] && d.items[i].id) !== eid) { out.push(d.items[i]); }
      }
      d.items = out;
      ledgerSetDay(u.toDs, d);
      d = ledgerGetDay(u.ds); out = [];
      for (i = 0; i < d.items.length; i++) {
        if (String(d.items[i] && d.items[i].id) !== eid) { out.push(d.items[i]); }
      }
      out.push(u.prev);
      d.items = out;
      ledgerSetDay(u.ds, d);
      ledgerAfterChange(u.ds);
      lgHideToast();
      lgHideInline();
      toast('되돌렸어요');
      return;
    }
    /* 지운 항목을 되살린다 — 지운 id는 계정에도 남아야 하므로 새 id로 담는다 */
    if (u.kind === 'delete' && u.prev) {
      var pv = u.prev;
      var fresh = {
        id: 'lg' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36),
        name: String(pv.name || ''), amount: Math.max(0, Math.round(Number(pv.amount) || 0)),
        checked: pv.checked !== false, type: ledgerTypeOf(pv),
        cat: String(pv.cat || ''), pay: String(pv.pay || ''),
        createdAt: pv.createdAt || Date.now(), updated: Date.now()
      };
      d = ledgerGetDay(u.ds);
      d.items.push(fresh);
      ledgerSetDay(u.ds, d);
      ledgerAfterChange(u.ds);
      lgHideToast();
      lgHideInline();
      toast('되살렸어요');
      return;
    }
    d = ledgerGetDay(u.ds); out = [];
    for (i = 0; i < d.items.length; i++) {
      if (String(d.items[i].id) !== String(u.id)) { out.push(d.items[i]); }
    }
    d.items = out;
    tombAdd('ledger', u.id);
    ledgerSetDay(u.ds, d);
    calRender();
    saveUiState();
    lgHideToast();
    lgHideInline();
    toast('되돌렸어요');
  }
  function calRenderSummary() {
    var map = ledgerMonthMap(CAL.y, CAL.m), k, inc = 0, out = 0, gross = 0;
    for (k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) { continue; }
      inc += map[k].inc;
      out += map[k].out;
      gross += map[k].gross || 0;
    }
    setTxt('lgSumIn', comma(inc) + '원');
    var outEl = $('lgSumOut');
    if (outEl) {
      outEl.innerHTML = escHtml(comma(out) + '원') +
        (gross > out ? ('<em class="lg-sum-g">총 ' + escHtml(comma(gross) + '원') + '</em>') : '');
    }
    var net = inc - out, netEl = $('lgSumNet');
    if (netEl) {
      netEl.textContent = (net > 0 ? '+' : (net < 0 ? '-' : '')) + comma(net) + '원';
      netEl.className = net < 0 ? 'is-neg' : '';
    }
  }
  /* ---------- 월 선택 팝업 ---------- */
  function calPopRender() {
    setTxt('calPopYear', CALPOP.y + '년');
    var box = $('calPopMonths'), html = [], m, t = calTodayParts();
    for (m = 1; m <= 12; m++) {
      var on = (CALPOP.y === CAL.y && m === CAL.m);
      var cur = (CALPOP.y === t.y && m === t.m);
      html.push('<button type="button" class="calpop-m' + (on ? ' is-on' : '') + (cur && !on ? ' is-cur' : '') + '" data-calpop-m="' + m + '" aria-pressed="' + on + '">' + m + '월</button>');
    }
    if (box) { box.innerHTML = html.join(''); }
  }
  function calPopOpen() {
    var pop = $('calMonthPop');
    if (!pop) { return; }
    CALPOP.y = CAL.y || calTodayParts().y;
    calPopRender();
    pop.hidden = false;
    sheetHistPush('calMonthPop');
  }
  function calPopClose() {
    var pop = $('calMonthPop');
    if (pop) { pop.hidden = true; }
    sheetHistPop('calMonthPop');
  }
  function calPopGo(m) {
    CAL.y = CALPOP.y;
    CAL.m = m;
    CAL.sel = '';
    calRender();
    saveUiState();
    calPopClose();
  }

  function nbreadBuildItems(ds, o) {
    o = o || budgetLoad();
    var items = [], arr = calLoad(), i, ppl = 0;
    var ld = ledgerGetDay(ds), st = nbStateOf(ds, o);
    for (i = 0; i < arr.length; i++) {
      var ev = arr[i];
      if (ev.date !== ds) { continue; }
      var evPpl = (calNum(ev.people) && ev.people > 0) ? Math.round(ev.people) : 1;
      if (evPpl > ppl) { ppl = evPpl; }
      var label = ev.title || ((ev.from && ev.to) ? (ev.from.name + ' → ' + ev.to.name) : '일정');
      var add = function (key, name, amount) {
        if (ld.autoOff[key]) { return; }
        items.push({ key: key, name: name, sub: label, amount: Math.round(amount), evPeople: evPpl, checked: !st.off[key] });
      };
      if (calNum(ev.fuelCost) && ev.fuelCost > 0) { add('auto:fuel:' + ev.id, '기름비 (충전비)', ev.fuelCost); }
      if (calNum(ev.tollCost) && ev.tollCost > 0) { add('auto:toll:' + ev.id, '톨비', ev.tollCost); }
      if (calNum(ev.parkCost) && ev.parkCost > 0) { add('auto:park:' + ev.id, '주차비', ev.parkCost); }
      if ((!calNum(ev.fuelCost) || ev.fuelCost <= 0) && (!calNum(ev.tollCost) || ev.tollCost <= 0) && calNum(ev.cost) && ev.cost > 0) {
        add('auto:move:' + ev.id, label + ' 이동비', ev.cost);
      }
    }
    for (i = 0; i < ld.items.length; i++) {
      var li = ld.items[i], amt = Math.max(0, Math.round(Number(li.amount) || 0));
      if (ledgerTypeOf(li) === 'income') { continue; }
      if (li.checked === false) { continue; } /* 가계부에서 뺀 항목은 정산 대상도 아니다 */
      if (amt > 0) {
        var lk = 'lg:' + li.id;
        items.push({ key: lk, name: li.name, sub: '가계부', amount: amt, evPeople: null, checked: !st.off[lk] });
      }
    }
    var budPpl = 0;
    try { budPpl = Math.round(Number((o.split || {})[ds]) || 0); } catch (e) { budPpl = 0; }
    /* 기본 인원은 1명 — 그 날 2명 이상 일정이 있으면 그 인원, 아니면 1명.
       (예전에는 어디로 탭의 승객 수 기본값 2가 그대로 따라와 혼자 쓴 날도 절반으로 나뉘었다) */
    var pplDefault = (budPpl >= 2) ? budPpl : (ppl >= 2 ? ppl : (ld.people >= 2 ? ld.people : 1));
    return { items: items, people: (st.has ? st.ppl : pplDefault) };
  }
  function nbreadRender() {
    var box = $('nbreadList'), em = $('nbreadEmpty'), pIn = $('nbPeople');
    if (!box) { return; }
    var html = [], i, total = 0;
    var ppl = Math.max(1, Math.min(50, Math.round(Number(NB_STATE.people) || 1)));
    var split = ppl >= 2;   /* 2명 이상일 때만 나눈다 — 1명이면 총액 그대로 */
    var st = { on: !!NB_STATE.on, ppl: ppl, off: {} };
    var per = 0;
    for (i = 0; i < NB_STATE.items.length; i++) {
      var it = NB_STATE.items[i];
      var mine = !split ? it.amount
        : (NB_STATE.on ? nbMineWith(st, it.key, it.amount, it.evPeople)
          : ((it.evPeople != null && !(Number(it.evPeople) >= 2)) ? it.amount : Math.round(it.amount / ppl)));
      if (it.checked) { total += it.amount; per += mine; }
      html.push('<label class="nb-row' + (it.checked ? '' : ' is-off') + '">' +
        '<span class="nb-row-l"><input type="checkbox" data-nbidx="' + i + '"' + (it.checked ? ' checked' : '') + '><span>' + escHtml(it.name) + (it.sub ? (' <small>(' + escHtml(it.sub) + ')</small>') : '') + '</span></span>' +
        '<span class="nb-row-amt"><b>' + escHtml(comma(it.amount) + '원') + '</b>' +
          (NB_STATE.on && it.checked && mine < it.amount ? ('<em>내 몫 ' + escHtml(comma(mine) + '원') + '</em>') : '') + '</span>' +
        '</label>');
    }
    box.innerHTML = html.join('');
    if (em) { em.hidden = NB_STATE.items.length > 0; }
    if (pIn && document.activeElement !== pIn) { pIn.value = String(ppl); }
    setTxt('nbTotalLabel', '선택 합계 ' + comma(total) + '원');
    setTxt('nbPerLabel', !split ? ('1명 · 나누지 않음')
      : ((NB_STATE.on ? (ppl + '명 N빵 · 내 몫 ') : (ppl + '명으로 나누면 · 1인 ')) + comma(per) + '원'));
    var offCnt = 0, k;
    for (k = 0; k < NB_STATE.items.length; k++) { if (NB_STATE.items[k].checked === false) { offCnt++; } }
    var offNote = $('nbOffNote');
    if (offNote) {
      offNote.hidden = !offCnt;
      offNote.textContent = offCnt ? ('뺀 항목 ' + offCnt + '건은 내가 다 낸 것으로 보고 총액 그대로 예산에 들어가요') : '';
    }
    var sw = $('nbSwitch'), swSub = $('nbSwitchSub');
    if (sw) {
      sw.setAttribute('aria-checked', NB_STATE.on ? 'true' : 'false');
      sw.setAttribute('aria-label', NB_STATE.on ? 'N빵 정산 끄기' : 'N빵 정산 켜기');
    }
    if (swSub) {
      swSub.textContent = NB_STATE.on
        ? '이 날 지출을 내 몫으로 예산·가계부에 넣고 있어요'
        : '켜면 예산·가계부 합계가 내 몫으로 바뀌어요';
    }
  }
  function nbreadOpen(ds) {
    var sheet = $('nbreadSheet');
    if (!sheet) { return; }
    var targetDs = ds || packDay();
    var built = nbreadBuildItems(targetDs);
    NB_STATE = { ds: targetDs, items: built.items, people: built.people, on: nbStateOf(targetDs).on };
    setTxt('nbreadDateLabel', calDateText(targetDs, true) + ' · 캘린더·가계부 항목 선택');
    nbreadRender();
    sheet.hidden = false;
    sheetHistPush('nbreadSheet');
  }
  function nbreadClose() {
    var sheet = $('nbreadSheet');
    if (sheet) { sheet.hidden = true; }
    sheetHistPop('nbreadSheet');
  }
  function nbreadShare() {
    var i, total = 0, lines = [];
    var ppl = Math.max(1, Math.min(50, Math.round(Number(NB_STATE.people) || 1)));
    var st = { on: !!NB_STATE.on, ppl: ppl, off: {} }, per = 0;
    var split = ppl >= 2;
    for (i = 0; i < NB_STATE.items.length; i++) {
      var it = NB_STATE.items[i];
      if (it.checked) {
        total += it.amount;
        per += !split ? it.amount
          : (NB_STATE.on ? nbMineWith(st, it.key, it.amount, it.evPeople)
            : ((it.evPeople != null && !(Number(it.evPeople) >= 2)) ? it.amount : Math.round(it.amount / ppl)));
        var subTx = it.sub ? (' (' + it.sub + ')') : '';
        lines.push('• ' + it.name + subTx + ': ' + comma(it.amount) + '원');
      }
    }
    if (!lines.length) { toast('정산할 항목을 선택해 주세요'); return; }
    try { nbPersistNow(); } catch (e) {}
    var evs = calLoad(), evInfo = [], ri;
    for (ri = 0; ri < evs.length; ri++) {
      var ev = evs[ri];
      if (ev.date !== NB_STATE.ds) { continue; }
      var route = (ev.from && ev.to) ? (ev.from.name + ' → ' + ev.to.name) : '';
      var evTitle = ev.title || route || '일정';
      var parts = [];
      if (route && evTitle !== route) { parts.push(route); }
      if (ev.mode && CAL_MODE_NAME[ev.mode]) { parts.push(CAL_MODE_NAME[ev.mode]); }
      if (calNum(ev.km)) { parts.push(comma(ev.km) + 'km'); }
      evInfo.push('📌 ' + evTitle + (parts.length ? (' (' + parts.join(' · ') + ')') : ''));
    }
    if (!evInfo.length && typeof routeSummary === 'function') {
      var curRoute = routeSummary();
      if (curRoute) { evInfo.push('📍 ' + curRoute); }
    }
    var title = '💸 ' + calDateText(NB_STATE.ds, true) + ' N빵 정산';
    var msgParts = [title];
    if (evInfo.length) { msgParts.push(evInfo.join('\n')); }
    msgParts.push('');
    msgParts.push(lines.join('\n'));
    msgParts.push('');
    msgParts.push('💰 총합: ' + comma(total) + '원');
    msgParts.push(split ? ('👥 ' + ppl + '명 N빵: ' + (NB_STATE.on ? '내 몫 ' : '1인 ') + comma(per) + '원')
      : ('👥 나누지 않음 · 합계 ' + comma(total) + '원'));
    if (NB_STATE.on) { msgParts.push('📊 예산·가계부 합계에 내 몫으로 들어가 있어요.'); }
    msgParts.push('');
    msgParts.push('※ 금액과 소요시간은 평균 기준 추정치라 실제와 오차가 있을 수 있어요.');
    var msg = msgParts.join('\n');
    var url = (typeof location !== 'undefined') ? location.href.split('#')[0] : '';
    mwotaShare({ title: title, text: msg, url: url, copy: msg, dialogTitle: '친구에게 공유' }).then(function (r) {
      if (r.cancelled) { return; }
      if (r.method === 'clipboard') { toast(r.ok ? 'N빵 정산 내역을 복사했어요' : 'N빵 정산 내역을 확인해 주세요'); }
    });
  }

  /* ---------- 여행 준비물 체크리스트 (달력에서 고른 날짜별) ---------- */
  var PACK_LIST_KEY = 'trip.checklist.v3'; /* [{id, text, done}, ...] — 날짜 무관 공통 저장 */
  var PACK_KEY = 'trip.checklist.v2';      /* 예전 날짜별 저장소 (첫 1회 합치기용) */
  var PACK_OLD_KEY = 'trip.checklist.v1';
  function packClean(arr) {
    var out = [], i;
    if (!arr || typeof arr.length !== 'number') { return out; }
    for (i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (!it || typeof it.text !== 'string' || !it.text) { continue; }
      out.push({ id: String(it.id || ('p' + i)), text: String(it.text).slice(0, 40), done: !!it.done });
    }
    return out;
  }
  function packWriteList(arr) {
    if (!storageOk()) { return false; }
    try { localStorage.setItem(PACK_LIST_KEY, JSON.stringify(packClean(arr))); return true; } catch (e) { return false; }
  }
  function packLoad() {
    if (!storageOk()) { return []; }
    var raw = null;
    try { raw = localStorage.getItem(PACK_LIST_KEY); } catch (e) { return []; }
    if (raw !== null) {
      try { return tombDrop('pack', packClean(JSON.parse(raw)), tombIdOf).arr; } catch (e) { return []; }
    }
    /* 기존 v2(날짜별)/v1 데이터를 공통 목록으로 1회 병합 */
    var merged = [], seen = {}, k, i;
    function pushArr(a) {
      var c = packClean(a);
      for (i = 0; i < c.length; i++) {
        if (!seen[c[i].text]) { seen[c[i].text] = true; merged.push(c[i]); }
      }
    }
    try {
      var v2 = JSON.parse(localStorage.getItem(PACK_KEY) || 'null');
      if (v2 && typeof v2 === 'object' && !Array.isArray(v2)) {
        for (k in v2) { if (Object.prototype.hasOwnProperty.call(v2, k)) { pushArr(v2[k]); } }
      }
    } catch (e) {}
    try { pushArr(JSON.parse(localStorage.getItem(PACK_OLD_KEY) || 'null')); } catch (e) {}
    packWriteList(merged);
    return tombDrop('pack', merged, tombIdOf).arr;
  }
  function packAll() {
    var list = packLoad();
    if (!list.length) { return {}; }
    var obj = {};
    obj[packDay()] = list;
    return obj;
  }
  function packWrite(obj) {
    var list = [], seen = {}, k, i;
    if (Array.isArray(obj)) { return packWriteList(obj); }
    if (obj && typeof obj === 'object') {
      for (k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) { continue; }
        var a = packClean(obj[k]);
        for (i = 0; i < a.length; i++) {
          if (!seen[a[i].text]) { seen[a[i].text] = true; list.push(a[i]); }
        }
      }
    }
    return packWriteList(list);
  }
  function packDay() { return CAL.sel || calTodayStr(); }
  function packFor() { return packLoad(); }
  function packSave(arr) { return packWriteList(arr); }
  function packAdd(text, quiet) {
    var t = String(text || '').replace(/^\s+|\s+$/g, '').slice(0, 40);
    if (!t) { return false; }
    var arr = packLoad(), i;
    for (i = 0; i < arr.length; i++) {
      if (arr[i].text === t) {
        if (!quiet) { toast('이미 목록에 있어요'); }
        return false;
      }
    }
    arr.push({ id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36), text: t, done: false });
    packSave(arr);
    packRender();
    return true;
  }
  function packToggle(id, on) {
    var arr = packLoad(), i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id === String(id)) { arr[i].done = !!on; } }
    packSave(arr);
    packRender();
  }
  function packRemove(id) {
    var arr = packLoad(), out = [], i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id !== String(id)) { out.push(arr[i]); } }
    tombAdd('pack', id);
    packSave(out);
    packRender();
  }
  function packClearDone() {
    var arr = packLoad(), out = [], i, removed = 0;
    for (i = 0; i < arr.length; i++) { if (arr[i].done) { removed++; tombAdd('pack', arr[i].id); } else { out.push(arr[i]); } }
    packSave(out);
    packRender();
    toast(removed ? '완료한 ' + removed + '개를 지웠어요' : '완료한 항목이 없어요');
  }
  function calTogglePackItem(id, itemId) {
    var ev = calFind(id);
    if (!ev) { return; }
    var list = prepListOf(ev), i, hit = false;
    for (i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(itemId)) { list[i].done = !list[i].done; hit = true; break; }
    }
    if (!hit) { return; }
    /* 저장하면 캘린더 카드와 내 일정 상세가 같이 다시 그려진다 */
    prepSaveOf(ev, list);
  }
  function packRender() {
    var list = $('packList');
    if (!list) { return; }
    if (PACK_EDIT) { PACK_EDIT = null; } /* 다시 그리면 편집 중이던 입력칸은 사라진다 */
    var ds = packDay();
    var when = $('packWhen');
    if (when) {
      var wp = calParse(ds);
      when.textContent = wp ? (calDateText(ds, true) + ' 준비물') : '이 날 준비물';
    }
    var arr = packLoad(), html = [], i;
    for (i = 0; i < arr.length; i++) {
      html.push('<li data-packid="' + escHtml(arr[i].id) + '">' +
        '<button type="button" class="pack-txt" data-packed="' + escHtml(arr[i].id) + '" aria-label="' + escHtml(arr[i].text) + ' 고치기">' +
        '<span>' + escHtml(arr[i].text) + '</span>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17.2V20h2.8L17 9.8l-2.8-2.8L4 17.2Zm14.9-9.6 1.4-1.4a1.3 1.3 0 0 0 0-1.9l-.6-.6a1.3 1.3 0 0 0-1.9 0l-1.4 1.4 2.5 2.5Z"/></svg>' +
        '</button>' +
        '<button type="button" class="pack-del" data-packdel="' + escHtml(arr[i].id) + '" aria-label="' + escHtml(arr[i].text) + ' 지우기">×</button>' +
        '</li>');
    }
    list.innerHTML = html.join('');
    var em = $('packEmpty');
    if (em) { em.hidden = arr.length > 0; }
    var hint = $('packHint');
    if (hint) { hint.hidden = arr.length === 0; }
    var pr = $('packProg');
    if (pr) { pr.textContent = arr.length + '개'; }
  }

  /* ---------- 준비물 이름 고치기 (인라인 편집) ---------- */
  var PACK_EDIT = null; /* {row, input, old, apply, redraw, cancel, done} */
  function packElRow(boxId, attr, id) {
    var box = $(boxId);
    if (!box) { return null; }
    var rows = box.querySelectorAll('li'), i;
    for (i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute(attr) === String(id)) { return rows[i]; }
    }
    return null;
  }
  function packEditStart(o) {
    if (!o || !o.row) { return; }
    if (PACK_EDIT) { packEditClose(); }
    var row = o.row;
    row.className = ((row.className || '') + ' is-editing').replace(/^\s+/, '');
    row.innerHTML = '<input type="text" class="pack-edit-in" maxlength="40" autocomplete="off" enterkeyhint="done" aria-label="이름 고치기">' +
      '<button type="button" class="pack-edit-cancel" aria-label="고치기 취소">취소</button>';
    var inp = row.querySelector('.pack-edit-in');
    var can = row.querySelector('.pack-edit-cancel');
    if (!inp) { return; }
    PACK_EDIT = { row: row, input: inp, old: String(o.old == null ? '' : o.old), apply: o.apply, redraw: o.redraw, cancel: false, done: false };
    inp.value = PACK_EDIT.old;
    try { inp.focus(); inp.setSelectionRange(0, inp.value.length); } catch (e) {}
    /* 키보드가 올라온 뒤 입력칸이 가려지지 않게 가운데로 */
    setTimeout(function () {
      if (!PACK_EDIT || PACK_EDIT.input !== inp) { return; }
      try { inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { try { inp.scrollIntoView(); } catch (e2) {} }
    }, 320);
    inp.addEventListener('keydown', function (e) {
      if (!e) { return; }
      if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); packEditCommit(true); }
      else if (e.key === 'Escape' || e.keyCode === 27) { e.preventDefault(); packEditClose(); }
    });
    inp.addEventListener('blur', function () {
      /* 바깥을 누르면 저장 — 취소 버튼을 누른 경우는 빼고 */
      setTimeout(function () {
        if (PACK_EDIT && PACK_EDIT.input === inp && !PACK_EDIT.cancel) { packEditCommit(false); }
      }, 0);
    });
    if (can) {
      /* 취소: 먼저 누른 것으로 표시해 blur 저장을 막고, 클릭(또는 손을 뗀 순간)에 되돌린다 */
      can.addEventListener('pointerdown', function () { if (PACK_EDIT) { PACK_EDIT.cancel = true; } });
      can.addEventListener('pointerup', function () { packEditClose(); });
      can.addEventListener('click', function (e) { if (e && e.preventDefault) { e.preventDefault(); } packEditClose(); });
    }
  }
  function packEditClose() {
    var ed = PACK_EDIT;
    if (!ed) { return; }
    PACK_EDIT = null;
    if (ed.redraw) { ed.redraw(); }
  }
  function packEditCommit(fromEnter) {
    var ed = PACK_EDIT;
    if (!ed || ed.done) { return; }
    var st = ed.apply ? ed.apply(ed.input ? ed.input.value : '') : 'ok';
    if (st === 'dup') {
      toast('이미 목록에 있어요');
      if (fromEnter) {
        try { ed.input.focus(); ed.input.setSelectionRange(0, ed.input.value.length); } catch (e) {}
        return;
      }
    } else if (st === 'empty') {
      toast('이름이 비어 있어 그대로 뒀어요');
    }
    ed.done = true;
    PACK_EDIT = null;
    if (ed.redraw) { ed.redraw(); }
    if (st === 'ok') { toast('이름을 고쳤어요'); }
  }
  function packRename(id, text) {
    var t = String(text == null ? '' : text).replace(/^\s+|\s+$/g, '').slice(0, 40);
    var arr = packLoad(), i, idx = -1;
    for (i = 0; i < arr.length; i++) { if (arr[i].id === String(id)) { idx = i; } }
    if (idx < 0) { return 'gone'; }
    if (!t) { return 'empty'; }
    if (arr[idx].text === t) { return 'same'; }
    for (i = 0; i < arr.length; i++) { if (i !== idx && arr[i].text === t) { return 'dup'; } }
    var oldText = arr[idx].text;
    arr[idx].text = t;
    packSave(arr);
    packRenameInCal(oldText, t);
    /* '캘린더에 담기' 시트가 열려 있으면 그 칩도 새 이름으로 */
    try {
      if (CAL_SHEET_PACK && CAL_SHEET_PACK.length) {
        var si = CAL_SHEET_PACK.indexOf(oldText), k, seenS = {}, outS = [];
        if (si >= 0) {
          CAL_SHEET_PACK[si] = t;
          for (k = 0; k < CAL_SHEET_PACK.length; k++) {
            if (!seenS[CAL_SHEET_PACK[k]]) { seenS[CAL_SHEET_PACK[k]] = true; outS.push(CAL_SHEET_PACK[k]); }
          }
          CAL_SHEET_PACK = outS;
          var shEl = $('calSheet');
          if (shEl && !shEl.hidden) { calSheetRenderPack($('calDate') ? $('calDate').value : packDay()); }
        }
      }
    } catch (e) {}
    return 'ok';
  }
  /* 담아 둔 일정의 준비물 이름도 같이 바꿔, 일정 카드에 옛 이름이 남지 않게 */
  function packRenameInCal(oldText, newText) {
    if (!oldText || !newText || oldText === newText) { return; }
    var arr = calLoad(), changed = false, i, j;
    for (i = 0; i < arr.length; i++) {
      var ev = arr[i];
      if (ev.packs && ev.packs.length) {
        var np = [], seen = {}, hit = false;
        for (j = 0; j < ev.packs.length; j++) {
          var tx = String(ev.packs[j]);
          if (tx === oldText) { tx = newText; hit = true; }
          if (!seen[tx]) { seen[tx] = true; np.push(tx); }
        }
        if (hit) { ev.packs = np; changed = true; }
      }
      if (ev.packDone && typeof ev.packDone === 'object' && Object.prototype.hasOwnProperty.call(ev.packDone, oldText)) {
        var was = ev.packDone[oldText];
        delete ev.packDone[oldText];
        if (!Object.prototype.hasOwnProperty.call(ev.packDone, newText)) { ev.packDone[newText] = was; }
        changed = true;
      }
    }
    if (changed) {
      calPersist(arr);
      try { calRenderDay(); } catch (e) {}
      try { calRenderUpcoming(); } catch (e) {}
    }
    /* 일정별 준비물 저장소(trip.prep.v1)의 같은 이름도 같이 바꿔,
       내 일정 상세에 옛 이름이 남지 않게 한다 */
    var pAll = prepStoreRead(), pk, changedP = false;
    for (pk in pAll) {
      if (!Object.prototype.hasOwnProperty.call(pAll, pk)) { continue; }
      var pl = prepCleanItems(pAll[pk]), nl = [], seenT = {}, hitP = false, pj, ptx;
      for (pj = 0; pj < pl.length; pj++) {
        ptx = (pl[pj].text === oldText) ? newText : pl[pj].text;
        if (ptx !== pl[pj].text) { hitP = true; }
        if (seenT[ptx]) { hitP = true; continue; }
        seenT[ptx] = true;
        nl.push({ id: pl[pj].id, text: ptx, done: !!pl[pj].done });
      }
      if (hitP) { pAll[pk] = nl; changedP = true; }
    }
    if (changedP) {
      prepStoreWriteAll(pAll);
      try { calRenderDay(); } catch (e) {}
      try { calRenderUpcoming(); } catch (e) {}
      if (PLAN_SEL && TAB_NOW === 'panePlanDetail') { try { planPrepRender(); } catch (e) {} }
    }
  }
  function packBeginEdit(id) {
    var arr = packLoad(), old = null, i;
    for (i = 0; i < arr.length; i++) { if (arr[i].id === String(id)) { old = arr[i].text; } }
    var row = packElRow('packList', 'data-packid', id);
    if (old === null || !row) { return; }
    packEditStart({ row: row, old: old, apply: function (v) { return packRename(id, v); }, redraw: packRender });
  }

  /* ---------- 일정별 준비물 — 두 화면이 같은 저장소를 본다 ----------
     캘린더 일정 카드의 준비물 칩과 내 계정 > 내 일정 상세의 준비 리스트가
     같은 목록(trip.prep.v1)을 읽고 쓴다. 어느 쪽에서 담기·이름 고치기·체크·지우기를 해도
     두 화면이 바로 같이 바뀐다.
     예전 저장값(일정 카드의 ev.packs·ev.packDone)은 처음 읽을 때 목록으로 옮겨 담고,
     저장할 때마다 ev.packs·ev.packDone도 맞춰 둔다(다른 기기·예전 화면과도 어긋나지 않게). */
  function prepStoreRead() {
    try {
      var raw = storeGet(PLAN_PREP_KEY);
      var d = raw ? JSON.parse(raw) : {};
      return (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
    } catch (e) { return {}; }
  }
  function prepStoreWriteAll(obj) { storeSet(PLAN_PREP_KEY, JSON.stringify(obj)); }
  function prepNewId() { return 'q' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36); }
  function prepCleanItems(a) {
    var out = [], i;
    if (!a || typeof a.length !== 'number') { return out; }
    for (i = 0; i < a.length; i++) {
      var it = a[i];
      if (!it || typeof it.text !== 'string' || !it.text) { continue; }
      out.push({ id: String(it.id || ('q' + i)), text: String(it.text).slice(0, 40), done: !!it.done });
    }
    return tombDrop('prep', out, tombIdOf).arr;
  }
  /* 한 일정의 준비물 목록 (읽기). 저장소에 없고 일정에 옛 목록이 있으면 한 번 옮겨 담는다. */
  function prepListOf(ev) {
    if (!ev || !ev.id) { return []; }
    var key = String(ev.id), all = prepStoreRead();
    var had = Object.prototype.hasOwnProperty.call(all, key);
    var list = prepCleanItems(all[key]);
    var packs = (ev.packs && typeof ev.packs.length === 'number') ? ev.packs : [];
    var doneMap = (ev.packDone && typeof ev.packDone === 'object') ? ev.packDone : {};
    var seen = {}, i, changed = false;
    for (i = 0; i < list.length; i++) { seen[list[i].text] = true; }
    for (i = 0; i < packs.length; i++) {
      var tx = String(packs[i] == null ? '' : packs[i]).replace(/^\s+|\s+$/g, '').slice(0, 40);
      if (!tx || seen[tx]) { continue; }
      list.push({ id: prepNewId(), text: tx, done: !!doneMap[tx] });
      seen[tx] = true; changed = true;
    }
    for (i = 0; i < list.length; i++) {
      if (doneMap[list[i].text] && !list[i].done) { list[i].done = true; changed = true; }
    }
    if (!had && (list.length > 0 || packs.length > 0)) { changed = true; }
    if (changed) { all[key] = list; prepStoreWriteAll(all); }
    return list;
  }
  /* 한 일정의 준비물 목록 (쓰기) — 저장소·일정·두 화면을 한 번에 맞춘다 */
  function prepSaveOf(ev, arr) {
    if (!ev || !ev.id) { return false; }
    var key = String(ev.id), all = prepStoreRead();
    var list = [], seen = {}, i;
    for (i = 0; i < (arr || []).length; i++) {
      var it = arr[i];
      if (!it || typeof it.text !== 'string' || !it.text) { continue; }
      var tx = String(it.text).slice(0, 40);
      if (seen[tx]) { continue; }
      seen[tx] = true;
      list.push({ id: String(it.id || prepNewId()), text: tx, done: !!it.done });
    }
    all[key] = list;
    prepStoreWriteAll(all);
    /* 일정에도 같은 목록을 남긴다 — 다른 기기·예전 화면이 읽는 값 */
    var packs = [], doneMap = {}, arrEv = calLoad(), changed = false, ei;
    for (i = 0; i < list.length; i++) { packs.push(list[i].text); if (list[i].done) { doneMap[list[i].text] = true; } }
    for (ei = 0; ei < arrEv.length; ei++) {
      if (String(arrEv[ei].id) !== key) { continue; }
      if (JSON.stringify(arrEv[ei].packs || []) !== JSON.stringify(packs)) { arrEv[ei].packs = packs; changed = true; }
      if (JSON.stringify(arrEv[ei].packDone || {}) !== JSON.stringify(doneMap)) { arrEv[ei].packDone = doneMap; changed = true; }
      break;
    }
    if (changed) { calPersist(arrEv); }
    prepSyncViews(ev);
    return true;
  }
  /* 준비물이 바뀌면 캘린더 카드와 내 일정 상세를 같이 다시 그린다 */
  function prepSyncViews(ev) {
    try { calRenderDay(); } catch (e) {}
    try { calRenderUpcoming(); } catch (e) {}
    try {
      if (ev && PLAN_SEL && String(PLAN_SEL) === String(ev.id) && TAB_NOW === 'panePlanDetail') { planPrepRender(); }
    } catch (e) {}
  }
  /* 일정 시트에서 고른 준비물 이름 목록을 그 일정의 준비물로 반영 (같은 이름은 체크 상태 유지) */
  function prepApplySheet(ev) {
    if (!ev || !ev.id) { return; }
    var old = prepListOf(ev), byText = {}, out = [], i, tx;
    for (i = 0; i < old.length; i++) { byText[old[i].text] = old[i]; }
    for (i = 0; i < CAL_SHEET_PACK.length; i++) {
      tx = String(CAL_SHEET_PACK[i] == null ? '' : CAL_SHEET_PACK[i]).slice(0, 40);
      if (!tx) { continue; }
      out.push(byText[tx] ? { id: byText[tx].id, text: tx, done: !!byText[tx].done } : { id: prepNewId(), text: tx, done: false });
    }
    prepSaveOf(ev, out);
  }

  /* ---------- 이벤트 ---------- */
  function calPaneClick(ev) {
    var t = ev.target;
    while (t && t !== document && t.getAttribute) {
      var day = t.getAttribute('data-cal-day');
      if (day) {
        CAL.sel = day;
        var wk = calIsWeekendOrHol(day);
        if (S && S.trip) {
          S.trip.dayType = wk ? 'weekend' : 'weekday';
          render();
        }
        calRender();
        saveUiState();
        toast(wk ? '주말·공휴일 요금 기준이에요' : '평일 요금 기준이에요');
        return;
      }
      /* 불러오기 버튼은 없앴다. 함수(calOpenTrip)는 calApply API가 계속 쓴다. */
      var wx = t.getAttribute('data-calwx');
      if (wx) { calOpenWeather(wx); return; }
      var sh = t.getAttribute('data-calshare');
      if (sh) { calShareTrip(sh); return; }
      var nb = t.getAttribute('data-calnbread');
      if (nb) { nbreadOpen(nb); return; }
      var cpt = t.getAttribute('data-calpack-toggle');
      if (cpt) {
        var idx = cpt.indexOf('|');
        if (idx > 0) { calTogglePackItem(cpt.slice(0, idx), cpt.slice(idx + 1)); }
        return;
      }
      var cpm = t.getAttribute('data-calpack-more');
      if (cpm) {
        CAL_PACK_OPEN[String(cpm)] = !CAL_PACK_OPEN[String(cpm)];
        calRenderDay();
        calRenderUpcoming();
        return;
      }
      var ldel = t.getAttribute('data-ledgerdel');
      if (ldel) { ledgerDelItem(ldel); return; }
      var ledit = t.getAttribute('data-ledgeredit');
      if (ledit) { ledgerSheetEdit(packDay(), ledit); return; }
      var ed = t.getAttribute('data-caledit');
      if (ed) { calSheetOpen(ed, '', false); return; }
      var del = t.getAttribute('data-caldel');
      if (del) { calRemove(del); return; }
      var ics = t.getAttribute('data-calics');
      if (ics) { calIcsDownload(ics); return; }
      var al = t.getAttribute('data-calalarm');
      if (al) { calAlarmDownload(al); return; }
      var pdel = t.getAttribute('data-packdel');
      if (pdel) { packRemove(pdel); return; }
      var ped = t.getAttribute('data-packed');
      if (ped) { packBeginEdit(ped); return; }
      var iadd = t.getAttribute('data-calitem-add');
      if (iadd) { calAddItem(iadd, t); return; }
      var idel = t.getAttribute('data-calitem-del');
      if (idel) {
        var dp = idel.split('|');
        calDelItem(dp[0], dp[1]);
        return;
      }
      t = t.parentNode;
    }
  }
  function calPaneChange(ev) {
    var t = ev.target;
    if (t && t.getAttribute) {
      var k = t.getAttribute('data-calchk');
      if (k) { calToggleCheck(t.getAttribute('data-calid'), k, !!t.checked); return; }
      var pk = t.getAttribute('data-packchk');
      if (pk) { packToggle(pk, !!t.checked); return; }
      var lk = t.getAttribute('data-ledgerchk');
      if (lk) { ledgerToggleItem(lk); return; }
      var sc = t.getAttribute('data-calsplit-chk');
      if (sc) {
        var sp = sc.split('|');
        calToggleSplitItem(sp[0], 'split', sp[1], !!t.checked);
        return;
      }
      var ic = t.getAttribute('data-calitem-chk');
      if (ic) {
        var ip = ic.split('|');
        calToggleSplitItem(ip[0], 'item', ip[1], !!t.checked);
        return;
      }
    }
  }
  function bindCalendar() {
    var t = calTodayParts();
    if (!CAL.y) { CAL.y = t.y; CAL.m = t.m; }
    if (!CAL.sel) { CAL.sel = calTodayStr(); }
    var pane = $('paneCalendar');
    if (pane) {
      pane.addEventListener('click', calPaneClick);
      pane.addEventListener('change', calPaneChange);
      pane.addEventListener('input', function (ev) {
        var t = ev.target;
        if (t && t.getAttribute) {
          var bf = t.getAttribute('data-calbudget');
          if (bf) { calUpdateBudget(t.getAttribute('data-calid'), bf, t.value); }
        }
      });
    }
    var prev = $('calPrev'), next = $('calNext'), today = $('calToday');
    if (prev) { prev.addEventListener('click', function () { calShift(-1); }); }
    if (next) { next.addEventListener('click', function () { calShift(1); }); }
    if (today) { today.addEventListener('click', function () { calGoToday(); }); }
    var a1 = $('calAddRoute'), a2 = $('calAddChoose'), a3 = $('calAddDay'), a4 = $('calAddWhere');
    if (a1) { a1.addEventListener('click', function () { calSheetOpen('', CAL.sel || calTodayStr(), true); }); }
    if (a2) { a2.addEventListener('click', function () { calSheetOpen('', CAL.sel || calTodayStr(), true); }); }
    if (a3) { a3.addEventListener('click', function () { calSheetOpen('', CAL.sel || calTodayStr(), false); }); }
    if (a4) { a4.addEventListener('click', function () { calSheetOpen('', CAL.sel || calTodayStr(), true); }); }
    var s1 = $('shareRoute'), s2 = $('shareChoose'), s3 = $('shareWhere');
    if (s1) { s1.addEventListener('click', shareToFriend); }
    if (s2) { s2.addEventListener('click', shareToFriend); }
    if (s3) { s3.addEventListener('click', shareToFriend); }
    var pAdd = $('packAdd'), pIn = $('packInput'), pClr = $('packClearDone');
    if (pAdd) {
      pAdd.addEventListener('click', function () {
        if (packAdd(pIn ? pIn.value : '')) { if (pIn) { pIn.value = ''; } toast('준비물에 담았어요'); }
      });
    }
    if (pIn) {
      pIn.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) {
          e.preventDefault();
          if (packAdd(pIn.value)) { pIn.value = ''; toast('준비물에 담았어요'); }
        }
      });
    }
    if (pClr) { pClr.addEventListener('click', packClearDone); }
    var lAdd = $('ledgerAdd'), lName = $('ledgerName'), lAmt = $('ledgerAmt'), lOpenNb = $('openNbreadBtn');
    function doLedgerAdd() {
      if (ledgerAddItem(lName ? lName.value : '', lAmt ? lAmt.value : '')) {
        if (lName) { lName.value = ''; }
        if (lAmt) { lAmt.value = ''; }
        if (lName) { lName.focus(); }
        toast('가계부에 추가했어요');
      }
    }
    if (lAdd) { lAdd.addEventListener('click', doLedgerAdd); }
    if (lAmt) {
      lAmt.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) { e.preventDefault(); doLedgerAdd(); }
      });
    }
    if (lName) {
      lName.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) { e.preventDefault(); if (lAmt && !lAmt.value) { lAmt.focus(); } else { doLedgerAdd(); } }
      });
    }
    if (lOpenNb) { lOpenNb.addEventListener('click', function () { nbreadOpen(packDay()); }); }
    /* 가계부 키패드 시트 · 월 선택 팝업 (2026-12-03) */
    var lgFab = $('lgFab'), lgOpenBtn = $('ledgerOpenSheet');
    if (lgFab) { lgFab.addEventListener('click', function () { ledgerSheetOpen(packDay()); }); }
    if (lgOpenBtn) { lgOpenBtn.addEventListener('click', function () { ledgerSheetOpen(packDay()); }); }
    var lgSheet = $('lgSheet'), lgX = $('lgX'), lgTypeBox = $('lgType'), lgCatBox = $('lgCat'), lgPayBox = $('lgPay'),
      lgPad = $('lgPad'), lgDateBtn = $('lgDate'), lgDateIn = $('lgDateInput'), lgSaveBtn = $('lgSave'), lgContBtn = $('lgCont');
    if (lgX) { lgX.addEventListener('click', ledgerSheetClose); }
    if (lgSheet) { lgSheet.addEventListener('click', function (e) { if (e.target === lgSheet) { ledgerSheetClose(); } }); }
    if (lgTypeBox) {
      lgTypeBox.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== lgTypeBox && t.getAttribute) {
          var ty = t.getAttribute('data-lgtype');
          if (ty) { lgSetType(ty); return; }
          t = t.parentNode;
        }
      });
    }
    if (lgCatBox) {
      /* 데스크톱 클릭과 iOS 터치 모두 — 손을 뗀 순간(pointerup)에 반영하고, 뒤따르는 click은 무시한다.
         스크롤 중에 손가락이 칩 위에서 끝나도 선택되지 않도록 움직임을 확인한다. */
      var lgCatPtr = null, lgCatHandled = 0;
      var lgCatTap = function (t) {
        while (t && t !== lgCatBox && t.getAttribute) {
          var c = t.getAttribute('data-lgcat');
          if (c) {
            if (c === LG_CUSTOM) { lgShowCatInput(); }
            else { LG.custom = false; LG.cat = c; lgRenderChips(); }
            lgCatHandled = Date.now();
            return;
          }
          t = t.parentNode;
        }
      };
      lgCatBox.addEventListener('pointerdown', function (e) {
        lgCatPtr = (e && typeof e.clientX === 'number') ? { x: e.clientX, y: e.clientY } : null;
      });
      lgCatBox.addEventListener('pointerup', function (e) {
        var p = lgCatPtr; lgCatPtr = null;
        if (!p || !e) { return; }
        if (Math.abs((Number(e.clientX) || 0) - p.x) > 10 || Math.abs((Number(e.clientY) || 0) - p.y) > 10) { return; }
        lgCatTap(e.target);
      });
      lgCatBox.addEventListener('pointercancel', function () { lgCatPtr = null; });
      lgCatBox.addEventListener('click', function (e) {
        if (Date.now() - lgCatHandled < 700) { return; }
        lgCatTap(e.target);
      });
    }
    var lgCatNameEl = $('lgCatName'), lgCatDoneBtn = $('lgCatDone');
    if (lgCatNameEl) {
      lgCatNameEl.addEventListener('input', function () {
        LG.catName = String(lgCatNameEl.value || '');
        lgRenderChips();
      });
      lgCatNameEl.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) {
          e.preventDefault();
          LG.catName = String(lgCatNameEl.value || '');
          try { lgCatNameEl.blur(); } catch (err) {}
          lgRenderChips();
        }
      });
      lgCatNameEl.addEventListener('blur', function () {
        LG.catName = String(lgCatNameEl.value || '');
        lgRenderChips();
      });
    }
    if (lgCatDoneBtn) {
      var lgCatDone = function (e) {
        if (e && e.preventDefault) { e.preventDefault(); }
        if (lgCatNameEl) {
          LG.catName = String(lgCatNameEl.value || '');
          try { lgCatNameEl.blur(); } catch (err) {}
        }
        lgRenderChips();
      };
      lgCatDoneBtn.addEventListener('pointerup', lgCatDone);
      lgCatDoneBtn.addEventListener('click', lgCatDone);
    }
    if (lgPayBox) {
      lgPayBox.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== lgPayBox && t.getAttribute) {
          var p = t.getAttribute('data-lgpay');
          if (p) { LG.pay = p; lgRenderChips(); return; }
          t = t.parentNode;
        }
      });
    }
    if (lgPad) {
      lgPad.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== lgPad && t.getAttribute) {
          var k = t.getAttribute('data-lgk');
          if (k !== null) { lgKeyPress(k); return; }
          t = t.parentNode;
        }
      });
    }
    if (lgDateBtn) {
      lgDateBtn.addEventListener('click', function () {
        if (!lgDateIn) { return; }
        try {
          if (lgDateIn.showPicker) { lgDateIn.showPicker(); } else { lgDateIn.click(); }
        } catch (err) { try { lgDateIn.click(); } catch (e2) {} }
      });
    }
    if (lgDateIn) {
      lgDateIn.addEventListener('change', function () {
        var v = String(lgDateIn.value || '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { LG.ds = v; lgSyncDate(); }
      });
    }
    if (lgSaveBtn) { lgSaveBtn.addEventListener('click', function () { lgSaveEntry(false); }); }
    if (lgContBtn) { lgContBtn.addEventListener('click', function () { lgSaveEntry(true); }); }
    var lgDelBtn = $('lgDel');
    if (lgDelBtn) { lgDelBtn.addEventListener('click', function () { lgDeleteEditing(); }); }
    var lgUndoBtn = $('lgUndo'), lgInlineUndo = $('lgInlineUndo');
    if (lgUndoBtn) { lgUndoBtn.addEventListener('click', lgUndoLast); }
    if (lgInlineUndo) { lgInlineUndo.addEventListener('click', lgUndoLast); }
    var lgNameEl = $('lgName');
    if (lgNameEl) {
      lgNameEl.addEventListener('keydown', function (e) {
        if (e && (e.key === 'Enter' || e.keyCode === 13)) { e.preventDefault(); lgNameEl.blur(); }
      });
    }
    /* 데스크톱 키보드로도 바로 입력 */
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('keydown', function (e) {
        if (!LG.open || !e) { return; }
        var ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) { return; }
        var k = e.key;
        if (k === 'Escape') { ledgerSheetClose(); return; }
        if (k === 'Enter') { e.preventDefault(); lgSaveEntry(false); return; }
        if (k === 'Backspace') { e.preventDefault(); lgKeyPress('del'); return; }
        if (k === '*') { e.preventDefault(); lgKeyPress('×'); return; }
        if (k === '/') { e.preventDefault(); lgKeyPress('÷'); return; }
        if (k === '+') { e.preventDefault(); lgKeyPress('+'); return; }
        if (k === '-') { e.preventDefault(); lgKeyPress('-'); return; }
        if (/^[0-9]$/.test(k)) { e.preventDefault(); lgKeyPress(k); }
      });
    }
    var ymBtn = $('calYmBtn'), calPop = $('calMonthPop'), popPrev = $('calPopPrev'), popNext = $('calPopNext'), popMonths = $('calPopMonths'), popToday = $('calPopToday');
    if (ymBtn) { ymBtn.addEventListener('click', calPopOpen); }
    if (calPop) { calPop.addEventListener('click', function (e) { if (e.target === calPop) { calPopClose(); } }); }
    if (popPrev) { popPrev.addEventListener('click', function () { CALPOP.y -= 1; calPopRender(); }); }
    if (popNext) { popNext.addEventListener('click', function () { CALPOP.y += 1; calPopRender(); }); }
    if (popMonths) {
      popMonths.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== popMonths && t.getAttribute) {
          var mv = t.getAttribute('data-calpop-m');
          if (mv) { calPopGo(parseInt(mv, 10)); return; }
          t = t.parentNode;
        }
      });
    }
    if (popToday) { popToday.addEventListener('click', function () { calGoToday(); calPopClose(); }); }
    var nbSheet = $('nbreadSheet'), nbList = $('nbreadList'), nbPpl = $('nbPeople'), nbMinus = $('nbPplMinus'), nbPlus = $('nbPplPlus'), nbClose = $('nbClose'), nbX = $('nbreadX'), nbShare = $('nbShare');
    if (nbClose) { nbClose.addEventListener('click', nbreadClose); }
    if (nbX) { nbX.addEventListener('click', nbreadClose); }
    if (nbSheet) { nbSheet.addEventListener('click', function (e) { if (e.target === nbSheet) { nbreadClose(); } }); }
    if (nbList) {
      nbList.addEventListener('change', function (e) {
        var el = e && e.target;
        if (el && el.getAttribute) {
          var idx = el.getAttribute('data-nbidx');
          if (idx !== null && NB_STATE.items[Number(idx)]) {
            NB_STATE.items[Number(idx)].checked = !!el.checked;
            nbreadRender();
            if (typeof budPersistSplit === 'function') { budPersistSplit(); }
          }
        }
      });
    }
    var nbSwitch = $('nbSwitch');
    if (nbSwitch) {
      nbSwitch.addEventListener('click', function () {
        NB_STATE.on = !NB_STATE.on;
        nbreadRender();
        try { nbPersistNow(); } catch (e) {}
      });
    }
    if (nbPpl) {
      nbPpl.addEventListener('input', function () {
        NB_STATE.people = Math.max(1, Math.min(50, Math.round(Number(nbPpl.value) || 1)));
        nbreadRender();
        if (typeof budPersistSplit === 'function') { budPersistSplit(); }
      });
    }
    if (nbMinus) {
      nbMinus.addEventListener('click', function () {
        NB_STATE.people = Math.max(1, (Number(NB_STATE.people) || 1) - 1);
        nbreadRender();
        if (typeof budPersistSplit === 'function') { budPersistSplit(); }
      });
    }
    if (nbPlus) {
      nbPlus.addEventListener('click', function () {
        NB_STATE.people = Math.min(50, (Number(NB_STATE.people) || 1) + 1);
        nbreadRender();
        if (typeof budPersistSplit === 'function') { budPersistSplit(); }
      });
    }
    if (nbShare) { nbShare.addEventListener('click', nbreadShare); }
    ledgerRender();
    packRender();
    var save = $('calSave'), cancel = $('calCancel'), x = $('calSheetX'), cEl = $('calCost'), pEl = $('calPeople'), msEl = $('calModeSel'), dEl = $('calDate');
    if (save) { save.addEventListener('click', calSaveNow); }
    if (cancel) { cancel.addEventListener('click', calSheetClose); }
    if (x) { x.addEventListener('click', calSheetClose); }
    if (msEl) { msEl.addEventListener('change', function () { calApplyModePick('mode'); }); }
    if (dEl) { dEl.addEventListener('change', function () { calSyncModeSelect(undefined, 'date'); }); }
    var costToggle = $('calCostToggle');
    if (costToggle) {
      costToggle.addEventListener('click', function () {
        if (CAL_COST.manual) { calCostManualOff(''); }
        else { calCostManualOn(); }
      });
    }
    var costMore = $('calCostMore');
    if (costMore) {
      costMore.addEventListener('click', function () {
        var det = $('calCostDetail');
        if (!det) { return; }
        det.hidden = !det.hidden;
        costMore.setAttribute('aria-expanded', det.hidden ? 'false' : 'true');
        if (!det.hidden) {
          if (!CAL_COST.manual) { calCostManualOn(); }
          var fi = $('calCostFuel');
          if (fi && !fi.value) { fi.focus(); }
        }
      });
    }
    if (cEl) {
      cEl.addEventListener('focus', function () { if (!CAL_COST.manual) { calCostManualOn(); } });
      cEl.addEventListener('input', function () { calCostTotalInput(cEl); });
      cEl.addEventListener('blur', calCostBlurTotal);
    }
    ['calCostFuel', 'calCostToll', 'calCostPark'].forEach(function (fid) {
      var f = $(fid);
      if (!f) { return; }
      f.addEventListener('focus', function () { if (!CAL_COST.manual) { calCostManualOn(); } });
      f.addEventListener('input', function () { calCostPartInput(fid === 'calCostFuel' ? 'fuel' : (fid === 'calCostToll' ? 'toll' : 'park'), f); });
      f.addEventListener('blur', calCostBlurPart);
    });
    if (pEl) {
      pEl.addEventListener('input', function () {
        var d = String(pEl.value || '').replace(/[^0-9]/g, '');
        if (d.length > 2) { d = d.slice(0, 2); }
        if (pEl.value !== d) { pEl.value = d; }
        if (d && Number(d) > PEOPLE_MAX) { pEl.value = String(PEOPLE_MAX); }
        calTripChanged();
      });
      pEl.addEventListener('blur', function () { calTripPplSet(calTripPplVal()); calTripChanged(); });
    }
    var roundSeg = $('calRoundSeg');
    if (roundSeg) {
      roundSeg.addEventListener('click', function (evt) {
        var t = evt.target;
        while (t && t !== roundSeg && t.getAttribute) {
          var v = t.getAttribute('data-calround');
          if (v !== null) {
            var want = (v === '1') ? 1 : 0;
            if (want !== CAL_TRIP_ROUND) { CAL_TRIP_ROUND = want; calTripChanged(); }
            else { calTripChrome(); }
            return;
          }
          t = t.parentNode;
        }
      });
    }
    var pplMinus = $('calPplMinus'), pplPlus = $('calPplPlus');
    if (pplMinus) { pplMinus.addEventListener('click', function () { calTripPplSet(calTripPplVal() - 1); calTripChanged(); }); }
    if (pplPlus) { pplPlus.addEventListener('click', function () { calTripPplSet(calTripPplVal() + 1); calTripChanged(); }); }
    var spw = $('calSheetPackChips');
    if (spw) {
      spw.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== spw && t.getAttribute) {
          var tx = t.getAttribute('data-calpack');
          if (tx !== null) {
            var idx = CAL_SHEET_PACK.indexOf(tx);
            if (idx >= 0) { CAL_SHEET_PACK.splice(idx, 1); } else { CAL_SHEET_PACK.push(tx); }
            var dEl = $('calDate');
            calSheetRenderPack(dEl ? String(dEl.value || '') : packDay());
            return;
          }
          t = t.parentNode;
        }
      });
    }
    /* 이름 칸을 직접 고치면 도착지를 바꿔도 이름을 덮어쓰지 않는다 */
    var calNameEl = $('calName');
    if (calNameEl) {
      calNameEl.addEventListener('input', function () { CAL_NAME_AUTO = false; });
    }
    var calAcTimers = { from: 0, to: 0 };
    ['from', 'to'].forEach(function (side) {
      var inp = $(side === 'from' ? 'calFrom' : 'calTo');
      var box = $(side === 'from' ? 'calFromAc' : 'calToAc');
      if (inp) {
        inp.addEventListener('input', function () {
          CAL_AC_PICK[side] = null;
          var q = String(inp.value || '').replace(/^\s+|\s+$/g, '');
          if (calAcTimers[side] && typeof clearTimeout === 'function') { clearTimeout(calAcTimers[side]); }
          if (q.length < 2) { calAcClose(side); return; }
          calAcTimers[side] = setTimeout(function () {
            if (K.ready && typeof searchWhich === 'function') {
              searchWhich(side, q, function (items) {
                if (String(inp.value || '').replace(/^\s+|\s+$/g, '') !== q) { return; }
                calAcRender(side, (items && items.length) ? items : calAcFallback(q));
              });
            } else {
              calAcRender(side, calAcFallback(q));
            }
          }, 260);
        });
        inp.addEventListener('blur', function () {
          var want = String(inp.value || '').replace(/^\s+|\s+$/g, '');
          if (typeof setTimeout === 'function') {
            setTimeout(function () { calAcClose(side); calResolveTyped(side, want); if (side === 'to') { calNameFollowTo(); } }, 220);
          } else {
            calAcClose(side);
            calResolveTyped(side, want);
            if (side === 'to') { calNameFollowTo(); }
          }
        });
      }
      if (box) {
        var pickAc = function (ev) {
          var t = ev.target;
          while (t && t !== box && t.getAttribute) {
            var ii = t.getAttribute('data-calac-i');
            if (ii !== null) {
              if (ev.preventDefault) { ev.preventDefault(); }
              calAcChoose(side, parseInt(ii, 10));
              return;
            }
            t = t.parentNode;
          }
        };
        box.addEventListener('mousedown', pickAc);
        box.addEventListener('click', pickAc);
      }
    });
    var sheet = $('calSheet');
    if (sheet) {
      sheet.addEventListener('click', function (e) { if (e.target === sheet) { calSheetClose(); } });
    }
    calRender();
  }
  function calShift(n) {
    var m = CAL.m + n, y = CAL.y;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    CAL.y = y; CAL.m = m;
    CAL.sel = '';
    calRender();
    saveUiState();
  }
  function calGoToday() {
    var t = calTodayParts();
    CAL.y = t.y; CAL.m = t.m; CAL.sel = calTodayStr();
    calRender();
    saveUiState();
  }

  /* 같은 페이지를 직접 검증할 때 쓰는 최소 창구 — 화면과 같은 경로를 탄다 */
  if (typeof window !== 'undefined') {
    window.__tripGeo = {
      /* 시외(시계외) 할증 판정 — 검증용 */
      taxiArea: function (f, t) { return {from: taxiAreaOf(f), to: taxiAreaOf(t), out: taxiOutOf(f, t)}; },
      taxiFareAt: function (km, region, night, outRate) {
        return taxiFare(km, region, {night: !!night, outRate: toNum(outRate, 0)});
      },
      search: function (w, q, cb) { searchWhich(w, q, cb); },
      choose: function (w, i) { chooseAc(w, i); },
      /* 검색 없이 두 지점을 바로 꽂아 화면·요금을 확인할 때 (검증용) */
      setRoute: function (f, t) {
        if (f) { setGeo('from', {name: f.name, addr: f.addr || '', lat: Number(f.lat), lng: Number(f.lng), kind: f.kind || '검증'}); }
        if (t) { setGeo('to', {name: t.name, addr: t.addr || '', lat: Number(t.lat), lng: Number(t.lng), kind: t.kind || '검증'}); }
        return {from: GEO.from, to: GEO.to, km: S.trip.km, out: taxiOutNow()};
      },
      /* 경유지를 좌표로 바로 꽂을 때 (검증용) — 화면과 같은 경로로 다시 계산한다 */
      setVias: function (list) {
        setVias(list);
        if (GEO.from && GEO.to) { recalcFromGeo(); drawGeo(); }
        return GEO_VIAS;
      },
      state: function () {
        return {
          from: GEO.from, via: GEO.via, vias: GEO_VIAS, to: GEO.to, preset: S.trip.preset,
          km: S.trip.km, toll: S.trip.toll, ktx: S.trip.ktx, bus: S.trip.bus, air: S.trip.air,
          distSrc: DIST.src, min: DIST.min, live: DIST.live,
          ready: K.ready, fail: K.fail
        };
      },
      saved: function () { return loadSaved(); },
      applySaved: function (id) { applySaved(id); },
      removeSaved: function (id) { removeSaved(id); },
      arOpen: function () { openAddPanel(); },
      arClose: function () { closeAddPanel(); },
      arMode: function (m) { arSetMode(m); },
      arPick: function (w, i) { arChoose(w, i); },
      arSave: function () { saveAr(); },
      arKm: function (v) { var el = $('arKm'); if (el) { el.value = String(v); } },
      arState: function () {
        return {
          open: AR.open, mode: AR.mode, vopen: AR.vopen,
          from: AR.from, via: AR.via, to: AR.to,
          fromText: (arInp('from') || {}).value, toText: (arInp('to') || {}).value
        };
      },
      grade: function (mode, key) {
        if (key === undefined) { return gradeKey(mode); }
        S.trip[mode === 'ktx' ? 'gKtx' : (mode === 'bus' ? 'gBus' : 'gAir')] = key;
        writeInputs(); render(); pushUrl();
      },
      fare: function (mode) { return fareOf(mode); },
      fares: function (mode) { return S.trip[farePrefix(mode)]; },
      cal: function () {
        return { y: CAL.y, m: CAL.m, sel: CAL.sel, events: calLoad(), pool: CAL_HOL };
      },
      calSnap: function () { return calSnap(); },
      calDay: function (ds) { CAL.sel = ds; calRender(); return CAL.sel; },
      calApply: function (id) { return calOpenTrip(id); },
      calWeather: function (id) { return calOpenWeather(id); },
      calHol: function (ds) { return calHolOf(ds); },
      calIcs: function (id) { return calIcsText(calFind(id)); },
      calMonth: function () { return calMonthStat(CAL.y, CAL.m); },
      calOpts: function () { return CAL_SHEET_OPTS; },
      calPick: function (side, name, lat, lng) {
        var inp = $(side === 'from' ? 'calFrom' : 'calTo');
        if (inp) { inp.value = name; }
        CAL_AC_PICK[side] = { name: name, addr: '', lat: lat, lng: lng };
        calAutoEstimateCost();
        calSyncModeSelect();
        return { km: CAL_SHEET_OPTS.km, keys: (CAL_SHEET_OPTS.map ? Object.keys(CAL_SHEET_OPTS.map) : []) };
      },
      packList: function () { return packLoad(); },
      calMinus: function (ds) { return calMinusMonth(ds); },
      tab: function (id) { showTab(id); return TAB_NOW; },
      routeOpen: function (v) { if (v === undefined) { return ROUTE_OPEN; } setRouteOpen(v); },
      mapPan: function (v) { if (v === undefined) { return MAP_PAN; } setMapPan(v); return MAP_PAN; },
      mapProvider: function (p) { if (p === undefined) { return mapProviderNow(); } setProvider(p); return mapProviderNow(); },
      mapDebug: function () {
        var p = provider();
        var m = (p === 'naver') ? NK : K;
        var out = { provider: p, ready: !!m.ready, circle: !!m.circle, areaLabel: !!m.area, line: false,
          markers: (m.mk.from ? 1 : 0) + (m.mk.via ? 1 : 0) + (m.mk.to ? 1 : 0),
          pins: (m.ov.from ? 1 : 0) + (m.ov.via ? 1 : 0) + (m.ov.to ? 1 : 0),
          center: VIEW.center, level: VIEW.level, zoom: null, areaHtml: '' };
        try { out.line = !!(m.line && (m.line.getMap ? m.line.getMap() : true)); } catch (e) {}
        try {
          if (p === 'naver' && NK.map) {
            var c = NK.map.getCenter();
            out.center = { lat: c.lat(), lng: c.lng() };
            out.zoom = NK.map.getZoom();
          } else if (K.map) {
            var c2 = K.map.getCenter();
            out.center = { lat: c2.getLat(), lng: c2.getLng() };
            out.zoom = K.map.getLevel();
          }
        } catch (e) {}
        try {
          var d = document.querySelector('.darea');
          out.areaHtml = d ? d.textContent : '';
        } catch (e) {}
        try {
          var sc = document.getElementById('mapScreen');
          var bx = sc ? sc.getBoundingClientRect() : null;
          if (bx) {
            var pre = (p === 'naver') ? '#nmap' : '#kmap';
            var pick = function (sel) {
              var el = document.querySelector(pre + ' ' + sel);
              if (!el) { return null; }
              var q = el.getBoundingClientRect();
              return { top: Math.round(q.top - bx.top), left: Math.round(q.left - bx.left), w: Math.round(q.width), h: Math.round(q.height) };
            };
            out.boxH = Math.round(bx.height);
            out.rectTo = pick('.kpin.to');
            out.rectArea = pick('.darea');
          }
        } catch (e) {}
        return out;
      },
      /* 검증용 — 지도 선택만 바꾸고 SDK는 새로 열지 않는다 (링크가 따라오는지 보는 창구) */
      mapPref: function (p) {
        if (p === undefined) { return mapProviderNow(); }
        MP.provider = (p === 'naver') ? 'naver' : 'kakao';
        MP.naverFail = '';
        saveMapSel(MP.provider);
        syncMapSelUi();
        if (typeof syncMenuMap === 'function') { syncMenuMap(); }
        syncMapLinks();
        return mapProviderNow();
      },
      mapSelectVisible: function () { var w = $('mapSel'); return !!(w && !w.hidden); },
      naverKey: function (k) {
        if (k !== undefined) { NAVER_MAP_KEY = String(k); NAVER_LOAD.state = 'idle'; syncMapSelUi(); }
        return NAVER_MAP_KEY;
      },
      naverState: function () {
        return {
          want: MP.provider, provider: provider(), busy: MP.busy, fail: MP.naverFail,
          load: NAVER_LOAD.state, ready: NK.ready, hasMap: !!NK.map,
          mk: { from: !!NK.mk.from, via: !!NK.mk.via, to: !!NK.mk.to },
          ov: { from: !!NK.ov.from, via: !!NK.ov.via, to: !!NK.ov.to },
          line: !!NK.line, view: VIEW, sel: loadMapSel()
        };
      },
      chip: function (id) { var b = $(id); if (b) { b.click ? b.click() : b.fire && b.fire('click'); } },
      summary: function () { return routeSummary(); },
      shareText: function () { return shareSummary(); },
      tabNow: function () { return TAB_NOW; },
      range: function (km) { return tripRange(km === undefined ? S.trip.km : km, DIST.min); },
      band: function (km) { return tripBand(km === undefined ? S.trip.km : km); },
      sel: function () { return MODE.sel; },
      /* 검증용 — 지금 구간의 접힘 묶음과 추천 후보 */
      fold: function (km) {
        var i = buildTripInput();
        if (km !== undefined) { i.km = km; }
        var t = calcTrip(i);
        return {
          band: t.band, folded: t.folded,
          all: t.options.map(function (o) { return o.key; }),
          core: t.core.map(function (o) { return o.key; }),
          cheapest: t.cheapestKey, fastest: t.fastestKey
        };
      },
      setGeo: function (w, g) { setGeo(w, g); },
      dist: function () { return { src: DIST.src, min: DIST.min }; },
      setDist: function (km, min) {
        DIST.src = 'real';
        DIST.min = min || 0;
        S.trip.km = km;
        S.trip.preset = 'custom';
        applyFares(km);
        writeInputs();
        render();
      },
      options: function () {
        var t = calcTrip(buildTripInput()), a = [], i;
        for (i = 0; i < t.options.length; i++) {
          a.push([t.options[i].key, t.options[i].cost, t.options[i].perPerson, t.options[i].time]);
        }
        return a;
      },
      people: function (n) {
        if (n === undefined) { return S.trip.people; }
        return setPeople(n);
      },
      peopleOpen: function (id, v) { return peopleOpen(id, v); },
      focusGeo: function (w) {
        if (w === undefined) { return { focus: GEO_FOCUS, hide: (' ' + (($('btnGoCompare') || {}).className || '') + ' ').indexOf(' is-hide ') >= 0 }; }
        GEO_FOCUS = w || '';
        syncGoCheap();
        return GEO_FOCUS;
      },
      bookTab: function (t) { if (t === undefined) { return BOOK.tab; } setBookTab(t); return BOOK.tab; },
      sort: function (by) {
        if (by === undefined) { return SORT.by; }
        setSort(by);
        return SORT.by;
      },
      sortOpen: function (v) { return sortOpen(v); },
      saveNow: function () { return saveNow(); },
      apView: function (v) { apView(v); return AR.view; },
      apState: function () {
        return { open: AR.open, view: AR.view, name: nowRouteName(), canSave: !!(nowRouteName()) };
      },
      renameSaved: function (id, label) { return renameSaved(id, label); },
      more: function (v) {
        if (v === undefined) { BAR_OPEN = !BAR_OPEN; } else { BAR_OPEN = !!v; }
        render();
        return BAR_OPEN;
      },
      local: function () {
        return {
          taxiRegion: S.trip.taxiRegion, taxiNight: !!S.trip.taxiNight, taxiFix: S.trip.taxiFix,
          taxiOut: S.trip.taxiOut || 'auto', taxiOutNow: taxiOutNow(),
          cbusRegion: S.trip.cbusRegion, cbusFix: S.trip.cbusFix,
          subRegion: S.trip.subRegion, subFix: S.trip.subFix,
          zone: subZoneNow(), auto: autoRegion()
        };
      },
      tripState: function () {
        return {
          km: S.trip.km, people: S.trip.people, round: S.trip.round,
          eff: S.trip.eff, unit: S.trip.unit, fuel: S.trip.fuel,
          toll: S.trip.toll, ktx: fareOf('ktx'), bus: fareOf('bus'), air: fareOf('air'),
          evEff: S.trip.evEff, evUnit: S.trip.evUnit, evSpeed: S.trip.evSpeed, evToll: S.trip.evToll,
          gKtx: gradeKey('ktx'), gBus: gradeKey('bus'), gAir: gradeKey('air'),
          pax: S.trip.pax, paxAuto: S.trip.paxAuto,
          mode: MODE.sel, preset: S.trip.preset,
          range: tripRange(S.trip.km, DIST.min),
          taxiRegion: S.trip.taxiRegion, taxiNight: !!S.trip.taxiNight, taxiFix: S.trip.taxiFix,
          taxiOut: S.trip.taxiOut || 'auto', taxiOutNow: taxiOutNow(),
          cbusRegion: S.trip.cbusRegion, cbusFix: S.trip.cbusFix,
          subRegion: S.trip.subRegion, subFix: S.trip.subFix, subZone: subKeyNow()
        };
      }
    };

    /* 맛집·카페 카드 검증용 창구 — 화면과 같은 경로로 후보·목록을 본다 */
    window.__tripFood = {
      state: function () {
        return {
          kind: FOOD.kind, sort: FOOD.sort, type: FOOD.type, noChain: FOOD.noChain,
          loading: FOOD.loading, bad: FOOD.bad, res: (FOOD.res || []).length,
          shown: (FOOD.shown || []).map(function (it) {
            return { name: it.name, cat: it.cat, m: Math.round(it.m), blogs: it.blogs, rank: it.rank };
          })
        };
      },
      sort: function (s) { foodSetSort(s); },
      type: function (t) { foodSetType(t); },
      kind: function (k) { foodSetKind(k); },
      noChain: function (v) { if (!!v !== FOOD.noChain) { foodToggleChain(); } },
      refetch: function () { foodFetch(true); }
    };
  }

  /* ================= 내 데이터 백업 · 복원 (JSON 내보내기 / 불러오기) =================
     로그인하지 않은 사람도 기기를 바꾸기 전에 자기 데이터를 들고 갈 수 있게,
     자주 가는 길·일정·가계부·준비물·찜·내 차 설정 등 사용자 데이터만 JSON 한 파일로 저장한다.
     로그인 토큰·계정 정보·일시 캐시(ODsay 노선·블로그 건수·알림 발송 기록)는 넣지 않는다.
     불러오기는 파일 전체를 먼저 검사해, 형식이 틀리거나 비어 있으면 아무것도 쓰지 않는다. */
  var BK_PREFIX = /^(trip\.|yeoga\.|motta\.)/;
  var BK_SKIP = {
    'yeoga.cloud.uid.v1': 1,      /* 계정 uid */
    'yeoga.cloud.meta.v1': 1,     /* 계정 동기화 시각 */
    'yeoga.cloud.lw.v1': 1,       /* 이 기기 마지막 저장 시각 */
    'yeoga.cloud.reloaded': 1,    /* 새로고침 1회 표시 */
    'yeoga.profile.v1': 1,        /* 계정 이름·사진 캐시 */
    'yeoga.auth.last.v1': 1,      /* 마지막 로그인 표시 */
    'yeoga.splash.skip': 1,       /* 스플래시 1회 건너뛰기 */
    'yeoga.install.dismissed.v1': 1,
    'trip.blogrank.v1': 1,        /* 도착지 블로그 언급 수 — 하루짜리 캐시 */
    'trip.notifySent.v1': 1,      /* 알림 보낸 기록 — 캐시 */
    'motta.transit.v1': 1         /* ODsay 노선 조회 24시간 캐시 */
  };
  var BK_SECRET = /(token|password|passwd|secret|session|uid|apikey|api_key|credential)/i;
  var BK_MAX_VALUE = 400000;        /* 키 하나가 400KB를 넘으면 백업에서 뺀다 */
  var BK_MAX_FILE = 8 * 1024 * 1024;
  var BK_PARSED = null;             /* 방금 고른 백업 파일 { map, count, bad, exportedAt } */
  var BK_IDS = null;                /* 그 백업에 들어 있는 항목 id (지운 기록에서 빼서 되살린다) */
  var BK_FILE = '';
  var BK_MODE = 'merge';

  function bkGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function bkPut(k, v) {
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  }
  function bkKeyOk(k) {
    if (!k || typeof k !== 'string' || !BK_PREFIX.test(k)) { return false; }
    if (BK_SKIP[k]) { return false; }
    if (BK_SECRET.test(k)) { return false; }
    return true;
  }
  /* 이 기기에 있는 사용자 데이터만 모은다 (값은 앱이 쓰는 JSON 문자열 그대로) */
  function bkCollect() {
    var data = {}, keys = [], bytes = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!bkKeyOk(k)) { continue; }
        var v = bkGet(k);
        if (typeof v !== 'string' || !v.length || v.length > BK_MAX_VALUE) { continue; }
        data[k] = v; keys.push(k); bytes += v.length;
      }
    } catch (e) {}
    keys.sort();
    return { data: data, keys: keys, bytes: bytes };
  }
  function bkArr(raw) {
    try { var a = JSON.parse(raw || 'null'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function bkObj(raw) {
    try { var o = JSON.parse(raw || 'null'); return (o && typeof o === 'object' && !Array.isArray(o)) ? o : null; } catch (e) { return null; }
  }
  function bkIdOf(it) { return (it && typeof it === 'object' && it.id !== undefined && it.id !== null) ? String(it.id) : ''; }

  function bkStats(map) {
    map = map || {};
    var st = { routes: 0, plans: 0, ledger: 0, packs: 0, favs: 0, car: false, keys: 0 };
    st.keys = Object.keys(map).length;
    var tomb = bkObj(map['trip.deleted.v1']) || {};
    function gone(kind, id) {
      var bag = tomb[kind];
      return !!(bag && id !== undefined && id !== null && bag[String(id)]);
    }
    function alive(kind, arr) {
      return arr.filter(function (it) { return !(it && it.id !== undefined && gone(kind, it.id)); });
    }
    st.routes = alive('route', bkArr(map['trip.savedRoutes.v1'])).length;
    var plans = alive('cal', bkArr(map['trip.calendar.v1']));
    st.plans = plans.length;
    st.packs = alive('pack', bkArr(map['trip.checklist.v3'])).length;
    st.favs = alive('fav', bkArr(map['trip.foodFavs.v1'])).length;
    var led = bkObj(map['trip.ledger.v1']);
    if (led) {
      Object.keys(led).forEach(function (ds) {
        var day = led[ds];
        if (day && typeof day === 'object' && !Array.isArray(day) && Array.isArray(day.items)) {
          st.ledger += alive('ledger', day.items).length;
        }
      });
    }
    var state = bkObj(map['trip.state.v4']);
    st.car = !!(state && (state.fuel || state.eff || state.evEff));
    return st;
  }
  function bkStatShort(st, max) {
    var p = [];
    if (st.routes) { p.push('자주 가는 길 ' + st.routes + '개'); }
    if (st.plans) { p.push('일정 ' + st.plans + '개'); }
    if (st.ledger) { p.push('가계부 ' + st.ledger + '건'); }
    if (st.packs) { p.push('준비물 ' + st.packs + '개'); }
    if (st.favs) { p.push('찜 ' + st.favs + '곳'); }
    if (st.car) { p.push('내 차 설정'); }
    if (!p.length) { return '아직 저장된 내용이 없어요'; }
    if (max && p.length > max) { p = p.slice(0, max); }
    return p.join(' · ');
  }
  function bkPad2(n) { return (n < 10 ? '0' : '') + n; }
  function bkFileName() {
    var d = new Date();
    return '뭐타-백업-' + d.getFullYear() + '-' + bkPad2(d.getMonth() + 1) + '-' + bkPad2(d.getDate()) + '.json';
  }
  function bkEnvelope(data) {
    return JSON.stringify({
      app: 'mwota', appName: '뭐타', format: 1,
      exportedAt: new Date().toISOString(),
      counts: bkStats(data),
      data: data
    }, null, 2);
  }
  function bkDownload(text, name) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { if (a.parentNode) { a.parentNode.removeChild(a); } } catch (e) {}
      try { URL.revokeObjectURL(url); } catch (e) {}
    }, 2500);
  }
  function bkDoExport() {
    var c = bkCollect();
    if (!c.keys.length) { toast('아직 백업할 데이터가 없어요'); return; }
    try {
      bkDownload(bkEnvelope(c.data), bkFileName());
      toast('백업 파일을 저장했어요');
    } catch (e) {
      bkErr('백업 파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요.');
    }
  }
  function bkCanShare() {
    try {
      if (!navigator.canShare || typeof File !== 'function') { return false; }
      return !!navigator.canShare({ files: [new File(['{}'], 'mwota.json', { type: 'application/json' })] });
    } catch (e) { return false; }
  }
  function bkShareFile() {
    var c = bkCollect();
    if (!c.keys.length) { toast('아직 백업할 데이터가 없어요'); return; }
    var file = new File([bkEnvelope(c.data)], bkFileName(), { type: 'application/json' });
    var ret = navigator.share({ files: [file], title: '뭐타 백업' });
    if (ret && typeof ret.then === 'function') { ret.then(function () {}, function () {}); }
  }
  function bkShareInit() {
    var el = $('bkShare');
    if (el) { el.hidden = !bkCanShare(); }
  }
  function bkErrText(code) {
    if (code === 'empty') { return '파일이 비어 있어요. 뭐타에서 저장한 백업 파일을 골라 주세요.'; }
    if (code === 'big') { return '파일이 너무 커요. 뭐타 백업 파일인지 확인해 주세요.'; }
    if (code === 'nodata') { return '이 파일에는 복원할 뭐타 데이터가 없어요. 지금 데이터는 그대로 두었어요.'; }
    return '백업 파일(.json)이 아니에요. 뭐타에서 저장한 파일을 골라 주세요.';
  }
  /* 파일 전체를 먼저 검사한다 — 하나라도 읽을 수 없는 값은 건너뛰고, 쓸 수 있는 게 없으면 실패 */
  function bkParseText(text) {
    if (typeof text !== 'string' || !text.replace(/\s+/g, '')) { return { err: 'empty' }; }
    if (text.length > BK_MAX_FILE) { return { err: 'big' }; }
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return { err: 'json' }; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) { return { err: 'json' }; }
    var map = (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) ? obj.data : obj;
    var out = {}, n = 0, bad = 0;
    Object.keys(map).forEach(function (k) {
      if (!bkKeyOk(k)) { return; }
      var v = map[k];
      if (typeof v !== 'string' || !v.length || v.length > BK_MAX_VALUE) { bad++; return; }
      try { JSON.parse(v); } catch (e) { bad++; return; }
      out[k] = v; n++;
    });
    if (!n) { return { err: 'nodata' }; }
    return { map: out, count: n, bad: bad, exportedAt: (typeof obj.exportedAt === 'string' ? obj.exportedAt : '') };
  }
  /* 같은 id(이름)의 항목은 지금 것을 두고, 백업에만 있는 항목을 뒤에 붙인다 */
  function bkUnion(curRaw, incRaw, idOf) {
    var cur = bkArr(curRaw), inc = bkArr(incRaw), seen = {}, out = [];
    function add(it) {
      var id = idOf ? idOf(it) : '';
      var sk = id ? ('i:' + id) : ('v:' + String(JSON.stringify(it)).slice(0, 160));
      if (seen[sk]) { return; }
      seen[sk] = 1; out.push(it);
    }
    cur.forEach(add); inc.forEach(add);
    return out;
  }
  /* 지운 항목 기록은 두 기기 것을 합친다 — 예전 백업이 지운 일정을 되살리지 않게 */
  function bkMergeTomb(curV, incV) {
    var a = bkObj(curV) || {}, b = bkObj(incV) || {}, out = {};
    [a, b].forEach(function (o) {
      Object.keys(o).forEach(function (kind) {
        var bag = o[kind];
        if (!bag || typeof bag !== 'object' || Array.isArray(bag)) { return; }
        var dst = out[kind] || (out[kind] = {});
        Object.keys(bag).forEach(function (id) {
          var t = Number(bag[id]) || 0;
          if (!dst[id] || t > dst[id]) { dst[id] = t; }
        });
      });
    });
    return JSON.stringify(out);
  }
  function bkMergeLedger(curV, incV) {
    var cur = bkObj(curV) || {}, inc = bkObj(incV) || {};
    Object.keys(inc).forEach(function (ds) {
      var a = cur[ds], b = inc[ds];
      if (!b || typeof b !== 'object' || Array.isArray(b)) { return; }
      if (!a || typeof a !== 'object' || Array.isArray(a)) { cur[ds] = b; return; }
      a.items = bkUnion(JSON.stringify(a.items || []), JSON.stringify(b.items || []), bkIdOf);
      if (!a.autoOff || typeof a.autoOff !== 'object') { a.autoOff = {}; }
      if (b.autoOff && typeof b.autoOff === 'object') {
        Object.keys(b.autoOff).forEach(function (k) { if (!(k in a.autoOff)) { a.autoOff[k] = b.autoOff[k]; } });
      }
      if (!(Number(a.people) > 0) && Number(b.people) > 0) { a.people = b.people; }
    });
    return JSON.stringify(cur);
  }
  /* 절약 기록 — 같은 날짜·구간 줄은 더 최근에 갱신된 쪽을 남긴다 */
  function bkMergeSavings(curV, incV) {
    var cur = bkObj(curV) || {}, inc = bkObj(incV) || {};
    Object.keys(inc).forEach(function (k) {
      var a = cur[k], b = inc[k];
      if (!b || typeof b !== 'object' || Array.isArray(b)) { return; }
      if (!a || typeof a !== 'object' || Array.isArray(a)) { cur[k] = b; return; }
      if ((Number(b.updated) || 0) > (Number(a.updated) || 0)) { cur[k] = b; }
    });
    return JSON.stringify(cur);
  }
  function bkMergePlaces(curV, incV) {
    var cur = bkObj(curV) || {}, inc = bkObj(incV) || {};
    ['from', 'via', 'to'].forEach(function (w) {
      var a = Array.isArray(cur[w]) ? cur[w] : [], b = Array.isArray(inc[w]) ? inc[w] : [];
      cur[w] = bkUnion(JSON.stringify(a), JSON.stringify(b), function (it) { return it && it.name ? String(it.name) : ''; }).slice(0, 5);
    });
    Object.keys(inc).forEach(function (w) {
      if (w === 'from' || w === 'via' || w === 'to') { return; }
      if (cur[w] === undefined) { cur[w] = inc[w]; }
    });
    return JSON.stringify(cur);
  }
  /* 백업에 들어 있는 항목의 id — 복원하면 '지운 항목' 기록에서 빼서 실제로 되살린다 */
  function bkBackupIds(map) {
    var ids = { route: {}, cal: {}, calitem: {}, ledger: {}, fav: {}, pack: {}, prep: {} };
    bkArr(map['trip.savedRoutes.v1']).forEach(function (it) { if (it && it.id) { ids.route[String(it.id)] = 1; } });
    bkArr(map['trip.calendar.v1']).forEach(function (it) {
      if (!it || !it.id) { return; }
      ids.cal[String(it.id)] = 1;
      if (Array.isArray(it.items)) {
        it.items.forEach(function (x) { if (x && x.id) { ids.calitem[String(it.id) + '|' + String(x.id)] = 1; } });
      }
    });
    var led = bkObj(map['trip.ledger.v1']);
    if (led) {
      Object.keys(led).forEach(function (ds) {
        var day = led[ds];
        if (day && Array.isArray(day.items)) {
          day.items.forEach(function (x) { if (x && x.id) { ids.ledger[String(x.id)] = 1; } });
        }
      });
    }
    bkArr(map['trip.foodFavs.v1']).forEach(function (it) { if (it && it.id) { ids.fav[String(it.id)] = 1; } });
    bkArr(map['trip.checklist.v3']).forEach(function (it) { if (it && it.id) { ids.pack[String(it.id)] = 1; } });
    var prep = bkObj(map['trip.prep.v1']);
    if (prep) {
      Object.keys(prep).forEach(function (k) {
        if (!Array.isArray(prep[k])) { return; }
        prep[k].forEach(function (x) { if (x && x.id) { ids.prep[String(x.id)] = 1; } });
      });
    }
    return ids;
  }
  function bkStripTomb(tombV, ids) {
    var o = bkObj(tombV);
    if (!o || !ids) { return tombV; }
    Object.keys(ids).forEach(function (kind) {
      var bag = o[kind];
      if (!bag || typeof bag !== 'object' || Array.isArray(bag)) { return; }
      Object.keys(ids[kind]).forEach(function (id) { delete bag[id]; });
    });
    return JSON.stringify(o);
  }
  /* 백업 한 키를 지금 값과 어떻게 합칠지 — merge는 지금 것을 지키고, replace는 백업 것으로 바꾼다 */
  function bkMergeInto(key, incV, mode) {
    var curV = bkGet(key);
    if (key === 'trip.deleted.v1') {
      /* 지운 기록은 양쪽을 합친 뒤, 이 백업에 들어 있는 항목만 다시 살린다 */
      return bkStripTomb(bkMergeTomb(curV, incV), BK_IDS);
    }
    if (mode === 'replace') { return incV; }
    if (curV === null || curV === '') { return incV; }
    if (key === 'trip.savedRoutes.v1' || key === 'trip.calendar.v1' || key === 'trip.checklist.v3' || key === 'trip.foodFavs.v1') {
      return JSON.stringify(bkUnion(curV, incV, bkIdOf));
    }
    if (key === 'trip.recent.v1') {
      return JSON.stringify(bkUnion(curV, incV, function (it) { return (it && it.fn && it.tn) ? (it.fn + '→' + it.tn) : ''; }));
    }
    if (key === 'trip.recentPlaces.v1') { return bkMergePlaces(curV, incV); }
    if (key === 'trip.ledger.v1') { return bkMergeLedger(curV, incV); }
    if (key === 'trip.savings.v1') { return bkMergeSavings(curV, incV); }
    var cur = bkObj(curV), inc = bkObj(incV);
    if (cur && inc) {
      Object.keys(inc).forEach(function (k) { if (!(k in cur)) { cur[k] = inc[k]; } });
      return JSON.stringify(cur);
    }
    return curV;
  }
  function bkResultMap(map, mode) {
    var res = bkCollect().data;
    Object.keys(map).forEach(function (k) { res[k] = bkMergeInto(k, map[k], mode); });
    /* 백업에 '지운 기록' 키가 없어도, 이 백업에 들어 있는 항목은 되살아나도록 미리 걷어낸다 */
    if (BK_IDS && res['trip.deleted.v1']) { res['trip.deleted.v1'] = bkStripTomb(res['trip.deleted.v1'], BK_IDS); }
    return res;
  }
  function bkWhenText(iso) {
    if (!iso) { return '저장 날짜 모름'; }
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return '저장 날짜 모름'; }
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 저장';
  }
  function bkSetMode(mode) {
    BK_MODE = (mode === 'replace') ? 'replace' : 'merge';
    var seg = $('bkMode');
    if (seg) {
      var bs = seg.querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) {
        bs[i].setAttribute('aria-pressed', bs[i].getAttribute('data-mode') === BK_MODE ? 'true' : 'false');
      }
    }
    setTxt('bkModeNote', BK_MODE === 'replace'
      ? '백업에 담긴 항목으로 바꿔요. 백업에 없는 항목은 지금 것을 그대로 둬요.'
      : '지금 데이터에 백업에만 있는 항목을 더해요. 같은 항목은 지금 것을 그대로 둬요.');
  }
  function bkRenderPreview() {
    if (!BK_PARSED) { return; }
    var box = $('bkPrev');
    if (!box) { return; }
    bkErr('');
    var s0 = bkStats(bkCollect().data);
    var s1 = bkStats(bkResultMap(BK_PARSED.map, BK_MODE));
    var rows = [];
    function line(label, a, b, unit) {
      if (!a && !b) { return; }
      var d = b - a, tail = '';
      if (d > 0) { tail = '<i>+' + d + '</i>'; }
      else if (d < 0) { tail = '<i>−' + Math.abs(d) + '</i>'; }
      rows.push('<li><span>' + label + '</span><b>' + b + unit + tail + '</b></li>');
    }
    line('자주 가는 길', s0.routes, s1.routes, '개');
    line('일정', s0.plans, s1.plans, '개');
    line('가계부', s0.ledger, s1.ledger, '건');
    line('준비물', s0.packs, s1.packs, '개');
    line('찜한 곳', s0.favs, s1.favs, '곳');
    if (s0.car || s1.car) {
      rows.push('<li><span>내 차 설정</span><b>' + (s1.car ? '포함' : '없음') + '</b></li>');
    }
    rows.push('<li class="is-empty"><span>백업에 담긴 항목</span><b>' + BK_PARSED.count + '개</b></li>');
    if (BK_PARSED.bad) {
      rows.push('<li class="is-empty"><span>읽지 못해 건너뛴 항목</span><b>' + BK_PARSED.bad + '개</b></li>');
    }
    var list = $('bkPrevRows');
    if (list) { list.innerHTML = rows.join(''); }
    setTxt('bkPrevName', BK_FILE || '백업 파일');
    setTxt('bkPrevWhen', bkWhenText(BK_PARSED.exportedAt));
    bkSetMode(BK_MODE);
    box.hidden = false;
    /* 파일을 고르면 미리보기·복원 버튼이 바로 보이게 시트를 그쪽으로 내린다 */
    try {
      var pan = $('bkPanel');
      if (pan && pan.scrollTop !== undefined) { pan.scrollTop = Math.max(0, box.offsetTop - 40); }
    } catch (e) {}
  }
  function bkErr(msg) {
    var el = $('bkErr');
    if (!el) { if (msg) { toast(msg); } return; }
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false; el.textContent = msg;
  }
  function bkSyncNow() {
    var st = bkStats(bkCollect().data);
    setTxt('bkNowTx', bkStatShort(st));
    setTxt('acRowBackupSub', bkStatShort(st, 3));
  }
  function bkClear() {
    BK_PARSED = null; BK_IDS = null; BK_FILE = ''; BK_MODE = 'merge';
    var p = $('bkPrev'); if (p) { p.hidden = true; }
    var list = $('bkPrevRows'); if (list) { list.innerHTML = ''; }
    bkSetMode('merge');
    bkErr('');
  }
  function bkReload() {
    try { sessionStorage.setItem('yeoga.splash.skip', '1'); } catch (e) {}
    try { location.reload(); } catch (e) { try { location.href = location.href; } catch (e2) {} }
  }
  function bkApply() {
    if (!BK_PARSED) { return; }
    var map = BK_PARSED.map, ok = 0, fail = 0;
    Object.keys(map).forEach(function (k) {
      var v;
      try { v = bkMergeInto(k, map[k], BK_MODE); } catch (e) { fail++; return; }
      if (typeof v !== 'string') { return; }
      if (!bkPut(k, v)) { fail++; return; }
      markLocalWrite(k);   /* 로그인 상태면 계정 쪽 예전 값이 이 복원을 덮지 않게 */
      ok++;
    });
    /* 백업에 없는 '지운 항목' 기록도 걷어낸다 — 방금 복원한 항목이 지운 것으로 남아 숨지 않게 */
    (function () {
      if (!BK_IDS) { return; }
      var cur = bkGet('trip.deleted.v1');
      if (!cur) { return; }
      var next = bkStripTomb(cur, BK_IDS);
      if (next !== cur && bkPut('trip.deleted.v1', next)) { markLocalWrite('trip.deleted.v1'); }
    })();
    tombRefresh();         /* 지운 항목 메모리 사본을 다시 읽는다 */
    if (!ok) { bkErr('복원하지 못했어요. 저장 공간을 확인하고 다시 해 주세요.'); return; }
    if (fail) { bkErr(ok + '개는 복원했어요. ' + fail + '개는 저장 공간이 부족해 넣지 못했어요.'); return; }
    BK_PARSED = null;
    toast(ok + '개 항목을 복원했어요');
    setTimeout(bkReload, 800);
  }
  function bkFileChosen(fin) {
    var file = fin && fin.files && fin.files[0];
    try { if (fin) { fin.value = ''; } } catch (e) {}
    if (!file) { return; }
    bkClear();
    if (file.size > BK_MAX_FILE) { bkErr(bkErrText('big')); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var res = bkParseText(String(reader.result || ''));
      if (res && res.err) { bkErr(bkErrText(res.err)); return; }
      BK_PARSED = res; BK_IDS = bkBackupIds(res.map); BK_FILE = String(file.name || ''); BK_MODE = 'merge';
      bkRenderPreview();
    };
    reader.onerror = function () { bkErr('파일을 읽지 못했어요. 파일을 다시 골라 주세요.'); };
    reader.readAsText(file);
  }
  function bkOpen() {
    var sh = $('bkSheet');
    if (!sh) { return; }
    sheetSwapClose('quickSheet'); sheetSwapClose('pwaSheet'); sheetSwapClose('profSheet');
    bkClear();
    bkSyncNow();
    bkShareInit();
    sh.hidden = false;
    var row = $('acRowBackup');
    if (row) { row.setAttribute('aria-expanded', 'true'); }
    var pan = $('bkPanel');
    if (pan && pan.focus) { try { pan.focus(); } catch (e) {} }
    sheetHistPush('bkSheet');
  }
  function bkClose() {
    var sh = $('bkSheet');
    if (sh) { sh.hidden = true; }
    var row = $('acRowBackup');
    if (row) { row.setAttribute('aria-expanded', 'false'); }
    sheetHistPop('bkSheet');
  }
  (function bkBind() {
    var row = $('acRowBackup'); if (row) { row.addEventListener('click', bkOpen); }
    var x = $('bkX'); if (x) { x.addEventListener('click', bkClose); }
    var mask = $('bkSheet');
    if (mask) { mask.addEventListener('click', function (ev) { if (ev.target === mask) { bkClose(); } }); }
    var ex = $('bkExport'); if (ex) { ex.addEventListener('click', bkDoExport); }
    var sh = $('bkShare');
    if (sh) { sh.addEventListener('click', function () { try { bkShareFile(); } catch (e) {} }); }
    var im = $('bkImport'), fin = $('backupFileIn');
    if (im && fin) {
      im.addEventListener('click', function () { try { fin.value = ''; } catch (e) {} fin.click(); });
      fin.addEventListener('change', function () { bkFileChosen(fin); });
    }
    var seg = $('bkMode');
    if (seg) {
      seg.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('button[data-mode]') : null;
        if (!b) { return; }
        bkSetMode(b.getAttribute('data-mode'));
        if (BK_PARSED) { bkRenderPreview(); }
      });
    }
    var ca = $('bkCancel'); if (ca) { ca.addEventListener('click', bkClear); }
    var ap = $('bkApply'); if (ap) { ap.addEventListener('click', bkApply); }
    document.addEventListener('keydown', function (ev) {
      if (!ev || ev.key !== 'Escape') { return; }
      var s = $('bkSheet');
      if (s && !s.hidden) { bkClose(); }
    });
    bkSyncNow();
  })();

  /* 항공 추가 비용(공항 접근비·수하물) & 비교 결과 이미지 저장/공유 */
  (function () {
    var aa = $('chipAirAccess'), ab = $('chipAirBag');
    if (aa) {
      aa.addEventListener('click', function () {
        S.trip.airAccess = !S.trip.airAccess;
        aa.setAttribute('aria-pressed', S.trip.airAccess ? 'true' : 'false');
        aa.classList.toggle('is-on', !!S.trip.airAccess);
        render();
        pushUrl();
      });
    }
    if (ab) {
      ab.addEventListener('click', function () {
        S.trip.airBag = !S.trip.airBag;
        ab.setAttribute('aria-pressed', S.trip.airBag ? 'true' : 'false');
        ab.classList.toggle('is-on', !!S.trip.airBag);
        render();
        pushUrl();
      });
    }
    /* ---------- 비교 결과 이미지 카드 — 4:5(1080×1350) · 1:1(1080×1080) ---------- */
    var btnImg = $('shareResultImg');
    var SCARD = {
      sheet: $('shareCardSheet'), cv: $('shareCardCanvas'), hint: $('shareCardHint'),
      btnShare: $('shareCardShare'), btnSave: $('shareCardSave'),
      ratio: '4:5', blob: null, file: null, open: false, seq: 0
    };
    var SC_ICON = {
      car: 'img/modes/car.png', ev: 'img/modes/ev.png', taxi: 'img/modes/taxi.png',
      cbus: 'img/modes/cbus.png', bus: 'img/modes/bus.png', sub: 'img/modes/sub.png',
      ktx: 'img/modes/ktx.png', srt: 'img/modes/srt.png', air: 'img/modes/air.png'
    };
    var SC_SRC = { live: '실시간 조회', official: '공시 요금', avg: '예상 요금', custom: '내 차 설정' };
    var SC_IMG = {};

    function scLoadImg(src) {
      if (!src) { return Promise.resolve(null); }
      if (SC_IMG.hasOwnProperty(src)) { return Promise.resolve(SC_IMG[src]); }
      return new Promise(function (res) {
        var im = new Image();
        im.onload = function () { SC_IMG[src] = im; res(im); };
        im.onerror = function () { SC_IMG[src] = null; res(null); };
        im.src = src;
      });
    }

    function scFam() {
      var f = '';
      try { f = getComputedStyle(document.body).fontFamily || ''; } catch (e) {}
      return f || "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
    }

    function scFont(ctx, weight, size, fam) { ctx.font = weight + ' ' + size + 'px ' + fam; }

    /* 글자가 넘치면 폭에 맞춰 줄이고, 그래도 넘치면 끝을 …로 자른다 */
    function scFit(ctx, text, maxW, size, minSize, weight, fam) {
      text = String(text == null ? '' : text);
      var s = size;
      for (; s > minSize; s -= 2) {
        scFont(ctx, weight, s, fam);
        if (ctx.measureText(text).width <= maxW) { return { t: text, s: s }; }
      }
      scFont(ctx, weight, minSize, fam);
      if (ctx.measureText(text).width <= maxW) { return { t: text, s: minSize }; }
      return { t: scClip(ctx, text, maxW), s: minSize };
    }

    function scClip(ctx, text, maxW) {
      text = String(text || '');
      var cut = text;
      while (cut.length > 1 && ctx.measureText(cut + '…').width > maxW) { cut = cut.slice(0, -1); }
      return cut + '…';
    }

    function scRR(ctx, x, y, w, h, r) {
      var rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    /* 브랜드 마크 — brand/mwota-mark.svg와 같은 두 갈래 길 */
    function scMark(ctx, x, y, s) {
      var k = s / 64;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      ctx.lineCap = 'round';
      ctx.lineWidth = 3.68;
      /* 시그니처 한 줄기 그라데이션 — 블루 42 : 민트 58, 54% 스카이(#40C0D2)를 거쳐 66%부터 민트, brand/mwota-mark.svg와 같다 */
      var g = ctx.createLinearGradient(13, 18, 51.5, 45);
      g.addColorStop(0, '#4A8DF6'); g.addColorStop(0.32, '#4A8DF6'); g.addColorStop(0.54, '#40C0D2'); g.addColorStop(0.66, '#2DD4BF'); g.addColorStop(1, '#21C79C');
      ctx.strokeStyle = g; ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(16.46, 18.94); ctx.lineTo(26.5, 18.94);
      ctx.bezierCurveTo(34.5, 18.94, 35.5, 31.14, 43, 31.14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16.46, 44.6); ctx.lineTo(26.5, 44.6);
      ctx.bezierCurveTo(34.5, 44.6, 35.5, 31.14, 43, 31.14);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(16.46, 18.94, 3.85, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(16.46, 44.6, 3.85, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(47.37, 31.14, 4.85, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    function scIcon(ctx, key, x, y, s, tileBg) {
      if (tileBg) {
        scRR(ctx, x, y, s, s, s * 0.28);
        ctx.fillStyle = tileBg;
        ctx.fill();
      }
      var im = SC_ICON[key] ? SC_IMG[SC_ICON[key]] : null;
      if (im) {
        var pad = s * 0.13;
        ctx.drawImage(im, x + pad, y + pad, s - pad * 2, s - pad * 2);
      }
    }

    /* 카드에 올릴 세 가지 — 가장 저렴 · 가장 빠름 · 내 차 (겹치면 다음 후보로) */
    function scPicks(trip) {
      var opts = (trip.core || trip.options || []).slice();
      var byKey = {}, i;
      for (i = 0; i < opts.length; i++) { byKey[opts[i].key] = opts[i]; }
      var cheapest = opts[0], fastest = opts[0];
      for (i = 0; i < opts.length; i++) {
        if (opts[i].cost < cheapest.cost) { cheapest = opts[i]; }
        if (opts[i].time < fastest.time) { fastest = opts[i]; }
      }
      var byCost = opts.slice().sort(function (a, b) { return a.cost - b.cost; });
      var out = [], used = {};
      function add(o, label, hero) {
        if (!o || used[o.key]) { return false; }
        used[o.key] = 1;
        out.push({ o: o, label: label, hero: !!hero });
        return true;
      }
      if (cheapest.key === fastest.key) { add(cheapest, '가장 저렴 · 가장 빠름', true); }
      else { add(cheapest, '가장 저렴', true); add(fastest, '가장 빠름', false); }
      if (!add(byKey.car, '내 차', false) && out.length < 3) {
        var minPer = null;
        if (trip.people > 1) {
          for (i = 0; i < opts.length; i++) {
            if (!used[opts[i].key] && (!minPer || opts[i].perPerson < minPer.perPerson)) { minPer = opts[i]; }
          }
        }
        if (!add(minPer, '1인 최저', false)) {
          for (i = 0; i < byCost.length; i++) {
            if (!used[byCost[i].key]) { add(byCost[i], '2번째 저렴', false); break; }
          }
        }
      }
      for (i = 0; i < byCost.length && out.length < 3; i++) {
        if (!used[byCost[i].key]) { add(byCost[i], '다음 순위', false); }
      }
      return out;
    }

    /* 금액이 무엇을 기준으로 나온 값인지 — 화면의 요금 출처 배지와 같은 기준(priceSrcOf)을 쓴다.
       카드 안에서는 폭이 좁아 조금 짧게 적는다. */
    var SC_SRC_SHORT = { live: '실시간 조회', official: '공식 요금', avg: '예상 요금', custom: '직접 입력' };
    function scBasis(o) {
      if (!o) { return ''; }
      if (typeof priceSrcOf === 'function') {
        try {
          var st = priceSrcOf(o.key, o);
          if (st && SC_SRC_SHORT[st]) { return SC_SRC_SHORT[st]; }
        } catch (e) {}
      }
      if (o.src && SC_SRC_SHORT[o.src]) { return SC_SRC_SHORT[o.src]; }
      if (o.key === 'taxi') { return o.liveOn ? SC_SRC_SHORT.live : SC_SRC_SHORT.avg; }
      if (o.key === 'car' || o.key === 'ev' || o.key === 'air') { return SC_SRC_SHORT.avg; }
      if (o.key === 'cbus' || o.key === 'sub' || o.key === 'ktx' || o.key === 'srt' || o.key === 'bus') { return SC_SRC_SHORT.official; }
      return SC_SRC_SHORT.avg;
    }

    function scToday() {
      var d = new Date();
      return d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2);
    }

    function scFileName(ratio) {
      var d = new Date();
      var ds = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      return 'mwota-' + (ratio === '1:1' ? '1x1' : '4x5') + '-' + ds + '.png';
    }

    function scDraw(cv, ratio) {
      var W = 1080, H = ratio === '1:1' ? 1080 : 1350, M = 72, big = H > W;
      var L = big
        ? { ly: 64, ls: 76, word: 46, lineY: 180, routeY: 284, routeS: 58, routeMin: 34,
            chipY: 322, chipH: 48, chipS: 25, sec1Y: 414, cardY: 448, cardH: 240, nameSize: 36,
            priceSize: 54, priceY: 172, divY: 192, badgeH: 30, badgeS: 18, rowTimeSize: 24,
            secGap: 58, listGap: 24, rowH: 60, rowHMax: 76, rowGap: 10, footLine: 1204, footSize: 24, dateSize: 21, noteSize: 20 }
        : { ly: 52, ls: 68, word: 42, lineY: 152, routeY: 236, routeS: 52, routeMin: 32,
            chipY: 270, chipH: 44, chipS: 23, sec1Y: 360, cardY: 384, cardH: 224, nameSize: 32,
            priceSize: 46, priceY: 160, divY: 172, badgeH: 28, badgeS: 17, rowTimeSize: 22,
            secGap: 48, listGap: 18, rowH: 50, rowHMax: 62, rowGap: 8, footLine: 936, footSize: 22, dateSize: 20, noteSize: 19 };

      cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');
      var fam = scFam();
      var cs = getComputedStyle(document.documentElement);
      function v(n, f) { var x = (cs.getPropertyValue(n) || '').trim(); return x || f; }
      var dark = document.documentElement.getAttribute('data-mode') === 'dark';
      var ACC = v('--accent', '#FFC93C'), ACCD = v('--accent-deep', '#FF8500');
      var ACCB = v('--accent-bg', '#FFF8E1'), ACCB2 = v('--accent-bg2', '#FFEFC2');
      var ACCL = v('--accent-line', '#FFD36B');
      var ACCI = v('--accent-ink', '#7A4A00'), ACCI2 = v('--accent-ink-2', '#B45309');
      var INK = dark ? '#F3F5F9' : '#111827', INK2 = dark ? '#C3CBD9' : '#4B5563';
      var INK3 = dark ? '#94A3B8' : '#8A93A0';
      var LINEC = dark ? 'rgba(255,255,255,.10)' : '#E8EBF0';
      var CARD = dark ? '#151D2C' : '#FFFFFF', BG = dark ? '#0B1220' : '#FFFFFF';
      var SOFT = dark ? 'rgba(255,255,255,.07)' : '#F2F4F8';
      var TILE = dark ? 'rgba(255,255,255,.08)' : '#FFFFFF';

      var trip = calcTrip(buildTripInput());
      var rp = (typeof shareRouteParts === 'function') ? shareRouteParts() : { from: '', via: '', to: '' };
      var from = rp.from || '', to = rp.to || '';
      var sum = (typeof routeSummary === 'function' && routeSummary()) || '';
      if ((!from || !to) && sum) {
        var bits = sum.split('→').map(function (s) { return s.replace(/^\s+|\s+$/g, ''); }).filter(Boolean);
        if (!from) { from = bits[0] || ''; }
        if (!to) { to = bits[bits.length - 1] || ''; }
      }
      from = from || '출발지';
      to = to || '도착지';
      var viaNames = [];
      if (typeof GEO_VIAS !== 'undefined' && GEO_VIAS && GEO_VIAS.length) {
        for (var vi = 0; vi < GEO_VIAS.length; vi++) { if (GEO_VIAS[vi] && GEO_VIAS[vi].name) { viaNames.push(GEO_VIAS[vi].name); } }
      } else if (rp.via) {
        viaNames.push(rp.via);
      }

      /* 배경 — 바탕에 테마색 빛을 아주 옅게 */
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalAlpha = dark ? 0.20 : 0.16;
      var rg = ctx.createRadialGradient(W * 0.9, -40, 20, W * 0.9, -40, W * 0.95);
      rg.addColorStop(0, ACC);
      rg.addColorStop(0.55, ACCB);
      rg.addColorStop(1, BG);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H * 0.62);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = dark ? 0.12 : 0.10;
      var rg2 = ctx.createRadialGradient(40, H + 60, 10, 40, H + 60, W * 0.7);
      rg2.addColorStop(0, ACCD);
      rg2.addColorStop(1, BG);
      ctx.fillStyle = rg2;
      ctx.fillRect(0, H * 0.55, W, H * 0.45);
      ctx.restore();

      /* 상단 — 로고·이름, 오른쪽에 한 줄 소개 */
      scMark(ctx, M, L.ly, L.ls);
      scFont(ctx, '900', L.word, fam);
      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('뭐타', M + L.ls + 22, L.ly + L.ls * 0.70);
      ctx.beginPath();
      ctx.arc(M + L.ls + 24 + (big ? 96 : 88), L.ly + L.ls * 0.66, big ? 7 : 6, 0, 6.2832);
      ctx.fillStyle = ACCD;
      ctx.fill();
      scFont(ctx, '700', big ? 24 : 22, fam);
      ctx.fillStyle = INK3;
      ctx.textAlign = 'right';
      ctx.fillText('이동 비용 비교', W - M, L.ly + L.ls * 0.66);
      ctx.textAlign = 'left';

      ctx.fillStyle = LINEC;
      ctx.fillRect(M, L.lineY, W - M * 2, 1.5);
      ctx.fillStyle = ACCD;
      ctx.fillRect(M, L.lineY - 1.5, 96, 4.5);

      /* 구간 */
      var routeY = L.routeY, size = L.routeS, wF = 0, wA = 0, wT = 0, arrow = ' → ';
      for (; size >= L.routeMin; size -= 2) {
        scFont(ctx, '800', size, fam);
        wF = ctx.measureText(from).width;
        wA = ctx.measureText(arrow).width;
        wT = ctx.measureText(to).width;
        if (wF + wA + wT <= W - M * 2) { break; }
      }
      if (wF + wA + wT > W - M * 2) {
        /* 긴 주소는 반씩이 아니라 글자 길이에 비례해 나눠 자른다 */
        var availW = W - M * 2 - wA;
        var share = wF / (wF + wT);
        var allocF = Math.max(availW * 0.34, Math.min(availW * 0.66, availW * share));
        from = scClip(ctx, from, allocF);
        to = scClip(ctx, to, availW - allocF);
        wF = ctx.measureText(from).width;
        wT = ctx.measureText(to).width;
      }
      ctx.fillStyle = INK;
      ctx.fillText(from, M, routeY);
      ctx.fillStyle = ACCI2;
      ctx.fillText(arrow, M + wF, routeY);
      ctx.fillStyle = INK;
      ctx.fillText(to, M + wF + wA, routeY);

      /* 조건 칩 — 편도/왕복 · 인원 · 거리 · 경유 */
      var chips = [trip.round ? '왕복' : '편도', trip.people + '명', comma(trip.dist) + 'km'];
      if (viaNames.length === 1) { chips.push('경유 ' + viaNames[0]); }
      else if (viaNames.length > 1) { chips.push('경유 ' + viaNames.length + '곳'); }
      var cy = L.chipY, ch = L.chipH, chipS = L.chipS, cx = M;
      scFont(ctx, '800', chipS, fam);
      for (var ci = 0; ci < chips.length; ci++) {
        var cw = ctx.measureText(chips[ci]).width + 38;
        if (cx + cw > W - M) { break; }
        scRR(ctx, cx, cy, cw, ch, ch / 2);
        ctx.fillStyle = ACCB;
        ctx.fill();
        ctx.strokeStyle = ACCL;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = ACCI2;
        ctx.fillText(chips[ci], cx + 19, cy + ch / 2 + chipS * 0.36);
        cx += cw + 10;
      }

      /* 섹션 제목 */
      function section(text, right, y, size) {
        ctx.fillStyle = ACCD;
        ctx.fillRect(M, y - size * 0.72, 5, size * 0.86);
        scFont(ctx, '800', size, fam);
        ctx.fillStyle = INK3;
        ctx.textAlign = 'left';
        ctx.fillText(text, M + 16, y);
        if (right) {
          ctx.textAlign = 'right';
          ctx.fillText(right, W - M, y);
          ctx.textAlign = 'left';
        }
      }

      /* 핵심 세 장 */
      var picks = scPicks(trip);
      var n = Math.max(1, picks.length);
      var gap = 20;
      var cardW = (W - M * 2 - gap * (n - 1)) / n;
      var cardY = L.cardY, cardH = L.cardH;
      section('핵심 비교', '', L.sec1Y, big ? 23 : 21);

      for (var pi = 0; pi < picks.length; pi++) {
        var pk = picks[pi], o = pk.o;
        var x = M + pi * (cardW + gap);
        scRR(ctx, x, cardY, cardW, cardH, 26);
        ctx.fillStyle = pk.hero ? ACCB : CARD;
        ctx.fill();
        ctx.lineWidth = pk.hero ? 2 : 1.2;
        ctx.strokeStyle = pk.hero ? ACCL : LINEC;
        ctx.stroke();

        var lbl = scFit(ctx, pk.label, cardW - 92, big ? 21 : 19, 15, '800', fam);
        ctx.fillStyle = pk.hero ? ACCI2 : INK3;
        ctx.fillText(lbl.t, x + 24, cardY + (big ? 42 : 38));

        var icoS = big ? 42 : 40;
        scIcon(ctx, o.key, x + cardW - 24 - icoS, cardY + (big ? 20 : 18), icoS, TILE);

        scFont(ctx, '900', L.nameSize, fam);
        var nm = scFit(ctx, o.name, cardW - 48, L.nameSize, big ? 22 : 20, '900', fam);
        ctx.fillStyle = INK;
        ctx.fillText(nm.t, x + 24, cardY + (big ? 106 : 100));

        var pr = scFit(ctx, manText1(o.cost), cardW - 48, L.priceSize, 26, '900', fam);
        ctx.fillStyle = INK;
        ctx.fillText(pr.t, x + 24, cardY + L.priceY);

        ctx.fillStyle = LINEC;
        ctx.fillRect(x + 24, cardY + L.divY, cardW - 48, 1);

        /* 시간 + 요금 기준 배지 */
        var rowBase = cardY + cardH - (big ? 18 : 18);
        var basis = scBasis(o);
        scFont(ctx, '800', L.badgeS - 1, fam);
        var bw = basis ? ctx.measureText(basis).width + 20 : 0;
        if (bw > cardW - 48 - 92) { basis = ''; bw = 0; }
        var tm = scFit(ctx, timeText(o.time), cardW - 48 - (basis ? bw + 10 : 0), L.rowTimeSize, 16, '700', fam);
        ctx.fillStyle = INK2;
        ctx.fillText(tm.t, x + 24, rowBase);
        if (basis) {
          var bx = x + cardW - 24 - bw, by = rowBase - L.badgeH + (big ? 8 : 8);
          scRR(ctx, bx, by, bw, L.badgeH, L.badgeH / 2);
          ctx.fillStyle = pk.hero ? ACCB2 : SOFT;
          ctx.fill();
          scFont(ctx, '800', L.badgeS - 1, fam);
          ctx.fillStyle = pk.hero ? ACCI : INK2;
          ctx.textAlign = 'center';
          ctx.fillText(basis, bx + bw / 2, by + L.badgeH * 0.71);
          ctx.textAlign = 'left';
        }
      }

      /* 수단별 전체 비교 — 요금 낮은 순, 카드에 다 못 넣은 수단은 개수로 표시 */
      var all = (trip.core || trip.options || []).slice().sort(function (a, b) { return a.cost - b.cost; });
      var secY = cardY + cardH + L.secGap;
      var listY = secY + L.listGap;
      var avail = L.footLine - 18 - listY;
      var rowsFit = Math.max(1, Math.floor((avail + L.rowGap) / (L.rowH + L.rowGap)));
      rowsFit = Math.min(rowsFit, all.length);
      var rowH = L.rowH;
      /* 수단이 적으면 줄을 조금 키워 카드 아래가 비지 않게 */
      if (all.length && all.length <= rowsFit) {
        rowH = Math.max(L.rowH, Math.min(L.rowHMax, (avail - 10 - (all.length - 1) * L.rowGap) / all.length));
      }
      section('수단별 비교', all.length + '개 수단' + (all.length > rowsFit ? ' · ' + rowsFit + '개 표시' : ''), secY, big ? 23 : 21);
      for (var ri = 0; ri < rowsFit; ri++) {
        var ro = all[ri];
        var ry = listY + ri * (rowH + L.rowGap);
        scRR(ctx, M, ry, W - M * 2, rowH, 16);
        ctx.fillStyle = ro.isCheapest ? ACCB : CARD;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = ro.isCheapest ? ACCL : LINEC;
        ctx.stroke();

        var icoR = big ? 38 : 34;
        scIcon(ctx, ro.key, M + 16, ry + (rowH - icoR) / 2, icoR, TILE);

        var nameX = M + (big ? 68 : 62);
        var priceTxt = manText1(ro.cost);
        scFont(ctx, '900', big ? 31 : 28, fam);
        var pw = ctx.measureText(priceTxt).width;
        var timeTxt = timeText(ro.time);
        scFont(ctx, '700', big ? 23 : 21, fam);
        var tw = ctx.measureText(timeTxt).width;
        var nameMax = W - M - 24 - pw - 18 - tw - 16 - nameX;

        scFont(ctx, '800', big ? 29 : 26, fam);
        var rn = scFit(ctx, ro.name, nameMax, big ? 29 : 26, 17, '800', fam);
        ctx.textAlign = 'left';
        if (trip.people > 1) {
          ctx.fillStyle = INK;
          ctx.fillText(rn.t, nameX, ry + rowH / 2 - 1);
          scFont(ctx, '700', big ? 19 : 18, fam);
          ctx.fillStyle = INK3;
          var sub = scFit(ctx, '1인 ' + manText1(ro.perPerson), nameMax, big ? 19 : 18, 14, '700', fam);
          ctx.fillText(sub.t, nameX, ry + rowH / 2 + 20);
        } else {
          ctx.fillStyle = INK;
          ctx.fillText(rn.t, nameX, ry + rowH / 2 + (big ? 10 : 9));
        }

        var midY = ry + rowH / 2 + (trip.people > 1 ? 0 : (big ? 10 : 9));
        scFont(ctx, '700', big ? 23 : 21, fam);
        ctx.fillStyle = INK2;
        ctx.textAlign = 'right';
        ctx.fillText(timeTxt, W - M - 24 - pw - 18, midY);
        scFont(ctx, '900', big ? 32 : 29, fam);
        ctx.fillStyle = INK;
        ctx.fillText(priceTxt, W - M - 24, midY + (trip.people > 1 ? 1 : 1));
        ctx.textAlign = 'left';
      }

      /* 하단 — 출처 워터마크 */
      ctx.fillStyle = LINEC;
      ctx.fillRect(M, L.footLine, W - M * 2, 1.5);
      var fy = L.footLine + (big ? 52 : 46);
      scMark(ctx, M, fy - 24, 32);
      scFont(ctx, '800', L.footSize, fam);
      ctx.fillStyle = INK2;
      ctx.textAlign = 'left';
      ctx.fillText('뭐타 · 내 차·대중교통·KTX 비용 비교', M + 44, fy);
      scFont(ctx, '700', L.dateSize, fam);
      ctx.fillStyle = INK3;
      ctx.textAlign = 'right';
      ctx.fillText(scToday() + ' 기준', W - M, fy);
      ctx.textAlign = 'left';
      scFont(ctx, '600', L.noteSize, fam);
      ctx.fillStyle = INK3;
      ctx.fillText('실제 예매·주행 환경에 따라 금액이 달라질 수 있어요', M, fy + (big ? 38 : 34));
    }

    function scReady() {
      var fonts = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function () {}) : Promise.resolve();
      var icons = Object.keys(SC_ICON).map(function (k) { return scLoadImg(SC_ICON[k]); });
      return Promise.all([fonts, Promise.all(icons)]);
    }

    function scRender(ratio) {
      var my = ++SCARD.seq;
      return scReady().then(function () {
        if (my !== SCARD.seq) { return null; }
        scDraw(SCARD.cv, ratio);
        return new Promise(function (res) {
          SCARD.cv.toBlob(function (b) {
            if (my !== SCARD.seq) { res(null); return; }
            SCARD.blob = b;
            SCARD.file = b ? new File([b], scFileName(ratio), { type: 'image/png' }) : null;
            res(b);
          }, 'image/png');
        });
      });
    }

    function scBusy(on) {
      if (SCARD.btnShare) { SCARD.btnShare.disabled = !!on; }
      if (SCARD.btnSave) { SCARD.btnSave.disabled = !!on; }
    }

    function scSyncRatio() {
      if (!SCARD.sheet) { return; }
      var btns = SCARD.sheet.querySelectorAll('[data-ratio]');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-ratio') === SCARD.ratio;
        btns[i].classList.toggle('is-on', on);
        btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (SCARD.hint) {
        SCARD.hint.textContent = SCARD.ratio === '1:1'
          ? '피드·카톡 프로필에 올리기 좋은 정사각형이에요.'
          : '인스타그램 스토리·카카오톡에 꽉 차게 올라가요.';
      }
    }

    function scOpen() {
      if (!SCARD.sheet) { return; }
      SCARD.open = true;
      SCARD.sheet.hidden = false;
      scSyncRatio();
      scBusy(true);
      scRender(SCARD.ratio).then(function (b) { if (b) { scBusy(false); } });
    }

    function scClose() {
      if (SCARD.sheet) { SCARD.sheet.hidden = true; }
      SCARD.open = false;
    }

    function scDownload() {
      if (!SCARD.blob) { return; }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(SCARD.blob);
      a.download = scFileName(SCARD.ratio);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      toast('이미지를 저장했어요');
    }

    function scShare() {
      if (!SCARD.file) { return; }
      var can = false;
      try {
        can = !!(navigator.share && (!navigator.canShare || navigator.canShare({ files: [SCARD.file] })));
      } catch (e) { can = false; }
      if (can) {
        navigator.share({
          files: [SCARD.file],
          title: '뭐타 비교 결과',
          text: '뭐타에서 비교한 이동 비용이에요.'
        }).then(function () { scClose(); }).catch(function (err) {
          /* 사용자가 공유창을 닫은 게 아니라면, 저장으로라도 남긴다 */
          if (err && err.name === 'AbortError') { return; }
          scDownload();
        });
      } else {
        scDownload();
      }
    }

    if (btnImg) { btnImg.addEventListener('click', scOpen); }

    if (SCARD.sheet) {
      SCARD.sheet.addEventListener('click', function (e) { if (e.target === SCARD.sheet) { scClose(); } });
      var scx = $('shareCardX');
      if (scx) { scx.addEventListener('click', scClose); }
      var rb = SCARD.sheet.querySelectorAll('[data-ratio]');
      for (var rbi = 0; rbi < rb.length; rbi++) {
        rb[rbi].addEventListener('click', function () {
          var r = this.getAttribute('data-ratio');
          if (!r || r === SCARD.ratio) { return; }
          SCARD.ratio = r;
          scSyncRatio();
          scBusy(true);
          scRender(r).then(function (b) { if (b) { scBusy(false); } });
        });
      }
      if (SCARD.btnSave) { SCARD.btnSave.addEventListener('click', scDownload); }
      if (SCARD.btnShare) { SCARD.btnShare.addEventListener('click', scShare); }
    }

    /* 같은 페이지에서 검증할 때 쓰는 최소 창구 */
    if (typeof window !== 'undefined') {
      window.__shareCard = {
        open: function () { scOpen(); return SCARD.ratio; },
        close: scClose,
        ratio: function (r) {
          if (!r) { return SCARD.ratio; }
          SCARD.ratio = r;
          scSyncRatio();
          scBusy(true);
          return scRender(r).then(function (b) { if (b) { scBusy(false); } return b ? b.size : 0; });
        },
        size: function () {
          return {
            w: SCARD.cv.width, h: SCARD.cv.height, ratio: SCARD.ratio,
            blob: SCARD.blob ? SCARD.blob.size : 0,
            file: SCARD.file ? SCARD.file.name : ''
          };
        },
        png: function () { return SCARD.cv.toDataURL('image/png'); },
        state: function () {
          return {
            open: SCARD.open, ratio: SCARD.ratio,
            hidden: SCARD.sheet ? SCARD.sheet.hidden : null,
            share: !!(SCARD.btnShare && !SCARD.btnShare.disabled),
            save: !!(SCARD.btnSave && !SCARD.btnSave.disabled)
          };
        }
      };
    }
  })();

  /* 출발 시간별 비교(일반/출퇴근/심야) & 최근 검색 기록(최대 5개) */
  (function () {
    var cd = $('chipDepTime');
    if (cd) {
      var order = ['normal', 'rush', 'night'];
      var labels = { normal: '출발: 일반', rush: '출발: 출퇴근(+20%)', night: '출발: 심야(할증)' };
      var syncDep = function () {
        var cur = S.trip.depTime || 'normal';
        cd.textContent = labels[cur] || '출발: 일반';
        cd.setAttribute('aria-pressed', cur !== 'normal' ? 'true' : 'false');
        cd.classList.toggle('is-on', cur !== 'normal');
      };
      syncDep();
      cd.addEventListener('click', function () {
        var cur = S.trip.depTime || 'normal';
        var nxt = order[(order.indexOf(cur) + 1) % order.length];
        S.trip.depTime = nxt;
        syncDep();
        render();
        pushUrl();
      });
    }
    var REC_KEY = 'trip.recent.v1';
    function readRecent() {
      try {
        var raw = sessGet(REC_KEY);
        var arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    }
    function renderRecent() {
      var wrap = $('recentRoutesWrap'), list = $('recentRoutesList');
      if (!wrap || !list) { return; }
      var arr = readRecent();
      if (!arr.length) { wrap.hidden = true; list.innerHTML = ''; return; }
      wrap.hidden = false;
      list.innerHTML = arr.map(function (r, idx) {
        return '<button class="chip" type="button" data-recent-idx="' + idx + '">' + escHtml(r.fn + ' → ' + r.tn) + '</button>';
      }).join('');
    }
    window.saveRecentRoute = function (f, t) {
      if (!f || !t || !f.name || !t.name || !isFinite(f.lat) || !isFinite(t.lat)) { return; }
      try {
        var arr = readRecent().filter(function (r) { return !(r.fn === f.name && r.tn === t.name); });
        arr.unshift({ fn: f.name, fla: f.lat, fln: f.lng, tn: t.name, tla: t.lat, tln: t.lng });
        if (arr.length > 5) { arr = arr.slice(0, 5); }
        sessSet(REC_KEY, JSON.stringify(arr));
        renderRecent();
      } catch (e) {}
    };
    var listEl = $('recentRoutesList');
    if (listEl) {
      listEl.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-recent-idx]') : null;
        if (!btn) { return; }
        var arr = readRecent();
        var r = arr[Number(btn.getAttribute('data-recent-idx'))];
        if (!r) { return; }
        GEO.from = { name: r.fn, addr: '', lat: r.fla, lng: r.fln, kind: '최근 검색' };
        GEO.to = { name: r.tn, addr: '', lat: r.tla, lng: r.tln, kind: '최근 검색' };
        setVias([]);
        GEO_LBL.from = ''; GEO_LBL.via = ''; GEO_LBL.to = '';
        if ($('geoFrom')) { $('geoFrom').value = r.fn; }
        if ($('geoTo')) { $('geoTo').value = r.tn; }
        if ($('bigSearchTxt')) { $('bigSearchTxt').textContent = r.fn + ' → ' + r.tn; }
        applyGeoRoute();
        toast('최근 검색 구간을 불러왔어요');
      });
    }
    renderRecent();
  })();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
