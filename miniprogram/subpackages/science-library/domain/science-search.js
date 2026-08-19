const { SEARCH_CONCEPTS } = require('../content/search-concepts')

const SCORE = Object.freeze({
  title: 100,
  topic: 90,
  commonQuestion: 80,
  alias: 70,
  sectionTitle: 55,
  term: 45,
  summary: 20
})

const TOPICS = Object.freeze([
  Object.freeze({ topicId: 'subtype-pathology', label: '分型与病理' }),
  Object.freeze({ topicId: 'testing-imaging', label: '检查与影像' }),
  Object.freeze({ topicId: 'surgery-recovery', label: '手术与恢复' }),
  Object.freeze({ topicId: 'systemic-treatment', label: '放化疗与系统治疗' }),
  Object.freeze({ topicId: 'vascular-access', label: '导管与输液' }),
  Object.freeze({ topicId: 'reaction-management', label: '治疗反应管理' }),
  Object.freeze({ topicId: 'life-during-treatment', label: '营养、活动与生活' }),
  Object.freeze({ topicId: 'recovery-follow-up', label: '康复与随访' })
])

const SAFE_ID = /^[a-z][a-z0-9-]{2,119}$/
const SAFE_SECTION_ID = /^[a-z][a-z0-9-]{2,63}$/
const SOURCE_KINDS = Object.freeze(['stage-science', 'breast-awareness', 'science-library'])
const DOCUMENT_KEYS = Object.freeze([
  'schemaVersion', 'documentId', 'sourceKind', 'articleId', 'title',
  'topicId', 'stageId', 'category', 'aliases', 'commonQuestions',
  'sections', 'route'
])
const SECTION_KEYS = Object.freeze(['sectionId', 'title', 'summary', 'terms'])
const MAX_QUERY_CODE_POINTS = 80
const MAX_INDEXED_TEXT_CODE_POINTS = 180
const TOPIC_BY_ID = new Map(TOPICS.map((topic, index) => [topic.topicId, { ...topic, index }]))
const STAGE_TOPIC = new Map([
  ['check-waiting', 'testing-imaging'],
  ['diagnosis-understanding', 'subtype-pathology'],
  ['treatment-planning', 'systemic-treatment'],
  ['preoperative-treatment', 'systemic-treatment'],
  ['surgery-recovery', 'surgery-recovery'],
  ['radio-chemo-adjuvant', 'systemic-treatment'],
  ['long-term-recovery', 'life-during-treatment'],
  ['follow-up-life', 'recovery-follow-up']
])
const STAGE_LABEL = new Map([
  ['check-waiting', '检查与等待'],
  ['diagnosis-understanding', '确诊与了解'],
  ['treatment-planning', '制定治疗方案'],
  ['preoperative-treatment', '术前治疗'],
  ['surgery-recovery', '手术与恢复'],
  ['radio-chemo-adjuvant', '放化疗与辅助治疗'],
  ['long-term-recovery', '长期恢复'],
  ['follow-up-life', '随访生活']
])
const AWARENESS_TOPIC = new Map([
  ['认识变化', 'testing-imaging'],
  ['筛查与影像', 'testing-imaging'],
  ['常见发现', 'testing-imaging'],
  ['就医与决策', 'recovery-follow-up']
])

function isPlainRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function hasExactKeys(value, expected) {
  if (!isPlainRecord(value)) return false
  const keys = Object.keys(value)
  if (keys.length !== expected.length) return false
  const allowed = new Set(expected)
  return keys.every((key) => allowed.has(key))
}

function hasOwnKeys(value, expected) {
  return isPlainRecord(value) && expected.every((key) => Object.prototype.hasOwnProperty.call(value, key))
}

function isText(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isTextList(value) {
  return Array.isArray(value) && value.every(isText)
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value
  Object.values(value).forEach(deepFreeze)
  return Object.freeze(value)
}

function truncateText(value, maximum = 180) {
  return Array.from(String(value || '').trim()).slice(0, maximum).join('')
}

function uniqueTexts(values) {
  const seen = new Set()
  const output = []
  for (const value of Array.isArray(values) ? values : []) {
    if (!isText(value)) continue
    const normalized = normalizeIndexedCandidate(value)
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    output.push(value.trim())
  }
  return output
}

function isValidRawText(value, maximum) {
  let codePoints = 0
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index)
    if (codeUnit >= 0xD800 && codeUnit <= 0xDBFF) {
      const nextCodeUnit = value.charCodeAt(index + 1)
      if (!(nextCodeUnit >= 0xDC00 && nextCodeUnit <= 0xDFFF)) return false
      index += 1
    } else if (codeUnit >= 0xDC00 && codeUnit <= 0xDFFF) {
      return false
    }
    codePoints += 1
    if (codePoints > maximum) return false
  }
  return true
}

