export interface GitlabUserRef {
  id: number
  email: string
  username: string
  name: string
}

export interface UserEmailCacheDeps {
  /** 远程拉取用户信息（注入 getUser 或 mock） */
  fetcher: (userId: number) => Promise<GitlabUserRef>
}

export interface UserEmailCache {
  /** 取 email，缓存命中不调 fetcher。空 email 返回 undefined。 */
  getEmail: (userId: number) => Promise<string | undefined>
  /** 缓存快照：userId → email */
  all: () => Record<number, string>
}

/**
 * 创建进程级用户 email 内存缓存。重启后重建。
 * @param deps fetcher 注入（生产用 @easywork/gitlab 的 getUser）
 */
export const createUserEmailCache = (deps: UserEmailCacheDeps): UserEmailCache => {
  const cache = new Map<number, string | undefined>()

  return {
    getEmail: async (userId) => {
      if (cache.has(userId)) return cache.get(userId)
      const user = await deps.fetcher(userId)
      const email = user.email || undefined
      cache.set(userId, email)
      return email
    },
    all: () => {
      const result: Record<number, string> = {}
      for (const [id, email] of cache) {
        if (email) result[id] = email
      }
      return result
    },
  }
}
