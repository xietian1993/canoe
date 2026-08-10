const fs = require('fs')
const path = require('path')
const test = require('node:test')
const assert = require('node:assert/strict')
const { assertButtonsClassified } = require('../helpers/button-alignment-assertions')

const ROOT = path.resolve(__dirname, '../..')
const stylePath = path.join(ROOT, 'miniprogram/styles/action-button.wxss')
const companionAndActionComponents = [
  'miniprogram/pages/companion/companion.wxml',
  'miniprogram/components/pet-avatar/pet-avatar.wxml',
  'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxml',
  'miniprogram/components/science-article-view/science-article-view.wxml',
  'miniprogram/components/science-reader/science-reader.wxml',
  'miniprogram/components/state-panel/state-panel.wxml'
].map((file) => path.join(ROOT, file))

test('shared action button style centers a wrapping label without fixing its height', () => {
  const style = fs.readFileSync(stylePath, 'utf8')
  const rule = style.match(/\.ui-action-button\.ui-action-button\s*\{([^}]*)\}/s)?.[1] || ''
  assert.match(rule, /display:\s*flex/)
  assert.match(rule, /box-sizing:\s*border-box/)
  assert.match(rule, /min-height:\s*var\(--touch-target\)/)
  assert.match(rule, /align-items:\s*center/)
  assert.match(rule, /justify-content:\s*center/)
  assert.match(rule, /padding:\s*12rpx\s+[^;]+/)
  assert.match(rule, /line-height:\s*1\.4/)
  assert.match(rule, /text-align:\s*center/)
  assert.match(rule, /white-space:\s*normal/)
  assert.match(rule, /overflow-wrap:\s*anywhere/)
  assert.doesNotMatch(rule, /(?:^|;)\s*height\s*:/)
})

test('the app imports the shared action button style', () => {
  const appStyle = fs.readFileSync(path.join(ROOT, 'miniprogram/app.wxss'), 'utf8')
  assert.match(appStyle, /@import\s+["']\.\/styles\/action-button\.wxss["'];/)
})

test('button classifier rejects an unclassified native button', () => {
  const fixture = path.join(ROOT, 'tests/fixtures/button-alignment-unclassified.wxml')
  assert.throws(
    () => assertButtonsClassified([fixture], new Set()),
    /unclassified button/
  )
})

test('companion and isolated action components classify every native button', () => {
  assertButtonsClassified(companionAndActionComponents, new Set())
})

test('isolated action components import the shared alignment style', () => {
  const styles = [
    'miniprogram/components/pet-avatar/pet-avatar.wxss',
    'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss',
    'miniprogram/components/science-article-view/science-article-view.wxss',
    'miniprogram/components/science-reader/science-reader.wxss',
    'miniprogram/components/state-panel/state-panel.wxss'
  ]
  for (const file of styles) {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8')
    assert.match(source, /@import\s+["']\.\.\/\.\.\/styles\/action-button\.wxss["'];/)
  }
})

test('companion intent actions retain their larger page-specific minimum height', () => {
  const source = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/companion/companion.wxss'), 'utf8')
  assert.match(source, /\.companion__intents\s+\.ui-action-button\s*\{[^}]*min-height:\s*104rpx/s)
})
