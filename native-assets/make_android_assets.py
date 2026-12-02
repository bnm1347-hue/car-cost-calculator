#!/usr/bin/env python3
"""뭐타 — 안드로이드 앱 아이콘·스플래시 생성기.

원본은 저장소의 `brand/mwota-icon-512.png`(오프화이트 #FEFCFA 배경 위의 3안 심볼) 하나입니다.
Capacitor 안드로이드 기본 리소스와 **같은 이름·같은 크기**로 만들어 두므로,
`scripts/apply-native-assets.mjs` 가 res 폴더에 덮어쓰기만 하면 앱 아이콘과 시작 화면이 바뀝니다.

- mipmap-<density>/ic_launcher.png            (48·72·96·144·192)
- mipmap-<density>/ic_launcher_round.png      (같은 크기, 원형)
- mipmap-<density>/ic_launcher_foreground.png (적응형 아이콘 전경 108·162·216·324·432, 투명 배경)
- drawable[-port|-land]-<density>/splash.png  (기본 시작 화면과 같은 크기)
- values/ic_launcher_background.xml           (적응형 아이콘 배경색)
- mipmap-anydpi-v26/ic_launcher.xml, ic_launcher_round.xml

사용: python3 native-assets/make_android_assets.py
"""
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
SRC = os.path.join(ROOT, "brand", "mwota-icon-512.png")
OUT = os.path.join(HERE, "android", "res")

BG = (254, 252, 250)          # #FEFCFA — 아이콘 타일 배경
SS = 4                        # 가장자리 부드럽게 하려고 4배로 그린 뒤 줄인다

DENSITIES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}

SPLASH = {
    "drawable": (480, 320),
    "drawable-port-mdpi": (320, 480),
    "drawable-port-hdpi": (480, 800),
    "drawable-port-xhdpi": (720, 1280),
    "drawable-port-xxhdpi": (960, 1600),
    "drawable-port-xxxhdpi": (1280, 1920),
    "drawable-land-mdpi": (480, 320),
    "drawable-land-hdpi": (800, 480),
    "drawable-land-xhdpi": (1280, 720),
    "drawable-land-xxhdpi": (1600, 960),
    "drawable-land-xxxhdpi": (1920, 1280),
}

ICON_LAUNCHER_RATIO = 0.62      # 런처 아이콘: 원본과 같은 비율(심볼이 한 변의 62%)
ICON_FOREGROUND_RATIO = 0.50    # 적응형 전경: 108dp 안 72dp 안전영역에 들어가도록
SPLASH_RATIO = 0.30             # 스플래시: 짧은 변의 30%


def load_mark():
    """원본에서 심볼의 바운딩 박스를 잘라 (마크 이미지, 마크/원본 비율) 을 돌려준다."""
    im = Image.open(SRC).convert("RGB")
    if im.size != (512, 512):
        raise SystemExit("brand/mwota-icon-512.png 는 512×512 여야 합니다: %s" % (im.size,))
    px = im.load()
    w, h = im.size
    minx, miny, maxx, maxy = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if abs(r - BG[0]) + abs(g - BG[1]) + abs(b - BG[2]) > 24:
                minx, miny = min(minx, x), min(miny, y)
                maxx, maxy = max(maxx, x), max(maxy, y)
    if maxx < 0:
        raise SystemExit("원본에서 심볼을 찾지 못했습니다.")
    pad = 2
    box = (max(0, minx - pad), max(0, miny - pad), min(w, maxx + 1 + pad), min(h, maxy + 1 + pad))
    mark = im.crop(box)
    return mark, (maxx - minx + 1) / float(w)


