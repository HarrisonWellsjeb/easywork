# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Next.js 15（App Router）+ React 19 + Tailwind v4 + shadcn/ui @ `apps/site`。2026-12-30 由 Astro 迁移：用户要求统一 React 技术栈并采用成熟组件库（shadcn/ui，new-york 风源码组件）；营销页/文档/管理台三态同栈。管理台 API 走 next rewrites 同源代理（`/console/:path*` → EASYWORK_CONSOLE_URL，默认本机 3100），跨源 CORS 由代理消除。双主题 next-themes（跟随系统 + 手动，storageKey 'theme'）。中英双语路由（/ 默认 / /en 平行页面）。三页均已上线：落地页、文档 `/docs`、e2e 管理台 `/e2e`（数据面 apps/console）。

## Users

- **主用户（本次落地页）**：公司内部研发同事。场景：日常用 AI 编码工具（Claude Code / Codex / Cursor / opencode）写代码，被 Teambition 领任务、改状态、发 MR、找评审人、留痕、缺陷批量修复这些周边杂活打断。要完成的 job：看完落地页知道 easywork 是什么、值多少，照文档把 easywork-mcp 接进自己的 agent 开工。
- **次要受众**：外部开发者——`easywork-mcp` / `easywork-skills` 是公开 npm 包，`npx -y easywork-mcp` 可试用。

## Product Purpose

easywork 把 Teambition / GitLab / Figma / 钉钉 / code review / 规范 commit / e2e 证据链上报等研发能力封装为 44 个原子 MCP 工具（43 域工具 + `guide_flow`），以 stdio 提供给任何支持 MCP 的 AI agent；跨工具场景流程（批量缺陷修复、测试计划联动、Figma 转码、commit 门禁等）以 skills 约定（仓库根 `skills/`）统一下发，由 agent 自主编排。成功 = 研发同事用一句自然语言让 agent 完成原本要手动切八个页面的研发协作动作。**对外话术（2026-12-29 用户钉定）：不再说「研发杂活」——能力已覆盖研发协作全链路（任务 / MR / 评审 / 门禁 / 测试 / e2e 追踪），统一口径「研发协作，agent 全链路跑完」**。

## Positioning

- **零流程耦合的原子工具 + 独立的场景编排约定**：每个工具独立可用，流程不写死在工具里；编排正文以 Agent Skills 开放标准维护，与实现分离，任何按约定提供同名工具的 server 都能复用；契约测试兜底工具改名。
- **一次接入全平台**：Teambition/GitLab/Figma/钉钉 OAuth 免登，唯一必配项 `EASYWORK_BROKER_URL`，用户零本地配置文件。
- **闭环不止于代码合并**：MR 合并后 webhook 按标题短编号自动流转 Teambition 任务；批量缺陷修复一句自然语言起步，agent 按改动面分组、多 worktree 并行、逐任务留痕；e2e 证据链经 `apps/console` 入库并在 site `/e2e/` 公开展示（public run）。

## Operating Context

- AI 编码宿主：Claude Code、Codex、Cursor、opencode（stdio MCP）。
- 公司内网 GitLab + Teambition；oauth broker（`apps/teambition-oauth-server`）独立部署下发各平台应用配置；webhook（`apps/webhook`）服务化部署。
- commit 门禁：review 报告写入项目 `.yunqudev/reviews/`，husky + commit-msg lint 兜底（`<emoji> <type>: <ticket> <subject>`）。

## Capabilities and Constraints

- 44 原子工具：teambition 22 / gitlab 9 / review 1 / figma 5 / dingtalk 2 / ops 1 / e2e 1（e2e_upload_report 上报证据链）/ guide 1（guide_flow 下发场景编排全文）。
- Node ≥20，全包 ESM；发布走 GitHub Actions tag 触发（npm trusted publishing）。
- **e2e 追踪展示已上线（2026-12-29，zh/en 双语）**：链路 = agent 本地跑 e2e → `e2e_upload_report` 上报 `apps/console`（SQLite 入库，visibility 默认 internal）→ site `/e2e/`（en `/en/e2e/`）页 islands 拉读 API。**当前按用户决定先不开公网**：console 保持 `E2E_PUBLIC_READ=false` 纯内网部署，站点 `/e2e/` 对公网访客显示「未连接」空态；公网开放是部署开关（`E2E_PUBLIC_READ=true` + `E2E_CORS_ORIGINS=<site域名>`），非代码改动。开放前任何文案不得把内部（internal）数据表述为公网可见。
- 宿主 sandbox / 受限网络下 npx 不可用，必须本地安装（文档页要讲清这个坑）。

## Brand Commitments

- 名称：easywork / easywork-mcp / easywork-skills（npm 包名不得变形）。
- 语气：工程化、证据说话、克制。用户明确三个雷区：**不营销腔**（大空话/假数据/滚动堆料）、**不玩具感**（游戏化/插画冲淡工程可信度）、**不文档腔**（全是字没有第一眼论点）。
- 演示数据一律标注合成；真实数字只来自 Evidence on Hand。
- **视觉方向（用户 2026-12-29 钉定，压过 roll 指派）**：Apple 式高级感（克制留白、大字阶、hairline、subtle 渐变）+ Linear / Notion 的管理语言（状态圈、issue 视图、干净 database 表格、mono 细节）。工艺基准就是这三家产品本身；决策页三张卡（发布志/工单时间线/类目标准原样）全部否决。

## Evidence on Hand

- **Teambition 任务 OYUZ-2058**（uniqueId 2058，projectId 6a4dc311389ccdef3cc7baac，12 条评论）：agent 完成的真实缺陷修复全链路——真机 PolarDB-X 5.4.22 定位根因（`EXPLAIN` 返回缺 `type`/`Extra` 列）→ 改用 `EXPLAIN EXECUTE` → **4 条规则全部命中（修复前 0/4）**、MySQL 8.4.3 对照一致、无误报 → 跨仓库双 MR（parsers !146 + queryx !1562，分支 `fix-6.1.0-OYUZ-2058-explain`）→ e2e 报告（report.html 含截图/录屏/EXPLAIN 原文）→ 评审合并 → webhook 自动流转任务。评论内含完整验证表格与 e2e 资产，可作落地页核心叙事素材。
- 仓库 README（根 + apps/mcp）：43 工具清单、四宿主接入命令、场景编排说明——文档页骨架来源。
- 无对外客户案例、无用户数、无性能压测数据——不得虚构。

## Product Principles

1. **证据优先**：给验证表格和可复现报告，不给形容词。
2. **agent 编排，工具零耦合**：流程由 agent 决策，产品只提供原子能力与约定。
3. **约定与实现分离**：skills 约定是唯一编排正文章源，契约测试兜底。
4. **零配置接入**：唯一必配 broker 地址，登录态全局共享自动刷新。
