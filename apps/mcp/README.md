# easywork-mcp

easywork 研发 MCP server：把 Teambition / GitLab / Figma / 钉钉 / code review / 规范 commit 等研发能力封装为 **24 个原子工具**，通过 stdio 提供给任何支持 MCP 的 AI agent（Claude Code、Cursor、Codex、opencode 等）。

工具零流程耦合——每个工具独立可用，任务流程由 agent 自行编排。

## 工具总览

| 域         | 工具                                                                                                                                                         | 说明                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| teambition | `tb_login` / `tb_get_task` / `tb_download_task_files` / `tb_get_task_comments` / `tb_add_task_comment` / `tb_update_task_status` / `tb_update_defect_reason` | 登录、任务查询、富文本附件下载、评论拉取（可含附件）、发评论、状态流转、缺陷原因回写  |
| gitlab     | `gl_login` / `gl_merge_members` / `gl_create_mr` / `gl_get_mr` / `gl_list_commits` / `gl_mr_threads` / `gl_reply_thread`                                     | 登录、可评审成员、创建/查询 MR、commit 列表、评审讨论拉取与回复                       |
| review     | `review_check_report`                                                                                                                                        | 对 code review 报告做 commit 门禁纯校验（只校验入参，不落盘不执行 git）               |
| commit     | `commit_compose`                                                                                                                                             | 按公司规范组装 commit message 文本（纯组装，不执行 git）                              |
| figma      | `figma_login` / `figma_to_code` / `figma_inspect` / `figma_export_image`                                                                                     | 登录、设计稿确定性转 React 代码（画板自动拆分）、逐节点视觉规格文本、节点渲染图片下载 |
| dingtalk   | `dingtalk_login` / `dingtalk_doc`                                                                                                                            | 登录、钉钉文档导出 Markdown                                                           |
| ops        | `deploy_queryx`                                                                                                                                              | SSH 到指定服务器重建 queryx 服务                                                      |

## 安装与接入

npm 包：`easywork-mcp`（Node ≥20）。MCP 协议只定义传输（stdio / Streamable HTTP），不定义安装；stdio server 的标准形态是**包管理器一次性安装为本地命令、宿主配置直接指向该命令**，`npx` 只是「免安装即跑」的便利层。接入（**`EASYWORK_BROKER_URL` 为唯一必配 env**，见下文「首次使用」）：

### 方式一（推荐）：全局安装 + bin 直启

```bash
npm i -g easywork-mcp   # 一次性联网安装；升级/锁版本用 npm i -g easywork-mcp@<version>
```

优先用各宿主的标准 CLI 注册（`"$(which easywork-mcp)"` 会把绝对路径写进宿主配置，规避 nvm 等版本管理器的 bin 目录不在 GUI 宿主进程 PATH 里的问题）：

**Claude Code**

```bash
claude mcp add easywork-mcp --env EASYWORK_BROKER_URL=http://<broker-host>:3001 -- "$(which easywork-mcp)"
```

**Codex**（写入 `~/.codex/config.toml`）

```bash
codex mcp add easywork-mcp --env EASYWORK_BROKER_URL=http://<broker-host>:3001 -- "$(which easywork-mcp)"
```

**Cursor**（`~/.cursor/mcp.json`）

```json
{
  "mcpServers": {
    "easywork-mcp": {
      "command": "/absolute/path/to/bin/easywork-mcp",
      "env": { "EASYWORK_BROKER_URL": "http://<broker-host>:3001" }
    }
  }
}
```

**opencode**（`opencode.json`）

```json
{
  "mcp": {
    "easywork-mcp": {
      "type": "local",
      "command": ["/absolute/path/to/bin/easywork-mcp"],
      "env": { "EASYWORK_BROKER_URL": "http://<broker-host>:3001" }
    }
  }
}
```

**通用**：任何支持 stdio MCP server 的客户端，command = 本机 `easywork-mcp` bin 绝对路径，env 注入 `EASYWORK_BROKER_URL`。

> 新版提示：启动后后台检查一次 npm registry（带超时、失败静默、绝不阻塞连接），有新版时在 stderr 打印升级命令；每 6 小时至多真实请求一次（状态存 `<easyworkHome>/update-check.json`）。CI 环境或 `EASYWORK_SKIP_UPDATE_CHECK=1` 时跳过。

### 方式二（快速试用）：npx 免安装

```bash
npx -y easywork-mcp     # -y 跳过安装确认，stdio 下缺失会卡住；建议锁版本如 easywork-mcp@0.9.1
```

仅当宿主进程能直连 `registry.npmjs.org` 时可用——npx 每次启动都校验 registry 包元数据，宿主 sandbox / 受限网络下会在 MCP initialize 前退出（报错走 stderr 多数宿主不显示，宿主侧只见 `connection closed: initialize response`；本地 npx 缓存里有包内容也救不了，缺的是元数据）。企业内网 / sandbox 宿主一律用方式一。

### 方式三（remote）：HTTP 传输

适合把 MCP server 部署在共享服务器上、多个宿主 agent 远程接入的场景（Streamable HTTP，端点 `/mcp`）。

