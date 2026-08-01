const SUPPORTED_FEELINGS = Object.freeze([
  Object.freeze({
    id: 'afraid',
    label: '害怕',
    pose: 'afraid',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果愿意，把注意力放回脚下接触地面的感觉；先陪自己慢慢呼吸。'
  }),
  Object.freeze({
    id: 'sad',
    label: '难过',
    pose: 'sad',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果舒服，可以抱住靠枕或喝一口温水，再陪自己慢慢呼吸。'
  }),
  Object.freeze({
    id: 'tired',
    label: '疲惫',
    pose: 'tired',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果愿意，允许自己先停一停，不必急着完成什么。'
  }),
  Object.freeze({
    id: 'quiet',
    label: '只想安静一下',
    pose: 'quiet',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果舒服，我们可以先不说话，只安静待一会儿。'
  }),
  Object.freeze({
    id: 'calm',
    label: '平静',
    pose: 'calm',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果愿意，就让这份平静多停留一会儿，慢慢感受此刻。'
  }),
  Object.freeze({
    id: 'reassured',
    label: '安心',
    pose: 'reassured',
    includesDiagnosis: false,
    copy: '我在这里陪你。听见你有一点安心，真好。如果舒服，就让这份踏实陪你走一小段。'
  }),
  Object.freeze({
    id: 'stronger',
    label: '有一点力量',
    pose: 'stronger',
    includesDiagnosis: false,
    copy: '我在这里陪你。这份小小的力量很珍贵。如果愿意，我们一起稳稳向前。'
  }),
  Object.freeze({
    id: 'okay',
    label: '今天还不错',
    pose: 'okay',
    includesDiagnosis: false,
    copy: '我在这里陪你。听见你今天还不错，我也替你轻轻开心。如果愿意，把这一刻好好收下。'
  })
])

function selectFeeling(feelingId) {
  const feeling = SUPPORTED_FEELINGS.find((item) => item.id === feelingId)
  if (!feeling) {
    return { ok: false, error: { code: 'INVALID_FEELING', message: '请选择一种现在的感受。' } }
  }
  return { ok: true, data: Object.assign({}, feeling) }
}

module.exports = { SUPPORTED_FEELINGS, selectFeeling }
