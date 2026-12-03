/**
 * getGitlabMR — 查询单个 GitLab MR 信息（state/title/target_branch/source_branch 等）。
 *
 * project_id 从当前仓库 git origin 实时解析。
 */
import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'
import { getMergeRequest } from '@easywork/gitlab'

/**
 * 查询 MR 信息核心函数。
 * @param args 入参对象
 * @param args.mrIid MR 的 iid（仓库内唯一数字编号）
 * @returns GitLab MR 对象（state/title/target_branch/source_branch 等）
 */
export async function getGitlabMrInfo(args: { mrIid: number }): Promise<unknown> {
  if (args.mrIid === undefined || args.mrIid === null || !Number.isFinite(Number(args.mrIid))) {
    throw new Error(`mrIid 必须是数字：${args.mrIid}`)
  }
  const projectId = resolveGitlabProjectId()
  console.error(`projectId : ${projectId}`)
  console.error(`mrIid : ${args.mrIid}`)
  return getMergeRequest(projectId, Number(args.mrIid))
}
