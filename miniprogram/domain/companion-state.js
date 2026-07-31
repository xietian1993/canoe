const SUPPORTED_FEELINGS = Object.freeze([
  Object.freeze({
    id: 'afraid',
    label: '害怕',
    pose: 'breathe',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果愿意，把注意力放回脚下接触地面的感觉；先陪自己慢慢呼吸。'
  }),
  Object.freeze({
    id: 'sad',
    label: '难过',
    pose: 'neutral',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果舒服，可以抱住靠枕或喝一口温水，再陪自己慢慢呼吸。'
  }),
  Object.freeze({
    id: 'tired',
    label: '疲惫',
    pose: 'neutral',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果愿意，允许自己先停一停，不必急着完成什么。'
  }),
  Object.freeze({
    id: 'quiet',
    label: '只想安静一下',
    pose: 'neutral',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果舒服，我们可以先不说话，只安静待一会儿。'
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
