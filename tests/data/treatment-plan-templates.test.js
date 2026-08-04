const test = require('node:test')
const assert = require('node:assert/strict')

const {
  SAFETY_COPY,
  TREATMENT_TYPE_OPTIONS,
  safeExplanationForStep,
  templatesForTreatmentType
} = require('../../miniprogram/data/treatment-plan-templates')

const TYPE_IDS = [
  'chemotherapy',
  'radiotherapy',
  'targeted',
  'endocrine',
  'immunotherapy',
  'other'
]

test('templates cover six types and never claim to recommend treatment', () => {
  assert.deepEqual(TREATMENT_TYPE_OPTIONS.map((item) => item.id), TYPE_IDS)
  const templates = TYPE_IDS.flatMap((type) => templatesForTreatmentType(type))
  const serialized = JSON.stringify({ TREATMENT_TYPE_OPTIONS, templates })

  for (const forbidden of ['推荐方案', '适合你', '疗效更好', '必须坚持']) {
    assert.equal(serialized.includes(forbidden), false, forbidden)
  }
  assert.match(SAFETY_COPY, /医院已经确定的方案/)
  assert.match(SAFETY_COPY, /不确定/)
})

test('each treatment type exposes only compatible neutral shortcuts and a custom path', () => {
  for (const type of TYPE_IDS) {
    const templates = templatesForTreatmentType(type)
    assert.ok(templates.length > 0, type)
    assert.ok(templates.some((item) => item.custom === true), `${type} needs a custom path`)
    assert.ok(templates.every((item) => item.treatmentType === type), type)
  }

  assert.deepEqual(
    templatesForTreatmentType('chemotherapy')
      .filter((item) => item.scheduleRule?.kind === 'interval')
      .map((item) => item.scheduleRule.everyDays),
    [7, 14, 21]
  )
  assert.ok(templatesForTreatmentType('radiotherapy').some((item) => (
    item.scheduleRule?.kind === 'weekdays'
      && JSON.stringify(item.scheduleRule.weekdays) === JSON.stringify([1, 2, 3, 4, 5])
  )))
  assert.ok(templatesForTreatmentType('endocrine').some((item) => item.scheduleEnd?.kind === 'start-only'))
  assert.deepEqual(templatesForTreatmentType('surgery'), [])
})

test('template reads are defensive and step explanations are fixed local copy', () => {
  const first = templatesForTreatmentType('chemotherapy')
  first[0].label = '已篡改'
  assert.notEqual(templatesForTreatmentType('chemotherapy')[0].label, '已篡改')

  const explanations = [1, 2, 3, 4].map(safeExplanationForStep)
  assert.ok(explanations.every((value) => typeof value === 'string' && value.length > 0))
  assert.equal(safeExplanationForStep(0), '')
  assert.equal(safeExplanationForStep('1'), '')
  assert.equal(JSON.stringify(explanations).includes('应该选择'), false)
})
