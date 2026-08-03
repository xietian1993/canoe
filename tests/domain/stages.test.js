const test = require('node:test')
const assert = require('node:assert/strict')

const { STAGES } = require('../../miniprogram/domain/stages')

test('stage taxonomy exposes the canonical treatment journey with an optional preoperative branch', () => {
  assert.deepEqual(STAGES.map((stage) => stage.label), [
    '检查与等待',
    '确诊与了解',
    '制定治疗方案',
    '术前治疗',
    '手术与恢复',
    '放化疗与辅助治疗',
    '长期恢复',
    '随访生活'
  ])
  assert.deepEqual(STAGES.map((stage) => stage.order), [1, 2, 3, 4, 5, 6, 7, 8])
  assert.equal(STAGES.find((stage) => stage.id === 'preoperative-treatment').optional, true)
  assert.equal(new Set(STAGES.map((stage) => stage.id)).size, 8)
  assert.equal(STAGES.every((stage) => typeof stage.groupId === 'string' && stage.summary.length > 0), true)
})

test('stage taxonomy cannot be accidentally mutated by a consuming page', () => {
  assert.equal(Object.isFrozen(STAGES), true)
  assert.equal(Object.isFrozen(STAGES[0]), true)
})
