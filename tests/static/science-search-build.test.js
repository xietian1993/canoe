const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { getAllScienceArticles } = require('../../miniprogram/content/science')
const { getAwarenessArticles } = require('../../miniprogram/subpackages/breast-awareness/content')
const { getScienceLibraryArticles } = require('../../miniprogram/subpackages/science-library/content')
const { SEARCH_CONCEPTS } = require('../../miniprogram/subpackages/science-library/content/search-concepts')
const {
  buildScienceSearchIndex,
  resolveScienceSearchTarget
} = require('../../miniprogram/subpackages/science-library/domain/science-search')
const { SEARCH_INDEX } = require('../../miniprogram/subpackages/science-library/generated/search-index')
const {
  OUTPUT_PATH,
  buildScienceSearchIndexSource
} = require('../../scripts/build-science-search-index')

const DOCUMENT_KEYS = [
  'schemaVersion', 'documentId', 'sourceKind', 'articleId', 'title',
  'topicId', 'stageId', 'category', 'aliases', 'commonQuestions',
  'sections', 'route'
]
const SECTION_KEYS = ['sectionId', 'title', 'summary', 'terms']

test('projects every published article exactly once into the checked-in public authority', () => {
  const expectedIds = [
    ...getAllScienceArticles(),
    ...getAwarenessArticles(),
    ...getScienceLibraryArticles()
  ].map((article) => article.articleId || article.id)

  assert.equal(expectedIds.length, 90)
  assert.equal(SEARCH_INDEX.length, 90)
  assert.equal(new Set(SEARCH_INDEX.map((document) => document.documentId)).size, 90)
  assert.equal(new Set(SEARCH_INDEX.map((document) => document.articleId)).size, 90)
  assert.deepEqual([...SEARCH_INDEX.map((document) => document.articleId)].sort(), [...expectedIds].sort())
  assert.deepEqual(
    Object.fromEntries(['stage-science', 'breast-awareness', 'science-library'].map((kind) => [
      kind,
      SEARCH_INDEX.filter((document) => document.sourceKind === kind).length
    ])),
    { 'stage-science': 61, 'breast-awareness': 16, 'science-library': 13 }
  )

  for (const document of SEARCH_INDEX) {
    assert.deepEqual(Object.keys(document), DOCUMENT_KEYS)
    assert.equal(Object.isFrozen(document), true)
    assert.equal(Object.isFrozen(document.sections), true)
    for (const section of document.sections) {
      assert.deepEqual(Object.keys(section), SECTION_KEYS)
      assert.equal(Object.isFrozen(section), true)
      const target = resolveScienceSearchTarget(SEARCH_INDEX, document.documentId, section.sectionId)
      assert.ok(target)
      assert.equal(target.articleId, document.articleId)
      assert.equal(target.sectionId, section.sectionId)
      assert.equal(target.route.startsWith(document.route), true)
    }
  }
})

test('pure projection matches the generated module and serialization is byte-stable', () => {
  const rebuilt = buildScienceSearchIndex(
    getAllScienceArticles(),
    getAwarenessArticles(),
    getScienceLibraryArticles(),
    SEARCH_CONCEPTS
  )
  assert.deepEqual(rebuilt, SEARCH_INDEX)

  const first = buildScienceSearchIndexSource()
  const second = buildScienceSearchIndexSource()
  assert.equal(first, second)
  assert.equal(first, fs.readFileSync(OUTPUT_PATH, 'utf8'))
  assert.match(first, /^module\.exports = \{ SEARCH_INDEX: Object\.freeze\(/)
  assert.match(first, /\) \}\n$/)
})

test('builder rejects duplicate, unsafe, unresolved, and prototype-sensitive identities', () => {
  const stage = getAllScienceArticles()
  const awareness = getAwarenessArticles()
  const library = getScienceLibraryArticles()

  assert.throws(
    () => buildScienceSearchIndex([...stage, stage[0]], awareness, library, SEARCH_CONCEPTS),
    /duplicate article identity/
  )
  assert.throws(
    () => buildScienceSearchIndex([{ ...stage[0], articleId: '../unsafe' }], [], [], []),
    /invalid article identity/
  )
  assert.throws(
    () => buildScienceSearchIndex([{ ...stage[0], sections: [{ ...stage[0].sections[0], sectionId: '__proto__' }] }], [], [], []),
    /invalid section identity/
  )
  assert.throws(
    () => buildScienceSearchIndex(stage, awareness, library, [{
      conceptId: 'unknown-target',
      terms: ['审核词'],
      targets: [{ articleId: 'constructor', sectionId: 'overview' }]
    }]),
    /unresolved concept target/
  )

  const { articleId: omittedArticleId, ...withoutOwnArticleId } = stage[0]
  Object.defineProperty(Object.prototype, 'articleId', {
    value: omittedArticleId,
    configurable: true,
    enumerable: false
  })
  try {
    assert.throws(
      () => buildScienceSearchIndex([withoutOwnArticleId], [], [], []),
      /invalid article identity/
    )
  } finally {
    delete Object.prototype.articleId
  }
})
