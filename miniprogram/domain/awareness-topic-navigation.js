const DEFAULT_BATCH_SIZE = 7
const ARTICLE_ID_PATTERN = /^[a-z0-9-]+$/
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
  const sectionIndex = Number.isInteger(keyword.sectionIndex) && sections[keyword.sectionIndex]
    ? keyword.sectionIndex
    : null
  const route = `${ARTICLE_ROUTE}?id=${encodeURIComponent(article.id)}${sectionIndex === null ? '' : `&section=${sectionIndex}`}`
  return { id: keyword.id, label: keyword.label, articleId: article.id, sectionIndex, route }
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
