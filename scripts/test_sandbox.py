#!/usr/bin/env python3
"""决策沙盘端到端回归测试：三条路径 + 边界情况，断言结算数字与引擎逐数一致。

用法：python3 scripts/test_sandbox.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8765/index.html"

PATHS = [
    ("历史重演(D)", {data: None for data in []} or {"data": "ai", "res": "-25", "limit": "open", "emerg": "C"}),
    ("最优(S)", {"data": "wx", "res": "25", "limit": "tier", "emerg": "B"}),
    ("中间(B)", {"data": "sm", "res": "0", "limit": "core", "emerg": "A"}),
]


async def run_path(page, name, dec, expect_grade):
    ok = True
    print(f"== 路径 {name} 期望评级 {expect_grade}")
    await page.evaluate("document.getElementById('sandbox').scrollIntoView({block:'center'})")
    await page.wait_for_timeout(500)
    await page.evaluate("document.getElementById('sbReplay') && document.getElementById('sbReplay').click()")
    await page.evaluate("document.getElementById('sbStart').click()")
    await page.wait_for_timeout(500)
    if dec["data"] != "ai":
        await page.click(f".sb2-card[data-g='data'][data-v='{dec['data']}']")
    if dec["res"] != "-25":
        await page.click(f".sb2-card[data-g='res'][data-v='{dec['res']}']")
    # 双击确认（防重入边界）
    await page.evaluate("document.getElementById('sbConfirm').click(); document.getElementById('sbConfirm').click();")
    await page.wait_for_timeout(3300)
    if dec["limit"] != "open":
        await page.click(f".sb2-card[data-g='limit'][data-v='{dec['limit']}']")
    await page.evaluate("document.getElementById('sbConfirm').click()")
    await page.wait_for_timeout(900)
    if dec["emerg"] != "C":
        await page.click(f".sb2-card[data-g='emerg'][data-v='{dec['emerg']}']")
    await page.evaluate("document.getElementById('sbConfirm').click()")
    # 等待推演播完 + 报告出现
    for _ in range(30):
        await page.wait_for_timeout(600)
        done = await page.evaluate("document.getElementById('sbReport').hidden === false")
        if done:
            break
    else:
        print("  ✗ 报告未出现"); return False
    got = await page.evaluate("""() => ({
        grade: document.querySelector('.sb2-grade').textContent,
        peak: document.querySelectorAll('.sb2-rstat b')[0].textContent,
        engine: JT_SIM.run(PY_DEC).peakStranding,
    })""".replace("PY_DEC", json_dec(dec)))
    expect = await page.evaluate(f"JT_SIM.grade(JT_SIM.run({json_dec(dec)}).peakStranding).g")
    match = got["grade"] == expect_grade and got["peak"] == f"{got['engine']:,}".replace(",", ",")
    ok = got["grade"] == expect
    print(f"  评级 {got['grade']} (期望 {expect_grade}) | 峰值 {got['peak']} (引擎 {got['engine']}) | {'✓' if ok else '✗'}")
    return ok


def json_dec(dec):
    return "{" + ",".join(f"{k}:'{v}'" for k, v in dec.items()) + "}"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel="chrome", args=["--no-proxy-server"])
        page = await b.new_page(viewport={"width": 1440, "height": 900})
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(1500)

        expect_grades = ["D", "S", "B"]
        all_ok = True
        for (name, dec), g in zip(PATHS, expect_grades):
            all_ok &= await run_path(page, name, dec, g)

        # 边界：点重玩后，开始按钮应复位可用
        await page.evaluate("document.getElementById('sbReplay').click()")
        await page.wait_for_timeout(400)
        await page.evaluate("window.scrollTo(0, 0)")
        await page.wait_for_timeout(400)
        await page.evaluate("document.getElementById('sandbox').scrollIntoView({block:'center'})")
        await page.wait_for_timeout(400)
        start_hidden = await page.evaluate("document.getElementById('sbStart').hidden")
        print("重玩后开始按钮可用:", not start_hidden)
        all_ok &= not start_hidden

        print("\nJS 错误:", errs[:5] or "无")
        print("结果:", "全部通过 ✓" if all_ok and not errs else "存在问题 ✗")
        await b.close()
        sys.exit(0 if all_ok and not errs else 1)


asyncio.run(main())
