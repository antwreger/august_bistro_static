import test from 'node:test'
import assert from 'node:assert/strict'
import { createCmsReadOrder } from '../src/utils/cmsReadOrder.js'

test('late history reads cannot replace a newer selection or a closed dialog', async () => {
  const order = createCmsReadOrder()
  const a = Promise.withResolvers(), b = Promise.withResolvers()
  const opened = []
  const first = order.read(() => a.promise, value => opened.push(value))
  const second = order.read(() => b.promise, value => opened.push(value))
  b.resolve('B')
  await second
  a.resolve('A')
  await first
  assert.deepEqual(opened, ['B'])
  const closing = Promise.withResolvers()
  const last = order.read(() => closing.promise, value => opened.push(value))
  order.invalidate()
  closing.resolve('C')
  await last
  assert.deepEqual(opened, ['B'])
})
