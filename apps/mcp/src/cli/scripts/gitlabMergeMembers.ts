/**
 * gitlabMergeMembers — 列出 GitLab 项目中有合并权限（Maintainer/Owner）的成员。
 *
 * project_id 从当前仓库 git origin 实时解析，成员列表每次回源拉取（不缓存）。
 */
import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'
import { getMergeMembers } from '@easywork/gitlab'

/**
 * 列出项目中有合并权限的成员。
 * @returns 成员列表（id/username/name 等，形态由 @easywork/gitlab 决定）
 */
export async function listMergeMembers(): Promise<unknown> {
  const projectId = resolveGitlabProjectId()
  console.error(`projectId : ${projectId}`)
  return getMergeMembers(projectId)
}
