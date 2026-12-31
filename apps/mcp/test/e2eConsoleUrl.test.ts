/**
 * e2e 管理台地址推导测试：复用 broker 主机、端口钉死。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { CONSOLE_PORT, resolveConsoleUrl } from '../src/cli/scripts/e2eUpload'

test('resolveConsoleUrl：复用 broker 主机，端口钉死', () => {
  assert.equal(resolveConsoleUrl('http://10.0.0.119:3001'), `http://10.0.0.119:${CONSOLE_PORT}`)
  assert.equal(resolveConsoleUrl('http://10.0.0.119'), 'http://10.0.0.119:3100')
  assert.equal(
    resolveConsoleUrl('https://easywork.example.com:3001/easywork/'),
    'https://easywork.example.com:3100',
  )
  assert.equal(CONSOLE_PORT, 3100)
})
