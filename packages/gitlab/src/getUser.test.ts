import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { getGitlabConfig } from './config'
import { getUser } from './getUser'

test('getUser 返回 id/username/name/email 字段', async (t) => {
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

  const user = await getUser(19)
  assert.equal(user.id, 19)
  assert.equal(user.username, 'jie.bao')
  assert.equal(typeof user.name, 'string')
  assert.equal(typeof user.email, 'string')
  assert.equal(typeof user.public_email, 'object')
})
