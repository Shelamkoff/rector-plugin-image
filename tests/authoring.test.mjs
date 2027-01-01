import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { createEditor } from '@shelamkoff/rector-core'
import { createImagePlugin } from '@shelamkoff/rector-plugin-image'

function imageEditor(t, actions = []) {
  const { window } = new JSDOM('<main></main>', { url: 'https://example.test/', pretendToBeVisual: true })
  const holder = window.document.querySelector('main')
  const plugin = createImagePlugin({ injectStyles: false, actions })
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
  return { window, holder, editor, data, settings }
}

test('changing the image keeps formatted caption text and closes editable settings in read-only mode', t => {
  const { holder, editor, data, settings } = imageEditor(t)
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

test('a late image replacement preserves caption and width edits as independent undo steps', async t => {
  let complete
  const { window, holder, editor, data, settings } = imageEditor(t, [{
    label: 'Library',
    handler: () => new Promise(resolve => { complete = resolve }),
  }])
  const action = label => [...holder.querySelectorAll('.oe-image__actions button')]
    .find(button => button.textContent.trim() === label).click()
  action('Replace')
  action('Library')
  const before = data()
  settings().click()
  const width = holder.querySelector('.oe-image__style-input')
  width.value = '220px'
  width.dispatchEvent(new window.Event('change', { bubbles: true }))
  const resized = data()
  assert.equal(resized.styles.width, '220px')
  editor.blocks.update('one', ({ data }) => ({ data: { ...data, caption: '<i>Twilight</i>' } }))
  const edited = data()
  complete({ url: '/new.png', alt: 'Provider caption' })
  await new Promise(resolve => setImmediate(resolve))
  const replaced = { ...edited, file: { url: '/new.png' } }
  assert.deepEqual(data(), replaced)
  assert.equal(holder.querySelector('img').alt, 'Twilight')
  assert.equal(holder.querySelector('img').style.width, '220px')
  for (const expected of [edited, resized, before]) {
    assert.equal(editor.undo(), true)
    assert.deepEqual(data(), expected)
  }
  assert.equal(editor.canUndo, false)
  for (const expected of [resized, edited, replaced]) {
    assert.equal(editor.redo(), true)
    assert.deepEqual(data(), expected)
  }
})

test('image settings keep custom width across expansion and ignore retired controls', t => {
  const { window, holder, editor, data, settings } = imageEditor(t)
  settings().click()
  const select = selector => holder.querySelector(selector)
  const change = (control, value) => {
    control.value = value
    control.dispatchEvent(new window.Event('change', { bubbles: true }))
  }
  const width = () => select('.oe-image__style-input')
  const oldWidth = width()
  const initial = data()
  change(oldWidth, ' 240px ')
  assert.equal(data().styles.width, '240px')
  select('.oe-image__switch').click()
  assert.equal(width().disabled, true)
  assert.equal(select('img').style.width, '')
  change(oldWidth, '900px')
  assert.equal(data().styles.width, '240px')
  change(select('select.oe-image__style-input'), 'cover')
  assert.equal(select('img').style.objectFit, 'cover')
  const borders = () => holder.querySelectorAll('select.oe-image__style-input')[1]
  change(borders(), 'dashed')
  assert.equal(select('img').style.borderStyle, 'dashed')
  change(holder.querySelectorAll('.oe-image__style-color')[1], '#cc3300')
  assert.equal(data().styles.borderColor, '#cc3300')
  select('.oe-image__switch').click()
  assert.equal(width().disabled, false)
  assert.equal(select('img').style.width, '240px')
  change(width(), '')
  assert.ok(!Object.hasOwn(data().styles, 'width'))
  for (let i = 0; i < 7; i++) assert.equal(editor.undo(), true)
  assert.deepEqual(data(), initial)
  assert.equal(editor.canUndo, false)
})
