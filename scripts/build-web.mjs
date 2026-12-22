#!/usr/bin/env node
/**
 * 뭐타 — 웹 자산을 Capacitor 의 webDir(`www/`)로 복사합니다.
 *
 * GitHub Pages 는 저장소 루트(`/index.html`)를 그대로 서비스하므로
 * 루트 파일은 절대 옮기지 않습니다. 이 스크립트는 `www/` 폴더만 새로 만듭니다.
 *
 * 2026-12-21 코드 분리 이후 index.html 이 `assets/mwota-*` 13개 파일을 참조하므로
 * `assets/` 디렉토리도 함께 복사합니다(빠지면 앱 화면이 비어 보입니다).
 *
 * 사용: npm run build:web
 */
import { existsSync, mkdirSync, readdirSync, rmSync, copyFileSync, statSync, cpSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'www');

/** 루트에서 그대로 복사할 파일 (Capacitor 앱 셸) */
const FILES = [
  'index.html',
  'sw.js',
  'manifest.webmanifest',
  'pwa.js',
  'auth.js',
  'cloud.js',
  'delete-account.html',
  'privacy.html',
  'apple-touch-icon.png',
];

/** 통째로 복사할 디렉토리 (index.html·app.js 가 참조하는 스타일·스크립트·이미지) */
const DIRS = ['assets', 'img', 'brand'];

/** 아이콘처럼 이름 규칙으로 가져올 파일 (icon-192.png, icon-maskable-512.png …) */
const PATTERNS = [/^icon-[a-z0-9-]+\.png$/];

const missing = [
  ...FILES.filter((f) => !existsSync(join(ROOT, f))),
  ...DIRS.filter((d) => !existsSync(join(ROOT, d)) || !statSync(join(ROOT, d)).isDirectory()),
];
if (missing.length) {
  console.error(`[build:web] 필요한 웹 파일/폴더가 없습니다: ${missing.join(', ')}`);
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const icons = readdirSync(ROOT).filter((f) => PATTERNS.some((re) => re.test(f)) && statSync(join(ROOT, f)).isFile());
const copyList = [...FILES, ...icons];

for (const name of copyList) {
  copyFileSync(join(ROOT, name), join(OUT, name));
}
for (const dir of DIRS) {
  cpSync(join(ROOT, dir), join(OUT, dir), { recursive: true });
}

function dirStats(dir) {
  let files = 0;
  let bytes = 0;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) {
      const s = dirStats(p);
      files += s.files;
      bytes += s.bytes;
    } else if (ent.isFile()) {
      files += 1;
      bytes += statSync(p).size;
    }
  }
  return { files, bytes };
}

let totalFiles = 0;
let totalBytes = 0;
for (const name of copyList) {
  totalFiles += 1;
  totalBytes += statSync(join(OUT, name)).size;
}
for (const dir of DIRS) {
  const s = dirStats(join(OUT, dir));
  totalFiles += s.files;
  totalBytes += s.bytes;
  console.log(`  · ${dir}/ (${s.files}개 파일, ${(s.bytes / 1024).toFixed(0)} KB)`);
}
console.log(`[build:web] www/ 에 파일 ${totalFiles}개 복사 (${(totalBytes / 1024).toFixed(0)} KB)`);
for (const name of copyList) console.log(`  · ${name}`);
