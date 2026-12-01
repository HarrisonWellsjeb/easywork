/**
 * gitlab 域工具（7 个）：登录、成员查询、MR 创建/查询、commit 列表、评审讨论拉取与回复。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { run, fmt, text } from '../spawn'

const LOGIN_HINT =
  '若返回鉴权/未登录错误，请先调用 gl_login（登录态全局共享于 ~/.yq-workflow/user-token.json）。'

export function registerGitlabTools(server: McpServer): void {
  server.registerTool(
    'gl_login',
    {
      description:
        '登录 GitLab（OAuth）：自动打开浏览器完成授权，登录态写入 ~/.yq-workflow/user-token.json（全局共享、自动刷新）。任何 gl_* 工具返回鉴权失败时调用本工具。',
      inputSchema: {},
    },
    async () => text(fmt(await run('login-gitlab.js', []))),
  )

  server.registerTool(
    'gl_merge_members',
    {
      description: `列出当前 GitLab 项目（按 origin remote 定位）有 MR 合并权限的成员，含 id/name/username。创建 MR 前调用本工具，让用户从列表选定评审人，其 id 传给 gl_create_mr 的 assigneeId。${LOGIN_HINT}`,
      inputSchema: {},
    },
    async () => text(fmt(await run('gitlabMergeMembers.js', []))),
  )

  server.registerTool(
    'gl_create_mr',
    {
      description: `push 源分支并在当前 GitLab 项目创建 Merge Request。返回完整 MR JSON（iid、web_url 等，后续 gl_mr_threads / gl_reply_thread 用 iid 锚定）。title/description 缺省取最新一条 commit 的 subject/body；多 commit 场景建议先用 gl_list_commits 汇总后显式传入。评审人 id 用 gl_merge_members 查询。${LOGIN_HINT}`,
      inputSchema: {
        sourceBranch: z.string().optional().describe('源分支（缺省为当前分支）'),
        targetBranch: z.string().describe('目标分支（如 release-x.y.z / master）'),
        assigneeId: z.number().describe('评审人用户 id（gl_merge_members 查询）'),
        title: z.string().optional().describe('MR 标题（缺省取最新 commit subject）'),
        description: z.string().optional().describe('MR 描述（缺省取最新 commit body）'),
        noPush: z.boolean().optional().describe('跳过 git push（分支已推送时用）'),
      },
    },
    async ({ sourceBranch, targetBranch, assigneeId, title, description, noPush }) => {
      const args = ['--target-branch', targetBranch, '--assignee-id', String(assigneeId)]
      if (sourceBranch) args.push('--source-branch', sourceBranch)
      if (title) args.push('--title', title)
      if (description) args.push('--description', description)
      if (noPush) args.push('--no-push')
      return text(fmt(await run('createMr.js', args)))
    },
  )

  server.registerTool(
    'gl_get_mr',
    {
      description: `按 iid 查询当前 GitLab 项目的 Merge Request 详情（状态、分支、评审人、web_url 等）。${LOGIN_HINT}`,
      inputSchema: {
        mrIid: z.number().describe('MR 的 iid（项目内编号，非全局 id）'),
      },
    },
    async ({ mrIid }) => text(fmt(await run('getGitlabMR.js', ['--mr-iid', String(mrIid)]))),
  )

  server.registerTool(
    'gl_list_commits',
    {
      description:
        '列出当前分支相对目标分支的全部 commit（每条含 subject/body，按时间正序）。生成 MR 标题/描述、或汇总多个 commit 成一份 MR 总纲时调用。',
      inputSchema: {
        targetBranch: z.string().describe('目标分支（如 release-x.y.z）'),
      },
    },
    async ({ targetBranch }) =>
      text(fmt(await run('createMr.js', ['--list-commits', '--target-branch', targetBranch]))),
  )

  server.registerTool(
    'gl_mr_threads',
    {
      description: `拉取指定 MR 的评审讨论 threads（已过滤系统消息，默认只返回未 resolved 的）。处理 MR 评审意见时先用本工具拉取，再逐条用 gl_reply_thread 回复。${LOGIN_HINT}`,
      inputSchema: {
        mrIid: z.number().describe('MR 的 iid'),
        includeResolved: z
          .boolean()
          .optional()
          .describe('是否包含已 resolved 的讨论（默认 false）'),
      },
    },
    async ({ mrIid, includeResolved }) => {
      const args = ['--mr-iid', String(mrIid)]
      if (includeResolved) args.push('--include-resolved')
      return text(fmt(await run('getMrThreads.js', args)))
    },
  )

  server.registerTool(
    'gl_reply_thread',
    {
      description: `在指定 MR discussion thread 下回复评论，可选同时 resolve 该讨论。回复修复类评审意见时可先 push 分支（branch 传当前分支名）再回复。${LOGIN_HINT}`,
      inputSchema: {
        mrIid: z.number().describe('MR 的 iid'),
        discussionId: z.string().describe('讨论 id（gl_mr_threads 返回的 discussion id）'),
        body: z.string().describe('回复正文（说明如何处理该评审意见）'),
        resolve: z.boolean().optional().describe('回复后 resolve 该讨论（默认 true）'),
        branch: z
          .string()
          .optional()
          .describe('回复前先 push 的分支名（修复代码后用，缺省不 push）'),
      },
    },
    async ({ mrIid, discussionId, body, resolve, branch }) => {
      const args = ['--mr-iid', String(mrIid), '--discussion-id', discussionId, '--body', body]
      if (resolve !== false) args.push('--resolve')
      if (branch) args.push('--branch', branch)
      return text(fmt(await run('replyMrThread.js', args)))
    },
  )
}
