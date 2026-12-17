/**
 * teambition 域工具（8 个）：登录、成员搜索、任务查询、附件直链、评论读/写、状态流转、缺陷原因回写。
 * 核心逻辑直接 import 脚本模块（进程内调用，无子进程）。
 * 全部原子工具：显式传参（短编号或 taskId），不依赖任务目录元数据。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { isHttpMode } from '../httpTransport'
import { loginTeambition, startLoginTeambition, pollLoginTeambition } from '../cli/scripts/login'
import { getTbTasks } from '../cli/scripts/getTbTask'
import { resolveUserIdTool } from '../cli/scripts/resolveUserId'
import { downloadTbFiles } from '../cli/scripts/downloadTbFiles'
import { getTaskCommentsForTask } from '../cli/scripts/getTaskComments'
import { addTaskCommentTool } from '../cli/scripts/addTaskComment'
import { updateTaskStatus } from '../cli/scripts/updateTaskTfs'
import { updateDefectReasonTool } from '../cli/scripts/updateDefectReason'

const LOGIN_HINT = '若返回鉴权/未登录错误，请调用本工具。'

const TB_ID_DESC = '任务短编号（形如 LTNQ-19995），多个用英文逗号分隔'
const TASK_ID_DESC = '任务长 id（tb_get_task 返回的 taskId，优先于 tbId）'
const AT_LEAST_ONE = 'tbId 与 taskId 至少提供一个。'

export function registerTeambitionTools(server: McpServer): void {
  server.registerTool(
    'tb_login',
    {
      description: `登录 Teambition（SSO OAuth）。无 loginId：发起登录，返回 authorizeUrl（请给用户在浏览器打开完成授权），完成后携带同一 loginId 再次调用本工具确认；带 loginId：确认登录并返回 { userId, orgId? }。登录态写入 ~/.easywork/user-token.json（全局共享、自动刷新），登录一次长期有效。任何 tb_* 工具返回鉴权失败时调用本工具。${LOGIN_HINT}`,
      inputSchema: {
        loginId: z.string().optional().describe('两步式登录会话 id（首次调用不传）'),
      },
    },
    async ({ loginId }) => {
      if (loginId) {
        if (!isHttpMode()) {
          throw new Error('stdio 模式不支持两步式登录：请不带 loginId 调用本工具。')
        }
        return call(() => pollLoginTeambition(loginId))
      }
      if (isHttpMode()) {
        return call(async () => {
          const { loginId: id, authorizeUrl } = await startLoginTeambition()
          return {
            loginId: id,
            authorizeUrl,
            next: '请把 authorizeUrl 给用户在浏览器打开完成授权，完成后携带 loginId 再次调用本工具确认。',
          }
        })
      }
      return call(() => loginTeambition())
    },
  )

  server.registerTool(
    'tb_resolve_user_id',
    {
      description: `把成员姓名解析为 Teambition userId：按姓名关键字搜索企业成员，返回精简列表（userId/name/title/email），同名多条全返回。需要 userId（如评论 @ 的 mentionUserIds）而只有姓名时调用。${LOGIN_HINT}`,
      inputSchema: {
        name: z.string().describe('成员姓名关键字（如「江杰」，支持模糊）'),
        pageSize: z.number().optional().describe('每页数量（默认服务端决定）'),
      },
    },
    async ({ name, pageSize }) => call(() => resolveUserIdTool({ name, pageSize })),
  )

  server.registerTool(
    'tb_get_task',
    {
      description: `按短编号查询 Teambition 任务详情。返回 content（标题）、note（描述）、sprintId、tfsId（当前状态）、customfields、任务类型 sfcName、执行人 executorId（可作评论 @ 的 userId）与前台链接 link。需要任务内容/字段/状态时调用；taskId 可用于其他 tb_* 工具。${LOGIN_HINT}`,
      inputSchema: {
        shortIds: z.string().describe(TB_ID_DESC),
      },
    },
    async ({ shortIds }) => call(() => getTbTasks({ shortIds })),
  )

  server.registerTool(
    'tb_download_task_files',
    {
      description: `返回 Teambition 任务富文本附件的下载直链列表（OSS 签名公网地址，有时效），由调用方自行下载落盘。覆盖任务描述（note）与 rtf 类型自定义字段（需求描述/缺陷原因等）的内联图片与文件附件；默认拉取全部富文本字段，可用 fields 指定；无内容字段以 skipped 返回。需要任务里的附件/图片原件时调用；字段清单可先用 tb_get_task 查 customfields。${LOGIN_HINT}`,
      inputSchema: {
        task: z.string().describe('任务短编号（形如 LTNQ-19995）'),
        fields: z
          .string()
          .optional()
          .describe(
            '可选，逗号分隔的富文本字段（note 或 cf:<cfId>，裸 cfId 自动补前缀）；缺省拉取 note + 全部 rtf 自定义字段',
          ),
      },
    },
    async ({ task, fields }) => call(() => downloadTbFiles({ task, fields })),
  )

  server.registerTool(
    'tb_get_task_comments',
    {
      description: `拉取 Teambition 任务的评论列表：正文（markdown/富文本，renderMode 区分）、创建人、时间，附件以 files（fileToken）与 attachments（富文本内联附件）字段返回，不落盘。需要读任务评论区内容时调用；发评论用 tb_add_task_comment。${LOGIN_HINT}`,
      inputSchema: {
        task: z.string().describe('任务短编号（形如 LTNQ-19995）'),
      },
    },
    async ({ task }) => call(() => getTaskCommentsForTask({ task })),
  )

  server.registerTool(
    'tb_add_task_comment',
    {
      description: `在指定 Teambition 任务下发表评论（markdown）。用于任务留痕、进展同步等场景。可用 files 附带附件（filename + contentBase64），自动上传为评论附件。@ 规则：正文里以 @ 提及任何成员时，必须同步把对方的 Teambition userId 传入 mentionUserIds——正文只写 @文本 不生效，也不会触发钉钉私信；传了 mentionUserIds 默认同时钉钉私聊提醒对方（isDingtalkPM，默认 true）。${AT_LEAST_ONE}${LOGIN_HINT}`,
      inputSchema: {
        tbId: z.string().optional().describe('任务短编号（形如 LTNQ-19995）'),
        taskId: z.string().optional().describe(TASK_ID_DESC),
        content: z.string().describe('评论正文（支持 markdown）'),
        files: z
          .array(
            z.object({
              filename: z.string().describe('文件名（含扩展名）'),
              contentBase64: z.string().describe('文件内容（base64）'),
            }),
          )
          .optional()
          .describe(
            '附件内容列表（可选，截图/附件），逐个上传为评论附件；需应用开通 tb-core:teambition:file:create 权限',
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
      description: `流转 Teambition 任务状态（如「阻塞」「开发中」「已完成」，需为该任务流程中的可用状态名）。可选附带一条说明评论（note）。状态不确定时可用 list 模式查询可用状态。${AT_LEAST_ONE}${LOGIN_HINT}`,
      inputSchema: {
        tbId: z.string().optional().describe('任务短编号（形如 LTNQ-19995）'),
        taskId: z.string().optional().describe(TASK_ID_DESC),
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
      description: `回写缺陷任务的「缺陷原因及修复方案」自定义字段（富文本，markdown 格式：根因分析 + 修复思路/改动点）。字段 id 按任务所属项目自动解析（项目间 id 不同、字段重建后会变，不用手工指定）；匹配到多个候选时报错并列出，可用 fieldId 显式指定。${AT_LEAST_ONE}${LOGIN_HINT}`,
      inputSchema: {
        tbId: z.string().optional().describe('缺陷任务短编号（形如 LTNQ-19995）'),
        taskId: z.string().optional().describe(TASK_ID_DESC),
        reason: z
          .string()
          .describe('缺陷原因和修复方案（markdown 文本：根因分析 + 修复思路/改动点）'),
        fieldId: z
          .string()
          .optional()
          .describe('自定义字段 id（默认按名称自动解析，多候选时显式指定）'),
      },
    },
    async ({ tbId, taskId, reason, fieldId }) =>
      call(() => updateDefectReasonTool({ tbId, taskId, reason, fieldId })),
  )
}