function normalizeSearchText(value, maximum) {
  if (typeof value !== 'string' || !isValidRawText(value, maximum)) return null
  let normalized = value.normalize('NFKC').toLocaleLowerCase('en-US')
  normalized = normalized.replace(/([\p{L}\p{N}])[-‐‑‒–—―]+(?=[\p{L}\p{N}])/gu, '$1')
  normalized = normalized.replace(/[^\p{L}\p{N}+]+/gu, ' ').trim().replace(/\s+/g, ' ')
  if (!/[\p{L}\p{N}]/u.test(normalized) || Array.from(normalized).length > maximum) return null
  return normalized
}

function normalizeScienceQuery(value) {
  return normalizeSearchText(value, MAX_QUERY_CODE_POINTS)
}

function normalizeIndexedCandidate(value) {
  return normalizeSearchText(value, MAX_INDEXED_TEXT_CODE_POINTS)
}

function routeFor(sourceKind, articleId, stageId) {
  if (sourceKind === 'stage-science') {
    return `/subpackages/science-${stageId}/pages/article/article?articleId=${articleId}`
  }
  if (sourceKind === 'breast-awareness') {
    return `/subpackages/breast-awareness/pages/article/article?id=${articleId}`
  }
  return `/subpackages/science-library/pages/article/article?articleId=${articleId}`
}

function cloneSection(section) {
  return {
    sectionId: section.sectionId,
    title: section.title,
    summary: section.summary,
    terms: [...section.terms]
  }
}

function cloneDocument(document) {
  return {
    schemaVersion: document.schemaVersion,
    documentId: document.documentId,
    sourceKind: document.sourceKind,
    articleId: document.articleId,
    title: document.title,
    topicId: document.topicId,
    stageId: document.stageId,
    category: document.category,
    aliases: [...document.aliases],
    commonQuestions: [...document.commonQuestions],
    sections: document.sections.map(cloneSection),
    route: document.route
  }
}

function validDocument(document) {
  if (!hasExactKeys(document, DOCUMENT_KEYS)) return false
  if (document.schemaVersion !== 1) return false
  if (!SAFE_ID.test(document.documentId) || !SAFE_ID.test(document.articleId)) return false
  if (!SOURCE_KINDS.includes(document.sourceKind) || document.documentId !== `${document.sourceKind}-${document.articleId}`) return false
  if (!isText(document.title) || !TOPIC_BY_ID.has(document.topicId) || !isText(document.category)) return false
  if (document.stageId !== null && (typeof document.stageId !== 'string' || !SAFE_ID.test(document.stageId))) return false
  if (!isTextList(document.aliases) || !isTextList(document.commonQuestions)) return false
  if (!Array.isArray(document.sections) || document.sections.length === 0) return false
  const sectionIds = new Set()
  for (const section of document.sections) {
    if (!hasExactKeys(section, SECTION_KEYS)) return false
    if (!SAFE_SECTION_ID.test(section.sectionId) || sectionIds.has(section.sectionId)) return false
    if (!isText(section.title) || !isText(section.summary) || !isTextList(section.terms)) return false
    sectionIds.add(section.sectionId)
  }
  if (document.sourceKind === 'stage-science') {
    if (!document.stageId || !STAGE_TOPIC.has(document.stageId)) return false
  } else if (document.stageId !== null) {
    return false
  }
  return document.route === routeFor(document.sourceKind, document.articleId, document.stageId)
}

function validatedIndex(index) {
  try {
    if (!Array.isArray(index)) return null
    const seenDocuments = new Set()
    const seenArticles = new Set()
    for (const document of index) {
      if (!validDocument(document)) return null
      if (seenDocuments.has(document.documentId) || seenArticles.has(document.articleId)) return null
      seenDocuments.add(document.documentId)
      seenArticles.add(document.articleId)
    }
    return index
  } catch {
    return null
  }
}

