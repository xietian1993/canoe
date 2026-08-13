const ARTICLE_FIELDS = Object.freeze([
  'schemaVersion',
  'articleId',
  'title',
  'topicId',
  'stageId',
  'description',
  'oneMinuteSummary',
  'sections',
  'questionsForCareTeam',
  'sourceRefs',
  'readingMinutes',
  'illustration',
  'contentVersion',
  'reviewedAt',
  'reviewStatus',
  'disclaimerType'
])

const SECTION_FIELDS = Object.freeze(['sectionId', 'heading', 'paragraphs'])
const ILLUSTRATION_FIELDS = Object.freeze(['src', 'alt', 'caption'])
const SAFE_ID = /^[a-z][a-z0-9-]{2,63}$/

function unknownFields(value, allowedFields, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  return Object.keys(value)
    .filter((key) => !allowedFields.includes(key))
    .map((key) => `unknown field: ${path}.${key}`)
}

function hasExactFields(value, requiredFields, path, errors) {
  errors.push(...unknownFields(value, requiredFields, path))
  for (const field of requiredFields) {
    if (!Object.prototype.hasOwnProperty.call(value || {}, field)) errors.push(`missing field: ${path}.${field}`)
  }
}

function isNonEmptyText(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function validateTextList(value, path, errors, { min = 1, max = Infinity } = {}) {
  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array`)
    return
  }
  if (value.length < min || value.length > max) errors.push(`${path} length must be ${min}-${max}`)
  value.forEach((item, index) => {
    if (!isNonEmptyText(item)) errors.push(`${path}[${index}] must be non-empty text`)
  })
}

function validateScienceLibraryArticle(article, options = {}) {
  const errors = []
  const sources = options.sources || {}

  if (!article || typeof article !== 'object' || Array.isArray(article)) {
    return { ok: false, errors: ['article must be an object'] }
  }

  hasExactFields(article, ARTICLE_FIELDS, 'article', errors)
  if (article.schemaVersion !== 1) errors.push('article.schemaVersion must be 1')
  if (typeof article.articleId !== 'string' || !SAFE_ID.test(article.articleId)) errors.push('article.articleId is invalid')
  if (!isNonEmptyText(article.title)) errors.push('article.title must be non-empty text')
  if (typeof article.topicId !== 'string' || !SAFE_ID.test(article.topicId)) errors.push('article.topicId is invalid')
  if (article.stageId !== null) errors.push('article.stageId must be null')
  if (!isNonEmptyText(article.description)) errors.push('article.description must be non-empty text')
  validateTextList(article.oneMinuteSummary, 'article.oneMinuteSummary', errors, { min: 2, max: 4 })
  validateTextList(article.questionsForCareTeam, 'article.questionsForCareTeam', errors, { min: 2 })
  validateTextList(article.sourceRefs, 'article.sourceRefs', errors, { min: 1 })

  if (Array.isArray(article.sourceRefs)) {
    if (new Set(article.sourceRefs).size !== article.sourceRefs.length) errors.push('article.sourceRefs must be unique')
    for (const sourceId of article.sourceRefs) {
      if (!Object.prototype.hasOwnProperty.call(sources, sourceId)) {
        errors.push(`article.sourceRefs contains unknown source: ${String(sourceId)}`)
      }
    }
  }

  if (!Array.isArray(article.sections) || article.sections.length < 2) {
    errors.push('article.sections must contain at least two sections')
  } else {
    const sectionIds = []
    article.sections.forEach((section, index) => {
      const path = `article.sections[${index}]`
      hasExactFields(section, SECTION_FIELDS, path, errors)
      const sectionId = section && typeof section === 'object' ? section.sectionId : null
      if (typeof sectionId !== 'string' || !SAFE_ID.test(sectionId)) errors.push(`${path}.sectionId is invalid`)
      if (!isNonEmptyText(section && section.heading)) errors.push(`${path}.heading must be non-empty text`)
      validateTextList(section && section.paragraphs, `${path}.paragraphs`, errors, { min: 1 })
      if (typeof sectionId === 'string') sectionIds.push(sectionId)
    })
    if (new Set(sectionIds).size !== sectionIds.length) errors.push('article.sections sectionId values must be unique')

    const bodyLength = article.sections
      .flatMap((section) => (
        section && typeof section === 'object' && Array.isArray(section.paragraphs)
          ? section.paragraphs.filter((paragraph) => typeof paragraph === 'string')
          : []
      ))
      .join('')
      .length
    if (bodyLength < 400 || bodyLength > 1200) errors.push('article body length must be 400-1200 characters')
  }

  hasExactFields(article.illustration, ILLUSTRATION_FIELDS, 'article.illustration', errors)
  if (article.illustration && article.articleId) {
    const expectedSrc = `/subpackages/science-library/assets/illustrations/${article.articleId}.jpg`
    if (article.illustration.src !== expectedSrc) errors.push(`article.illustration.src must be ${expectedSrc}`)
    if (!isNonEmptyText(article.illustration.alt)) errors.push('article.illustration.alt must be non-empty text')
    if (!isNonEmptyText(article.illustration.caption)) errors.push('article.illustration.caption must be non-empty text')
  }

  if (!Number.isInteger(article.readingMinutes) || article.readingMinutes < 1) errors.push('article.readingMinutes must be a positive integer')
  if (article.contentVersion !== '1.0.0') errors.push('article.contentVersion must be 1.0.0')
  if (article.reviewedAt !== '2026-08-13') errors.push('article.reviewedAt must be 2026-08-13')
  if (article.reviewStatus !== 'published') errors.push('article.reviewStatus must be published')
  if (article.disclaimerType !== 'general-medical-education') {
    errors.push('article.disclaimerType must be general-medical-education')
  }

  return { ok: errors.length === 0, errors }
}

function cloneValue(value) {
  if (Array.isArray(value)) return value.map(cloneValue)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneValue(item)]))
  }
  return value
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value
  Object.values(value).forEach(deepFreeze)
  return Object.freeze(value)
}

function cloneScienceLibraryArticle(article) {
  return deepFreeze(cloneValue(article))
}

function createScienceLibraryArticle(article, options = {}) {
  const result = validateScienceLibraryArticle(article, options)
  if (!result.ok) throw new TypeError(result.errors.join('; '))
  return cloneScienceLibraryArticle(article)
}

module.exports = {
  ARTICLE_FIELDS,
  ILLUSTRATION_FIELDS,
  SECTION_FIELDS,
  cloneScienceLibraryArticle,
  createScienceLibraryArticle,
  validateScienceLibraryArticle
}
