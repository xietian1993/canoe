const test = require('node:test')
const assert = require('node:assert/strict')
const {
  SCORE,
  TOPICS,
  groupScienceDocuments,
  normalizeScienceQuery,
  resolveScienceSearchTarget,
  searchScienceIndex
} = require('../../miniprogram/subpackages/science-library/domain/science-search')
const { SEARCH_CONCEPTS } = require('../../miniprogram/subpackages/science-library/content/search-concepts')
const { SEARCH_INDEX } = require('../../miniprogram/subpackages/science-library/generated/search-index')

function document(overrides = {}) {
  return {
    schemaVersion: 1,
    documentId: 'stage-science-alpha-article',
    sourceKind: 'stage-science',
    articleId: 'alpha-article',
    title: '普通标题',
    topicId: 'testing-imaging',
    stageId: 'check-waiting',
    category: '检查与等待',
    aliases: [],
    commonQuestions: [],
    sections: [
      { sectionId: 'overview', title: '第一节', summary: '公开摘要', terms: [] }
    ],
    route: '/subpackages/science-check-waiting/pages/article/article?articleId=alpha-article',
    ...overrides
  }
}

test('normalizes full-width mixed-case patient wording and rejects invalid query lengths', () => {
  assert.equal(normalizeScienceQuery('  ＨｅＲ－２　２＋， IHC／ISH  '), 'her2 2+ ihc ish')
  assert.equal(normalizeScienceQuery('  胸口的港   和\t手臂上的管  '), '胸口的港 和 手臂上的管')
  assert.equal(normalizeScienceQuery('ＡＢc-１２'), 'abc12')
  assert.equal(normalizeScienceQuery(''), null)
  assert.equal(normalizeScienceQuery('　，／－  '), null)
  assert.equal(normalizeScienceQuery('问'.repeat(80)), '问'.repeat(80))
  assert.equal(normalizeScienceQuery('问'.repeat(81)), null)
  assert.equal(normalizeScienceQuery({ toString: () => 'HER2' }), null)
})

test('rejects punctuation-only, raw-overlong, and malformed Unicode queries by code point', () => {
  const invalidQueries = [
    '+',
    '＋',
    `HER2${','.repeat(100)}`,
    `HER2\uD800`,
    `HER2\uDC00`
  ]

  for (const query of invalidQueries) {
    assert.equal(normalizeScienceQuery(query), null)
    assert.deepEqual(searchScienceIndex(SEARCH_INDEX, query), [])
  }

  const astralLetter = '𠮷'
  assert.equal(normalizeScienceQuery(astralLetter.repeat(80)), astralLetter.repeat(80))
  assert.equal(normalizeScienceQuery(astralLetter.repeat(81)), null)
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, astralLetter.repeat(80)), [])
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, astralLetter.repeat(81)), [])
  assert.equal(normalizeScienceQuery('HER2 2+'), 'her2 2+')
})

test('literal reviewed questions rank the intended article section first', () => {
  const cases = [
    ['HER-2 2+ 是什么意思', 'her2-ihc-ish-results', 'testing-path'],
    ['胸口的港和手臂上的管怎么选', 'port-picc-cvc-comparison', 'daily-life-comparison'],
    ['手麻脚麻怎么办', 'peripheral-neuropathy-safety', 'daily-safety'],
    ['三阴是不是没有药了', 'triple-negative-common-questions', 'available-conversations'],
    ['三阴是不是没药了', 'triple-negative-common-questions', 'available-conversations'],
    ['发烧了能不能继续化疗', 'fever-infection-neutropenia', 'follow-hospital-thresholds'],
    ['治疗前为什么查肝功能', 'pre-treatment-blood-tests', 'why-these-tests']
  ]

  for (const [query, articleId, sectionId] of cases) {
    const first = searchScienceIndex(SEARCH_INDEX, query, { limit: 5 })[0]
    assert.ok(first, `expected a reviewed result for ${query}`)
    assert.equal(first.articleId, articleId)
    assert.equal(first.sectionId, sectionId)
  }
})

