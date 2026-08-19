const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { SEARCH_INDEX } = require('../../generated/search-index')
const {
  TOPICS,
  groupScienceDocuments,
  normalizeScienceQuery,
  resolveScienceSearchTarget,
  searchScienceIndex
} = require('../../domain/science-search')

const SEARCH_ROUTE = '/subpackages/science-library/pages/search/search'
const SHARE_IMAGE = '/assets/botanicals/corner-sage.png'
const SHARE_TITLE = '轻舟陪伴｜科学资料库'
const MAX_QUERY_LENGTH = 80
const EXAMPLES = Object.freeze([
  Object.freeze({ id: 'her2-result', query: 'HER-2 2+' }),
  Object.freeze({ id: 'vascular-access', query: '胸口的港和手臂上的管' }),
  Object.freeze({ id: 'neuropathy', query: '手麻脚麻' })
])
const SOURCE_LABELS = Object.freeze({
  'stage-science': '阶段科普',
  'breast-awareness': '日常关注',
  'science-library': '科学资料库'
})

function topicCopies() {
  return TOPICS.map((topic) => ({ topicId: topic.topicId, label: topic.label }))
}

function resultFromDocument(document) {
  const section = Array.isArray(document && document.sections) ? document.sections[0] : null
  if (!document || !section) return null
  return {
    documentId: document.documentId,
    sourceKind: document.sourceKind,
    sourceLabel: SOURCE_LABELS[document.sourceKind] || '公开科普',
    articleId: document.articleId,
    title: document.title,
    topicId: document.topicId,
    category: document.category,
    sectionId: section.sectionId,
    sectionTitle: section.title,
    summary: section.summary,
    titleSegments: [],
    sectionTitleSegments: [],
    summarySegments: [],
    matchTextSegments: [],
    showMatchText: false
  }
}

function normalizedNeedles(value) {
  const normalized = normalizeScienceQuery(value)
  if (!normalized) return []
  return [...new Set([normalized, ...normalized.split(' ')])]
    .filter(Boolean)
    .sort((left, right) => right.length - left.length)
}

function normalizedTextMap(value) {
  const tokens = []
  let originalOffset = 0
  for (const originalPoint of value) {
    const start = originalOffset
    originalOffset += originalPoint.length
    const normalizedPoint = originalPoint.normalize('NFKC').toLocaleLowerCase('en-US')
    for (const point of normalizedPoint) tokens.push({ text: point, start, end: originalOffset })
  }

  const withoutConnectors = tokens.filter((token, index) => {
    if (!/^[-‐-―]$/u.test(token.text)) return true
    const previous = tokens[index - 1]
    const next = tokens[index + 1]
    return !(previous && next && /^[\p{L}\p{N}]$/u.test(previous.text) && /^[\p{L}\p{N}]$/u.test(next.text))
  })

  const normalizedTokens = []
  for (const token of withoutConnectors) {
    if (/^[\p{L}\p{N}+]$/u.test(token.text)) {
      normalizedTokens.push(token)
    } else if (normalizedTokens.length && normalizedTokens[normalizedTokens.length - 1].text !== ' ') {
      normalizedTokens.push({ text: ' ', start: token.start, end: token.end })
    }
  }
  while (normalizedTokens.length && normalizedTokens[normalizedTokens.length - 1].text === ' ') normalizedTokens.pop()

  const offsets = []
  let text = ''
  for (const token of normalizedTokens) {
    text += token.text
    for (let index = 0; index < token.text.length; index += 1) offsets.push({ start: token.start, end: token.end })
  }
  return { text, offsets }
}

function matchingRanges(text, needles) {
  const normalized = normalizedTextMap(text)
  const ranges = []
  for (const needle of needles) {
    let offset = 0
    while (offset < normalized.text.length) {
      const normalizedStart = normalized.text.indexOf(needle, offset)
      if (normalizedStart < 0) break
      const normalizedEnd = normalizedStart + needle.length
      const start = normalized.offsets[normalizedStart].start
      const end = normalized.offsets[normalizedEnd - 1].end
      if (!ranges.some((range) => start < range.end && end > range.start)) ranges.push({ start, end })
      offset = Math.max(normalizedEnd, normalizedStart + 1)
    }
  }
  return ranges.sort((left, right) => left.start - right.start)
}

