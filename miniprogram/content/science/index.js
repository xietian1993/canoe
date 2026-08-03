const checkWaiting = require('./check-waiting')
const diagnosisUnderstanding = require('./diagnosis-understanding')
const treatmentPlanning = require('./treatment-planning')
const preoperativeTreatment = require('./preoperative-treatment')
const surgeryRecovery = require('./surgery-recovery')
const radioChemoAdjuvant = require('./radio-chemo-adjuvant')
const longTermRecovery = require('./long-term-recovery')
const followUpLife = require('./follow-up-life')
const { SCIENCE_SOURCES } = require('./science-sources')
const {
  createStageScienceLibrary,
  buildStageArticleCards,
  getPublishedArticle,
  getAllPublishedArticles
} = require('../../domain/stage-science-library')

const STAGE_SCIENCE_PACKS = Object.freeze([
  checkWaiting,
  diagnosisUnderstanding,
  treatmentPlanning,
  preoperativeTreatment,
  surgeryRecovery,
  radioChemoAdjuvant,
  longTermRecovery,
  followUpLife
])

const STAGE_SCIENCE_LIBRARY = createStageScienceLibrary(STAGE_SCIENCE_PACKS, SCIENCE_SOURCES)

function getStageScienceCards(stageId) {
  return buildStageArticleCards(STAGE_SCIENCE_LIBRARY, stageId)
}

function getScienceArticle(articleId) {
  return getPublishedArticle(STAGE_SCIENCE_LIBRARY, articleId)
}

function getAllScienceArticles() {
  return getAllPublishedArticles(STAGE_SCIENCE_LIBRARY)
}

module.exports = {
  STAGE_SCIENCE_PACKS,
  STAGE_SCIENCE_LIBRARY,
  getAllScienceArticles,
  getStageScienceCards,
  getScienceArticle
}
