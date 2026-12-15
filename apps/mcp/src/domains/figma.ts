/**
 * figma 域工具（5 个）：登录、链接分析（原型/设计稿自动路由）、设计稿转 React 代码、
 * 视觉规格读取、节点图片导出。核心逻辑直接 import 脚本模块（进程内调用，无子进程）。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { loginFigma } from '../cli/scripts/login-figma'
import { figmaToCode } from '../cli/scripts/figmaToCode'
import { figmaInspect } from '../cli/scripts/figmaInspect'
import { figmaExportImage } from '../cli/scripts/figmaExportImage'
import { figmaAnalyze } from '../cli/scripts/figmaAnalyze'

export function registerFigmaTools(server: McpServer): void {
  server.registerTool(
    'figma_login',
    {
      description:
        '登录 Figma（OAuth）：自动打开浏览器完成授权，登录态写入 ~/.easywork/user-token.json（全局共享、自动刷新）。figma_analyze / figma_to_code / figma_inspect / figma_export_image 返回鉴权失败或权限不足（FigmaScopeError，scope 无法随 token 刷新升级）时调用本工具重新授权。',
      inputSchema: {},
    },
    async () => call(() => loginFigma()),
  )

  server.registerTool(
    'figma_analyze',
    {
      description:
        '分析 Figma 链接（自动识别原型/设计稿，返回 type 字段区分）：原型（文件夹名含「原型」）提取链接节点子树内全部 Dev Mode 注释（annotations）及关联节点位置（id/坐标/父链），产出需求变更说明，返回 annotations 数组；设计稿输出链接节点的画板清单与结构摘要（类型统计与文本预览），返回 frames 数组。产物落盘 .yunqudev/figma/<fileKey>/<nodeId>/（prototype/ 或 design/），路径在 artifacts 返回；version 为本次数据的文件版本（缓存快照，1 小时信任窗口内不重查，怀疑设计稿已更新可再次调用强制刷新）。原型仅用于需求澄清，不转代码——需要还原 UI 时向用户索要设计稿链接后用 figma_to_code；设计稿的视觉数值核对用 figma_inspect。',
      inputSchema: {
        url: z.string().describe('Figma 链接（含 fileKey 和 node-id），原型或设计稿均可'),
      },
    },
    async ({ url }) => call(() => figmaAnalyze({ url })),
  )

  server.registerTool(
    'figma_to_code',
    {
      description:
        'Figma 设计稿转 React 代码（确定性脚本转换，非 AI 生成）：命中的组件转成黑盒 TSX、散装节点转 Flex/原生元素，直接生成完整可运行的 .tsx 文件（import + export default function）。同时产出 IR（中间表示）落盘 irFile——IR 只含设计事实（几何/尺寸模式/组件身份/重复结构/文本保真），组件选型应以 IR + 项目组件库清单为准做语义决策（产出语义树后再渲染，勿凭 Figma 图层名手写组件）。传入节点为画布（CANVAS/SECTION）或含多个画板时按画板拆分，每个画板独立输出 .tsx + meta 并附画板清单；非 FRAME 的顶层子节点（如参考截图）跳过并在结果中列出。返回 { tsx, metaFile, meta, irFile } 或拆分时 { frames, outputs, skipped }——meta 内含黑盒节点 childrenSummary（内部文本/子组件/节点总数）；unresolved 列出未映射的组件实例（带主组件名），需逐项处理或说明。样式数值请用 figma_inspect 核对，整体效果用 figma_export_image 查看。仅用于设计稿（还原 UI）；传入原型文件会报错，原型需求用 figma_analyze。',
      inputSchema: {
        url: z.string().describe('Figma 设计稿链接（含 fileKey 和 node-id）'),
      },
    },
    async ({ url }) => call(() => figmaToCode(url)),
  )

  server.registerTool(
    'figma_inspect',
    {
      description:
        '读取 Figma 设计稿节点的视觉规格：列出画板清单，并把每个画板逐节点输出为文本（相对坐标、尺寸、填充/描边色、圆角、间距、内边距、文字字号/字重/颜色/行高），规格文件落盘并返回路径。组件选型以 figma_to_code 的映射结果或 IR 中的组件事实为准；本工具负责视觉数值核对与设计稿笔误排查；配合 figma_export_image 看整体效果。',
      inputSchema: {
        url: z.string().describe('Figma 设计稿链接（含 fileKey 和 node-id）'),
        frameIds: z
          .array(z.string())
          .optional()
          .describe('只输出指定画板（nodeId，横线/冒号格式均可）；缺省输出全部画板'),
        skipRegion: z
          .object({
            left: z.number().optional().describe('跳过相对坐标 x < left 的节点（如左侧导航 190）'),
            top: z.number().optional().describe('跳过相对坐标 y < top 的节点（如顶栏 70）'),
          })
          .optional()
          .describe('跳过壳层区域；缺省不跳过'),
        maxDepth: z.number().optional().describe('递归深度上限'),
        textOnly: z.boolean().optional().describe('只输出 TEXT 行（快速抓文案）'),
      },
    },
    async ({ url, frameIds, skipRegion, maxDepth, textOnly }) =>
      call(() =>
        figmaInspect({
          url,
          ...(frameIds ? { frameIds } : {}),
          ...(skipRegion ? { skipRegion } : {}),
          ...(maxDepth != null ? { maxDepth } : {}),
          ...(textOnly != null ? { textOnly } : {}),
        }),
      ),
  )

  server.registerTool(
    'figma_export_image',
    {
      description:
        '把 Figma 节点（通常是画板）渲染成图片下载到本地，返回文件路径，供宿主直接查看整体布局与页面状态。nodeIds 可取自 figma_inspect 的画板清单。',
      inputSchema: {
        url: z.string().optional().describe('Figma 设计稿链接（含 fileKey）；与 fileKey 二选一'),
        fileKey: z.string().optional().describe('Figma fileKey；与 url 二选一'),
        nodeIds: z.array(z.string()).describe('要导出的节点 id 列表（横线/冒号格式均可）'),
        scale: z.number().optional().describe('缩放倍数，默认 1，最大 4'),
        format: z.enum(['png', 'jpg']).optional().describe('图片格式，默认 png'),
      },
    },
    async ({ url, fileKey, nodeIds, scale, format }) =>
      call(() =>
        figmaExportImage({
          nodeIds,
          ...(url ? { url } : {}),
          ...(fileKey ? { fileKey } : {}),
          ...(scale != null ? { scale } : {}),
          ...(format ? { format } : {}),
        }),
      ),
  )
}
