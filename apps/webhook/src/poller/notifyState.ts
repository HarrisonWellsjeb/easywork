import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export interface MrNotifySnapshot {
  sha: string
  state: string
  mergeStatus: string
  unresolvedCount: number
  lastNotified: 'mergeable' | 'unresolved' | null
  lastNotifiedAt: string | null
}

export interface NotifyState {
  get(mrKey: string): MrNotifySnapshot | null
  set(mrKey: string, snapshot: MrNotifySnapshot): void
  clear(mrKey: string): void
  all(): Record<string, MrNotifySnapshot>
}

/**
 * 创建 notify-state.json 可变快照存储（原子写：临时文件 + rename）。
 * @param file 存储文件路径
 */
export const createNotifyState = (file: string): NotifyState => {
  const load = (): Record<string, MrNotifySnapshot> => {
    if (!existsSync(file)) return {}
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      return {}
    }
  }

  const cache = load()

  const save = (): void => {
    mkdirSync(dirname(file), { recursive: true })
    const tmp = `${file}.tmp`
    writeFileSync(tmp, JSON.stringify(cache, null, 2))
    renameSync(tmp, file)
  }

  return {
    get: (mrKey) => (Object.prototype.hasOwnProperty.call(cache, mrKey) ? cache[mrKey] : null),
    set: (mrKey, snapshot) => {
      cache[mrKey] = snapshot
      save()
    },
    clear: (mrKey) => {
      delete cache[mrKey]
      save()
    },
    all: () => ({ ...cache }),
  }
}