function segmentMatchedText(value, query, matchText = '') {
  if (typeof value !== 'string' || !value) return []
  let ranges = matchingRanges(value, normalizedNeedles(query))
  if (!ranges.length) ranges = matchingRanges(value, normalizedNeedles(matchText))
  if (!ranges.length) return [{ key: `0-${value.length}`, text: value, matched: false }]
  const segments = []
  let offset = 0
  for (const range of ranges) {
    if (range.start > offset) segments.push({ key: `${offset}-${range.start}`, text: value.slice(offset, range.start), matched: false })
    segments.push({ key: `${range.start}-${range.end}`, text: value.slice(range.start, range.end), matched: true })
    offset = range.end
  }
  if (offset < value.length) segments.push({ key: `${offset}-${value.length}`, text: value.slice(offset), matched: false })
  return segments
}

function presentResults(results, query) {
  return (Array.isArray(results) ? results : []).map((result) => ({
    ...result,
    sourceLabel: SOURCE_LABELS[result.sourceKind] || '公开科普',
    titleSegments: segmentMatchedText(result.title, query, result.matchText),
    sectionTitleSegments: segmentMatchedText(result.sectionTitle, query, result.matchText),
    summarySegments: segmentMatchedText(result.summary, query, result.matchText),
    matchTextSegments: segmentMatchedText(result.matchText, query, result.matchText),
    showMatchText: typeof result.matchText === 'string' && result.matchText.length > 0
  }))
}

function defaultRecommendations(groups) {
  return groups.map((group) => resultFromDocument(group.documents[0])).filter(Boolean)
}

function readEventQuery(payload) {
  try {
    return payload && typeof payload === 'object' && typeof payload.query === 'string'
      ? payload.query
      : null
  } catch (error) {
    return null
  }
}

