#!/usr/bin/env python3
"""江滩办客流数据清洗：104 个 xlsx → web/assets/data/*.json

数据源结构（全部单 sheet "Sheet0"，表头 7 列，单元格均为文本型数字）：
  区域名称 | 进客流 | 进客流占比(%) | 进客流排名 | 出客流 | 出客流占比(%) | 出客流排名
第一行数据固定为"汉口江滩总"。
"""
import json
import re
import warnings
from datetime import date
from pathlib import Path

from openpyxl import load_workbook

warnings.filterwarnings("ignore")

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "江滩办数据"
OUT = ROOT / "web" / "assets" / "data"
OUT.mkdir(parents=True, exist_ok=True)

HEADER = ["区域名称", "进客流", "进客流占比(%)", "进客流排名", "出客流", "出客流占比(%)", "出客流排名"]
TOTAL_NAME = "汉口江滩总"


def parse_sheet(path: Path):
    """返回 (总行, [门行])，数值已转 int/float，缺失门不出现。"""
    wb = load_workbook(path)
    ws = wb[wb.sheetnames[0]]
    rows = list(ws.iter_rows(values_only=True))
    if [str(c) if c is not None else "" for c in rows[0][:7]] != HEADER:
        raise ValueError(f"{path}: 表头不符 {rows[0][:7]}")
    total, gates = None, []
    for r in rows[1:]:
        if r[0] is None:
            continue
        item = {
            "name": str(r[0]).strip(),
            "in": int(r[1]),
            "in_pct": float(r[2]),
            "in_rank": int(r[3]),
            "out": int(r[4]),
            "out_pct": float(r[5]),
            "out_rank": int(r[6]),
        }
        if item["name"] == TOTAL_NAME:
            total = item
        else:
            gates.append(item)
    if total is None:
        raise ValueError(f"{path}: 缺少汉口江滩总行")
    return total, gates


def daily_date(filename: str, year: int = 2025):
    """'25.1.16.xlsx'→date(2025,1,16)；'10.26.xlsx'→date(year,10,26)；特判 '25..5.30.xlsx' 双点。"""
    stem = filename.removesuffix(".xlsx")
    stem = stem.replace("..", ".")  # 25..5.30 → 25.5.30
    parts = stem.split(".")
    if len(parts) == 3:
        _, m, d = parts
        return date(year, int(m), int(d))
    if len(parts) == 2:
        m, d = parts
        return date(year, int(m), int(d))
    raise ValueError(f"无法解析日期: {filename}")


def read_daily(path: Path, group: str, year: int = 2025, dup_of: str | None = None,
               date_override=None):
    total, gates = parse_sheet(path)
    d = date_override or daily_date(path.name, year)
    return {
        "date": d.isoformat(),
        "group": group,
        "file": path.name,
        "dup_of": dup_of,
        "total_in": total["in"],
        "total_out": total["out"],
        "gates": gates,
    }


def read_monthly(path: Path, month: str):
    total, gates = parse_sheet(path)
    return {"month": month, "total_in": total["in"], "total_out": total["out"], "gates": gates}


