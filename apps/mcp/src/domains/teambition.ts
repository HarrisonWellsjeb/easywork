/**
 * teambition 域工具（5 个）：登录、任务查询、评论、状态流转、缺陷原因回写。
 * 核心逻辑直接 import 脚本模块（进程内调用，无子进程）。
 * 全部原子工具：显式传参（短编号或 taskId），不依赖任务目录元数据。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { loginTeambition } from '../cli/scripts/login'
import { getTbTasks } from '../cli/scripts/getTbTask'
import { downloadTbFiles } from '../cli/scripts/downloadTbFiles'
import { getTaskCommentsForTask } from '../cli/scripts/getTaskComments'
import { addTaskCommentTool } from '../cli/scripts/addTaskComment'
import { updateTaskStatus } from '../cli/scripts/updateTaskTfs'
import { updateDefectReasonTool } from '../cli/scripts/updateDefectReason'

const LOGIN_HINT =
  '若返回鉴权/未登录错误，请先调用 tb_login（登录态全局共享于 ~/.easywork/user-token.json）。'

const TB_ID_DESC = '任务短编号（形如 LTNQ-19995），多个用英文逗号分隔'

export function registerTeambitionTools(server: McpServer): void {
  server.registerTool(
    'tb_login',
    {
      description:
        '登录 Teambition（SSO OAuth）：自动打开浏览器完成授权，登录态写入 ~/.easywork/user-token.json（全局共享、自动刷新），登录一次长期有效。任何 tb_* 工具返回鉴权失败时调用本工具。',
      inputSchema: {},
    },
    async () => call(() => loginTeambition()),
  )

  server.registerTool(
    'tb_get_task',
    {
      description: `按短编号查询 Teambition 任务详情。返回 content（标题）、note（描述）、sprintId、tfsId（当前状态）、customfields、任务类型 sfcName 与前台链接 link。需要任务内容/字段/状态时调用；taskId 可用于其他 tb_* 工具。${LOGIN_HINT}`,
      inputSchema: {
        shortIds: z.string().describe(TB_ID_DESC),
      },
    },
    async ({ shortIds }) => call(() => getTbTasks({ shortIds })),
  )

  server.registerTool(
    'tb_download_task_files',
    {
      description: `下载 Teambition 任务富文本里的附件与图片到本地目录，返回落盘文件路径与失败清单。数据源为富文本渲染接口的 OSS 签名链接（内网地址已转公网），覆盖任务描述（note）与 rtf 类型自定义字段（需求描述/缺陷原因等）。默认拉取全部富文本字段，可用 fields 指定。需要任务里的附件/图片原件（读设计稿、需求附件等）时调用；字段清单可先用 tb_get_task 查 customfields。${LOGIN_HINT}`,
      inputSchema: {
        task: z.string().describe('任务短编号（形如 LTNQ-19995）'),
        fields: z
          .string()
          .optional()
          .describe(
            '可选，逗号分隔的富文本字段（note 或 cf:<cfId>，裸 cfId 自动补前缀）；缺省拉取 note + 全部 rtf 自定义字段',
          ),
        dir: z
          .string()
          .optional()
          .describe('可选，落盘目录；缺省 <项目根>/.yunqudev/workflow/<task>/files'),
      },
    },
    async ({ task, fields, dir }) => call(() => downloadTbFiles({ task, fields, dir })),
  )

  server.registerTool(
    'tb_get_task_comments',
    {
      description: `拉取 Teambition 任务的评论列表：正文（markdown/富文本，renderMode 区分）、创建人、时间、评论文件附件 fileToken 与富文本内联附件信息。给定 downloadDir 时同时下载评论附件（评论文件 + 富文本内联附件）到该目录并返回落盘路径；评论文件下载需应用开通 tb-core:teambition:work:get 权限，未开通时附件以 skipped 返回（含原因），评论列表不受影响。需要读任务评论区内容/附件时调用；发评论用 tb_add_task_comment。${LOGIN_HINT}`,
      inputSchema: {
        task: z.string().describe('任务短编号（形如 LTNQ-19995）'),
        downloadDir: z
          .string()
          .optional()
          .describe('可选，附件落盘目录；给定时下载评论附件，缺省只拉评论列表'),
      },
    },
    async ({ task, downloadDir }) => call(() => getTaskCommentsForTask({ task, downloadDir })),
  )

  server.registerTool(
    'tb_add_task_comment',
    {
      description: `在指定 Teambition 任务下发表评论（markdown）。用于任务留痕、进展同步等场景。可用 files 附带本地文件（截图/附件），自动上传为评论附件。@ 规则：正文里以 @ 提及任何成员时，必须同步把对方的 Teambition userId 传入 mentionUserIds——正文只写 @文本 不生效，也不会触发钉钉私信；传了 mentionUserIds 默认同时钉钉私聊提醒对方（isDingtalkPM，默认 true）。用户 id 优先从上下文获取：任务执行者/创建者/参与者（tb_get_task）、MR 评审人（gl_create_mr 返回的 assignee）。MR 留痕格式建议：**MR**: [!iid](web_url)、**分支**： <branch>、**合并人**： @<name>（信息从 gl_create_mr 返回的 web_url/iid/source_branch/assignee.name 取，合并人行用 @ 提及并在 mentionUserIds 透传其 id，不要在正文开头重复 at；仅当被 at 人不是合并人时才在正文相应位置 at）。tbId 与 taskId 至少提供一个。${LOGIN_HINT}`,
      inputSchema: {
        tbId: z.string().optional().describe(`任务短编号（形如 LTNQ-19995）`),
        taskId: z
          .string()
          .optional()
          .describe('任务长 id（tb_get_task 返回的 taskId，优先于 tbId）'),
        content: z.string().describe('评论正文（支持 markdown）'),
        files: z
          .array(z.string())
          .optional()
          .describe(
            '本地文件路径列表（可选，截图/附件），逐个上传为评论附件；需应用开通 tb-core:teambition:file:create 权限',
          ),
        mentionUserIds: z
          .array(z.string())
          .optional()
          .describe(
            '被 @ 的用户 ID 列表。正文出现 @某成员 时必须在此透传其 userId，否则提及不生效且不触发钉钉私信；传入后默认同时钉钉私聊提醒对方（isDingtalkPM，默认 true）',
          ),
      },
    },
    async ({ tbId, taskId, content, files, mentionUserIds }) =>
      call(() => addTaskCommentTool({ tbId, taskId, content, files, mentionUserIds })),
  )

  server.registerTool(
    'tb_update_task_status',
    {
      description: `流转 Teambition 任务状态（如「阻塞」「开发中」「已完成」，需为该任务流程中的可用状态名）。可选附带一条说明评论（note）。tbId 与 taskId 至少提供一个。状态不确定时可用 list 模式查询可用状态。MR 提交后关联任务通常流转到「阻塞」，与 tb_add_task_comment 组合完成 MR 提交留痕。${LOGIN_HINT}`,
      inputSchema: {
        tbId: z.string().optional().describe(`任务短编号（形如 LTNQ-19995）`),
        taskId: z
          .string()
          .optional()
          .describe('任务长 id（tb_get_task 返回的 taskId，优先于 tbId）'),
        status: z
          .string()
          .optional()
          .describe('目标状态名（Teambition 看板上的状态，如 阻塞/开发中/已完成）'),
        note: z.string().optional().describe('流转时附带的说明（可选，会作为评论发表）'),
        list: z.boolean().optional().describe('仅查询该任务的可用状态列表（只读，不需要 status）'),
      },
    },
    async ({ tbId, taskId, status, note, list }) =>
      call(() => updateTaskStatus({ tbId, taskId, status, note, list })),
  )

  server.registerTool(
    'tb_update_defect_reason',
    {
      description: `回写缺陷任务的「缺陷原因和修复方案」自定义字段（富文本）。适用于缺陷修复完成后向 Teambition 归档根因与方案。tbId 与 taskId 至少提供一个。${LOGIN_HINT}`,
      inputSchema: {
        tbId: z.string().optional().describe('缺陷任务短编号（形如 LTNQ-19995）'),
        taskId: z
          .string()
          .optional()
          .describe('任务长 id（tb_get_task 返回的 taskId，优先于 tbId）'),
        reason: z
          .string()
          .describe('缺陷原因和修复方案（markdown 文本：根因分析 + 修复思路/改动点）'),
      },
    },
    async ({ tbId, taskId, reason }) =>
      call(() => updateDefectReasonTool({ tbId, taskId, reason })),
  )
}
