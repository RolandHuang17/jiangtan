#!/usr/bin/env python3
"""按页面实际用字，把字体源文件子集化为 woff2。

字体源（需先置于 CACHE，可用 curl 下载）：
  mashanzheng.ttf      ← https://github.com/google/fonts/raw/main/ofl/mashanzheng/MaShanZheng-Regular.ttf
  notoserifsc.ttf      ← https://github.com/google/fonts/raw/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf
  yanshixiaxingkai.ttf ← https://github.com/wordshub/free-font/raw/master/assets/font/%E4%B8%AD%E6%96%87/%E5%85%B6%E4%BB%96%E5%AD%97%E4%BD%93/%E6%BC%94%E7%A4%BA%E5%A4%8F%E8%A1%8C%E6%A5%B7.ttf
                         （演示夏行楷，免费商用）
  pangmencushu.ttf     ← https://github.com/wordshub/free-font/raw/master/assets/font/%E4%B8%AD%E6%96%87/%E5%BA%9E%E9%97%A8%E6%AD%A3%E9%81%93%E5%AD%97%E4%BD%93%E7%B3%BB%E5%88%97/%E5%BA%9E%E9%97%A8%E6%AD%A3%E9%81%93%E7%B2%97%E4%B9%A6%E4%BD%93.ttf
                         （庞门正道粗书体，免费商用；hero 标题/过场卡，大气磅礴）

产出 web/assets/fonts/：calli.woff2（书法回退）、serif-700.woff2（章节标题）、
hero-brush.woff2（金字标题/过场卡 hook）。源文件缺失的项自动跳过。
"""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / "web" / "assets" / "fonts"
OUT.mkdir(parents=True, exist_ok=True)
CACHE = Path("/tmp/jt_font_cache")
MSZ = CACHE / "mashanzheng.ttf"
NSC = CACHE / "notoserifsc.ttf"
YSK = CACHE / "yanshixiaxingkai.ttf"
PMC = CACHE / "pangmencushu.ttf"

# 书法主字体只用在小范围文本：hero 两行标题、过场卡 hook 与大字。
# 只收录这部分用字，控制体积（几十 KB 级）；页面文案改动后需重跑本脚本。
BRUSH_TEXT = (
    "江滩潮涌智防破局"
    "潮韧演"
    "看不见的流量正从哪扇门涌入"
    "迭代优化一套系统如何学会变强"
    "这一次指挥台交给你"
    "，。？：、！·—"
)


def collect_text() -> str:
    """收集页面全部用字：HTML + JS（图表文案/日志/沙盘文案都在 JS 里）。"""
    chars = set("0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
                "。，、；：？！「」『』（）《》——…·×％%℃+-—:/ ")
    js = ROOT.parent / "web" / "assets" / "js"
    for f in [ROOT.parent / "web" / "index.html", js / "main.js", js / "sim.js"]:
        chars |= set(f.read_text(encoding="utf8"))
    chars.discard("\n")
    chars.discard("\t")
    return "".join(sorted(chars))


def subset_font(src: Path, text: str, out: Path):
    from fontTools import subset
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    font = subset.load_font(str(src), opts)
    subsetter = subset.Subsetter(opts)
    subsetter.populate(text=text)
    subsetter.subset(font)
    subset.save_font(font, str(out), opts)
    print(f"  {out.name}: {out.stat().st_size / 1024:.0f} KB")


def main():
    try:
        import brotli  # noqa: F401
        from fontTools.ttLib import TTFont  # noqa: F401
    except ImportError:
        subprocess.run(["pip3", "install", "brotli", "fonttools", "--quiet"], check=True)

    if MSZ.exists():
        subset_font(MSZ, collect_text(), OUT / "calli.woff2")
    else:
        print(f"  跳过 calli.woff2（缺 {MSZ.name}）")

    if NSC.exists():
        # 可变宋体：实例化 700 字重再子集
        from fontTools.ttLib import TTFont
        from fontTools.varLib.instancer import instantiateVariableFont
        inst = CACHE / "notoserifsc-700.ttf"
        vf = TTFont(str(NSC))
        instantiateVariableFont(vf, {"wght": 700}, inplace=True)
        vf.save(str(inst))
        subset_font(inst, collect_text(), OUT / "serif-700.woff2")
    else:
        print(f"  跳过 serif-700.woff2（缺 {NSC.name}）")

    if PMC.exists():
        # 庞门正道粗书体为当前主书法字体，优先生成
        subset_font(PMC, BRUSH_TEXT, OUT / "hero-brush.woff2")
    elif YSK.exists():
        subset_font(YSK, BRUSH_TEXT, OUT / "hero-brush.woff2")
    else:
        print("  跳过 hero-brush.woff2（缺 pangmencushu.ttf / yanshixiaxingkai.ttf）")

    print("字体子集完成 →", OUT)


if __name__ == "__main__":
    main()
