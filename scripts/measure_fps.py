#!/usr/bin/env python3
"""滚动流畅度测量（有头 Chrome，真实合成路径）：
- mouse.wheel 真实滚轮事件 → Lenis → ScrollTrigger 全链路
- rAF 帧间隔分布：>25ms / >50ms 的卡顿帧数与最大间隔
- PerformanceObserver longtask：主线程长任务计数与总耗时
用法：python3 scripts/measure_fps.py [标签]
"""
import asyncio
import json
import sys
from pathlib import Path

from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8765/index.html"
TAG = sys.argv[1] if len(sys.argv) > 1 else "run"

SEGMENTS = [
    ("hero->scene", "document.getElementById('scene').offsetTop", 10),
    ("scene->pulse", "document.getElementById('pulse').offsetTop", 10),
    ("pulse->nye", "document.getElementById('nye').offsetTop", 12),
    ("nye(内)", "document.getElementById('nye').offsetTop + document.getElementById('nye').offsetHeight * 0.5", 8),
    ("nye->reeds", "document.getElementById('reeds').offsetTop", 12),
    ("reeds(内)", "document.getElementById('reeds').offsetTop + document.getElementById('reeds').offsetHeight * 0.5", 8),
    ("reeds->map", "document.getElementById('mapview').offsetTop", 12),
    ("map(内)", "document.getElementById('mapview').offsetTop + 600", 6),
    ("map->success", "document.getElementById('success').offsetTop", 12),
    ("success->sandbox", "document.getElementById('sandbox').offsetTop", 12),
    ("sandbox->end", "document.body.scrollHeight", 12),
]

SETUP = """
() => {
  window.__gaps = []; window.__last = performance.now();
  window.__lt = { n: 0, ms: 0 };
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) { window.__lt.n++; window.__lt.ms += e.duration; }
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) {}
  const loop = now => {
    const d = now - window.__last;
    window.__last = now;
    if (d > 4) window.__gaps.push(d);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
"""

REPORT = """
() => {
  const g = window.__gaps.slice().sort((a, b) => b - a);
  return {
    gaps25: g.filter(x => x > 25).length,
    gaps50: g.filter(x => x > 50).length,
    max: Math.round(g[0] || 0),
    p95: Math.round(g[Math.floor(g.length * 0.05)] || 0),
    longtaskN: window.__lt.n, longtaskMs: Math.round(window.__lt.ms),
  };
}
"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel="chrome", headless=False,
                                    args=["--no-proxy-server", "--window-size=1440,900"])
        page = await b.new_page(viewport={"width": 1440, "height": 800})
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(2500)
        await page.evaluate(SETUP)

        results = {}
        for name, target, wheels in SEGMENTS:
            await page.evaluate(f"window.scrollTo(0, Math.max(0, {target} - 3200))")
            await page.wait_for_timeout(900)
            m0 = await page.evaluate(REPORT)
            await page.evaluate("window.__gaps = []; window.__lt = { n: 0, ms: 0 };")
            for _ in range(wheels):
                await page.mouse.wheel(0, 420)
                await page.wait_for_timeout(30)
            await page.wait_for_timeout(450)
            m1 = await page.evaluate(REPORT)
            results[name] = m1
            print(f"{name:16s} >25ms:{m1['gaps25']:3d}  >50ms:{m1['gaps50']:3d}  "
                  f"max:{m1['max']:4d}ms  p95:{m1['p95']:3d}ms  LT:{m1['longtaskN']}")
        await b.close()

        tot25 = sum(v["gaps25"] for v in results.values())
        tot50 = sum(v["gaps50"] for v in results.values())
        worst = max(results, key=lambda k: results[k]["gaps50"])
        print(f"\n>25ms 帧总数: {tot25} | >50ms 帧总数: {tot50} | 最差区段: {worst}")
        out = Path(f"/tmp/jt_fps_{TAG}.json")
        out.write_text(json.dumps(results, ensure_ascii=False, indent=1))
        print("saved →", out)


asyncio.run(main())
