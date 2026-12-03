#!/usr/bin/env python3
"""UI 개편(시안 2) 스크린샷 — 5개 탭 × 테마 10종 × 밝게/어둡게.

사용:
  python3 tools/_ui2_shots.py before            # 기본(뭐타 테마) 5탭 밝게/어둡게 → screenshots/ui2-before-*
  python3 tools/_ui2_shots.py after             # 기본(뭐타 테마) 5탭 밝게/어둡게 → screenshots/ui2-after-*
  python3 tools/_ui2_shots.py themes            # 20조합(테마10×모드2) → screenshots/ui2-theme-<theme>-<mode>.png
  python3 tools/_ui2_shots.py one <theme> <mode> <out.png>
"""
import http.server
import os
import socketserver
import sys
import threading

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SHOTS = os.path.abspath(os.path.join(ROOT, "..", "screenshots"))
os.makedirs(SHOTS, exist_ok=True)
PORT = 8795

TABS = [
    ("where", "tabRoute"),
    ("mwota", "tabChoose"),
    ("calendar", "tabCalendar"),
    ("travel", "tabWeather"),
    ("account", "tabAccount"),
]
THEMES = ["signature", "yellow", "blue", "green", "pink", "orange", "purple", "red", "white", "black"]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass


def serve():
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def ctx_new(p, theme, mode):
    browser = p.chromium.launch()
    ctx = browser.new_context(
        viewport={"width": 375, "height": 812}, device_scale_factor=2,
        is_mobile=True, has_touch=True,
        user_agent=("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) "
                    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"),
        locale="ko-KR", timezone_id="Asia/Seoul")
    # 화면 설정(테마·모드)을 미리 저장해 두고 연다
    ctx.add_init_script(
        "try{localStorage.setItem('yeoga.ui.v1', JSON.stringify({fs:'n',font:'gothic',theme:'%s',mode:'%s'}));}catch(e){}"
        % (theme, mode))
    return browser, ctx


def prepare(page):
    page.goto("http://127.0.0.1:%d/index.html?nocache=ui2" % PORT, wait_until="load")
    page.wait_for_timeout(2600)
    page.evaluate("() => { const b=document.querySelector('#yg-install .yg-x'); if(b) b.click(); }")
    page.wait_for_timeout(400)
    # 오프라인 안내 토스트는 화면을 가리므로 아예 그리지 않게 하고 찍는다
    page.add_style_tag(content="#toast,#lgToast,.yg-offline{-webkit-filter:none!important;display:none!important}")
    page.wait_for_timeout(250)


def shoot_tabs(page, prefix, errors):
    out = []
    for name, tab in TABS:
        page.evaluate("window.scrollTo(0,0)")
        page.evaluate("(id) => document.getElementById(id).click()", tab)
        page.wait_for_timeout(900)
        path = os.path.join(SHOTS, "%s-%s.png" % (prefix, name))
        page.screenshot(path=path)
        out.append(path)
    return out


def main():
    from playwright.sync_api import sync_playwright
    mode_arg = sys.argv[1] if len(sys.argv) > 1 else "before"
    httpd = serve()
    errors = []
    with sync_playwright() as p:
        if mode_arg in ("before", "after"):
            for mode in ("light", "dark"):
                browser, ctx = ctx_new(p, "signature", mode)
                page = ctx.new_page()
                page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
                page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
                prepare(page)
                shoot_tabs(page, "ui2-%s-%s" % (mode_arg, mode), errors)
                ctx.close()
                browser.close()
        elif mode_arg == "themes":
            for theme in THEMES:
                for mode in ("light", "dark"):
                    browser, ctx = ctx_new(p, theme, mode)
                    page = ctx.new_page()
                    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
                    page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
                    prepare(page)
                    page.evaluate("window.scrollTo(0,0)")
                    page.screenshot(path=os.path.join(SHOTS, "ui2-theme-%s-%s.png" % (theme, mode)))
                    ctx.close()
                    browser.close()
        elif mode_arg == "one":
            theme, mode, out = sys.argv[2], sys.argv[3], sys.argv[4]
            browser, ctx = ctx_new(p, theme, mode)
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
            prepare(page)
            page.screenshot(path=out)
            ctx.close()
            browser.close()
    httpd.shutdown()
    print("errors:", errors if errors else "none")


if __name__ == "__main__":
    main()
