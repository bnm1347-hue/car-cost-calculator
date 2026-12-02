#!/usr/bin/env node
/**
 * 뭐타 — 안드로이드 프로젝트에 브랜드 아이콘/스플래시를 덮어쓰고, 앱 이름과 권한을 맞춥니다.
 *
 * `native-assets/android/res/` 아래에 Capacitor 기본 리소스와 **같은 파일 이름**으로
 * 미리 만들어 둔 PNG 가 들어 있습니다. 그래서 `res/` 폴더를 그대로 덮어쓰기만 하면
 * (mipmap-<density>/ic_launcher.png, ic_launcher_round.png, ic_launcher_foreground.png,
 *  drawable-<density>/splash.png) 테마·매니페스트 구조를 건드리지 않고 앱 모양만 바뀝니다.
 * 아이콘 원본은 brand/mwota-icon-512.png 이고, 다시 만들려면:
 *   python3 native-assets/make_android_assets.py
 *
 * 사용: npm run native:assets  (또는 node scripts/apply-native-assets.mjs [android폴더])
 */
import { existsSync, readdirSync, readFileSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_RES = join(ROOT, 'native-assets', 'android', 'res');
const APP_NAME = '뭐타';

const androidDir = resolve(ROOT, process.argv[2] ?? 'android');
const DEST_RES = join(androidDir, 'app', 'src', 'main', 'res');
const MANIFEST = join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');

if (!existsSync(SRC_RES)) {
  console.error(`[native:assets] 소스 리소스가 없습니다: ${relative(ROOT, SRC_RES)}`);
  process.exit(1);
}
if (!existsSync(DEST_RES)) {
  console.error(`[native:assets] 안드로이드 프로젝트가 없습니다: ${relative(ROOT, DEST_RES)}`);
  console.error('  먼저 `npx cap add android` 를 실행하세요.');
  process.exit(1);
}

/** 폴더 안의 모든 파일을 상대 경로를 유지하며 재귀 복사 */
function copyDir(src, dest, copied) {
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isDirectory()) {
      mkdirSync(to, { recursive: true });
      copyDir(from, to, copied);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      copied.push(relative(dest, to));
    }
  }
}

const copied = [];
copyDir(SRC_RES, DEST_RES, copied);

/* 앱 이름: cap add 가 넣은 기본값(My App 등)을 뭐타로 맞춘다 */
const stringsPath = join(DEST_RES, 'values', 'strings.xml');
let nameNote = 'strings.xml 없음 (건너뜀)';
if (existsSync(stringsPath)) {
  const before = readFileSync(stringsPath, 'utf8');
  const after = before
    .replace(/(<string name="app_name">)[\s\S]*?(<\/string>)/, `$1${APP_NAME}$2`)
    .replace(/(<string name="title_activity_main">)[\s\S]*?(<\/string>)/, `$1${APP_NAME}$2`);
  if (after !== before) writeFileSync(stringsPath, after);
  const got = /<string name="app_name">([\s\S]*?)<\/string>/.exec(after)?.[1];
  nameNote = got === APP_NAME ? `app_name = ${APP_NAME}` : `app_name 확인 필요: ${got}`;
}

/* 위치 권한: 지도의 '현위치' 버튼이 앱에서도 동작하도록 (누를 때만 요청됨) */
let permNote = 'AndroidManifest.xml 없음 (건너뜀)';
if (existsSync(MANIFEST)) {
  const before = readFileSync(MANIFEST, 'utf8');
  let after = before;
  const wanted = ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'];
  const missing = wanted.filter((p) => !before.includes(`android.permission.${p}`));
  if (missing.length) {
    const lines = missing
      .map((p) => `    <uses-permission android:name="android.permission.${p}" />`)
      .join('\n');
    const anchor = /(\s*<uses-permission android:name="android\.permission\.INTERNET" \/>)/;
    after = anchor.test(before)
      ? before.replace(anchor, `$1\n${lines}`)
      : before.replace(/(<\/manifest>\s*)$/, `${lines}\n</manifest>\n`);
    writeFileSync(MANIFEST, after);
    permNote = `위치 권한 추가: ${missing.join(', ')}`;
  } else {
    permNote = '위치 권한 이미 있음';
  }
}

/* applicationId 확인 (capacitor.config.json 의 appId 와 같아야 함) */
const gradlePath = join(androidDir, 'app', 'build.gradle');
let idNote = 'app/build.gradle 없음';
if (existsSync(gradlePath)) {
  const gradle = readFileSync(gradlePath, 'utf8');
  const id = /applicationId\s+"([^"]+)"/.exec(gradle)?.[1] ?? /applicationId\s+'([^']+)'/.exec(gradle)?.[1];
  idNote = `applicationId = ${id ?? '(찾지 못함)'}`;
}

console.log(`[native:assets] ${copied.length}개 리소스를 ${relative(ROOT, DEST_RES)} 에 적용`);
console.log(`  · ${nameNote}`);
console.log(`  · ${permNote}`);
console.log(`  · ${idNote}`);
