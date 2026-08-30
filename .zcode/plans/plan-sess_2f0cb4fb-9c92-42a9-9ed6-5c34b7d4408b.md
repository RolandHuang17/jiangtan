# 过场卡节奏修复 + 三端同步上线

## 1. 修复过场卡节奏（夜/潮/韧/演 四张同步）
- **高度压缩**：`.divider` 240vh → 150vh（移动端 130vh）——滚动行程从 140vh 缩到 50vh
- **提前起播**：ScrollTrigger start `top top` → `top 70%`——过场卡一进视口大字就开始浮现
- **重排时间轴**：大字 0→20% 快速淡入放大；钩子文案 10%→26% 进入、停留到 84%；82%→100% 才交棒淡出
- 效果：往下拖一点字就出现，字在 80% 行程里清晰可见，空白从 ~75vh 压到 ~10vh

## 2. 验证
- node 语法检查 + Playwright 在过场卡行程 20%/60% 截图（20% 处字已清晰可见）

## 3. 三端发布
- **GitHub**：git commit + push（main）
- **Vercel**：GitHub 关联已生效，push 后自动部署，验证 jiangtan.vercel.app 更新
- **腾讯云 CloudBase**：manageHosting 重传 web/ 全部文件（提醒：其默认域名仍有强制下载限制，正式链接还是以 Vercel/EdgeOne 为准）

## 交付物
- 修改 style.css、main.js；三个平台的更新与验证