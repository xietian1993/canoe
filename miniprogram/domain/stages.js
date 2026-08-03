/**
 * Canonical treatment journey used by every page in the first MVP cycle.
 * The optional preoperative branch must never be treated as required.
 */
const STAGES = Object.freeze([
  Object.freeze({
    id: 'check-waiting',
    order: 1,
    label: '检查与等待',
    optional: false,
    groupId: 'preparation',
    summary: '等待结果的日子不容易，先把今天照顾好也已经很好。'
  }),
  Object.freeze({
    id: 'diagnosis-understanding',
    order: 2,
    label: '确诊与了解',
    optional: false,
    groupId: 'understanding',
    summary: '信息可以一点点了解，给自己留出消化和提问的时间。'
  }),
  Object.freeze({
    id: 'treatment-planning',
    order: 3,
    label: '制定治疗方案',
    optional: false,
    groupId: 'planning',
    summary: '每个人的方案不同，和专业医疗团队一起确认最适合自己的节奏。'
  }),
  Object.freeze({
    id: 'preoperative-treatment',
    order: 4,
    label: '术前治疗',
    optional: true,
    groupId: 'preoperative-treatment',
    summary: '这是一条可跳过的支路，是否经历它取决于个人治疗方案。'
  }),
  Object.freeze({
    id: 'surgery-recovery',
    order: 5,
    label: '手术与恢复',
    optional: false,
    groupId: 'surgery-recovery',
    summary: '每个人的恢复节奏都不同，可以按自己的情况慢慢来。'
  }),
  Object.freeze({
    id: 'radio-chemo-adjuvant',
    order: 6,
    label: '放化疗与辅助治疗',
    optional: false,
    groupId: 'adjuvant-care',
    summary: '治疗期间的感受会变化，允许自己在需要时寻求支持。'
  }),
  Object.freeze({
    id: 'long-term-recovery',
    order: 7,
    label: '长期恢复',
    optional: false,
    groupId: 'long-term-recovery',
    summary: '恢复不是比赛，把注意力放回自己能掌握的小事上。'
  }),
  Object.freeze({
    id: 'follow-up-life',
    order: 8,
    label: '随访生活',
    optional: false,
    groupId: 'follow-up-life',
    summary: '生活会继续展开，按自己的方式安排随访与日常。'
  })
])

module.exports = { STAGES }