**部署**（与 broker 同机）：

```bash
EASYWORK_TRANSPORT=http \
EASYWORK_PUBLIC_URL=http://<host>:3002 \
EASYWORK_BROKER_URL=http://<broker-host>:3001 \
node dist/index.js
```

- `EASYWORK_TRANSPORT=http`：启用 HTTP 传输（缺省 stdio）。
- `EASYWORK_PORT`：监听端口，缺省 3002。
- `EASYWORK_PUBLIC_URL`：浏览器可达的公网/内网地址，用于 login 回调 redirect_uri。
- `EASYWORK_BROKER_URL`：照旧，指向 broker。

**宿主接入**：

```bash
# codex
codex mcp add easywork --url http://<host>:3002/mcp
# claude
claude mcp add --transport http easywork http://<host>:3002/mcp
```

**会话语义**：

- token 仅存当前 HTTP 会话内存，磁盘零凭据；server 重启或会话结束后需重新 login。
- login 为两步式：首次调用返回 `authorizeUrl`，交用户在浏览器打开完成授权；完成后携带返回的 `loginId` 再次调用同一工具确认。stdio 模式仍是单步自动完成。

**编排指南**：宿主 agent 读取 MCP resource `orchestration://guide`（name `agent-orchestration`，text/markdown），获取 MR 流程 / commit 门禁 / Figma 路由等跨工具编排指引（内容同 `docs/agent-orchestration.md`）。

> 注意：以「用户项目根」作为工作目录启动（stdio 宿主默认行为），工具依赖它定位 git 仓库。

## 首次使用

唯一的必配项是 **broker 地址**——配置 MCP server 时通过环境变量 `EASYWORK_BROKER_URL` 注入（指向 oauth broker 服务地址，值见公司内部文档《Teambition/GitLab/Figma/钉钉 oauth 鉴权文档》）。各平台 OAuth 应用 ID / GitLab apiBase 等全部由 broker 下发，**无需任何本地配置文件**。

各平台登录态全局共享于 `~/.easywork/user-token.json`（权限 600、自动刷新，登录一次长期有效）。对应工具返回鉴权失败时，让 agent 调对应 login 工具（会自动向 broker 取授权链接、打开浏览器完成 OAuth、token 自动落盘）：

- Teambition：`tb_login`
- GitLab：`gl_login`
- Figma：`figma_login`
- 钉钉：`dingtalk_login`

存储位置可用 `EASYWORK_HOME` 环境变量覆盖（CI/多环境隔离）。

## commit 门禁

提交前须满足（用 `review_check_report` 校验，工具只校验入参报告）：

1. review 报告已由调用方写入项目 `.yunqudev/reviews/`（对 staged 改动做过 review）
2. `reviewedFiles` 覆盖全部 staged 文件
3. 无未解决的 P0/P1 问题
4. 前端项目需含 TDD 证据（`tdd.applied=true` + evidence）或豁免（`applied=false` + exemptReason）

git 提交（git commit）由调用方执行；message 用 `commit_compose` 组装。

典型编排（agent 自主决策，非强制流程）：`tb_get_task` 拿需求 → 编码 → review 改动 → 报告写入 `.yunqudev/reviews/` → `review_check_report` 校验 → `commit_compose` → `gl_merge_members` 选评审人 → `gl_create_mr` → `gl_mr_threads` / `gl_reply_thread` 处理评审意见 → `tb_update_task_status` / `tb_add_task_comment` 回写。

## Figma 设计稿还原

三个 figma 内容工具配合使用（agent 自主编排）：

- `figma_to_code`：确定性转 React 代码。传入节点是画布（CANVAS/SECTION）或含多个画板时按画板拆分，每个画板独立输出 .tsx + meta；黑盒组件附 childrenSummary（内部文本/子组件/节点总数）供判断是否误收大块内容。
- `figma_inspect`：读取视觉规格——画板清单 + 逐节点文本（相对坐标、尺寸、填充/描边色、圆角、间距、内边距、文字字号/字重/颜色），落盘 `.yunqudev/figma/<fileKey>/<nodeId>.spec.txt`。用于核对样式数值、排查设计稿笔误。
- `figma_export_image`：把节点渲染成图片下载到本地（`.yunqudev/figma/<fileKey>/<nodeId>.png`），直接查看整体布局与页面状态。

节点树缓存按 `fileKey` 共享落盘于项目 `.yunqudev/figma/<fileKey>/`（gitignore），避免重复拉取大文件。

## 开发

本包属于 [easywork](../../README.md) monorepo（pnpm workspace）。

```bash
pnpm install            # 仓库根安装
pnpm build              # esbuild 单产物：dist/index.js（sdk/zod external，其余内联）
pnpm test               # 单测（cli 层 + MCP 层 InMemoryTransport 测试）
pnpm verify             # build + typecheck + test
```

- 工具定义：`src/domains/*.ts`（zod schema + description）
- 工具执行体：`src/cli/scripts/*.ts`（导出核心函数，域工具进程内直接 import 调用）
- 域逻辑库：`packages/{teambition,gitlab,figma,dingtalk}`（workspace 依赖，构建时内联）
