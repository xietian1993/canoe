const DEFAULT_BATCH_SIZE = 7
const ARTICLE_ID_PATTERN = /^[a-z0-9-]+$/
const SAFE_SECTION_ID = /^[a-z][a-z0-9-]{2,63}$/
const ARTICLE_ROUTE = '/subpackages/breast-awareness/pages/article/article'

function toArticles(articles) {
  return Array.isArray(articles) ? articles : []
}

function toBatchSize(value) {
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_BATCH_SIZE
}

function toKeywordTarget(article, keyword) {
  if (!article || typeof article.id !== 'string' || !ARTICLE_ID_PATTERN.test(article.id)) return null
  if (!keyword || typeof keyword.id !== 'string' || typeof keyword.label !== 'string') return null
  const sections = Array.isArray(article.sections) ? article.sections : []
  const semanticSectionId = typeof keyword.sectionId === 'string' && SAFE_SECTION_ID.test(keyword.sectionId) && sections.some((section) => section && section.sectionId === keyword.sectionId)
    ? keyword.sectionId
    : null
  const legacySection = !semanticSectionId && Number.isInteger(keyword.sectionIndex) && sections[keyword.sectionIndex]
    ? sections[keyword.sectionIndex]
    : null
  const sectionId = semanticSectionId || (legacySection && SAFE_SECTION_ID.test(legacySection.sectionId) ? legacySection.sectionId : null)
  const route = `${ARTICLE_ROUTE}?id=${encodeURIComponent(article.id)}${sectionId ? `&sectionId=${sectionId}` : ''}`
  return { id: keyword.id, label: keyword.label, articleId: article.id, sectionId, route }
}

function buildAwarenessKeywordBatches(articles, batchSize = DEFAULT_BATCH_SIZE) {
  const targets = toArticles(articles).flatMap((article) => (
    article && Array.isArray(article.discoverKeywords)
      ? article.discoverKeywords.map((keyword) => toKeywordTarget(article, keyword)).filter(Boolean)
      : []
  ))
  const size = toBatchSize(batchSize)
  const batches = []
  for (let index = 0; index < targets.length; index += size) batches.push(targets.slice(index, index + size))
  return batches
}

function nextAwarenessKeywordBatchIndex(currentIndex, batchCount) {
  if (!Number.isInteger(batchCount) || batchCount <= 0) return 0
  return ((Number.isInteger(currentIndex) ? currentIndex : 0) % batchCount + batchCount + 1) % batchCount
}

function resolveAwarenessKeywordTarget(articles, keywordId) {
  if (typeof keywordId !== 'string') return null
  for (const article of toArticles(articles)) {
    const keyword = article && Array.isArray(article.discoverKeywords)
      ? article.discoverKeywords.find((item) => item && item.id === keywordId)
      : null
    if (keyword) return toKeywordTarget(article, keyword)
  }
  return null
}

module.exports = {
  buildAwarenessKeywordBatches,
  nextAwarenessKeywordBatchIndex,
  resolveAwarenessKeywordTarget
}
