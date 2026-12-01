import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

// TODO(幂等清理): 当前记录只增不删，长期运行后 data/processed.json 会持续增长。
// 首版不做自动清理；后续可按时间窗口（如保留近 30 天）定期裁剪。

export interface ProcessedStore {
  has: (key: string) => boolean
  mark: (key: string, data: unknown) => void
  all: () => Record<string, unknown>
}

/**
 * 创建幂等记录存储。基于 JSON 文件，写入采用「临时文件 + rename」原子写。
 * @param file 存储文件路径
 */
export const createProcessedStore = (file: string): ProcessedStore => {
  const load = (): Record<string, unknown> => {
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
    has: (key) => Object.prototype.hasOwnProperty.call(cache, key),
    mark: (key, data) => {
      cache[key] = data
      save()
    },
    all: () => ({ ...cache }),
  }
}
