import test from 'node:test'
import assert from 'node:assert/strict'
import { ImageUploader } from '../src/plugins/image/uploader.js'

const file = new File(['selected'], 'selected.png', { type: 'image/png' })
const ownerDocument = { defaultView: { AbortController } }

const expected = alt => ({ url: '/selected.png', alt })

function fixture(uploadFile) {
  const controller = new AbortController()
  const calls = [], delivered = []
  const uploader = new ImageUploader({ uploadFile(actual, context) {
    calls.push([actual, context.signal])
    return uploadFile(actual, context)
  } })
  const run = (signal = controller.signal) => uploader.handle(
    file, result => delivered.push(result), signal, ownerDocument,
  )
  return { controller, calls, delivered, run }
}

test(`Image captures the provider's metadata once before publishing it`, async () => {
  let urlReads = 0, altReads = 0
  const h = fixture(async () => ({
    get url() { urlReads++; return '/selected.png' },
    get alt() { return ++altReads === 1 ? 'Authored caption' : 'Changed caption' },
  }))
  await h.run()
  assert.equal(h.calls.length, 1)
  assert.equal(h.calls[0][0], file)
  assert.equal(h.calls[0][1], h.controller.signal)
  assert.equal(urlReads, 1)
  assert.equal(altReads, 1)
  assert.deepEqual(h.delivered, [expected('Authored caption')])
})

test(`Image cannot publish after metadata capture synchronously cancels the task`, async () => {
  let reads = 0
  let first = true
  const h = fixture(async (_file, { signal }) => {
    if (!first) return { url: '/selected.png', alt: 'New caption' }
    first = false
    assert.equal(signal.aborted, false)
    return {
      url: '/selected.png',
      get alt() { reads++; h.controller.abort(); return 'Retired caption' },
    }
  })
  await h.run()
  assert.equal(h.controller.signal.aborted, true)
  assert.deepEqual(h.delivered, [], 'canceled work must not reach the consumer')
  assert.equal(reads, 1, 'a retired result must not be read again')
  const successor = new AbortController()
  await h.run(successor.signal)
  assert.equal(h.calls.length, 2)
  assert.equal(h.calls[1][1], successor.signal)
  assert.deepEqual(h.delivered, [expected('New caption')])
})

test(`Image does not inspect a late provider result after cancellation`, async () => {
  let complete, reads = 0
  const response = new Promise(resolve => { complete = resolve })
  const h = fixture(() => response)
  const pending = h.run()
  assert.equal(h.calls.length, 1, 'the provider must have started')
  h.controller.abort()
  complete({
    get url() { reads++; return '/selected.png' },
    get alt() { reads++; return 'Retired caption' },
  })
  await pending
  assert.equal(reads, 0)
  assert.deepEqual(h.delivered, [])
})

test(`Image does not read further metadata when reading the URL cancels the task`, async () => {
  let urlReads = 0, altReads = 0
  const h = fixture(async () => ({
    get url() { urlReads++; h.controller.abort(); return '/selected.png' },
    get alt() { altReads++; return 'Retired caption' },
  }))
  await h.run()
  assert.equal(h.controller.signal.aborted, true)
  assert.equal(urlReads, 1)
  assert.equal(altReads, 0)
  assert.deepEqual(h.delivered, [])
})
