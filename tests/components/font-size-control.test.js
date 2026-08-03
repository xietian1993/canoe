const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { createFontSizeControlDefinition } = require('../../miniprogram/components/font-size-control/font-size-control')

test('exposes three readable choices and emits only a valid selected level', () => {
  const definition = createFontSizeControlDefinition()
  const events = []
  const component = { triggerEvent(name, detail) { events.push([name, detail]) } }

  definition.methods.onSelect.call(component, { currentTarget: { dataset: { level: 'large' } } })
  definition.methods.onSelect.call(component, { currentTarget: { dataset: { level: 'huge' } } })

  assert.deepEqual(definition.data.levels.map(({ level, label }) => [level, label]), [
    ['standard', '标准'],
    ['large', '大字'],
    ['extra-large', '特大字']
  ])
  assert.deepEqual(events, [['change', { level: 'large' }]])
})

test('keeps the three options accessible and large enough to tap', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/font-size-control')
  const template = fs.readFileSync(`${root}/font-size-control.wxml`, 'utf8')
  const styles = fs.readFileSync(`${root}/font-size-control.wxss`, 'utf8')

  assert.match(template, /role="radiogroup"/)
  assert.match(template, /role="radio"/)
  assert.match(template, /aria-checked=/)
  assert.match(styles, /min-height:\s*88rpx/)
})
