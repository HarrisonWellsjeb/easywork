import { getGitlabConfig } from './config'

export interface GitlabUser {
  id: number
  username: string
  name: string
  email: string
  public_email: string | null
}

/**
 * 查单个 GitLab 用户（含 email）。需要 admin token 才能拿私有 email。
 * @param userId GitLab 用户 ID
 */
export const getUser = async (userId: number): Promise<GitlabUser> => {
  const { API_BASE, TOKEN } = await getGitlabConfig()
  const res = await fetch(`${API_BASE}/users/${userId}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${TOKEN}` },
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`查询用户失败：${res.status} ${res.statusText} - ${text}`)
  }

  const data = (await res.json()) as Record<string, unknown>
  return {
    id: data.id as number,
    username: data.username as string,
    name: data.name as string,
    email: (data.email as string) || (data.public_email as string) || '',
    public_email: (data.public_email as string) || null,
  }
}
