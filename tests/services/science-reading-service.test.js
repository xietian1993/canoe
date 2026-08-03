const test = require('node:test')
const assert = require('node:assert/strict')

const {
  applySpeechOverrides,
  buildScienceReadingPlan,
  splitSpeechText
} = require('../../miniprogram/services/science-reading-service')

const article = {
  articleId: 'sample-article',
  title: '治疗科普',
  description: '慢慢了解，再和医生确认。',
  oneMinuteSummary: ['HER2 是一个医学缩写。'],
  sections: [{ heading: '需要知道', paragraphs: ['这是一段用于验证语义分段的文字。'.repeat(8)] }],
  questionsForCareTeam: ['这与我的情况有什么关系？'],
  sources: [{ url: 'https://example.com/private-from-speech' }]
}

test('builds a stable public-article reading plan with segments no longer than 50 characters', () => {
  const before = JSON.stringify(article)
  const first = buildScienceReadingPlan(article)
  const second = buildScienceReadingPlan(article)
  assert.ok(first.segments.length > 5)
  assert.ok(first.segments.every((segment) => Array.from(segment.text).length <= 50))
  assert.deepEqual(first, second)
  assert.equal(JSON.stringify(article), before)
})

test('excludes source URLs and includes the concise medical boundary', () => {
  const spoken = buildScienceReadingPlan(article).segments.map((segment) => segment.text).join('')
  assert.doesNotMatch(spoken, /https?:\/\//)
  assert.match(spoken, /不能替代医生/)
})

test('applies reviewed pronunciation overrides without changing visible article data', () => {
  assert.equal(
    applySpeechOverrides('HER2、Ki-67、CDK4/6、BRCA1/2', 'sample-article'),
    'H E R 二、K i 六十七、C D K 四杠六、B R C A 一和二'
  )
})

test('semantic splitter drops empty punctuation-only values', () => {
  assert.deepEqual(splitSpeechText('。！？；'), [])
})
