import test from 'node:test'
import assert from 'node:assert/strict'
import { loadHubConfig } from '../src/config'

test('默认值', () => {
  const c = loadHubConfig({})
  assert.equal(c.port, 3100)
  assert.equal(c.uploadToken, undefined)
  assert.equal(c.publicRead, false)
  assert.deepEqual(c.corsOrigins, [])
  assert.equal(c.maxAttachmentMb, 200)
})

test('env 覆盖与规整', () => {
  const c = loadHubConfig({
    PORT: '4000',
    E2E_UPLOAD_TOKEN: ' t1 ',
    E2E_DATA_DIR: '/tmp/x',
    E2E_PUBLIC_READ: 'true',
    E2E_CORS_ORIGINS: 'https://a.com, https://b.com',
    E2E_MAX_ATTACHMENT_MB: '50',
  })
  assert.equal(c.port, 4000)
  assert.equal(c.uploadToken, 't1')
  assert.equal(c.dataDir, '/tmp/x')
  assert.equal(c.publicRead, true)
  assert.deepEqual(c.corsOrigins, ['https://a.com', 'https://b.com'])
  assert.equal(c.maxAttachmentMb, 50)

  const all = loadHubConfig({ E2E_PUBLIC_READ: 'ALL' })
  assert.equal(all.publicRead, true)
  assert.equal(all.readAll, true)
})

test('配置非法 fail-fast', () => {
  assert.throws(() => loadHubConfig({ PORT: 'abc' }), /PORT/)
  assert.throws(() => loadHubConfig({ PORT: '0' }), /PORT/)
  assert.throws(() => loadHubConfig({ E2E_PUBLIC_READ: 'yes' }), /E2E_PUBLIC_READ/)
  assert.throws(() => loadHubConfig({ E2E_MAX_ATTACHMENT_MB: '-1' }), /E2E_MAX_ATTACHMENT_MB/)
})
