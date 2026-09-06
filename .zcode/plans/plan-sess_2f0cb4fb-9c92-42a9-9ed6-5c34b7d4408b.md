# 章节编号重排 + 三端推送

## 章节变更（第三章合并"调适与再造"+"成效检验"，沙盘升为第四章）
| 位置 | 现在 | 改为 |
|---|---|---|
| index.html:348 kicker | 第四章 · 调适与再造 | 第三章 · 调适与再造 |
| index.html:372 kicker | 第五章 · 成效检验 | 第三章 · 成效检验 |
| index.html:420 kicker | 第六章 · 决策沙盘 | 第四章 · 决策沙盘 |
| index.html:23 移动菜单 | 同上三处 | 同步改 |
| main.js:2067-2069 圆点目录 | 同上三处 | 同步改 |

- 注：按你写的"调试与再造"理解为笔误，沿用全站统一的"调适与再造"（og 标签/hero 卡/正文均为"调适"）；如确实要"调试"再说一声

## 三端推送
1. **GitHub + Vercel**：commit → push main → Vercel 自动部署
2. **EdgeOne**：连着 GitHub 仓库，push 后自动同步，无需单独操作
3. **腾讯云 CloudBase**：
   - `manageHosting` 重新上传 web/ 覆盖静态托管
   - 同步 `cloudfunctions/jiangtan-web/`（重拷 web/ 内容）并 `updateFunctionCode`（函数副本也含页面，需一起更）
4. **验证**：三个平台 grep「第三章 · 成效检验」「第四章 · 决策沙盘」确认生效