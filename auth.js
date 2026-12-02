/* 뭐타 — 계정 로그인 (Firebase Authentication)
 *
 * 구글은 Firebase 가 직접, 카카오·네이버는 Cloudflare Worker(motta-auth)가 중계해
 * Firebase 커스텀 토큰으로 로그인합니다. 저장 기록은 cloud.js 가 같은 uid 아래에 동기화합니다.
 * - 비로그인 상태에서도 앱 기능은 전부 그대로 동작합니다(로그인은 선택).
 * - 로그인 상태·토큰은 Firebase SDK 가 직접 관리하고, 이 파일은 localStorage 에 아무것도 쓰지 않습니다.
 * - 팝업이 막히는 환경(인앱 웹뷰·Capacitor 등)에서는 자동으로 리디렉션 방식으로 넘어갑니다.
 * - 다른 제공자(카카오·네이버)는 아래 PROVIDERS 에 추가하면 됩니다.
 *
 * 이 파일은 ES 모듈입니다. index.html 에서 <script type="module" src="./auth.js"></script> 로 불러오고,
 * 화면 쪽은 document 의 'mwota:auth' 이벤트(detail = 상태)와 window.MwotaAuth 로 연결합니다.
 */

/* ▼▼ 파이어베이스 설정 — 프로젝트를 바꾸려면 이 객체만 고치면 됩니다 ▼▼ */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDqdoPeP7abRWL3ITJKGBdZeDkQADm7frs',
  authDomain: 'mwota-d5afa.firebaseapp.com',
  projectId: 'mwota-d5afa',
  storageBucket: 'mwota-d5afa.firebasestorage.app',
  messagingSenderId: '999550972460',
  appId: '1:999550972460:web:dec21d224ab3e5a3351789'
};
/* ▲▲ 파이어베이스 설정 ▲▲ */

const SDK_VERSION = '10.14.1';
export const SDK_BASE = 'https://www.gstatic.com/firebasejs/' + SDK_VERSION;

/* 로그인 제공자
 *   google — Firebase 가 직접 처리(팝업/리디렉션)
 *   kakao·naver — Firebase 가 기본 제공하지 않아서 Cloudflare Worker(motta-auth)가
 *                 인가 코드를 받아 프로필을 읽고 Firebase 커스텀 토큰을 만들어 줍니다.
 *                 앱은 그 토큰으로 signInWithCustomToken 합니다.
 *   apple — Firebase OAuthProvider('apple.com')로 바로 켤 수 있게 코드는 준비해 두었고,
 *           Apple 개발자 프로그램(Services ID·Key) 등록 전이라 화면에는 내지 않습니다.
 */
const RELAY_BASE = 'https://motta-auth.bnm1347-hue.workers.dev';
const PROVIDERS = {
  google: { label: '구글', mode: 'firebase' },
  kakao: { label: '카카오', mode: 'relay' },
  naver: { label: '네이버', mode: 'relay' },
  apple: { label: '애플', mode: 'firebase', oauth: 'apple.com', ready: false }
};

/* 로그인을 마치고 돌아올 앱 주소 (Worker 가 허용 목록과 대조합니다) */
const APP_NEXT = (function () {
  try {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') { return ''; }
    return location.origin + location.pathname;
  } catch (e) { return ''; }
})();

const ERR_KO = {
  'auth/popup-closed-by-user': '로그인 창을 닫아서 취소됐어요',
  'auth/cancelled-popup-request': '로그인 창이 이미 열려 있어요',
  'auth/unauthorized-domain': '이 주소에서는 로그인이 아직 허용되지 않았어요',
  'auth/operation-not-allowed': '구글 로그인이 아직 켜져 있지 않아요',
  'auth/network-request-failed': '인터넷 연결을 확인하고 다시 눌러 주세요',
  'auth/web-storage-unsupported': '이 브라우저에서는 로그인 창을 쓸 수 없어요',
  'auth/account-exists-with-different-credential': '같은 이메일로 다른 방법의 계정이 이미 있어요',
  'auth/internal-error': '로그인 중 문제가 생겼어요. 잠시 뒤 다시 눌러 주세요',
  'auth/too-many-requests': '시도가 많았어요. 잠시 뒤 다시 눌러 주세요',
  'auth/timeout': '로그인 창이 응답하지 않아 취소했어요. 다시 눌러 주세요',
  'auth/apple-not-ready': '애플 로그인은 Apple 개발자 등록 뒤에 켤 수 있어요',
  'auth/relay-web-only': '카카오·네이버 로그인은 지금은 브라우저(웹)에서만 돼요',
  'auth/relay-cancelled': '로그인을 취소했어요',
  'auth/relay-state': '로그인 요청이 만료됐어요. 다시 눌러 주세요',
  'auth/relay-code': '로그인 응답을 받지 못했어요. 다시 눌러 주세요',
  'auth/relay-provider': '카카오·네이버에서 로그인 정보를 받지 못했어요',
  'auth/relay-profile': '로그인 정보를 확인하지 못했어요',
  'auth/relay-token': '로그인 연결에 문제가 생겼어요. 잠시 뒤 다시 눌러 주세요',
  'auth/relay-server': '로그인 서버가 응답하지 않아요. 잠시 뒤 다시 눌러 주세요'
};

