const test = require('node:test')
const assert = require('node:assert/strict')

const {
  createOnboardingState,
  setStep,
  selectStage,
  setConsent,
  canContinueToJourney
} = require('../../miniprogram/domain/onboarding-state')

test('new onboarding starts on welcome without consent or a selected stage', () => {
  const state = createOnboardingState()

  assert.deepEqual(state, {
    step: 1,
    stageId: null,
    consentAccepted: false
  })
  assert.equal(canContinueToJourney(state), false)
})

test('cannot finish stage selection without separate consent', () => {
  const state = createOnboardingState()
  const selection = selectStage(state, 'surgery-recovery')

  assert.equal(selection.ok, true)
  assert.equal(selection.data.stageId, 'surgery-recovery')
  assert.equal(canContinueToJourney(selection.data), false)
})

test('consent and a canonical stage allow continuation without mutating prior state', () => {
  const initialState = createOnboardingState()
  const selection = selectStage(initialState, 'surgery-recovery')
  const completedState = setConsent(selection.data, true)

  assert.equal(initialState.stageId, null)
  assert.equal(selection.data.consentAccepted, false)
  assert.notEqual(completedState, selection.data)
  assert.equal(canContinueToJourney(completedState), true)
})

test('rejects an unknown stage and preserves the previous state', () => {
  const state = createOnboardingState()
  const selection = selectStage(state, 'not-a-real-stage')

  assert.deepEqual(selection, {
    ok: false,
    error: {
      code: 'INVALID_STAGE',
      message: '请选择有效的治疗阶段。'
    }
  })
  assert.equal(state.stageId, null)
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
