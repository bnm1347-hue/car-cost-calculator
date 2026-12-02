/* 뭐타 — 소셜 로그인 중계 Worker (카카오·네이버 → Firebase 커스텀 토큰)
 *
 * 흐름
 *   1) 앱이 https://motta-auth.bnm1347-hue.workers.dev/auth/kakao/start?next=<앱주소> 로 이동
 *   2) 이 Worker가 카카오/네이버 인증 화면으로 보냄
 *   3) 인증 후 /auth/<provider>/callback 으로 돌아오면 인가 코드를 토큰으로 바꾸고 프로필을 읽음
 *   4) Firebase 서비스 계정 키로 커스텀 토큰(RS256 JWT)을 만들어 앱으로 되돌림
 *      → 앱은 signInWithCustomToken 으로 로그인 (기존 Firestore 저장이 그 uid 로 이어짐)
 *
 * 시크릿(Worker Secret 으로만 보관, 저장소·채팅에 평문 없음)
 *   KAKAO_CLIENT_ID / KAKAO_CLIENT_SECRET
 *   NAVER_CLIENT_ID / NAVER_CLIENT_SECRET
 *   FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY / FIREBASE_PRIVATE_KEY_ID
 *   STATE_SECRET  (state 서명용 임의 문자열)
 */

const PROVIDERS = {
  kakao: {
    authUrl: 'https://kauth.kakao.com/oauth/authorize',
    tokenUrl: 'https://kauth.kakao.com/oauth/token',
    profileUrl: 'https://kapi.kakao.com/v2/user/me'
  },
  naver: {
    authUrl: 'https://nid.naver.com/oauth2.0/authorize',
    tokenUrl: 'https://nid.naver.com/oauth2.0/token',
    profileUrl: 'https://openapi.naver.com/v1/nid/me'
  }
};

/* 로그인 뒤 돌아갈 수 있는 앱 주소 — 여기 없는 값은 기본값으로 바꿉니다(오픈 리다이렉트 방지) */
const DEFAULT_NEXT = 'https://bnm1347-hue.github.io/car-cost-calculator/';
const NEXT_ALLOW = [
  'https://bnm1347-hue.github.io/car-cost-calculator/',
  'https://bnm1347-hue.github.io/car-cost-calculator/index.html'
];
const STATE_MAX_AGE_MS = 10 * 60 * 1000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (path === '/' || path === '/health') {
      return json({
        ok: true,
        service: 'motta-auth',
        providers: Object.keys(PROVIDERS),
        time: new Date().toISOString()
      });
    }

    const m = /^\/auth\/(kakao|naver)\/(start|callback)$/.exec(path);
    if (!m) { return json({ ok: false, error: 'not_found' }, 404); }

    const provider = m[1];
    const step = m[2];
    try {
      if (step === 'start') { return await start(provider, url, env); }
      return await callback(provider, url, env);
    } catch (err) {
      const next = pickNext(url.searchParams.get('next') || null);
      return fail(next, provider, 'server', (err && err.message) || 'unknown');
    }
  }
};

/* ---------- 1) 인증 화면으로 보내기 ---------- */
async function start(provider, url, env) {
  const next = pickNext(url.searchParams.get('next'));
  const redirectUri = url.origin + '/auth/' + provider + '/callback';
  const state = await signState({ p: provider, n: next, t: Date.now(), r: randomHex(8) }, env);
  const cfg = PROVIDERS[provider];
  const q = new URLSearchParams();

  if (provider === 'kakao') {
    q.set('client_id', env.KAKAO_CLIENT_ID);
    q.set('redirect_uri', redirectUri);
    q.set('response_type', 'code');
    q.set('state', state);
  } else {
    q.set('response_type', 'code');
    q.set('client_id', env.NAVER_CLIENT_ID);
    q.set('redirect_uri', redirectUri);
    q.set('state', state);
  }
  return redirect(cfg.authUrl + '?' + q.toString());
}

