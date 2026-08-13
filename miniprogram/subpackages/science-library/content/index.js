const { cloneScienceLibraryArticle } = require('./article-schema')
const { SUBTYPE_ARTICLES } = require('./articles-subtypes')
const { VASCULAR_ACCESS_ARTICLES } = require('./articles-vascular-access')
const { TREATMENT_LIFE_ARTICLES } = require('./articles-treatment-life')

const SCIENCE_LIBRARY_ARTICLES = Object.freeze([
  ...SUBTYPE_ARTICLES,
  ...VASCULAR_ACCESS_ARTICLES,
  ...TREATMENT_LIFE_ARTICLES
])

const ARTICLES_BY_ID = new Map(SCIENCE_LIBRARY_ARTICLES.map((article) => [article.articleId, article]))

function getScienceLibraryArticles() {
  return Object.freeze(SCIENCE_LIBRARY_ARTICLES.map(cloneScienceLibraryArticle))
}

function getScienceLibraryArticle(articleId) {
  if (typeof articleId !== 'string') return null
  const article = ARTICLES_BY_ID.get(articleId)
  return article ? cloneScienceLibraryArticle(article) : null
}

module.exports = {
  SCIENCE_LIBRARY_ARTICLES,
  getScienceLibraryArticle,
  getScienceLibraryArticles
}
