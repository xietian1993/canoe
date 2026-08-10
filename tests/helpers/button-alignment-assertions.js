const fs = require('fs')
const path = require('path')
const assert = require('node:assert/strict')
const { tokenizeWxmlElements } = require('../../scripts/verify-miniprogram')

const ACTION_CLASS = 'ui-action-button'

function hasStaticClass(classValue, expected) {
  return String(classValue || '').split(/\s+/).includes(expected)
}

function assertButtonsClassified(files, contentButtonClasses) {
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8')
    const buttons = tokenizeWxmlElements(source).filter((node) => node.tagName === 'button')
    for (const button of buttons) {
      const classValue = button.attributeMap.class || ''
      const centered = hasStaticClass(classValue, ACTION_CLASS)
      const contentButton = [...contentButtonClasses].some((name) => hasStaticClass(classValue, name))
      assert.ok(
        !(centered && contentButton),
        `content button cannot use ui-action-button in ${path.relative(process.cwd(), file)}: ${button.descendantText.trim()}`
      )
      assert.ok(
        centered || contentButton,
        `unclassified button in ${path.relative(process.cwd(), file)}: ${button.descendantText.trim()}`
      )
    }
  }
}

module.exports = { ACTION_CLASS, assertButtonsClassified, hasStaticClass }
