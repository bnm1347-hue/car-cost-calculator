#!/usr/bin/env python3
"""테마 10색 × 밝게/어둡게 20조합의 본문 대비를 실제 화면에서 잰다.

배경은 스크린샷 픽셀에서, 카드 글자는 카드 유리색(반투명)을 배경 위에 합성해 계산한다.
"""
import http.server
import io
import json
import os
import socketserver
import threading

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PORT = 8815
THEMES = ["signature", "yellow", "blue", "green", "pink", "orange", "purple", "red", "white", "black"]


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass


def srgb(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def lum(rgb):
    return 0.2126 * srgb(rgb[0]) + 0.7152 * srgb(rgb[1]) + 0.0722 * srgb(rgb[2])


def ratio(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return round((hi + 0.05) / (lo + 0.05), 2)


def parse_color(s):
    s = s.strip()
    if s.startswith("rgba"):
        p = s[s.index("(") + 1:s.index(")")].split(",")
        return tuple(float(x) for x in p[:3]), float(p[3])
    if s.startswith("rgb"):
        p = s[s.index("(") + 1:s.index(")")].split(",")
        return tuple(float(x) for x in p[:3]), 1.0
    if s.startswith("#"):
        h = s[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)), 1.0
    return (255, 255, 255), 1.0


def blend(fg, a, bg):
    return tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3))


def main():
    from playwright.sync_api import sync_playwright
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), H)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    rows = []
    with sync_playwright() as p:
        for theme in THEMES:
            for mode in ("light", "dark"):
                b = p.chromium.launch()
                ctx = b.new_context(viewport={"width": 375, "height": 812}, device_scale_factor=2,
                                    is_mobile=True, has_touch=True, locale="ko-KR", timezone_id="Asia/Seoul")
                ctx.add_init_script(
                    "try{localStorage.setItem('yeoga.ui.v1', JSON.stringify({fs:'n',font:'gothic',theme:'%s',mode:'%s'}));}catch(e){}"
                    % (theme, mode))
                pg = ctx.new_page()
                pg.goto("http://127.0.0.1:%d/index.html?c=contrast" % PORT, wait_until="load")
                pg.wait_for_timeout(2200)
                vals = pg.evaluate("""() => {
                    const s = getComputedStyle(document.documentElement);
                    const cs = getComputedStyle(document.body);
                    return {
                      ink: s.getPropertyValue('--ink').trim(),
                      ink2: s.getPropertyValue('--ink2').trim(),
                      ink3: s.getPropertyValue('--ink3').trim(),
                      card: s.getPropertyValue('--glass-card').trim(),
                      bodyBg: cs.backgroundColor
                    };
                }""")
                png = pg.screenshot()
                im = Image.open(io.BytesIO(png)).convert("RGB")
                # 왼쪽 여백(배경) — 카드 바깥
                bg_px = im.getpixel((4, 1400))
                # 카드 안쪽 빈 곳(입력 카드 오른쪽 위 여백)
                card_px = im.getpixel((700, 700))
                ctx.close()
                b.close()
                ink, _ = parse_color(vals["ink"])
                ink2, _ = parse_color(vals["ink2"])
                ink3, _ = parse_color(vals["ink3"])
                glass, ga = parse_color(vals["card"])
                card_eff = blend(glass, ga, bg_px)
                rows.append({
                    "theme": theme, "mode": mode,
                    "bg": "#%02X%02X%02X" % bg_px,
                    "card_sample": "#%02X%02X%02X" % card_px,
                    "card_effect": "#%02X%02X%02X" % tuple(int(round(x)) for x in card_eff),
                    "ink_on_bg": ratio(ink, bg_px),
                    "ink_on_card": ratio(ink, card_eff),
                    "ink2_on_bg": ratio(ink2, bg_px),
                    "ink3_on_bg": ratio(ink3, bg_px),
                })
    httpd.shutdown()
    print(json.dumps(rows, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
