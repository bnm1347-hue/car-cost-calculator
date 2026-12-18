/* 꼬마빛 — 홈 화면 앱(PWA) 보조 스크립트
 * 화면 마크업은 건드리지 않고 네 가지만 붙인다.
 *   1) 서비스 워커 등록 (오프라인에서도 열림)
 *   2) 아이폰 사파리 확대(핀치·더블탭·두 손가락 스크롤) 막기
 *   3) 상태바 색을 화면에 맞추기 (부모 화면 크림 / 놀이 화면 어두운 밤색)
 *   4) 아이폰의 '제스처 없이는 소리 재생 불가' 잠금을 첫 터치에서 미리 풀기
 */
(function () {
  'use strict';

  var CREAM = '#FFF3E4';
  var NIGHT = '#0a101d';
  var DAY = '#eaf4ff';

  /* ---------- 1) 서비스 워커 ---------- */
  var localHost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || localHost)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    });
  }

  /* ---------- 2) 확대 방지 ---------- */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
    document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false });
  });
  document.addEventListener('touchmove', function (e) {
    if (e.touches && e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });

  /* ---------- 3) 상태바 색 ---------- */
  var meta = document.querySelector('meta[name="theme-color"]');
  var playScreen = null;

  function currentThemeName() {
    try { return localStorage.getItem('kkoma_theme') || 'night'; } catch (e) { return 'night'; }
  }
  function syncBar() {
    if (!meta || !playScreen) return;
    var playing = playScreen.classList.contains('active');
    var color = CREAM;
    if (playing) color = currentThemeName() === 'day' ? DAY : NIGHT;
    if (meta.getAttribute('content') !== color) meta.setAttribute('content', color);
  }

  /* ---------- 4) 오디오 잠금 해제 ----------
   * 앱은 new Audio() 로 소리를 만들기 때문에, 만들어진 요소를 모아 두었다가
   * 첫 터치(놀이 시작 버튼) 순간에 아주 짧게 무음 재생해 잠금을 풀어 둔다. */
  var audioEls = [];
  var NativeAudio = window.Audio;
  if (typeof NativeAudio === 'function') {
    var TrackedAudio = function (src) {
      var el = new NativeAudio(src);
      try { audioEls.push(el); } catch (e) {}
      return el;
    };
    TrackedAudio.prototype = NativeAudio.prototype;
    window.Audio = TrackedAudio;
  }

  var unlocked = false;
  function unlockAudio() {
    if (unlocked) return;
    unlocked = true;
    for (var i = 0; i < audioEls.length; i++) {
      (function (a) {
        try {
          if (!a.src || !a.paused) return;
          a.muted = true;
          var finish = function () {
            try { a.pause(); a.currentTime = 0; } catch (e) {}
            a.muted = false;
          };
          var p = a.play();
          if (p && p.then) p.then(finish, function () { a.muted = false; });
          else finish();
        } catch (e) { try { a.muted = false; } catch (_) {} }
      })(audioEls[i]);
    }
  }

  function init() {
    playScreen = document.getElementById('playScreen');
    syncBar();

    if (playScreen && window.MutationObserver) {
      new MutationObserver(syncBar).observe(playScreen, { attributes: true, attributeFilter: ['class'] });
    }
    document.addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== document) {
        if (t.id === 'themeGroup' || (t.className && String(t.className).indexOf('pill') >= 0)) {
          setTimeout(syncBar, 0);
          break;
        }
        t = t.parentNode;
      }
    }, true);

    var startBtn = document.getElementById('startBtn');
    if (startBtn) startBtn.addEventListener('click', unlockAudio, true);
    document.addEventListener('touchend', unlockAudio, { capture: true, once: true });
    document.addEventListener('click', unlockAudio, { capture: true, once: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