function sectionProjection(section, titleKey) {
  if (!hasOwnKeys(section, ['sectionId', titleKey, 'paragraphs']) || !SAFE_SECTION_ID.test(section.sectionId)) {
    throw new TypeError('invalid section identity')
  }
  const title = section[titleKey]
  if (!isText(title) || !Array.isArray(section.paragraphs) || !section.paragraphs.some(isText)) {
    throw new TypeError('invalid public section')
  }
  return {
    sectionId: section.sectionId,
    title: title.trim(),
    summary: truncateText(section.paragraphs.find(isText)),
    terms: []
  }
}

function stageDocument(article) {
  if (!hasOwnKeys(article, ['articleId', 'stageId', 'title', 'sections', 'questionsForCareTeam', 'reviewStatus']) || !SAFE_ID.test(article.articleId || '') || !STAGE_TOPIC.has(article.stageId)) {
    throw new TypeError('invalid article identity')
  }
  if (article.reviewStatus !== 'published' || !isText(article.title) || !Array.isArray(article.sections) || article.sections.length === 0) {
    throw new TypeError('invalid public article')
  }
  return {
    schemaVersion: 1,
    documentId: `stage-science-${article.articleId}`,
    sourceKind: 'stage-science',
    articleId: article.articleId,
    title: article.title.trim(),
    topicId: STAGE_TOPIC.get(article.stageId),
    stageId: article.stageId,
    category: STAGE_LABEL.get(article.stageId),
    aliases: [],
    commonQuestions: uniqueTexts(article.questionsForCareTeam),
    sections: article.sections.map((section) => sectionProjection(section, 'heading')),
    route: routeFor('stage-science', article.articleId, article.stageId)
  }
}

function awarenessDocument(article) {
  if (!hasOwnKeys(article, ['id', 'title', 'category', 'sections', 'doctorQuestions', 'discoverKeywords']) || !SAFE_ID.test(article.id || '') || !AWARENESS_TOPIC.has(article.category)) {
    throw new TypeError('invalid article identity')
  }
  if (!isText(article.title) || !Array.isArray(article.sections) || article.sections.length === 0) {
    throw new TypeError('invalid public article')
  }
  const sections = article.sections.map((section) => sectionProjection(section, 'title'))
  const sectionById = new Map(sections.map((section) => [section.sectionId, section]))
  for (const keyword of Array.isArray(article.discoverKeywords) ? article.discoverKeywords : []) {
    if (!hasOwnKeys(keyword, ['sectionId', 'label']) || !SAFE_SECTION_ID.test(keyword.sectionId || '') || !sectionById.has(keyword.sectionId) || !isText(keyword.label)) {
      throw new TypeError('invalid awareness concept target')
    }
    sectionById.get(keyword.sectionId).terms.push(keyword.label.trim())
  }
  return {
    schemaVersion: 1,
    documentId: `breast-awareness-${article.id}`,
    sourceKind: 'breast-awareness',
    articleId: article.id,
    title: article.title.trim(),
    topicId: AWARENESS_TOPIC.get(article.category),
    stageId: null,
    category: article.category,
    aliases: [],
    commonQuestions: uniqueTexts(article.doctorQuestions),
    sections,
    route: routeFor('breast-awareness', article.id, null)
  }
}

function libraryDocument(article) {
  if (!hasOwnKeys(article, ['articleId', 'title', 'topicId', 'stageId', 'sections', 'questionsForCareTeam', 'reviewStatus']) || !SAFE_ID.test(article.articleId || '') || !TOPIC_BY_ID.has(article.topicId)) {
    throw new TypeError('invalid article identity')
  }
  if (article.stageId !== null || article.reviewStatus !== 'published' || !isText(article.title) || !Array.isArray(article.sections) || article.sections.length === 0) {
    throw new TypeError('invalid public article')
  }
  return {
    schemaVersion: 1,
    documentId: `science-library-${article.articleId}`,
    sourceKind: 'science-library',
    articleId: article.articleId,
    title: article.title.trim(),
    topicId: article.topicId,
    stageId: null,
    category: TOPIC_BY_ID.get(article.topicId).label,
    aliases: [],
    commonQuestions: uniqueTexts(article.questionsForCareTeam),
    sections: article.sections.map((section) => sectionProjection(section, 'heading')),
    route: routeFor('science-library', article.articleId, null)
  }
}

