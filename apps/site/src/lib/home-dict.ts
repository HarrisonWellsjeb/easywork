import type { Lang } from '@/lib/i18n'

/** 营销首页全量文案与结构化数据（zh/en）。 */

export interface HomeDict {
  title: string
  desc: string
  hero: {
    h1: [string, string]
    sub: string
    cta: string
    cmd: string
    copyLabel: string
    copied: string
    platforms: string[]
    hostsNote: string
    hosts: string
  }
  proof: {
    h2: string
    p: string
    windowTitle: string
    issueId: string
    statusPill: string
    issueTitle: string
    timeline: Array<{
      who: string
      when: string
      phase?: string
      ok?: boolean
      sys?: boolean
      body: string
      codes?: string[]
      table?: { head: [string, string, string]; rows: Array<[string, string, string]> }
      after?: string
      attach?: string
      sysline?: string
    }>
    fields: Array<[string, string]>
    caption: string
  }
  setup: {
    h2: string
    p: string
    steps: Array<{ h3: string; p: string; title: string; code: string; more: string; moreHref: string }>
  }
  copyLabel: string
  copied: string
  scenes: {
    h2: string
    p: string
    board: Array<{ dot: string; head: string; cards: Array<{ t: string; id: string; tag: string; tagOk?: boolean }> }>
    db: {
      name: string
      count: string
      head: [string, string, string]
      rows: Array<{ dom: string; dot: string; tools: string[]; desc: string; href?: string; hrefLabel?: string }>
    }
    caption: string
    toolsHref: string
    toolsLabel: string
  }
  orchestration: {
    h2: string
    p: string
    windowTitle: string
    user: string
    lines: Array<{ parts: Array<{ tool?: string; ok?: string; text?: string }> }>
    sys: string
    done: string
    captionPre: string
    captionPost: string
    scenesHref: string
    scenesLabel: string
  }
  closing: { h2: string; p: string; docsCta: string; docsHref: string }
  footer: {
    cols: Array<{ h: string; links: Array<[string, string]> }>
    legal: string
    note: string
  }
}

