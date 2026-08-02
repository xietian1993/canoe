const test = require('node:test')
const assert = require('node:assert/strict')
const { getScienceArticle } = require('../../miniprogram/content/science')
const { FULL_DISCLAIMER } = require('../../miniprogram/content/science/science-sources')
const {
  buildScienceReadingPlan,
  applySpeechOverrides,
  splitSpeechText
} = require('../../miniprogram/services/science-reading-service')

test('builds a stable speech plan from visible article content without URLs', () => {
  const article = getScienceArticle('hereditary-breast-cancer-brca')
  const before = JSON.stringify(article)
  const first = buildScienceReadingPlan(article, { disclaimer: FULL_DISCLAIMER })
  const second = buildScienceReadingPlan(article, { disclaimer: FULL_DISCLAIMER })

  assert.equal(first.articleId, article.articleId)
  assert.ok(first.segments.length > 10)
  assert.deepEqual(first, second)
  assert.equal(first.segments.every((segment) => Array.from(segment.text).length <= 50), true)
  assert.equal(first.segments.every((segment) => /^speech_[a-z0-9-]+_\d+_[a-z0-9]+$/.test(segment.segmentId)), true)
  assert.equal(first.segments.some((segment) => /https?:\/\//.test(segment.text)), false)
  assert.match(first.segments.map((segment) => segment.text).join(''), /不能替代执业医师/)
  assert.equal(JSON.stringify(article), before)
})

test('speech overrides improve reviewed abbreviation pronunciation only in speech text', () => {
  const source = 'HER2、Ki-67、CDK4/6、BRCA1/2、MRI、CT、ER、PR'
  const spoken = applySpeechOverrides(source, 'hereditary-breast-cancer-brca')
  assert.match(spoken, /H E R 二/)
  assert.match(spoken, /K i 六十七/)
  assert.match(spoken, /C D K 四斜杠六/)
  assert.match(spoken, /B R C A 一斜杠二/)
  assert.equal(source, 'HER2、Ki-67、CDK4/6、BRCA1/2、MRI、CT、ER、PR')
})

test('semantic splitter handles long sentences, punctuation and numeric ranges', () => {
  const longSentence = `检查时间可能是2026-08-02至2026-08-12，${'这是一段需要慢慢听懂的科普说明'.repeat(9)}。`
  const segments = splitSpeechText(longSentence)
  assert.ok(segments.length > 3)
  assert.equal(segments.every((text) => text.trim() && Array.from(text).length <= 50), true)
  assert.deepEqual(splitSpeechText('，。！？；、：'), [])
})

test('invalid or unpublished article returns an empty safe plan', () => {
  assert.deepEqual(buildScienceReadingPlan(null), { articleId: '', segments: [] })
  assert.deepEqual(buildScienceReadingPlan({ articleId: 'draft', reviewStatus: 'draft' }), { articleId: 'draft', segments: [] })
})
