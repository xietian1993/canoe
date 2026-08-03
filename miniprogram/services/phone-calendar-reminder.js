const { isStoredTreatmentReminder } = require('../domain/treatment-reminder')

const TYPE_LABELS = Object.freeze({
  medication: '用药',
  examination: '检查',
  treatment: '治疗',
  surgery: '手术'
})

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function stableVisibleFields(reminder) {
  return {
    eventType: reminder.eventType,
    scheduledAt: reminder.scheduledAt,
    localDate: reminder.localDate,
    localTime: reminder.localTime,
    labelSnapshot: reminder.labelSnapshot,
    details: reminder.details,
    note: reminder.note,
    alarmOffsetSeconds: reminder.alarmOffsetSeconds
  }
}

function reminderFingerprint(reminder) {
  const source = JSON.stringify(stableVisibleFields(reminder))
  let hash = 2166136261
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `fp_${(hash >>> 0).toString(36)}`
}

function buildPhoneCalendarPayload(reminder) {
  if (!isStoredTreatmentReminder(reminder)) return null
  const note = reminder.note.trim() || '这是你在轻舟陪伴保存的未来安排。'
  return {
    title: `轻舟陪伴 · ${TYPE_LABELS[reminder.eventType]} · ${reminder.labelSnapshot}`,
    startTime: Math.floor(reminder.scheduledAt / 1000),
    description: `${note}请以医护人员给出的安排为准。`,
    location: reminder.details.hospital || '',
    alarm: true,
    alarmOffset: reminder.alarmOffsetSeconds
  }
}

function deviceResult(reminderId, calendarState, options = {}) {
  return success({
    reminderId,
    calendarState,
    addedAt: options.addedAt === undefined ? null : options.addedAt,
    addedFingerprint: options.addedFingerprint === undefined ? null : options.addedFingerprint,
    lastErrorCode: options.lastErrorCode === undefined ? null : options.lastErrorCode
  })
}

function nativeErrorCode(error) {
  const message = String(error && (error.errMsg || error.message || error) || 'native-failed')
  return message.slice(0, 160)
}

function isPermissionError(error) {
  return /auth deny|authorize|permission/i.test(nativeErrorCode(error))
}

function addReminderToPhoneCalendar(reminder, options = {}) {
  if (!isStoredTreatmentReminder(reminder)) {
    return Promise.resolve(failure('INVALID_REMINDER', '这条提醒内容不完整。'))
  }
  if (reminder.status !== 'active') {
    return Promise.resolve(failure('REMINDER_INACTIVE', '这条提醒已经结束。'))
  }
  const now = typeof options.now === 'function' ? options.now() : Date.now()
  if (!Number.isSafeInteger(now) || now < 0) {
    return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
  }
  if (reminder.scheduledAt <= now) {
    return Promise.resolve(failure('REMINDER_EXPIRED', '这项安排的时间已经到了，可以把它记为实际记录。'))
  }

  const wxApi = options.wxApi === undefined
    ? (typeof wx === 'undefined' ? null : wx)
    : options.wxApi
  if (!wxApi || typeof wxApi.addPhoneCalendar !== 'function') {
    return Promise.resolve(deviceResult(reminder.reminderId, 'unsupported', {
      lastErrorCode: 'addPhoneCalendar-unavailable'
    }))
  }

  const payload = buildPhoneCalendarPayload(reminder)
  const fingerprint = reminderFingerprint(reminder)
  return new Promise((resolve) => {
    try {
      wxApi.addPhoneCalendar({
        ...payload,
        success() {
          resolve(deviceResult(reminder.reminderId, 'added', {
            addedAt: now,
            addedFingerprint: fingerprint
          }))
        },
        fail(error) {
          const code = nativeErrorCode(error)
          resolve(deviceResult(reminder.reminderId, isPermissionError(error) ? 'denied' : 'failed', {
            lastErrorCode: code
          }))
        }
      })
    } catch (error) {
      resolve(deviceResult(reminder.reminderId, 'failed', {
        lastErrorCode: nativeErrorCode(error)
      }))
    }
  })
}

module.exports = {
  addReminderToPhoneCalendar,
  buildPhoneCalendarPayload,
  reminderFingerprint
}
