import Link from 'next/link'

import { CodeLight } from '@/components/site/code-light'
import toolDetailsJson from '@/generated/tool-details.json'
import { DocsToc } from '@/components/site/docs-toc'
import { e2eT, type Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const TOC: Record<Lang, Array<[string, string]>> = {
  zh: [
    ['intro', '它是什么'],
    ['install', '安装'],
    ['broker', '配置 broker'],
    ['hosts', '接入宿主'],
    ['login', '平台登录'],
    ['tools', '工具总览'],
    ['tool-details', '工具详情'],
    ['scenes', '场景编排'],
    ['e2e', 'e2e 证据链上报'],
    ['env', '环境变量参考'],
    ['faq', '常见问题'],
  ],
  en: [
    ['intro', 'What it is'],
    ['install', 'Install'],
    ['broker', 'Configure broker'],
    ['hosts', 'Register with hosts'],
    ['login', 'Platform login'],
    ['tools', 'Tool overview'],
    ['tool-details', 'Tool reference'],
    ['scenes', 'Scene orchestration'],
    ['e2e', 'e2e evidence upload'],
    ['env', 'Env reference'],
    ['faq', 'FAQ'],
  ],
}

const DOM_DOT: Record<string, string> = {
  teambition: '#5e6ad2',
  gitlab: '#fc6d26',
  review: '#4cb782',
  figma: '#a259ff',
  dingtalk: '#0089ff',
  e2e: '#f2994a',
  ops: '#86868b',
  guide: '#86868b',
}

function C({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded-md bg-muted px-1.5 py-px font-mono text-[0.86em]">{children}</code>
  )
}

function Dot({ dom }: { dom: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-semibold">
      <i
        className="inline-block size-2 rounded-[3px]"
        style={{ background: DOM_DOT[dom] ?? '#86868b' }}
      />
      {dom}
    </span>
  )
}

type ToolGroup = { zh: string; en: string; tools: string[] }

/** 工具名 chips；groups 提供时按子标签组块化（teambition/gitlab 行）。 */
function Tools({ list, groups, en }: { list: string[]; groups?: ToolGroup[]; en?: boolean }) {
  if (groups) {
    return (
      <div className="flex flex-col gap-1">
        {groups.map((g) => (
          <details key={g.en} className="group/g">
            <summary className="flex cursor-pointer list-none select-none items-center gap-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-3 shrink-0 transition-transform group-open/g:rotate-90"
              >
                <path d="M6 4l4 4-4 4" />
              </svg>
              {en ? g.en : g.zh} · {g.tools.length}
            </summary>
            <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
              {g.tools.map((t) => (
                <code key={t} className="rounded bg-muted px-1.5 py-px font-mono text-[11.5px]">
                  {t}
                </code>
              ))}
            </div>
          </details>
        ))}
      </div>
    )
  }
  return (
    <span className="flex flex-wrap gap-x-2 gap-y-0.5">
      {list.map((t) => (
        <code key={t} className="rounded bg-muted px-1.5 py-px font-mono text-[11.5px]">
          {t}
        </code>
      ))}
    </span>
  )
}

type ToolParam = { name: string; type: string; required: boolean; description?: string }
type ToolDetail = { name: string; description: string; params: ToolParam[] }
const TOOL_DETAILS = toolDetailsJson as Record<string, ToolDetail[]>

const DOM_LABEL: Record<string, { zh: string; en: string }> = {
  teambition: { zh: 'Teambition', en: 'Teambition' },
  gitlab: { zh: 'GitLab', en: 'GitLab' },
  review: { zh: '代码评审', en: 'Code review' },
  figma: { zh: 'Figma', en: 'Figma' },
  dingtalk: { zh: '钉钉', en: 'DingTalk' },
  ops: { zh: '运维', en: 'Ops' },
  e2e: { zh: 'e2e 证据链', en: 'e2e evidence' },
  guide: { zh: '编排指南', en: 'Orchestration' },
}

/** 单域工具详情表：工具 / 说明 / 入参（数据由 gen-tool-docs 从 mcp 源码生成）。 */
function ToolDetailTable({ dom, en }: { dom: string; en?: boolean }) {
  const tools = TOOL_DETAILS[dom] ?? []
  if (tools.length === 0) return null
  return (
    <div className="my-3">
      <div className="mb-1.5 flex items-baseline gap-2">
        <Dot dom={dom} />
        <span className="text-[13.5px] font-semibold">
          {en ? DOM_LABEL[dom]?.en : DOM_LABEL[dom]?.zh}
        </span>
        <span className="text-[12px] text-muted-foreground">{tools.length}</span>
      </div>
      <DataTable head={en ? ['Tool', 'Description', 'Params'] : ['工具', '说明', '入参']}>
        {tools.map((t) => (
          <tr key={t.name} id={`tool-${t.name}`} className={cn(tr, 'scroll-mt-20')}>
            <td className={cn(td, 'whitespace-nowrap font-mono text-[12px] font-medium')}>
              {t.name}
            </td>
            <td className={cn(td, 'text-[12.5px] leading-relaxed text-muted-foreground')}>
              {t.description}
            </td>
            <td className={cn(td, 'text-[12px] leading-relaxed')}>
              {t.params.length === 0 ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <span className="flex flex-col gap-1">
                  {t.params.map((p) => (
                    <span key={p.name}>
                      <C>{p.name}</C>{' '}
                      <span className="font-mono text-[11px] text-muted-foreground">{p.type}</span>
                      {!p.required && (
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          {en ? 'optional' : '可选'}
                        </span>
                      )}
                      {p.description && (
                        <span className="text-muted-foreground"> — {p.description}</span>
                      )}
                    </span>
                  ))}
                </span>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
    </div>
  )
}

function DataTable({
  head,
  children,
}: {
  head: [string, string, string]
  children: React.ReactNode
}) {
  return (
    <div className="my-3 overflow-hidden rounded-xl border bg-card">
      <table className="w-full border-collapse text-[12.5px]">
        <thead>
          <tr className="border-b">
            {head.map((h) => (
              <th
                key={h}
                scope="col"
                className="px-3.5 py-2.5 text-left text-xs font-medium text-muted-foreground"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

const tr = 'border-b align-top last:border-b-0'
const td = 'px-3.5 py-2.5'

/** 44 工具全表共享数据（zh/en 同构渲染；说明列双语）。 */
const TOOL_ROWS: Array<{
  dom: string
  count: number
  tools: string[]
  groups?: ToolGroup[]
  zh: string
  en: string
}> = [
  {
    dom: 'teambition',
    count: 22,
    tools: [
      'tb_login',
      'tb_list_my_projects',
      'tb_resolve_user_id',
      'tb_get_task',
      'tb_search_sprints',
      'tb_query_tasks',
      'tb_create_task',
      'tb_download_task_files',
      'tb_get_task_comments',
      'tb_download_comment_files',
      'tb_add_task_comment',
      'tb_update_task_status',
      'tb_update_task',
      'tb_update_task_executor',
      'tb_update_defect_reason',
      'tb_list_testplans',
      'tb_get_testplan_cases',
      'tb_create_testplan_group',
      'tb_create_testcase',
      'tb_update_testcase_status',
      'tb_add_testcase_comment',
      'tb_link_testcase_defect',
    ],
    groups: [
      {
        zh: '登录与账号',
        en: 'Account',
        tools: ['tb_login', 'tb_list_my_projects', 'tb_resolve_user_id'],
      },
      {
        zh: '任务与评论',
        en: 'Tasks & comments',
        tools: [
          'tb_get_task',
          'tb_search_sprints',
          'tb_query_tasks',
          'tb_create_task',
          'tb_download_task_files',
          'tb_get_task_comments',
          'tb_download_comment_files',
          'tb_add_task_comment',
          'tb_update_task_status',
          'tb_update_task',
          'tb_update_task_executor',
          'tb_update_defect_reason',
        ],
      },
      {
        zh: '测试计划',
        en: 'Test plans',
        tools: [
          'tb_list_testplans',
          'tb_get_testplan_cases',
          'tb_create_testplan_group',
          'tb_create_testcase',
          'tb_update_testcase_status',
          'tb_add_testcase_comment',
          'tb_link_testcase_defect',
        ],
      },
    ],
    zh: '登录、我的项目（自然语言入口）、姓名→userId（评论 @ 用）、任务/迭代/TQL 批量圈选、创建任务与缺陷（富文本备注）、附件直链下载、评论拉取与直传附件、状态流转、标题/备注/执行人/缺陷原因更新、测试计划与执行用例全链路',
    en: 'login, my projects (natural-language entry), name→userId (for @mentions), task/sprint/TQL batch selection, task & defect creation (rich-text notes), attachment direct links, comment fetch & upload, status transitions, title/notes/executor/defect-reason updates, full test-plan & case workflow',
  },
  {
    dom: 'gitlab',
    count: 9,
    tools: [
      'gl_login',
      'gl_merge_members',
      'gl_list_mrs',
      'gl_create_mr',
      'gl_get_mr',
      'gl_update_mr',
      'gl_list_commits',
      'gl_mr_threads',
      'gl_reply_thread',
    ],
    groups: [
      { zh: '登录与成员', en: 'Account & members', tools: ['gl_login', 'gl_merge_members'] },
      {
        zh: 'MR 管理',
        en: 'MR management',
        tools: ['gl_list_mrs', 'gl_create_mr', 'gl_get_mr', 'gl_update_mr'],
      },
      {
        zh: 'commit 与评审讨论',
        en: 'Commits & threads',
        tools: ['gl_list_commits', 'gl_mr_threads', 'gl_reply_thread'],
      },
    ],
    zh: '登录、可评审成员、跨项目/单项目 MR 列表、创建/查询/更新 MR（标题/描述/指派人/评审人/分支/squash/标签/状态）、commit 列表、评审讨论拉取与回复',
    en: 'login, eligible reviewers, cross/single-project MR lists, create/get/update MR (title/description/assignee/reviewers/branch/squash/labels/state), commit list, review threads fetch & reply',
  },
  {
    dom: 'review',
    count: 1,
    tools: ['review_check_report'],
    zh: 'commit 门禁：对 code review 报告做纯校验（只校验入参，不落盘不执行 git）',
    en: 'commit gate: pure validation of code review reports (input-only; no disk writes, no git)',
  },
  {
    dom: 'figma',
    count: 5,
    tools: ['figma_login', 'figma_analyze', 'figma_to_code', 'figma_inspect', 'figma_export_image'],
    zh: '登录、原型分析（需求澄清）、设计稿确定性转 React（画板自动拆分）、逐节点视觉规格、节点渲染图片',
    en: 'login, prototype analysis (requirement clarification), deterministic design-to-React (auto frame split), per-node visual specs, node render images',
  },
  {
    dom: 'dingtalk',
    count: 2,
    tools: ['dingtalk_login', 'dingtalk_doc'],
    zh: '登录、钉钉文档导出 Markdown',
    en: 'login, DingTalk docs to Markdown export',
  },
  {
    dom: 'e2e',
    count: 1,
    tools: ['e2e_upload_report'],
    zh: 'e2e run 证据链上报管理台（report.json + 附件），已钉钉登录时自动附上报人身份；e2e 追踪页见站点导航',
    en: 'upload e2e run evidence chains to the console (report.json + attachments); attaches uploader identity when DingTalk-logged-in; see the e2e page in the site nav',
  },
  {
    dom: 'ops',
    count: 1,
    tools: ['deploy_queryx'],
    zh: 'SSH 到指定服务器重建 queryx 服务（内部运维）',
    en: 'SSH to a pinned server to rebuild the queryx service (internal ops)',
  },
  {
    dom: 'guide',
    count: 1,
    tools: ['guide_flow'],
    zh: '返回场景编排全文（工具顺序、参数、留痕格式、产物路径）；省略 name 列出全部场景',
    en: 'returns the full playbook for one scene (tool order, params, trace format, artifact paths); omit name to list all scenes',
  },
]

/** 宿主品牌色（H3 扫读锚点）。 */
const HOST_DOT: Record<string, string> = {
  'Claude Code': '#d97757',
  Codex: '#10a37f',
  Cursor: '#005bff',
  opencode: '#86868b',
}

const HOST_NOTE: Record<string, [string, string]> = {
  'Claude Code': ['推荐 CLI', 'recommended CLI'],
  Codex: ['写入 ~/.codex/config.toml', '~/.codex/config.toml'],
  Cursor: ['~/.cursor/mcp.json', '~/.cursor/mcp.json'],
  opencode: ['opencode.json', 'opencode.json'],
}

function HostH3({ name, zh }: { name: string; zh: boolean }) {
  const note = HOST_NOTE[name]
  return (
    <h3 className="mb-2 mt-5 flex items-center gap-1.5 text-[14.5px] font-semibold">
      <i
        className="inline-block size-2 rounded-[3px]"
        style={{ background: HOST_DOT[name] ?? '#86868b' }}
      />
      {name}
      {note ? (
        <span className="font-normal text-muted-foreground">
          {zh ? `（${note[0]}）` : ` (${note[1]})`}
        </span>
      ) : null}
    </h3>
  )
}

export function Docs({ lang }: { lang: Lang }) {
  const t = e2eT[lang]
  const isZh = lang === 'zh'
  const en = lang === 'en'
  const docHome = isZh ? '/docs' : '/en/docs'

  const H2 = ({ id, children }: { id: string; children: React.ReactNode }) => (
    <h2
      id={id}
      className="group/h2 mt-10 mb-3 scroll-mt-20 text-[21px] font-bold tracking-tight first:mt-0"
    >
      <a
        href={`#${id}`}
        className="text-inherit no-underline after:ml-1.5 after:font-mono after:text-[15px] after:font-normal after:text-muted-foreground after:content-['#'] after:opacity-0 after:transition-opacity group-hover/h2:after:opacity-100 hover:after:opacity-100 focus-visible:after:opacity-100"
      >
        {children}
      </a>
    </h2>
  )
  const H3 = ({ children }: { children: React.ReactNode }) => (
    <h3 className="mb-2 mt-5 text-[15.5px] font-semibold">{children}</h3>
  )
  const P = ({ children }: { children: React.ReactNode }) => (
    <p className="my-2 max-w-[60ch] text-[14.5px] leading-[1.8]">{children}</p>
  )
  const A = ({
    href,
    children,
    external,
  }: {
    href: string
    children: React.ReactNode
    external?: boolean
  }) =>
    external ? (
      <a href={href} target="_blank" rel="noopener" className="text-link hover:underline">
        {children}
      </a>
    ) : (
      <Link href={href} className="text-link hover:underline">
        {children}
      </Link>
    )
  const UL = ({ children }: { children: React.ReactNode }) => (
    <ul className="my-2 max-w-[60ch] list-disc space-y-1 pl-[18px] text-[14.5px] leading-[1.8]">
      {children}
    </ul>
  )

  return (
    <div className="mx-auto max-w-5xl px-6 pb-24 pt-8">
      <div className="grid grid-cols-[172px_1fr] items-start gap-11 max-md:grid-cols-1">
        <DocsToc items={TOC[lang]} label={isZh ? '章节' : 'Sections'} />

        <div className="docs-main min-w-0 max-w-[720px]">
          {isZh ? (
            <>
              <H2 id="intro">它是什么</H2>
              <P>
                <C>easywork-mcp</C> 是一个 stdio MCP server：把 Teambition / GitLab / Figma / 钉钉 /
                code review / 规范 commit / e2e 证据链上报封装为 <b>44 个原子工具</b>（43 个域工具 +{' '}
                <C>guide_flow</C>
                场景编排指南），提供给任何支持 MCP 的 AI 编码工具（Claude Code / Codex / Cursor /
                opencode）。
              </P>
              <P>
                工具<b>零流程耦合</b>
                ——每个工具独立可用、显式传参；跨工具的场景流程（批量缺陷修复、测试计划联动、 commit
                门禁等）由 <C>guide_flow</C> 下发编排全文，agent 读一次后自主决策执行。
              </P>

              <H2 id="install">安装</H2>
              <H3>本地安装（推荐）</H3>
              <CodeLight
                code={'$ npm i -g easywork-mcp\n$ # 升级/锁版本：npm i -g easywork-mcp@<version>'}
              />
              <P>
                Node ≥ 20。全局安装后 MCP server 以 <C>easywork-mcp</C> bin
                启动（stdio）。安装后后台检查一次 npm registry 是否有新版（带超时、失败静默、每 6
                小时至多一次），有新版在 stderr 打印升级命令； CI 或{' '}
                <C>EASYWORK_SKIP_UPDATE_CHECK=1</C> 时跳过。
              </P>
              <P>
                建议同时安装配套场景 skills（可选，推荐）：<C>npx easywork-skills install</C>（
                <C>--host</C> 取 claude / codex / cursor / opencode / agents；默认装当前项目，
                <C>--global</C> 装用户级，幂等可重复执行）。装好后场景 description 常驻上下文、命中
                场景才读全文，不再依赖 <C>guide_flow</C>；不装也不影响 MCP 使用。
              </P>
              <H3>npx 免安装试用</H3>
              <CodeLight
                code={'$ npx -y easywork-mcp     # 建议锁版本：npx -y easywork-mcp@<version>'}
              />
              <P>
                仅当宿主进程能直连 <C>registry.npmjs.org</C> 时可用。npx 每次启动都会校验 registry
                包元数据——<b>宿主 sandbox / 受限网络下会在 MCP initialize 前退出</b>（报错走 stderr
                多数宿主不显示，宿主侧只见 <C>connection closed: initialize response</C>）。企业内网
                / sandbox 宿主一律用本地安装。
              </P>

              <H2 id="broker">配置 broker</H2>
              <P>
                唯一必配项：<C>EASYWORK_BROKER_URL</C>——指向 oauth broker 服务（各平台 OAuth 应用 ID
                / GitLab apiBase 等全部由 broker 下发），<b>无需任何本地配置文件</b>。当前部署地址：
                <C>http://10.0.0.119:3001</C>（内网可达）；
                <b>外部试用暂未开放</b>（安装公开 npm 包本身不依赖 broker，仅登录鉴权需要）。
              </P>
              <P>
                各平台登录态全局共享于 <C>~/.easywork/user-token.json</C>（权限
                600、自动刷新，登录一次长期有效）； 存储位置可用 <C>EASYWORK_HOME</C> 覆盖（CI /
                多环境隔离）。
              </P>

              <H2 id="hosts">接入宿主</H2>
              <P>
                优先用各宿主的标准 CLI 注册（<C>&quot;$(which easywork-mcp)&quot;</C> 把 bin
                绝对路径写进宿主配置， 规避 nvm 等版本管理器的 bin 目录不在 GUI 宿主进程 PATH
                里的问题）。
              </P>
              <P>
                命令中的 <C>http://10.0.0.119:3001</C> 是当前部署的 broker
                地址，内网直接可用；外部部署替换为自己的 broker 地址即可。
              </P>
              <HostH3 name="Claude Code" zh />
              <CodeLight
                code={
                  '$ claude mcp add easywork-mcp \\\n    --env EASYWORK_BROKER_URL=http://10.0.0.119:3001 \\\n    -- "$(which easywork-mcp)"'
                }
              />
              <HostH3 name="Codex" zh />
              <CodeLight
                code={
                  '$ codex mcp add easywork-mcp \\\n    --env EASYWORK_BROKER_URL=http://10.0.0.119:3001 \\\n    -- "$(which easywork-mcp)"'
                }
              />
              <HostH3 name="Cursor" zh />
              <CodeLight
                code={
                  '{\n  "mcpServers": {\n    "easywork-mcp": {\n      "command": "/absolute/path/to/bin/easywork-mcp",\n      "env": { "EASYWORK_BROKER_URL": "http://10.0.0.119:3001" }\n    }\n  }\n}'
                }
              />
              <HostH3 name="opencode" zh />
              <P>
                注意 env 字段名是 <C>environment</C>，与其他宿主的 <C>env</C> 不同（官方 schema 实测{' '}
                <C>env</C> 版 invalid）。
              </P>
              <CodeLight
                code={
                  '{\n  "mcp": {\n    "easywork-mcp": {\n      "type": "local",\n      "command": ["/absolute/path/to/bin/easywork-mcp"],\n      "environment": { "EASYWORK_BROKER_URL": "http://10.0.0.119:3001" }\n    }\n  }\n}'
                }
              />
              <H3>通用</H3>
              <P>
                任何支持 stdio MCP server 的客户端：command = 本机 <C>easywork-mcp</C> bin
                绝对路径， env 注入 <C>EASYWORK_BROKER_URL</C>。
              </P>

              <H2 id="login">平台登录</H2>
              <P>
                对应工具返回鉴权失败时，让 agent 调对应 login 工具：会自动向 broker
                取授权链接、打开浏览器完成 OAuth、token 自动落盘（登录一次长期有效）：
              </P>
              <CodeLight
                code={
                  'Teambition  → tb_login\nGitLab      → gl_login\nFigma       → figma_login\n钉钉        → dingtalk_login'
                }
              />

              <H2 id="tools">工具总览</H2>
              <P>
                44 个原子工具（43 个域工具 + <C>guide_flow</C>
                ），按域分组。参考索引，不必读完——agent 按工具 description 自行选用；跨工具流程见{' '}
                <A href="#scenes">场景编排</A>。
              </P>
              <DataTable head={['域', '工具', '说明']}>
                {TOOL_ROWS.map((row) => (
                  <tr key={row.dom} className={tr}>
                    <td className={cn(td, 'whitespace-nowrap')}>
                      <Dot dom={row.dom} /> · {row.count}
                    </td>
                    <td className={td}>
                      <Tools list={row.tools} groups={row.groups} />
                    </td>
                    <td className={cn(td, 'text-[12.5px] leading-relaxed text-muted-foreground')}>
                      {isZh ? row.zh : row.en}
                    </td>
                  </tr>
                ))}
              </DataTable>

              <H2 id="tool-details">工具详情</H2>
              <P>
                44 个工具的用途与完整入参——构建时从 easywork-mcp 源码生成（提取 description 与 zod
                schema），与 agent 实际看到的工具文案同源。
              </P>
              {TOOL_ROWS.map((row) => (
                <ToolDetailTable key={row.dom} dom={row.dom} />
              ))}

              <H2 id="scenes">场景编排</H2>
              <P>
                跨工具场景流程不写死在工具里，统一维护为 skills 约定（Agent Skills
                开放标准）。三个同源通道下发：
              </P>
              <UL>
                <li>
                  <C>initialize instructions</C>：场景索引（每场景一句话，规避宿主截断）；
                </li>
                <li>
                  <C>guide_flow(name)</C>：单场景完整编排全文——tools 是唯一全宿主必达通道；
                </li>
                <li>
                  <C>orchestration://guide</C> resource：全部场景拼接（支持 resources 的宿主）。
                </li>
              </UL>
              <P>
                另有 <C>easywork-skills</C> npm 包（<C>npx easywork-skills install</C>
                ）把场景装进各宿主 skills 目录，获得宿主原生渐进披露；装了 skills 的宿主不再依赖{' '}
                <C>guide_flow</C>。
              </P>
              <DataTable head={['场景', '一句话', '关键工具']}>
                {[
                  [
                    'mr-flow',
                    '评审人选定、MR 创建、评审讨论、TB 留痕与流转',
                    ['gl_merge_members', 'gl_create_mr', 'gl_mr_threads', 'tb_add_task_comment'],
                  ],
                  [
                    'commit-gate',
                    'commit 门禁：review 报告校验 + 规范 commit message',
                    ['review_check_report'],
                  ],
                  [
                    'batch-defect-fix',
                    '一句自然语言批量修缺陷：圈选→分组→worktree 并行→MR→自动流转',
                    ['tb_query_tasks', 'gl_create_mr', 'tb_update_defect_reason'],
                  ],
                  [
                    'testplan',
                    '测试计划回归 + bug 修复后 ad-hoc 真机验证，证据出 report.html',
                    [
                      'tb_get_testplan_cases',
                      'tb_update_testcase_status',
                      'tb_link_testcase_defect',
                    ],
                  ],
                  [
                    'figma-route',
                    'Figma 原型/设计稿判型、确定性转 React、逐节点规格',
                    ['figma_analyze', 'figma_to_code', 'figma_inspect'],
                  ],
                  [
                    'artifact-download',
                    '任务/评论附件直链与图片导出',
                    ['tb_download_task_files', 'tb_download_comment_files'],
                  ],
                ].map(([scene, desc, tools]) => (
                  <tr key={scene as string} className={tr}>
                    <td className={cn(td, 'whitespace-nowrap font-mono text-xs leading-relaxed')}>
                      <Link href={`/skills/${scene}/SKILL.md`} className="text-link hover:underline">
                        {scene}
                      </Link>
                    </td>
                    <td className={cn(td, 'text-[12.5px] leading-relaxed text-muted-foreground')}>
                      {desc}
                    </td>
                    <td className={td}>
                      <Tools list={tools as string[]} />
                    </td>
                  </tr>
                ))}
              </DataTable>

              <P>
                场景全文按文件浏览见顶部 <A href="/skills">Skills</A> 菜单（与仓库 skills/ 目录同源）。
              </P>

              <H2 id="e2e">e2e 证据链上报</H2>
              <P>
                e2e 执行产物（<C>.yunqudev/e2e/&lt;runId&gt;/</C>：report.json + summary.md +
                attachments/） 除本地渲染（<C>npx easywork-e2e-report &lt;run目录&gt;</C>）与
                Teambition 评论交付外，还可整体上报到 easywork 管理台（<C>apps/console</C>）入库：
              </P>
              <CodeLight
                code={
                  'e2e_upload_report（示意）\n  runDir: .yunqudev/e2e/20261229-100000-a1b2\n  visibility: public        # 缺省 internal\n→ 已入库 · 追踪页可见（示意输出）'
                }
              />
              <UL>
                <li>
                  服务端按 <C>REPORT_SCHEMA v1</C> 强校验，重复上报按 runId 覆盖修正；
                </li>
                <li>已钉钉登录时自动附上报人身份（头像 + 名称展示在追踪页）；未登录则匿名上报；</li>
                <li>
                  <C>visibility=public</C>{' '}
                  才出现在公网追踪页（当前部署默认内网，公网开放是部署开关）；
                </li>
                <li>
                  上报零配置：管理台与 broker 同机部署（端口 <C>3100</C>
                  ），地址由 broker 配置自动推导；<C>EASYWORK_CONSOLE_URL</C> 可覆盖。
                </li>
              </UL>

              <H2 id="env">环境变量参考</H2>
              <DataTable head={['变量', '谁用', '说明']}>
                {[
                  [
                    'EASYWORK_BROKER_URL',
                    'MCP server',
                    <>唯一必配。oauth broker 地址（各平台 OAuth 配置由 broker 下发）</>,
                  ],
                  [
                    'EASYWORK_HOME',
                    'MCP server',
                    <>
                      登录态目录，默认 <C>~/.easywork</C>（CI/多环境隔离用）
                    </>,
                  ],
                  [
                    'EASYWORK_SKIP_UPDATE_CHECK',
                    'MCP server',
                    <>
                      <C>1</C> 跳过新版检查（CI 建议）
                    </>,
                  ],
                  [
                    'EASYWORK_CONSOLE_URL',
                    'e2e_upload_report',
                    <>
                      可选覆盖管理台地址——缺省自动取 broker 主机 + 端口 <C>3100</C>
                      （上报零配置）
                    </>,
                  ],
                  [
                    'EASYWORK_TRANSPORT',
                    'MCP server（remote 模式）',
                    <>
                      <C>http</C> 启用 HTTP 传输（缺省 stdio）
                    </>,
                  ],
                  [
                    'EASYWORK_PORT',
                    'MCP server（remote 模式）',
                    <>
                      HTTP 监听端口，默认 <C>3002</C>
                    </>,
                  ],
                  [
                    'EASYWORK_PUBLIC_URL',
                    'MCP server（remote 模式）',
                    <>
                      服务对外可达地址（oauth 模式校验 audience、登录回调用），缺省{' '}
                      <C>http://127.0.0.1:&lt;port&gt;</C>
                    </>,
                  ],
                  [
                    'EASYWORK_AUTH_MODE',
                    'MCP server（remote 模式）',
                    <>
                      <C>oauth</C>（broker JWKS 本地校验）/ <C>personal</C>（broker
                      远程校验，按人隔离）/ <C>static</C>（配 EASYWORK_HTTP_TOKEN）/ 缺省{' '}
                      <C>none</C>
                    </>,
                  ],
                  [
                    'EASYWORK_HTTP_TOKEN',
                    'MCP server（remote 模式）',
                    <>static 模式的固定访问 token（设置即隐含 static）</>,
                  ],
                  [
                    'EASYWORK_ALLOWED_ORIGINS',
                    'MCP server（remote 模式）',
                    <>CORS 允许来源白名单（逗号分隔，跨源浏览器客户端需要）</>,
                  ],
                ].map(([v, who, desc]) => (
                  <tr key={v as string} className={tr}>
                    <td className={cn(td, 'whitespace-nowrap font-mono text-xs leading-relaxed')}>
                      {v}
                    </td>
                    <td
                      className={cn(
                        td,
                        'whitespace-nowrap text-xs text-muted-foreground leading-relaxed',
                      )}
                    >
                      {who}
                    </td>
                    <td className={cn(td, 'text-[12.5px] leading-relaxed text-muted-foreground')}>
                      {desc}
                    </td>
                  </tr>
                ))}
              </DataTable>

              <H2 id="faq">常见问题</H2>
              <H3>npx 启动报 connection closed？</H3>
              <P>
                宿主 sandbox / 受限网络连不上 registry.npmjs.org，npx
                校验元数据失败即退出。改用本地安装 （<C>npm i -g easywork-mcp</C> + bin
                绝对路径注册）。
              </P>
              <H3>工具返回鉴权失败？</H3>
              <P>
                让 agent 调对应 login 工具重新走 OAuth——token
                自动刷新，登录一次长期有效；多平台登录态同居一个文件互不影响。
              </P>
              <H3>多台机器 / CI 怎么共享登录态？</H3>
              <P>
                <C>EASYWORK_HOME</C> 指向同一目录（或 CI 上注入同一份 user-token.json）。remote
                模式（HTTP 传输）下 token 只存会话内存、不落盘。
              </P>
              <H3>场景执行不对 / 工具改名？</H3>
              <P>
                场景正文以 <C>guide_flow</C>{' '}
                实时下发，永远与仓库约定同源；契约测试兜底工具改名（改名走别名期）。 宿主装了
                easywork-skills 的，重跑 <C>npx easywork-skills install</C> 更新本地副本。
              </P>
            </>
          ) : (
            <EnDoc H2={H2} H3={H3} P={P} UL={UL} A={A} C={C} />
          )}

          <p className="mt-7 text-[13px] text-muted-foreground">
            {isZh ? '更多实现细节见 GitHub 仓库：' : 'Implementation details in the GitHub repo: '}
            <A external href="https://github.com/HarrisonWellsjeb/easywork">
              HarrisonWellsjeb/easywork
            </A>
            {' · npm: '}
            <A external href="https://www.npmjs.com/package/easywork-mcp">
              easywork-mcp
            </A>
          </p>
        </div>
      </div>
    </div>
  )
}

/** en 文档正文（与 zh 同构）。 */
function EnDoc({
  H2,
  H3,
  P,
  UL,
  A,
  C,
}: {
  H2: (p: { id: string; children: React.ReactNode }) => React.ReactElement
  H3: (p: { children: React.ReactNode }) => React.ReactElement
  P: (p: { children: React.ReactNode }) => React.ReactElement
  UL: (p: { children: React.ReactNode }) => React.ReactElement
  A: (p: { href: string; children: React.ReactNode; external?: boolean }) => React.ReactElement
  C: (p: { children: React.ReactNode }) => React.ReactElement
}) {
  return (
    <>
      <H2 id="intro">What it is</H2>
      <P>
        <C>easywork-mcp</C> is a stdio MCP server that wraps Teambition / GitLab / Figma / DingTalk
        / code review / conventional commits / e2e evidence upload into <b>44 atomic tools</b> (43
        domain tools + the <C>guide_flow</C> orchestration guide) for any MCP-capable AI coding tool
        (Claude Code / Codex / Cursor / opencode).
      </P>
      <P>
        Tools are <b>flow-decoupled</b> — each is independently usable with explicit params;
        cross-tool scene flows (batch defect fix, test-plan sync, commit gate) are shipped by{' '}
        <C>guide_flow</C> as a playbook the agent reads once and then executes on its own.
      </P>

      <H2 id="install">Install</H2>
      <H3>Local install (recommended)</H3>
      <CodeLight
        code={'$ npm i -g easywork-mcp\n$ # upgrade/pin: npm i -g easywork-mcp@<version>'}
        copyLabel="Copy"
        copiedText="Copied"
        failedText="Copy failed"
      />
      <P>
        Node ≥ 20. After a global install the MCP server starts from the <C>easywork-mcp</C> bin
        (stdio). It checks npm registry for a newer version in the background (timeout-bounded,
        silent on failure, at most once per 6h) and prints the upgrade command to stderr; CI or{' '}
        <C>EASYWORK_SKIP_UPDATE_CHECK=1</C> skips it.
      </P>
      <P>
        Recommended companion: install the scene skills too — <C>npx easywork-skills install</C> (
        <C>--host</C> claude / codex / cursor / opencode / agents; project-level by default,{' '}
        <C>--global</C> for user-level, idempotent). Installed hosts get native progressive
        disclosure — scene descriptions stay in context, the full playbook is read on demand — and
        no longer need <C>guide_flow</C>; without it the MCP works exactly the same.
      </P>
      <H3>npx trial without install</H3>
      <CodeLight
        code={'$ npx -y easywork-mcp     # pin: npx -y easywork-mcp@<version>'}
        copyLabel="Copy"
        copiedText="Copied"
        failedText="Copy failed"
      />
      <P>
        Works only when the host process can reach <C>registry.npmjs.org</C>. npx validates registry
        metadata on every start —{' '}
        <b>on sandboxed / restricted hosts it exits before MCP initialize</b> (the error goes to
        stderr which most hosts hide; you only see <C>connection closed: initialize response</C>).
        On corporate networks / sandboxed hosts always use a local install.
      </P>

      <H2 id="broker">Configure broker</H2>
      <P>
        The only required setting: <C>EASYWORK_BROKER_URL</C> — points at the oauth broker
        (per-platform OAuth app ids / GitLab apiBase are all served by the broker),{' '}
        <b>no local config files needed</b>. Current deployment: <C>http://10.0.0.119:3001</C>{' '}
        (intranet); <b>external trial is not available yet</b> — installing the public npm package
        itself does not depend on the broker, only the login flow does.
      </P>
      <P>
        Per-platform login tokens are shared globally at <C>~/.easywork/user-token.json</C> (mode
        600, auto refresh, login once); override the location with <C>EASYWORK_HOME</C> (CI /
        multi-env isolation).
      </P>

      <H2 id="hosts">Register with hosts</H2>
      <P>
        Prefer each host's standard CLI (<C>&quot;$(which easywork-mcp)&quot;</C> writes the
        absolute bin path into the host config, avoiding version-manager bin dirs missing from GUI
        host PATH).
      </P>
      <P>
        The broker URL in the commands (<C>http://10.0.0.119:3001</C>) is the current deployment —
        reachable on the intranet; external deployments substitute their own broker URL.
      </P>
      <HostH3 name="Claude Code" zh={false} />
      <CodeLight
        code={
          '$ claude mcp add easywork-mcp \\\n    --env EASYWORK_BROKER_URL=http://10.0.0.119:3001 \\\n    -- "$(which easywork-mcp)"'
        }
        copyLabel="Copy"
        copiedText="Copied"
        failedText="Copy failed"
      />
      <HostH3 name="Codex" zh={false} />
      <CodeLight
        code={
          '$ codex mcp add easywork-mcp \\\n    --env EASYWORK_BROKER_URL=http://10.0.0.119:3001 \\\n    -- "$(which easywork-mcp)"'
        }
        copyLabel="Copy"
        copiedText="Copied"
        failedText="Copy failed"
      />
      <HostH3 name="Cursor" zh={false} />
      <CodeLight
        code={
          '{\n  "mcpServers": {\n    "easywork-mcp": {\n      "command": "/absolute/path/to/bin/easywork-mcp",\n      "env": { "EASYWORK_BROKER_URL": "http://10.0.0.119:3001" }\n    }\n  }\n}'
        }
        copyLabel="Copy"
        copiedText="Copied"
        failedText="Copy failed"
      />
      <HostH3 name="opencode" zh={false} />
      <P>
        The env field is named <C>environment</C>, unlike other hosts' <C>env</C> (verified against
        the official schema).
      </P>
      <CodeLight
        code={
          '{\n  "mcp": {\n    "easywork-mcp": {\n      "type": "local",\n      "command": ["/absolute/path/to/bin/easywork-mcp"],\n      "environment": { "EASYWORK_BROKER_URL": "http://10.0.0.119:3001" }\n    }\n  }\n}'
        }
        copyLabel="Copy"
        copiedText="Copied"
        failedText="Copy failed"
      />

      <H2 id="login">Platform login</H2>
      <P>
        When a tool returns an auth error, have the agent call the matching login tool: it fetches
        the authorize URL from the broker, opens the browser for OAuth, and stores the token
        automatically.
      </P>
      <CodeLight
        code={
          'Teambition  → tb_login\nGitLab      → gl_login\nFigma       → figma_login\nDingTalk    → dingtalk_login'
        }
        copyLabel="Copy"
        copiedText="Copied"
        failedText="Copy failed"
      />

      <H2 id="tools">Tool overview</H2>
      <P>
        44 atomic tools (43 domain tools + <C>guide_flow</C>), grouped by domain. A reference index
        — no need to read it all: the agent picks tools by their descriptions; cross-tool flows in{' '}
        <A href="#scenes">scene orchestration</A>.
      </P>
      <DataTable head={['Domain', 'Tools', 'Notes']}>
        {TOOL_ROWS.map((row) => (
          <tr key={row.dom} className={tr}>
            <td className={cn(td, 'whitespace-nowrap')}>
              <Dot dom={row.dom} /> · {row.count}
            </td>
            <td className={td}>
              <Tools list={row.tools} groups={row.groups} en />
            </td>
            <td className={cn(td, 'text-[12.5px] leading-relaxed text-muted-foreground')}>
              {row.en}
            </td>
          </tr>
        ))}
      </DataTable>

      <H2 id="tool-details">Tool reference</H2>
      <P>
        Every tool's purpose and full input schema, generated from the easywork-mcp source at build
        time (descriptions and zod schemas). Descriptions stay in Chinese as authored — they are the
        exact strings the agent sees.
      </P>
      {TOOL_ROWS.map((row) => (
        <ToolDetailTable key={row.dom} dom={row.dom} en />
      ))}

      <H2 id="scenes">Scene orchestration</H2>
      <P>
        Cross-tool scene flows live as skills conventions (Agent Skills open standard), not
        hard-coded in tools. Three same-source channels:
      </P>
      <UL>
        <li>
          <C>initialize instructions</C>: scene index (one line per scene, host-truncation safe);
        </li>
        <li>
          <C>guide_flow(name)</C>: full playbook for one scene — tools are the only channel every
          host supports;
        </li>
        <li>
          <C>orchestration://guide</C> resource: all scenes concatenated (hosts with resources
          support).
        </li>
      </UL>
      <P>
        Also <C>easywork-skills</C> npm package (<C>npx easywork-skills install</C>) installs scenes
        into host skill directories for native progressive disclosure; hosts with skills installed
        no longer need <C>guide_flow</C>.
      </P>
      <P>
        Browse the full playbooks file-by-file under the <A href="/en/skills">Skills</A> menu
        (same-source with the repo skills/ directory).
      </P>

      <H2 id="e2e">e2e evidence upload</H2>
      <P>
        e2e run artifacts (<C>.yunqudev/e2e/&lt;runId&gt;/</C>: report.json + summary.md +
        attachments/) can be uploaded whole to the easywork console (<C>apps/console</C>):
      </P>
      <CodeLight
        code={
          'e2e_upload_report (illustrative)\n  runDir: .yunqudev/e2e/20261229-100000-a1b2\n  visibility: public        # default internal\n→ stored · visible on the console (illustrative output)'
        }
        copyLabel="Copy"
        copiedText="Copied"
        failedText="Copy failed"
      />
      <UL>
        <li>
          Server validates against <C>REPORT_SCHEMA v1</C>; re-uploads overwrite by runId;
        </li>
        <li>
          DingTalk-logged-in agents attach uploader identity (avatar + name shown on the console);
          anonymous otherwise;
        </li>
        <li>
          Only <C>visibility=public</C> runs appear on the public console (intranet-only by
          default);
        </li>
        <li>
          Zero-config upload: the console shares the broker host (port <C>3100</C>) and the address
          is derived automatically; <C>EASYWORK_CONSOLE_URL</C> overrides.
        </li>
      </UL>

      <H2 id="env">Env reference</H2>
      <DataTable head={['Variable', 'Used by', 'Notes']}>
        {[
          ['EASYWORK_BROKER_URL', 'MCP server', <>Required. oauth broker URL</>],
          [
            'EASYWORK_HOME',
            'MCP server',
            <>
              Token dir, default <C>~/.easywork</C>
            </>,
          ],
          [
            'EASYWORK_SKIP_UPDATE_CHECK',
            'MCP server',
            <>
              <C>1</C> skips update check (CI)
            </>,
          ],
          [
            'EASYWORK_CONSOLE_URL',
            'e2e_upload_report',
            <>
              Optional console URL override — defaults to the broker host + port <C>3100</C>{' '}
              (zero-config upload)
            </>,
          ],
          [
            'EASYWORK_TRANSPORT',
            'MCP server (remote mode)',
            <>
              <C>http</C> enables HTTP transport (default stdio)
            </>,
          ],
          [
            'EASYWORK_PORT',
            'MCP server (remote mode)',
            <>
              HTTP listen port, default <C>3002</C>
            </>,
          ],
          [
            'EASYWORK_PUBLIC_URL',
            'MCP server (remote mode)',
            <>
              Public address of the server (oauth audience check, login callbacks); default{' '}
              <C>http://127.0.0.1:&lt;port&gt;</C>
            </>,
          ],
          [
            'EASYWORK_AUTH_MODE',
            'MCP server (remote mode)',
            <>
              <C>oauth</C> (local broker JWKS verify) / <C>personal</C> (broker remote verify,
              per-user pools) / <C>static</C> (set EASYWORK_HTTP_TOKEN) / default <C>none</C>
            </>,
          ],
          [
            'EASYWORK_HTTP_TOKEN',
            'MCP server (remote mode)',
            <>Fixed access token for static mode (setting it implies static)</>,
          ],
          [
            'EASYWORK_ALLOWED_ORIGINS',
            'MCP server (remote mode)',
            <>CORS origin allowlist (comma-separated, for cross-origin browser clients)</>,
          ],
        ].map(([v, who, desc]) => (
          <tr key={v as string} className={tr}>
            <td className={cn(td, 'whitespace-nowrap font-mono text-xs leading-relaxed')}>{v}</td>
            <td
              className={cn(td, 'whitespace-nowrap text-xs text-muted-foreground leading-relaxed')}
            >
              {who}
            </td>
            <td className={cn(td, 'text-[12.5px] leading-relaxed text-muted-foreground')}>
              {desc}
            </td>
          </tr>
        ))}
      </DataTable>

      <H2 id="faq">FAQ</H2>
      <H3>npx exits with connection closed?</H3>
      <P>
        The host sandbox cannot reach registry.npmjs.org. Use a local install (
        <C>npm i -g easywork-mcp</C> + absolute bin path registration).
      </P>
      <H3>Tools return auth errors?</H3>
      <P>
        Have the agent call the matching login tool — tokens refresh automatically and persist
        across sessions.
      </P>
      <H3>Sharing tokens across machines / CI?</H3>
      <P>
        Point <C>EASYWORK_HOME</C> at the same directory (or inject the same user-token.json in CI).
        In remote (HTTP transport) mode tokens stay in session memory only.
      </P>
      <H3>Scene misbehaves / tools renamed?</H3>
      <P>
        Playbooks are served live by <C>guide_flow</C>, always in sync with the repo; a conformance
        test guards renames (renames go through an alias window). If the host has easywork-skills
        installed, re-run
        <C> npx easywork-skills install</C>.
      </P>
    </>
  )
}