function buildScienceSearchIndex(stageArticles, awarenessArticles, libraryArticles = [], concepts = SEARCH_CONCEPTS) {
  if (!Array.isArray(stageArticles) || !Array.isArray(awarenessArticles) || !Array.isArray(libraryArticles) || !Array.isArray(concepts)) {
    throw new TypeError('article authorities must be arrays')
  }
  const documents = [
    ...stageArticles.map(stageDocument),
    ...awarenessArticles.map(awarenessDocument),
    ...libraryArticles.map(libraryDocument)
  ]
  const documentByArticle = new Map()
  for (const document of documents) {
    if (documentByArticle.has(document.articleId)) throw new TypeError(`duplicate article identity: ${document.articleId}`)
    documentByArticle.set(document.articleId, document)
  }

  for (const concept of concepts) {
    if (!hasExactKeys(concept, ['conceptId', 'terms', 'targets']) || !SAFE_SECTION_ID.test(concept.conceptId || '') || !isTextList(concept.terms) || concept.terms.length === 0 || !Array.isArray(concept.targets) || concept.targets.length === 0) {
      throw new TypeError('invalid reviewed concept')
    }
    const terms = uniqueTexts(concept.terms)
    for (const target of concept.targets) {
      if (!hasExactKeys(target, ['articleId', 'sectionId']) || !SAFE_ID.test(target.articleId || '') || !SAFE_SECTION_ID.test(target.sectionId || '')) {
        throw new TypeError('invalid concept target')
      }
      const document = documentByArticle.get(target.articleId)
      const section = document && document.sections.find((item) => item.sectionId === target.sectionId)
      if (!section) throw new TypeError(`unresolved concept target: ${target.articleId}/${target.sectionId}`)
      section.terms = uniqueTexts([...section.terms, ...terms])
    }
  }

  for (const document of documents) {
    document.aliases = uniqueTexts(document.aliases)
    document.commonQuestions = uniqueTexts(document.commonQuestions)
    for (const section of document.sections) section.terms = uniqueTexts(section.terms)
    if (!validDocument(document)) throw new TypeError(`invalid generated document: ${document.articleId}`)
  }
  return deepFreeze(documents)
}

