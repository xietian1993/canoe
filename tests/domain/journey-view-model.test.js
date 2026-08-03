const test = require('node:test')
const assert = require('node:assert/strict')

const { STAGES } = require('../../miniprogram/domain/stages')
const {
  buildJourneyViewModel,
  getCanonicalStage,
  isCanonicalStageId
} = require('../../miniprogram/domain/journey-view-model')

test('journey model marks exactly one current stage and the optional treatment branch', () => {
  const model = buildJourneyViewModel(STAGES, 'surgery-recovery')

  assert.equal(model.filter((stage) => stage.current).length, 1)
  assert.equal(model.find((stage) => stage.id === 'preoperative-treatment').branch, true)
  assert.equal(model.find((stage) => stage.id === 'surgery-recovery').label, '手术与恢复')
})

test('journey model reaches preceding main stages without treating the optional branch as required', () => {
  const model = buildJourneyViewModel(STAGES, 'surgery-recovery')

  assert.equal(model.find((stage) => stage.id === 'check-waiting').reached, true)
  assert.equal(model.find((stage) => stage.id === 'treatment-planning').reached, true)
  assert.equal(model.find((stage) => stage.id === 'preoperative-treatment').reached, false)
  assert.equal(model.find((stage) => stage.id === 'radio-chemo-adjuvant').reached, false)
})

test('journey model treats an optional current stage as a branch while retaining the completed main path', () => {
  const model = buildJourneyViewModel(STAGES, 'preoperative-treatment')

  assert.equal(model.filter((stage) => stage.current).length, 1)
  assert.equal(model.find((stage) => stage.id === 'preoperative-treatment').branch, true)
  assert.equal(model.find((stage) => stage.id === 'treatment-planning').reached, true)
})

test('journey model safely leaves every stage inactive for missing or non-canonical stage identifiers', () => {
  for (const invalidStageId of [undefined, '', 'surgery-recovery ', 'not-a-stage']) {
    const model = buildJourneyViewModel(STAGES, invalidStageId)
    assert.equal(model.filter((stage) => stage.current).length, 0)
    assert.equal(model.some((stage) => stage.reached), false)
  }
  assert.equal(isCanonicalStageId('surgery-recovery'), true)
  assert.equal(isCanonicalStageId('surgery-recovery '), false)
  assert.equal(getCanonicalStage('not-a-stage'), null)
})

test('journey model returns immutable copies and never mutates the canonical stage taxonomy', () => {
  const before = STAGES.map((stage) => ({ ...stage }))
  const model = buildJourneyViewModel(STAGES, 'follow-up-life')

  assert.equal(Object.isFrozen(model), true)
  assert.equal(Object.isFrozen(model[0]), true)
  assert.notEqual(model[0], STAGES[0])
  assert.deepEqual(STAGES.map((stage) => ({ ...stage })), before)
})
