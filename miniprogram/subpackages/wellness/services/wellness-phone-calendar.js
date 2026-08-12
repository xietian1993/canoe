const REMINDER_COPY = Object.freeze({
  sleep: Object.freeze({
    title: '轻舟陪伴 · 记录睡眠',
    description: '准备休息时，可以顺手记下睡眠。'
  }),
  weight: Object.freeze({
    title: '轻舟陪伴 · 记录体重',
    description: '如果今天测了体重，可以顺手记下来。'
  })
})

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function success(data) { return { ok: true, data } }

function failure(code, message) { return { ok: false, error: { code, message } } }

function normalizeNow(value) {
  const timestamp = value instanceof Date ? value.getTime() : value
  return Number.isSafeInteger(timestamp) && timestamp >= 0 ? timestamp : null
}

function reminderFingerprint(kind, time) {
  if (!Object.hasOwn(REMINDER_COPY, kind) || !TIME_PATTERN.test(time)) return ''
  const visibleIdentity = `${kind}|${time}`
  let hash = 2166136261
  for (let index = 0; index < visibleIdentity.length; index += 1) {
    hash ^= visibleIdentity.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `fp_${(hash >>> 0).toString(36)}`
}

function buildRepeatCalendarPayload(kind, time, now) {
  const copy = REMINDER_COPY[kind]
  const timestamp = normalizeNow(now)
  if (!copy || !TIME_PATTERN.test(time) || timestamp === null) return null
  const current = new Date(timestamp)
  const [hour, minute] = time.split(':').map(Number)
  const next = new Date(
    current.getFullYear(),
    current.getMonth(),
    current.getDate(),
    hour,
    minute,
    0,
    0
  )
  if (next.getTime() <= timestamp) next.setDate(next.getDate() + 1)
  const startTime = next.getTime()
  if (!Number.isSafeInteger(startTime) || startTime <= timestamp) return null
  return {
    title: copy.title,
    startTime: Math.floor(startTime / 1000),
    description: copy.description,
    alarm: true,
    alarmOffset: 0,
    repeatInterval: 'day'
  }
}

function nativeErrorCode(error) {
  return String(error && (error.errMsg || error.message || error) || 'native-failed').slice(0, 160)
}

function isPermissionError(error) {
  return /auth deny|authorize|permission/i.test(nativeErrorCode(error))
}

function deviceResult(kind, calendarState, details = {}) {
  return success({
    kind,
    calendarState,
    addedAt: details.addedAt === undefined ? null : details.addedAt,
    addedFingerprint: details.addedFingerprint === undefined ? null : details.addedFingerprint,
    lastErrorCode: details.lastErrorCode === undefined ? null : details.lastErrorCode
  })
}

function addDailyWellnessReminder(kind, time, options = {}) {
  const readNow = typeof options.now === 'function' ? options.now : Date.now
  let timestamp
  try { timestamp = readNow() } catch { timestamp = null }
  const payload = buildRepeatCalendarPayload(kind, time, timestamp)
  if (!payload) return Promise.resolve(failure('INVALID_REMINDER', '这项提醒的时间无效，请重新选择。'))

  const wxApi = options.wxApi === undefined
    ? (typeof wx === 'undefined' ? null : wx)
    : options.wxApi
  if (!wxApi || typeof wxApi.addPhoneRepeatCalendar !== 'function') {
    return Promise.resolve(deviceResult(kind, 'unsupported', { lastErrorCode: 'addPhoneRepeatCalendar-unavailable' }))
  }

  return new Promise((resolve) => {
    try {
      wxApi.addPhoneRepeatCalendar({
        ...payload,
        success() {
          resolve(deviceResult(kind, 'added', {
            addedAt: timestamp,
            addedFingerprint: reminderFingerprint(kind, time)
          }))
        },
        fail(error) {
          const lastErrorCode = nativeErrorCode(error)
          resolve(deviceResult(kind, isPermissionError(error) ? 'denied' : 'failed', { lastErrorCode }))
        }
      })
    } catch (error) {
      resolve(deviceResult(kind, 'failed', { lastErrorCode: nativeErrorCode(error) }))
    }
  })
}

module.exports = {
  REMINDER_COPY,
  addDailyWellnessReminder,
  buildRepeatCalendarPayload,
  reminderFingerprint
}
