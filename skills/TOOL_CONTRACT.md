# easywork skills 约定（TOOL_CONTRACT）

本目录是 easywork 场景编排的**约定层**：每个场景一个 `<name>/SKILL.md`（[Agent Skills](https://agentskills.io/specification) 开放标准格式，frontmatter `name` / `description` / `metadata.required-tools` + markdown 正文）。

**约定与实现分离**：SKILL.md 只依赖工具名 + 参数/返回语义 + 产物路径，不绑定具体实现。`apps/mcp`（easywork-mcp）是参考实现；任何按本约定提供同名同语义工具的 MCP server 都可复用同一套 skills。

## 分发通道（同一正文，多载体）

- `easywork-mcp`：initialize instructions 只放场景索引（宿主对 instructions 普遍截断，Claude Code 4096 / Grok ~2048 字符）；全文经 `guide_flow(name)` 工具按需获取（tools 是唯一全宿主必达通道）；`orchestration://guide` resource 保留为第二通道。
- `easywork-skills` npm 包：把本目录打包发布，`npx easywork-skills install` 装进各宿主 skills 目录（Claude Code / Codex / Cursor / opencode / `.agents`），获得宿主原生的渐进披露。

## 契约

### 1. 工具集

每个 SKILL.md 的 `metadata.required-tools` 声明该场景依赖的全部工具。实现方必须以同名工具注册进 MCP `tools/list`，且关键入参语义满足下表（工具前缀：`tb_` Teambition、`gl_` GitLab、`figma_` Figma、`dingtalk_` 钉钉、`review_` 门禁、`deploy_` 运维、`e2e_` 管理台上报）：

| 场景              | required-tools 摘要                    | 关键语义                                                                                                                                                                                                                                                                                                                                |
| ----------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| mr-flow           | 评审人选定、MR 创建/讨论、TB 留痕/流转 | MR 标题含全部关联短编号；`tb_add_task_comment` 的 `mentionUserIds` 传 Teambition userId；返回 `web_url`/`iid`/`source_branch`/`assignee.name`                                                                                                                                                                                           |
| commit-gate       | `review_check_report`                  | 只校验入参报告；`stagedFiles` 与 `report` 显式传入；前端项目需 tdd 证据或豁免                                                                                                                                                                                                                                                           |
| batch-defect-fix  | 项目/迭代/任务圈选 + MR + 留痕/回写    | `tb_query_tasks` 接受 TQL（sprintId/sfcId/isDone）+ `onlyMine` + `statuses`（中文流程节点名精确过滤）；返回自带 `tbId` 与 `statusFilter` 报告                                                                                                                                                                                           |
| testplan          | 测试计划回归 + ad-hoc 验证             | `tb_get_testplan_cases` 支持翻页与 module/statuses/executorId/caseIds 过滤；`tb_link_testcase_defect` 未开通原生关联时降级并在返回值标明；评论正文 @ 人必须传 `mentionUserIds`（Teambition userId）才触发钉钉私信；ad-hoc 验证（bug 修复核验）无需 TB 测试计划上下文，报告 `origin=ad-hoc`；执行产物按 `testplan/REPORT_SCHEMA.md` 落盘 |
| figma-route       | 判型/转码/规格/导图                    | `figma_analyze` 返回原型/设计稿判型；`figma_to_code` 返回 IR + 画板拆分                                                                                                                                                                                                                                                                 |
| artifact-download | 附件直链/图片导出                      | 返回 URL 或 base64，落盘由宿主 agent 完成                                                                                                                                                                                                                                                                                               |

### 2. 产物路径（约定内）

- `.yunqudev/reviews/`：commit 门禁 review 报告（JSON，结构同 `review_check_report` 入参 `report`），由 agent 写入、门禁工具读取校验。
- `.yunqudev/figma/<fileKey>/`：节点树缓存（gitignore）。
- `.yunqudev/e2e/<runId>/`：e2e 执行报告（`report.json` schema 见 `skills/testplan/REPORT_SCHEMA.md`，附 `summary.md` 人读摘要与 `attachments/` 证据），由 agent 写入；报告为运行工件不入库，交付经 `tb_add_task_comment` 附件上传；部署 easywork 管理台（`apps/console`）时可经 `e2e_upload_report` 整体入库（env：`EASYWORK_CONSOLE_URL` / `EASYWORK_CONSOLE_TOKEN`），重复上报按 runId 覆盖。

### 3. 可选环境增强（约定外，能力检测式）

以下行为来自部署的服务组件，**不属于工具语义**，SKILL.md 中一律以「部署了 … 时」措辞出现，实现方不得让 agent 隐式依赖：

- `apps/webhook`（状态联动）：按 MR 标题短编号，在 MR 合并后自动流转对应 TB 任务状态；跨仓库聚合门：同短编号的全部关联 MR 合并完毕才流转，未齐时逐次评论等待清单。
- `apps/console`（e2e 证据链管理台）：接收 `e2e_upload_report` 上报的 run 报告与附件（SQLite 存档，visibility 默认 internal，public 才对公网追踪展示开放），未部署时跳过入库不影响本地交付。

### 4. 版本化与弃用

- 工具改名 / 关键参数语义变更 = **破坏性变更**：实现方须保留旧名一个 minor 版本作别名，并同步 bump 本目录（`easywork-skills` 发新版本）；
- CI 契约测试（`apps/mcp/test/skills-conformance.test.ts`）校验 `required-tools` ⊆ `tools/list`、正文中出现的工具名全部真实存在，防止约定与实现静默漂移。第三方实现可复用同款探针（对目标 server 跑 `tools/list` 断言）指向自己的端点。