def main():
    daily, monthly = [], []

    # ---- 基线：2025 年 1-9 月每月 3 个随机日 ----
    base_dir = DATA / "模拟单日数据（补充）"
    holidays = {"2025-04-04": "清明假期", "2025-05-03": "五一假期"}
    for f in sorted(base_dir.glob("*.xlsx")):
        rec = read_daily(f, "baseline")
        if rec["date"] in holidays:
            rec["group"] = "holiday"
            rec["holiday"] = holidays[rec["date"]]
        daily.append(rec)

    # ---- 芦苇荡期：10.21-12.20 连续 61 天（12.12 与 12.11 整表重复）----
    for sub, lo, hi in [("10月下旬", 21, 31), ("11月", 1, 30), ("12月上中旬", 1, 20)]:
        for f in (DATA / "25芦苇荡" / sub).glob("*.xlsx"):
            m = re.match(r"(\d+)\.(\d+)\.xlsx", f.name)
            mo, dd = int(m.group(1)), int(m.group(2))
            dup = "12.11.xlsx" if f.name == "12.12.xlsx" else None
            daily.append(read_daily(f, "reeds", dup_of=dup))
            assert mo in (10, 11, 12) and lo <= dd <= hi, f"意外文件 {f}"

    # ---- 渡江节 2025/2026、跨年夜 2024 ----
    daily.append(read_daily(DATA / "渡江节" / "25.7.16.xlsx", "dujiangjie", year=2025))
    daily.append(read_daily(DATA / "渡江节" / "26.7.16.xlsx", "dujiangjie", year=2026))
    daily.append(read_daily(DATA / "跨年夜" / "跨年夜进出客量.xlsx", "crossyear",
                            year=2024, date_override=date(2024, 12, 31)))

    # ---- 月粒度 13 个文件 ----
    for f in sorted((DATA / "25芦苇荡" / "25单月出入量（补充）").glob("25.*.xlsx")):
        monthly.append(read_monthly(f, f"2025-{int(f.stem.split('.')[1]):02d}"))
    monthly.append(read_monthly(DATA / "25芦苇荡" / "2025.10总出入量.xlsx", "2025-10"))
    monthly.append(read_monthly(DATA / "25芦苇荡" / "2025.11月总出入量.xlsx", "2025-11"))
    monthly.append(read_monthly(DATA / "25芦苇荡" / "2025.12月总出入量.xlsx", "2025-12"))
    monthly.append(read_monthly(DATA / "跨年夜" / "24.12.xlsx", "2024-12"))
    monthly.sort(key=lambda x: x["month"])

    daily.sort(key=lambda x: x["date"])

    # ---- 门并集与聚合 ----
    gate_union, seen = [], set()
    for rec in daily + monthly:
        for g in rec["gates"]:
            if g["name"] not in seen:
                seen.add(g["name"])
                gate_union.append(g["name"])

    # 基线日均（剔除假期）
    base = [r for r in daily if r["group"] == "baseline"]
    base_avg_in = sum(r["total_in"] for r in base) / len(base)
    # 芦苇荡期日均
    reeds = [r for r in daily if r["group"] == "reeds"]
    reeds_avg_in = sum(r["total_in"] for r in reeds) / len(reeds)

    # 永清门基线日均进客流（芦苇荡叙事用）
    yongqing_base = [
        next(g["in"] for g in r["gates"] if g["name"] == "永清门")
        for r in base
        if any(g["name"] == "永清门" for g in r["gates"])
    ]
    yongqing_base_avg = sum(yongqing_base) / len(yongqing_base)

    gates_meta = {
        "union": gate_union,
        "baseline_avg_in_per_gate": {
            g: round(
                sum(next((x["in"] for x in r["gates"] if x["name"] == g), 0) for r in base)
                / len([r for r in base if any(x["name"] == g for x in r["gates"])] or [1])
            )
            for g in gate_union
        },
        "yongqing_baseline_avg_in": round(yongqing_base_avg),
    }

    # ---- 事件关键事实（滞留数字来自平台截图人工读取，非 xlsx）----
    events = {
        "crossyear": {
            "date": "2024-12-31",
            "total_in": 107286,
            "total_out": 96885,
            "dec2024_in": 1179704,
            "day_share_of_month_pct": round(107286 / 1179704 * 100, 1),
            "peak_cum_retention": 30414,
            "peak_cum_retention_time": "次日 00:05（元旦凌晨）",
            "source": "平台截图《跨年夜累计滞留》",
        },
        "dujiangjie_2025": {
            "date": "2025-07-16",
            "total_in": 38045,
            "total_out": 36114,
            "peak_retention": 14802,
            "peak_retention_time": "20:10-20:15",
            "source": "平台截图《25渡江节累计滞留》",
        },
        "dujiangjie_2026": {
            "date": "2026-07-16",
            "total_in": 36235,
            "total_out": 36335,
            "peak_retention": 12978,
            "peak_retention_time": "20:00-20:05",
            "source": "平台截图《26渡江节累计滞留》",
        },
        "reeds": {
            "peak_day": "2025-11-01",
            "peak_in": 161448,
            "baseline_avg_in": round(base_avg_in),
            "multiple": round(161448 / base_avg_in, 1),
            "yongqing_peak_in": 37078,
            "yongqing_baseline_avg_in": round(yongqing_base_avg),
        },
    }

    meta = {
        "generated": date.today().isoformat(),
        "counts": {"daily": len(daily), "monthly": len(monthly), "gates": len(gate_union)},
        "baseline_avg_in": round(base_avg_in),
        "reeds_avg_in": round(reeds_avg_in),
        "known_issues": [
            "12.12.xlsx 与 12.11.xlsx 整表重复，日序列中标记 dup_of",
            "江汉门 2025 年 3-4 月及 25.3 整月进出客流为 0（疑似闸口改造关闭）",
            "25.1.10 等个别文件门数不足 21（缺失门记 null）",
            "平台截图的累计进出数约为 xlsx 总数的 2 倍（口径差），滞留数字以截图为准并注明",
            "基线日均剔除清明(4.4)、五一(5.3)两个假日样本",
        ],
    }

    (OUT / "daily.json").write_text(json.dumps(daily, ensure_ascii=False, separators=(",", ":")))
    (OUT / "monthly.json").write_text(json.dumps(monthly, ensure_ascii=False, separators=(",", ":")))
    (OUT / "gates.json").write_text(json.dumps(gates_meta, ensure_ascii=False, separators=(",", ":")))
    (OUT / "events.json").write_text(json.dumps(events, ensure_ascii=False, indent=1))
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))

    # 合并输出为 data.js（全局变量），页面双击 file:// 打开时无需 http 请求
    bundle = {"daily": daily, "monthly": monthly, "gates": gates_meta,
              "events": events, "meta": meta}
    (OUT / "data.js").write_text(
        "window.JT_DATA = " + json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + ";"
    )

    print(f"daily={len(daily)} monthly={len(monthly)} gates={len(gate_union)}")
    print(f"基线日均进={base_avg_in:,.0f}  芦苇荡日均进={reeds_avg_in:,.0f}")
    print(f"芦苇荡峰值倍数={events['reeds']['multiple']}  永清门基线日均={yongqing_base_avg:,.0f}")
    print(f"跨年夜占12月比={events['crossyear']['day_share_of_month_pct']}%")


if __name__ == "__main__":
    main()
