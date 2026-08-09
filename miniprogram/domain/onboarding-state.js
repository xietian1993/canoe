const { STAGES } = require('./stages')

const ONBOARDING_STEPS = Object.freeze([1, 2, 3])
const EXPERIENCE_MODES = Object.freeze(['awareness', 'care-journey'])

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function isValidStep(step) {
  return ONBOARDING_STEPS.includes(step)
}

function isValidStageId(stageId) {
  return STAGES.some((stage) => stage.id === stageId)
}

function toState(state) {
  return Object.freeze({
    step: state.step,
    experienceMode: state.experienceMode,
    stageId: state.stageId,
    consentAccepted: state.consentAccepted
  })
}

function hasValidShape(state) {
  return Boolean(state)
    && isValidStep(state.step)
    && (state.experienceMode === null || EXPERIENCE_MODES.includes(state.experienceMode))
    && (state.stageId === null || isValidStageId(state.stageId))
    && typeof state.consentAccepted === 'boolean'
}

function invalidState() {
  return failure('INVALID_ONBOARDING_STATE', '引导信息无效，请重新开始。')
}

function createOnboardingState() {
  return toState({ step: 1, experienceMode: null, stageId: null, consentAccepted: false })
}

function setStep(state, step) {
  if (!hasValidShape(state)) return invalidState()
  if (!isValidStep(step)) {
    return failure('INVALID_STEP', '引导步骤无效，请重新开始。')
  }
  return success(toState(Object.assign({}, state, { step })))
}

function selectStage(state, stageId) {
  if (!hasValidShape(state)) return invalidState()
  if (!isValidStageId(stageId)) {
    return failure('INVALID_STAGE', '请选择有效的当前阶段。')
  }
  return success(toState(Object.assign({}, state, { stageId })))
}

function selectExperienceMode(state, experienceMode) {
  if (!hasValidShape(state)) return invalidState()
  if (!EXPERIENCE_MODES.includes(experienceMode)) {
    return failure('INVALID_EXPERIENCE_MODE', '请选择一种使用方向。')
  }
  return success(toState(Object.assign({}, state, {
    experienceMode,
    stageId: experienceMode === 'awareness' ? null : state.stageId
  })))
}

function setConsent(state, checked) {
  if (!hasValidShape(state)) {
    throw new TypeError('state must be a valid onboarding state')
  }
  if (typeof checked !== 'boolean') {
    throw new TypeError('checked must be a boolean')
  }
  return toState(Object.assign({}, state, { consentAccepted: checked }))
}

function canContinueToJourney(state) {
  return hasValidShape(state)
    && state.experienceMode === 'care-journey'
    && state.consentAccepted
    && isValidStageId(state.stageId)
}

function canFinishOnboarding(state) {
  return hasValidShape(state)
    && state.consentAccepted
    && (state.experienceMode === 'awareness' || canContinueToJourney(state))
}

module.exports = {
  ONBOARDING_STEPS,
  EXPERIENCE_MODES,
  createOnboardingState,
  setStep,
  selectExperienceMode,
  selectStage,
  setConsent,
  canContinueToJourney,
  canFinishOnboarding
}
