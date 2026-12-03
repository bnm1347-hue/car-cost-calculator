/* 뭐타 — 계정에 저장 (Firebase Firestore)
 *
 * 로그인한 사람의 uid 아래에 기기 저장값(trip.*)을 키 하나당 문서 하나로 보관합니다.
 *   users/{uid}/kv/{localStorage 키}  =  { v: 값(문자열), t: 마지막 수정 시각(ms), at: 서버 시각 }
 *
 * - 로그인하지 않으면 아무것도 읽거나 쓰지 않습니다(기기 저장 그대로).
 * - 로그인하면 앱을 열 때 한 번 내려받아 기기 저장값과 키별로 합칩니다(최신 우선).
 * - 그 뒤로는 기기 저장값이 바뀌면 잠시 뒤 계정에 올립니다(실시간 리슨 없음).
 * - 로그아웃하면 기기 저장값은 지우지 않고, 계정 접근만 멈춥니다.
 *
 * 화면 쪽은 document 의 'mwota:cloud' 이벤트(detail = 상태)와 window.MwotaCloud 로 연결합니다.
 */

import { loadSdk, SDK_BASE } from './auth.js';

const SYNC_PREFIX = 'trip.';
/* 기기별 화면 설정이라 계정에 올리지 않는 키 */
const SKIP_KEYS = [
  'trip.booktab.v1',      /* 예약 화면의 마지막 탭 */
  'trip.sort.v1',         /* 정렬 방식 */
  'trip.mapProvider.v1',  /* 카카오/네이버 지도 선택 */
  'trip.ui.v1'            /* 화면 세그먼트 상태 */
];
const META_KEY = 'yeoga.cloud.meta.v1';   /* { "trip.savedRoutes.v1": 1699999999999 } */
const LOCAL_WRITE_KEY = 'yeoga.cloud.lw.v1'; /* 이 기기에서 마지막으로 저장한 시각 — 화면(index.html)이 남긴다 */
const TOMB_KEY = 'trip.deleted.v1';      /* 사용자가 지운 항목 id — 기기끼리 합쳐서만 늘린다 */
const UID_KEY = 'yeoga.cloud.uid.v1';
const PROF_KEY = 'yeoga.profile.v1';      /* 마지막으로 읽은 계정 이름·사진 — 새로고침 직후에도 바로 그립니다 */
const RELOAD_FLAG = 'yeoga.cloud.reloaded';
const POLL_MS = 2000;
const PUSH_DELAY_MS = 2500;

let fs = null;            /* firebase-firestore 모듈 */
let db = null;
let uid = '';
let timer = null;
let pushTimer = null;
let pushing = false;
let dirty = {};
let lastSnapshot = null;

