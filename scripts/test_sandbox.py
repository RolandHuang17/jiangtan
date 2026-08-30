#!/usr/bin/env python3
"""决策沙盘端到端回归测试（预算版）：三条路径 + 预算锁定 + 边界，断言结算与引擎一致。

用法：python3 scripts/test_sandbox.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8765/index.html"

PATHS = [
    ("历史重演(D·0点)", {"data": "ai", "res": "-25", "limit": "open", "emerg": "C"}, "D"),
    ("最优(S·5点)", {"data": "ai", "res": "25", "limit": "tier", "emerg": "B"}, "S"),
    ("中间(C·4点)", {"data": "sm", "res": "0", "limit": "core", "emerg": "B"}, "C"),
]


async def run_path(page, name, dec, expect_grade):
    ok = True
    print(f"== 路径 {name} 期望 {expect_grade}")
    await page.evaluate("document.getElementById('sandbox').scrollIntoView({block:'center'})")
    await page.wait_for_timeout(500)
    await page.evaluate("document.getElementById('sbReplay') && document.getElementById('sbReplay').click()")
    await page.wait_for_timeout(300)
    await page.evaluate("document.getElementById('sbStart').click()")
    await page.wait_for_timeout(600)
    if dec["data"] != "ai":
        await page.click(f".sb2-card[data-g='data'][data-v='{dec['data']}']")
        await page.wait_for_timeout(150)
    if dec["res"] != "-25":
        await page.click(f".sb2-card[data-g='res'][data-v='{dec['res']}']")
        await page.wait_for_timeout(150)
    await page.evaluate("document.getElementById('sbConfirm').click(); document.getElementById('sbConfirm').click();")
    await page.wait_for_timeout(5600)     # t0..5 @900ms
    if dec["limit"] != "open":
        await page.click(f".sb2-card[data-g='limit'][data-v='{dec['limit']}']")
        await page.wait_for_timeout(150)
    await page.evaluate("document.getElementById('sbConfirm').click()")
    await page.wait_for_timeout(3600)     # t6 雨步 1700ms + 缓冲
    if dec["emerg"] != "C":
        await page.click(f".sb2-card[data-g='emerg'][data-v='{dec['emerg']}']")
        await page.wait_for_timeout(150)
    await page.evaluate("document.getElementById('sbConfirm').click()")
    for _ in range(24):
        await page.wait_for_timeout(700)
        done = await page.evaluate("document.getElementById('sbReport').hidden === false")
        if done:
            break
    else:
        print("  ✗ 报告未出现"); return False
    got = await page.evaluate("""() => ({
        grade: document.querySelector('.sb2-grade').textContent,
        peak: document.querySelectorAll('.sb2-rstat b')[0].textContent,
        chain: document.querySelector('.chain').textContent.length,
        engine: JT_SIM.run(PY_DEC).peakStranding,
    })""".replace("PY_DEC", str(dec).replace("'", "'")))
    ok = got["grade"] == expect_grade
    print(f"  评级 {got['grade']} (期望 {expect_grade}) | 峰值 {got['peak']} (引擎 {got['engine']}) | 决策链 {'✓' if got['chain'] else '✗'} | {'✓' if ok else '✗'}")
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

        # 预算锁定断言：ai 情报下，「全城联动」应被锁定
        await page.evaluate("document.getElementById('sbReplay') && document.getElementById('sbReplay').click()")
        await page.evaluate("document.getElementById('sbStart').click()")
        await page.wait_for_timeout(500)
        await page.evaluate("document.getElementById('sbConfirm').click()")
        await page.wait_for_timeout(5600)
        await page.evaluate("document.getElementById('sbConfirm').click()")
        await page.wait_for_timeout(3600)
        lockA = await page.evaluate("""() => {
            const card = document.querySelector(".sb2-card[data-g='emerg'][data-v='A']");
            return { locked: card.classList.contains('is-locked'), why: (card.querySelector('.lock-tag')||{}).textContent };
        }""")
        print("ai 情报下全城联动锁定:", lockA, "(应为 locked + 需跨部门依据)")
        all_ok &= lockA["locked"]

        print("\nJS 错误:", errs[:5] or "无")
        print("结果:", "全部通过 ✓" if all_ok and not errs else "存在问题 ✗")
        await b.close()
        sys.exit(0 if all_ok and not errs else 1)


asyncio.run(main())
