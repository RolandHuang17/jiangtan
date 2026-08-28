#!/usr/bin/env python3
"""按页面实际用字，把两个字体源文件子集化为 woff2。

字体源（需先置于 CACHE，可用 curl 下载）：
  mashanzheng.ttf  ← https://github.com/google/fonts/raw/main/ofl/mashanzheng/MaShanZheng-Regular.ttf
  notoserifsc.ttf  ← https://github.com/google/fonts/raw/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf

产出 web/assets/fonts/：calli.woff2（书法 hero）、serif-700.woff2（章节标题）。
"""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / "web" / "assets" / "fonts"
OUT.mkdir(parents=True, exist_ok=True)
CACHE = Path("/tmp/jt_font_cache")
MSZ = CACHE / "mashanzheng.ttf"
NSC = CACHE / "notoserifsc.ttf"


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

    text = collect_text()
    print(f"页面用字：{len(text)} 个字符")

    subset_font(MSZ, text, OUT / "calli.woff2")

    # 可变宋体：实例化 700 字重再子集
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    inst = CACHE / "notoserifsc-700.ttf"
    vf = TTFont(str(NSC))
    instantiateVariableFont(vf, {"wght": 700}, inplace=True)
    vf.save(str(inst))
    subset_font(inst, text, OUT / "serif-700.woff2")
    print("字体子集完成 →", OUT)


if __name__ == "__main__":
    main()
