/* ============ 江滩潮涌 · 智防破局 ============ */
/* 数据由 scripts/prepare_data.py 生成：window.JT_DATA = {daily, monthly, gates, events, meta} */
(function () {
  "use strict";
  const D = window.JT_DATA;
  if (!D) { document.body.innerHTML = "<p style='padding:100px'>数据未加载：请先运行 scripts/prepare_data.py</p>"; return; }

  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
  const WAN = n => (n / 10000).toFixed(n >= 100000 ? 1 : 2) + " 万";
  const fmt = n => Number(n).toLocaleString("zh-CN");
  const charts = [];   // 所有 echarts 实例，统一 resize

  const GROUP_NAME = { baseline: "普通监测日", holiday: "假日", reeds: "芦苇荡期", dujiangjie: "渡江节", crossyear: "跨年夜" };
  const GROUP_COLOR = { baseline: "#2c5f7c", holiday: "#d97b1c", reeds: "#b8432f", dujiangjie: "#7a5195", crossyear: "#ef5350" };

  /* ================= 通用图表底座 ================= */
  function mkChart(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    const existing = echarts.getInstanceByDom(el);
    if (existing) return existing;               // 已有实例直接复用（热力图进/出切换）
    const c = echarts.init(el);
    charts.push(c);
    return c;
  }
  function axisDark(opt) {
    return Object.assign({
      axisLine: { lineStyle: { color: "#2c3e52" } },
      axisTick: { show: false },
      axisLabel: { color: "#8ba0b5", fontFamily: FONT },
      splitLine: { lineStyle: { color: "rgba(255,255,255,.07)" } },
    }, opt || {});
  }
  function axisLight(opt) {
    return Object.assign({
      axisLine: { lineStyle: { color: "#d8d2c6" } },
      axisTick: { show: false },
      axisLabel: { color: "#7c766a", fontFamily: FONT },
      splitLine: { lineStyle: { color: "#eee9df" } },
    }, opt || {});
  }

  /* ================= S1 门级气泡带（自定义 SVG） ================= */
  function buildGateStrip() {
    const el = document.getElementById("gateStrip");
    if (!el) return;
    const SHORT = { "黄埔门车行": "黄埔车行", "粤汉码头车行": "粤汉车行", "汽渡码头车行": "汽渡车行", "三期3号人行闸口": "三期3号闸口" };
    const base = D.gates.baseline_avg_in_per_gate;
    const ordered = Object.entries(base).sort((a, b) => b[1] - a[1]);
    const W = el.clientWidth || 900, H = el.clientHeight || 300;
    const maxV = ordered[0][1];
    const maxR = 38, minR = 3.5;
    const r = v => minR + Math.sqrt(v / maxV) * (maxR - minR);
    const n = ordered.length;
    const padL = 88, padR = 60;
    const gap = (W - padL - padR) / (n - 1);
    const cy = H * 0.55;

    let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%">`;
    svg += `<defs><linearGradient id="rg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#9ec9dd" stop-opacity=".38"/><stop offset="1" stop-color="#9ec9dd" stop-opacity=".10"/></linearGradient></defs>`;
    svg += `<path d="M0,${cy - 42} C ${W * .22},${cy - 68} ${W * .34},${cy - 18} ${W * .52},${cy - 36}
      C ${W * .70},${cy - 54} ${W * .84},${cy - 22} ${W},${cy - 40} L ${W},${cy + 42}
      C ${W * .84},${cy + 24} ${W * .70},${cy + 56} ${W * .52},${cy + 38}
      C ${W * .34},${cy + 20} ${W * .22},${cy + 64} 0,${cy + 40} Z" fill="url(#rg)"/>`;
    svg += `<text x="${W - 8}" y="20" text-anchor="end" font-size="12" fill="#a8a294" font-family="${FONT}">江水带 · 汉口江滩沿岸（按普通日客流规模排布，非地理坐标）</text>`;
    svg += `<text x="10" y="${cy + 72}" font-size="12" fill="#7fa6ba" font-family="${FONT}">长江</text>`;

    ordered.forEach(([name, v], i) => {
      const x = padL + gap * i, rad = r(v);
      const col = i < 3 ? "#b8432f" : "#2c5f7c";
      svg += `<circle cx="${x}" cy="${cy}" r="${rad.toFixed(1)}" fill="${col}" fill-opacity="${i < 8 ? 0.82 : 0.45}">
        <title>${name} · 普通日日均进客流 ${fmt(v)} 人</title></circle>`;
      // 名称：高低两行交错，避免相邻叠压
      const nUp = i % 2 === 0;
      const ny = nUp ? cy - rad - 14 : cy - rad - 32;
      svg += `<text x="${x}" y="${ny}" text-anchor="middle" font-size="12" fill="#4a463e" font-family="${FONT}">${SHORT[name] || name}</text>`;
      // 数值：仅前 6 名，放在名称对侧，同样交错
      if (i < 6) {
        const vy = nUp ? cy + rad + 30 : cy + rad + 14;
        svg += `<text x="${x}" y="${vy}" text-anchor="middle" font-size="11" fill="#8a8578" font-family="${FONT}">${fmt(v)}</text>`;
      }
    });
    svg += `</svg>`;
    el.innerHTML = svg;
  }

  /* ================= S2 全年散点 ================= */
  function buildYearScatter() {
    const c = mkChart("yearScatter"); if (!c) return;
    const pts = D.daily.map(r => ({
      value: [r.date, r.total_in],
      g: r.group, out: r.total_out, dup: r.dup_of, holiday: r.holiday,
      itemStyle: {
        color: GROUP_COLOR[r.group],
        opacity: r.group === "baseline" ? 0.75 : 0.95,
        borderColor: "#fff", borderWidth: r.group === "baseline" ? 0 : 1,
      },
      symbolSize: r.group === "baseline" ? 9 : (r.group === "holiday" ? 12 : 13),
    }));
    c.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 60, right: 30, top: 34, bottom: 66 },
      legend: {
        top: 0, left: 0, orient: "horizontal", itemWidth: 12, itemHeight: 9,
        textStyle: { color: "#7c766a", fontSize: 12 },
        data: Object.keys(GROUP_NAME).map(k => GROUP_NAME[k]),
      },
      tooltip: {
        trigger: "item",
        formatter: p => {
          const r = D.daily[p.dataIndex];
          let t = `<b>${r.date}</b> · ${GROUP_NAME[r.group]}${r.holiday ? "（" + r.holiday + "）" : ""}<br>进客流：<b>${fmt(r.total_in)}</b> 人 · 出客流：${fmt(r.total_out)} 人`;
          if (r.dup) t += `<br>⚠ 该表与 ${r.dup.replace(".xlsx", "")} 内容重复`;
          return t;
        },
      },
      xAxis: {
        type: "time", axisLabel: { color: "#7c766a", formatter: v => {
          const d = new Date(v);
          return (d.getMonth() + 1) + "." + d.getDate();
        } },
        axisLine: { lineStyle: { color: "#d8d2c6" } }, splitLine: { show: false },
      },
      yAxis: Object.assign(axisLight(), { name: "进客流（人）", nameTextStyle: { color: "#9a948a" }, max: 180000 }),
      series: [{
        type: "scatter", data: pts,
        markLine: {
          symbol: "none", silent: true,
          lineStyle: { color: "#8a8578", type: "dashed" },
          label: { color: "#8a8578", formatter: "普通日均值 3.87 万", fontSize: 12 },
          data: [{ yAxis: D.meta.baseline_avg_in }],
        },
        markArea: {
          silent: true, itemStyle: { color: "rgba(184,67,47,.06)" },
          label: { color: "#b8432f", fontSize: 12, position: "insideTop", offset: [0, 6] },
          data: [[{ xAxis: "2025-10-21", name: "芦苇荡期" }, { xAxis: "2025-12-20" }]],
        },
        markPoint: {
          symbol: "pin", symbolSize: 52, itemStyle: { color: "#b8432f" },
          label: { color: "#fff", fontSize: 10, formatter: p => p.data.val },
          data: [
            { coord: ["2025-11-01", 161448], val: "11.1\n16.1万" },
            { coord: ["2024-12-31", 107286], val: "跨年夜\n10.7万", itemStyle: { color: "#ef5350" } },
          ],
        },
      }],
    });
  }

  /* ================= S2 月度柱状（2024.12–2025.12 共 13 个月） ================= */
  function buildMonthBar() {
    const c = mkChart("monthBar"); if (!c) return;
    const months = D.monthly.filter(m => m.month >= "2024-12");
    const labels = months.map(m => {
      const y = m.month.slice(2, 4), mo = parseInt(m.month.slice(5), 10);
      return y + "." + (mo < 10 ? "0" + mo : mo);
    });
    const vals = months.map(m => +(m.total_in / 10000).toFixed(1));
    c.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 60, right: 24, top: 30, bottom: 34 },
      tooltip: {
        trigger: "axis",
        formatter: p => {
          const m = months[p[0].dataIndex];
          let t = `${m.month}<br>进客流：<b>${fmt(m.total_in)}</b> 人`;
          if (m.month === "2024-12") t += "<br>⚠ 跨年夜（12.31 单日 107,286 人）在本月";
          return t;
        },
      },
      xAxis: Object.assign(axisLight(), { type: "category", data: labels, splitLine: { show: false } }),
      yAxis: Object.assign(axisLight(), { name: "万人", nameTextStyle: { color: "#9a948a" } }),
      series: [{
        type: "bar",
        data: vals.map((v, i) => ({
          value: v,
          itemStyle: {
            color: i === 0 ? "#4fa3d1" : (i >= 10 ? "#b8432f" : "#2c5f7c"),
            borderRadius: [4, 4, 0, 0],
          },
        })),
        barWidth: "55%",
        label: {
          show: true, position: "top", color: "#7c766a", fontSize: 10.5,
          formatter: p => p.dataIndex === 0
            ? "{v|118.0}\n{n|跨年夜月}"
            : p.value,
          rich: {
            v: { color: "#7c766a", fontSize: 10.5, align: "center", lineHeight: 15 },
            n: { color: "#4fa3d1", fontWeight: 700, fontSize: 10.5, align: "center", lineHeight: 14 },
          },
        },
        markArea: {
          silent: true, itemStyle: { color: "rgba(184,67,47,.07)" },
          data: [[{ xAxis: "10月" }, { xAxis: "12月" }]],
        },
      }],
    });
  }

  /* ================= S3 跨年夜：12月构成 ================= */
  function buildNyeCompare() {
    const c = mkChart("nyeCompare"); if (!c) return;
    const others = Math.round((1179704 - 107286) / 30);
    const days = [];
    for (let i = 1; i <= 31; i++) {
      const isNye = i === 31;
      days.push({
        value: isNye ? 107286 : others,
        itemStyle: { color: isNye ? "#ef5350" : "rgba(143,167,186,.55)", borderRadius: [3, 3, 0, 0] },
        label: isNye ? { show: true, position: "top", color: "#ef5350", formatter: "107,286", fontWeight: 700 } : undefined,
      });
    }
    c.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 62, right: 20, top: 34, bottom: 30 },
      tooltip: {
        trigger: "axis",
        formatter: p => {
          const d = p[0].dataIndex + 1;
          return d === 31
            ? `12月31日 跨年夜<br>进客流：<b>${fmt(107286)}</b> 人（平台统计）`
            : `12月${d}日<br>进客流：约 ${fmt(others)} 人（由月总量推算的其余30天均值）`;
        },
      },
      xAxis: Object.assign(axisDark(), { type: "category", data: days.map((_, i) => i + 1), axisLabel: { interval: 2, color: "#8ba0b5" }, name: "12月", nameTextStyle: { color: "#7d90a5" }, splitLine: { show: false } }),
      yAxis: Object.assign(axisDark(), { name: "进客流（人）", nameTextStyle: { color: "#7d90a5" } }),
      series: [{ type: "bar", data: days, barCategoryGap: "30%" }],
    });
  }

  /* ================= S4 芦苇荡 61 日线 ================= */
  function buildReedsLine() {
    const c = mkChart("reedsLine"); if (!c) return;
    const recs = D.daily.filter(r => r.group === "reeds");
    const labels = recs.map(r => r.date.slice(5).replace("-", "."));
    const isWeekend = ds => { const d = new Date(ds + "T00:00:00"); const w = d.getDay(); return w === 0 || w === 6; };
    const data = recs.map(r => ({
      value: r.total_in,
      itemStyle: isWeekend(r.date) ? { color: "#ef5350" } : { color: "#53c8e8" },
    }));
    c.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 62, right: 28, top: 44, bottom: 34 },
      tooltip: {
        trigger: "axis",
        formatter: ps => {
          const i = ps[0].dataIndex, r = recs[i];
          let t = `<b>2025.${labels[i]}</b>（周${"日一二三四五六"[new Date(r.date + "T00:00:00").getDay()]}）<br>进客流：<b>${fmt(r.total_in)}</b> 人 · 出客流：${fmt(r.total_out)} 人`;
          if (r.dup) t += `<br>⚠ 与 12.11 报表内容重复`;
          return t;
        },
      },
      xAxis: Object.assign(axisDark(), { type: "category", data: labels, boundaryGap: false, axisLabel: { color: "#8ba0b5", interval: i => i % 5 === 0 } }),
      yAxis: Object.assign(axisDark(), { name: "进客流（人）", nameTextStyle: { color: "#7d90a5" }, max: 175000 }),
      series: [{
        type: "line", data, smooth: 0.3, symbol: "circle", symbolSize: 5,
        lineStyle: { color: "rgba(83,200,232,.6)", width: 2 },
        markLine: {
          symbol: "none", silent: true,
          lineStyle: { color: "#7d90a5", type: "dashed" },
          label: { color: "#7d90a5", formatter: "普通日均值 3.87 万", fontSize: 12 },
          data: [{ yAxis: D.meta.baseline_avg_in }],
        },
        markPoint: {
          symbol: "pin", symbolSize: 54,
          data: [
            { coord: ["11.01", 161448], value: "11.1 峰值\n16.1万", itemStyle: { color: "#ef5350" }, label: { color: "#fff", fontSize: 10, formatter: p => p.data.value } },
            { coord: ["11.15", 98650], value: "11.15\n9.9万", itemStyle: { color: "#d97b1c" }, label: { color: "#fff", fontSize: 10, formatter: p => p.data.value } },
          ],
        },
      }],
      graphic: [{
        type: "group", right: 30, top: 6,
        children: [
          { type: "circle", shape: { r: 5 }, style: { fill: "#ef5350" }, left: 0, top: 4 },
          { type: "text", style: { text: "周六日", fill: "#8ba0b5", fontSize: 12, fontFamily: FONT }, left: 12, top: 0 },
          { type: "circle", shape: { r: 5 }, style: { fill: "#53c8e8" }, left: 72, top: 4 },
          { type: "text", style: { text: "工作日", fill: "#8ba0b5", fontSize: 12, fontFamily: FONT }, left: 84, top: 0 },
        ],
      }],
    });
  }

  /* ================= S4 门占比对比 ================= */
  function buildGateSlope() {
    const c = mkChart("gateSlope"); if (!c) return;
    const rec = D.daily.find(r => r.date === "2025-11-01");
    const base = D.gates.baseline_avg_in_per_gate;
    const topGates = rec.gates.slice().sort((a, b) => b.in - a.in).slice(0, 8).map(g => g.name);
    const peakTotal = rec.total_in, baseTotal = D.meta.baseline_avg_in;
    const names = topGates.map(g => g === "黄埔门车行" ? "黄埔门(车行)" : g === "粤汉码头车行" ? "粤汉码头(车行)" : g === "分金车行" ? "分金(车行)" : g === "汽渡码头车行" ? "汽渡码头(车行)" : g);
    const baseVals = topGates.map(g => +(base[g] / baseTotal * 100).toFixed(1));
    const peakVals = topGates.map(g => {
      const gg = rec.gates.find(x => x.name === g);
      return gg ? +(gg.in / peakTotal * 100).toFixed(1) : null;
    });
    c.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 110, right: 70, top: 40, bottom: 20 },
      legend: {
        top: 0, right: 0, textStyle: { color: "#8ba0b5", fontSize: 12 },
        itemWidth: 12, itemHeight: 9,
      },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: v => v == null ? "无数据" : v + "%" },
      xAxis: Object.assign(axisDark(), { type: "value", axisLabel: { formatter: "{value}%", color: "#8ba0b5" } }),
      yAxis: Object.assign(axisDark(), { type: "category", data: names, splitLine: { show: false }, axisLabel: { color: "#9fb0c0", fontSize: 12 } }),
      series: [
        { name: "普通日均占比", type: "bar", data: baseVals, barWidth: 9, itemStyle: { color: "rgba(143,167,186,.6)", borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: "#7d90a5", fontSize: 10.5, formatter: "{c}%" } },
        { name: "11.1 峰值日占比", type: "bar", data: peakVals, barWidth: 9, itemStyle: { color: i => topGates[i.dataIndex] === "永清门" ? "#ef5350" : "rgba(83,200,232,.75)", borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: i => topGates[i.dataIndex] === "永清门" ? "#ef5350" : "#53c8e8", fontSize: 10.5, formatter: p => p.value == null ? "" : p.value + "%" } },
      ],
    });
  }

  /* ================= S7 渡江节对比 ================= */
  function buildDjCompare() {
    const c = mkChart("djCompare"); if (!c) return;
    const r25 = D.daily.find(r => r.date === "2025-07-16");
    const r26 = D.daily.find(r => r.date === "2026-07-16");
    const top25 = r25.gates.slice().sort((a, b) => b.in - a.in).slice(0, 6).map(g => g.name);
    const v25 = top25.map(n => r25.gates.find(g => g.name === n).in);
    const v26 = top25.map(n => { const g = r26.gates.find(x => x.name === n); return g ? g.in : null; });
    c.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 110, right: 60, top: 40, bottom: 20 },
      legend: { top: 0, right: 0, textStyle: { color: "#7c766a", fontSize: 12 }, itemWidth: 12, itemHeight: 9 },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: v => v == null ? "无数据" : fmt(v) + " 人" },
      xAxis: Object.assign(axisLight(), { type: "value" }),
      yAxis: Object.assign(axisLight(), { type: "category", data: top25, splitLine: { show: false } }),
      series: [
        { name: "2025 · 7·16", type: "bar", data: v25, barWidth: 10, itemStyle: { color: "rgba(44,95,124,.45)", borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: "#7c766a", fontSize: 10.5 } },
        { name: "2026 · 7·16", type: "bar", data: v26, barWidth: 10, itemStyle: { color: "#b8432f", borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: "#b8432f", fontSize: 10.5 } },
      ],
    });
  }

  /* ================= S8 决策沙盘 · 指挥室之夜 ================= */
  function initSandbox() {
    const SIM = window.JT_SIM;
    if (!SIM || !document.getElementById("sbChart")) return;

    const DATA_OPTS = [
      { v: "ai", n: "仅 AI 历史预测", p: "历史模型预估 6.0 万人，与常年持平，平稳可控。", e: "代价：应急响应延迟 1 小时", c: 0 },
      { v: "sm", n: "＋ 社媒热度感知", p: "接入短视频热度：热度指数飙升，预估升至 9.0 万人。", e: "响应延迟 30 分钟", c: 1 },
      { v: "wx", n: "＋ 天气预警联动", p: "多源融合预估 10.5 万人，且已知 21 时前后有降雨。", e: "可提前部署 · 响应零延迟", c: 2 },
    ];
    const RES_OPTS = [
      { v: "-25", n: "削减 25% 安保", p: "AI 说今夜平稳——备用安保与配套设施撤下，「精打细算」。", c: 0 },
      { v: "0", n: "标准配置", p: "按重大节假日预案：全员在岗，应急通道预留。", c: 1 },
      { v: "25", n: "上浮 25%", p: "额外预备队待命，疏运力量加倍。多花的每一分都是冗余。", c: 2 },
    ];
    const FLOW_OPTS = [
      { v: "open", n: "全部闸口开放", p: "保障抵达体验，不限流。夜间约 6.6 万人将全部涌入。", c: 0 },
      { v: "loop", n: "单向循环动线", p: "进出口分离、单向循环：不减抵达，但通行能力提升 12%。", c: 1 },
      { v: "core", n: "核心闸口限流", p: "热点闸口分段放行，抵达约减 28%；闸外将出现候接队伍。", c: 1 },
      { v: "tier", n: "分级限流＋接驳", p: "三级限流＋接驳车疏散，抵达约减半，场外压力大部分被化解。", c: 2 },
    ];
    const EMERG_OPTS = [
      { v: "A", n: "全城联动", p: "地铁延时运营＋全园广播错峰引导，深夜出园能力大幅提升。", c: 2, need: "需非仅AI情报支撑" },
      { v: "B", n: "加开应急通道", p: "启用备用出口与防滑设施，雨天出园能力显著恢复。", c: 1 },
      { v: "C", n: "维持现状", p: "不采取额外措施，按现有能力处置。", c: 0 },
    ];
    const EVAC_OPTS = [
      { v: "none", n: "自然消散", p: "不干预，让游客自行选择离园方式与时机。", c: 0 },
      { v: "walk", n: "步行优先引导", p: "广播沿江步行疏散路线，志愿者沿线引导——不花大钱但见效。", c: 1 },
      { v: "metro", n: "地铁临时加班", p: "协调地铁三、二七线延时停靠江滩站，大客流快速疏运。", c: 2 },
    ];
    const FINAL_OPTS = [
      { v: "keep", n: "维持现状", p: "常规清场节奏，不追加措施。", c: 0 },
      { v: "cast", n: "延时清场广播", p: "循环广播各出口实时状态，引导游客错峰离园。", c: 1 },
      { v: "shuttle", n: "应急接驳专线", p: "调集接驳车在主要出口定点摆渡，深夜残余人流快速清运。", c: 2 },
    ];
    const BASE_LOGS = {
      0: "🎬 18:00 交接班。在园 8,000 人，跨年夜勤务开始。",
      1: "人流开始向江滩汇聚，沿江大道人流密度上升。",
      2: "各闸口通行正常，主广场文艺演出区开始聚集。",
      3: "客流加速攀升，武警巡逻队沿线疏导。",
      4: "19:00 夜景灯光亮起，客流达到白日峰值的 1.8 倍。",
      5: "多路观察哨报告：沿线三个主要出口排队超 100 米。",
      6: "音乐会进入高潮，主广场人山人海。",
      7: "20:00 无人机航拍：园内人流已达设计容量的 78%。",
      8: "沿线入口仍在涌入，热力图持续变红。",
      9: "社会车辆开始在沿江大道违停，挤占疏散车道。",
      10: "对讲机通报：黄浦路方向出现游客滞留苗头。",
      11: "20:45 多个出口接近饱和，建议启动预案。",
      12: "🌧 21:00 降雨开始，路面湿滑——出园意愿骤升，通行能力骤降。",
      13: "⚠ 各出口排队迅速拉长，出园速率跌至降雨前的三成。",
      14: "母婴、老人等特殊群体开始聚集于服务点。",
      15: "应急预案逐步展开，各出口持续满负荷通行。",
      16: "22:00 对讲机：多个区域滞留压力仍在攀升。",
      17: "广播寻人、儿童走失类警情继续增多。",
      18: "22:30 指挥部大屏：滞留数字仍在增长。",
      19: "人流开始缓慢向外扩散，但速度远低于涌入园内时。",
      20: "🚶 沿江大道步行疏散人流绵延数百米。",
      21: "23:00 各出口通行量开始回落，但仍高于雨天通行能力。",
      22: "滞留压力达到峰值后开始缓慢回落。",
      23: "23:30 园内人数开始明显下降。",
      24: "🎆 00:00 元旦零点，江面烟火升起，园内仍有大量游客。",
      25: "各部门持续满负荷运转，清场工作稳步推进。",
      26: "00:30 园内人数降至峰值的四成以下。",
      27: "🕛 01:00 推演结束。",
    };
    const DELAY_TXT = { ai: "60 分钟", sm: "30 分钟", wx: "0 分钟（已提前部署）" };
    const DATA_NAME = { ai: "仅 AI 历史预测", sm: "AI＋社媒热度", wx: "AI＋社媒＋天气预警" };
    const RES_NAME = { "-25": "削减 25%", "0": "标准配置", "25": "上浮 25%" };
    const FLOW_NAME = { open: "全部开放", loop: "单向循环", core: "核心限流", tier: "分级限流＋接驳" };
    const EMERG_NAME = { A: "全城联动", B: "加开应急通道", C: "维持现状" };
    const EVAC_NAME = { none: "自然消散", walk: "步行引导", metro: "地铁加班" };
    const FINAL_NAME = { keep: "常规清场", cast: "延时广播", shuttle: "应急接驳" };

    const $ = id => document.getElementById(id);
    let chart = null, result = null, tShown = -1, timer = null;
    let dec = { data: "ai", res: "-25", flow: "open", emerg: "C", evac: "none", final: "keep" };
    let pending = null, picks = {}, warned = false, phase = "idle";
    let sbOnScreen = false, confirmLock = false;

    // 沙盘离屏时推演暂停（回屏继续），避免用户错过全过程
    new IntersectionObserver(entries => {
      entries.forEach(e => { sbOnScreen = e.isIntersecting; });
    }, { threshold: 0.05 }).observe($("sb2Shell"));

    function ensureChart() {
      if (chart) return chart;
      chart = echarts.init($("sbChart"));
      charts.push(chart);
      chart.setOption({
        textStyle: { fontFamily: FONT },
        grid: { left: 52, right: 16, top: 34, bottom: 26 },
        legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 9,
          textStyle: { color: "#8ba0b5", fontSize: 11 },
          data: [
            { name: "到达", itemStyle: { color: "rgba(83,200,232,.9)" } },
            { name: "离园", itemStyle: { color: "rgba(76,208,141,.85)" } },
            { name: "在园人数", itemStyle: { color: "#e9e6df" } },
            { name: "参照在园", itemStyle: { color: "rgba(160,175,190,.7)" } },
            { name: "滞留压力", itemStyle: { color: "#ff6b6b" } },
            { name: "历史重演(虚)", itemStyle: { color: "rgba(255,107,107,.5)" } },
          ] },
        tooltip: { trigger: "axis" },
        xAxis: { type: "category", data: SIM.TIMES,
          axisLabel: { color: "#5f7186", fontSize: 10 }, axisLine: { lineStyle: { color: "#24374c" } } },
        yAxis: { type: "value", max: 58000,
          axisLabel: { color: "#5f7186", fontSize: 10, formatter: v => (v / 10000) + "万" },
          splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } } },
        series: [
          { name: "到达", type: "bar", stack: "f", barWidth: 9, itemStyle: { color: "rgba(83,200,232,.55)" }, data: [] },
          { name: "离园", type: "bar", stack: "f", barWidth: 9, itemStyle: { color: "rgba(76,208,141,.5)" }, data: [] },
          { name: "在园人数", type: "line", symbol: "none", lineStyle: { color: "#e9e6df", width: 2 }, data: [] },
          { name: "参照在园", type: "line", symbol: "none", lineStyle: { color: "rgba(160,175,190,.55)", width: 1.4, type: "dashed" }, data: [] },
          { name: "滞留压力", type: "line", symbol: "none", lineStyle: { color: "#ff6b6b", width: 2 },
            areaStyle: { color: "rgba(255,107,107,.14)" }, data: [] },
          { name: "历史重演(虚)", type: "line", symbol: "none", lineStyle: { color: "rgba(255,107,107,.4)", width: 1.2, type: "dashed" }, data: [] },
        ],
      });
      return chart;
    }

    function log(html, cls) {
      const p = document.createElement("p");
      if (cls) p.className = cls;
      const t = tShown >= 0 ? SIM.TIMES[tShown] : "18:00";
      p.innerHTML = `<b>${t}</b>${html}`;
      const box = $("sbLog");
      box.appendChild(p);
      box.scrollTop = box.scrollHeight;
    }

    function updateHud(prev) {
      const r = tShown >= 0 ? result.rows[tShown] : null;
      $("sbClock").textContent = tShown >= 0 ? SIM.TIMES[tShown] : "18:00";
      flashIf($("sbP"), r ? fmt(r.P) : "8,000", prev && prev.P !== undefined && r && r.P > prev.P);
      flashIf($("sbS"), r ? fmt(r.S) : "0", prev && r && r.S > prev.S);
      flashIf($("sbC"), r ? fmt(r.cap) : "—");
      flashIf($("sbQ"), r ? fmt(r.Q) : "0");
      const w = $("sbWeather");
      if (tShown >= 6) { w.textContent = "🌧 小到中雨"; w.className = "w-rain"; }
      else { w.textContent = "☀ 夜间晴"; w.className = "w-clear"; }
      // 夜晚进度条光标
      const cur = $("sbCursor");
      if (cur) cur.style.left = (tShown < 0 ? 0 : Math.min(100, tShown / 13 * 100)) + "%";
      // 决策节点：已确认=done，进行中=now
      const nodes = document.querySelectorAll("#sbTrack .sb2-node");
      let decided = { idle: -1, deploy: 0, run: tShown >= 0 && tShown < 8 ? 0 : 1,
                      flow: 1, emerg: 2, evac: 3, final: 4, report: 5 }[phase] ?? -1;
      if (phase === "run" && result && tShown >= 12) decided = 2;
      nodes.forEach((n, i) => {
        n.classList.remove("done", "now");
        if (phase === "run") {
          if (i <= decided) n.classList.add("done");
          if (i === decided + 1) n.classList.add("now");
        } else if (decided >= i) {
          n.classList.add("done");
          if (i === decided && phase !== "report") n.classList.add("now");
        }
      });
      if (phase === "report") nodes[5].classList.add("done");
    }

    function flashIf(el, text, alarm) {
      if (!el || el.textContent === text) return;
      el.textContent = text;
      el.classList.remove("flash", "flash-red");
      void el.offsetWidth;
      el.classList.add(alarm ? "flash-red" : "flash");
    }

    function showChoice(key) {
      phase = key;
      pending = key; picks = {};
      const wrap = $("sbChoice"), cards = $("sbCards"), budgetEl = $("sbBudget");
      let title = "", sub = "", groups = [];
      if (key === "deploy") {
        title = "18:00 勤务部署"; sub = "协调点数只有 6 点——情报、力量、动线，今晚的第一轮取舍。";
        groups = [
          { name: "① 情报 — 你能看见什么", pick: "data", opts: DATA_OPTS, cur: dec.data },
          { name: "② 力量 — 你能调多少", pick: "res", opts: RES_OPTS, cur: dec.res },
        ];
      } else if (key === "flow") {
        title = "20:00 动线管理"; sub = "夜间高峰将至，出入口怎么管？此刻你已能看到 18 点以来的实际形势。";
        groups = [{ name: "③ 动线与入口", pick: "flow", opts: FLOW_OPTS, cur: dec.flow }];
      } else if (key === "emerg") {
        title = "21:00 雨情应急";
        sub = `降雨开始。基于「${DATA_NAME[dec.data]}」，应急措施将在 ${DELAY_TXT[dec.data]}后完全生效。`;
        groups = [{ name: "④ 应急响应", pick: "emerg", opts: EMERG_OPTS, cur: dec.emerg }];
      } else if (key === "evac") {
        title = "22:30 深夜疏散"; sub = "滞留形势已经清晰：此刻选择用哪种方式把人送走。";
        groups = [{ name: "⑤ 疏散方案", pick: "evac", opts: EVAC_OPTS, cur: dec.evac }];
      } else if (key === "final") {
        title = "00:00 零点收官"; sub = "烟火散场，园内仍有大量游客——最后一小时怎么清场？";
        groups = [{ name: "⑥ 收官方案", pick: "final", opts: FINAL_OPTS, cur: dec.final }];
      }
      wrap.hidden = false;

      const committedCost = { deploy: 0,
        flow: SIM.COST.data[dec.data] + SIM.COST.res[dec.res],
        emerg: SIM.COST.data[dec.data] + SIM.COST.res[dec.res] + SIM.COST.flow[dec.flow],
        evac: SIM.COST.data[dec.data] + SIM.COST.res[dec.res] + SIM.COST.flow[dec.flow] + SIM.COST.emerg[dec.emerg],
        final: SIM.COST.data[dec.data] + SIM.COST.res[dec.res] + SIM.COST.flow[dec.flow] + SIM.COST.emerg[dec.emerg] + SIM.COST.evac[dec.evac],
      }[key] || 0;
      groups.forEach(g => { picks[g.pick] = g.cur; });

      function render() {
        const overlayCost = Object.keys(picks).reduce((s, k) => s + SIM.COST[k][picks[k]], 0);
        const used = committedCost + overlayCost;
        const remain = SIM.BUDGET - used;
        budgetEl.innerHTML =
          `<span>协调点数</span> ${"●".repeat(Math.max(0, remain))}${"○".repeat(Math.min(SIM.BUDGET, used))}` +
          `<i>已用 ${used} / ${SIM.BUDGET} · 余 ${Math.max(0, remain)}</i>`;
        cards.innerHTML = `<div class="sb2-title" style="flex-basis:100%">${title}<small>${sub}</small></div>` +
          groups.map(g =>
            `<div class="sb2-gcap" style="flex-basis:100%">${g.name}</div>` +
            g.opts.map(o => {
              const on = o.v === picks[g.pick];
              const otherOverlay = overlayCost - SIM.COST[g.pick][picks[g.pick]];
              const total = committedCost + otherOverlay + o.c;
              const locked = total > SIM.BUDGET || (g.pick === "emerg" && o.v === "A" && dec.data === "ai");
              const lockWhy = (g.pick === "emerg" && o.v === "A" && dec.data === "ai") ? "需跨部门依据" : "预算不足";
              return `<div class="sb2-card ${on ? "is-on" : ""} ${locked ? "is-locked" : ""}" data-g="${g.pick}" data-v="${o.v}">
                <div class="sb2-card-head"><h6>${o.n}</h6><span class="ccost">${o.c ? "●".repeat(o.c) + " " + o.c + "点" : "免费"}</span></div>
                <span class="tag">${o.t || ""}</span>
                <p>${o.p}</p><em>${o.e || ""}</em>
                ${locked ? `<span class="lock-tag">${lockWhy}</span>` : ""}
              </div>`;
            }).join("")).join("");
        cards.querySelectorAll(".sb2-card").forEach(c => c.addEventListener("click", () => {
          if (c.classList.contains("is-locked")) return;
          cards.querySelectorAll(`.sb2-card[data-g="${c.dataset.g}"]`).forEach(x => x.classList.remove("is-on"));
          c.classList.add("is-on");
          picks[c.dataset.g] = c.dataset.v;
          render();
        }));
        $("sbConfirm").textContent = `确认决策 · 本轮消耗 ${overlayCost} 点`;
      }
      render();
      updateHud();
    }

    $("sbConfirm").addEventListener("click", () => {
      if (confirmLock || $("sbChoice").hidden || !pending) return;
      confirmLock = true;
      Object.assign(dec, picks);
      result = SIM.run(dec);
      $("sbChoice").hidden = true;
      if (pending === "deploy") {
        log(`📋 勤务部署确定：情报=<b>${DATA_NAME[dec.data]}</b> · 安保=<b>${RES_NAME[dec.res]}</b>`, "l-dec");
        if (dec.res === "-25") log("出于「AI 预报平稳」的信心，指挥部削减了 25% 的备用安保与配套设施。", "l-warn");
        if (dec.data === "wx") log("气象预警已接入：21 时前后有降雨，雨衣、防滑设施与预备队提前就位。", "l-good");
        startRun(0, 8, "flow");
      } else if (pending === "flow") {
        log(`📋 动线管理确定：<b>${FLOW_NAME[dec.flow]}</b>。`, "l-dec");
        startRun(9, 12, "emerg");
      } else if (pending === "emerg") {
        log(`📋 雨情应急确定：<b>${EMERG_NAME[dec.emerg]}</b>` +
            (dec.emerg !== "C" ? `（${DELAY_TXT[dec.data]}后完全生效）` : "。"), "l-dec");
        startRun(13, 18, "evac");
      } else if (pending === "evac") {
        log(`📋 深夜疏散确定：<b>${EVAC_NAME[dec.evac]}</b>。`, "l-dec");
        startRun(19, 24, "final");
      } else if (pending === "final") {
        log(`📋 零点收官确定：<b>${FINAL_NAME[dec.final]}</b>。`, "l-dec");
        startRun(25, 27, "report");
      }
      setTimeout(() => { confirmLock = false; }, 300);
    });

    function startRun(from, to, nextPhase) {
      phase = "run";
      tShown = from - 1;
      $("sbLive").hidden = false;
      const BASE_MS = 520;
      const tick = () => {
        if (!sbOnScreen) { timer = setTimeout(tick, 300); return; }
        tShown++;
        const prev = tShown > 0 ? result.rows[tShown - 1] : null;
        const r = result.rows[tShown];
        ensureChart().setOption({ series: [
          { data: result.rows.slice(0, tShown + 1).map(x => x.arr) },
          { data: result.rows.slice(0, tShown + 1).map(x => x.dep) },
          { data: result.rows.slice(0, tShown + 1).map(x => x.P) },
          { data: result.rows.slice(0, tShown + 1).map(x => x.Pn) },
          { data: result.rows.slice(0, tShown + 1).map(x => x.S) },
          { data: [] },
        ] });
        updateHud(prev);
        const cls = tShown === 6 ? "l-rain" : (r.S > 12000 ? "l-warn" : "");
        log(BASE_LOGS[tShown], cls);
        if (tShown === 12 && dec.emerg !== "C") {
          log(`预案将自 <b>${SIM.TIMES[12 + ({ ai: 4, sm: 2, wx: 0 })[dec.data]]}</b> 起完全生效（响应延迟取决于数据源）。`);
        }
        if (tShown >= 12 && !warned && r.S > 8000) {
          warned = true;
          log(`🚨 滞留压力突破 1 万人，各主要出口持续满负荷。`, "l-warn");
        }
        if (tShown >= to) {
          timer = null;
          $("sbLive").hidden = true;
          next(nextPhase);
          return;
        }
        // 降雨步长停顿 1.7s（事件感），其余 900ms
        timer = setTimeout(tick, tShown === 6 ? 1700 : BASE_MS);
      };
      timer = setTimeout(tick, BASE_MS);
    }

    function next(np) {
      phase = np;
      if (np === "deploy") showChoice("deploy");
      else if (np === "flow") showChoice("flow");
      else if (np === "emerg") showChoice("emerg");
      else if (np === "evac") showChoice("evac");
      else if (np === "final") showChoice("final");
      else if (np === "report") showReport();
    }

    /* ---- 战绩系统（纯本地 localStorage） ---- */
    const GRADE_ORD = { S: 0, A: 1, B: 2, C: 3, D: 4 };
    function loadRecords() {
      try { return JSON.parse(localStorage.getItem("jt_records") || "[]"); }
      catch (e) { return []; }
    }
    function saveRecord(rec) {
      try {
        const arr = loadRecords();
        arr.push(rec);
        localStorage.setItem("jt_records", JSON.stringify(arr.slice(-50)));
      } catch (e) { /* 私密模式等：静默降级 */ }
      renderRecords();
    }
    function renderRecords() {
      const el = $("sbRecords");
      if (!el) return;
      const arr = loadRecords();
      if (!arr.length) { el.innerHTML = "暂无推演记录 · 完成一次推演后生成战绩"; return; }
      const best = arr.reduce((a, b) =>
        GRADE_ORD[b.g] < GRADE_ORD[a.g] || (GRADE_ORD[b.g] === GRADE_ORD[a.g] && b.peak < a.peak) ? b : a);
      el.innerHTML = `已推演 <b>${arr.length}</b> 次 · 最佳评级 <b>${best.g}</b> · 最佳峰值 <b>${fmt(best.peak)}</b> 人`;
    }

    function showReport() {
      phase = "report";
      updateHud(null);
      const g = SIM.grade(result.peakStranding);
      const histPeak = SIM.HIST.peakStranding;
      const reasons = [];
      if (dec.data === "ai") reasons.push("「仅 AI 历史」让你对 6.6 万夜间抵达与 21 时的降雨毫无防备，应急动作慢了 60 分钟");
      else if (dec.data === "sm") reasons.push("社媒热度补上了客流盲区，但降雨仍未进入视野，响应慢 30 分钟");
      else reasons.push("天气预警让你提前落子，响应零延迟");
      if (dec.res === "-25") reasons.push("被削减的 25% 安保，让雨夜的出园能力跌到临界之下");
      else if (dec.res === "25") reasons.push("上浮的 25% 安保提供了宝贵冗余");
      if (dec.flow === "open") reasons.push("不限流让 6.6 万人夜间抵达全部涌入");
      else if (dec.flow === "tier") reasons.push(`分级限流＋接驳化解了大量场外压力（分流 ${fmt(result.diverted)} 人）`);
      else if (dec.flow === "core") reasons.push(`核心闸口限流分流 ${fmt(result.diverted)} 人，但闸外候接仍构成压力`);
      else reasons.push("单向循环动线让通行更顺畅");
      if (dec.emerg === "C") reasons.push("雨情发生后维持现状，错失了最后的缓冲窗口");
      else reasons.push(`「${EMERG_NAME[dec.emerg]}」在深夜明显改善了出园速度`);
      if (dec.evac === "none") reasons.push("深夜未主动组织疏散，清场效率偏低");
      else reasons.push(`「${EVAC_NAME[dec.evac]}」加速了深夜疏散`);
      if (dec.final === "shuttle") reasons.push("应急接驳专线显著加快了最后一小时的清场");
      else if (dec.final === "cast") reasons.push("延时清场广播让游客离园更有序");
      const rep = $("sbReport");
      rep.hidden = false;
      const scale = 35000;
      const chainHtml = `<div class="chain">
        <span>情报 <b>${DATA_NAME[dec.data]}</b></span><span>安保 <b>${RES_NAME[dec.res]}</b></span>
        <span>动线 <b>${FLOW_NAME[dec.flow]}</b></span><span>应急 <b>${EMERG_NAME[dec.emerg]}</b></span>
        <span>疏散 <b>${EVAC_NAME[dec.evac]}</b></span><span>收官 <b>${FINAL_NAME[dec.final]}</b></span>
        <span>协调消耗 <b>${SIM.costOf(dec)}/${SIM.BUDGET} 点</b></span></div>`;
      rep.innerHTML = `
        <div class="sb2-rhead">
          <div class="sb2-grade g-${g.cls}">${g.g}</div>
          <div><h4>${g.t}</h4>
          <p>峰值滞留 ${fmt(result.peakStranding)} 人（${result.peakTime}）· 历史真实结局 30,414 人（次日 00:05，平台口径）。</p></div>
        </div>
        ${chainHtml}
        <div class="sb2-rstats">
          <div class="sb2-rstat"><small>峰值滞留压力</small><b class="hot">${fmt(result.peakStranding)}</b></div>
          <div class="sb2-rstat"><small>出现时刻</small><b>${result.peakTime}</b></div>
          <div class="sb2-rstat"><small>滞留&gt;8千 持续</small><b>${(result.overSteps * 0.5).toFixed(1)} 小时</b></div>
          <div class="sb2-rstat"><small>限流分流人数</small><b>${fmt(result.diverted)}</b></div>
        </div>
        <div class="sb2-cmp">
          <div class="sb2-cmp-row"><span>本次推演</span><div class="sb2-cmp-bar"><i class="me" data-w="${Math.min(100, result.peakStranding / scale * 100)}"></i></div><span>${fmt(result.peakStranding)}</span></div>
          <div class="sb2-cmp-row"><span>历史真实</span><div class="sb2-cmp-bar"><i class="hist" data-w="${Math.min(100, histPeak / scale * 100)}"></i></div><span>${fmt(histPeak)}</span></div>
        </div>
        <div class="sb2-review"><b>复盘：</b>${reasons.join("；")}。滞留的根源从来不是单一决策——是<b>数据、资源、限流、应急</b>四道防线共同决定的结果。</div>
        <div class="again"><button id="sbReplay" class="btn-run">↻ 换一种打法，重新推演</button></div>`;
      const records = loadRecords();
      saveRecord({ g: g.g, peak: result.peakStranding, dec: `${DATA_NAME[dec.data]}·${RES_NAME[dec.res]}·${FLOW_NAME[dec.flow]}·${EMERG_NAME[dec.emerg]}·${EVAC_NAME[dec.evac]}·${FINAL_NAME[dec.final]}`, t: Date.now() });
      const best = records.concat([{ g: g.g, peak: result.peakStranding }])
        .reduce((a, b) => GRADE_ORD[b.g] < GRADE_ORD[a.g] || (GRADE_ORD[b.g] === GRADE_ORD[a.g] && b.peak < a.peak) ? b : a);
      rep.innerHTML = rep.innerHTML.replace('<div class="sb2-cmp">',
        `<p class="sb2-recordline">🏅 第 ${records.length + 1} 次推演 · 你的历史最佳：评级 ${best.g} · 峰值 ${fmt(best.peak)} 人</p><div class="sb2-cmp">`);
      try { rep.scrollIntoView({ block: "center", behavior: "instant" }); }
      catch (e) { rep.scrollIntoView({ block: "center" }); }
      requestAnimationFrame(() => requestAnimationFrame(() => {
        rep.querySelectorAll(".sb2-cmp-bar i").forEach(i => { i.style.width = i.dataset.w + "%"; });
      }));
      // 历史重演虚线
      const histRows = SIM.run({ data: "ai", res: "-25", flow: "open", emerg: "C", evac: "none", final: "keep" }).rows;
      chart.setOption({ series: [{}, {}, {}, {}, {}, { data: histRows.map(x => x.S) }] });
      $("sbReplay").addEventListener("click", reset);
      log("🕛 复盘结算完成。历史正在等待你的下一次选择。", "l-good");
    }

    function reset() {
      if (timer) { clearTimeout(timer); timer = null; }
      $("sbLive").hidden = true;
      dec = { data: "ai", res: "-25", flow: "open", emerg: "C", evac: "none", final: "keep" };
      result = null; tShown = -1; warned = false; phase = "idle";
      $("sbReport").hidden = true;
      $("sbLive").hidden = true;
      $("sbLog").innerHTML = "";
      ensureChart().setOption({ series: [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }] });
      updateHud(null);
      $("sbStart").hidden = false;
    }

    $("sbStart").addEventListener("click", function () {
      this.hidden = true;
      ensureChart();
      showChoice("deploy");
    });
    updateHud();
  }

  /* ================= 数字滚动 ================= */
    function setupCounters() {
      const els = document.querySelectorAll("[data-count]");
      const io = new IntersectionObserver(entries => {
        entries.forEach(e => {
          if (!e.isIntersecting) return;
          const el = e.target;
          io.unobserve(el);
          const target = parseFloat(el.dataset.count);
          const dec = parseInt(el.dataset.decimals || "0", 10);
          const suffix = el.dataset.suffix || "";
          const t0 = performance.now(), dur = 1300;
          (function tick(t) {
            const p = Math.min(1, (t - t0) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            const v = target * eased;
            el.textContent = (dec ? v.toFixed(dec) : Math.round(v).toLocaleString("zh-CN")) + suffix;
            if (p < 1) requestAnimationFrame(tick);
          })(t0);
        });
      }, { threshold: 0.3, rootMargin: "0px 0px -20px 0px" });
      els.forEach(el => io.observe(el));
    // 2025 全年总量
    const total = D.monthly.filter(m => m.month.startsWith("2025")).reduce((s, m) => s + m.total_in, 0);
    const el = document.getElementById("statYearTotal");
    if (el) el.dataset.count = Math.round(total / 10000);
  }

  /* ================= 滚动渐显 + 导航 ================= */
  function setupReveal() {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    document.querySelectorAll(".reveal").forEach(el => {
      // 深度跳转（锚点/圆点导航）会直接越过视口：已越过的元素立即显现
      const rect = el.getBoundingClientRect();
      if (rect.bottom < 0) { el.classList.add("in"); return; }
      io.observe(el);
    });
  }
  function setupNav() {
    const bar = document.getElementById("progressBar");
    const links = document.querySelectorAll("#navLinks a");
    const secs = [...links].map(a => document.querySelector(a.getAttribute("href")));
    addEventListener("scroll", () => {
      const h = document.documentElement;
      bar.style.width = (h.scrollTop / (h.scrollHeight - h.clientHeight) * 100) + "%";
    }, { passive: true });
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        links.forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id));
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    secs.forEach(s => s && io.observe(s));
  }

  /* ================= 懒加载图表 ================= */
  function setupCharts() {
    const builders = [
      ["gateStrip", buildGateStrip],
      ["yearScatter", buildYearScatter],
      ["monthBar", buildMonthBar],
      ["gateHeat", buildGateHeat],
      ["gapChart", buildGapChart],
      ["gateRace", buildGateRace],
      ["nyeCompare", buildNyeCompare],
      ["reedsLine", buildReedsLine],
      ["gateSlope", buildGateSlope],
      ["djCompare", buildDjCompare],
    ];
    const done = new Set();
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        const id = e.target.id;
        if (!done.has(id)) { done.add(id); (builders.find(b => b[0] === id) || [null, () => {}])[1](); }
        io.unobserve(e.target);
      });
    }, { threshold: 0.1 });
    builders.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el); });
    // 地图章节懒初始化（进入视口才加载 MapLibre 地图）
    const mapEl = document.getElementById("mapShell");
    if (mapEl && window.maplibregl) {
      const mio = new IntersectionObserver(entries => {
        entries.forEach(e => {
          if (e.isIntersecting) { MapChapter.init(); mio.disconnect(); }
        });
      }, { threshold: 0.2 });
      mio.observe(mapEl);
    }
    let rt;
    addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => { charts.forEach(c => c.resize()); buildGateStrip(); }, 180);
    });
  }

  /* ================= S2 潮涌地图 ================= */
  const MapChapter = (function () {
    let inited = false, map = null, states = [], curIdx = 0;
    let curVals = {}, playing = false, timer = null, speed = 1, userTouched = false;
    let panelChart = null, tipEl = null;
    let labelMks = null, poiMks = [], flowCtx = null, flowPath = null, particles = [], fxStarted = false;
    let bldOp = 0, t0fx = 0;
    const SPEEDS = [[1, 700], [2, 340], [4, 150]];
    const FLY = {
      crossyear: { gate: "江汉门", zoom: 14.2 },
      reeds: { gate: "永清门", zoom: 14.4 },
      dj25: { gate: "三阳门", zoom: 14.0 },
      dj26: { gate: "三阳门", zoom: 14.0 },
    };

    function buildStates() {
      const base = D.gates.baseline_avg_in_per_gate;
      const synth = {
        date: "普通日均值", dateText: "普通日均值", group: "synth",
        vals: Object.assign({}, base),
        total: Object.values(base).reduce((s, v) => s + v, 0),
      };
      const days = D.daily.map(r => {
        const vals = {};
        r.gates.forEach(g => { vals[g.name] = g.in; });
        return { date: r.date, dateText: r.date.replaceAll("-", "."), group: r.group,
                 holiday: r.holiday, dup: r.dup_of, vals, total: r.total_in };
      });
      return [synth].concat(days);
    }

    function styleObj() {
      const G = window.JT_GEO;
      const empty = { type: "FeatureCollection", features: [] };
      const src = k => ({ type: "geojson", data: (G && G[k]) || empty });
      return {
        version: 8,
        glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
        sources: {
          river: src("river"), park: src("park"), context: src("context"),
          landuse: src("landuse"), buildings: src("buildings"),
          walkways: src("walkways"),
          gates: Object.assign(src("gates"), { promoteId: "name" }),
        },
        layers: [
          { id: "bg", type: "background", paint: { "background-color": "#0a1420" } },
          { id: "river", type: "fill", source: "river",
            paint: { "fill-color": "#0c2032", "fill-outline-color": "#173a54" } },
          { id: "landuse", type: "fill", source: "landuse",
            paint: { "fill-color": "rgba(64,180,140,.07)" } },
          { id: "walkways", type: "line", source: "walkways",
            paint: { "line-color": "rgba(255,255,255,.05)",
                     "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 15, 1.6] } },
          { id: "roads", type: "line", source: "context",
            paint: { "line-color": "rgba(140,170,200,.10)",
                     "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.8, 15, 2.2] } },
          { id: "roads-major", type: "line", source: "context",
            filter: ["==", ["get", "major"], true],
            paint: { "line-color": "rgba(255,196,130,.28)",
                     "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.4, 15, 3] } },
          { id: "bld-fill", type: "fill", source: "buildings",
            paint: { "fill-color": "rgba(150,180,210,.055)" } },
          { id: "bld-3d", type: "fill-extrusion", source: "buildings",
            paint: {
              "fill-extrusion-color": ["interpolate", ["linear"], ["get", "h"],
                10, "#182635", 40, "#22364a", 90, "#2f4a64"],
              "fill-extrusion-height": ["get", "h"],
              "fill-extrusion-base": 0,
              "fill-extrusion-opacity": 0.1,
            } },
          { id: "park-fill", type: "fill", source: "park",
            paint: { "fill-color": "rgba(52,190,170,.09)" } },
          { id: "park-glow", type: "line", source: "park",
            paint: { "line-color": "rgba(83,232,212,.6)", "line-width": 9, "line-blur": 6, "line-opacity": 0.16 } },
          { id: "park-line", type: "line", source: "park",
            paint: { "line-color": "rgba(94,234,212,.55)", "line-width": 1.8, "line-blur": 0.4 } },
          { id: "gate-ripple-1", type: "circle", source: "gates",
            paint: { "circle-radius": ["*", 2.2, radiusExpr()], "circle-color": colorExpr(), "circle-opacity": 0.0 } },
          { id: "gate-ripple-2", type: "circle", source: "gates",
            paint: { "circle-radius": ["*", 3.3, radiusExpr()], "circle-color": colorExpr(), "circle-opacity": 0.0 } },
          { id: "gate-halo", type: "circle", source: "gates",
            paint: {
              "circle-radius": ["*", 1.9, radiusExpr()],
              "circle-color": colorExpr(),
              "circle-blur": 1.15,
              "circle-opacity": 0.5,
            } },
          { id: "gate-core", type: "circle", source: "gates",
            paint: {
              "circle-radius": radiusExpr(),
              "circle-color": colorExpr(),
              "circle-opacity": 0.92,
              "circle-stroke-color": "rgba(255,255,255,.55)",
              "circle-stroke-width": ["case", ["boolean", ["feature-state", "hover"], false], 2.6, 1],
            } },
        ],
      };
    }
    function radiusExpr() {
      // 半径 ∝ √当日进客流
      return ["interpolate", ["linear"], ["sqrt", ["number", ["feature-state", "v"], 0]],
        0, 1.6, 55, 6, 100, 11, 145, 16.5, 195, 23, 260, 30];
    }
    function colorExpr() {
      return ["case", ["==", ["feature-state", "hot"], true], "#ff6b6b", "#4fc3e8"];
    }

    function setFeature(name, v, hot) {
      if (!map) return;
      try {
        map.setFeatureState({ source: "gates", id: name }, { v: Math.round(v), hot: !!hot });
      } catch (e) { /* map 未就绪 */ }
    }
    function setFeatureState(name, st) {
      if (!map) return;
      try { map.setFeatureState({ source: "gates", id: name }, st); } catch (e) {}
    }

    function hotSet(st) {
      if (st.group === "baseline" || st.group === "synth") return {};
      const hot = {};
      Object.entries(st.vals).sort((a, b) => b[1] - a[1]).slice(0, 3)
        .forEach(([n, v]) => { if (v >= 4000) hot[n] = true; });
      return hot;
    }

    let tweenRaf = null;
    function applyState(idx, instant) {
      const st = states[idx];
      if (!st) return;
      curIdx = idx;
      const hot = hotSet(st);
      const names = new Set([...Object.keys(curVals), ...Object.keys(st.vals)]);
      const from = {}, to = {};
      names.forEach(n => {
        from[n] = curVals[n] || 0;
        to[n] = st.vals[n] || 0;
        if (instant) { curVals[n] = to[n]; setFeature(n, to[n], hot[n]); }
      });
      if (tweenRaf) cancelAnimationFrame(tweenRaf);
      if (instant) { updateHud(st, idx); refreshSide(st); return; }
      const t0 = performance.now(), dur = 380;
      (function tick(t) {
        const p = Math.min(1, (t - t0) / dur);
        const e = 1 - Math.pow(1 - p, 3);
        names.forEach(n => {
          const v = from[n] + (to[n] - from[n]) * e;
          curVals[n] = v;
          setFeature(n, v, hot[n]);
        });
        if (p < 1) tweenRaf = requestAnimationFrame(tick);
        else refreshSide(st);
      })(t0);
      updateHud(st, idx);
    }

    function refreshSide(st) {
      updateHotLabels(st);
      drawSpark();
    }

    function updateHotLabels(st) {
      if (!labelMks) return;
      const hot = hotSet(st);
      labelMks.forEach(m => {
        const hv = hot[m.name] ? (st.vals[m.name] || 0) : 0;
        if (hv >= 4000) {
          m.el.classList.add("is-hot");
          m.el.innerHTML = m.name + "<i>" + WAN(hv) + "</i>";
        } else {
          m.el.classList.remove("is-hot");
          m.el.textContent = m.name;
        }
      });
    }

    function updateHud(st, idx) {
      const dEl = document.getElementById("plyDate");
      const bEl = document.getElementById("plyBadge");
      const tEl = document.getElementById("plyTotal");
      const sEl = document.getElementById("plySlider");
      if (!dEl) return;
      dEl.textContent = st.dateText;
      const cls = { holiday: "b-holiday", reeds: "b-reeds", dujiangjie: "b-dujiangjie", crossyear: "b-crossyear", synth: "b-synth" };
      bEl.className = "ply-badge " + (cls[st.group] || "");
      bEl.textContent = st.group === "synth" ? "普通日均值（合成态）"
        : GROUP_NAME[st.group] + (st.holiday ? "（" + st.holiday + "）" : "");
      tEl.innerHTML = fmt(st.total) + " <small>人 · 当日全区进客流</small>";
      if (document.activeElement !== sEl) {
        sEl.value = idx;
        sEl.style.setProperty("--fill", (idx / (states.length - 1) * 100) + "%");
      }
    }

    function play() {
      if (playing) return;
      playing = true;
      document.getElementById("plyBtn").textContent = "❚❚";
      const step = SPEEDS.find(s => s[0] === speed)[1];
      timer = setInterval(() => {
        if (!mapOnScreen) return;             // 地图离屏时暂停推进，回屏继续
        let nx = curIdx + 1;
        if (nx >= states.length) { nx = 1; }  // 循环播放（跳过合成态）
        applyState(nx);
        if (nx === states.length - 1) { /* 到尾继续循环 */ }
      }, step);
    }
    function pause() {
      playing = false;
      if (timer) clearInterval(timer);
      timer = null;
      const b = document.getElementById("plyBtn");
      if (b) b.textContent = "▶";
    }

    function flyFor(ev) {
      if (ev === "baseline" || !map) {
        map && map.flyTo({ center: [114.3055, 30.6055], zoom: 12.35, pitch: 0, duration: 1200 });
        return;
      }
      // 事件态：电影运镜——先拉远+环绕，再滑向热点上空（保留全园视野）
      const CENTERS = {
        crossyear: [114.2990, 30.5920],
        reeds: [114.3090, 30.6090],
        dj25: [114.3040, 30.5980],
        dj26: [114.3040, 30.5980],
      };
      const c = CENTERS[ev];
      if (!c) return;
      if (!Motion.reduced) {
        map.easeTo({ zoom: Math.max(11.2, map.getZoom() - 1.2), pitch: 38,
                     bearing: map.getBearing() + 28, duration: 950 });
        setTimeout(() => map.flyTo({ center: c, zoom: 13.2, pitch: 0, bearing: 0,
                                     duration: 1500, essential: true }), 980);
      } else {
        map.flyTo({ center: c, zoom: 13.2, pitch: 0, duration: 1400, essential: true });
      }
    }

    function chipTo(ev) {
      userTouched = true;
      pause();
      const dateMap = { crossyear: "2024-12-31", reeds: "2025-11-01", dj25: "2025-07-16", dj26: "2026-07-16" };
      const idx = ev === "baseline" ? 0 : states.findIndex(s => s.date === dateMap[ev]);
      applyState(idx < 0 ? 0 : idx);
      flyFor(ev);
      const shell = document.getElementById("mapShell");
      if (shell) { shell.classList.remove("flash"); void shell.offsetWidth; shell.classList.add("flash"); }
    }

    /* ---- 江面流向粒子 ---- */
    function initFlow() {
      const cv = document.getElementById("mapFlow");
      const line = window.JT_GEO && window.JT_GEO.river_line;
      if (!cv || !line || !line.features.length) return;
      flowCtx = cv.getContext("2d");
      let coords = line.features[0].geometry.coordinates;
      if (typeof coords[0][0] !== "number") coords = coords.flat();
      const cum = [0];
      let total = 0;
      for (let i = 1; i < coords.length; i++) {
        total += Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]);
        cum.push(total);
      }
      flowPath = { pts: coords, cum, total };
      particles = Array.from({ length: 120 }, () => ({
        s: Math.random() * total,
        v: 0.00008 + Math.random() * 0.00013,
        a: 0.28 + Math.random() * 0.5,
        w: 1.1 + Math.random() * 1.6,
        back: 0.0015 + Math.random() * 0.0025,
      }));
    }
    function pointAt(s) {
      const { pts, cum, total } = flowPath;
      s = ((s % total) + total) % total;
      let lo = 0, hi = cum.length - 1;
      while (lo < hi - 1) { const mid = (lo + hi) >> 1; (cum[mid] <= s ? lo = mid : hi = mid); }
      const f = (s - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
      return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f];
    }
    function drawParticles() {
      if (!flowCtx || !map) return;
      const cv = document.getElementById("mapFlow");
      const W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const ctx = flowCtx;
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = "round";
      for (const p of particles) {
        p.s += p.v;
        const a = pointAt(p.s), b = pointAt(p.s - p.back);
        const pa = map.project(a), pb = map.project(b);
        if (pa.x < -30 || pa.x > W + 30 || pa.y < -30 || pa.y > H + 30) continue;
        ctx.globalAlpha = p.a;
        ctx.strokeStyle = "#7fd2f5";
        ctx.lineWidth = p.w;
        ctx.beginPath();
        ctx.moveTo(pb.x, pb.y);
        ctx.lineTo(pa.x, pa.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    /* ---- 园内人流模拟：真实门级客流比例 × OSM 步道路由的代理小人 ---- */
    const flow = { on: true, agents: [], routes: null, spawnAcc: 0, lastMode: null };
    const DEST_WEIGHTS = {
      baseline: { "江汉门内广场": 1.6, "粤汉码头": 1.0, "防洪纪念碑": 1.4, "三阳广场": 1.2, "风帆广场": 1.2, "长春门内": 1.0, "滨江广场": 1.0, "芦苇荡观赏区": 0.8 },
      holiday:  { "江汉门内广场": 2.0, "粤汉码头": 1.2, "防洪纪念碑": 1.8, "三阳广场": 1.5, "风帆广场": 1.6, "长春门内": 1.2, "滨江广场": 1.2, "芦苇荡观赏区": 1.0 },
      reeds:    { "江汉门内广场": 0.7, "粤汉码头": 0.5, "防洪纪念碑": 0.7, "三阳广场": 0.8, "风帆广场": 0.9, "长春门内": 1.2, "滨江广场": 1.8, "芦苇荡观赏区": 4.5 },
      dujiangjie: { "江汉门内广场": 1.2, "粤汉码头": 0.6, "防洪纪念碑": 1.0, "三阳广场": 2.2, "风帆广场": 1.4, "长春门内": 1.0, "滨江广场": 0.9, "芦苇荡观赏区": 0.4 },
      crossyear: { "江汉门内广场": 3.0, "粤汉码头": 0.8, "防洪纪念碑": 2.4, "三阳广场": 1.6, "风帆广场": 1.2, "长春门内": 0.9, "滨江广场": 0.8, "芦苇荡观赏区": 0.3 },
      synth: null,  // 均匀
    };
    const MAX_AGENTS = 320, UNIT = 600;

    function flowModeFor(st) {
      if (st.group === "synth") return "synth";
      return st.group;
    }

    function flowPickRoutes(st) {
      // 按当日各门进客流比例构建发射源；目的地按场景权重
      const total = st.total || 1;
      const sources = [];
      Object.entries(st.vals).forEach(([g, v]) => {
        const rts = flow.routes[g];
        if (!rts || !v) return;
        sources.push({ name: g, w: v / total });
      });
      let mode = flowModeFor(st);
      if (mode === "synth") {
        flow.dests = null;   // 均匀：让 spawn 直接在可用目的地里随机
      } else {
        const w = DEST_WEIGHTS[mode] || DEST_WEIGHTS.baseline;
        const pool = [];
        Object.entries(w).forEach(([d, ww]) => { for (let i = 0; i < Math.round(ww * 2); i++) pool.push(d); });
        flow.dests = pool;
      }
      flow.sources = sources;
    }

    function flowSpawn(st) {
      if (!flow.sources || !flow.sources.length) return;
      // 按比例选门
      let r = Math.random() * flow.sources.reduce((s, x) => s + x.w, 0);
      let src = flow.sources[0];
      for (const s of flow.sources) { r -= s.w; if (r <= 0) { src = s; break; } }
      const rts = flow.routes[src.name] || {};
      const destNames = Object.keys(rts);
      if (!destNames.length) return;
      // 目的地权重过滤（该门到不了的目的地自动排除）
      let dest = null;
      const wPool = (flow.dests || []).filter(d => rts[d]);
      dest = wPool.length ? wPool[Math.floor(Math.random() * wPool.length)]
                          : destNames[Math.floor(Math.random() * destNames.length)];
      const path = rts[dest];
      if (!path || path.length < 2) return;
      flow.agents.push({
        path, t: 0,
        speed: 0.0016 + Math.random() * 0.0014,          // 每帧进度（约 12-24s 走完）
        sz: 1.1 + Math.random() * 1.1,
        dir: 1,                                           // 1 进园 -1 出园
        alpha: 0.55 + Math.random() * 0.4,
      });
      if (flow.agents.length > MAX_AGENTS) flow.agents.shift();
    }

    function drawFlow() {
      if (!flowCtx || !map || !flow.on) return;
      const cv = document.getElementById("mapFlow");
      const W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const ctx = flowCtx;
      const st = states[curIdx];
      if (!st) return;
      if (flow.lastMode !== curIdx) { flow.lastMode = curIdx; flow.agents.length = 0; flowPickRoutes(st); }
      // 发射速率 ∝ 当日总客流（普通日 ~2/帧，芦苇荡峰值 ~10/帧）
      const rate = Math.min(12, 1.2 + st.total / 26000);
      flow.spawnAcc += rate * 0.55;
      while (flow.spawnAcc >= 1 && flow.agents.length < MAX_AGENTS) {
        flow.spawnAcc -= 1;
        flowSpawn(st);
      }
      ctx.globalCompositeOperation = "lighter";
      for (let i = flow.agents.length - 1; i >= 0; i--) {
        const a = flow.agents[i];
        a.t += a.speed * (a.dir === 1 ? 1 : 1.4);
        if (a.t >= 1) {
          // 到达目的地：多数游逛后原路返回，部分直接消失（模拟长时间停留）
          if (a.dir === 1 && Math.random() < 0.7) { a.dir = -1; a.t = 0; a.alpha *= 0.8; }
          else { flow.agents.splice(i, 1); continue; }
        }
        const seg = Math.min(a.path.length - 2, Math.floor(a.t * (a.path.length - 1)));
        const f = a.t * (a.path.length - 1) - seg;
        const p0 = a.path[seg], p1 = a.path[seg + 1];
        const x = p0[0] + (p1[0] - p0[0]) * f, y = p0[1] + (p1[1] - p0[1]) * f;
        const pt = map.project([x, y]);
        a._p = { x: pt.x, y: pt.y };
        if (pt.x < -20 || pt.x > W + 20 || pt.y < -20 || pt.y > H + 20) continue;
        // 拖尾
        const q0 = a.path[Math.max(0, seg - 1)], q1 = a.path[Math.max(1, seg)];
        const tail = map.project([q0[0] + (q1[0] - q0[0]) * 0.5, q0[1] + (q1[1] - q0[1]) * 0.5]);
        ctx.strokeStyle = a.dir === 1 ? "rgba(120,220,255,.30)" : "rgba(255,170,120,.28)";
        ctx.lineWidth = a.sz * 0.8;
        ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
        // 亮点
        ctx.fillStyle = a.dir === 1
          ? `rgba(160,225,255,${a.alpha})`
          : `rgba(255,190,130,${a.alpha})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, a.sz, 0, 6.283); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    }

    /* ---- 地图雨天氛围（跨年夜：叙事中的降雨） ---- */
    let rainDrops = [];
    function drawRain(W, H, dtSec) {
      if (!rainDrops.length) {
        rainDrops = Array.from({ length: 90 }, () => ({
          x: Math.random(), y: Math.random(),
          v: 0.55 + Math.random() * 0.5,
          l: 12 + Math.random() * 16,
          a: 0.10 + Math.random() * 0.18,
        }));
      }
      const ctx = flowCtx;
      ctx.lineCap = "round";
      for (const d of rainDrops) {
        d.y += d.v * dtSec * 1.4;
        if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
        const x = d.x * W, y = d.y * H;
        const x2 = x - d.l * 0.18, y2 = y - d.l;
        ctx.strokeStyle = `rgba(150,190,230,${d.a})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x, y); ctx.stroke();
      }
    }

    /* ---- 人流密度辉光 ---- */
    const glowGrid = { w: 48, h: 28, cells: null };
    function drawGlow(W, H, dtSec) {
      const g = glowGrid;
      if (!g.cells) g.cells = new Float32Array(g.w * g.h);
      const ctx = flowCtx;
      const st = states[curIdx];
      const active = flow.on && st && st.group !== "baseline" && st.group !== "synth";
      // 沉淀：代理所在格 +1
      for (const a of flow.agents) {
        if (a._p) {
          const gx = Math.min(g.w - 1, Math.max(0, Math.floor(a._p.x / W * g.w)));
          const gy = Math.min(g.h - 1, Math.max(0, Math.floor(a._p.y / H * g.h)));
          g.cells[gy * g.w + gx] = Math.min(8, g.cells[gy * g.w + gx] + 0.5);
        }
      }
      // 衰减 + 渲染
      const cw = W / g.w, chh = H / g.h;
      ctx.globalCompositeOperation = "lighter";
      for (let gy = 0; gy < g.h; gy++) {
        for (let gx = 0; gx < g.w; gx++) {
          const idx = gy * g.w + gx;
          g.cells[idx] *= Math.pow(0.9, dtSec * 30);
          const heat = g.cells[idx];
          if (heat < 1.1) continue;
          const inten = Math.min(1, heat / 6);
          const cx = gx * cw + cw / 2, cy = gy * chh + chh / 2;
          const rad = cw * 2.2;
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          grad.addColorStop(0, `rgba(120,210,255,${0.16 * inten})`);
          grad.addColorStop(1, "rgba(120,210,255,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }
      }
      ctx.globalCompositeOperation = "source-over";
    }

    /* ---- 呼吸光晕 + 热点涟漪 + 粒子（可见性门控 + 30fps 限频，滚动零干扰） ---- */
    let mapOnScreen = false, fxRunning = false, lastFx = 0;
    function startFxLoop() {
      if (fxStarted) return;
      fxStarted = true;
      t0fx = performance.now();
      const shell = document.getElementById("mapShell");
      new IntersectionObserver(entries => {
        entries.forEach(e => {
          mapOnScreen = e.isIntersecting;
          if (mapOnScreen && !fxRunning) {
            fxRunning = true;
            lastFx = 0;
            requestAnimationFrame(fxTick);
          }
        });
      }, { threshold: 0 }).observe(shell);
    }
    function fxTick(t) {
      if (!mapOnScreen) { fxRunning = false; return; }
      if (t - lastFx >= 33) {           // ~30fps 足够，减半主线程与 GPU 占用
        const dtSec = Math.min(0.2, (t - lastFx) / 1000);
        lastFx = t;
        const s = (t - t0fx) / 1000;
        try {
          map.setPaintProperty("park-glow", "line-opacity", 0.11 + 0.11 * (0.5 + 0.5 * Math.sin(s * 1.3)));
          const p1 = 0.5 + 0.5 * Math.sin(s * 2.1);
          map.setPaintProperty("gate-ripple-1", "circle-opacity", 0.30 * p1);
          map.setPaintProperty("gate-ripple-2", "circle-opacity", 0.20 * (1 - p1));
          // 建筑挤出：俯视近乎隐匿，倾斜视角显现（按地图俯仰角驱动）
          const pitch = map.getPitch();
          const op = pitch < 8 ? 0.08 : Math.min(0.92, 0.08 + (pitch - 8) / 44 * 0.84);
          if (Math.abs(op - bldOp) > 0.04) {
            map.setPaintProperty("bld-3d", "fill-extrusion-opacity", op);
            bldOp = op;
          }
        } catch (e) { /* 图层未就绪 */ }
        drawParticles();
        drawFlow();
        // 雨天氛围（跨年夜：叙事中的降雨）+ 密度辉光
        const raining = states[curIdx] && states[curIdx].group === "crossyear";
        const shell = document.getElementById("mapShell");
        if (shell) shell.classList.toggle("map-rain", !!raining);
        const cv = document.getElementById("mapFlow");
        if (flowCtx && cv) {
          const W = cv.clientWidth, H = cv.clientHeight;
          if (raining) drawRain(W, H, dtSec);
          drawGlow(W, H, dtSec);
        }
      }
      requestAnimationFrame(fxTick);
    }

    /* ---- 播放器潮位迷你曲线 ---- */
    function drawSpark() {
      const cv = document.getElementById("plySpark");
      if (!cv || !D.daily.length) return;
      const W = cv.clientWidth || 420, H = 34;
      if (cv.width !== W * 2) { cv.width = W * 2; cv.height = H * 2; }
      const ctx = cv.getContext("2d");
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const N = D.daily.length;
      const totals = D.daily.map(r => r.total_in);
      const max = Math.max(...totals);
      const bw = W / N;
      totals.forEach((v, i) => {
        const h = Math.max(2.5, v / max * (H - 5));
        ctx.globalAlpha = i === curIdx - 1 ? 1 : 0.5;
        ctx.fillStyle = GROUP_COLOR[D.daily[i].group] || "#4fc3e8";
        ctx.fillRect(i * bw + 0.4, H - h, Math.max(1.2, bw - 1.4), h);
      });
      if (curIdx >= 1) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#7adff5";
        ctx.fillRect((curIdx - 1) * bw - 1, 0, 2, H);
      }
      ctx.globalAlpha = 1;
    }
    function initSparkSeek() {
      const cv = document.getElementById("plySpark");
      if (!cv) return;
      const seek = e => {
        const rect = cv.getBoundingClientRect();
        const i = Math.max(0, Math.min(D.daily.length - 1,
          Math.round((e.clientX - rect.left) / rect.width * (D.daily.length - 1))));
        userTouched = true;
        pause();
        applyState(i + 1);
      };
      cv.addEventListener("pointerdown", e => {
        seek(e);
        const mv = ev => seek(ev);
        const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
        addEventListener("pointermove", mv);
        addEventListener("pointerup", up);
      });
    }

    /* ---- 3D 倾斜视角 ---- */
    function init3DToggle() {
      const btn = document.getElementById("map3d");
      if (!btn) return;
      let pitched = false;
      btn.addEventListener("click", () => {
        pitched = !pitched;
        map.easeTo({ pitch: pitched ? 52 : 0, bearing: pitched ? -16 : 0, duration: 1300 });
        btn.classList.toggle("is-on", pitched);
        btn.textContent = pitched ? "2D 视角" : "3D 视角";
      });
    }

    function chipTo(ev) {
      userTouched = true;
      pause();
      const dateMap = { crossyear: "2024-12-31", reeds: "2025-11-01", dj25: "2025-07-16", dj26: "2026-07-16" };
      const idx = ev === "baseline" ? 0 : states.findIndex(s => s.date === dateMap[ev]);
      applyState(idx < 0 ? 0 : idx);
      flyFor(ev);
    }

    function openPanel(name) {
      const panel = document.getElementById("mapPanel");
      const g = D.gates.baseline_avg_in_per_gate[name] || 0;
      document.getElementById("mpName").textContent = name;
      const meta = window.JT_GEO.gates.features.find(f => f.properties.name === name);
      document.getElementById("mpType").textContent =
        ((meta && meta.properties.type) || "出入口") + " · " +
        ((meta && meta.properties.pos === "est") ? "位置估算" : "位置来自 OSM");
      // 统计
      let peak = { v: 0, date: "" };
      const series = [];
      D.daily.forEach(r => {
        const gg = r.gates.find(x => x.name === name);
        const v = gg ? gg.in : 0;
        series.push([r.date, v, r.group]);
        if (v > peak.v) peak = { v, date: r.date };
      });
      const cyear = D.daily.find(r => r.date === "2024-12-31");
      const cv = cyear ? (cyear.gates.find(x => x.name === name) || {}).in : null;
      const d25 = D.daily.find(r => r.date === "2025-07-16");
      const v25 = d25 ? (d25.gates.find(x => x.name === name) || {}).in : null;
      const d26 = D.daily.find(r => r.date === "2026-07-16");
      const v26 = d26 ? (d26.gates.find(x => x.name === name) || {}).in : null;
      const cell = (label, val, hot) =>
        `<div class="mp-stat${hot ? " hot" : ""}"><small>${label}</small><b>${val}</b></div>`;
      document.getElementById("mpStats").innerHTML =
        cell("普通日日均", fmt(g)) +
        cell("峰值日 " + peak.date.slice(5).replace("-", "."), fmt(peak.v), true) +
        cell("峰值 / 普通日", g ? (peak.v / g).toFixed(1) + "×" : "—", true) +
        cell("跨年夜 24", cv == null ? "—" : fmt(cv)) +
        cell("渡江节 25", v25 == null ? "—" : fmt(v25)) +
        cell("渡江节 26", v26 == null ? "—" : fmt(v26));
      // 迷你折线
      if (!panelChart) {
        panelChart = echarts.init(document.getElementById("mpChart"));
        charts.push(panelChart);
      }
      const groups = series.map(s => s[2]);
      panelChart.setOption({
        textStyle: { fontFamily: FONT },
        grid: { left: 44, right: 8, top: 14, bottom: 22 },
        tooltip: { trigger: "axis", formatter: ps => {
          const i = ps[0].dataIndex, s = series[i];
          return `<b>${s[0]}</b> · ${GROUP_NAME[groups[i]]}<br>进客流：${fmt(s[1])} 人`;
        } },
        xAxis: { type: "category", data: series.map((s, i) => i),
          axisLabel: { color: "#5f7186", fontSize: 9, interval: 20,
            formatter: i => series[i][0].slice(5).replace("-", ".") },
          axisLine: { lineStyle: { color: "#24374c" } } },
        yAxis: { type: "value", axisLabel: { color: "#5f7186", fontSize: 9 },
          splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } } },
        series: [{
          type: "line", data: series.map((s, i) => ({
            value: s[1],
            itemStyle: { color: GROUP_COLOR[groups[i]] || "#4fc3e8" },
          })),
          symbol: "none", lineStyle: { width: 1.6, color: "#4fc3e8" },
          markLine: { symbol: "none", silent: true,
            lineStyle: { color: "#7d90a5", type: "dashed" },
            label: { color: "#7d90a5", fontSize: 9, formatter: "普通日均" },
            data: [{ yAxis: g }] },
        }],
      });
      panel.classList.add("open");
      document.getElementById("mapShell").classList.add("panel-open");
    }

    function init() {
      if (inited || !window.maplibregl || !window.JT_GEO) return;
      inited = true;
      states = buildStates();
      map = new maplibregl.Map({
        container: "map",
        style: styleObj(),
        center: [114.3055, 30.6055],
        zoom: 12.35,
        attributionControl: false,
        pitchWithRotate: false,
        dragRotate: false,
        maxZoom: 16, minZoom: 10.5,
      });
      map.on("load", () => {
        // feature-state 初始值（避免首帧全 0）
        states[0] && Object.entries(states[0].vals).forEach(([n, v]) => setFeature(n, v, false));
        Object.keys(states[0].vals).forEach(n => { curVals[n] = states[0].vals[n]; });
        addLabels();
        initFlow();
        flow.routes = (window.JT_GEO && window.JT_GEO.routes) || {};
        initRace();
        const ftBtn = document.getElementById("flowToggle");
        if (ftBtn) ftBtn.addEventListener("click", function () {
          flow.on = !flow.on;
          this.classList.toggle("is-on", flow.on);
          if (!flow.on) flow.agents.length = 0;
        });
        startFxLoop();
        applyState(0, true);
        drawSpark();
        init3DToggle();
        initSparkSeek();
        // 自动播放一轮（wow 时刻）
        setTimeout(() => { if (!userTouched) play(); }, 900);
      });

      // 门交互
      let hoverName = null;
      map.on("click", "gate-core", e => {
        if (e.features && e.features[0]) openPanel(e.features[0].properties.name);
      });
      map.on("mouseenter", "gate-core", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "gate-core", () => {
        map.getCanvas().style.cursor = "";
        if (hoverName) { setFeatureState(hoverName, { hover: false }); hoverName = null; }
        hideTip();
      });
      map.on("mousemove", "gate-core", e => {
        if (!e.features || !e.features[0]) return;
        const p = e.features[0].properties;
        if (hoverName && hoverName !== p.name) setFeatureState(hoverName, { hover: false });
        hoverName = p.name;
        setFeatureState(hoverName, { hover: true });
        const v = curVals[p.name] || 0;
        const st = states[curIdx];
        const share = st && st.total ? (v / st.total * 100).toFixed(1) : "0";
        showTip(e.point, `${p.name}${p.pos === "est" ? ' <span class="est">位置估算</span>' : ""}
          <br><span class="tv">${fmt(Math.round(v))}</span> 人 · 占当日 ${share}%`);
      });

      // 播放器
      document.getElementById("plyBtn").addEventListener("click", () => {
        userTouched = true;
        playing ? pause() : play();
      });
      document.getElementById("plySpeed").addEventListener("click", function () {
        const i = SPEEDS.findIndex(s => s[0] === speed);
        speed = SPEEDS[(i + 1) % SPEEDS.length][0];
        this.textContent = speed + "×";
        if (playing) { pause(); play(); }
      });
      const slider = document.getElementById("plySlider");
      slider.max = states.length - 1;
      slider.addEventListener("input", () => {
        userTouched = true;
        pause();
        applyState(+slider.value);
      });
      // 事件芯片
      document.querySelectorAll("#mapChips .mchip").forEach(b => {
        b.addEventListener("click", () => {
          document.querySelectorAll("#mapChips .mchip").forEach(x => x.classList.remove("is-on"));
          b.classList.add("is-on");
          chipTo(b.dataset.ev);
        });
      });
      document.getElementById("mpClose").addEventListener("click", () => {
        document.getElementById("mapPanel").classList.remove("open");
        document.getElementById("mapShell").classList.remove("panel-open");
      });
      addEventListener("resize", () => { map && map.resize(); });
    }

    function addLabels() {
      const G = window.JT_GEO;
      // 长江水面字
      const water = document.createElement("div");
      water.className = "gate-label";
      water.style.cssText = "font-size:13px;letter-spacing:6px;color:rgba(120,170,205,.6);font-style:italic;";
      water.textContent = "长 江";
      new maplibregl.Marker({ element: water, anchor: "center" })
        .setLngLat([114.3165, 30.6030]).addTo(map);
      // 门名标签：普通日客流 Top10 常显，其余放大到 13.4 级再出现（避免低倍拥挤）
      const baseRank = Object.entries(D.gates.baseline_avg_in_per_gate)
        .sort((a, b) => b[1] - a[1]).map(x => x[0]);
      labelMks = [];
      G.gates.features.forEach(f => {
        if (f.geometry.coordinates[0] === 0) return;
        const name = f.properties.name;
        const el = document.createElement("div");
        el.className = "gate-label" + (f.properties.pos === "est" ? " est" : "");
        el.textContent = name;
        const mk = new maplibregl.Marker({ element: el, anchor: "bottom", offset: [0, -10] })
          .setLngLat(f.geometry.coordinates).addTo(map);
        labelMks.push({ name, el, major: baseRank.indexOf(name) < 10 });
      });
      const applyZoom = () => {
        const z = map.getZoom();
        labelMks.forEach(m => {
          m.el.style.display = (m.major || z >= 13.4) ? "" : "none";
        });
        poiMks.forEach(m => {
          m.el.style.display = z >= 13.2 ? "" : "none";
        });
      };
      map.on("zoom", applyZoom);
      applyZoom();
      // 地标（去重：同名取首个）
      const seenLm = new Set();
      (G.landmarks.features || []).forEach(f => {
        if (seenLm.has(f.properties.name) || seenLm.size >= 6) return;
        seenLm.add(f.properties.name);
        const el = document.createElement("div");
        el.className = "gate-label";
        el.style.cssText = "color:rgba(201,162,107,.9);font-size:10px;";
        el.textContent = "◈ " + f.properties.name;
        new maplibregl.Marker({ element: el, anchor: "top", offset: [0, 4] })
          .setLngLat(f.geometry.coordinates).addTo(map);
      });
      // 兴趣点（地铁站/博物馆等，放大后显示；跳过已标注地标）
      poiMks = [];
      (G.pois.features || []).forEach(f => {
        if (seenLm.has(f.properties.name)) return;
        const el = document.createElement("div");
        el.className = "poi-label" + (f.properties.kind === "metro" ? " metro" : "");
        el.innerHTML = `<i></i>${f.properties.name}`;
        new maplibregl.Marker({ element: el, anchor: "left", offset: [7, 0] })
          .setLngLat(f.geometry.coordinates).addTo(map);
        poiMks.push({ el });
      });
    }

    function showTip(point, html) {
      if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "map-tip";
        document.getElementById("mapShell").appendChild(tipEl); }
      tipEl.innerHTML = html;
      tipEl.style.left = point.x + "px";
      tipEl.style.top = point.y + "px";
      tipEl.style.display = "block";
    }
    function hideTip() { if (tipEl) tipEl.style.display = "none"; }

    return { init, chipTo, isReady: () => inited, openPanel };
  })();
  window.__jtMap = MapChapter;  // 测试钩子：供截图脚本触发面板

  /* ================= 门级热力日历（进/出可切换） ================= */
  const heatMode = { v: "in" };   // 当前视角
  const HEAT_CAP = {
    in: "进客流视角 · 颜色越亮 = 越接近该门自身的峰值（各门独立归一化，悬停查看当日绝对值与占比）。数据：91 个监测日报表。",
    out: "出客流视角 · 颜色越亮 = 越接近该门自身的出客流峰值（各门独立归一化）。对比进视角，可以看出哪些门承担了主要的离园疏送压力——量级小的门因基数低，色块同样会饱和。",
  };
  function buildGateHeat() {
    const c = mkChart("gateHeat"); if (!c) return;
    const gates = Object.entries(D.gates.baseline_avg_in_per_gate)
      .sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const days = D.daily;
    const maxOf = {}, cell = {};
    gates.forEach(g => maxOf[g] = 1);
    days.forEach(r => r.gates.forEach(g => {
      const v = heatMode.v === "in" ? g.in : g.out;
      maxOf[g.name] = Math.max(maxOf[g.name] || 1, v);
      cell[g.name + "|" + r.date] = v;
    }));
    const dayShare = {}; days.forEach(r => dayShare[r.date] = r.total_in + r.total_out);
    const data = [];
    gates.forEach((g, yi) => days.forEach((r, xi) => {
      const v = cell[g + "|" + r.date] || 0;
      data.push([xi, yi, +(v / maxOf[g]).toFixed(3), v]);
    }));
    const reedsIdx = days.map((r, i) => r.date >= "2025-10-21" && r.date <= "2025-12-20" ? i : -1).filter(i => i >= 0);
    const reedsA = days[reedsIdx[0]].date.slice(5).replace("-", "."),
          reedsB = days[reedsIdx[reedsIdx.length - 1]].date.slice(5).replace("-", ".");
    c.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 92, right: 12, top: 40, bottom: 40 },
      tooltip: {
        formatter: p => {
          const d = days[p.value[0]], v = p.value[3];
          const twoWay = dayShare[d.date] || 1;
          return `<b>${d.date}</b> · ${p.name}<br>${heatMode.v === "in" ? "进" : "出"}客流：<b>${fmt(v)}</b> 人 · 占双向 ${((cell[gates[p.value[1]] + "|" + d.date] || 0) / twoWay * 100).toFixed(1)}%<br>达该门${heatMode.v === "in" ? "进" : "出"}峰值的 ${(p.value[2] * 100).toFixed(0)}%`;
        },
      },
      xAxis: { type: "category", data: days.map(r => r.date.slice(5).replace("-", ".")),
        axisLabel: {
          color: "#7c766a", fontSize: 9.5, interval: 5,
          formatter: (val, idx) => reedsIdx.includes(idx) ? "{r|" + val + "}" : val,
          rich: { r: { color: "#b8432f", fontWeight: "bold" } },
        },
        axisLine: { lineStyle: { color: "#d8d2c6" } }, axisTick: { show: false }, splitArea: { show: false } },
      yAxis: { type: "category", data: gates,
        axisLabel: { color: "#7c766a", fontSize: 9.5 },
        axisLine: { show: false }, axisTick: { show: false } },
      visualMap: {
        min: 0, max: 1, calculable: false, orient: "horizontal", left: "center", top: 4,
        itemWidth: 11, itemHeight: 90, text: ["该门峰值", "0"], textStyle: { color: "#8a8578", fontSize: 10.5 },
        inRange: { color: ["#10222f", "#14507a", "#1f9dc0", "#ffc95e", "#ff5a3c"] },
      },
      series: [{
        name: "进客流", type: "heatmap", data,
        label: { show: false },
        itemStyle: { borderColor: "rgba(250,248,244,.5)", borderWidth: 0.6 },
        markArea: {
          silent: true, itemStyle: { color: "rgba(184,67,47,.16)" },
          label: { color: "#b8432f", fontSize: 11, position: "insideTop", offset: [0, 4] },
          data: [[{ xAxis: reedsA, name: "芦苇荡期" }, { xAxis: reedsB }]],
        },
        emphasis: { itemStyle: { borderColor: "#b8432f", borderWidth: 1.5 } },
      }],
    });
    // 顶部括线标注芦苇荡期（画在单元格上方，按类别像素定位）
    requestAnimationFrame(() => {
      try {
        const x1 = c.convertToPixel({ xAxisIndex: 0 }, reedsIdx[0]);
        const x2 = c.convertToPixel({ xAxisIndex: 0 }, reedsIdx[reedsIdx.length - 1]);
        c.setOption({ graphic: [
          { type: "rect", shape: { x: x1, y: 28, width: x2 - x1, height: 6, r: 3 },
            style: { fill: "rgba(184,67,47,.55)" } },
          { type: "text", style: { text: "芦苇荡期 ▾", x: x1 - 8, y: 24, fill: "#b8432f",
            font: "bold 11px " + FONT, textAlign: "right" } },
        ] });
      } catch (e) {}
    });
    // 进/出切换（只重算数据与文案，不重建图表）
    const toggle = document.getElementById("heatToggle");
    if (toggle && !toggle.dataset.bound) {
      toggle.dataset.bound = "1";
      toggle.querySelectorAll("button").forEach(btn => btn.addEventListener("click", () => {
        if (heatMode.v === btn.dataset.v) return;
        heatMode.v = btn.dataset.v;
        toggle.querySelectorAll("button").forEach(x => x.classList.toggle("is-on", x === btn));
        document.getElementById("gateHeatCap").textContent = HEAT_CAP[heatMode.v];
        buildGateHeat();
      }));
    }
  }

  /* ================= 预测与现实的裂缝 ================= */
  function buildGapChart() {
    const c = mkChart("gapChart"); if (!c) return;
    const cats = ["跨年夜 2024.12.31", "芦苇荡峰值 2025.11.01"];
    const pred = [60000, 56000];     // 预测/预估（叙事口径示意）
    const real = [107286, 161448];   // 实际（江滩办报表）
    c.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 66, right: 90, top: 46, bottom: 30 },
      legend: { top: 0, left: 0, textStyle: { color: "#8ba0b5", fontSize: 12 }, itemWidth: 12, itemHeight: 9 },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: v => fmt(v) + " 人" },
      xAxis: Object.assign(axisDark(), { type: "value", max: 175000,
        axisLabel: { color: "#7d90a5", formatter: v => (v / 10000) + "万" } }),
      yAxis: Object.assign(axisDark(), { type: "category", data: cats,
        axisLabel: { color: "#9fb0c0", fontSize: 12.5 }, splitLine: { show: false } }),
      series: [
        { name: "系统预测", type: "bar", data: pred, barWidth: 18,
          itemStyle: { color: "rgba(143,167,186,.55)", borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: "right", color: "#8ba0b5", fontSize: 11.5, formatter: p => fmt(p.value) + " 人" } },
        { name: "真实客流", type: "bar", data: real, barWidth: 18,
          itemStyle: { color: "#ff6b6b", borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: "right", color: "#ff8a80", fontSize: 11.5, fontWeight: 700, formatter: p => fmt(p.value) + " 人" } },
      ],
    });
    // ×倍率：按各柱实际像素高度对齐（convertToPixel）
    requestAnimationFrame(() => {
      try {
        const els = cats.map((_, i) => {
          const y = c.convertToPixel({ yAxisIndex: 0 }, i);
          return { type: "text", right: 24, top: y - 13,
            style: { text: "×" + (real[i] / pred[i]).toFixed(1), fill: "#ff6b6b",
                     fontSize: 20, fontWeight: 700 } };
        });
        c.setOption({ graphic: els });
      } catch (e) {}
    });
  }

  /* ================= 芦苇荡门排名竞赛 ================= */
  const race = { chart: null, day: 0, timer: null, playing: false };
  const RACE_REEDS = D.daily.filter(r => r.group === "reeds");  // 61 天

  function buildGateRace() {
    const el = document.getElementById("gateRace");
    if (!el || race.chart) return;
    race.chart = echarts.init(el);
    charts.push(race.chart);
    raceSetDay(0);
    if (!race.timer) {
      race.timer = setInterval(() => {
        if (!race.playing || !race.chart) return;
        race.day = (race.day + 1) % RACE_REEDS.length;
        raceSetDay(race.day);
        if (race.day === RACE_REEDS.length - 1) race.playing = false;
      }, 620);
    }
  }

  function raceSetDay(i) {
    const r = RACE_REEDS[i];
    if (!r) return;
    const rows = r.gates.map(g => ({ name: g.name, in: g.in }))
      .sort((a, b) => b.in - a.in).slice(0, 10).reverse();   // 反转使第一名在顶部
    const badge = document.getElementById("raceDate");
    if (badge) badge.textContent = "11." + String(parseInt(r.date.slice(8), 10)).padStart(2, "0");
    if (!race.chart) return;
    const axisMax = Math.ceil(rows[0].in * 1.18 / 500) * 500;   // 动态量程：每天条形都清晰
    race.chart.setOption({
      textStyle: { fontFamily: FONT },
      grid: { left: 86, right: 70, top: 10, bottom: 8 },
      tooltip: { show: false },
      xAxis: { type: "value", max: axisMax, axisLabel: { show: false }, splitLine: { show: false }, axisLine: { show: false } },
      yAxis: { type: "category", data: rows.map(x => x.name),
        axisLabel: { color: "#c8d4de", fontSize: 12, fontFamily: FONT },
        axisTick: { show: false }, axisLine: { show: false } },
      series: [{
        type: "bar", data: rows.map(x => ({
          value: x.in,
          itemStyle: { color: x.name === "永清门" ? "#ff6b6b" : "rgba(83,200,232,.8)", borderRadius: [0, 5, 5, 0] },
        })),
        barWidth: "62%",
        label: { show: true, position: "right", color: "#9fb0c0", fontSize: 10.5, formatter: p => fmt(p.value) },
        universalTransition: true,
        animationDurationUpdate: 420, animationEasingUpdate: "cubicOut",
      }],
    });
  }

  function initRace() {
    const btn = document.getElementById("raceToggle");
    if (!btn) return;
    btn.addEventListener("click", () => {
      race.playing = !race.playing;
      btn.textContent = race.playing ? "❚❚ 暂停" : "▶ 播放竞赛";
    });
  }

  /* ================= 全站动效（Lenis + GSAP） ================= */
  const Motion = (function () {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lenis = null;

    function scrollTo(sel) {
      const target = document.querySelector(sel);
      if (!target) return;
      if (lenis) lenis.scrollTo(sel, { offset: -40, duration: 1.4 });
      else target.scrollIntoView({ behavior: "auto", block: "start" });
    }

    function heroTitle() {
      const el = document.getElementById("heroTitle");
      if (!el) return;
      const text = el.textContent;
      el.textContent = "";
      [...text].forEach((c, i) => {
        const s = document.createElement("span");
        s.className = "ch" + (c === "，" ? " comma" : "");
        s.textContent = c;
        s.style.animationDelay = (0.15 + i * 0.09) + "s";
        el.appendChild(s);
      });
      requestAnimationFrame(() => el.classList.add("ready"));
    }

    function heroTide() {
      const cv = document.getElementById("heroTide");
      if (!cv) return;
      const ctx = cv.getContext("2d");
      let W, H, heroVisible = true;
      const resize = () => {
        // 半分辨率渲染 + CSS 拉伸：blur 像素成本 1/4
        W = cv.width = Math.max(2, Math.round(cv.clientWidth / 2));
        H = cv.height = Math.max(2, Math.round(cv.clientHeight / 2));
      };
      resize();
      addEventListener("resize", resize);
      new IntersectionObserver(entries => {
        entries.forEach(e => {
          const was = heroVisible;
          heroVisible = e.isIntersecting;
          if (heroVisible && !was) requestAnimationFrame(loop);
        });
      }, { threshold: 0 }).observe(cv);
      const bands = [
        { amp: 26, len: 0.0032, speed: 0.00045, y: 0.58, col: "rgba(83,200,232,.10)" },
        { amp: 34, len: 0.0021, speed: -0.0003, y: 0.70, col: "rgba(83,200,232,.07)" },
        { amp: 20, len: 0.0045, speed: 0.0006, y: 0.82, col: "rgba(184,67,47,.09)" },
      ];
      let last = 0;
      function loop(t) {
        if (!heroVisible) return;               // hero 离屏即停，滚动零干扰
        if (t - last >= 50) {                   // ~20fps 足够（慢速氛围动画）
          last = t;
          ctx.clearRect(0, 0, W, H);
          bands.forEach(b => {
            const yb = H * b.y;
            ctx.beginPath();
            ctx.moveTo(0, yb);
            for (let x = 0; x <= W; x += 6) {
              ctx.lineTo(x, yb + Math.sin(x * b.len + t * b.speed) * b.amp);
            }
            ctx.lineTo(W, H);
            ctx.lineTo(0, H);
            ctx.closePath();
            ctx.filter = "blur(9px)";
            ctx.fillStyle = b.col;
            ctx.fill();
            ctx.filter = "none";
          });
        }
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    }

    function setupLenis() {
      if (reduced || !window.Lenis) return;
      lenis = new Lenis({ duration: 1.1, smoothWheel: true });
      if (window.gsap && window.ScrollTrigger) {
        lenis.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(t => lenis.raf(t * 1000));
        gsap.ticker.lagSmoothing(0);
      } else {
        const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
        requestAnimationFrame(raf);
      }
      document.querySelectorAll("#navLinks a, .nav-brand").forEach(a => {
        a.addEventListener("click", e => {
          const sel = a.getAttribute("href");
          if (sel.length > 1 && document.querySelector(sel)) {
            e.preventDefault();
            lenis.scrollTo(sel, { offset: -40, duration: 1.4 });
          }
        });
      });
    }

    function scrubReveal(chartSel) {
      const el = document.querySelector(chartSel);
      if (!el || !window.gsap) return;
      // 遮罩盖板 scaleX 收起：纯合成器动画，不触发图表重绘
      const wrap = document.createElement("div");
      wrap.className = "scrub-wrap";
      const cover = document.createElement("div");
      cover.className = "scrub-cover";
      el.parentNode.insertBefore(wrap, el);
      wrap.appendChild(el);
      wrap.appendChild(cover);
      gsap.fromTo(cover, { scaleX: 1 }, {
        scaleX: 0, ease: "none",
        scrollTrigger: { trigger: wrap, start: "top 90%", end: "top 30%", scrub: 0.5 },
      });
    }

    function setupScenes() {
      if (reduced || !window.gsap || !window.ScrollTrigger) return;
      gsap.registerPlugin(ScrollTrigger);
      // 章节过场卡：进入视口即快速浮现，停留大部分行程，尾段才交棒
      document.querySelectorAll(".divider").forEach(dv => {
        const ch = dv.querySelector(".d-char");
        const hook = dv.querySelector(".d-hook");
        gsap.timeline({ scrollTrigger: { trigger: dv, start: "top 70%", end: "bottom bottom", scrub: 0.6 } })
          .fromTo(ch, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1.02, ease: "none", duration: 0.22 })
          .fromTo(hook, { opacity: 0, y: 30 }, { opacity: 1, y: 0, ease: "none", duration: 0.16 }, 0.1)
          .to(hook, { opacity: 0, y: -22, ease: "none", duration: 0.16 }, 0.84)
          .to(ch, { opacity: 0.15, scale: 1.1, ease: "none", duration: 0.18 }, 0.82);
      });
      // 失灵两章：图表随滚动逐日揭示
      scrubReveal("#nyeCompare");
      scrubReveal("#reedsLine");
    }

    function init() {
      setupLenis();
      setupScenes();
    }
    return { init, reduced, scrollTo };
  })();

  /* ================= 右侧圆点导航 / 移动端目录 / 对比滑块 ================= */
  function initNavExtras() {
    const nav = document.getElementById("dotnav");
    if (nav) {
      const secs = [
        ["hero", "首页"], ["scene", "序章·场景"], ["mapview", "潮涌地图"], ["pulse", "全年脉动"],
        ["nye", "失灵·跨年夜"], ["reeds", "失灵·芦苇荡"], ["diag", "诊断"], ["adapt", "调适与再造"],
        ["success", "成效·渡江节"], ["sandbox", "决策沙盘"], ["ending", "启示"],
      ];
      const btns = secs.map(([id, n]) => {
        const btn = document.createElement("button");
        btn.dataset.n = n;
        btn.setAttribute("aria-label", "跳转到" + n);
        btn.addEventListener("click", () => Motion.scrollTo("#" + id));
        nav.appendChild(btn);
        return [id, btn];
      });
      const io = new IntersectionObserver(entries => {
        entries.forEach(e => {
          if (!e.isIntersecting) return;
          btns.forEach(([id, b]) => b.classList.toggle("on", id === e.target.id));
        });
      }, { rootMargin: "-45% 0px -50% 0px" });
      secs.forEach(([id]) => { const s = document.getElementById(id); if (s) io.observe(s); });
    }
    const menu = document.getElementById("mobileMenu");
    if (menu) {
      document.getElementById("menuBtn").addEventListener("click", () => { menu.hidden = false; });
      document.getElementById("menuClose").addEventListener("click", () => { menu.hidden = true; });
      menu.querySelectorAll("a").forEach(a => a.addEventListener("click", e => {
        e.preventDefault();
        menu.hidden = true;
        Motion.scrollTo(a.getAttribute("href"));
      }));
    }
    const slider = document.getElementById("djSlider");
    if (slider) {
      const set = x => {
        const r = slider.getBoundingClientRect();
        const pos = Math.max(8, Math.min(92, (x - r.left) / r.width * 100));
        slider.style.setProperty("--pos", pos + "%");
      };
      slider.addEventListener("pointerdown", e => {
        e.preventDefault();
        slider.setPointerCapture(e.pointerId);
        set(e.clientX);
        const mv = ev => set(ev.clientX);
        const up = () => {
          slider.removeEventListener("pointermove", mv);
          slider.removeEventListener("pointerup", up);
        };
        slider.addEventListener("pointermove", mv);
        slider.addEventListener("pointerup", up);
      });
    }
  }

  /* ================= Hero 电影化开场 ================= */
  function heroCinematic() {
    const hero = document.getElementById("hero");
    if (!hero) return;
    // 去掉 reveal 系统对 hero 子元素的遮挡（由电影时间轴控制出现）
    hero.querySelectorAll(".reveal").forEach(el => { el.classList.add("in"); el.style.opacity = "0"; });
    // 钟面动画
    const clockH = document.getElementById("clockH");
    const clockM = document.getElementById("clockM");
    // 星空
    const starCv = document.getElementById("heroStars");
    const starCtx = starCv.getContext("2d");
    let stars = [];
    function resizeStars() {
      starCv.width = starCv.clientWidth; starCv.height = starCv.clientHeight;
      stars = Array.from({ length: 120 }, () => ({
        x: Math.random(), y: Math.random() * 0.7,
        r: 0.3 + Math.random() * 1.2, a: 0.15 + Math.random() * 0.5,
        tw: Math.random() * 6.28,
      }));
    }
    resizeStars(); addEventListener("resize", resizeStars);
    (function drawStars(t) {
      if (!document.body.contains(starCv)) return;
      starCtx.clearRect(0, 0, starCv.width, starCv.height);
      for (const s of stars) {
        const a = s.a * (0.5 + 0.5 * Math.sin(t / 1000 + s.tw));
        starCtx.fillStyle = `rgba(180,220,255,${a})`;
        starCtx.beginPath(); starCtx.arc(s.x * starCv.width, s.y * starCv.height, s.r, 0, 6.283); starCtx.fill();
      }
      requestAnimationFrame(drawStars);
    })(0);
    // 钟楼淡入
    setTimeout(() => { document.getElementById("heroBuilding").style.opacity = "1"; }, 500);
    setTimeout(() => { document.querySelector(".hero-crowd").style.opacity = "1"; }, 1200);
    // 钟面走针：11:55 → 12:00
    let clockT = 0;
    const clockDur = 6000; // 6 秒走到 12 点
    (function tickClock() {
      clockT += 50;
      const p = Math.min(1, clockT / clockDur);
      // 分针从 11:55 位置转到 12:00
      const minuteAngle = -30 + p * 30;   // -30° → 0°（指向12）
      const hourAngle = -15 + p * 15;     // 时针微移
      const mRad = minuteAngle * Math.PI / 180;
      const hRad = hourAngle * Math.PI / 180;
      clockM.setAttribute("x2", 100 + 14 * Math.sin(mRad));
      clockM.setAttribute("y2", 95 - 14 * Math.cos(mRad));
      clockH.setAttribute("x2", 100 + 12 * Math.sin(hRad));
      clockH.setAttribute("y2", 95 - 12 * Math.cos(hRad));
      if (p < 1) requestAnimationFrame(tickClock);
    })();
    // 12 点触发：钟面脉冲 + 标题浮现
    setTimeout(() => {
      const face = document.getElementById("clockFace");
      if (face) { face.setAttribute("stroke", "rgba(255,193,7,.8)"); face.setAttribute("stroke-width", "2.5"); }
      // 标题逐字出现
      const title = document.getElementById("heroTitle");
      if (title) {
        const text = title.textContent;
        title.textContent = "";
        [...text].forEach((c, i) => {
          const s = document.createElement("span");
          s.className = "ch" + (c === "，" ? " comma" : "");
          s.textContent = c;
          s.style.animationDelay = (i * 0.09) + "s";
          title.appendChild(s);
        });
        title.style.opacity = "1";
        requestAnimationFrame(() => title.classList.add("ready"));
      }
      // 其他 hero 元素淡入
      ["heroKick", "heroSub2", "heroMeta", "heroNote", "heroCue"].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.style.opacity = "1"; el.style.transition = "opacity 1.5s ease"; }
      });
      const skip = document.getElementById("heroSkip");
      if (skip) { skip.style.opacity = "1"; skip.style.transition = "opacity .5s"; }
      const label = document.getElementById("sceneLabel");
      if (label) { label.style.opacity = "1"; }
    }, 7000);
    // 烟花 + 气球（9s 起）
    setTimeout(() => {
      const cv = document.getElementById("heroFx");
      if (!cv) return;
      const ctx = cv.getContext("2d");
      function resize() { cv.width = cv.clientWidth; cv.height = cv.clientHeight; }
      resize(); addEventListener("resize", resize);
      const W = cv.clientWidth, H = cv.clientHeight;
      // 烟花粒子
      let fireworks = [];
      function launchFirework(x, y, color) {
        for (let i = 0; i < 80; i++) {
          const angle = Math.random() * 6.283;
          const speed = 1.5 + Math.random() * 3.5;
          fireworks.push({
            x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            life: 1, decay: 0.012 + Math.random() * 0.012, color,
          });
        }
      }
      // 初始 3 波
      setTimeout(() => launchFirework(W * 0.3, H * 0.2, [255, 193, 7]), 500);
      setTimeout(() => launchFirework(W * 0.55, H * 0.15, [0, 229, 255]), 1200);
      setTimeout(() => launchFirework(W * 0.42, H * 0.25, [255, 100, 150]), 2000);
      // 气球
      const balloons = Array.from({ length: 7 }, (_, i) => ({
        x: W * (0.2 + Math.random() * 0.55), y: H * 0.85,
        vy: 0.3 + Math.random() * 0.4, sway: Math.random() * 6.28,
        color: ["255,80,80", "255,193,7", "0,229,255", "100,220,100", "255,150,200"][i % 5],
        r: 6 + Math.random() * 5,
      }));
      (function fxLoop(t) {
        ctx.clearRect(0, 0, W, H);
        // 烟花
        for (let i = fireworks.length - 1; i >= 0; i--) {
          const f = fireworks[i];
          f.x += f.vx; f.y += f.vy; f.vy += 0.03; f.vx *= 0.99; f.life -= f.decay;
          if (f.life <= 0) { fireworks.splice(i, 1); continue; }
          ctx.globalAlpha = f.life;
          ctx.fillStyle = `rgba(${f.color[0]},${f.color[1]},${f.color[2]},1)`;
          ctx.beginPath(); ctx.arc(f.x, f.y, 1.5 + f.life * 1.5, 0, 6.283); ctx.fill();
        }
        // 气球
        for (const bl of balloons) {
          bl.y -= bl.vy; bl.sway += 0.01;
          const bx = bl.x + Math.sin(bl.sway) * 15;
          if (bl.y < -30) { bl.y = H * 0.9; }
          ctx.globalAlpha = 0.6;
          ctx.fillStyle = `rgba(${bl.color},.7)`;
          ctx.beginPath(); ctx.ellipse(bx, bl.y, bl.r * 0.8, bl.r, 0, 0, 6.283); ctx.fill();
          ctx.strokeStyle = `rgba(${bl.color},.3)`;
          ctx.beginPath(); ctx.moveTo(bx, bl.y + bl.r); ctx.lineTo(bx, bl.y + bl.r + 14); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        requestAnimationFrame(fxLoop);
      })(0);
    }, 9000);
    // 跳过按钮
    const skip = document.getElementById("heroSkip");
    if (skip) skip.addEventListener("click", () => {
      // 直接触发所有延迟出现
      ["heroKick", "heroSub2", "heroMeta", "heroNote", "heroCue"].forEach(id => {
        const el = document.getElementById(id); if (el) el.style.opacity = "1";
      });
      const title = document.getElementById("heroTitle");
      if (title && !title.classList.contains("ready")) {
        const text = title.textContent;
        title.textContent = "";
        [...text].forEach(c => {
          const s = document.createElement("span");
          s.className = "ch" + (c === "，" ? " comma" : ""); s.textContent = c;
          s.style.animationDelay = "0s"; title.appendChild(s);
        });
        title.style.opacity = "1"; title.classList.add("ready");
      }
      skip.style.display = "none";
    });
  }

  /* ================= 右侧花边导航 ================= */
  function setupSideNav() {
    const nav = document.getElementById("sideNav");
    if (!nav) return;
    const secs = [...nav.querySelectorAll("a")].map(a => {
      const sel = a.getAttribute("href");
      return { a, el: document.querySelector(sel) };
    });
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        secs.forEach(({ a, el }) => a.classList.toggle("on", el === e.target));
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    secs.forEach(({ el }) => el && io.observe(el));
    nav.querySelectorAll("a").forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      const sel = a.getAttribute("href");
      if (window.Motion) Motion.scrollTo(sel); else document.querySelector(sel)?.scrollIntoView({ behavior: "smooth" });
    }));
  }

  document.addEventListener("DOMContentLoaded", () => {
    heroCinematic();
    setupSideNav();
    setupReveal();
    setupCounters();
    setupCharts();
    initSandbox();
    initNavExtras();
    Motion.init();
  });
})();
