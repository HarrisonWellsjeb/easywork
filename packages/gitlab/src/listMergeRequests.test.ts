import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { listMergeRequests, encodeProjectId } from './listMergeRequests'

const mockConfig = async () => ({
  API_BASE: 'http://gitlab.example.com/api/v4',
  TOKEN: 'test-token',
})

function makeResponse(body: unknown, headers: Record<string, string> = {}, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

test('encodeProjectId 编码含斜杠的路径并保留数字或已编码 ID', () => {
  assert.equal(encodeProjectId(54), '54')
  assert.equal(encodeProjectId('54'), '54')
  assert.equal(encodeProjectId('acme/service-pkg'), 'acme%2Fservice-pkg')
  assert.equal(encodeProjectId('acme%2Fservice-pkg'), 'acme%2Fservice-pkg')
  assert.throws(() => encodeProjectId('   '), /不能为空/)
})

test('listMergeRequests 默认跨项目查询并提取精简字段', async () => {
  const urls: string[] = []
  const fetcher: typeof fetch = async (input, init) => {
    urls.push(String(input))
    assert.equal(init?.method, 'GET')
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer test-token')
    return makeResponse(
      [
        {
          iid: 199,
          project_id: 54,
          title: 'fix: test',
          state: 'opened',
          work_in_progress: true,
          source_branch: 'fix-a',
          target_branch: 'release-6.1.0',
          author: { id: 18, name: 'Alice', username: 'alice' },
          assignees: [{ id: 18, name: 'Alice', username: 'alice' }],
          references: { full: 'acme/service-pkg!199' },
          merge_status: 'can_be_merged',
          has_conflicts: false,
          blocking_discussions_resolved: false,
          user_notes_count: 3,
          created_at: '2026-12-10T08:01:03Z',
          updated_at: '2026-12-10T08:04:11Z',
          web_url: 'http://gitlab.example.com/acme/service-pkg/-/merge_requests/199',
        },
        {
          iid: 12,
          project_id: 88,
          title: 'feat: fallback web_url project',
          state: 'opened',
          draft: false,
          source_branch: 'feat-b',
          target_branch: 'main',
          assignee: { id: 7, name: 'Bob', username: 'bob' },
          web_url: 'http://gitlab.example.com/common/sdk-go/-/merge_requests/12',
        },
      ],
      { 'x-total': '2', 'x-next-page': '' },
    )
  }

  const res = await listMergeRequests({}, { getGitLabConfig: mockConfig, fetcher })
  assert.equal(urls.length, 1)
  const parsed = new URL(urls[0]!)
  assert.equal(parsed.pathname, '/api/v4/merge_requests')
  assert.equal(parsed.searchParams.get('scope'), 'created_by_me')
  assert.equal(parsed.searchParams.get('state'), 'opened')
  assert.equal(parsed.searchParams.get('order_by'), 'updated_at')
  assert.equal(parsed.searchParams.get('sort'), 'desc')
  assert.equal(parsed.searchParams.get('per_page'), '50')
  assert.equal(parsed.searchParams.get('page'), '1')

  assert.equal(res.count, 2)
  assert.equal(res.total, 2)
  assert.equal(res.hasMore, false)
  assert.equal(res.items[0]?.project, 'acme/service-pkg')
  assert.equal(res.items[0]?.draft, true)
  assert.equal(res.items[0]?.blocking_discussions_resolved, false)
  assert.equal(res.items[1]?.project, 'common/sdk-go')
  assert.deepEqual(res.items[1]?.assignees, [{ id: 7, name: 'Bob', username: 'bob' }])
})

test('listMergeRequests 指定项目路径与筛选参数', async () => {
  const urls: string[] = []
  const fetcher: typeof fetch = async (input) => {
    urls.push(String(input))
    return makeResponse([], { 'x-total': '0', 'x-next-page': '' })
  }

  const res = await listMergeRequests(
    {
      projectId: 'acme/backend/app',
      scope: 'all',
      state: 'merged',
      search: 'PROJ-101',
      sourceBranch: 'fix-101',
      targetBranch: 'release-1.0.0',
      authorUsername: 'alice',
      assigneeUsername: 'bob',
      orderBy: 'created_at',
      sort: 'asc',
      limit: 10,
    },
    { getGitLabConfig: mockConfig, fetcher },
  )

  assert.equal(res.count, 0)
  assert.equal(res.total, 0)
  assert.equal(res.hasMore, false)
  const parsed = new URL(urls[0]!)
  assert.equal(parsed.pathname, '/api/v4/projects/acme%2Fbackend%2Fapp/merge_requests')
  assert.equal(parsed.searchParams.get('scope'), 'all')
  assert.equal(parsed.searchParams.get('state'), 'merged')
  assert.equal(parsed.searchParams.get('search'), 'PROJ-101')
  assert.equal(parsed.searchParams.get('source_branch'), 'fix-101')
  assert.equal(parsed.searchParams.get('target_branch'), 'release-1.0.0')
  assert.equal(parsed.searchParams.get('author_username'), 'alice')
  assert.equal(parsed.searchParams.get('assignee_username'), 'bob')
  assert.equal(parsed.searchParams.get('order_by'), 'created_at')
  assert.equal(parsed.searchParams.get('sort'), 'asc')
  assert.equal(parsed.searchParams.get('per_page'), '10')
})

test('listMergeRequests 自动翻页并正确标记 hasMore', async () => {
  let call = 0
  const fetcher: typeof fetch = async (input) => {
    call++
    const page = new URL(String(input)).searchParams.get('page')
    if (page === '1') {
      return makeResponse(
        Array.from({ length: 100 }, (_, i) => ({
          iid: i + 1,
          project_id: 1,
          title: `mr-${i + 1}`,
          state: 'opened',
          source_branch: 'a',
          target_branch: 'b',
          web_url: `http://gitlab.example.com/g/p/-/merge_requests/${i + 1}`,
        })),
        { 'x-total': '150', 'x-next-page': '2' },
      )
    }
    return makeResponse(
      Array.from({ length: 20 }, (_, i) => ({
        iid: 101 + i,
        project_id: 1,
        title: `mr-${101 + i}`,
        state: 'opened',
        source_branch: 'a',
        target_branch: 'b',
        web_url: `http://gitlab.example.com/g/p/-/merge_requests/${101 + i}`,
      })),
      { 'x-total': '150', 'x-next-page': '3' },
    )
  }

  const res = await listMergeRequests({ limit: 120 }, { getGitLabConfig: mockConfig, fetcher })
  assert.equal(call, 2)
  assert.equal(res.count, 120)
  assert.equal(res.total, 150)
  assert.equal(res.hasMore, true)
  assert.equal(res.items[119]?.iid, 120)
})

test('listMergeRequests HTTP 失败与非法 limit 抛错', async () => {
  await assert.rejects(
    () => listMergeRequests({ limit: 0 }, { getGitLabConfig: mockConfig }),
    /limit 必须是正整数/,
  )

  const fetcher: typeof fetch = async () =>
    new Response('Unauthorized', { status: 401, statusText: 'Unauthorized' })
  await assert.rejects(
    () => listMergeRequests({}, { getGitLabConfig: mockConfig, fetcher }),
    /查询 MR 列表失败：401/,
  )
})