function createScienceLibrarySearchPageDefinition(dependencies = {}) {
  const getSearchIndex = typeof dependencies.getSearchIndex === 'function'
    ? dependencies.getSearchIndex
    : () => SEARCH_INDEX
  const groupDocuments = typeof dependencies.groupDocuments === 'function'
    ? dependencies.groupDocuments
    : groupScienceDocuments
  const searchIndex = typeof dependencies.searchIndex === 'function'
    ? dependencies.searchIndex
    : searchScienceIndex
  const normalizeQuery = typeof dependencies.normalizeQuery === 'function'
    ? dependencies.normalizeQuery
    : normalizeScienceQuery
  const resolveTarget = typeof dependencies.resolveTarget === 'function'
    ? dependencies.resolveTarget
    : resolveScienceSearchTarget
  const wxApi = dependencies.wxApi || (typeof wx === 'undefined' ? null : wx)
  const navigateTo = typeof dependencies.navigateTo === 'function'
    ? dependencies.navigateTo
    : (options) => {
        if (!wxApi || typeof wxApi.navigateTo !== 'function') return false
        wxApi.navigateTo(options)
        return true
      }

  function showBrowse(page, topicId = '') {
    const groups = Array.isArray(page._scienceTopicGroups) ? page._scienceTopicGroups : []
    const selected = groups.find((group) => group.topicId === topicId)
    const results = selected
      ? selected.documents.map(resultFromDocument).filter(Boolean)
      : defaultRecommendations(groups)
    page.setData({
      viewState: 'browse',
      selectedTopicId: selected ? selected.topicId : '',
      resultTitle: selected ? selected.label : '为你推荐',
      statusMessage: '',
      validationMessage: '',
      results
    })
  }

  function showEmptyBrowse(page, patch = {}) {
    page.setData({
      viewState: 'browse',
      resultTitle: '',
      statusMessage: '',
      validationMessage: '',
      selectedTopicId: '',
      canRetry: false,
      results: [],
      ...patch
    })
  }

  function runSearch(page) {
    if (!page._scienceSearchIndex) {
      page.setData({
        viewState: 'error',
        canRetry: true,
        statusMessage: '资料索引暂时无法读取，请重试。',
        validationMessage: '',
        results: []
      })
      return false
    }
    const rawQuery = typeof page.data.query === 'string' ? page.data.query.trim() : ''
    if (!rawQuery) {
      showEmptyBrowse(page, { query: '' })
      return false
    }
    if (Array.from(rawQuery).length > MAX_QUERY_LENGTH) {
      showEmptyBrowse(page, {
        validationMessage: `问题请控制在 ${MAX_QUERY_LENGTH} 个字以内。`,
      })
      return false
    }
    let normalized = null
    try { normalized = normalizeQuery(rawQuery) } catch (error) {}
    if (!normalized) {
      showEmptyBrowse(page, {
        validationMessage: '请输入可以识别的文字或数字。',
      })
      return false
    }
    try {
      const matches = presentResults(searchIndex(page._scienceSearchIndex, rawQuery, { limit: 12 }), rawQuery)
      page.setData({
        query: rawQuery,
        viewState: matches.length ? 'results' : 'no-results',
        resultTitle: matches.length ? '搜索结果' : '',
        statusMessage: matches.length ? '' : '暂时没有可靠匹配，试试更短的关键词或下面的主题。',
        validationMessage: '',
        selectedTopicId: '',
        results: matches
      })
      return matches.length > 0
    } catch (error) {
      page.setData({
        viewState: 'error',
        canRetry: true,
        statusMessage: '资料索引暂时无法读取，请重试。',
        validationMessage: '',
        results: []
      })
      return false
    }
  }

  const definition = {
    data: {
      viewState: 'loading',
      query: '',
      validationMessage: '',
      statusMessage: '',
      resultTitle: '为你推荐',
      selectedTopicId: '',
      canRetry: false,
      topics: topicCopies(),
      examples: EXAMPLES.map((example) => ({ ...example })),
      results: []
    },
    onLoad() {
      this._scienceSearchIndex = null
      this._scienceTopicGroups = []
      this._pendingScienceQuery = null
      try {
        const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
        if (channel && typeof channel.once === 'function') {
          channel.once('scienceQuery', (payload) => {
            const query = readEventQuery(payload)
            if (query !== null) definition.applyIncomingQuery.call(this, query)
          })
        }
      } catch (error) {}
      definition.loadIndex.call(this)
    },
    loadIndex() {
      this.setData({ viewState: 'loading', canRetry: false, statusMessage: '', validationMessage: '' })
      try {
        const index = getSearchIndex()
        const groups = groupDocuments(index)
        const validGroups = Array.isArray(index) && index.length > 0 && Array.isArray(groups) && groups.length === TOPICS.length && groups.every((group, indexPosition) => (
          group && group.topicId === TOPICS[indexPosition].topicId && Array.isArray(group.documents) && group.documents.length > 0
        ))
        if (!validGroups) throw new TypeError('invalid science search index')
        this._scienceSearchIndex = index
        this._scienceTopicGroups = groups
        showBrowse(this)
        if (this._pendingScienceQuery !== null) {
          const pending = this._pendingScienceQuery
          this._pendingScienceQuery = null
          definition.applyIncomingQuery.call(this, pending)
        }
        return true
      } catch (error) {
        this._scienceSearchIndex = null
        this._scienceTopicGroups = []
        this.setData({
          viewState: 'error',
          canRetry: true,
          statusMessage: '资料索引暂时无法读取，请重试。',
          results: []
        })
        return false
      }
    },
    applyIncomingQuery(query) {
      if (typeof query !== 'string') return false
      if (!this._scienceSearchIndex) {
        this._pendingScienceQuery = query
        return false
      }
      this.setData({ query })
      return runSearch(this)
    },
    onQueryInput(event) {
      const value = event && event.detail && event.detail.value
      this.setData({ query: typeof value === 'string' ? value : '', validationMessage: '' })
    },
    onSearch() { return runSearch(this) },
    onExampleTap(event) {
      const query = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.query
      if (typeof query !== 'string') return false
      this.setData({ query })
      return runSearch(this)
    },
    onTopicTap(event) {
      const topicId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.topicId
      if (typeof topicId !== 'string' || !this._scienceTopicGroups.some((group) => group.topicId === topicId)) return false
      this.setData({ query: '' })
      showBrowse(this, topicId)
      return true
    },
    onRetry() { return definition.loadIndex.call(this) },
    onResultTap(event) {
      const dataset = event && event.currentTarget && event.currentTarget.dataset
      const documentId = dataset && dataset.documentId
      const sectionId = dataset && dataset.sectionId
      let target = null
      try {
        target = resolveTarget(
          this._scienceSearchIndex,
          documentId,
          sectionId
        )
      } catch (error) {
        return false
      }
      if (!target || target.documentId !== documentId || target.sectionId !== sectionId || typeof target.route !== 'string') return false
      try { return navigateTo({ url: target.route }) !== false } catch (error) { return false }
    }
  }
  return definition
}

function createScienceLibrarySearchPage(dependencies = {}) {
  const wrapped = withFontSizePreference(
    createScienceLibrarySearchPageDefinition(dependencies),
    dependencies.wxApi ? { getWxApi: () => dependencies.wxApi } : {}
  )
  return {
    ...wrapped,
    onShareAppMessage() {
      return { title: SHARE_TITLE, path: SEARCH_ROUTE, imageUrl: SHARE_IMAGE }
    },
    onShareTimeline() {
      return { title: SHARE_TITLE, query: '', imageUrl: SHARE_IMAGE }
    }
  }
}

if (typeof Page === 'function') Page(createScienceLibrarySearchPage())

module.exports = {
  EXAMPLES,
  MAX_QUERY_LENGTH,
  SEARCH_ROUTE,
  createScienceLibrarySearchPage,
  createScienceLibrarySearchPageDefinition,
  segmentMatchedText
}
