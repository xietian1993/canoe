const { STAGES } = require('./stages')
const { MOODS } = require('./moods')

const MAX_NOTE_LENGTH = 200

function error(code, message) {
  return { ok: false, error: { code, message } }
}

/**
 * Validates one self-authored record without adding a public sharing choice.
 * @param {{stageId: string, moodId: string, note: string}} input
 * @returns {{ok: true, data: {stageId: string, moodId: string, note: string, visibility: 'private'}} | {ok: false, error: {code: string, message: string}}}
 */
function validateJourneyRecord(input) {
  if (!input || !STAGES.some((stage) => stage.id === input.stageId)) {
    return error('INVALID_STAGE', '请选择有效的治疗阶段。')
  }
  if (!MOODS.some((mood) => mood.id === input.moodId)) {
    return error('INVALID_MOOD', '请选择一种感受。')
  }
  if (typeof input.note !== 'string') {
    return error('INVALID_NOTE', '记录内容需要是文字。')
  }
  if (Array.from(input.note).length > MAX_NOTE_LENGTH) {
    return error('NOTE_TOO_LONG', '记录内容不能超过 200 个字符。')
  }

  return {
    ok: true,
    data: {
      stageId: input.stageId,
      moodId: input.moodId,
      note: input.note,
      visibility: 'private'
    }
  }
}

module.exports = { MAX_NOTE_LENGTH, validateJourneyRecord }