def paste_mark(canvas, mark, mark_ratio, size):
    """캔버스 가운데에 심볼 폭이 size*mark_ratio 가 되도록 붙인다."""
    target_w = max(8, int(round(size * mark_ratio)))
    scale = target_w / float(mark.width)
    target_h = max(8, int(round(mark.height * scale)))
    m = mark.resize((target_w, target_h), Image.LANCZOS)
    pos = ((canvas.width - target_w) // 2, (canvas.height - target_h) // 2)
    if m.mode == "RGBA":
        canvas.alpha_composite(m, pos)
    else:
        canvas.paste(m, pos)
    return canvas


def keyed_mark(mark):
    """배경색을 투명으로 바꾼 RGBA 마크. 반투명 가장자리는 배경색을 풀어(undo blend) 둔다."""
    src = mark.convert("RGB")
    out = Image.new("RGBA", src.size)
    sp, dp = src.load(), out.load()
    for y in range(src.height):
        for x in range(src.width):
            r, g, b = sp[x, y]
            d = ((r - BG[0]) ** 2 + (g - BG[1]) ** 2 + (b - BG[2]) ** 2) ** 0.5
            if d <= 6:
                dp[x, y] = (r, g, b, 0)
                continue
            a = 1.0 if d >= 48 else (d - 6) / 42.0
            if a < 1.0:
                r, g, b = [max(0, min(255, int(round((c - (1 - a) * bg) / a)))) for c, bg in ((r, BG[0]), (g, BG[1]), (b, BG[2]))]
            dp[x, y] = (r, g, b, int(round(a * 255)))
    return out


def square_icon(mark, size, mark_ratio, transparent=False, circle=False):
    """정사각 아이콘. circle=True 면 원형으로 오려낸다."""
    big = size * SS
    if transparent:
        canvas = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    else:
        canvas = Image.new("RGBA", (big, big), BG + (255,))
    paste_mark(canvas, mark, mark_ratio, big)
    if circle:
        mask = Image.new("L", (big, big), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, big - 1, big - 1), fill=255)
        canvas.putalpha(mask)
    return canvas.resize((size, size), Image.LANCZOS)


def splash_image(mark, w, h):
    big_w, big_h = w * SS, h * SS
    canvas = Image.new("RGBA", (big_w, big_h), BG + (255,))
    paste_mark(canvas, mark, SPLASH_RATIO, min(big_w, big_h))
    return canvas.convert("RGB").resize((w, h), Image.LANCZOS)


def save(img, *parts):
    path = os.path.join(OUT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)
    return path


def write(path, text):
    full = os.path.join(OUT, *path.split("/"))
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(text)


def main():
    mark, _ = load_mark()
    mark_rgba = keyed_mark(mark)
    count = 0

    for density, size in DENSITIES.items():
        fg_size = int(size * 2.25)  # 48dp 기준 108dp
        save(square_icon(mark, size, ICON_LAUNCHER_RATIO), "mipmap-%s" % density, "ic_launcher.png")
        save(square_icon(mark, size, ICON_LAUNCHER_RATIO, circle=True), "mipmap-%s" % density, "ic_launcher_round.png")
        save(square_icon(mark_rgba, fg_size, ICON_FOREGROUND_RATIO, transparent=True), "mipmap-%s" % density, "ic_launcher_foreground.png")
        count += 3

    for folder, (w, h) in SPLASH.items():
        save(splash_image(mark, w, h), folder, "splash.png")
        count += 1

    write("values/ic_launcher_background.xml",
          "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n"
          "<resources>\n"
          "    <color name=\"ic_launcher_background\">#FEFCFA</color>\n"
          "</resources>\n")

    adaptive = (
        "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n"
        "<adaptive-icon xmlns:android=\"http://schemas.android.com/apk/res/android\">\n"
        "    <background android:drawable=\"@color/ic_launcher_background\"/>\n"
        "    <foreground android:drawable=\"@mipmap/ic_launcher_foreground\"/>\n"
        "</adaptive-icon>\n"
    )
    write("mipmap-anydpi-v26/ic_launcher.xml", adaptive)
    write("mipmap-anydpi-v26/ic_launcher_round.xml", adaptive)

    print("android res: %d PNG + 3 XML → %s" % (count, os.path.relpath(OUT, ROOT)))


if __name__ == "__main__":
    main()
