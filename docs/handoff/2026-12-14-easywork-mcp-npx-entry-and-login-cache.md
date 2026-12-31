# 交接：easywork-mcp 安装与登录态两个 bug（2026-12-14）

> 来源：在 web-ui 项目（OYUZ-1542）接入 easywork-mcp@0.2.0 时发现。下文行号基于 `main` @ `270fb42`（与 npm 上 0.2.0 一致）。
> 状态：**未修复**，本文档只记录问题、根因、修复方案与验证方法。

## 总览

| #   | 现象                                                                              | 根因位置                                              | 影响                                             |
| --- | --------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| 1   | 按 README `npx easywork-mcp` 接入后宿主报 `Failed to connect / CONNECTION_CLOSED` | `apps/mcp/src/index.ts:51` 入口判断未解析软链         | 所有用户按 README 安装都起不来                   |
| 2   | `gl_login` 返回 `ok`，随后 `gl_*` 仍报「未配置 GitLab API 地址」                  | `packages/*/src/config.ts` 模块级缓存，login 后未失效 | 首次登录 / 重新登录后必须重启 MCP 进程           |
| 3   | README 示例缺 `-y`                                                                | `apps/mcp/README.md`、根 `README.md`                  | 本机无 npx 缓存时 npx 等待交互确认，stdio 下卡死 |

---

## Bug 1：经 npx / bin 软链启动时 `main()` 不执行

### 根因

```ts
// apps/mcp/src/index.ts:50-52
// 仅作为可执行入口时启动（被测试 import 时不连 stdio）
const isEntry = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isEntry) await main()
```

- 经 `npx easywork-mcp` 或全局 bin 启动时，`process.argv[1]` 是软链 `node_modules/.bin/easywork-mcp`；
- `import.meta.url` 是真实文件 `.../node_modules/easywork-mcp/dist/index.js`；
- `resolve()` 不解析软链，两者不等 → `isEntry` 为 false → 进程不连 stdio 直接退出。
- 只有 `node /abs/path/dist/index.js` 直接跑真实文件才能启动。

复现：

```bash
# 无输出、立即退出
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"t","version":"1"}}}' | npx -y easywork-mcp@0.2.0
# 正常返回 initialize 结果
echo '...同上...' | node "$(npm root -g)/easywork-mcp/dist/index.js"
```

### 修复方案

**方案 A（推荐，改动最小）**：比较前用 `realpathSync` 把两侧都解析成真实路径。

```ts
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** 判断当前模块是否作为可执行入口运行（兼容 npx / 全局 bin 软链） */
const isEntry = ((): boolean => {
  if (!process.argv[1]) return false
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
})()
if (isEntry) await main()
```

**方案 B（更彻底）**：入口与库拆开，不再需要入口判断。

- 新增 `src/bin.ts`：`import { main } from './index'` + `await main()`（`main` 需导出）；
- `index.ts` 只导出 `createMcpServer` / `main`，删掉 `isEntry`；
- esbuild 增加 `bin.ts` 入口产出 `dist/bin.js`（保留 shebang），`package.json` 的 `bin` 指向 `dist/bin.js`；
- 测试继续 import `index.ts`，不受影响。

### 验证

1. `pnpm --filter easywork-mcp build` 后在临时目录 `npm pack` + `npm i -g ./easywork-mcp-*.tgz`；
2. `npx -y easywork-mcp` / 全局 `easywork-mcp` 均能对 `initialize` 返回结果；
3. `claude mcp add easywork-mcp -- npx -y easywork-mcp` 后 `claude mcp get easywork-mcp` 显示 `✔ Connected`；
4. 建议在 `apps/mcp/test/mcp.test.ts` 补一条用例：建一个指向 `dist/index.js` 的软链，用 `spawn(node, [软链])` 发 `initialize`，断言有响应。

---

## Bug 2：登录写盘后，同进程内的配置缓存不失效

### 根因

四个 package 的 `config.ts` 都把凭证缓存在模块级变量里，进程内首次读取后不再重读：

```ts
// packages/gitlab/src/config.ts:47-51（figma / teambition / dingtalk 同型）
let cached: Record<string, unknown> | null | undefined
function secrets(): Record<string, unknown> {
  if (cached === undefined) cached = readRaw()
  return cached ?? {}
}
```

各包其实已有重置函数，但注释写明「测试间隔离用」，**login 脚本写盘后都没有调用**：