function lsGet(k) {
  try { return localStorage.getItem(k); } catch (e) { return null; }
}
function lsSet(k, v) {
  try { localStorage.setItem(k, v); } catch (e) {}
}
function metaAll() {
  try { return JSON.parse(lsGet(META_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function metaOf(k) {
  const m = metaAll();
  return Number(m[k] || 0);
}
function metaSet(k, t) {
  const m = metaAll();
  m[k] = Number(t) || 0;
  lsSet(META_KEY, JSON.stringify(m));
}
function metaDrop(k) {
  const m = metaAll();
  delete m[k];
  lsSet(META_KEY, JSON.stringify(m));
}
/* 이 기기에서 마지막으로 저장한 시각 — 서버 문서보다 이르면 서버가 최신이고, 늦으면 이 기기가 최신이다 */
function localWriteOf(k) {
  try {
    const m = JSON.parse(lsGet(LOCAL_WRITE_KEY) || '{}') || {};
    return Number(m[k] || 0);
  } catch (e) { return 0; }
}
function isSyncKey(k) {
  return typeof k === 'string' && k.indexOf(SYNC_PREFIX) === 0 && SKIP_KEYS.indexOf(k) < 0;
}
function localKeys() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (isSyncKey(k)) { out.push(k); }
    }
  } catch (e) {}
  return out;
}
function localSnapshot() {
  const o = {};
  localKeys().forEach(function (k) { o[k] = lsGet(k); });
  return o;
}

function emit(status, extra) {
  const detail = Object.assign({
    status: status,
    uid: uid,
    signedIn: !!uid,
    keys: localKeys().length
  }, extra || {});
  window.__mwotaCloud = detail;
  try { document.dispatchEvent(new CustomEvent('mwota:cloud', { detail: detail })); } catch (e) {}
}

async function ensureDb() {
  if (db) { return db; }
  const sdk = await loadSdk();
  fs = await import(SDK_BASE + '/firebase-firestore.js');
  db = fs.getFirestore(sdk.app);
  return db;
}

/* 계정에서 내려받아 기기 저장값과 합칩니다. 기기 값을 덮어쓴 키 목록을 돌려줍니다. */
async function pull() {
  const out = { remote: {}, replaced: [], tomb: false };
  const snap = await fs.getDocs(fs.collection(db, 'users', uid, 'kv'));
  snap.forEach(function (docu) {
    const key = docu.id;
    if (!isSyncKey(key)) { return; }
    const d = docu.data() || {};
    const t = Number(d.t || 0);
    const v = typeof d.v === 'string' ? d.v : '';
    /* 지운 항목 목록은 지우는 일만 있으니 양쪽을 합친다 — 예전 복사본이 와도 지운 기록을 잃지 않는다 */
    if (key === TOMB_KEY) {
      const local = lsGet(key) || '';
      const merged = tombUnion(local, v);
      if (merged && merged !== local) {
        lsSet(key, merged);
        out.tomb = true;
      }
      const tm = Math.max(t, metaOf(key));
      metaSet(key, tm);
      out.remote[key] = { v: merged || local, t: tm };
      return;
    }
    out.remote[key] = { v: v, t: t };
    /* 서버 값이 더 새로워도, 이 기기에서 그 뒤에 저장한 값이 있으면 이 기기 값을 지킨다.
       (앱을 다시 켜자 예전에 올려 둔 설정이 되살아나던 문제) */
    if (t > metaOf(key) && localWriteOf(key) <= t) {
      if (lsGet(key) !== v) {
        lsSet(key, v);
        out.replaced.push(key);
      }
      metaSet(key, t);
    }
  });
  return out;
}

/* 지운 항목 목록 두 개(JSON 문자열)를 합친다 — 같은 id는 더 늦은 시각을 쓴다 */
function tombUnion(a, b) {
  const parse = function (s) {
    try {
      const o = JSON.parse(s || 'null');
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  };
  const A = parse(a), B = parse(b), out = {};
  [A, B].forEach(function (o) {
    Object.keys(o).forEach(function (k) {
      const bag = o[k];
      if (!bag || typeof bag !== 'object' || Array.isArray(bag)) { return; }
      const dst = out[k] || (out[k] = {});
      Object.keys(bag).forEach(function (id) {
        const t = Number(bag[id]) || 0;
        if (!dst[id] || t > dst[id]) { dst[id] = t; }
      });
    });
  });
  if (!Object.keys(out).length) { return a || ''; }
  return JSON.stringify(out);
}

/* ---------- 내 정보(프로필) ---------- */
function profLocalSave(p) {
  try {
    localStorage.setItem(PROF_KEY, JSON.stringify({
      uid: uid, name: String((p && p.name) || ''), photo: String((p && p.photo) || ''), t: Date.now()
    }));
  } catch (e) {}
}

async function loadProfileDoc() {
  if (!uid) { return null; }
  const d = await fs.getDoc(fs.doc(db, 'users', uid));
  return d.exists() ? (d.data() || {}) : null;
}

async function saveProfile(p) {
  if (!uid) { throw new Error('not-signed-in'); }
  const name = String((p && p.name) || '').slice(0, 20);
  const photo = String((p && p.photo) || '');
  await fs.setDoc(fs.doc(db, 'users', uid), { name: name, photo: photo, updatedAt: fs.serverTimestamp() }, { merge: true });
  profLocalSave({ name: name, photo: photo });
  emit('profile', { profile: { name: name, photo: photo } });
  return { name: name, photo: photo };
}

/* 계정에 저장된 모든 문서를 지우고 Firebase 계정까지 삭제합니다. 되돌릴 수 없습니다. */
async function deleteAccount() {
  if (!uid) { throw new Error('not-signed-in'); }
  const snap = await fs.getDocs(fs.collection(db, 'users', uid, 'kv'));
  const batch = fs.writeBatch(db);
  snap.forEach(function (d) { batch.delete(d.ref); });
  await batch.commit();
  await fs.deleteDoc(fs.doc(db, 'users', uid));
  const sdk = await loadSdk();
  await sdk.api.deleteUser(sdk.auth.currentUser);
  uid = '';
  emit('signedOut');
  return true;
}

async function pushDirty() {
  if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
  if (!uid || pushing) { return; }
  const keys = Object.keys(dirty);
  if (!keys.length) { return; }
  pushing = true;
  emit('saving', { count: keys.length });
  const batch = fs.writeBatch(db);
  const sent = {};
  const sentSnap = {};
  keys.forEach(function (k) {
    const v = lsGet(k);
    const t = Number(dirty[k] || Date.now());
    sent[k] = t;
    sentSnap[k] = v;
    if (v === null) {
      batch.delete(fs.doc(db, 'users', uid, 'kv', k));
    } else {
      batch.set(fs.doc(db, 'users', uid, 'kv', k), { v: v, t: t, at: fs.serverTimestamp() });
    }
  });
  dirty = {};
  try {
    await batch.commit();
    Object.keys(sent).forEach(function (k) {
      if (lsGet(k) === null) { metaDrop(k); } else { metaSet(k, sent[k]); }
    });
    /* 올려 보낸 내용을 기준으로 삼는다 — 보내는 사이에 또 고친 값은 다음 차례에 다시 올라간다 */
    lastSnapshot = sentSnap;
    emit('saved', { at: Date.now() });
  } catch (err) {
    /* 실패한 변경은 다시 올릴 수 있게 되돌려 둡니다. */
    Object.keys(sent).forEach(function (k) { if (!dirty[k]) { dirty[k] = sent[k]; } });
    emit('error', { message: (err && err.code) || 'save-failed' });
  } finally {
    pushing = false;
  }
}

function schedulePush() {
  if (pushTimer) { clearTimeout(pushTimer); }
  pushTimer = setTimeout(function () { pushTimer = null; pushDirty(); }, PUSH_DELAY_MS);
}

function scan() {
  if (!uid || pushing) { return; }
  const cur = localSnapshot();
  let changed = false;
  Object.keys(cur).forEach(function (k) {
    if (!lastSnapshot || lastSnapshot[k] !== cur[k]) { dirty[k] = Date.now(); changed = true; }
  });
  if (lastSnapshot) {
    Object.keys(lastSnapshot).forEach(function (k) {
      if (!(k in cur)) { dirty[k] = Date.now(); changed = true; }
    });
  }
  lastSnapshot = cur;
  if (changed) { schedulePush(); }
}

function beginPolling() {
  if (timer) { clearInterval(timer); }
  timer = setInterval(scan, POLL_MS);
}

function stopSync() {
  if (timer) { clearInterval(timer); timer = null; }
  if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
  uid = '';
  dirty = {};
  lastSnapshot = null;
  emit('signedOut');
}

function reloadOnce() {
  try {
    if (sessionStorage.getItem(RELOAD_FLAG) === '1') { return false; }
    sessionStorage.setItem(RELOAD_FLAG, '1');
    /* 계정 동기화로 저절로 새로고침될 때 스플래시가 다시 뜨지 않게 */
    sessionStorage.setItem('yeoga.splash.skip', '1');
  } catch (e) { return false; }
  location.reload();
  return true;
}

async function startSync(nextUid) {
  uid = String(nextUid);
  try { lsSet(UID_KEY, uid); } catch (e) {}
  emit('loading');
  try {
    await ensureDb();
    const res = await pull();
    const prof = await loadProfileDoc();
    if (prof) { profLocalSave(prof); emit('profile', { profile: { name: prof.name || '', photo: prof.photo || '' } }); }
    /* 계정에 없는 키, 기기가 더 새로운 키는 올립니다. */
    const now = Date.now();
    localKeys().forEach(function (k) {
      const r = res.remote[k];
      if (!r || metaOf(k) > r.t) { dirty[k] = now; }
      /* 같은 시각인데 내용이 다르면 올리지 못한 기기 변경이다 — 기기 값을 올려 맞춘다 */
      else if (metaOf(k) === r.t && lsGet(k) !== r.v) { dirty[k] = now; }
      /* 서버보다 이 기기에서 더 늦게 저장했으면 그 값을 올린다 (아래 pull이 서버 값을 버린 경우) */
      else if (localWriteOf(k) > r.t && lsGet(k) !== r.v) { dirty[k] = now; }
    });
    if (res.tomb) { dirty[TOMB_KEY] = now; }   /* 합친 지운 기록을 계정에도 올린다 */
    emit('ready', { replaced: res.replaced.length });
    if (res.replaced.length && reloadOnce()) { return; }   /* 합친 값으로 화면을 다시 그립니다 */
    lastSnapshot = localSnapshot();
    await pushDirty();
    beginPolling();
    emit('idle');
  } catch (err) {
    emit('error', { message: (err && err.code) || 'sync-failed' });
  }
}

function onAuthState(detail) {
  /* 새로고침 직후 기억해 둔 상태는 표시용일 뿐 — Firebase 가 확인해 줄 때까지 기다립니다. */
  if (detail && detail.restored) { return; }
  const s = detail && detail.status;
  const u = detail && detail.user;
  if (s === 'signedIn' && u && u.uid) {
    if (uid !== u.uid) { startSync(u.uid); }
    return;
  }
  if (s === 'signedOut' || s === 'unavailable') {
    if (uid) { stopSync(); }
  }
}

document.addEventListener('mwota:auth', function (ev) { onAuthState(ev.detail); });
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden' && uid) { pushDirty(); }
});
window.addEventListener('pagehide', function () { if (uid) { pushDirty(); } });

/* 첫 화면이 뜬 뒤 잠시 후 재로드 표시를 풀어 둡니다(합친 값 반영 후 새로고침 1회). */
setTimeout(function () {
  try { sessionStorage.removeItem(RELOAD_FLAG); } catch (e) {}
}, 8000);

window.MwotaCloud = {
  status: function () { return window.__mwotaCloud || { status: 'idle', signedIn: !!uid, uid: uid }; },
  profile: function () { return loadProfileDoc(); },
  saveProfile: saveProfile,
  deleteAccount: deleteAccount,
  syncNow: function () { if (uid) { return startSync(uid); } return Promise.resolve(null); },
  flush: function () { return pushDirty(); }
};