test('results expose only the reviewed public wording that explains a match', () => {
  const cases = [
    ['病理报告', '病理报告先看哪些栏目？'],
    ['HER-2 2+', 'HER2 2+'],
    ['我想知道胸口的港和手臂上的管怎么选', '胸口的港和手臂上的管怎么选']
  ]

  for (const [query, matchText] of cases) {
    const first = searchScienceIndex(SEARCH_INDEX, query, { limit: 1 })[0]
    assert.ok(first, `expected a result for ${query}`)
    assert.equal(first.matchText, matchText)
    const document = SEARCH_INDEX.find((item) => item.documentId === first.documentId)
    const section = document.sections.find((item) => item.sectionId === first.sectionId)
    assert.ok([
      document.title,
      document.category,
      ...document.aliases,
      ...document.commonQuestions,
      section.title,
      section.summary,
      ...section.terms
    ].includes(first.matchText), 'match text must come from reviewed public index data')
  }

  const privatePrefix = '这是我的私人备注'
  const first = searchScienceIndex(SEARCH_INDEX, `${privatePrefix}胸口的港和手臂上的管怎么选`, { limit: 1 })[0]
  assert.ok(first)
  assert.doesNotMatch(first.matchText, new RegExp(privatePrefix))
})

test('short queries find longer reviewed public fields across all article families', () => {
  const cases = [
    ['病理报告', 'stage-science', 'pathology-report-first-look', 'overview'],
    ['筛查', 'breast-awareness', 'screening-and-symptoms', 'screening-or-symptoms'],
    ['手术', 'stage-science', 'preparing-for-surgery', 'overview'],
    ['放疗', 'stage-science', 'radiation-types-and-fractions', 'overview'],
    ['化疗', 'stage-science', 'chemotherapy-drug-groups', 'overview'],
    ['内分泌治疗', 'science-library', 'er-pr-positive-basics', 'treatment-conversation'],
    ['营养', 'stage-science', 'balanced-diet-and-supplements', 'overview'],
    ['活检', 'stage-science', 'sentinel-vs-axillary', 'overview'],
    ['穿刺或取样', 'breast-awareness', 'cysts-and-common-wording', 'sampling-context'],
    ['检测路径', 'science-library', 'her2-ihc-ish-results', 'testing-path'],
    ['家族史会怎样影响筛查', 'stage-science', 'risk-factors-not-causes', 'overview']
  ]

  for (const [query, sourceKind, articleId, sectionId] of cases) {
    const first = searchScienceIndex(SEARCH_INDEX, query, { limit: 5 })[0]
    assert.ok(first, `expected a reviewed public-field result for ${query}`)
    assert.deepEqual(
      [first.sourceKind, first.articleId, first.sectionId],
      [sourceKind, articleId, sectionId],
      `${query} must rank its reviewed public target first`
    )
  }

  // These review probes occur only in projected summaries or not at all. They
  // must remain no-result rather than weakening the reliable-match boundary.
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, '复查'), [])
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, '钼靶'), [])
})

test('public English fields use token boundaries while reviewed concepts keep query-contains-term semantics', () => {
  const publicEnglish = [
    document({
      documentId: 'stage-science-portability-guide',
      articleId: 'portability-guide',
      title: 'Portability guide',
      route: '/subpackages/science-check-waiting/pages/article/article?articleId=portability-guide'
    }),
    document({
      documentId: 'stage-science-fishery-guide',
      articleId: 'fishery-guide',
      title: 'Fishery guide',
      route: '/subpackages/science-check-waiting/pages/article/article?articleId=fishery-guide'
    })
  ]
  assert.deepEqual(searchScienceIndex(publicEnglish, 'port'), [])
  assert.deepEqual(searchScienceIndex(publicEnglish, 'fish'), [])

  for (const query of ['PICC', 'HER2', 'MRI']) {
    assert.ok(searchScienceIndex(SEARCH_INDEX, query).length > 0, `${query} must match an exact reviewed public token`)
  }

  const longerPatientWording = searchScienceIndex(SEARCH_INDEX, '我想知道胸口的港和手臂上的管怎么选', { limit: 1 })[0]
  assert.deepEqual(
    [longerPatientWording.articleId, longerPatientWording.sectionId],
    ['port-picc-cvc-comparison', 'daily-life-comparison']
  )
})

test('a longest reviewed term keeps its explicit section ahead of an incidental public title match', () => {
  const collision = document({
    sections: [
      { sectionId: 'incidental-title', title: '中性粒细胞是什么', summary: '公开摘要', terms: [] },
      { sectionId: 'reviewed-target', title: '需要记录的变化', summary: '公开摘要', terms: ['中性粒细胞'] }
    ]
  })

  const first = searchScienceIndex([collision], '中性粒细胞', { limit: 1 })[0]
  assert.equal(first.sectionId, 'reviewed-target')
})

