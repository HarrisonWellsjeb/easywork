/**
 * easywork 家目录与 token 文件路径约定。
 *
 * 业界惯例（CLI/开发者工具）：`~/.<name>/` 点目录（同 ~/.claude、~/.serena、~/.docker），
 * 并支持 env 覆盖（同 playwright-mcp 的 PLAYWRIGHT_MCP_* / docker 的 DOCKER_CONFIG）。
 *
 * 优先级：EASYWORK_HOME env → ~/.easywork（默认）。
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

/** easywork 家目录（env 可覆盖，见模块注释）。 */
export function easyworkHome(): string {
  if (process.env.EASYWORK_HOME) return process.env.EASYWORK_HOME
  return join(homedir(), '.easywork')
}

/** 用户 OAuth token 文件：<easyworkHome>/user-token.json。 */
export function userTokenFile(): string {
  return join(easyworkHome(), 'user-token.json')
}

/** 服务侧 secrets 文件：<easyworkHome>/secrets.json（webhook / CI 运维配置）。 */
export function secretsFile(): string {
  return join(easyworkHome(), 'secrets.json')
}
