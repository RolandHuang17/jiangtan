#!/usr/bin/env python3
"""决策沙盘端到端回归测试 v3（6 决策时刻）：三路径 + 预算 + 边界。"""
import asyncio
import sys

from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8765/index.html"

PATHS = [
    ("历史重演(D)", {"data": "ai", "res": "-25", "flow": "open", "emerg": "C", "evac": "none", "final": "keep"}, "D"),
    ("最优(S)", {"data": "ai", "res": "25", "flow": "tier", "emerg": "B", "evac": "walk", "final": "cast"}, "S"),
    ("中间(B)", {"data": "sm", "res": "0", "flow": "core", "emerg": "B", "evac": "walk", "final": "cast"}, "B"),
]

# 每个浮层确认后的推演等待（毫秒）
SEG_WAIT = {"deploy": 5800, "flow": 2800, "emerg": 3600, "evac": 3800, "final": 2200}


async def wait_choice(page, timeout_s=15):
    for _ in range(int(timeout_s * 2)):
        await page.wait_for_timeout(500)
        vis = await page.evaluate("!document.getElementById('sbChoice').hidden")
        if vis:
            return True
    return False


async def wait_report(page, timeout_s=15):
    for _ in range(int(timeout_s * 2)):
        await page.wait_for_timeout(500)
        done = await page.evaluate("!document.getElementById('sbReport').hidden")
        if done:
            return True
    return False


async def run_path(page, name, dec, expect_grade):
    print(f"== 路径 {name} 期望 {expect_grade}")
    await page.evaluate("document.getElementById('sandbox').scrollIntoView({block:'center'})")
    await page.wait_for_timeout(500)
    await page.evaluate("document.getElementById('sbReplay') && document.getElementById('sbReplay').click()")
    await page.wait_for_timeout(400)
    await page.evaluate("document.getElementById('sbStart').click()")
    assert await wait_choice(page, 8), "deploy not appeared"

    # 部署（data + res）
    if dec["data"] != "ai":
        await page.click(f".sb2-card[data-g='data'][data-v='{dec['data']}']")
        await page.wait_for_timeout(100)
    if dec["res"] != "-25":
        await page.click(f".sb2-card[data-g='res'][data-v='{dec['res']}']")
        await page.wait_for_timeout(100)
    await page.evaluate("document.getElementById('sbConfirm').click()")
    await page.wait_for_timeout(SEG_WAIT["deploy"])

    # 动线管理
    assert await wait_choice(page, 10), "flow not appeared"
    if dec["flow"] != "open":
        await page.click(f".sb2-card[data-g='flow'][data-v='{dec['flow']}']")
        await page.wait_for_timeout(100)
    await page.evaluate("document.getElementById('sbConfirm').click()")
    await page.wait_for_timeout(SEG_WAIT["flow"])

    # 雨情应急
    assert await wait_choice(page, 12), "emerg not appeared"
    if dec["emerg"] != "C":
        await page.click(f".sb2-card[data-g='emerg'][data-v='{dec['emerg']}']")
        await page.wait_for_timeout(100)
    await page.evaluate("document.getElementById('sbConfirm').click()")
    await page.wait_for_timeout(SEG_WAIT["emerg"])

    # 深夜疏散
    assert await wait_choice(page, 10), "evac not appeared"
    if dec["evac"] != "none":
        await page.click(f".sb2-card[data-g='evac'][data-v='{dec['evac']}']")
        await page.wait_for_timeout(100)
    await page.evaluate("document.getElementById('sbConfirm').click()")
    await page.wait_for_timeout(SEG_WAIT["evac"])

    # 零点收官
    assert await wait_choice(page, 10), "final not appeared"
    if dec["final"] != "keep":
        await page.click(f".sb2-card[data-g='final'][data-v='{dec['final']}']")
        await page.wait_for_timeout(100)
    await page.evaluate("document.getElementById('sbConfirm').click()")

    assert await wait_report(page, 20), "report not appeared"
    got = await page.evaluate(f"""() => {{
        const r = JT_SIM.run({dec});
        return {{ grade: document.querySelector('.sb2-grade').textContent,
                 peak: document.querySelectorAll('.sb2-rstat b')[0].textContent,
                 engine: r.peakStranding }};
    }}""")
    ok = got["grade"] == expect_grade
    print(f"  评级 {got['grade']} (期望 {expect_grade}) | 峰值 {got['peak']} (引擎 {got['engine']}) | {'✓' if ok else '✗'}")
    return ok


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel="chrome", args=["--no-proxy-server"])
        page = await b.new_page(viewport={"width": 1440, "height": 900})
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(1500)

        all_ok = True
        for name, dec, g in PATHS:
            all_ok &= await run_path(page, name, dec, g)

        print("\nJS 错误:", errs[:5] or "无")
        print("结果:", "全部通过 ✓" if all_ok and not errs else "存在问题 ✗")
        await b.close()
        sys.exit(0 if all_ok and not errs else 1)


asyncio.run(main())
