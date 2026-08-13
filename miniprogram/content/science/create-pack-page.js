const { STAGES } = require('../../domain/stages')
const { getScienceArticle } = require('./index')
const { getScienceIllustration } = require('./science-illustrations')
const { EXTENDED_READING, FULL_DISCLAIMER } = require('./science-sources')
const { getPetRepository } = require('../../repositories/pet-repository')

const SAFE_SECTION_ID = /^[a-z][a-z0-9-]{2,63}$/

function decodeArticleId(value) {
  if (typeof value !== 'string' || value.length === 0) return null
  try {
    const decoded = decodeURIComponent(value)
    return /^[a-z0-9][a-z0-9-]{2,79}$/.test(decoded) ? decoded : null
  } catch (error) {
    return null
  }
}

function resolvePackArticle(stageId, options = {}) {
  const articleId = decodeArticleId(options.articleId)
  const article = articleId ? getScienceArticle(articleId) : null
  if (!article || article.stageId !== stageId) {
    return { viewState: 'not-found', article: null, stage: null, illustration: null, disclaimer: FULL_DISCLAIMER, extendedReading: EXTENDED_READING }
  }
  return {
    viewState: 'ready',
    article,
    stage: STAGES.find((item) => item.id === stageId) || null,
    illustration: getScienceIllustration(articleId),
    disclaimer: FULL_DISCLAIMER,
    extendedReading: EXTENDED_READING,
    targetSectionId: typeof options.sectionId === 'string' && SAFE_SECTION_ID.test(options.sectionId) && article.sections.some((section) => section.sectionId === options.sectionId)
      ? options.sectionId
      : ''
  }
}

async function readReducedMotion(getRepository) {
  try {
    const repository = getRepository()
    const result = repository && typeof repository.getProfile === 'function' ? await repository.getProfile() : null
    return Boolean(result && result.ok && result.data && result.data.reducedMotion)
  } catch (error) {
    return false
  }
}

function createPackPageDefinition(stageId, dependencies = {}) {
  const navigateBack = dependencies.navigateBack || (() => wx.navigateBack())
  const getRepository = typeof dependencies.getPetRepository === 'function' ? dependencies.getPetRepository : getPetRepository
  return {
    data: { viewState: 'loading', article: null, stage: null, illustration: null, disclaimer: FULL_DISCLAIMER, extendedReading: EXTENDED_READING, targetSectionId: '', reducedMotion: false },
    onLoad(options) {
      this._targetScrolled = false
      this._reducedMotionPromise = readReducedMotion(getRepository)
      this.setData({ ...resolvePackArticle(stageId, options), reducedMotion: false })
    },
    async onReady() {
      const reducedMotion = await (this._reducedMotionPromise || readReducedMotion(getRepository))
      this.setData({ reducedMotion }, () => {
        if (this._targetScrolled) return
        this._targetScrolled = true
        const sectionId = this.data.targetSectionId
        if (!SAFE_SECTION_ID.test(sectionId) || typeof this.selectComponent !== 'function') return
        const reader = this.selectComponent('.science-article-view')
        if (reader && typeof reader.scrollToSection === 'function') reader.scrollToSection(sectionId)
      })
    },
    sharePublicScience: true,
    onBack() { navigateBack() }
  }
}

module.exports = { decodeArticleId, resolvePackArticle, createPackPageDefinition, SAFE_SECTION_ID }
