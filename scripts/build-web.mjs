#!/usr/bin/env node
/**
 * 뭐타 — 웹 자산을 Capacitor 의 webDir(`www/`)로 복사합니다.
 *
 * GitHub Pages 는 저장소 루트(`/index.html`)를 그대로 서비스하므로
 * 루트 파일은 절대 옮기지 않습니다. 이 스크립트는 `www/` 폴더만 새로 만듭니다.
 *
 * 사용: npm run build:web
 */
import { existsSync, mkdirSync, readdirSync, rmSync, copyFileSync, statSync } from 'node:fs';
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
  'privacy.html',
  'apple-touch-icon.png',
];

/** 아이콘처럼 이름 규칙으로 가져올 파일 (icon-192.png, icon-maskable-512.png …) */
const PATTERNS = [/^icon-[a-z0-9-]+\.png$/];

const missing = FILES.filter((f) => !existsSync(join(ROOT, f)));
if (missing.length) {
  console.error(`[build:web] 필요한 웹 파일이 없습니다: ${missing.join(', ')}`);
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const icons = readdirSync(ROOT).filter((f) => PATTERNS.some((re) => re.test(f)) && statSync(join(ROOT, f)).isFile());
const copyList = [...FILES, ...icons];

for (const name of copyList) {
  copyFileSync(join(ROOT, name), join(OUT, name));
}

const total = copyList.reduce((sum, name) => sum + statSync(join(OUT, name)).size, 0);
console.log(`[build:web] www/ 에 ${copyList.length}개 파일 복사 (${(total / 1024).toFixed(0)} KB)`);
for (const name of copyList) console.log(`  · ${name}`);
