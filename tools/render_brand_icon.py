#!/usr/bin/env python3
"""brand/mwota-mark.svg 를 512×512 아이콘 PNG(brand/mwota-icon-512.png)로 굽는다.

앱 아이콘 원본은 brand/mwota-icon-512.png 하나이고, tools/make_icons.py 와
native-assets/make_android_assets.py 가 그 파일에서 각 크기를 만든다.
그래서 마크 그라데이션을 바꾸면 이 스크립트로 원본부터 다시 굽는다.

사용: python3 tools/render_brand_icon.py  (playwright 필요)
"""
import os
import asyncio

from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
SVG = os.path.join(ROOT, "brand", "mwota-mark.svg")
OUT = os.path.join(ROOT, "brand", "mwota-icon-512.png")
BG = "#FEFCFA"


async def main():
    with open(SVG, encoding="utf-8") as f:
        svg = f.read()
    html = (
        "<!doctype html><html><head><meta charset=\"utf-8\"><style>\n"
        "html,body{margin:0;padding:0;width:512px;height:512px;background:%s}\n"
        "svg{width:512px;height:512px;display:block}\n"
        "</style></head><body>%s</body></html>" % (BG, svg)
    )
    tmp = os.path.join(ROOT, ".icon-render.html")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(html)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox", "--force-color-profile=srgb"])
        page = await b.new_page(viewport={"width": 512, "height": 512}, device_scale_factor=1)
        await page.goto("file://" + tmp)
        await page.wait_for_timeout(300)
        await page.screenshot(path=OUT)
        await b.close()
    os.remove(tmp)
    print("rendered", OUT)


if __name__ == "__main__":
    asyncio.run(main())
