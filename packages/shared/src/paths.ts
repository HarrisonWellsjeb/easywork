/**
 * easywork 家目录与 token 文件路径约定。
 *
 * 业界惯例（CLI/开发者工具）：`~/.<name>/` 点目录（同 ~/.claude、~/.serena、~/.docker），
 * 并支持 env 覆盖（同 playwright-mcp 的 PLAYWRIGHT_MCP_* / docker 的 DOCKER_CONFIG）。
 *
 * 优先级：EASYWORK_HOME（新 env）→ YQ_WORKFLOW_HOME（旧 env 兼容）→ ~/.easywork（默认）。
 * 旧 `~/.yq-workflow/user-token.json` 仅作只读回退（见 tokenFile.ts），新写入一律走新路径。
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

/** easywork 家目录（env 可覆盖，见模块注释）。 */
export function easyworkHome(): string {
  if (process.env.EASYWORK_HOME) return process.env.EASYWORK_HOME
  if (process.env.YQ_WORKFLOW_HOME) return process.env.YQ_WORKFLOW_HOME
  return join(homedir(), '.easywork')
}

/** 用户 OAuth token 文件（新路径）：<easyworkHome>/user-token.json。 */
export function userTokenFile(): string {
  return join(easyworkHome(), 'user-token.json')
}

/** 旧 token 文件（只读兼容）：~/.yq-workflow/user-token.json。 */
export function legacyUserTokenFile(): string {
  return join(homedir(), '.yq-workflow', 'user-token.json')
}
