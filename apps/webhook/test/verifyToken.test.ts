import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { verifyToken } from '../src/webhook/verifyToken'

test('token 匹配返回 true', () => {
  assert.equal(verifyToken('s3cret', 's3cret'), true)
})

test('token 不匹配返回 false', () => {
  assert.equal(verifyToken('wrong', 's3cret'), false)
})

test('未收到 token 返回 false', () => {
  assert.equal(verifyToken(undefined, 's3cret'), false)
})

test('requireToken=false 且未配 secret 时放行', () => {
  assert.equal(verifyToken(undefined, '', { requireToken: false }), true)
})

test('requireToken=true 但未配 secret 时拒绝', () => {
  assert.equal(verifyToken(undefined, '', { requireToken: true }), false)
})
