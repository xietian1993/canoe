const test = require('node:test')
const assert = require('node:assert/strict')

const {
  createOnboardingState,
  setStep,
  selectExperienceMode,
  selectStage,
  setConsent,
  canContinueToJourney,
  canFinishOnboarding
} = require('../../miniprogram/domain/onboarding-state')

test('new onboarding starts on welcome without consent or a selected stage', () => {
  const state = createOnboardingState()

  assert.deepEqual(state, {
    step: 1,
    experienceMode: null,
    stageId: null,
    consentAccepted: false
  })
  assert.equal(canContinueToJourney(state), false)
  assert.equal(canFinishOnboarding(state), false)
})

test('care journey cannot finish without a direction, stage and separate consent', () => {
  const state = createOnboardingState()
  const selection = selectExperienceMode(state, 'care-journey')
  const stage = selectStage(selection.data, 'surgery-recovery')

  assert.equal(selection.ok, true)
  assert.equal(stage.data.stageId, 'surgery-recovery')
  assert.equal(canContinueToJourney(stage.data), false)
})

test('consent and a canonical stage allow continuation without mutating prior state', () => {
  const initialState = createOnboardingState()
  const mode = selectExperienceMode(initialState, 'care-journey')
  const selection = selectStage(mode.data, 'surgery-recovery')
  const completedState = setConsent(selection.data, true)

  assert.equal(initialState.stageId, null)
  assert.equal(selection.data.consentAccepted, false)
  assert.notEqual(completedState, selection.data)
  assert.equal(canContinueToJourney(completedState), true)
  assert.equal(canFinishOnboarding(completedState), true)
})

test('awareness direction can finish with local consent without selecting a treatment stage', () => {
  const mode = selectExperienceMode(createOnboardingState(), 'awareness')
  const completed = setConsent(mode.data, true)

  assert.equal(completed.stageId, null)
  assert.equal(canContinueToJourney(completed), false)
  assert.equal(canFinishOnboarding(completed), true)
})

test('rejects an unknown stage and preserves the previous state', () => {
  const state = createOnboardingState()
  const selection = selectStage(state, 'not-a-real-stage')

  assert.deepEqual(selection, {
    ok: false,
    error: {
      code: 'INVALID_STAGE',
      message: '请选择有效的当前阶段。'
    }
  })
  assert.equal(state.stageId, null)
})

test('rejects an unknown experience direction and preserves prior state', () => {
  const state = createOnboardingState()
  const selection = selectExperienceMode(state, 'diagnosis')

  assert.deepEqual(selection, {
    ok: false,
    error: {
      code: 'INVALID_EXPERIENCE_MODE',
      message: '请选择一种使用方向。'
    }
  })
  assert.equal(state.experienceMode, null)
})

test('rejects an invalid onboarding step and only accepts boolean consent values', () => {
  const state = createOnboardingState()
  const invalidStep = setStep(state, 4)

  assert.deepEqual(invalidStep, {
    ok: false,
    error: {
      code: 'INVALID_STEP',
      message: '引导步骤无效，请重新开始。'
    }
  })
  assert.throws(() => setConsent(state, 'yes'), /checked must be a boolean/)
})