const zh: HomeDict = {
  title: 'easywork · 研发协作，agent 全链路跑完',
  desc: 'easywork 把 Teambition / GitLab / Figma / 钉钉 / e2e 证据链封装为 44 个原子 MCP 工具，你的 AI 编码工具自行编排研发全链路：领任务、修复、MR、评审、留痕、自动流转、测试追踪。',
  hero: {
    h1: ['研发协作，', 'agent 全链路跑完'],
    sub: 'easywork 把 Teambition / GitLab / Figma / 钉钉 / e2e 证据链封装成 44 个原子 MCP 工具——你的 AI 编码工具自己编排：领任务、修复、MR、评审、留痕、流转、测试追踪。',
    cta: '开始接入',
    cmd: 'npx -y easywork-mcp',
    copyLabel: '复制',
    copied: '已复制 ✓',
    platforms: ['Teambition', 'GitLab', 'Figma', '钉钉'],
    hostsNote: '接进 ',
    hosts: 'Claude Code · Codex · Cursor · opencode',
  },
  proof: {
    h2: '一条真实缺陷任务的完整一生',
    p: 'OYUZ-2058：agent 在真实 PolarDB-X 5.4.22 上定位根因、真机验证修复、跨两个仓库提交 MR，合并后任务由 webhook 自动流转。以下内容节选自任务的真实评论。',
    windowTitle: 'OYUZ-2058 · easywork-mcp · Teambition',
    issueId: 'OYUZ-2058',
    statusPill: '已流转',
    issueTitle: 'PolarDB-X 执行计划审核规则在真实实例上不命中',
    timeline: [
      {
        who: 'agent',
        when: '12-18 14:32',
        phase: '定位',
        body: '真机 PolarDB-X 5.4.22 验证：EXPLAIN FORMAT=TRADITIONAL 只返回 LOGICAL EXECUTIONPLAN，缺 type / Extra 列，4 条规则 0/4 命中。改用 PolarDB-X 扩展语法 EXPLAIN EXECUTE 可取到全部特征列。',
        codes: ['EXPLAIN FORMAT=TRADITIONAL', 'type', 'Extra', 'EXPLAIN EXECUTE'],
      },
      {
        who: 'agent',
        when: '12-18 15:07',
        phase: '验证',
        ok: true,
        body: 'MySQL 8.4.3 对照组结果一致，无误报。',
        table: {
          head: ['审核规则', '修复前', '修复后'],
          rows: [
            ['不建议使用文件排序', '0 / 4', '4 / 4 命中'],
            ['不建议使用临时表', '0 / 4', '4 / 4 命中'],
            ['避免索引跳跃扫描', '0 / 4', '4 / 4 命中'],
            ['不建议全索引扫描', '0 / 4', '4 / 4 命中'],
          ],
        },
      },
      {
        who: 'agent',
        when: '12-18 15:41',
        phase: 'MR',
        ok: true,
        body: '!146（parsers）+ !1562（queryx）已创建，@刘成龙 评审。分支 fix-6.1.0-OYUZ-2058-explain → release-6.1.0。',
        codes: ['!146', '!1562', 'fix-6.1.0-OYUZ-2058-explain', 'release-6.1.0'],
        attach: 'e2e 报告 · report.html（截图 / 录屏 / EXPLAIN 原文）',
      },
      { who: '系统', when: '12-18 16:02', sys: true, body: '', sysline: 'webhook：MR 已合并，任务自动流转 → 已合并' },
    ],
    fields: [
      ['迭代', '6.1.0'],
      ['类型', '缺陷'],
      ['执行人', 'agent'],
      ['评审人', '刘成龙'],
      ['平台', 'PolarDB-X'],
      ['分支', 'fix-…-explain'],
      ['评论', '12 条留痕'],
    ],
    caption: '真实记录节选 · 任务 OYUZ-2058 · 全程 Teambition / GitLab 留痕，非演示编造',
  },
  setup: {
    h2: '三步接入，唯一必配一个地址',
    p: '各平台 OAuth 免登，登录态全局共享自动刷新——没有本地配置文件。',
    steps: [
      {
        h3: '全局安装',
        p: 'Node ≥ 20，升级锁版本。',
        title: 'Terminal',
        code: '$ npm i -g easywork-mcp\n✓ added 1 package in 2s',
        more: 'npx 免安装试用与 sandbox 限制 →',
        moreHref: '/docs/#install',
      },
      {
        h3: '注册到宿主',
        p: '用宿主标准 CLI，bin 绝对路径写进宿主配置。',
        title: 'Claude Code',
        code: '$ claude mcp add easywork-mcp \\\n    --env EASYWORK_BROKER_URL=<broker> \\\n    -- "$(which easywork-mcp)"',
        more: '其他宿主：Codex · Cursor · opencode · 全部配置 →',
        moreHref: '/docs/#hosts',
      },
      {
        h3: '让 agent 登录',
        p: 'agent 调 login 工具，浏览器授权，token 自动刷新。',
        title: 'agent',
        code: '$ agent 调用 tb_login\n✓ 登录成功 · gitlab / figma / dingtalk 同理',
        more: '各平台登录详情 →',
        moreHref: '/docs/#login',
      },
    ],
  },
  copyLabel: '复制',
  copied: '已复制 ✓',
  scenes: {
    h2: '管理界面你来看，动作 agent 来做',
    p: 'Teambition 任务流就是 agent 的看板；44 个原子工具是它的操作面板。',
    board: [
      {
        dot: '#8a8f98',
        head: '待处理 · 2',
        cards: [
          { t: '工作台审核规则筛选 PolarDB-X 只显示 1 条', id: 'OYUZ-2061', tag: '缺陷' },
          { t: '分片表深度审核不支持 EXPLAIN EXECUTE', id: 'OYUZ-2063', tag: '缺陷' },
        ],
      },
      {
        dot: '#f2994a',
        head: '修复中 · 1',
        cards: [{ t: '批量缺陷修复：610 迭代我名下待修缺陷', id: 'OYUZ-2060', tag: 'agent' }],
      },
      {
        dot: '#4cb782',
        head: '已合并 · 3',
        cards: [
          { t: 'PolarDB-X 执行计划审核规则不命中', id: 'OYUZ-2058', tag: '已流转', tagOk: true },
          { t: '评审意见自动回帖与 MR 描述补全', id: 'OYUZ-2049', tag: '已流转', tagOk: true },
        ],
      },
    ],
    db: {
      name: '工具库 · All tools',
      count: '44 个原子工具',
      head: ['域', '代表工具', '干什么'],
      rows: [
        { dom: 'teambition', dot: '#5e6ad2', tools: ['tb_query_tasks', 'tb_create_mr'], desc: 'TQL 批量圈选任务、迭代、评论留痕、状态流转' },
        { dom: 'gitlab', dot: '#fc6d26', tools: ['gl_create_mr', 'gl_mr_threads'], desc: '跨项目 MR、评审讨论拉取与回复' },
        { dom: 'review', dot: '#4cb782', tools: ['review_check_report'], desc: 'commit 门禁：review 报告校验' },
        { dom: 'figma', dot: '#a259ff', tools: ['figma_to_code', 'figma_inspect'], desc: '设计稿确定性转 React、逐节点规格' },
        { dom: 'dingtalk', dot: '#0089ff', tools: ['dingtalk_doc'], desc: '钉钉文档导出 Markdown' },
        { dom: 'e2e', dot: '#f2994a', tools: ['e2e_upload_report'], desc: 'e2e 证据链上报管理台：e2e 页展示、跨 run 聚合', href: '/e2e', hrefLabel: 'e2e 页展示' },
        { dom: 'guide', dot: '#86868b', tools: ['guide_flow'], desc: '下发场景编排全文：工具顺序、参数、留痕格式' },
      ],
    },
    caption: '面板任务数据合成示意 · 工具清单真实，全部 44 个见',
    toolsHref: '/docs/#tools',
    toolsLabel: '文档 · 工具总览',
  },
  orchestration: {
    h2: '批量缺陷修复，一句自然语言起步',
    p: '场景编排约定与实现分离：agent 读一次编排（guide_flow），之后自主决策执行。以下为合成示意会话。',
    windowTitle: 'claude code · easywork-mcp · 合成示意',
    user: '把 610 迭代我名下的缺陷批量修掉',
    lines: [
      { parts: [{ tool: 'guide_flow' }, { text: "('batch-defect-fix') — 读入编排全文，开始自主执行" }] },
      { parts: [{ tool: 'tb_search_sprints' }, { text: ' "610" → ' }, { ok: '610 迭代' }, { text: '（id 64f0…）' }] },
      { parts: [{ tool: 'tb_query_tasks' }, { text: ' TQL: sprintId=… AND isDone=false AND sfcId=缺陷 AND 只看我 → ' }, { ok: '12 个缺陷' }] },
      { parts: [{ text: '按改动面分组 → ' }, { ok: '3 组' }, { text: '（parsers 规则 / 工作台前端 / 后端审核流）→ git worktree ×3 并行' }] },
      { parts: [{ tool: 'gl_create_mr' }, { text: ' !145 !146 !147（标题含全部短编号）· 每组单 commit 单 MR' }] },
      { parts: [{ tool: 'gl_reply_thread' }, { text: ' 评审意见回帖 · ' }, { tool: 'tb_add_task_comment' }, { text: ' 逐任务留痕' }] },
    ],
    sys: 'webhook: 3 个 MR 全部合并 → 12 个任务自动流转',
    done: '✓ 12 个缺陷全部修复合并，任务已自动流转 · 全程 Teambition / GitLab 留痕',
    captionPre: "guide_flow('batch-defect-fix') 下发完整编排 · ",
    captionPost: ' · 会话为合成示意',
    scenesHref: '/docs/#scenes',
    scenesLabel: '场景库还有：测试计划联动 / Figma 设计稿转码 / commit 门禁',
  },
  closing: { h2: '今晚，让它跑完一件研发的事。', p: '一次安装，四个平台，agent 全链路。', docsCta: '看文档教程', docsHref: '/docs' },
  footer: {
    cols: [
      {
        h: '产品',
        links: [
          ['接入指南', '/#setup'],
          ['场景编排', '/#orchestration'],
          ['e2e 管理台', '/e2e'],
          ['文档教程', '/docs'],
          ['easywork-mcp · npm', 'https://www.npmjs.com/package/easywork-mcp'],
        ],
      },
      {
        h: '资源',
        links: [
          ['GitHub', 'https://github.com/HarrisonWellsjeb/easywork'],
          ['easywork-skills · npm', 'https://www.npmjs.com/package/easywork-skills'],
          ['仓库根 README', 'https://github.com/HarrisonWellsjeb/easywork#readme'],
        ],
      },
    ],
    legal: '© 2026 easywork · 研发协作，agent 全链路跑完',
    note: 'issue 面板为真实任务 OYUZ-2058 评论节选 · 看板卡片为合成示意',
  },
}

