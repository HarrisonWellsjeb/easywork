/**
 * 入口判定：仅作为可执行入口运行时执行 start（tsx / node 直跑 / bundle），
 * 被 import（测试/域工具）时静默。用 import.meta.url 对比 process.argv[1] 的真实路径。
 */
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const isMain = (entryUrl: string): boolean => {
  if (!process.argv[1]) return false
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(entryUrl))
  } catch {
    return false
  }
}
