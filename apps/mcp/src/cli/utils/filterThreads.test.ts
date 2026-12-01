import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filterUnresolvedThreads } from './filterThreads'
import type { Discussion } from '@easywork/gitlab'

function makeDiscussion(overrides: Partial<Discussion> = {}): Discussion {
  return {
    id: 'disc-1',
    individual_note: false,
    notes: [
      {
        id: 1,
        type: null,
        body: '建议用 useMemo',
        attachment: null,
        author: {
          id: 10,
          name: '张三',
          username: 'zhangsan',
          state: 'active',
          avatar_url: null,
          web_url: '',
        },
        created_at: '2026-07-15T10:00:00Z',
        updated_at: '2026-07-15T10:00:00Z',
        system: false,
        noteable_id: 1,
        noteable_type: 'MergeRequest',
        project_id: 1,
        resolvable: true,
        resolved: false,
        resolved_by: null,
        noteable_iid: 42,
        position: {
          base_sha: 'abc',
          start_sha: 'abc',
          head_sha: 'def',
          old_path: 'src/App.tsx',
          new_path: 'src/App.tsx',
          position_type: 'text',
          old_line: null,
          new_line: 42,
        },
      },
    ],
    ...overrides,
  }
}

test('过滤掉 system 消息', () => {
  const sys = makeDiscussion({
    notes: [
      {
        ...makeDiscussion().notes[0],
        id: 99,
        system: true,
        body: 'pushed 1 new commit',
      },
    ],
  })
  const result = filterUnresolvedThreads([sys], false)
  assert.equal(result.length, 0)
})

test('过滤掉已 resolved 且 includeResolved=false', () => {
  const resolved = makeDiscussion({
    notes: [
      {
        ...makeDiscussion().notes[0],
        resolved: true,
        resolvable: true,
      },
    ],
  })
  const result = filterUnresolvedThreads([resolved], false)
  assert.equal(result.length, 0)
})

test('保留 unresolved 且 resolvable', () => {
  const unresolved = makeDiscussion()
  const result = filterUnresolvedThreads([unresolved], false)
  assert.equal(result.length, 1)
  assert.equal(result[0].discussion_id, 'disc-1')
  assert.equal(result[0].author.name, '张三')
  assert.equal(result[0].body, '建议用 useMemo')
  assert.equal(result[0].file, 'src/App.tsx')
  assert.equal(result[0].line, 42)
  assert.equal(result[0].resolved, false)
})

test('includeResolved=true 保留已 resolved', () => {
  const resolved = makeDiscussion({
    notes: [
      {
        ...makeDiscussion().notes[0],
        resolved: true,
      },
    ],
  })
  const result = filterUnresolvedThreads([resolved], true)
  assert.equal(result.length, 1)
  assert.equal(result[0].resolved, true)
})

test('过滤掉 resolvable=false 的普通评论', () => {
  const notResolvable = makeDiscussion({
    notes: [
      {
        ...makeDiscussion().notes[0],
        resolvable: false,
      },
    ],
  })
  const result = filterUnresolvedThreads([notResolvable], false)
  assert.equal(result.length, 0)
})

test('多条 notes 的 discussion 取第一条 non-system note 作为主体', () => {
  const multi = makeDiscussion({
    notes: [
      {
        ...makeDiscussion().notes[0],
        body: '原始评论',
      },
      {
        ...makeDiscussion().notes[0],
        id: 2,
        body: '回复内容',
        author: {
          id: 11,
          name: '李四',
          username: 'lisi',
          state: 'active',
          avatar_url: null,
          web_url: '',
        },
      },
    ],
  })
  const result = filterUnresolvedThreads([multi], false)
  assert.equal(result.length, 1)
  assert.equal(result[0].body, '原始评论')
  assert.equal(result[0].replies.length, 1)
  assert.equal(result[0].replies[0].author.name, '李四')
})
