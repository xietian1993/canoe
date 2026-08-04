const SAFETY_COPY = '请按医院已经确定的方案填写；不确定时可暂时跳过或稍后修改。'

const TREATMENT_TYPE_OPTIONS = Object.freeze([
  Object.freeze({ id: 'chemotherapy', label: '化疗', hint: '录入医院已经确定的化疗日期节奏' }),
  Object.freeze({ id: 'radiotherapy', label: '放疗', hint: '录入医院已经确定的放疗日期节奏' }),
  Object.freeze({ id: 'targeted', label: '靶向治疗', hint: '录入已确定的日期或间隔' }),
  Object.freeze({ id: 'endocrine', label: '内分泌治疗', hint: '录入已确定的开始日期或周期' }),
  Object.freeze({ id: 'immunotherapy', label: '免疫治疗', hint: '录入已确定的日期或间隔' }),
  Object.freeze({ id: 'other', label: '其他或联合治疗', hint: '按已确定的日期自定义记录' })
])

const TEMPLATE_MAP = Object.freeze({
  chemotherapy: Object.freeze([
    Object.freeze({ id: 'chemotherapy-7-days', treatmentType: 'chemotherapy', label: '每 7 天', hint: '可继续修改次数或结束日期', scheduleRule: Object.freeze({ kind: 'interval', everyDays: 7 }) }),
    Object.freeze({ id: 'chemotherapy-14-days', treatmentType: 'chemotherapy', label: '每 14 天', hint: '可继续修改次数或结束日期', scheduleRule: Object.freeze({ kind: 'interval', everyDays: 14 }) }),
    Object.freeze({ id: 'chemotherapy-21-days', treatmentType: 'chemotherapy', label: '每 21 天', hint: '可继续修改次数或结束日期', scheduleRule: Object.freeze({ kind: 'interval', everyDays: 21 }) }),
    Object.freeze({ id: 'chemotherapy-custom', treatmentType: 'chemotherapy', label: '自定义规则', hint: '填写每 N 天或指定日期', custom: true, allowedKinds: Object.freeze(['interval', 'explicit-dates']) })
  ]),
  radiotherapy: Object.freeze([
    Object.freeze({ id: 'radiotherapy-weekdays', treatmentType: 'radiotherapy', label: '每周一至周五', hint: '请继续填写医院给出的持续周数、次数或结束日期', scheduleRule: Object.freeze({ kind: 'weekdays', weekdays: Object.freeze([1, 2, 3, 4, 5]) }) }),
    Object.freeze({ id: 'radiotherapy-custom', treatmentType: 'radiotherapy', label: '自定义规则', hint: '选择每周哪些天或填写指定日期', custom: true, allowedKinds: Object.freeze(['weekdays', 'explicit-dates']) })
  ]),
  targeted: Object.freeze([
    Object.freeze({ id: 'targeted-weekly', treatmentType: 'targeted', label: '每 7 天', hint: '可继续修改次数或结束日期', scheduleRule: Object.freeze({ kind: 'interval', everyDays: 7 }) }),
    Object.freeze({ id: 'targeted-custom', treatmentType: 'targeted', label: '自定义规则', hint: '填写每 N 天或指定日期', custom: true, allowedKinds: Object.freeze(['interval', 'explicit-dates']) })
  ]),
  endocrine: Object.freeze([
    Object.freeze({ id: 'endocrine-daily', treatmentType: 'endocrine', label: '每日记录', hint: '需要在下一步填写次数或结束日期', scheduleRule: Object.freeze({ kind: 'daily' }) }),
    Object.freeze({ id: 'endocrine-start-only', treatmentType: 'endocrine', label: '仅记录开始日期', hint: '只生成一个日历日期', scheduleRule: Object.freeze({ kind: 'daily' }), scheduleEnd: Object.freeze({ kind: 'start-only' }) }),
    Object.freeze({ id: 'endocrine-custom', treatmentType: 'endocrine', label: '自定义规则', hint: '填写每 N 天或指定日期', custom: true, allowedKinds: Object.freeze(['interval', 'explicit-dates']) })
  ]),
  immunotherapy: Object.freeze([
    Object.freeze({ id: 'immunotherapy-weekly', treatmentType: 'immunotherapy', label: '每 7 天', hint: '可继续修改次数或结束日期', scheduleRule: Object.freeze({ kind: 'interval', everyDays: 7 }) }),
    Object.freeze({ id: 'immunotherapy-custom', treatmentType: 'immunotherapy', label: '自定义规则', hint: '填写每 N 天或指定日期', custom: true, allowedKinds: Object.freeze(['interval', 'explicit-dates']) })
  ]),
  other: Object.freeze([
    Object.freeze({ id: 'other-custom', treatmentType: 'other', label: '自定义日期规则', hint: '填写间隔、每周日期或指定日期', custom: true, allowedKinds: Object.freeze(['interval', 'weekdays', 'explicit-dates']) })
  ])
})

const STEP_EXPLANATIONS = Object.freeze({
  1: '这一页只记录治疗类型和建档时的状态，请按你已经获得的信息选择。',
  2: '周期模板只是日期录入捷径，不代表治疗建议；也可以改用自定义规则。',
  3: '首次日期是这套方案第一次实际安排的日期，次数或结束日期只填一种。',
  4: '这一页用来核对日期。确认前不会保存，可以返回前面修改。'
})

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function templatesForTreatmentType(type) {
  return Object.prototype.hasOwnProperty.call(TEMPLATE_MAP, type) ? clone(TEMPLATE_MAP[type]) : []
}

function safeExplanationForStep(step) {
  return Number.isInteger(step) && Object.prototype.hasOwnProperty.call(STEP_EXPLANATIONS, step)
    ? STEP_EXPLANATIONS[step]
    : ''
}

module.exports = {
  SAFETY_COPY,
  TREATMENT_TYPE_OPTIONS,
  safeExplanationForStep,
  templatesForTreatmentType
}
