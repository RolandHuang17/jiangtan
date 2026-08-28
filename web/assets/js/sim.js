/* 潮涌沙盘 · 12·31 夜间客流 compartments 仿真引擎（纯计算，无 DOM） */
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

  // 安保资源 → 基础出园能力（人/步）
  const CAP = { "-25": 2400, "0": 5000, "25": 6600 };
  // 数据源 → 应急响应延迟（步）：仅AI 60 分钟 / +社媒 30 分钟 / +天气预警 0（提前部署）
  const DELAY = { ai: 2, sm: 1, wx: 0 };
  // 限流方案 → 到达折减与场外候接比例（限流不等于消失：核心闸口限流会在闸外排队，分级限流+接驳可疏散大部分）
  const LIMIT = { open: 1.0, core: 0.72, tier: 0.50 };
  const QUEUE = { open: 0, core: 0.60, tier: 0.12 };
  // 应急方案 → 降雨出园能力折减（措施生效后）
  const RAINF = { A: 0.65, B: 0.80, C: 0.48 };

  function run(dec) {
    // dec = { data:'ai|sm|wx', res:'-25|0|25', limit:'open|core|tier', emerg:'A|B|C' }
    const delay = DELAY[dec.data];
    const eff = RAIN_T + delay;            // 应急措施生效时间步
    const cap0 = CAP[dec.res];
    const limF = LIMIT[dec.limit];
    const qF = QUEUE[dec.limit];
    const rF = RAINF[dec.emerg];

    let P = P0, Pn = P0, Q = 0;
    let peakS = 0, peakT = 0, overSteps = 0, diverted = 0, peakP = 0;
    const rows = [];

    for (let t = 0; t < TIMES.length; t++) {
      const raining = t >= RAIN_T;
      const draining = t >= 11;            // 深夜：即便能力不足，人群也会步行疏散
      // —— 主线（玩家决策） ——
      const arrF = raining ? limF : 1.0;
      const arr = Math.round(ARR[t] * arrF);
      const div = raining ? Math.round(ARR[t] - arr) : 0;
      diverted += div;
      Q += Math.round(div * qF);           // 限流产生的场外候接
      let C = cap0;
      let beta = BETA[t];
      if (raining) {
        // 降雨本身拖慢出园（物理）；应急措施自 eff 步起生效
        C *= t >= eff ? rF : RAINF.C;
        beta *= t === RAIN_T ? 1.8 : (t <= RAIN_T + 2 ? 1.3 : 1.0);
        if (dec.emerg === "A" && t >= eff) {
          beta *= 0.9;                       // 广播引导更从容
          if (t >= 10) C *= 1.4;             // 地铁延时，深夜出园提速
        }
      }
      let dep = Math.min(Math.round(P * beta), Math.round(C));
      if (draining) dep = Math.max(dep, Math.round(P * 0.22));
      dep = Math.min(dep, P);
      P = P + arr - dep;
      Q = Math.max(0, Q - (draining ? Math.round(div * qF * 0.8) : 0));  // 深夜场外候接逐步消化

      // —— 参照线（同一到达、标准资源、无降雨） ——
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

  const GRADES = [
    { max: 2500, g: "S", t: "教科书式处置", cls: "good" },
    { max: 9000, g: "A", t: "有力有效", cls: "ok" },
    { max: 17000, g: "B", t: "总体可控", cls: "warn" },
    { max: 28000, g: "C", t: "较为被动", cls: "bad" },
    { max: Infinity, g: "D", t: "失灵重演", cls: "severe" },
  ];
  function grade(peak) {
    return GRADES.find(x => peak <= x.max);
  }

  const HIST = { peakStranding: 30414, peakTime: "次日 00:05", note: "平台口径 · 真实结局" };

  const api = { run, grade, TIMES, ARR, HIST };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  glob.JT_SIM = api;
})(typeof window !== "undefined" ? window : globalThis);
