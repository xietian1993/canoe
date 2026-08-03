const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

test('science reader exposes text-labelled controls and foreground lifecycle cleanup', () => {
  const root = path.join(__dirname, '../../miniprogram/components/science-reader')
  for (const extension of ['js', 'json', 'wxml', 'wxss']) {
    assert.equal(fs.existsSync(path.join(root, `science-reader.${extension}`)), true)
  }
  const js = fs.readFileSync(path.join(root, 'science-reader.js'), 'utf8')
  const wxml = fs.readFileSync(path.join(root, 'science-reader.wxml'), 'utf8')
  const provider = fs.readFileSync(path.join(root, '../../services/science-speech-provider.js'), 'utf8')
  assert.match(wxml, /听这篇科普/)
  assert.match(wxml, /第 \{\{currentNumber\}\} \/ \{\{total\}\} 段/)
  assert.match(wxml, /data-rate="0\.8"/)
  assert.match(wxml, /data-rate="1"/)
  assert.match(wxml, /data-rate="1\.2"/)
  assert.match(js, /pageLifetimes[\s\S]*hide/)
  assert.match(js, /detached[\s\S]*destroy/)
  assert.match(js, /requirePlugin\('WechatSI'\)/)
  assert.match(`${js}\n${provider}`, /现在暂时没能准备好朗读/)
  assert.doesNotMatch(`${js}\n${wxml}`, /getBackgroundAudioManager|background-audio-manager|RecorderManager|createRecorder|microphone/)
})

test('shared article view registers and renders one science reader', () => {
  const root = path.join(__dirname, '../../miniprogram/components/science-article-view')
  const config = JSON.parse(fs.readFileSync(path.join(root, 'science-article-view.json'), 'utf8'))
  const wxml = fs.readFileSync(path.join(root, 'science-article-view.wxml'), 'utf8')
  assert.equal(config.usingComponents['science-reader'], '../science-reader/science-reader')
  assert.equal((wxml.match(/<science-reader\b/g) || []).length, 1)
  assert.match(wxml, /article="\{\{article\}\}"/)
  assert.match(wxml, /disclaimer="\{\{disclaimer\}\}"/)
})
