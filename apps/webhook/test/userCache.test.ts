import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createUserEmailCache } from '../src/service/userCache'

test('缓存未命中时调 fetcher', async () => {
  let calls = 0
  const cache = createUserEmailCache({
    fetcher: async (id) => {
      calls++
      return { id, email: `user${id}@example.com`, username: `u${id}`, name: `U${id}` }
    },
  })
  const email = await cache.getEmail(1)
  assert.equal(email, 'user1@example.com')
  assert.equal(calls, 1)
})

test('缓存命中时不重复调 fetcher', async () => {
  let calls = 0
  const cache = createUserEmailCache({
    fetcher: async (id) => {
      calls++
      return { id, email: `user${id}@example.com`, username: `u${id}`, name: `U${id}` }
    },
  })
  await cache.getEmail(1)
  await cache.getEmail(1)
  const email = await cache.getEmail(1)
  assert.equal(calls, 1)
  assert.equal(email, 'user1@example.com')
})

test('不同 userId 各自缓存', async () => {
  let calls = 0
  const cache = createUserEmailCache({
    fetcher: async (id) => {
      calls++
      return { id, email: `user${id}@example.com`, username: `u${id}`, name: `U${id}` }
    },
  })
  await cache.getEmail(1)
  await cache.getEmail(2)
  assert.equal(calls, 2)
  await cache.getEmail(1)
  assert.equal(calls, 2)
})

test('fetcher 返回空 email 时缓存空并返回 undefined', async () => {
  const cache = createUserEmailCache({
    fetcher: async (id) => ({ id, email: '', username: `u${id}`, name: `U${id}` }),
  })
  const email = await cache.getEmail(99)
  assert.equal(email, undefined)
})

test('all() 返回当前缓存快照', async () => {
  const cache = createUserEmailCache({
    fetcher: async (id) => ({ id, email: `u${id}@x.com`, username: `u${id}`, name: `U${id}` }),
  })
  await cache.getEmail(1)
  await cache.getEmail(2)
  const all = cache.all()
  assert.equal(all[1], 'u1@x.com')
  assert.equal(all[2], 'u2@x.com')
})