| 包         | 重置函数                                 | 对应 login 写盘位置                                                                 |
| ---------- | ---------------------------------------- | ----------------------------------------------------------------------------------- |
| gitlab     | `resetSecretsCache()`（`config.ts:136`） | `apps/mcp/src/cli/scripts/login-gitlab.ts:110`                                      |
| figma      | `resetSecretsCache()`（`config.ts:78`）  | `apps/mcp/src/cli/scripts/login-figma.ts:115`                                       |
| teambition | `resetSecretsCache()`（`config.ts:52`）  | `packages/teambition/src/userToken.ts:37` / `apps/mcp/src/cli/scripts/login.ts:117` |
| dingtalk   | `resetCache()`（`config.ts:120`）        | `apps/mcp/src/cli/scripts/login-dingtalk.ts:132`                                    |

实测：进程启动时 `~/.easywork/user-token.json` 里没有 `gitlab` 段 → 缓存为空；`gl_login` 成功写入 `gitlab.{accessToken, apiBase, ...}` → `gl_merge_members` 仍读旧缓存，抛「未配置 GitLab API 地址」。重启 MCP 进程后才恢复。

### 修复方案

**方案 A（推荐）**：每个 login 在 `writeUserTokenFile(...)` 之后调用对应包的重置函数；同时把重置函数注释从「测试间隔离用」改为「登录态变更后使缓存失效」。

```ts
// login-gitlab.ts
writeUserTokenFile(existing)
resetSecretsCache() // from '@easywork/gitlab'
```

**方案 B（更稳）**：缓存带上文件 mtime，读取前 `statSync(tokenFile).mtimeMs` 比对，变了就重读。这样用户手动改 token 文件、或另一个 MCP 进程（多个宿主/会话共享同一 token 文件）刷新了 token 也能立即生效。可以在 `@easywork/shared` 的 `readUserTokenFile` 层统一做，四个包复用。

> 注意：config.ts 内部 refresh 成功后会 `cached = updated`（如 gitlab `config.ts:122`），方案 B 要保证刷新写盘后 mtime 变化不会导致多读一次以外的副作用。

### 验证

1. 删掉 `~/.easywork/user-token.json` 的 `gitlab` 段，启动 MCP；
2. 调 `gl_merge_members` → 报未登录（符合预期）；
3. 调 `gl_login` 完成授权；
4. **不重启**，再调 `gl_merge_members` → 应正常返回成员列表；
5. figma / teambition / dingtalk 同样走一遍。

---

## 问题 3：README 安装示例与业界惯例对齐

业界 stdio MCP server 的标准接入方式就是 `npx -y <包名>`（官方 MCP servers 与各宿主文档均如此），本项目方向正确，但需修正：

- **加 `-y`**：本机无 npx 缓存时 npx 会提示 `Ok to proceed? (y)`，stdio 下无人应答会卡住。需改的位置：
  - `apps/mcp/README.md:21, 26, 35, 47, 59, 66`
  - 根 `README.md:8`
- **建议注明可锁版本**：`npx -y easywork-mcp@x.y.z`，避免每次启动拉到新版行为突变。
- **建议说明作用域**：`claude mcp add` 默认 `-s local`（仅自己、仅当前项目）；`-s project` 写入仓库 `.mcp.json` 团队共享；`-s user` 对自己所有项目生效。

修复后的 Claude Code 示例：

```bash
claude mcp add easywork-mcp --env EASYWORK_BROKER_URL=http://<broker-host>:3001 -- npx -y easywork-mcp
```

---

## 发版建议

1. 修 Bug 1 + Bug 2 + README，`pnpm verify` 通过后 bump `apps/mcp` 到 `0.2.1` 发布；
2. 发布后用上面各「验证」步骤在干净环境（清掉 `~/.npm/_npx` 中 easywork-mcp 缓存）回归。

## 附：web-ui 当前的临时绕过（发版后需回退）

为绕过 Bug 1，web-ui 项目里是这样配置的（local 作用域）：

```bash
npm i -g easywork-mcp@0.2.0
claude mcp add easywork-mcp -- node /Users/wells/.nvm/versions/node/v24.13.0/lib/node_modules/easywork-mcp/dist/index.js
```

该方式绑定 nvm 的 node 版本路径，**不是标准做法**。0.2.1 发布后回退为：

```bash
claude mcp remove easywork-mcp -s local
claude mcp add easywork-mcp --env EASYWORK_BROKER_URL=http://10.0.0.119:3001 -- npx -y easywork-mcp
npm rm -g easywork-mcp
```

另：该配置当时未注入 `EASYWORK_BROKER_URL`（靠 `user-token.json` 里残留的 `brokerUrl` 兜底），回退时按 README 补上 env。
