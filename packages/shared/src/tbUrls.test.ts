/** tbUrls：TB web 链接构造（ObjectId 校验，短编号/slug 返回空串防死链）。 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TB_CASE_URL_TEMPLATE,
  TB_PLAN_URL_TEMPLATE,
  buildTbCaseUrl,
  buildTbPlanUrl,
} from './tbUrls'

const PID = '6a4dc311389ccdef3cc7baac'
const TID = '6b2ba50e05e01d4e9f1b42a4'
const CID = '6b2ba5cf05e01d4e9f1b4373'

test('buildTbPlanUrl：ObjectId 构造计划链接', () => {
  assert.equal(
    buildTbPlanUrl(PID, TID),
    'https://www.teambition.com/project/6a4dc311389ccdef3cc7baac/testplan/6b2ba50e05e01d4e9f1b42a4',
  )
})

test('buildTbCaseUrl：深链打开用例 Modal（group/all）', () => {
  assert.equal(
    buildTbCaseUrl(PID, TID, CID),
    `https://www.teambition.com/project/${PID}/testplan/${TID}/group/all/testcase/${CID}`,
  )
  assert.ok(TB_CASE_URL_TEMPLATE.startsWith(TB_PLAN_URL_TEMPLATE))
})

test('短编号 / slug / 缺参返回空串（不渲染死链）', () => {
  assert.equal(buildTbPlanUrl('OYUZ', TID), '')
  assert.equal(buildTbPlanUrl('', TID), '')
  assert.equal(buildTbPlanUrl(undefined, TID), '')
  assert.equal(buildTbCaseUrl(PID, TID, 'verify-checkout-500'), '')
  assert.equal(buildTbCaseUrl(PID, TID, ''), '')
  assert.equal(buildTbCaseUrl(PID, TID, null), '')
})
