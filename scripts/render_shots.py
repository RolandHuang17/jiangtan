#!/usr/bin/env python3
"""渲染 web/index.html 并逐章节截图 → /tmp/jt_shots/*.png（供视觉验收）

注意：整节截图时固定导航会悬停在元素中部的视口位置造成穿模伪影，
故截图前临时隐藏导航（hero 除外，其在页面顶部属正常位置）。
"""
import asyncio
import pathlib

from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8765/index.html"
OUT = pathlib.Path("/tmp/jt_shots")
SECTIONS = ["hero", "scene", "pulse", "nye", "reeds", "diag", "adapt", "success", "sandbox", "ending"]


async def settle(page, ms=1600):
    await page.wait_for_timeout(ms)


async def shot_section(page, sid):
    el = page.locator(f"#{sid}")
    await el.scroll_into_view_if_needed()
    # 从节顶逐屏滚到底，触发全部懒图表/图片/渐显
    await page.evaluate(f"""() => new Promise(res => {{
        const sec = document.getElementById('{sid}');
        const top = sec.offsetTop, bottom = top + sec.offsetHeight;
        let y = top - 80;
        const step = () => {{
            window.scrollTo(0, y); y += 500;
            if (y < bottom + 200) setTimeout(step, 90); else res();
        }};
        step();
    }})""")
    await page.evaluate(f"window.scrollTo(0, document.getElementById('{sid}').offsetTop - 60)")
    await settle(page)
    await el.screenshot(path=str(OUT / f"{sid}.png"))
    print("shot", sid)


async def main():
    OUT.mkdir(exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(channel="chrome", args=["--no-proxy-server"])
        page = await browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        await page.goto(URL, wait_until="networkidle")
        await settle(page, 2000)

        for sid in SECTIONS:
            await shot_section(page, sid)
            if sid == "hero":  # 其余整节截图隐藏固定导航，避免穿模伪影
                await page.add_style_tag(content="#topnav{display:none!important}")

        # ---- 潮涌地图：多状态截图 ----
        await page.evaluate("document.getElementById('mapview').scrollIntoView()")
        await page.wait_for_timeout(1200)   # 地图懒初始化
        await page.wait_for_timeout(3200)   # load + 自动播放 + 粒子
        await page.locator("#mapShell").screenshot(path=str(OUT / "map-init.png"))
        print("shot map-init")

        await page.click("#mapChips .mchip[data-ev='reeds']")
        await page.wait_for_timeout(2200)
        await page.locator("#mapShell").screenshot(path=str(OUT / "map-reeds.png"))
        print("shot map-reeds")

        await page.click("#map3d")
        await page.wait_for_timeout(1900)
        await page.locator("#mapShell").screenshot(path=str(OUT / "map-3d.png"))
        print("shot map-3d")
        await page.click("#map3d")          # 切回俯视

        await page.evaluate("window.__jtMap && window.__jtMap.openPanel('永清门')")
        await page.wait_for_timeout(1200)
        await page.locator("#mapShell").screenshot(path=str(OUT / "map-panel.png"))
        print("shot map-panel")

        # ---- 沙盘：指挥室之夜全流程 ----
        await page.evaluate("document.getElementById('sandbox').scrollIntoView({block:'center'})")
        await page.wait_for_timeout(900)
        await page.evaluate("document.getElementById('sbStart').click()")
        await page.wait_for_timeout(700)     # 勤务部署浮层
        await page.locator("#sb2Shell").screenshot(path=str(OUT / "sb-deploy.png"))
        print("shot sb-deploy")
        await page.evaluate("document.getElementById('sbConfirm').click()")   # 默认：AI+削减25%（历史选择）
        await page.wait_for_timeout(3400)    # 18:00-20:30 播放
        await page.locator("#sb2Shell").screenshot(path=str(OUT / "sb-limit.png"))
        print("shot sb-limit")
        await page.evaluate("document.getElementById('sbConfirm').click()")   # 限流默认全部开放
        await page.wait_for_timeout(900)
        await page.click(".sb2-card[data-g='emerg'][data-v='B']")             # 切应急方案 B
        await page.evaluate("document.getElementById('sbConfirm').click()")
        await page.wait_for_timeout(3200)    # 21:00-00:30 播放中
        await page.locator("#sb2Shell").screenshot(path=str(OUT / "sb-run.png"))
        print("shot sb-run")
        await page.wait_for_timeout(4800)    # 播完 + 结算报告
        await page.locator("#sbReport").screenshot(path=str(OUT / "sb-report.png"))
        print("shot sb-report")

        # ---- 收尾 ----
        await page.evaluate("document.querySelectorAll('details.fold').forEach(d => d.open = true)")
        await page.evaluate("document.getElementById('ending').scrollIntoView()")
        await settle(page, 800)
        await page.locator("#ending").screenshot(path=str(OUT / "ending-open.png"))
        print("shot ending-open")

        if errors:
            print("PAGE ERRORS:")
            for e in errors[:10]:
                print("  ", e[:300])
        else:
            print("no page errors")
        await browser.close()

asyncio.run(main())
