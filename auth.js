/* 뭐타 — 계정 로그인 (Firebase Authentication)
 *
 * 1단계: 구글 로그인만 씁니다. 저장 기록의 클라우드 동기화는 다음 단계입니다.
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

/* 로그인 제공자 — 다음 단계에서 'kakao', 'naver' 를 여기에 추가합니다. */
const PROVIDERS = {
  google: { label: '구글' }
};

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
  'auth/timeout': '로그인 창이 응답하지 않아 취소했어요. 다시 눌러 주세요'
};

/* 팝업을 못 쓰는 환경에서 곧바로 리디렉션으로 보낼지 판단 */
const INAPP_UA = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|Twitter|everytimeApp|; wv\)/i;

const state = { status: 'idle', user: null, error: null, provider: 'google' };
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
  if (!PROVIDERS[id]) { throw new Error('unknown provider: ' + id); }
  if (id === 'google') { return new api.GoogleAuthProvider(); }
  // 다음 단계 예시:
  //   kakao → new api.OAuthProvider('oidc.kakao')
  //   naver → new api.OAuthProvider('oidc.naver')
  throw new Error('provider not wired: ' + id);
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

/* 로그인 — 팝업 우선, 막히면 리디렉션 */
async function signIn(providerId) {
  const id = String(providerId || 'google');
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

restoredSignedIn = publishLast();
init();
