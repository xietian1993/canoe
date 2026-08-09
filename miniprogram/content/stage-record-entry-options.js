const { STAGES } = require('../domain/stages')

const TREATMENT_STAGE_ID = 'radio-chemo-adjuvant'
const VALID_STAGE_IDS = new Set(STAGES.map((stage) => stage.id))

const OPTIONS_BY_STAGE = Object.freeze({
  'check-waiting': Object.freeze([
    Object.freeze({ id: 'waiting-imaging-check', eventType: 'examination', label: '影像检查', hint: '记下医院已确定的影像检查日期' }),
    Object.freeze({ id: 'waiting-biopsy-pathology', eventType: 'examination', label: '穿刺或病理检查', hint: '记下医院已确定的检查日期' }),
    Object.freeze({ id: 'waiting-result-follow-up', eventType: 'examination', label: '结果沟通或复诊', hint: '记下医院已确定的沟通日期' })
  ]),
  'diagnosis-understanding': Object.freeze([
    Object.freeze({ id: 'diagnosis-pathology-biomarker', eventType: 'examination', label: '病理或标志物结果沟通', hint: '记下医院已确定的沟通日期' }),
    Object.freeze({ id: 'diagnosis-staging-evaluation', eventType: 'examination', label: '分期相关检查', hint: '记下医院已确定的检查日期' }),
    Object.freeze({ id: 'diagnosis-second-opinion', eventType: 'examination', label: '第二意见咨询', hint: '记下医院已确定的咨询日期' })
  ]),
  'treatment-planning': Object.freeze([
    Object.freeze({ id: 'planning-treatment-assessment', eventType: 'examination', label: '治疗前评估检查', hint: '记下医院已确定的评估日期' }),
    Object.freeze({ id: 'planning-preoperative-check', eventType: 'examination', label: '术前检查', hint: '记下医院已确定的检查日期' }),
    Object.freeze({ id: 'planning-treatment-start', eventType: 'treatment', label: '已确定的治疗起始日', hint: '记下医院已确定的治疗日期' })
  ]),
  'preoperative-treatment': Object.freeze([
    Object.freeze({ id: 'preoperative-treatment-session', eventType: 'treatment', label: '单次术前治疗', hint: '记下医院已确定的治疗日期' }),
    Object.freeze({ id: 'preoperative-treatment-check', eventType: 'examination', label: '治疗前检查', hint: '记下医院已确定的检查日期' }),
    Object.freeze({ id: 'preoperative-response-evaluation', eventType: 'examination', label: '疗效评估检查', hint: '记下医院已确定的评估日期' })
  ]),
  'surgery-recovery': Object.freeze([
    Object.freeze({ id: 'surgery-date', eventType: 'surgery', label: '手术安排', hint: '记下医院已确定的手术日期' }),
    Object.freeze({ id: 'preoperative-check', eventType: 'examination', label: '麻醉或术前检查', hint: '记下医院已确定的检查日期' }),
    Object.freeze({ id: 'postoperative-follow-up', eventType: 'treatment', label: '术后复诊或恢复治疗', hint: '记下医院已确定的安排日期' })
  ]),
  'long-term-recovery': Object.freeze([
    Object.freeze({ id: 'recovery-rehabilitation', eventType: 'treatment', label: '康复治疗', hint: '记下医院已确定的治疗日期' }),
    Object.freeze({ id: 'recovery-long-term-medication', eventType: 'medication', label: '长期用药', hint: '记下医院已确定的用药日期' }),
    Object.freeze({ id: 'recovery-follow-up-examination', eventType: 'examination', label: '复诊检查', hint: '记下医院已确定的检查日期' })
  ]),
  'follow-up-life': Object.freeze([
    Object.freeze({ id: 'follow-up-examination', eventType: 'examination', label: '随访检查', hint: '记下医院已确定的检查日期' }),
    Object.freeze({ id: 'follow-up-consultation', eventType: 'examination', label: '复诊沟通', hint: '记下医院已确定的沟通日期' }),
    Object.freeze({ id: 'follow-up-medication', eventType: 'medication', label: '长期用药安排', hint: '记下医院已确定的用药日期' })
  ])
})

function cloneOption(option) {
  return { id: option.id, eventType: option.eventType, label: option.label, hint: option.hint }
}

function getStageRecordEntryOptions(stageId) {
  if (typeof stageId !== 'string' || !VALID_STAGE_IDS.has(stageId) || stageId === TREATMENT_STAGE_ID) return []
  return (OPTIONS_BY_STAGE[stageId] || []).map(cloneOption)
}

function getStageRecordEntryPreset(stageId, eventType, presetId) {
  if (typeof eventType !== 'string' || typeof presetId !== 'string') return null
  const preset = getStageRecordEntryOptions(stageId).find((item) => (
    item.eventType === eventType && item.id === presetId
  ))
  return preset ? cloneOption(preset) : null
}

module.exports = {
  TREATMENT_STAGE_ID,
  getStageRecordEntryOptions,
  getStageRecordEntryPreset
}

