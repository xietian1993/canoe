const { STAGES } = require('./stages')
const { resolveMood } = require('./moods')

const MAX_NOTE_LENGTH = 200
const OPERATION_ID_PATTERN = /^op_[A-Za-z0-9_-]{16,64}$/

function error(code, message) {
  return { ok: false, error: { code, message } }
}

/**
 * Validates one self-authored record without adding a public sharing choice.
 * @param {{stageId: string, moodId: string, moodLabel?: string, note: string}} input
 * @returns {{ok: true, data: {stageId: string, moodId: string, moodLabel?: string, note: string, visibility: 'private'}} | {ok: false, error: {code: string, message: string}}}
 */
function validateJourneyRecord(input) {
  if (!input || !STAGES.some((stage) => stage.id === input.stageId)) {
    return error('INVALID_STAGE', '请选择有效的当前阶段。')
  }
  const mood = resolveMood(input.moodId, input.moodLabel)
  if (!mood) {
    return error('INVALID_MOOD', '请选择一种感受。')
  }
  if (typeof input.note !== 'string') {
    return error('INVALID_NOTE', '记录内容需要是文字。')
  }
  if (Array.from(input.note).length > MAX_NOTE_LENGTH) {
    return error('NOTE_TOO_LONG', '记录内容不能超过 200 个字符。')
  }
  if (input.operationId !== undefined && (typeof input.operationId !== 'string' || !OPERATION_ID_PATTERN.test(input.operationId))) {
    return error('INVALID_OPERATION_ID', '记录请求无效，请重新保存。')
  }

  const data = {
    stageId: input.stageId,
    moodId: input.moodId,
    note: input.note,
    visibility: 'private'
  }
  if (mood.custom) data.moodLabel = mood.label
  if (input.operationId !== undefined) data.operationId = input.operationId
  return {
    ok: true,
    data
  }
}

module.exports = { MAX_NOTE_LENGTH, OPERATION_ID_PATTERN, validateJourneyRecord }
