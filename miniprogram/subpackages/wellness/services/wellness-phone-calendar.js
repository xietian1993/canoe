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

function fingerprintHash(kind, time) {
  if (!Object.hasOwn(REMINDER_COPY, kind) || !TIME_PATTERN.test(time)) return ''
  const visibleIdentity = `${kind}|${time}`
  let hash = 2166136261
  for (let index = 0; index < visibleIdentity.length; index += 1) {
    hash ^= visibleIdentity.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function reminderFingerprint(kind, time) {
  const hash = fingerprintHash(kind, time)
  return hash === '' ? '' : `fp_${hash.toString(16).padStart(8, '0')}`
}

function reminderFingerprintMatches(kind, time, storedFingerprint) {
  const hash = fingerprintHash(kind, time)
  if (hash === '' || typeof storedFingerprint !== 'string') return false
  return storedFingerprint === `fp_${hash.toString(16).padStart(8, '0')}`
    || storedFingerprint === `fp_${hash.toString(36)}`
}

function matchesLocalWallTime(date, year, monthIndex, day, hour, minute) {
  return date.getFullYear() === year
    && date.getMonth() === monthIndex
    && date.getDate() === day
    && date.getHours() === hour
    && date.getMinutes() === minute
    && date.getSeconds() === 0
}

function matchingLocalInstants(year, monthIndex, day, hour, minute) {
  const primary = new Date(year, monthIndex, day, hour, minute, 0, 0)
  const center = primary.getTime()
  if (!Number.isSafeInteger(center)) return []
  const matches = []
  for (let offsetMinutes = -180; offsetMinutes <= 180; offsetMinutes += 1) {
    const timestamp = center + offsetMinutes * 60 * 1000
    const candidate = new Date(timestamp)
    if (matchesLocalWallTime(candidate, year, monthIndex, day, hour, minute)) matches.push(timestamp)
  }
  return [...new Set(matches)].sort((left, right) => left - right)
}

function nextLocalOccurrence(time, timestamp) {
  const current = new Date(timestamp)
  const [hour, minute] = time.split(':').map(Number)
  const dateCursor = new Date(
    current.getFullYear(),
    current.getMonth(),
    current.getDate(),
    12,
    0,
    0,
    0
  )
  for (let attempts = 0; attempts < 370; attempts += 1) {
    const candidates = matchingLocalInstants(
      dateCursor.getFullYear(),
      dateCursor.getMonth(),
      dateCursor.getDate(),
      hour,
      minute
    )
    const future = candidates.find((candidate) => candidate > timestamp)
    if (future !== undefined) return future
    dateCursor.setDate(dateCursor.getDate() + 1)
    dateCursor.setHours(12, 0, 0, 0)
  }
  return null
}

function buildRepeatCalendarPayload(kind, time, now) {
  const copy = REMINDER_COPY[kind]
  const timestamp = normalizeNow(now)
  if (!copy || !TIME_PATTERN.test(time) || timestamp === null) return null
  const startTime = nextLocalOccurrence(time, timestamp)
  if (startTime === null) return null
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
  reminderFingerprint,
  reminderFingerprintMatches
}
