const test = require('node:test')
const assert = require('node:assert/strict')

const {
  getStageRecordEntryOptions,
  getStageRecordEntryPreset
} = require('../../miniprogram/content/stage-record-entry-options')

test('stage record options expose only the confirmed items allowed for surgery recovery', () => {
  assert.deepEqual(
    getStageRecordEntryOptions('surgery-recovery').map((item) => [item.id, item.eventType, item.label]),
    [
      ['surgery-date', 'surgery', '手术安排'],
      ['preoperative-check', 'examination', '麻醉或术前检查'],
      ['postoperative-follow-up', 'treatment', '术后复诊或恢复治疗']
    ]
  )
})

test('preset lookup rejects a valid id when its route type or stage is forged', () => {
  assert.equal(getStageRecordEntryPreset('surgery-recovery', 'examination', 'surgery-date'), null)
  assert.equal(getStageRecordEntryPreset('follow-up-life', 'surgery', 'surgery-date'), null)
})

test('all non-cycle treatment stages expose three contextual record entries', () => {
  for (const stageId of [
    'check-waiting',
    'diagnosis-understanding',
    'treatment-planning',
    'preoperative-treatment',
    'surgery-recovery',
    'long-term-recovery',
    'follow-up-life'
  ]) {
    assert.equal(getStageRecordEntryOptions(stageId).length, 3, stageId)
  }
  assert.deepEqual(getStageRecordEntryOptions('radio-chemo-adjuvant'), [])
})

test('record entry reads are defensive copies', () => {
  const entries = getStageRecordEntryOptions('surgery-recovery')
  entries[0].label = '篡改'
  assert.equal(getStageRecordEntryOptions('surgery-recovery')[0].label, '手术安排')
})
