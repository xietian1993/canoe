const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

test('science reader exposes user-initiated foreground listening controls', () => {
  const root = path.join(__dirname, '../../miniprogram/components/science-reader')
  for (const extension of ['js', 'json', 'wxml', 'wxss']) {
    assert.equal(fs.existsSync(path.join(root, `science-reader.${extension}`)), true)
  }
  const wxml = fs.readFileSync(path.join(root, 'science-reader.wxml'), 'utf8')
  const js = fs.readFileSync(path.join(root, 'science-reader.js'), 'utf8')
  assert.match(wxml, /听这篇科普/)
  assert.match(wxml, /朗读功能准备中/)
  assert.match(wxml, /wx:if="{{available}}"/)
  assert.match(wxml, /disabled="{{true}}"/)
  assert.match(wxml, /播放|继续/)
  assert.match(wxml, /暂停/)
  assert.match(wxml, /停止/)
  assert.match(wxml, /上一段/)
  assert.match(wxml, /下一段/)
  assert.match(wxml, /currentNumber.*total/s)
  assert.match(js, /pageLifetimes[\s\S]*hide/)
  assert.match(js, /lifetimes[\s\S]*detached/)
  assert.doesNotMatch(js + wxml, /backgroundAudio|RecorderManager|microphone/i)

  const wxss = fs.readFileSync(path.join(root, 'science-reader.wxss'), 'utf8')
  assert.match(wxss, /min-height:\s*88rpx/)
  assert.doesNotMatch(wxss, /line-height:\s*76rpx/)
})

test('article view mounts the shared reader after its illustration', () => {
  const root = path.join(__dirname, '../../miniprogram/components/science-article-view')
  const config = JSON.parse(fs.readFileSync(path.join(root, 'science-article-view.json'), 'utf8'))
  const wxml = fs.readFileSync(path.join(root, 'science-article-view.wxml'), 'utf8')
  assert.equal(config.usingComponents['science-reader'], '/components/science-reader/science-reader')
  assert.match(wxml, /<science-reader article="{{article}}" disclaimer="{{disclaimer}}"/)
  assert.ok(wxml.indexOf('<science-reader') > wxml.indexOf('science-view__illustration-card'))
})
