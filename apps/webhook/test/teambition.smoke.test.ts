import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import * as tb from '@easywork/teambition'

test('openapi 包导出 teambition 业务接口', () => {
  assert.equal(typeof tb.getTaskDetail, 'function')
  assert.equal(typeof tb.listTaskTfs, 'function')
  assert.equal(typeof tb.updateTaskTfs, 'function')
  assert.equal(typeof tb.getAppToken, 'function')
  assert.equal(typeof tb.searchScenarioFieldConfig, 'function')
})
