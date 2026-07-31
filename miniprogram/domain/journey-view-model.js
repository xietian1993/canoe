const { STAGES } = require('./stages')

function getCanonicalStage(stageId) {
  if (typeof stageId !== 'string') return null
  return STAGES.find((stage) => stage.id === stageId) || null
}

function isCanonicalStageId(stageId) {
  return getCanonicalStage(stageId) !== null
}

/**
 * Builds a display-only copy of the canonical journey. Optional treatment is
 * a branch rather than a required milestone, so skipping it never blocks the
 * main path.
 * @param {Array} stages retained for a stable component-facing API
 * @param {string} currentStageId
 */
function buildJourneyViewModel(stages, currentStageId) {
  const currentStage = getCanonicalStage(currentStageId)
  const source = Array.isArray(stages) && stages.length === STAGES.length ? stages : STAGES
  const sourceIds = new Set(source.map((stage) => stage && stage.id))

  return Object.freeze(STAGES
    .filter((stage) => sourceIds.has(stage.id))
    .map((stage) => Object.freeze(Object.assign({}, stage, {
      branch: stage.optional === true,
      current: Boolean(currentStage && stage.id === currentStage.id),
      reached: Boolean(currentStage && (
        stage.id === currentStage.id
        || (!stage.optional && stage.order < currentStage.order)
      ))
    }))))
}

module.exports = { buildJourneyViewModel, getCanonicalStage, isCanonicalStageId }