function containsWithEnglishBoundary(haystack, needle) {
  if (!/^[a-z0-9+ ]+$/.test(needle)) return haystack.includes(needle)
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?![a-z0-9])`).test(haystack)
}

function matchesPublicField(query, candidate) {
  const normalizedCandidate = normalizeIndexedCandidate(candidate)
  return normalizedCandidate ? containsWithEnglishBoundary(normalizedCandidate, query) : false
}

function matchesReviewedTerm(query, candidate) {
  const normalized = normalizeIndexedCandidate(candidate)
  return normalized ? containsWithEnglishBoundary(query, normalized) : false
}

function matchCount(query, values) {
  return values.reduce((count, value) => count + (matchesPublicField(query, value) ? 1 : 0), 0)
}

function firstMatchingValue(query, values, matcher = matchesPublicField) {
  return values.find((value) => matcher(query, value)) || ''
}

function searchScienceIndex(index, query, options = {}) {
  try {
    const documents = validatedIndex(index)
    const normalized = normalizeScienceQuery(query)
    if (!documents || !normalized || !isPlainRecord(options)) return []
    const descriptor = Object.getOwnPropertyDescriptor(options, 'limit')
    if (descriptor && !Object.prototype.hasOwnProperty.call(descriptor, 'value')) return []
    const limit = descriptor ? descriptor.value : 10
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) return []
    const matchedTermLengths = documents.flatMap((document) => document.sections.flatMap((section) => section.terms
      .filter((term) => matchesReviewedTerm(normalized, term))
      .map((term) => Array.from(normalizeIndexedCandidate(term)).length)))
    const longestTermLength = matchedTermLengths.length ? Math.max(...matchedTermLengths) : 0

    const results = []
    documents.forEach((document, articleOrder) => {
      const topic = TOPIC_BY_ID.get(document.topicId)
      const titleMatches = matchesPublicField(normalized, document.title) ? 1 : 0
      const topicMatchText = firstMatchingValue(normalized, [topic.label, document.category, document.topicId])
      const topicMatches = topicMatchText ? 1 : 0
      const questionMatches = matchCount(normalized, document.commonQuestions)
      const questionMatchText = firstMatchingValue(normalized, document.commonQuestions)
      const aliasMatchText = firstMatchingValue(normalized, document.aliases, matchesReviewedTerm)
      const aliasMatches = aliasMatchText ? 1 : 0
      const documentScore = titleMatches * SCORE.title + topicMatches * SCORE.topic + questionMatches * SCORE.commonQuestion + aliasMatches * SCORE.alias
      const documentReliable = titleMatches + topicMatches + questionMatches + aliasMatches > 0
      const documentMatchText = titleMatches
        ? document.title
        : topicMatchText || questionMatchText || aliasMatchText
      let best = null

      document.sections.forEach((section, sectionOrder) => {
        const sectionTitleMatches = matchesPublicField(normalized, section.title) ? 1 : 0
        const matchedTerm = longestTermLength > 0 && section.terms.find((term) => {
          const normalizedTerm = normalizeIndexedCandidate(term)
          return matchesReviewedTerm(normalized, term) && Array.from(normalizedTerm).length === longestTermLength
        })
        const termMatches = matchedTerm ? 1 : 0
        const summaryMatches = matchesPublicField(normalized, section.summary) ? 1 : 0
        if (!documentReliable && sectionTitleMatches + termMatches === 0) return
        const score = documentScore + sectionTitleMatches * SCORE.sectionTitle + termMatches * SCORE.term + summaryMatches * SCORE.summary
        const candidate = {
          section,
          sectionOrder,
          score,
          termMatches,
          matchText: documentMatchText || (sectionTitleMatches ? section.title : '') || matchedTerm || (summaryMatches ? section.summary : '')
        }
        if (!best ||
          candidate.termMatches > best.termMatches ||
          (candidate.termMatches === best.termMatches && candidate.score > best.score) ||
          (candidate.termMatches === best.termMatches && candidate.score === best.score && candidate.sectionOrder < best.sectionOrder)) best = candidate
      })
      if (!best) return
      results.push({
        documentId: document.documentId,
        sourceKind: document.sourceKind,
        articleId: document.articleId,
        title: document.title,
        topicId: document.topicId,
        stageId: document.stageId,
        category: document.category,
        sectionId: best.section.sectionId,
        sectionTitle: best.section.title,
        summary: best.section.summary,
        matchText: best.matchText,
        route: document.route,
        score: best.score,
        _topicOrder: topic.index,
        _articleOrder: articleOrder,
        _sectionOrder: best.sectionOrder
      })
    })

    results.sort((left, right) => (
      right.score - left.score ||
      left._topicOrder - right._topicOrder ||
      left._articleOrder - right._articleOrder ||
      left._sectionOrder - right._sectionOrder ||
      (left.documentId < right.documentId ? -1 : left.documentId > right.documentId ? 1 : 0)
    ))
    return results.slice(0, limit).map((result) => {
      const { _topicOrder, _articleOrder, _sectionOrder, ...copy } = result
      return copy
    })
  } catch {
    return []
  }
}

function groupScienceDocuments(index) {
  try {
    const documents = validatedIndex(index)
    if (!documents) return []
    const groups = TOPICS.map((topic) => ({ topicId: topic.topicId, label: topic.label, documents: [] }))
    const groupByTopic = new Map(groups.map((group) => [group.topicId, group]))
    for (const document of documents) groupByTopic.get(document.topicId).documents.push(cloneDocument(document))
    return groups
  } catch {
    return []
  }
}

function resolveScienceSearchTarget(index, documentId, sectionId) {
  try {
    const documents = validatedIndex(index)
    if (!documents || typeof documentId !== 'string' || !SAFE_ID.test(documentId)) return null
    const documentById = new Map(documents.map((document) => [document.documentId, document]))
    const document = documentById.get(documentId)
    if (!document) return null
    const safeSection = typeof sectionId === 'string' && SAFE_SECTION_ID.test(sectionId)
      ? document.sections.find((section) => section.sectionId === sectionId)
      : null
    return {
      documentId: document.documentId,
      sourceKind: document.sourceKind,
      articleId: document.articleId,
      sectionId: safeSection ? safeSection.sectionId : null,
      route: safeSection ? `${document.route}&sectionId=${safeSection.sectionId}` : document.route
    }
  } catch {
    return null
  }
}

module.exports = {
  SCORE,
  TOPICS,
  buildScienceSearchIndex,
  groupScienceDocuments,
  normalizeScienceQuery,
  resolveScienceSearchTarget,
  searchScienceIndex
}
