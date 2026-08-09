const DEFAULT_BATCH_SIZE = 7
const ARTICLE_ID_PATTERN = /^[a-z0-9-]+$/

function toArticles(value) {
  return Array.isArray(value) ? value : []
}

function toBatchSize(value) {
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_BATCH_SIZE
}

function toKeywordTarget(article, keyword) {
  if (!article || typeof article.id !== 'string' || !ARTICLE_ID_PATTERN.test(article.id) || !keyword ||
    typeof keyword.id !== 'string' || typeof keyword.label !== 'string') {
    return null
  }

  const sections = Array.isArray(article.sections) ? article.sections : []
  const sectionIndex = Number.isInteger(keyword.sectionIndex) && sections[keyword.sectionIndex]
    ? keyword.sectionIndex
    : null
  const selector = sectionIndex === null
    ? `#awareness-article-${article.id}`
    : `#awareness-section-${article.id}-${sectionIndex}`

  return {
    id: keyword.id,
    label: keyword.label,
    articleId: article.id,
    sectionIndex,
    selector
  }
}

function buildAwarenessKeywordBatches(articles, batchSize = DEFAULT_BATCH_SIZE) {
  const targets = toArticles(articles).flatMap((article) => {
    const keywords = article && Array.isArray(article.discoverKeywords)
      ? article.discoverKeywords
      : []
    return keywords.map((keyword) => toKeywordTarget(article, keyword)).filter(Boolean)
  })
  const size = toBatchSize(batchSize)
  const batches = []

  for (let index = 0; index < targets.length; index += size) {
    batches.push(targets.slice(index, index + size))
  }

  return batches
}

function nextAwarenessKeywordBatchIndex(currentIndex, batchCount) {
  if (!Number.isInteger(batchCount) || batchCount <= 0) return 0
  const index = Number.isInteger(currentIndex) ? currentIndex : 0
  return ((index % batchCount) + batchCount + 1) % batchCount
}

function resolveAwarenessKeywordTarget(articles, keywordId) {
  if (typeof keywordId !== 'string') return null

  for (const article of toArticles(articles)) {
    const keywords = article && Array.isArray(article.discoverKeywords)
      ? article.discoverKeywords
      : []
    const keyword = keywords.find((item) => item && item.id === keywordId)
    if (keyword) return toKeywordTarget(article, keyword)
  }

  return null
}

module.exports = {
  buildAwarenessKeywordBatches,
  nextAwarenessKeywordBatchIndex,
  resolveAwarenessKeywordTarget
}
