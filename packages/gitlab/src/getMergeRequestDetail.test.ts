import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { getGitlabConfig } from './config'
import { getMergeRequestDetail } from './getMergeRequestDetail'

test('getMergeRequestDetail 返回完整 MR 详情', async (t) => {
  let TOKEN: string
  try {
    TOKEN = (await getGitlabConfig()).TOKEN
  } catch {
    t.skip('无 GitLab 凭证（未配置 API 地址/token），跳过 smoke test')
    return
  }
  if (!TOKEN) {
    t.skip('无 GitLab 凭证，跳过 smoke test')
    return
  }

  const mr = await getMergeRequestDetail('45', '1018')
  assert.equal(mr.iid, 1018)
  assert.equal(typeof mr.title, 'string')
  assert.equal(typeof mr.state, 'string')
  assert.equal(typeof mr.merge_status, 'string')
  assert.equal(typeof mr.blocking_discussions_resolved, 'boolean')
  assert.equal(typeof mr.has_conflicts, 'boolean')
  assert.equal(typeof mr.web_url, 'string')
  assert.equal(typeof mr.source_branch, 'string')
  assert.equal(typeof mr.target_branch, 'string')
  assert.ok(mr.author && typeof mr.author.id === 'number')
  assert.ok(Array.isArray(mr.assignees))
})
