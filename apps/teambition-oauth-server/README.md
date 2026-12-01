# teambition-oauth-server

Teambition + GitLab OAuth token 兑换/刷新服务（无状态）。持有 APP_SECRET 等机密，plugin（yunqudev）通过本服务完成 OAuth 免登，无需接触机密。

## 端点

| 方法 | 路径                    | 入参                          | 出参                                     |
| ---- | ----------------------- | ----------------------------- | ---------------------------------------- |
| POST | /auth/exchange          | `{code}`                      | `{userId}`                               |
| GET  | /auth/appToken          | -                             | `{appToken, expire}`                     |
| POST | /auth/gitlab/exchange   | `{code, redirectUri}`         | `{accessToken, refreshToken, expiresIn}` |
| POST | /auth/gitlab/refresh    | `{refreshToken, redirectUri}` | `{accessToken, expiresIn}`               |
| POST | /auth/figma/exchange    | `{code, redirectUri}`         | `{accessToken, refreshToken, expiresIn}` |
| POST | /auth/figma/refresh     | `{refreshToken, redirectUri}` | `{accessToken, expiresIn}`               |
| POST | /auth/dingtalk/exchange | `{authCode, redirectUri}`     | `{accessToken, refreshToken, expiresIn}` |
| POST | /auth/dingtalk/refresh  | `{refreshToken, redirectUri}` | `{accessToken, expiresIn}`               |
| GET  | /healthz                | -                             | `{status:"ok"}`                          |

## 部署

```sh
# 构建
pnpm --filter @easywork/teambition-oauth-server build

# Docker
export TB_APP_ID=xxx
export TB_APP_SECRET=xxx
export GITLAB_APP_ID=xxx
export GITLAB_APP_SECRET=xxx
export FIGMA_APP_ID=xxx
export FIGMA_APP_SECRET=xxx
export DINGTALK_APP_KEY=xxx
export DINGTALK_APP_SECRET=xxx
docker compose up -d
```

环境变量：

- **Teambition**：`TB_APP_ID`（必填）、`TB_APP_SECRET`（必填）、`TB_API_BASE`（默认 `https://open.teambition.com/api`）
- **GitLab**：`GITLAB_APP_ID`、`GITLAB_APP_SECRET`（两者都要填才启用 GitLab OAuth）、`GITLAB_API_BASE`（默认 `http://10.0.0.110`）
- **Figma**：`FIGMA_APP_ID`、`FIGMA_APP_SECRET`（两者都要填才启用 Figma OAuth）
- **钉钉**：`DINGTALK_APP_KEY`、`DINGTALK_APP_SECRET`（两者都要填才启用钉钉 OAuth）
- **服务**：`PORT`（默认 3001）

## 开发

- `pnpm test` — 跑 `test/*.test.ts`。
- `pnpm typecheck` — tsc 类型检查。
- `pnpm build` — esbuild 打包到 `dist/`。
