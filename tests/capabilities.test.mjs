import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { createImagePlugin } from '@shelamkoff/rector-plugin-image'

test('pasting a file retains a plain caption and ignores an upload abandoned before completion', { timeout: 5000 }, async t => {
  const { window } = new JSDOM()
  t.after(() => window.close())
  const file = new window.File(['photo'], 'hero.png', { type: 'image/png' })
  const uploadFile = async () => ({ url: '/stored.png', alt: 'Town & <Sea>' })
  const { paste } = createImagePlugin({ uploadFile }).capabilities
  const controller = new window.AbortController()
  const context = { signal: controller.signal, ownerDocument: window.document }
  const input = { kind: 'file', file }
  assert.ok(paste.accepts(input))
  const block = await paste.resolve(input, context)
  assert.equal(block.data.file.url, '/stored.png')
  assert.equal(block.data.caption, 'Town &amp; &lt;Sea&gt;')
  const url = { kind: 'text', text: 'https://example.test/Photo.WEBP?size=640' }
  assert.ok(paste.accepts(url))
  assert.equal((await paste.resolve(url, context)).data.file.url, url.text)
  const pending = paste.resolve(input, context)
  controller.abort()
  assert.equal(await pending, null)
})
