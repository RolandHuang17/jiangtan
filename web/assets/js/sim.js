/* 潮涌沙盘 · 12·31 夜间客流 compartments 仿真引擎 v2
   新增：协调点数预算制 + 跨决策耦合规则（预算 = 跨部门协同的稀缺性） */
(function (glob) {
  "use strict";

  // 18:00 → 次日 00:30，每 30 分钟一步（t=0..13）
  const TIMES = ["18:00", "18:30", "19:00", "19:30", "20:00", "20:30",
    "21:00", "21:30", "22:00", "22:30", "23:00", "23:30", "00:00", "00:30"];
  const RAIN_T = 6;             // 21:00 降雨
  const P0 = 8000;              // 18:00 在园基数

  // 真实到达曲线（当晚实际，全决策共享；总量 6.57 万人）
  const ARR = [1400, 2000, 2800, 4200, 6000, 8200, 10200, 10000, 7600, 4800, 2600, 1500, 900, 500];
  // 离园意愿（在园人数中每步想离开的比例）
  const BETA = [0.10, 0.10, 0.12, 0.15, 0.18, 0.22, 0.30, 0.38, 0.46, 0.54, 0.62, 0.70, 0.75, 0.75];

  // ===== 决策成本（协调点数）：跨部门协同是稀缺资源 =====
  const COST = {
    data:  { ai: 0, sm: 1, wx: 2 },          // 情报接入需要跨部门协调
    res:   { "-25": 0, "0": 1, "25": 2 },     // 安保规模占编制
    limit: { open: 0, core: 1, tier: 2 },     // 限流方案要公安牵头
    emerg: { C: 0, B: 1, A: 2 },              // 全城联动级别最高
  };
  const BUDGET = 5;

  // 数据源 → 应急响应延迟（步）
  const DELAY = { ai: 2, sm: 1, wx: 0 };
  // 限流方案 → 到达折减 / 场外候接比例
  const LIMIT = { open: 1.0, core: 0.72, tier: 0.50 };
  const QUEUE = { open: 0, core: 0.60, tier: 0.12 };
  // 应急方案 → 降雨出园能力折减
  const RAINF = { A: 0.65, B: 0.80, C: 0.48 };
  // 安保规模 → 基础出园能力
  const CAP = { "-25": 2400, "0": 5000, "25": 6600 };

  function run(dec) {
    // dec = { data, res, limit, emerg }
    const delay = DELAY[dec.data];
    const eff = RAIN_T + delay;
    const cap0 = CAP[dec.res];
    const limF = LIMIT[dec.limit];
    let qF = QUEUE[dec.limit];
    const rF0 = RAINF[dec.emerg];

    // ---- 耦合规则（每条都对应案例中可解释的机制）----
    const res25 = dec.res === "25";
    const resm25 = dec.res === "-25";
    const tierA = dec.limit === "tier";
    // ② 安保削减 25%：闸外秩序更难维持
    if (resm25) qF *= 1.3;

    let P = P0, Pn = P0, Q = 0;
    let peakS = 0, peakT = 0, overSteps = 0, diverted = 0, peakP = 0;
    const rows = [];

    for (let t = 0; t < TIMES.length; t++) {
      const raining = t >= RAIN_T;
      const draining = t >= 11;
      const arrF = raining ? limF : 1.0;
      const arr = Math.round(ARR[t] * arrF);
      const div = raining ? Math.round(ARR[t] - arr) : 0;
      diverted += div;
      Q += Math.round(div * qF);
      let C = cap0;
      let beta = BETA[t];
      if (raining) {
        let rf = t >= eff ? rF0 : RAINF.C;
        // ① 安保上浮 25%：力量已全投现场，加开通道的增益打折
        if (dec.emerg === "B" && res25 && t >= eff) rf = 0.72;
        C *= rf;
        beta *= t === RAIN_T ? 1.8 : (t <= RAIN_T + 2 ? 1.3 : 1.0);
        if (dec.emerg === "A" && t >= eff) {
          beta *= 0.9;
          // 分级限流＋地铁延时：协同增益（安保上浮时预备队被占，增益减弱）
          const boost = (tierA ? 1.5 : 1.4) * (res25 ? 0.8 : 1.0);
          if (t >= 10) C *= boost;
        }
      }
      let dep = Math.min(Math.round(P * beta), Math.round(C));
      if (draining) dep = Math.max(dep, Math.round(P * 0.22));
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
    return { rows, peakStranding: peakS, peakTime: TIMES[peakT], overSteps,
             diverted, peakP, endP: rows[rows.length - 1].P, endQ: rows[rows.length - 1].Q };
  }

  // 预算合法性
  function costOf(dec) {
    return COST.data[dec.data] + COST.res[dec.res] + COST.limit[dec.limit] + COST.emerg[dec.emerg];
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
