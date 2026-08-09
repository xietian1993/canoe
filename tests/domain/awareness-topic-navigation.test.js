const test = require('node:test')
const assert = require('node:assert/strict')
const {
  buildAwarenessKeywordBatches,
  nextAwarenessKeywordBatchIndex,
  resolveAwarenessKeywordTarget
} = require('../../miniprogram/domain/awareness-topic-navigation')

const articles = [
  {
    id: 'one',
    sections: [{ title: 'A' }],
    discoverKeywords: [
      { id: 'overview', label: '概览', sectionIndex: null },
      { id: 'detail', label: '详情', sectionIndex: 0 },
      { id: 'stale', label: '旧目标', sectionIndex: 8 }
    ]
  }
]

test('builds stable non-empty keyword batches', () => {
  const batches = buildAwarenessKeywordBatches(articles, 2)
  assert.deepEqual(batches.map((batch) => batch.map((item) => item.id)), [['overview', 'detail'], ['stale']])
})

test('wraps the final keyword batch back to the first batch', () => {
  assert.equal(nextAwarenessKeywordBatchIndex(0, 3), 1)
  assert.equal(nextAwarenessKeywordBatchIndex(2, 3), 0)
  assert.equal(nextAwarenessKeywordBatchIndex(4, 0), 0)
})

test('resolves section anchors and degrades stale sections to the article anchor', () => {
  assert.equal(resolveAwarenessKeywordTarget(articles, 'detail').selector, '#awareness-section-one-0')
  assert.equal(resolveAwarenessKeywordTarget(articles, 'stale').selector, '#awareness-article-one')
  assert.equal(resolveAwarenessKeywordTarget(articles, 'missing'), null)
})

test('rejects article ids that cannot form safe selectors', () => {
  const unsafeArticles = [{
    id: 'unsafe id#target',
    sections: [{ title: 'A' }],
    discoverKeywords: [{ id: 'unsafe-target', label: '不安全目标', sectionIndex: 0 }]
  }]

  assert.deepEqual(buildAwarenessKeywordBatches(unsafeArticles), [])
  assert.equal(resolveAwarenessKeywordTarget(unsafeArticles, 'unsafe-target'), null)
})
