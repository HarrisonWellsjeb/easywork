// synthetic 重灌：真实 5.9.5 整包记录 + build_info 期望值口径（LIST→config 包→环境比对）
const BASE = process.env.E2E_CONSOLE_BASE ?? 'http://localhost:3100'
const TOKEN = process.env.E2E_UPLOAD_TOKEN ?? 'dev-upload-token'

const commitUrl = 'http://yunqutech.gitlab.com/execution-platform/backend/queryx/-/commit/3396ba6'
const planUrl =
  'https://www.teambition.com/project/6a4dc311389ccdef3cc7baac/testplan/67f0abc123def456'
const defectUrl = 'https://www.teambition.com/task/680f2155def4567890abcdef'

const mk = (caseId, title, group, status, failure) => ({
  caseId,
  title,
  groupPath: group,
  status,
  startedAt: '2026-12-29T09:30:00Z',
  durationMs: 8000 + Math.floor(Math.random() * 12000),
  attempts: failure?.retry ? 2 : 1,
  steps: [
    {
      index: 1,
      desc: '打开工作台',
      expected: '页面可访问',
      actual: '页面正常加载',
      status: 'passed',
      evidence: ['shots/ws.png'],
    },
    {
      index: 2,
      desc: title,
      expected: '符合预期',
      actual: status === 'passed' ? '符合预期' : failure?.reason || '未达预期',
      status: 'passed',
      evidence: [status === 'passed' ? 'shots/ok.png' : 'shots/fail.png'],
    },
  ],
  ...(status === 'passed'
    ? { verification: { method: 'DOM 断言 + 截图比对', passed: true } }
    : {
        failure: {
          classification: { category: failure.category },
          reason: failure.reason,
          defect: failure.defect,
        },
      }),
})

const cases4 = (over) => [
  mk('case-login', '登录流程：账号密码登录工作台', ['工作台'], 'passed'),
  over.pay ?? mk('case-pay', '下单支付：余额支付成功后订单关闭', ['交易'], 'passed'),
  over.search,
  over.board,
]

const failEnv = (retry) => ({
  retry,
  category: 'environment',
  reason: 'stg 环境联想服务超时（500），重试仍失败',
})
const failBug = (retry) => ({
  retry,
  category: 'bug',
  reason: '按迭代过滤后任务卡片未刷新，出现已删除任务',
  defect: { tbTaskId: '680f2155def01', shortId: 'OYUZ-2155', url: defectUrl },
})
// 只有 tbTaskId + shortId（无 url）：演示管理台按模板兜底合成链接
const failBugNoUrl = () => ({
  retry: false,
  category: 'bug',
  reason: '余额不足时支付按钮未禁用，下单后订单卡在待支付',
  defect: { tbTaskId: '680f2160ab01', shortId: 'OYUZ-2160' },
})

// 真实 Jenkins 5.9.5 整包记录（10.0.0.162 打包），verify 用真实 build_info 组件镜像 ID
const pkg = {
  name: 'QueryX',
  version: '5.9.5',
  buildTime: '2026-12-31 09:40:10',
  jobUrl: 'http://10.0.0.162:8080/job/QueryX/42/',
  packageUrl: {
    arm64:
      'http://10.0.0.162:9000/queryx/Testing/5.9.5/queryx_compose_install_5.9.5_2026-12-31-09-38-10_arm.tgz',
    amd64:
      'http://10.0.0.162:9000/queryx/Testing/5.9.5/queryx_compose_install_5.9.5_2026-12-31-09-30-42_x86.tgz',
  },
  md5: { arm64: '3fdf127c4558cfcd99981758aea95a8c', amd64: '6cbbbc1b92e653d0803529b736f5d8e9' },
}
const BUILD_INFO = {
  web_service: '96ddb498a7b0',
  query_icarus: 'bcc5f7efa99b',
  query_ob_mysql: '5b9a2ac6e2bc',
} as const

const report = (runId, startedAt, summary, results, verify) => ({
  version: 1,
  runId,
  origin: 'testplan',
  title: `SYNTHETIC · 610 迭代回归 ${runId.endsWith('4') ? 'round 4' : 'round 3'}`,
  runner: { kind: 'agent', name: 'claude-code' },
  engine: { type: 'agent-browser' },
  env: {
    baseUrl: 'https://stg.example.com',
    gitBranch: 'release-5.9.5',
    gitCommit: '3396ba6',
    commitUrl,
    os: 'darwin/arm64',
    package: { ...pkg, verify },
  },
  startedAt,
  finishedAt: '2026-12-29T09:31:30Z',
  durationMs: 90000,
  testplan: {
    projectId: '6a4dc311389ccdef3cc7baac',
    testplanId: '67f0abc123def456',
    name: '610 迭代回归',
    url: planUrl,
  },
  summary,
  results,
})

const verifyIntact = {
  intact: true,
  items: [
    {
      component: '整包 md5 (arm64)',
      expected: '3fdf127c4558cfcd99981758aea95a8c',
      actual: '3fdf127c4558cfcd99981758aea95a8c',
      match: true,
    },
    ...Object.entries(BUILD_INFO).map(([component, id]) => ({
      component,
      expected: id,
      actual: id,
      match: true,
    })),
  ],
}
const verifyReplaced = {
  intact: false,
  items: [
    {
      component: '整包 md5 (arm64)',
      expected: '3fdf127c4558cfcd99981758aea95a8c',
      actual: '3fdf127c4558cfcd99981758aea95a8c',
      match: true,
    },
    ...Object.entries(BUILD_INFO).map(([component, id]) => ({
      component,
      expected: id,
      actual: component === 'web_service' ? '0fe3d2c8a7b1' : id,
      match: component !== 'web_service',
      ...(component === 'web_service' ? { note: 'web_service 镜像被手动替换，非整包内镜像' } : {}),
    })),
  ],
}

const runs = [
  report(
    '20261230-090000-syn3',
    '2026-12-29T09:00:00Z',
    { total: 4, passed: 2, failed: 2, broken: 0, skipped: 0 },
    cases4({
      search: mk(
        'case-search',
        '搜索联想：输入关键词出现联想词',
        ['工作台'],
        'failed',
        failEnv(false),
      ),
      board: mk('case-board', '看板筛选：按迭代过滤任务卡片', ['协作'], 'passed'),
      pay: mk('case-pay', '下单支付：余额支付成功后订单关闭', ['交易'], 'failed', failBugNoUrl()),
    }),
    verifyIntact,
  ),
  report(
    '20261230-093000-syn4',
    '2026-12-29T09:30:00Z',
    { total: 4, passed: 2, failed: 2, broken: 0, skipped: 0 },
    cases4({
      search: mk(
        'case-search',
        '搜索联想：输入关键词出现联想词',
        ['工作台'],
        'failed',
        failEnv(true),
      ),
      board: mk('case-board', '看板筛选：按迭代过滤任务卡片', ['协作'], 'failed', failBug(true)),
    }),
    verifyReplaced,
  ),
]

for (const r of runs) {
  const res = await fetch(`${BASE}/api/e2e/runs?visibility=public`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(r),
  })
  console.log(r.runId, res.status, await res.text())
}
