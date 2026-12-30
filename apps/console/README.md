# @easywork/console

easywork 研发管理台服务端。功能域按路由隔离平铺（`/api/e2e/*` 现役，未来 `/api/trace/*` 等平级扩展），当前第一个功能域：**e2e 证据链入库**——各项目 agent 本地上报 run 报告与附件，SQLite 存档，为 site 公网 e2e 追踪展示提供数据面。

## 功能

- `POST /api/e2e/runs`：上报 `report.json`（schema 见 `skills/testplan/REPORT_SCHEMA.md` v1），核心契约校验通过才入库（任何一条 result 坏则整份拒绝）
- **按 runId 幂等 upsert**：重复上报覆盖摘要与逐用例展开行；先传附件后补报告也顺
- **visibility 门禁**：run 级 `internal`（默认）/`public`，为公网展示做数据隔离——匿名读只见 public
- `POST /api/e2e/runs/:runId/attachments`：multipart 上传证据（截图/视频/日志），流式落盘 `data/attachments/<runId>/`，账目入 SQLite
- SQLite（`node:sqlite` 内置模块，Node ≥24）：runs 摘要 + 原 report 全文、results 逐用例展开行（caseId 索引，承载跨 run 聚合）、attachments 账目

## 配置（纯 env）

| 变量                    | 默认         | 说明                                                                                                                     |
| ----------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `PORT`                  | 3100         | 监听端口                                                                                                                 |
| `E2E_UPLOAD_TOKEN`      | —            | 上报鉴权 Bearer token；未配置时上报端点 503 禁用（读端不受影响，token 可随时撤销）                                       |
| `E2E_DATA_DIR`          | `<app>/data` | 数据目录（console.db + attachments/）                                                                                    |
| `E2E_PUBLIC_READ`       | false        | true 时开放匿名读（只放行 visibility=public）；**默认 false = 纯内网部署，读接口一律要 token**。当前部署决策：先不开公网 |
| `E2E_CORS_ORIGINS`      | 空           | 逗号分隔允许来源（site 域名），空 = 不输出 CORS 头（M3 接入 site 时配置）                                                |
| `E2E_MAX_ATTACHMENT_MB` | 200          | 单附件大小上限                                                                                                           |

## 上报协议

```bash
# 1. 上报 run 报告（visibility 可省略，默认 internal；重复上报 = 覆盖修正）
curl -X POST 'https://<host>/api/e2e/runs?visibility=public' \
  -H "Authorization: Bearer $E2E_UPLOAD_TOKEN" \
  -H 'Content-Type: application/json' \
  --data-binary @.yunqudev/e2e/20261228-143025-a1b2/report.json

# 2. 上传附件：multipart 文件 part 的 name = attachments/ 下相对路径（支持多文件；
#    filename 是来源本地名，服务端忽略。子目录路径经 filename 传不进去——busboy 会 basename 化）
cd .yunqudev/e2e/20261228-143025-a1b2
curl -X POST 'https://<host>/api/e2e/runs/20261228-143025-a1b2/attachments' \
  -H "Authorization: Bearer $E2E_UPLOAD_TOKEN" \
  -F 'attachments/checkout-total.png=@screenshots/checkout-total.png' \
  -F 'attachments/oversell.webm=@videos/oversell.webm'
```

读 API（M3，配合 `E2E_PUBLIC_READ=true`）：runs 列表 / run 详情 / caseId 跨 run 聚合 / 附件静态服务。

## 部署（Docker）

> 与 webhook 同型：esbuild 单文件 bundle + 挂载 `data/` 卷，服务器只需 Docker。

```bash
# 开发机一键部署（构建 + 上传 + 远程启动）
pnpm --filter @easywork/console deploy -- <server>

# 强制重新构建镜像
bash apps/console/deploy/deploy.sh <server> --build
```

首次部署脚本会提示写 `.env`（`E2E_UPLOAD_TOKEN=<随机串>`），配好再执行一次即启动。

```bash
# 服务器运维（部署目录 ~/easywork-console）
docker compose logs -f
docker compose restart
```

## 本地开发

```bash
pnpm install
pnpm --filter @easywork/console dev    # tsx watch 热重载（本地 Node ≥24，node:sqlite）
pnpm --filter @easywork/console test
E2E_UPLOAD_TOKEN=dev pnpm --filter @easywork/console start
```