/* 팝업을 못 쓰는 환경에서 곧바로 리디렉션으로 보낼지 판단 */
const INAPP_UA = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|Twitter|everytimeApp|; wv\)/i;

const state = { status: 'idle', user: null, error: null, provider: 'google' };
/* 카카오·네이버에서 돌아오며 붙은 #login=… / #loginerr=… 를 처음에 한 번만 읽습니다 */
let RELAY_PENDING = readRelayHash();
let sdk = null;
let sdkPromise = null;
let restoredSignedIn = false;   /* 마지막으로 확인된 로그인 상태를 기억해 두고 먼저 알렸는지 */

/* 마지막으로 확인된 로그인 상태 — 새로고침·앱 재실행 때 화면이 '로그인 안 됨'으로 뒤집히지 않게 남겨 둡니다.
 * (Firebase 세션 자체는 SDK 가 관리하고, 이 값은 화면 표시용입니다.) */
const LAST_KEY = 'yeoga.auth.last.v1';
const LAST_MAX_AGE = 90 * 24 * 60 * 60 * 1000;   /* 90일이 지난 기억은 버립니다 */

function publicUser(u) {
  if (!u) { return null; }
  return {
    uid: u.uid || '',
    name: u.displayName || '',
    email: u.email || '',
    photo: u.photoURL || ''
  };
}

function publish(detail) {
  window.__mwotaAuth = detail;
  try {
    document.dispatchEvent(new CustomEvent('mwota:auth', { detail: detail }));
  } catch (e) { /* 아주 오래된 브라우저면 무시 */ }
}

/* 마지막으로 확인된 상태를 기억해 둡니다(로그인/로그아웃이 확정됐을 때만). */
function saveLast(status, user) {
  if (status !== 'signedIn' && status !== 'signedOut') { return; }
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({
      status: status,
      user: status === 'signedIn' ? (user || null) : null,
      t: Date.now()
    }));
  } catch (e) { /* 저장을 못 해도 로그인은 그대로 */ }
}

function readLast() {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (!raw) { return null; }
    const o = JSON.parse(raw);
    if (!o || (o.status !== 'signedIn' && o.status !== 'signedOut')) { return null; }
    if (o.status === 'signedIn' && (!o.user || !o.user.uid)) { return null; }
    if (!o.t || (Date.now() - Number(o.t)) > LAST_MAX_AGE) { return null; }
    return o;
  } catch (e) { return null; }
}

function emit(patch) {
  Object.assign(state, patch || {});
  const detail = {
    status: state.status,
    provider: state.provider,
    user: publicUser(state.user),
    error: state.error ? { code: state.error.code || '', message: errorText(state.error) } : null
  };
  saveLast(detail.status, detail.user);
  publish(detail);
}

/* 화면이 뜨자마자 마지막 상태를 먼저 알립니다 — SDK 확인 전에 '로그인 안 됨' 화면이 그려지던 깜빡임 방지. */
function publishLast() {
  const last = readLast();
  if (!last) { return false; }
  publish({
    status: last.status,
    provider: state.provider,
    user: last.user || null,
    error: null,
    restored: true
  });
  return last.status === 'signedIn';
}

function errorText(err) {
  if (!err) { return ''; }
  const code = String(err.code || '');
  if (ERR_KO[code]) { return ERR_KO[code]; }
  return '로그인하지 못했어요 (' + (code || 'unknown') + ')';
}