/* ---------- 3) 콜백: 코드 → 토큰 → 프로필 ---------- */
async function callback(provider, url, env) {
  const state = url.searchParams.get('state') || '';
  const info = await verifyState(state, env);
  if (!info || info.p !== provider) {
    return fail(pickNext(url.searchParams.get('next')), provider, 'state', 'state-mismatch');
  }
  const next = pickNext(info.n);

  /* 사용자가 취소했거나 제공자가 오류를 돌려준 경우 */
  const errCode = url.searchParams.get('error');
  if (errCode) {
    return fail(next, provider, 'cancelled', url.searchParams.get('error_description') || errCode);
  }

  const code = url.searchParams.get('code');
  if (!code) { return fail(next, provider, 'code', 'no-code'); }

  const redirectUri = url.origin + '/auth/' + provider + '/callback';
  let prof;
  try {
    prof = provider === 'kakao'
      ? await kakaoProfile(code, redirectUri, env)
      : await naverProfile(code, redirectUri, url.searchParams.get('state') || '', env);
  } catch (e) {
    return fail(next, provider, 'provider', (e && e.message) || 'profile-failed');
  }

  if (!prof || !prof.id) { return fail(next, provider, 'profile', 'no-id'); }

  let token;
  try {
    token = await createCustomToken(
      env,
      provider + ':' + prof.id,
      {
        provider: provider,
        name: prof.name || '',
        photo: prof.photo || '',
        email: prof.email || ''
      }
    );
  } catch (e) {
    return fail(next, provider, 'token', (e && e.message) || 'token-failed');
  }

  return redirect(next + '#login=' + provider + '&t=' + token);
}

/* 카카오: 인가 코드 → 액세스 토큰 → 사용자 정보 */
async function kakaoProfile(code, redirectUri, env) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: env.KAKAO_CLIENT_ID,
    redirect_uri: redirectUri,
    code: code
  });
  if (env.KAKAO_CLIENT_SECRET) { body.set('client_secret', env.KAKAO_CLIENT_SECRET); }

  const tr = await fetch(PROVIDERS.kakao.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: body.toString()
  });
  const tj = await tr.json();
  if (!tr.ok || !tj.access_token) {
    throw new Error('kakao-token:' + (tj.error || tr.status));
  }

  const pr = await fetch(PROVIDERS.kakao.profileUrl, {
    headers: { authorization: 'Bearer ' + tj.access_token }
  });
  const pj = await pr.json();
  if (!pr.ok || !pj.id) { throw new Error('kakao-profile:' + pr.status); }

  const acct = pj.kakao_account || {};
  const p = acct.profile || {};
  return {
    id: String(pj.id),
    name: p.nickname || (acct.name || ''),
    photo: p.profile_image_url || p.thumbnail_image_url || '',
    email: acct.email || ''
  };
}

/* 네이버: 인가 코드 → 액세스 토큰 → 사용자 정보 */
async function naverProfile(code, redirectUri, state, env) {
  const q = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: env.NAVER_CLIENT_ID,
    client_secret: env.NAVER_CLIENT_SECRET,
    code: code,
    state: state
  });
  const tr = await fetch(PROVIDERS.naver.tokenUrl + '?' + q.toString());
  const tj = await tr.json();
  if (!tr.ok || !tj.access_token) {
    throw new Error('naver-token:' + (tj.error || tr.status));
  }

  const pr = await fetch(PROVIDERS.naver.profileUrl, {
    headers: { authorization: 'Bearer ' + tj.access_token }
  });
  const pj = await pr.json();
  const r = pj.response || {};
  if (!pr.ok || !r.id) { throw new Error('naver-profile:' + (pj.resultcode || pr.status)); }

  return {
    id: String(r.id),
    name: r.nickname || r.name || '',
    photo: r.profile_image || '',
    email: r.email || ''
  };
}

