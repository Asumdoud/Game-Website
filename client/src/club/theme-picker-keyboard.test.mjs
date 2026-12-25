import assert from 'node:assert/strict'
import test from 'node:test'
import { themePickerKeyAction } from './theme-picker-keyboard.mjs'

function keyEvent(key, overrides = {}) {
  return {
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    isComposing: false,
    defaultPrevented: false,
    target: { tagName: 'BODY' },
    ...overrides,
  }
}

test('opens from T but does not toggle an already open picker', () => {
  assert.equal(themePickerKeyAction(keyEvent('t'), false), 'open')
  assert.equal(themePickerKeyAction(keyEvent('T'), false), 'open')
  assert.equal(themePickerKeyAction(keyEvent('t'), true), null)
})

test('does not open from editable controls or modified/composing shortcuts', () => {
  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
    assert.equal(
      themePickerKeyAction(keyEvent('t', { target: { tagName } }), false),
      null,
    )
  }
  assert.equal(
    themePickerKeyAction(
      keyEvent('t', { target: { isContentEditable: true, tagName: 'DIV' } }),
      false,
    ),
    null,
  )
  assert.equal(
    themePickerKeyAction(
      keyEvent('t', {
        target: {
          tagName: 'DIV',
          getAttribute: (name) => name === 'role' ? 'textbox' : null,
        },
      }),
      false,
    ),
    null,
  )

  for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'isComposing', 'defaultPrevented']) {
    assert.equal(themePickerKeyAction(keyEvent('t', { [modifier]: true }), false), null)
  }
})

test('only open picker handles arrows, Enter, and Escape', () => {
  assert.equal(themePickerKeyAction(keyEvent('ArrowLeft'), false), null)
  assert.equal(themePickerKeyAction(keyEvent('ArrowRight'), false), null)
  assert.equal(themePickerKeyAction(keyEvent('Enter'), false), null)
  assert.equal(themePickerKeyAction(keyEvent('Escape'), false), null)

  assert.equal(themePickerKeyAction(keyEvent('ArrowLeft'), true), 'previous')
  assert.equal(themePickerKeyAction(keyEvent('ArrowRight'), true), 'next')
  assert.equal(themePickerKeyAction(keyEvent('Enter'), true), 'select')
  assert.equal(themePickerKeyAction(keyEvent('Escape'), true), 'close')
})