export async function loadSdk() {
  if (sdk) { return sdk; }
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const [appMod, authMod] = await Promise.all([
        import(SDK_BASE + '/firebase-app.js'),
        import(SDK_BASE + '/firebase-auth.js')
      ]);
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      const auth = authMod.getAuth(app);
      try { auth.languageCode = 'ko'; } catch (e) {}
      sdk = { app: app, auth: auth, api: authMod };
      return sdk;
    })().catch((err) => {
      sdkPromise = null;   // 다음에 다시 시도할 수 있게
      throw err;
    });
  }
  return sdkPromise;
}

function makeProvider(providerId, api) {
  const id = String(providerId || 'google');
  const cfg = PROVIDERS[id];
  if (!cfg) { throw new Error('unknown provider: ' + id); }
  if (id === 'google') { return new api.GoogleAuthProvider(); }
  if (cfg.oauth) { return new api.OAuthProvider(cfg.oauth); }
  throw new Error('provider not wired: ' + id);
}

/* ---------- 카카오·네이버 중계 로그인 결과 처리 ---------- */
function readRelayHash() {
  let h = '';
  try { h = String(location.hash || '').replace(/^#/, ''); } catch (e) { return null; }
  if (!h) { return null; }
  const q = {};
  h.split('&').forEach(function (part) {
    const i = part.indexOf('=');
    if (i <= 0) { return; }
    try { q[decodeURIComponent(part.slice(0, i))] = decodeURIComponent(part.slice(i + 1)); } catch (e) {}
  });
  if (q.login && q.t) { return { kind: 'login', provider: q.login, token: q.t }; }
  if (q.loginerr) { return { kind: 'error', provider: q.loginerr, code: q.code || '', msg: q.msg || '' }; }
  return null;
}

function stripRelayHash() {
  try {
    if (location.hash && /(^#|&)(login|loginerr)=/.test(location.hash)) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch (e) {}
}

/* 커스텀 토큰 안의 claims(이름·사진·이메일)를 읽습니다 — 화면 표시용 */
function tokenClaims(token) {
  try {
    const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = part + '='.repeat((4 - part.length % 4) % 4);
    const json = decodeURIComponent(Array.prototype.map.call(atob(pad), function (c) {
      return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    const obj = JSON.parse(json);
    return (obj && obj.claims) || {};
  } catch (e) { return {}; }
}

async function completeRelay(s, relay) {
  const cred = await s.api.signInWithCustomToken(s.auth, relay.token);
  const c = tokenClaims(relay.token);
  /* 커스텀 토큰 로그인은 displayName·photoURL 이 비어 있어서 프로필에서 한 번 채워 줍니다 */
  if (cred && cred.user) {
    const want = {};
    if (!cred.user.displayName && c.name) { want.displayName = String(c.name).slice(0, 40); }
    if (!cred.user.photoURL && c.photo) { want.photoURL = String(c.photo); }
    if (Object.keys(want).length) {
      try { await s.api.updateProfile(cred.user, want); } catch (e) {}
    }
  }
  emit({ status: 'signedIn', user: cred.user, provider: relay.provider, error: null });
  return cred;
}

function relayError(relay) {
  const err = new Error(relay.msg || relay.code || 'relay error');
  err.code = 'auth/relay-' + (relay.code || 'error');
  return err;
}

/* 팝업 인증이 응답 없이 매달리는 경우(창을 그냥 닫은 경우 포함)를 대비한 안전장치 */
const POPUP_TIMEOUT_MS = 60000;
function popupWithTimeout(promise) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) { return; }
      done = true;
      const err = new Error('popup timeout');
      err.code = 'auth/timeout';
      reject(err);
    }, POPUP_TIMEOUT_MS);
    promise.then((v) => {
      if (done) { return; }
      done = true; clearTimeout(timer); resolve(v);
    }, (e) => {
      if (done) { return; }
      done = true; clearTimeout(timer); reject(e);
    });
  });
}

function inAppWebView() {
  try {
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
      return true;
    }
  } catch (e) {}
  return INAPP_UA.test(navigator.userAgent || '');
}

function popupUnusable(err) {
  const code = String((err && err.code) || '');
  return code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/argument-error';
}

/* 처음 한 번: SDK 를 불러오고 로그인 상태를 복원합니다. */
async function init() {
  if (state.status !== 'idle') { return; }
  const relay = RELAY_PENDING;
  RELAY_PENDING = null;
  if (relay) { stripRelayHash(); }
  /* 기억해 둔 로그인 상태가 있으면 'loading' 으로 내리지 않고 그대로 유지합니다. */
  if (!restoredSignedIn) { emit({ status: 'loading' }); }
  let s;
  try {
    s = await loadSdk();
  } catch (err) {
    if (!restoredSignedIn) { emit({ status: 'unavailable', error: null }); }
    return;
  }
  const { auth, api } = s;

  /* 카카오·네이버에서 돌아온 결과를 먼저 처리합니다 */
  if (relay && relay.kind === 'error') {
    emit({ status: auth.currentUser ? 'signedIn' : 'signedOut', user: auth.currentUser, provider: relay.provider, error: relayError(relay) });
  } else if (relay && relay.kind === 'login') {
    try {
      await completeRelay(s, relay);
    } catch (err) {
      emit({ status: auth.currentUser ? 'signedIn' : 'signedOut', user: auth.currentUser, provider: relay.provider, error: err });
    }
  }

  // 리디렉션으로 돌아온 경우의 결과(실패 포함)를 먼저 확인합니다.
  try {
    const res = await api.getRedirectResult(auth);
    if (res && res.user) { /* onAuthStateChanged 가 화면을 갱신합니다 */ }
  } catch (err) {
    emit({ status: auth.currentUser ? 'signedIn' : 'signedOut', user: auth.currentUser, error: err });
  }

  api.onAuthStateChanged(auth, (user) => {
    emit({ status: user ? 'signedIn' : 'signedOut', user: user, error: null });
  }, (err) => {
    emit({ status: 'signedOut', user: null, error: err });
  });
}

/* 로그인 — 카카오·네이버는 중계 서버로 이동, 구글은 팝업 우선·막히면 리디렉션 */
async function signIn(providerId) {
  const id = String(providerId || 'google');
  const cfg = PROVIDERS[id];
  if (!cfg) { throw new Error('unknown provider: ' + id); }

  /* 카카오·네이버: 페이지를 통째로 중계 서버로 보냅니다(아이폰 사파리·PWA 팝업 차단 회피) */
  if (cfg.mode === 'relay') {
    if (!APP_NEXT || inAppWebView()) {
      const err = new Error('relay web only');
      err.code = 'auth/relay-web-only';
      throw err;
    }
    emit({ status: 'connecting', provider: id, error: null });
    window.location.href = RELAY_BASE + '/auth/' + id + '/start?next=' + encodeURIComponent(APP_NEXT);
    return { mode: 'redirect', provider: id };
  }

  if (cfg.oauth && !cfg.ready) {
    const err = new Error('provider not ready');
    err.code = 'auth/apple-not-ready';
    throw err;
  }

  const s = await loadSdk();
  const provider = makeProvider(id, s.api);
  emit({ status: 'connecting', provider: id, error: null });

  if (inAppWebView()) {
    await s.api.signInWithRedirect(s.auth, provider);
    return { mode: 'redirect' };
  }

  try {
    const cred = await popupWithTimeout(s.api.signInWithPopup(s.auth, provider));
    emit({ status: 'signedIn', user: cred.user, provider: id, error: null });
    return { mode: 'popup', user: publicUser(cred.user) };
  } catch (err) {
    if (popupUnusable(err)) {
      await s.api.signInWithRedirect(s.auth, provider);
      return { mode: 'redirect' };
    }
    emit({ status: s.auth.currentUser ? 'signedIn' : 'signedOut', user: s.auth.currentUser, error: err });
    throw err;
  }
}

async function signOutNow() {
  const s = await loadSdk();
  await s.api.signOut(s.auth);
  emit({ status: 'signedOut', user: null, error: null });
  return true;
}

function current() {
  return window.__mwotaAuth || { status: state.status, user: publicUser(state.user), error: null };
}

function errorMessage(err) {
  return errorText(err);
}

window.MwotaAuth = {
  providers: Object.keys(PROVIDERS),
  init: init,
  signIn: signIn,
  signOut: signOutNow,
  getState: current,
  errorMessage: errorMessage
};

/* 카카오·네이버에서 막 돌아온 참이면 지난 로그인 화면을 먼저 그리지 않고 결과를 기다립니다 */
restoredSignedIn = RELAY_PENDING ? false : publishLast();
init();
