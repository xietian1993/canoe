const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')

test('science article page has a complete native bundle without remote rendering', () => {
  const base = path.join(ROOT, 'miniprogram/pages/science-article/science-article')
  for (const extension of ['.js', '.json', '.wxml', '.wxss']) assert.equal(fs.existsSync(base + extension), true)
  const wxml = fs.readFileSync(base + '.wxml', 'utf8')
  const sharedView = fs.readFileSync(path.join(ROOT, 'miniprogram/components/science-article-view/science-article-view.wxml'), 'utf8')
  assert.doesNotMatch(wxml, /rich-text|web-view/)
  assert.match(wxml, /science-article-view/)
  assert.match(sharedView, /先看一分钟/)
  assert.match(sharedView, /资料整理复核/)
  assert.match(sharedView, /可以向医护团队询问什么/)
})
