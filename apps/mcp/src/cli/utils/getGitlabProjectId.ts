import { execSync } from 'node:child_process'

/**
 * 从 git origin 解析 GitLab 项目全路径,并 URL 编码为 project_id。
 * 例:git@yunqutech.gitlab.com:jie.bao/yunqudev-plugin.git -> jie.bao%2Fyunqudev-plugin
 * 兼容:http://yunqutech.gitlab.com/execution-platform/frontend/web-ui.git
 * @returns URL 编码后的 project_id
 */
export const resolveGitlabProjectId = (): string => {
  const url = execSync('git remote get-url origin', { encoding: 'utf8' }).trim()

  const matched = url.match(/^(?:https?:\/\/|git@)[^/:]+[/:](.+?)(?:\.git)?$/)
  if (!matched?.[1]) {
    throw new Error(`无法从远程地址解析项目路径:${url}`)
  }

  return encodeURIComponent(matched[1])
}
