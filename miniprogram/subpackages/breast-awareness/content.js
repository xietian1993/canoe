const { getAwarenessSource } = require('./sources')
const changes = require('./content/articles-changes')
const screening = require('./content/articles-screening')
const findings = require('./content/articles-findings')
const decisions = require('./content/articles-decisions')

const ARTICLE_IDS = Object.freeze([
  'daily-changes',
  'self-awareness-boundaries',
  'screening-and-symptoms',
  'lumps-and-fibroadenoma',
  'dense-breasts-and-imaging',
  'when-to-make-an-appointment',
  'prepare-for-consultation',
  'modifiable-risk',
  'risk-and-genetics',
  'breast-pain-cycles',
  'nipple-changes',
  'skin-appearance-changes',
  'cysts-and-common-wording',
  'birads-boundaries',
  'life-stage-changes',
  'follow-up-wording'
])

const articlesById = new Map(
  [...changes, ...screening, ...findings, ...decisions].map((article) => [article.id, article])
)

const AWARENESS_ARTICLES = Object.freeze(ARTICLE_IDS.map((id) => {
  const article = articlesById.get(id)
  if (!article) throw new Error(`Missing awareness article: ${id}`)
  return article
}))

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function hydrateArticle(article) {
  const copy = clone(article)
  copy.sources = article.sources.map((sourceId) => {
    const source = getAwarenessSource(sourceId)
    if (!source) throw new Error(`Missing awareness source: ${sourceId}`)
    return source
  })
  return copy
}

function getAwarenessArticles() {
  return AWARENESS_ARTICLES.map(hydrateArticle)
}

function getAwarenessArticleById(id) {
  if (typeof id !== 'string') return null
  const article = articlesById.get(id)
  return article ? hydrateArticle(article) : null
}

module.exports = {
  AWARENESS_ARTICLES,
  getAwarenessArticles,
  getAwarenessArticleById
}
