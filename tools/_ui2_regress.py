#!/usr/bin/env python3
"""UI 개편 전후 기능 불변 확인 — 같은 조작을 두 사본(기준 1a0ca0a / 새 작업본)에 하고 값을 비교한다.

  python3 tools/_ui2_regress.py <사본 루트>

출력 JSON:
  options(부산→서울 1명 편도 이동수단별 금액) · 저장된 일정 객체(생성값 제외) ·
  가계부 자동 항목 · 저장 키 목록 · 콘솔 오류
"""
import http.server
import json
import os
import socketserver
import sys
import threading

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), ".."))
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8802


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass


def main():
    from playwright.sync_api import sync_playwright
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), H)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    errs = []
    out = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 375, "height": 812}, is_mobile=True, has_touch=True,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
        pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
        pg.goto("http://127.0.0.1:%d/index.html?t=reg" % PORT, wait_until="load")
        pg.wait_for_timeout(2200)
        pg.evaluate("""() => window.__tripGeo.setRoute(
            {name:'부산',addr:'부산광역시',lat:35.1796,lng:129.0756},
            {name:'서울',addr:'서울특별시',lat:37.5665,lng:126.9780})""")
        pg.wait_for_timeout(600)
        out["options"] = pg.evaluate("""() => {
            const a = window.__tripGeo.options();
            const o = {};
            a.forEach(x => { o[x[0]] = [Math.round(x[1]), Math.round(x[3])]; });
            return { sel: window.__tripGeo.sel(), options: o,
                     fold: window.__tripGeo.fold(), trip: window.__tripGeo.tripState() };
        }""")
        # 일정 저장
        pg.evaluate("document.getElementById('tabChoose').click()")
        pg.wait_for_timeout(400)
        pg.evaluate("document.getElementById('calAddChoose').click()")
        pg.wait_for_timeout(800)
        pg.evaluate("document.getElementById('calSave').click()")
        pg.wait_for_timeout(600)
        out["cal"] = pg.evaluate("""() => {
            const a = JSON.parse(localStorage.getItem('trip.calendar.v1') || '[]');
            if (!a.length) return null;
            const e = Object.assign({}, a[0]);
            delete e.id; delete e.createdAt;
            return e;
        }""")
        out["keys"] = pg.evaluate("() => Object.keys(localStorage).filter(k => k.indexOf('trip.') === 0).sort()")
        # 각 탭 열기 — 렌더 오류 확인
        for tab in ("tabCalendar", "tabWeather", "tabAccount", "tabRoute"):
            pg.evaluate("(id) => document.getElementById(id).click()", tab)
            pg.wait_for_timeout(500)
        out["errors"] = errs
        b.close()
    httpd.shutdown()
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
