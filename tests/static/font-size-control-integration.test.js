const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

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
