const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { LEVELS } = require('../../miniprogram/components/font-size-control/font-size-control')

const ROOT = path.resolve(__dirname, '../../miniprogram')
const PAGE_BASES = [
  'pages/profile/profile',
  'subpackages/breast-awareness/pages/home/home',
  'subpackages/breast-awareness/pages/article/article',
  'subpackages/breast-awareness/pages/profile/profile',
  'subpackages/wellness/pages/center/center',
  'pages/science-article/science-article',
  'subpackages/science-check-waiting/pages/article/article',
  'subpackages/science-diagnosis-understanding/pages/article/article',
  'subpackages/science-follow-up-life/pages/article/article',
  'subpackages/science-long-term-recovery/pages/article/article',
  'subpackages/science-preoperative-treatment/pages/article/article',
  'subpackages/science-radio-chemo-adjuvant/pages/article/article',
  'subpackages/science-surgery-recovery/pages/article/article',
  'subpackages/science-treatment-planning/pages/article/article'
]

test('awareness surfaces, record center, profile and every science article page expose the global font-size control', () => {
  PAGE_BASES.forEach((base) => {
    const config = JSON.parse(fs.readFileSync(path.join(ROOT, `${base}.json`), 'utf8'))
    const template = fs.readFileSync(path.join(ROOT, `${base}.wxml`), 'utf8')
    assert.equal(config.usingComponents['font-size-control'], '/components/font-size-control/font-size-control', base)
    assert.match(template, /<font-size-control[^>]*value="\{\{fontSizeLevel\}\}"[^>]*bind:change="onGlobalFontSizeChange"/, base)
  })
})

test('the shared control exposes all three awareness layout levels with 88rpx wrapping options', () => {
  const styles = fs.readFileSync(path.join(ROOT, 'components/font-size-control/font-size-control.wxss'), 'utf8')

  assert.deepEqual(LEVELS.map(({ level, label }) => [level, label]), [
    ['standard', '标准'], ['large', '大字'], ['extra-large', '特大字']
  ])
  assert.match(styles, /\.font-size-control__option\s*\{[^}]*min-width:\s*0/s)
  assert.match(styles, /\.font-size-control__option\s*\{[^}]*min-height:\s*88rpx/s)
})