/* ---------- 4) Firebase 커스텀 토큰 (RS256) ---------- */
async function createCustomToken(env, uid, claims) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  if (env.FIREBASE_PRIVATE_KEY_ID) { header.kid = env.FIREBASE_PRIVATE_KEY_ID; }

  const payload = {
    iss: env.FIREBASE_CLIENT_EMAIL,
    sub: env.FIREBASE_CLIENT_EMAIL,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: now,
    exp: now + 3600,
    uid: uid,
    claims: claims
  };

  const enc = (obj) => b64url(new TextEncoder().encode(JSON.stringify(obj)));
  const body = enc(header) + '.' + enc(payload);
  const key = await importPrivateKey(env.FIREBASE_PRIVATE_KEY);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body));
  return body + '.' + b64url(new Uint8Array(sig));
}

async function importPrivateKey(pemRaw) {
  const pem = String(pemRaw || '').replace(/\\n/g, '\n').replace(/\r/g, '');
  const b64 = pem.replace(/-----BEGIN [^-]+-----/, '').replace(/-----END [^-]+-----/, '').replace(/\s+/g, '');
  if (!b64) { throw new Error('firebase-key-missing'); }
  const der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    'pkcs8', der.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false, ['sign']
  );
}

/* ---------- state 서명 (KV 없이 위조 방지) ---------- */
async function signState(obj, env) {
  const body = b64url(new TextEncoder().encode(JSON.stringify(obj)));
  const sig = await hmac(body, env.STATE_SECRET || 'motta-auth-dev');
  return body + '.' + sig;
}

async function verifyState(state, env) {
  if (!state || state.indexOf('.') < 0) { return null; }
  const i = state.lastIndexOf('.');
  const body = state.slice(0, i);
  const sig = state.slice(i + 1);
  const want = await hmac(body, env.STATE_SECRET || 'motta-auth-dev');
  if (!timingSafeEqual(sig, want)) { return null; }
  let obj;
  try {
    const pad = body.replace(/-/g, '+').replace(/_/g, '/');
    obj = JSON.parse(atob(pad + '='.repeat((4 - pad.length % 4) % 4)));
  } catch (e) { return null; }
  if (!obj || typeof obj.t !== 'number') { return null; }
  if (Date.now() - obj.t > STATE_MAX_AGE_MS) { return null; }
  return obj;
}

async function hmac(text, secret) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return b64url(new Uint8Array(sig));
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) { return false; }
  let out = 0;
  for (let i = 0; i < a.length; i++) { out |= a.charCodeAt(i) ^ b.charCodeAt(i); }
  return out === 0;
}

/* ---------- 잡동사니 ---------- */
function pickNext(v) {
  if (!v) { return DEFAULT_NEXT; }
  let s;
  try { s = decodeURIComponent(v); } catch (e) { return DEFAULT_NEXT; }
  try {
    const u = new URL(s);
    const norm = u.origin + u.pathname;
    if (NEXT_ALLOW.indexOf(norm) >= 0) { return norm; }
    /* 개발용: 로컬 주소만 추가 허용 */
    if ((u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.protocol === 'http:') {
      return norm;
    }
  } catch (e) { /* 무시 */ }
  return DEFAULT_NEXT;
}

function fail(next, provider, code, msg) {
  return redirect(next + '#loginerr=' + provider + '&code=' + encodeURIComponent(code) + '&msg=' + encodeURIComponent(String(msg || '').slice(0, 180)));
}

function redirect(location) {
  return new Response(null, {
    status: 302,
    headers: { location: location, 'cache-control': 'no-store' }
  });
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({ 'content-type': 'application/json;charset=utf-8', 'cache-control': 'no-store' }, corsHeaders())
  });
}

function corsHeaders() {
  return { 'access-control-allow-origin': 'https://bnm1347-hue.github.io', 'access-control-allow-methods': 'GET,OPTIONS' };
}

function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) { s += String.fromCharCode(bytes[i]); }
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomHex(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('');
}
