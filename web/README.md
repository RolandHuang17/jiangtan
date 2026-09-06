# 江滩潮涌，智防破局 · 交互式数据叙事网页

公共管理案例大赛「案例创新奖」参赛作品（交互网页/程序形式）。
基于武汉市江滩办 104 份真实客流监测报表（2024.12–2026.07），以
「失灵 → 诊断 → 调适 → 成效」的叙事主线呈现汉口江滩人流智治路径。
两大交互重头戏：

- **潮涌地图**：OSM 真实地理数据 + MapLibre 深色风格，1,500+ 栋建筑 3D 挤出
  （俯视隐匿、倾斜显现）、江面流向粒子、园区呼吸光晕、热点涟漪、
  91 日时间播放器（含潮位迷你曲线）、事件快跳飞行定位、3D 倾斜视角、
  门级 91 日曲线详情面板。
- **指挥室之夜（决策沙盘）**：compartments 客流仿真引擎驱动的分步推演。
  玩家扮演 2024·12·31 值班指挥长，依次做出数据源、安保资源、闸口限流、
  雨情应急、深夜疏散、零点收官六次决策（协调点数预算制，15 分钟一个时间步、
  共 28 步），观看在园/滞留实时演化，结算给出 S–D 评级并与历史真实结局
  （滞留 30,414 人）对比。引擎参数经校准：历史选择组合推演结果 ≈2.8 万（D 级失灵重演）。
- **动效体系**：GSAP + ScrollTrigger + Lenis（均本地化）驱动平滑滚动、
  章节过场卡（书法大字 scrub 动画）、失灵两章滚动驱动图表逐日揭示；
  庞门正道粗书体（免费商用，主标题/过场卡）、马善政书法体与思源宋体经子集化后本地加载。

## 本地运行

纯静态站点，无需构建。推荐起一个本地服务：

```bash
cd web
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000
```

也可以直接双击 `index.html` 打开（数据以 `assets/data/data.js` 全局变量内嵌，无跨域请求）。

## 更新数据

原始报表在 `江滩办数据/` 下。若有新增，重跑清洗脚本即可：

```bash
pip3 install openpyxl
python3 scripts/prepare_data.py
```

脚本会把 104 份 xlsx 解析为 `web/assets/data/` 下的 JSON 与 `data.js`。地图几何更新：

```bash
python3 scripts/prepare_geo.py   # 从 Overpass 拉取 OSM 数据并烘焙 geo/（含缓存）
```

## 目录结构

```
web/
  index.html              # 单页站点（12 个章节，含潮涌地图与指挥室之夜沙盘）
  assets/css/style.css    # 混合主题（叙事章节浅色 / 失灵与沙盘章节深色）
  assets/js/main.js       # 图表、滚动叙事、潮涌地图（粒子/涟漪/3D）、沙盘推演逻辑
  assets/js/sim.js        # 12·31 夜间客流 compartments 仿真引擎（纯计算，可 node 单测）
  assets/vendor/echarts.min.js   # ECharts 5 本地化（离线可演示）
  assets/vendor/maplibre-gl.*    # MapLibre GL 本地化（潮涌地图，无瓦片依赖）
  assets/vendor/gsap*.js, lenis  # GSAP/ScrollTrigger/Lenis 本地化（滚动动效）
  assets/fonts/*.woff2    # 书法体/思源宋体子集（按页面用字裁剪，可离线）
  assets/data/data.js     # 清洗后的客流数据集（prepare_data.py 生成）
  assets/data/geo/        # OSM 真实地理数据（prepare_geo.py 生成：园区/长江/门/道路/地标/建筑/绿地/POI）
  assets/img/*.png        # 江滩办平台「滞留统计」截图证据
scripts/prepare_data.py   # 客流数据清洗脚本（可复跑）
scripts/prepare_geo.py    # OSM 地理数据烘焙脚本（可复跑，带 Overpass 缓存）
scripts/subset_fonts.py   # 字体子集化脚本（字体源需先手动下载，见脚本头部说明）
```

## 部署到 Vercel

零配置静态部署，二选一：

1. **网页导入**：仓库推到 GitHub 后在 vercel.com 新建项目，Root Directory 设为 `web`（或把 `web/` 内容放仓库根目录），框架预设选 Other，无需构建命令。
2. **CLI**：`npm i -g vercel && vercel web --prod`

## 数据口径备注

- 「普通日均值 3.87 万」基于 2025 年 25 个随机监测日，已剔除清明（4.4）、五一（5.3）两个假日样本。
- 平台截图的累计进出数约为表内数据的 2 倍（统计口径差异）；总量对比统一用表内口径，滞留数字仅有截图口径，页面图注已分别标明。
- 12.12 与 12.11 两份日报表内容重复；江汉门 2025 年 3–4 月多个监测日为 0（疑似闸口改造关闭）。详见页面尾部「数据来源与口径说明」。
