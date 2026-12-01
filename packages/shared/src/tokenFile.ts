/**
 * user-token.json 读写原语（多平台共享：teambition / gitlab / figma / dingtalk 段同居一文件）。
 *
 * 迁移策略（从旧 ~/.yq-workflow → ~/.easywork）：
 *   读：新路径优先；新文件不存在时回退读旧路径（已登录用户无缝续用）。
 *   写：一律写新路径（mkdir + chmod 600）——login 或 token 刷新一次即完成迁移，旧文件自然废弃。
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { legacyUserTokenFile, userTokenFile } from './paths'

/** 读取 token 文件；均不存在或损坏返回 null。
 *
 * 候选策略：
 *   - 显式 env（EASYWORK_HOME / YQ_WORKFLOW_HOME）指定了家目录 → 只读该位置（测试/CI 完全隔离，
 *     不受本机旧文件影响）；
 *   - 默认路径（~/.easywork）→ 追加旧 ~/.yq-workflow 只读回退（已登录用户无缝迁移）。
 */
export function readUserTokenFile(): Record<string, unknown> | null {
  const envOverride = process.env.EASYWORK_HOME || process.env.YQ_WORKFLOW_HOME
  const candidates = envOverride ? [userTokenFile()] : [userTokenFile(), legacyUserTokenFile()]
  for (const f of candidates) {
    if (!existsSync(f)) continue
    try {
      const raw = JSON.parse(readFileSync(f, 'utf8'))
      if (raw && typeof raw === 'object') return raw as Record<string, unknown>
    } catch {
      // 损坏文件跳过，尝试下一候选
    }
  }
  return null
}

/** 写入 token 文件（新路径，权限 600；目录不存在自动创建）。 */
export function writeUserTokenFile(data: Record<string, unknown>): void {
  const f = userTokenFile()
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, JSON.stringify(data, null, 2) + '\n', 'utf8')
  try {
    chmodSync(f, 0o600)
  } catch {
    // chmod 失败不阻断（Windows 不支持）
  }
}

/**
 * 合并更新 token 文件的一个段（其余段原样保留）。
 * 读来源可为旧路径（回退读），写一律新路径（完成迁移）。
 * @param section 段名（teambition / gitlab / figma / dingtalk）
 * @param value 段内容
 * @returns 写入后的完整文件内容
 */
export function updateTokenSection(
  section: string,
  value: Record<string, unknown>,
): Record<string, unknown> {
  const current = readUserTokenFile() ?? {}
  const updated = { ...current, [section]: value }
  writeUserTokenFile(updated)
  return updated
}