test('fixed score stays ahead of a reviewed-term flag across documents', () => {
  const termMatch = document({
    documentId: 'stage-science-term-match',
    articleId: 'term-match',
    title: '其他标题',
    sections: [
      { sectionId: 'reviewed-target', title: '其他小节', summary: '公开摘要', terms: ['needle'] }
    ],
    route: '/subpackages/science-check-waiting/pages/article/article?articleId=term-match'
  })
  const titleMatch = document({
    documentId: 'stage-science-title-match',
    articleId: 'title-match',
    title: 'needle 指南',
    route: '/subpackages/science-check-waiting/pages/article/article?articleId=title-match'
  })

  const results = searchScienceIndex([termMatch, titleMatch], 'needle')
  assert.deepEqual(results.map((result) => [result.documentId, result.score]), [
    ['stage-science-title-match', SCORE.title],
    ['stage-science-term-match', SCORE.term]
  ])
})

test('reviewed candidate text uses its projection bound while raw queries remain limited to 80 code points', () => {
  const summaryAtBound = `${'甲'.repeat(178)}医生`
  const summaryOverBound = `${'甲'.repeat(179)}医生`
  assert.equal(Array.from(summaryAtBound).length, 180)
  assert.equal(Array.from(summaryOverBound).length, 181)

  const withSummary = (summary) => document({
    title: '医生指南',
    sections: [
      { sectionId: 'first', title: '第一节', summary: '公开摘要', terms: [] },
      { sectionId: 'candidate', title: '第二节', summary, terms: [] }
    ]
  })

  const bounded = searchScienceIndex([withSummary(summaryAtBound)], '医生', { limit: 1 })[0]
  assert.equal(bounded.sectionId, 'candidate')
  assert.equal(bounded.score, SCORE.title + SCORE.summary)

  for (const invalidCandidate of [summaryOverBound, `医生\uD800`]) {
    const result = searchScienceIndex([withSummary(invalidCandidate)], '医生', { limit: 1 })[0]
    assert.equal(result.sectionId, 'first')
    assert.equal(result.score, SCORE.title)
  }

  assert.equal(normalizeScienceQuery('医'.repeat(80)), '医'.repeat(80))
  assert.equal(normalizeScienceQuery('医'.repeat(81)), null)
})

test('real long summaries can contribute only after a reliable public-field match', () => {
  const riskResult = searchScienceIndex(SEARCH_INDEX, '医生', { limit: 50 })
    .find((result) => result.articleId === 'risk-factors-not-causes')

  assert.ok(riskResult)
  assert.equal(riskResult.sectionId, 'care-team')
  assert.equal(riskResult.score, SCORE.commonQuestion + SCORE.summary)
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, '归因清单'), [])
})

test('uses only the fixed integer field weights and excludes summary-only coincidences', () => {
  assert.deepEqual(SCORE, {
    title: 100,
    topic: 90,
    commonQuestion: 80,
    alias: 70,
    sectionTitle: 55,
    term: 45,
    summary: 20
  })
  const allFields = document({
    title: 'needle',
    category: 'needle',
    aliases: ['needle'],
    commonQuestions: ['needle'],
    sections: [
      { sectionId: 'overview', title: 'needle', summary: 'needle', terms: ['needle'] }
    ]
  })
  const summaryOnly = document({
    documentId: 'stage-science-summary-only',
    articleId: 'summary-only',
    sections: [
      { sectionId: 'overview', title: '其他内容', summary: 'needle', terms: [] }
    ],
    route: '/subpackages/science-check-waiting/pages/article/article?articleId=summary-only'
  })

  const results = searchScienceIndex([summaryOnly, allFields], 'needle', { limit: 5 })
  assert.equal(results.length, 1)
  assert.equal(results[0].documentId, 'stage-science-alpha-article')
  assert.equal(results[0].score, 460)
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, '完全没有审核映射的低相关表达'), [])
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, 'three'), [])
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, 'portability'), [])
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, 'fishery'), [])
})