const en: HomeDict = {
  title: 'easywork · Your R&D loop, finished by your agent',
  desc: 'easywork wraps Teambition / GitLab / Figma / DingTalk / e2e evidence into 44 atomic MCP tools. Your AI coding tool orchestrates the full R&D loop: tasks, fixes, MRs, reviews, traces, auto transitions, test tracking.',
  hero: {
    h1: ['Your R&D loop, ', 'finished end-to-end by your agent'],
    sub: 'easywork wraps Teambition / GitLab / Figma / DingTalk / e2e evidence into 44 atomic MCP tools — your AI coding tool orchestrates them: tasks, fixes, MRs, reviews, traces, transitions, test tracking.',
    cta: 'Get started',
    cmd: 'npx -y easywork-mcp',
    copyLabel: 'Copy',
    copied: 'Copied ✓',
    platforms: ['Teambition', 'GitLab', 'Figma', 'DingTalk'],
    hostsNote: 'works with ',
    hosts: 'Claude Code · Codex · Cursor · opencode',
  },
  proof: {
    h2: 'The full life of one real defect',
    p: 'OYUZ-2058: your agent reproduces on real PolarDB-X 5.4.22, verifies the fix on the real instance, opens MRs across two repos — and the task transitions automatically after merge. Excerpts below are real task comments.',
    windowTitle: 'OYUZ-2058 · easywork-mcp · Teambition',
    issueId: 'OYUZ-2058',
    statusPill: 'Transitioned',
    issueTitle: 'PolarDB-X execution-plan audit rules never match on real instance',
    timeline: [
      {
        who: 'agent',
        when: '12-18 14:32',
        phase: 'Diagnose',
        body: 'On real PolarDB-X 5.4.22: EXPLAIN FORMAT=TRADITIONAL returns LOGICAL EXECUTIONPLAN only — missing type / Extra columns, rules hit 0/4. Switching to the PolarDB-X extension EXPLAIN EXECUTE captures all feature columns.',
        codes: ['EXPLAIN FORMAT=TRADITIONAL', 'type', 'Extra', 'EXPLAIN EXECUTE'],
      },
      {
        who: 'agent',
        when: '12-18 15:07',
        phase: 'Verify',
        ok: true,
        body: 'MySQL 8.4.3 control group agrees — no false positives.',
        table: {
          head: ['Audit rule', 'Before', 'After'],
          rows: [
            ['No filesort', '0 / 4', '4 / 4 hit'],
            ['No temp table', '0 / 4', '4 / 4 hit'],
            ['No index skip scan', '0 / 4', '4 / 4 hit'],
            ['No full index scan', '0 / 4', '4 / 4 hit'],
          ],
        },
      },
      {
        who: 'agent',
        when: '12-18 15:41',
        phase: 'MR',
        ok: true,
        body: '!146 (parsers) + !1562 (queryx) opened, reviewer @刘成龙. Branch fix-6.1.0-OYUZ-2058-explain → release-6.1.0.',
        codes: ['!146', '!1562', 'fix-6.1.0-OYUZ-2058-explain', 'release-6.1.0'],
        attach: 'e2e report · report.html (screens / video / raw EXPLAIN)',
      },
      { who: 'System', when: '12-18 16:02', sys: true, body: '', sysline: 'webhook: MR merged, task transitioned automatically → done' },
    ],
    fields: [
      ['Sprint', '6.1.0'],
      ['Type', 'Defect'],
      ['Executor', 'agent'],
      ['Reviewer', '刘成龙'],
      ['Platform', 'PolarDB-X'],
      ['Branch', 'fix-…-explain'],
      ['Comments', '12 traces'],
    ],
    caption: 'Real record excerpt · task OYUZ-2058 · every step traced in Teambition / GitLab — not staged',
  },
  setup: {
    h2: 'Three steps, one required URL',
    p: 'Per-platform OAuth free login; tokens are shared globally and refresh automatically — no local config files.',
    steps: [
      {
        h3: 'Install globally',
        p: 'Node ≥ 20; pin the version to upgrade.',
        title: 'Terminal',
        code: '$ npm i -g easywork-mcp\n✓ added 1 package in 2s',
        more: 'npx trial without install & sandbox notes →',
        moreHref: '/en/docs/#install',
      },
      {
        h3: 'Register with your host',
        p: 'Standard host CLI; absolute bin path into host config.',
        title: 'Claude Code',
        code: '$ claude mcp add easywork-mcp \\\n    --env EASYWORK_BROKER_URL=<broker> \\\n    -- "$(which easywork-mcp)"',
        more: 'Other hosts: Codex · Cursor · opencode · all configs →',
        moreHref: '/en/docs/#hosts',
      },
      {
        h3: 'Let the agent log in',
        p: 'Agent calls the login tool; browser OAuth; tokens auto-refresh.',
        title: 'agent',
        code: '$ agent calls tb_login\n✓ logged in · gitlab / figma / dingtalk likewise',
        more: 'Per-platform login details →',
        moreHref: '/en/docs/#login',
      },
    ],
  },
  copyLabel: 'Copy',
  copied: 'Copied ✓',
  scenes: {
    h2: 'You read the board, your agent does the work',
    p: 'The Teambition task flow is your agent’s kanban; 44 atomic tools are its control panel.',
    board: [
      {
        dot: '#8a8f98',
        head: 'To do · 2',
        cards: [
          { t: 'Workbench audit rules show only 1 rule for PolarDB-X', id: 'OYUZ-2061', tag: 'Defect' },
          { t: 'Sharded-table deep audit lacks EXPLAIN EXECUTE', id: 'OYUZ-2063', tag: 'Defect' },
        ],
      },
      {
        dot: '#f2994a',
        head: 'Fixing · 1',
        cards: [{ t: 'Batch defect fix: my open defects in sprint 610', id: 'OYUZ-2060', tag: 'agent' }],
      },
      {
        dot: '#4cb782',
        head: 'Merged · 3',
        cards: [
          { t: 'PolarDB-X execution-plan audit rules never match', id: 'OYUZ-2058', tag: 'Transitioned', tagOk: true },
          { t: 'Auto-reply review threads & MR description', id: 'OYUZ-2049', tag: 'Transitioned', tagOk: true },
        ],
      },
    ],
    db: {
      name: 'Tool library · All tools',
      count: '44 atomic tools',
      head: ['Domain', 'Tools', 'What for'],
      rows: [
        { dom: 'teambition', dot: '#5e6ad2', tools: ['tb_query_tasks', 'tb_create_mr'], desc: 'TQL batch task selection, sprints, comment traces, transitions' },
        { dom: 'gitlab', dot: '#fc6d26', tools: ['gl_create_mr', 'gl_mr_threads'], desc: 'Cross-project MRs, review threads & replies' },
        { dom: 'review', dot: '#4cb782', tools: ['review_check_report'], desc: 'Commit gate: review report validation' },
        { dom: 'figma', dot: '#a259ff', tools: ['figma_to_code', 'figma_inspect'], desc: 'Deterministic Figma → React, per-node specs' },
        { dom: 'dingtalk', dot: '#0089ff', tools: ['dingtalk_doc'], desc: 'DingTalk docs → Markdown' },
        { dom: 'e2e', dot: '#f2994a', tools: ['e2e_upload_report'], desc: 'Upload e2e evidence to the console: e2e page, cross-run aggregates', href: '/en/e2e', hrefLabel: 'e2e console' },
        { dom: 'guide', dot: '#86868b', tools: ['guide_flow'], desc: 'Scene orchestration playbook: tool order, params, trace format' },
      ],
    },
    caption: 'Board cards are illustrative · tool list is real, all 44 in',
    toolsHref: '/en/docs/#tools',
    toolsLabel: 'Docs · tool overview',
  },
  orchestration: {
    h2: 'Batch defect fixes start with one sentence',
    p: 'Orchestration is convention-separated: the agent reads the playbook once (guide_flow), then decides and executes on its own. Session below is illustrative.',
    windowTitle: 'claude code · easywork-mcp · illustrative',
    user: 'Fix all my open defects in sprint 610',
    lines: [
      { parts: [{ tool: 'guide_flow' }, { text: "('batch-defect-fix') — loads the playbook, starts autonomous execution" }] },
      { parts: [{ tool: 'tb_search_sprints' }, { text: ' "610" → ' }, { ok: 'sprint 610' }, { text: ' (id 64f0…)' }] },
      { parts: [{ tool: 'tb_query_tasks' }, { text: ' TQL: sprintId=… AND isDone=false AND sfcId=defect AND mine → ' }, { ok: '12 defects' }] },
      { parts: [{ text: 'Group by change surface → ' }, { ok: '3 groups' }, { text: ' (parser rules / workbench frontend / audit backend) → git worktree ×3 parallel' }] },
      { parts: [{ tool: 'gl_create_mr' }, { text: ' !145 !146 !147 (all defect ids in title) · one commit & MR per group' }] },
      { parts: [{ tool: 'gl_reply_thread' }, { text: ' review replies · ' }, { tool: 'tb_add_task_comment' }, { text: ' per-task traces' }] },
    ],
    sys: 'webhook: 3 MRs all merged → 12 tasks transitioned automatically',
    done: '✓ 12 defects fixed & merged, tasks transitioned · fully traced in Teambition / GitLab',
    captionPre: "guide_flow('batch-defect-fix') ships the full playbook · ",
    captionPost: ' · session is illustrative',
    scenesHref: '/en/docs/#scenes',
    scenesLabel: 'scene library also has test-plan sync / Figma-to-code / commit gate',
  },
  closing: { h2: 'Tonight, let it finish one R&D chore.', p: 'One install, four platforms, your agent runs the loop.', docsCta: 'Read the docs', docsHref: '/en/docs' },
  footer: {
    cols: [
      {
        h: 'Product',
        links: [
          ['Setup guide', '/en/#setup'],
          ['Orchestrated scenes', '/en/#orchestration'],
          ['e2e console', '/en/e2e'],
          ['Docs & tutorial', '/en/docs'],
          ['easywork-mcp · npm', 'https://www.npmjs.com/package/easywork-mcp'],
        ],
      },
      {
        h: 'Resources',
        links: [
          ['GitHub', 'https://github.com/HarrisonWellsjeb/easywork'],
          ['easywork-skills · npm', 'https://www.npmjs.com/package/easywork-skills'],
          ['Repo README', 'https://github.com/HarrisonWellsjeb/easywork#readme'],
        ],
      },
    ],
    legal: '© 2026 easywork · Your R&D loop, finished end-to-end by your agent',
    note: 'Issue panel excerpts the real task OYUZ-2058 · kanban cards are illustrative',
  },
}

export const homeDict: Record<Lang, HomeDict> = { zh, en }
