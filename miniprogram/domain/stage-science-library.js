const { STAGES } = require('./stages')

const STAGE_IDS = new Set(STAGES.map((stage) => stage.id))
const STAGE_SECTION_IDS = Object.freeze(['overview', 'care-team'])
const ARTICLE_KEYS = Object.freeze([
  'schemaVersion', 'articleId', 'stageId', 'title', 'description', 'oneMinuteSummary',
  'sections', 'questionsForCareTeam', 'sourceRefs', 'readingMinutes', 'contentVersion',
  'reviewedAt', 'reviewStatus', 'disclaimerType'
])

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isNonEmptyText(value, maxLength = 500) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function validateScienceArticle(article, context = {}) {
  const sources = context.sources || {}
  if (!isPlainObject(article)) return { ok: false, error: 'invalid-article' }
  const keys = Object.keys(article).sort()
  if (keys.length !== ARTICLE_KEYS.length || ARTICLE_KEYS.some((key) => !keys.includes(key))) {
    return { ok: false, error: 'invalid-fields' }
  }
  if (article.schemaVersion !== 1 || !/^[a-z0-9][a-z0-9-]{2,79}$/.test(article.articleId || '')) return { ok: false, error: 'invalid-identity' }
  if (!STAGE_IDS.has(article.stageId)) return { ok: false, error: 'invalid-stage' }
  if (!isNonEmptyText(article.title, 80) || !isNonEmptyText(article.description, 180)) return { ok: false, error: 'invalid-copy' }
  if (!Array.isArray(article.oneMinuteSummary) || article.oneMinuteSummary.length < 3 || article.oneMinuteSummary.length > 5 || article.oneMinuteSummary.some((item) => !isNonEmptyText(item, 180))) return { ok: false, error: 'invalid-summary' }
  if (!Array.isArray(article.sections) || article.sections.length !== STAGE_SECTION_IDS.length || article.sections.some((section, index) => !isPlainObject(section) || Object.keys(section).sort().join(',') !== 'heading,paragraphs,sectionId' || section.sectionId !== STAGE_SECTION_IDS[index] || !isNonEmptyText(section.heading, 80) || !Array.isArray(section.paragraphs) || section.paragraphs.length === 0 || section.paragraphs.some((item) => !isNonEmptyText(item, 450)))) return { ok: false, error: 'invalid-sections' }
  if (!Array.isArray(article.questionsForCareTeam) || article.questionsForCareTeam.length < 2 || article.questionsForCareTeam.length > 5 || article.questionsForCareTeam.some((item) => !isNonEmptyText(item, 160))) return { ok: false, error: 'invalid-questions' }
  if (!Array.isArray(article.sourceRefs) || article.sourceRefs.length === 0 || article.sourceRefs.some((sourceId) => !sources[sourceId])) return { ok: false, error: 'invalid-sources' }
  if (!Number.isInteger(article.readingMinutes) || article.readingMinutes < 1 || article.readingMinutes > 20) return { ok: false, error: 'invalid-reading-time' }
  if (!/^\d+\.\d+\.\d+$/.test(article.contentVersion || '') || !isValidDate(article.reviewedAt)) return { ok: false, error: 'invalid-review' }
  if (!['published', 'draft'].includes(article.reviewStatus) || article.disclaimerType !== 'general-medical-education') return { ok: false, error: 'invalid-publication' }
  return { ok: true }
}

function freezeArticle(article, sources) {
  const sections = Object.freeze(article.sections.map((section) => Object.freeze({
    sectionId: section.sectionId,
    heading: section.heading,
    paragraphs: Object.freeze([...section.paragraphs])
  })))
  const sourceSnapshots = Object.freeze(article.sourceRefs.map((sourceId) => Object.freeze({ ...sources[sourceId] })))
  return Object.freeze({
    ...article,
    oneMinuteSummary: Object.freeze([...article.oneMinuteSummary]),
    sections,
    questionsForCareTeam: Object.freeze([...article.questionsForCareTeam]),
    sourceRefs: Object.freeze([...article.sourceRefs]),
    sources: sourceSnapshots
  })
}

function createStageScienceLibrary(packs, sources) {
  const articleById = {}
  const idsByStage = Object.fromEntries([...STAGE_IDS].map((stageId) => [stageId, []]))
  for (const pack of Array.isArray(packs) ? packs : []) {
    if (!isPlainObject(pack) || !STAGE_IDS.has(pack.stageId) || !Array.isArray(pack.articles)) continue
    for (const article of pack.articles) {
      const validation = validateScienceArticle(article, { sources })
      if (!validation.ok || article.reviewStatus !== 'published' || article.stageId !== pack.stageId || articleById[article.articleId]) continue
      articleById[article.articleId] = freezeArticle(article, sources)
      idsByStage[article.stageId].push(article.articleId)
    }
  }
  for (const stageId of Object.keys(idsByStage)) Object.freeze(idsByStage[stageId])
  return Object.freeze({ articleById: Object.freeze(articleById), idsByStage: Object.freeze(idsByStage) })
}

function getPublishedArticle(library, articleId) {
  if (!library || !library.articleById || typeof articleId !== 'string') return null
  return library.articleById[articleId] || null
}

function getAllPublishedArticles(library) {
  if (!library || !library.idsByStage || !library.articleById) return Object.freeze([])
  const articles = []
  for (const stageId of STAGES.map((stage) => stage.id)) {
    const ids = library.idsByStage[stageId]
    if (!Array.isArray(ids)) continue
    for (const articleId of ids) {
      if (library.articleById[articleId]) articles.push(library.articleById[articleId])
    }
  }
  return Object.freeze(articles)
}

function buildStageArticleCards(library, stageId) {
  if (!library || !library.idsByStage || !Array.isArray(library.idsByStage[stageId])) return []
  return library.idsByStage[stageId].map((articleId) => {
    const article = library.articleById[articleId]
    return Object.freeze({
      articleId,
      title: article.title,
      description: article.description,
      readingMinutes: article.readingMinutes,
      sourceLabel: [...new Set(article.sources.map((source) => source.institution))].join(' · ')
    })
  })
}

module.exports = {
  validateScienceArticle,
  createStageScienceLibrary,
  buildStageArticleCards,
  getPublishedArticle,
  getAllPublishedArticles
}
