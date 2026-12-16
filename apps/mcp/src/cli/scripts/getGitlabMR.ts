/**
 * getGitlabMR — 查询单个 GitLab MR 信息（state/title/target_branch/source_branch 等）。
 *
 * projectId 显式传参。
 */
import { getMergeRequest } from '@easywork/gitlab'

/**
 * 查询 MR 信息核心函数。
 * @param args 入参对象
 * @param args.projectId GitLab 项目 ID（URL 编码的项目全路径）
 * @param args.mrIid MR 的 iid（仓库内唯一数字编号）
 * @returns GitLab MR 对象（state/title/target_branch/source_branch 等）
 */
export async function getGitlabMrInfo(args: {
  projectId: string
  mrIid: number
}): Promise<unknown> {
  if (args.mrIid === undefined || args.mrIid === null || !Number.isFinite(Number(args.mrIid))) {
    throw new Error(`mrIid 必须是数字：${args.mrIid}`)
  }
  console.error(`projectId : ${args.projectId}`)
  console.error(`mrIid : ${args.mrIid}`)
  return getMergeRequest(args.projectId, Number(args.mrIid))
}
