---
version: 1
slug: "src-app-page"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/en/page.tsx", "src/components/site/home.tsx", "src/lib/home-dict.ts"]
---

# Surface brief — landing（/ 与 /en/）

- **scope**: easywork 落地页（介绍 + 怎么用），Next.js 站点 apps/site
- **mode**: Persuade
- **audience**: 内部研发同事（主）；外部开发者（次，npx 试用）
- **job**: 看完知道 easywork 是什么、值多少 → 照三步接入把 easywork-mcp 接进自己的 agent
- **proof**: 真实任务 OYUZ-2058（4/4 规则命中 0/4→4/4、双仓 MR !146/!1562、e2e 报告、webhook 自动流转）；43 原子工具清单；三步接入命令
- **constraints**: 用户雷区——不营销腔、不玩具感、不 dense；演示面板数据标注合成

## Direction contract

**THESIS:** 品类默认落地页把「管理研发杂活」说成卖点；这页直接给访客读一条真实缺陷任务的一生，管理语言（状态圈、字段栏、时间线、database 表）就是页面本体——Apple 壳负责高级感，Linear/Notion 语言负责可信度。

**OWN-WORLD:** Apple 亮色壳（#fff/#f5f5f7 分节、#1d1d1f 墨、#0071e3→#5e6ad2 渐变标题、hairline、胶囊按钮、SF 系统栈）内嵌 Linear 暗色面板（#08090a/#131316、#4cb782 状态绿、mono id/时间戳）与 Notion 白底 database 表（hairline 行、彩点域标）。去掉内容仍认得出：暗面板+白表格+亮壳三段式。

**STORY:** 访客明白：AI agent 用 43 个原子工具自己编排研发全链路（读完 OYUZ-2058 时间线即信）→ 三步接入（安装/注册/登录）→ 把批量缺陷修复一句自然语言交给它。动作：复制 `npx -y easywork-mcp` / 点「开始接入」。

**FIRST VIEWPORT:** 居中 Apple hero：eyebrow（v1.4 · just shipped 带呼吸绿点）→ 68px 渐变大标题「研发杂活，agent 全链路跑完」→ 一句副文 → 胶囊主按钮「开始接入」+ mono 命令条（复制）→ 平台/宿主 chips。主动作在首屏正中。

**FORM:** seed: none (pinned) — 用户原话：「这几个我都不喜欢，我要苹果风格的高级感，然后用linear和notion中的管理」（2026-12-29，决策页三卡全部否决后钉定；canon 路径，工艺基准 = Apple / Linear / Notion 本身）。

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
