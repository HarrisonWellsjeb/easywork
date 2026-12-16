/**
 * gitlabMergeMembers — 列出 GitLab 项目中有合并权限（Maintainer/Owner）的成员。
 *
 * projectId 显式传参，成员列表每次回源拉取（不缓存）。
 */
import { getMergeMembers } from '@easywork/gitlab'

/**
 * 列出项目中有合并权限的成员。
 * @param projectId GitLab 项目 ID（URL 编码的项目全路径）
 * @returns 成员列表（id/username/name 等，形态由 @easywork/gitlab 决定）
 */
export async function listMergeMembers(projectId: string): Promise<unknown> {
  console.error(`projectId : ${projectId}`)
  return getMergeMembers(projectId)
}
