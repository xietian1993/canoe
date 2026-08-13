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
    sections: [{ sectionId: 'detail', title: 'A' }],
    discoverKeywords: [
      { id: 'overview', label: '概览', sectionId: 'detail' },
      { id: 'detail', label: '详情', sectionId: 'detail' },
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

test('resolves keywords to independent semantic section routes and degrades stale sections to the article', () => {
  assert.deepEqual(resolveAwarenessKeywordTarget(articles, 'detail'), {
    id: 'detail',
    label: '详情',
    articleId: 'one',
    sectionId: 'detail',
    route: '/subpackages/breast-awareness/pages/article/article?id=one&sectionId=detail'
  })
  assert.deepEqual(resolveAwarenessKeywordTarget(articles, 'stale'), {
    id: 'stale',
    label: '旧目标',
    articleId: 'one',
    sectionId: null,
    route: '/subpackages/breast-awareness/pages/article/article?id=one'
  })
  assert.equal(resolveAwarenessKeywordTarget(articles, 'missing'), null)
})

test('keeps keyword targets stable when awareness sections are reordered', () => {
  const target = resolveAwarenessKeywordTarget(articles, 'detail')
  const reordered = [{ ...articles[0], sections: [{ sectionId: 'other-detail', title: 'Other' }, ...articles[0].sections] }]

  assert.equal(target.sectionId, 'detail')
  assert.deepEqual(resolveAwarenessKeywordTarget(reordered, 'detail'), target)
})

test('rejects article ids that cannot form safe selectors', () => {
  const unsafeArticles = [{
    id: 'unsafe id#target',
    sections: [{ sectionId: 'safe-target', title: 'A' }],
    discoverKeywords: [{ id: 'unsafe-target', label: '不安全目标', sectionId: 'safe-target' }]
  }]

  assert.deepEqual(buildAwarenessKeywordBatches(unsafeArticles), [])
  assert.equal(resolveAwarenessKeywordTarget(unsafeArticles, 'unsafe-target'), null)
})
