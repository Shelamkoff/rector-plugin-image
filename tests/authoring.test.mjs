import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { createEditor } from '@shelamkoff/rector-core'
import { createImagePlugin } from '@shelamkoff/rector-plugin-image'

test('changing the image keeps formatted caption text and closes editable settings in read-only mode', t => {
  const { window } = new JSDOM('<main></main>', { url: 'https://example.test/', pretendToBeVisual: true })
  const holder = window.document.querySelector('main')
  const plugin = createImagePlugin({ injectStyles: false })
  const block = { id: 'one', type: plugin.type, dataVersion: plugin.schema.currentVersion, data: {
    file: { url: '/old.png' }, caption: '<b>Evening</b>',
  } }
  const editor = createEditor({
    holder, plugins: [plugin], injectStyles: false,
    locale: { 'plugin.image.title': 'Image' },
    data: { version: '2.0.0', blocks: [block] },
  })
  t.after(() => { editor.destroy(); window.close() })
  const data = () => editor.save().blocks[0].data
  const settings = () => holder.querySelector('button[aria-expanded]')
  settings().click()
  assert.equal(settings().getAttribute('aria-expanded'), 'true')
  editor.setReadOnly(true)
  assert.equal(holder.querySelector('button[aria-expanded=true]'), null)
  editor.setReadOnly(false)
  editor.blocks.update('one', ({ data }) => ({ data: { ...data, file: { url: '/new.png' } } }))
  assert.equal(holder.querySelector('img').src, 'https://example.test/new.png')
  assert.equal(data().caption, '<b>Evening</b>')
  assert.equal(editor.undo(), true)
  assert.equal(holder.querySelector('img').src, 'https://example.test/old.png')
  assert.equal(editor.canUndo, false)
})
