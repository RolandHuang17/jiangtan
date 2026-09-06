/* 潮涌沙盘 · 12·31 夜间客流 compartments 仿真引擎 v3
   15 分钟粒度（28 步）· 6 个决策时刻 · 协调点数预算 + 耦合规则 */
(function (glob) {
  "use strict";

  // 18:00 → 次日 00:45，每 15 分钟一步（t=0..27）
  const TIMES = ["18:00", "18:15", "18:30", "18:45", "19:00", "19:15", "19:30", "19:45",
    "20:00", "20:15", "20:30", "20:45", "21:00", "21:15", "21:30", "21:45",
    "22:00", "22:15", "22:30", "22:45", "23:00", "23:15", "23:30", "23:45",
    "00:00", "00:15", "00:30", "00:45"];
  const RAIN_T = 12;            // 21:00 降雨
  const P0 = 8000;              // 18:00 在园基数

  // 到达曲线（15 分钟粒度，总量 62,700 ≈ 6.3 万）
  const ARR = [700, 700, 1000, 1000, 1400, 1400, 2100, 2100,
    3000, 3000, 4100, 4100, 5100, 5100, 5000, 5000,
    3800, 3800, 2400, 2400, 1300, 1300, 750, 750,
    450, 450, 250, 250];
  // 离园意愿
  const BETA = [0.06, 0.06, 0.07, 0.07, 0.08, 0.08, 0.10, 0.10,
    0.12, 0.12, 0.15, 0.15, 0.22, 0.22, 0.27, 0.27,
    0.33, 0.33, 0.40, 0.40, 0.47, 0.47, 0.55, 0.55,
    0.62, 0.62, 0.68, 0.68];

  // ===== 决策成本（协调点数）=====
  const COST = {
    data:  { ai: 0, sm: 1, wx: 2 },
    res:   { "-25": 0, "0": 1, "25": 2 },
    flow:  { open: 0, loop: 1, core: 1, tier: 2 },
    emerg: { C: 0, B: 1, A: 2 },
    evac:  { none: 0, walk: 1, metro: 2 },
    final: { keep: 0, cast: 1, shuttle: 2 },
  };
  const BUDGET = 6;

  // 数据源 → 应急响应延迟（步，15 分钟粒度）：仅AI 1 小时 / 社媒 30 分钟 / 预警 0
  const DELAY = { ai: 4, sm: 2, wx: 0 };
  // 动线方案 → 到达折减 / 通行能力增益 / 场外候接比例
  const FLOW = { open: 1.0, loop: 0.90, core: 0.72, tier: 0.50 };
  const FLOW_CAP = { open: 1.0, loop: 1.12, core: 1.0, tier: 1.05 };
  const QUEUE = { open: 0, loop: 0.10, core: 0.60, tier: 0.12 };
  // 应急方案 → 降雨出园能力折减
  const RAINF = { A: 0.65, B: 0.80, C: 0.48 };
  // 安保规模 → 基础出园能力
  const CAP = { "-25": 2400, "0": 5000, "25": 6600 };
  // 深夜疏散 → 步行疏散率（自然 0.22 / 引导 0.30 / 地铁加班 0.38）
  const EVAC = { none: 0.22, walk: 0.30, metro: 0.38 };

  function run(dec) {
    // dec = { data, res, flow, emerg, evac, final }
    const delay = DELAY[dec.data];
    const eff = RAIN_T + delay;
    const cap0 = CAP[dec.res];
    const arrF0 = FLOW[dec.flow];
    const capMul = FLOW_CAP[dec.flow];
    let qF = QUEUE[dec.flow];
    const rF0 = RAINF[dec.emerg];
    const evac = EVAC[dec.evac];

    // ---- 耦合规则 ----
    const res25 = dec.res === "25";
    const resm25 = dec.res === "-25";
    const tierF = dec.flow === "tier";
    if (resm25) qF *= 1.3;
    // 单向循环但无人引导：园内对冲，场外候接反增
    if (dec.flow === "loop" && resm25) qF *= 1.35;
    // 地铁临时加班：仅 AI 情报无市级联动依据 → 效果减半
    const metroHalf = dec.evac === "metro" && dec.data === "ai";

    let P = P0, Pn = P0, Q = 0;
    let peakS = 0, peakT = 0, overSteps = 0, diverted = 0, peakP = 0;
    const rows = [];

    for (let t = 0; t < TIMES.length; t++) {
      const raining = t >= RAIN_T;
      const draining = t >= 18;
      const arrF = raining ? arrF0 : 1.0;
      const arr = Math.round(ARR[t] * arrF);
      const div = raining ? Math.round(ARR[t] - arr) : 0;
      diverted += div;
      Q += Math.round(div * qF);
      let C = cap0 * (raining ? capMul : 1.0);
      let beta = BETA[t];
      if (raining) {
        let rf = t >= eff ? rF0 : RAINF.C;
        if (dec.emerg === "B" && res25 && t >= eff) rf = 0.72;
        C *= rf;
        beta *= t === RAIN_T ? 1.8 : (t <= RAIN_T + 4 ? 1.3 : 1.0);
        if (dec.emerg === "A" && t >= eff) {
          beta *= 0.9;
          const boost = (tierF ? 1.5 : 1.4) * (res25 ? 0.8 : 1.0);
          if (t >= 20) C *= boost;
        }
      }
      let dep = Math.min(Math.round(P * beta), Math.round(C));
      if (draining) {
        let ev = evac;
        // 地铁加班：仅 AI 情报 → 效果减半
        if (dec.evac === "metro" && dec.data === "ai") ev = 0.30;
        dep = Math.max(dep, Math.round(P * ev));
      }
      dep = Math.min(dep, P);
      P = P + arr - dep;
      Q = Math.max(0, Q - (draining ? Math.round(div * qF * 0.8) : 0));

      let depN = Math.min(Math.round(Pn * BETA[t]), 6500);
      if (draining) depN = Math.max(depN, Math.round(Pn * 0.22));
      depN = Math.min(depN, Pn);
      Pn = Pn + ARR[t] - depN;

      const S = Math.max(0, P - Pn) + Q;
      if (P > peakP) peakP = P;
      if (S > peakS) { peakS = S; peakT = t; }
      if (S > 8000) overSteps++;
      rows.push({ t, time: TIMES[t], arr, dep, cap: Math.round(C), P, Pn, S, Q });
    }

    // ---- 零点收官（t=24 起）：影响最后 1 小时的清场 ----
    if (dec.final === "shuttle") {
      // 应急接驳专线：深夜残余人流快速清运；若动线已用接驳 → 车辆不足 ×0.7
      const k = tierF ? 0.7 : 1.0;
      for (let t = 24; t < TIMES.length; t++) {
        const r = rows[t];
        const extra = Math.min(r.P, Math.round(r.P * 0.10 * k));
        r.P -= extra;
        r.dep += extra;
        r.S = Math.max(0, r.P - r.Pn) + r.Q;
      }
    } else if (dec.final === "cast") {
      for (let t = 24; t < TIMES.length; t++) {
        rows[t].S = Math.max(0, rows[t].P - rows[t].Pn) + Math.round(rows[t].Q * 0.9);
      }
    }
    for (const r of rows) {
      if (r.S > peakS) { peakS = r.S; peakT = r.t; }
      if (r.S > 8000) overSteps++;
    }
    const last = rows[rows.length - 1];
    return { rows, peakStranding: peakS, peakTime: TIMES[peakT], overSteps,
             diverted, peakP, endP: last.P, endQ: last.Q };
  }

  // 预算合法性
  function costOf(dec) {
    return COST.data[dec.data] + COST.res[dec.res] + COST.flow[dec.flow] +
           COST.emerg[dec.emerg] + COST.evac[dec.evac] + COST.final[dec.final];
  }
  function affordable(dec) { return costOf(dec) <= BUDGET; }

  const GRADES = [
    { max: 2500, g: "S", t: "教科书式处置", cls: "good" },
    { max: 6000, g: "A", t: "有力有效", cls: "ok" },
    { max: 13000, g: "B", t: "总体可控", cls: "warn" },
    { max: 22000, g: "C", t: "较为被动", cls: "bad" },
    { max: Infinity, g: "D", t: "失灵重演", cls: "severe" },
  ];
  function grade(peak) {
    return GRADES.find(x => peak <= x.max);
  }

  const HIST = { peakStranding: 30414, peakTime: "次日 00:05", note: "平台口径 · 真实结局" };

  const api = { run, grade, costOf, affordable, BUDGET, COST, TIMES, ARR, HIST };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  glob.JT_SIM = api;
})(typeof window !== "undefined" ? window : globalThis);
