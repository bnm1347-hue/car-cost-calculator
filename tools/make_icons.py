#!/usr/bin/env python3
"""뭐타 아이콘 — 3안(두 갈래가 하나의 점으로 합쳐지는 심볼)에서 PWA 아이콘을 만든다.

원본: brand/mwota-icon-512.png (선택한 3안 로고를 오프화이트 배경에 평평하게 합성한 불투명 PNG)
- icon-192 / icon-512 : purpose any — 전면 채움(알파 없음)
- icon-maskable-512   : purpose maskable — 같은 배경을 깔고 마크를 92%로 줄여 안전영역 확보
- apple-touch-icon    : 180 — iOS가 모서리를 깎으므로 전면 채움·불투명
사용: python3 tools/make_icons.py
(원본을 마크 그라데이션 변경 뒤에 다시 굽는다면 먼저 `python3 tools/render_brand_icon.py`)
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
SRC = os.path.join(ROOT, "brand", "mwota-icon-512.png")
BG = (254, 252, 250)


def load():
    im = Image.open(SRC).convert("RGB")
    if im.size != (512, 512):
        raise SystemExit("brand/mwota-icon-512.png 는 512×512 여야 합니다: %s" % (im.size,))
    return im


def square(im, size, scale=1.0):
    """배경을 깔고 마크를 scale 만큼 가운데 놓아 size×size 불투명 PNG로 만든다."""
    canvas = Image.new("RGB", (size, size), BG)
    inner = int(round(size * scale))
    mark = im.resize((inner, inner), Image.LANCZOS) if inner != im.size else im.copy()
    off = (size - inner) // 2
    canvas.paste(mark, (off, off))
    return canvas


def main():
    im = load()
    square(im, 192).save(os.path.join(ROOT, "icon-192.png"), optimize=True)
    square(im, 512).save(os.path.join(ROOT, "icon-512.png"), optimize=True)
    square(im, 512, 0.92).save(os.path.join(ROOT, "icon-maskable-512.png"), optimize=True)
    square(im, 180).save(os.path.join(ROOT, "apple-touch-icon.png"), optimize=True)
    print("icons written")


if __name__ == "__main__":
    main()
