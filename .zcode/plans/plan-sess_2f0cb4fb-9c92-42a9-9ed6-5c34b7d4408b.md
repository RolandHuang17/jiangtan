# 首页右侧 fancy 化 + 章节体系梳理 + 圆点导航升级

## 1. 新书法字体（网找素材，免费商用）
- 首选「演示夏行楷」（免费商用，从 wordshub/free-font 等镜像下载），备选 Google Fonts OFL 的 Zhi Mang Xing（笔触更狂放的行草）
- 扩展 `scripts/subset_fonts.py` 下载并子集化为 `hero-brush.woff2`（收录：hero 标题、过场卡 hook 全文、大字），注册 `@font-face "JTBrush"`；来源记入 CREDITS.md
- 现有 Ma Shan Zheng 保留作回退

## 2. Hero 右侧 fancy 化（对照 PPT 参考图：金字书法 + 星光 + 金色花饰）
- **标题去逗号**：「江滩潮涌智防破局」，heroTitle() 改为按 data-br="4" 断成两行，每行一个 `.hl` 容器
- **金色渐变字**：每行 background-clip:text 金色渐变（米白→金→深金）+ 暖金光晕 drop-shadow
- **星光点缀**：标题周围 4-5 颗 ✦ 闪烁粒子（CSS 动画，错峰）
- **金色花饰**：标题下方一条 SVG 金色弧线花饰，入场 stroke 描画动画
- **卡片金饰**：2×2 卡片加金色 L 形角括（::before/::after），hover 强调色从青改金，编号变金
- 字号微调，移动端同步

## 3. 章节体系统一（kicker + 菜单 + 卡片）
页面顺序即章节：序章·场景 → ①潮涌地图 → ②潮汐数据（含两幕失灵）→ ③诊断（含复盘）→ ④调适与再造 → ⑤成效检验 → ⑥决策沙盘 → 尾声·启示
- hero 卡片对调：**01 潮涌地图→#mapview，02 潮汐数据→#pulse**（03/04 不动）
- kicker 文案：pulse「第二章 · 全年脉动」→「第二章 · 潮汐数据」；nye「失灵 · 第一幕」→「第二章 · 失灵 · 跨年夜」；reeds「失灵 · 第二幕」→「第二章 · 失灵 · 芦苇荡」；gap「失灵 · 复盘」→「第三章 · 复盘」；sandbox「决策沙盘 · 仿真推演」→「第六章 · 决策沙盘」
- 移动端抽屉菜单标签同步

## 4. 过场卡字体统一
- `.d-hook` 从宋体改为新书法字体 JTBrush（与大字「韧」同一笔触体系），字号加大、字距收窄，颜色微调亮
- 修复参差感：letter-spacing 6px→3px

## 5. 圆点导航升级（章节气泡 + 丝滑动效）
- 数据结构：12 个条目（补上目前缺失的 #gap）`[id, 章, 板块名]`
- 每个圆点右侧挂标签胶囊：`<b>第二章</b><i>潮汐数据</i>` 玻璃拟态小卡；**当前章节常显**，其余 hover 预览
- 动效：transform+opacity 纯合成器动画，`cubic-bezier(.22,1,.36,1)` 0.45s；再加一枚沿点列**滑行的光标光晕**（absolute 元素 transform translateY 跟随 active），切换如丝般顺滑
- main.js initNavExtras 重写标签生成与光标定位（resize 时重算）

## 6. 验证与交付
- 截图：hero 桌面/移动（新字体加载、金渐变、星光）、过场卡（新 hook 字体）、多个滚动位置的 dotnav 气泡与光标、章节 kicker
- judge 验收 + 沙盘回归测试；提交 push main → Vercel 自动部署（仅 GitHub + Vercel）