test('breaks equal scores by topic, article declaration, section declaration, and document id', () => {
  const reaction = document({
    documentId: 'science-library-zeta',
    sourceKind: 'science-library',
    articleId: 'zeta',
    topicId: 'reaction-management',
    stageId: null,
    category: '治疗反应管理',
    commonQuestions: ['共同问法'],
    sections: [
      { sectionId: 'first', title: '第一节', summary: '摘要一', terms: ['共同术语'] },
      { sectionId: 'second', title: '第二节', summary: '摘要二', terms: ['共同术语'] }
    ],
    route: '/subpackages/science-library/pages/article/article?articleId=zeta'
  })
  const subtypeB = document({
    documentId: 'science-library-beta',
    sourceKind: 'science-library',
    articleId: 'beta',
    topicId: 'subtype-pathology',
    stageId: null,
    category: '分型与病理',
    commonQuestions: ['共同问法'],
    route: '/subpackages/science-library/pages/article/article?articleId=beta'
  })
  const subtypeA = document({
    documentId: 'science-library-alpha',
    sourceKind: 'science-library',
    articleId: 'alpha',
    topicId: 'subtype-pathology',
    stageId: null,
    category: '分型与病理',
    commonQuestions: ['共同问法'],
    route: '/subpackages/science-library/pages/article/article?articleId=alpha'
  })

  assert.deepEqual(
    searchScienceIndex([reaction, subtypeB, subtypeA], '共同问法').map((item) => item.documentId),
    ['science-library-beta', 'science-library-alpha', 'science-library-zeta']
  )
  assert.equal(searchScienceIndex([reaction], '共同术语')[0].sectionId, 'first')

  const sameArticle = [
    document({ documentId: 'stage-science-zulu', articleId: 'zulu', commonQuestions: ['相同问题'], route: '/subpackages/science-check-waiting/pages/article/article?articleId=zulu' }),
    document({ documentId: 'stage-science-alpha-two', articleId: 'alpha-two', commonQuestions: ['相同问题'], route: '/subpackages/science-check-waiting/pages/article/article?articleId=alpha-two' })
  ]
  assert.deepEqual(
    searchScienceIndex(sameArticle, '相同问题').map((item) => item.documentId),
    ['stage-science-zulu', 'stage-science-alpha-two']
  )
})

test('groups in the fixed eight-topic order and returns defensive document clones', () => {
  assert.deepEqual(TOPICS.map((topic) => topic.label), [
    '分型与病理',
    '检查与影像',
    '手术与恢复',
    '放化疗与系统治疗',
    '导管与输液',
    '治疗反应管理',
    '营养、活动与生活',
    '康复与随访'
  ])
  const groups = groupScienceDocuments(SEARCH_INDEX)
  assert.deepEqual(groups.map((group) => group.topicId), TOPICS.map((topic) => topic.topicId))
  assert.equal(groups.reduce((sum, group) => sum + group.documents.length, 0), 90)

  const originalTitle = SEARCH_INDEX[0].title
  groups.find((group) => group.documents.length).documents[0].title = '被修改'
  assert.equal(SEARCH_INDEX[0].title, originalTitle)

  const result = searchScienceIndex(SEARCH_INDEX, 'HER2 2+', { limit: 1 })[0]
  result.title = '被修改'
  result.summary = '被修改'
  const fresh = searchScienceIndex(SEARCH_INDEX, 'HER2 2+', { limit: 1 })[0]
  assert.notEqual(fresh.title, '被修改')
  assert.notEqual(fresh.summary, '被修改')
})

test('resolves only owned safe sections and falls back to a valid article top', () => {
  const documentId = 'science-library-her2-ihc-ish-results'
  const baseRoute = '/subpackages/science-library/pages/article/article?articleId=her2-ihc-ish-results'
  assert.deepEqual(resolveScienceSearchTarget(SEARCH_INDEX, documentId, 'testing-path'), {
    documentId,
    sourceKind: 'science-library',
    articleId: 'her2-ihc-ish-results',
    sectionId: 'testing-path',
    route: `${baseRoute}&sectionId=testing-path`
  })
  assert.deepEqual(resolveScienceSearchTarget(SEARCH_INDEX, documentId, '__proto__'), {
    documentId,
    sourceKind: 'science-library',
    articleId: 'her2-ihc-ish-results',
    sectionId: null,
    route: baseRoute
  })
  assert.equal(resolveScienceSearchTarget(SEARCH_INDEX, '__proto__', 'testing-path'), null)
  assert.equal(resolveScienceSearchTarget(SEARCH_INDEX, 'missing-document', 'testing-path'), null)

  const target = resolveScienceSearchTarget(SEARCH_INDEX, documentId, 'testing-path')
  target.route = 'changed'
  assert.equal(resolveScienceSearchTarget(SEARCH_INDEX, documentId, 'testing-path').route, `${baseRoute}&sectionId=testing-path`)
})

test('reviewed concepts are deeply immutable and have explicit safe targets', () => {
  assert.equal(Object.isFrozen(SEARCH_CONCEPTS), true)
  assert.ok(SEARCH_CONCEPTS.length >= 12)
  for (const concept of SEARCH_CONCEPTS) {
    assert.equal(Object.isFrozen(concept), true)
    assert.equal(Object.isFrozen(concept.terms), true)
    assert.equal(Object.isFrozen(concept.targets), true)
    assert.match(concept.conceptId, /^[a-z][a-z0-9-]{2,63}$/)
    assert.ok(concept.terms.length > 0)
    assert.ok(concept.targets.length > 0)
    for (const target of concept.targets) {
      assert.deepEqual(Object.keys(target), ['articleId', 'sectionId'])
      assert.match(target.articleId, /^[a-z][a-z0-9-]{2,63}$/)
      assert.match(target.sectionId, /^[a-z][a-z0-9-]{2,63}$/)
    }
  }
})

test('every reviewed concept term includes its explicit target without reverse-substring drift', () => {
  for (const concept of SEARCH_CONCEPTS) {
    for (const term of concept.terms) {
      const results = searchScienceIndex(SEARCH_INDEX, term, { limit: 50 })
      const first = results[0]
      assert.ok(first, `${concept.conceptId}/${term} must have a result`)
      for (const target of concept.targets) {
        assert.ok(
          results.some((result) => result.articleId === target.articleId && result.sectionId === target.sectionId),
          `${concept.conceptId}/${term} must include ${target.articleId}/${target.sectionId}`
        )
      }
    }
  }
  assert.equal(searchScienceIndex(SEARCH_INDEX, '三阴')[0].sectionId, 'what-triple-negative-means')
  assert.equal(searchScienceIndex(SEARCH_INDEX, '胸口的港')[0].sectionId, 'placement-and-use')
  assert.equal(searchScienceIndex(SEARCH_INDEX, 'ER 阴性 PR 阴性 HER2 阴性')[0].articleId, 'triple-negative-common-questions')
  assert.ok(searchScienceIndex(SEARCH_INDEX, '中性粒细胞').some((result) => (
    result.articleId === 'pre-treatment-blood-tests' && result.sectionId === 'why-these-tests'
  )))
})

test('malformed indexes and options fail closed without prototype-chain lookup', () => {
  const inherited = Object.create(document())
  assert.deepEqual(searchScienceIndex([inherited], '普通标题'), [])
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, 'HER2', { limit: 0 }), [])
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, 'HER2', { limit: 1.5 }), [])
  assert.deepEqual(groupScienceDocuments([inherited]), [])
  assert.equal(resolveScienceSearchTarget([inherited], 'stage-science-alpha-article', 'overview'), null)
})

test('accessor and proxy shaped runtime inputs fail closed without invoking user code', () => {
  const hostileDocument = document()
  Object.defineProperty(hostileDocument, 'title', {
    enumerable: true,
    get() { throw new Error('hostile title getter') }
  })
  const hostileOptions = {}
  Object.defineProperty(hostileOptions, 'limit', {
    enumerable: true,
    get() { throw new Error('hostile limit getter') }
  })
  const hostileIndex = new Proxy([], {
    get() { throw new Error('hostile index proxy') }
  })

  assert.deepEqual(searchScienceIndex([hostileDocument], '普通标题'), [])
  assert.deepEqual(searchScienceIndex(SEARCH_INDEX, 'HER2', hostileOptions), [])
  assert.deepEqual(searchScienceIndex(hostileIndex, 'HER2'), [])
  assert.deepEqual(groupScienceDocuments([hostileDocument]), [])
  assert.deepEqual(groupScienceDocuments(hostileIndex), [])
  assert.equal(resolveScienceSearchTarget([hostileDocument], 'stage-science-alpha-article', 'overview'), null)
  assert.equal(resolveScienceSearchTarget(hostileIndex, 'stage-science-alpha-article', 'overview'), null)
})
