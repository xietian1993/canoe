const { isAcceptedConsent, isValidConsent } = require('../domain/consent')
const {
  cancelTreatmentReminder,
  completeTreatmentReminder,
  createReminderId,
  createTreatmentReminder,
  isStoredTreatmentReminder,
  updateTreatmentReminder
} = require('../domain/treatment-reminder')

const REMINDER_STORAGE_KEYS = Object.freeze({
  business: 'canoe:v1:treatment-reminders',
  syncMeta: 'canoe:v1:treatment-reminder-sync-meta',
  deviceMeta: 'canoe:device:treatment-reminder-calendar-meta'
})

const CONSENT_KEY = 'canoe:v1:consent'
const CALENDAR_STATES = Object.freeze(['added', 'denied', 'unsupported', 'failed'])

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function cloneValue(value) {
  const serialized = JSON.stringify(value)
  if (typeof serialized !== 'string') throw new Error('Value is not JSON serializable')
  return JSON.parse(serialized)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function exactKeys(value, keys) {
  if (!isPlainObject(value)) return false
  const actual = Object.keys(value).sort()
  const expected = [...keys].sort()
  return actual.length === expected.length && actual.every((key, index) => key === expected[index])
}

function isValidReminderArray(value) {
  if (!Array.isArray(value) || !value.every(isStoredTreatmentReminder)) return false
  return new Set(value.map((item) => item.reminderId)).size === value.length
}

function isValidSyncMeta(value) {
  if (!isPlainObject(value)) return false
  return Object.entries(value).every(([reminderId, meta]) => (
    exactKeys(meta, ['reminderId', 'syncState', 'lastSyncedAt'])
    && meta.reminderId === reminderId
    && meta.syncState === 'local-only'
    && meta.lastSyncedAt === null
  ))
}

function isNullableText(value) {
  return value === null || (typeof value === 'string' && value.length > 0 && value.length <= 160)
}

function isValidDeviceMetaItem(value, reminderId) {
  return exactKeys(value, ['reminderId', 'calendarState', 'addedAt', 'addedFingerprint', 'lastErrorCode'])
    && value.reminderId === reminderId
    && CALENDAR_STATES.includes(value.calendarState)
    && (value.addedAt === null || (Number.isSafeInteger(value.addedAt) && value.addedAt >= 0))
    && isNullableText(value.addedFingerprint)
    && isNullableText(value.lastErrorCode)
    && (value.calendarState !== 'added' || (value.addedAt !== null && value.addedFingerprint !== null && value.lastErrorCode === null))
}

function isValidDeviceMetaMap(value) {
  if (!isPlainObject(value)) return false
  return Object.entries(value).every(([reminderId, meta]) => isValidDeviceMetaItem(meta, reminderId))
}

function createLocalTreatmentReminderRepository(options = {}) {
  const storage = options.storage
  const now = typeof options.now === 'function' ? options.now : Date.now
  const randomText = typeof options.randomText === 'function'
    ? options.randomText
    : () => Math.random().toString(36).slice(2)

  function read(key, fallback, validator) {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage unavailable')
      const value = storage.get(key)
      if (value === undefined || value === null || value === '') return success(cloneValue(fallback))
      if (!validator(value)) throw new Error('Stored value is malformed')
      return success(cloneValue(value))
    } catch (error) {
      return failure('STORAGE_READ_FAILED', '暂时没能读取治疗提醒，请重新加载。')
    }
  }

  function write(key, value) {
    try {
      if (!storage || typeof storage.set !== 'function') throw new Error('Storage unavailable')
      const cloned = cloneValue(value)
      storage.set(key, cloned)
      return success(cloneValue(cloned))
    } catch (error) {
      return failure('STORAGE_WRITE_FAILED', '提醒没有保存成功，请再试一次。')
    }
  }

  function timestamp() {
    const value = now()
    return Number.isSafeInteger(value) && value >= 0 ? value : null
  }

  function requireConsent() {
    const result = read(CONSENT_KEY, null, isValidConsent)
    if (!result.ok) return result
    return isAcceptedConsent(result.data)
      ? result
      : failure('CONSENT_REQUIRED', '请先单独同意敏感信息处理说明。')
  }

  function readReminders() {
    return read(REMINDER_STORAGE_KEYS.business, [], isValidReminderArray)
  }

  function readSyncMeta() {
    return read(REMINDER_STORAGE_KEYS.syncMeta, {}, isValidSyncMeta)
  }

  function readDeviceMeta() {
    return read(REMINDER_STORAGE_KEYS.deviceMeta, {}, isValidDeviceMetaMap)
  }

  function localOnlyMeta(reminderId) {
    return { reminderId, syncState: 'local-only', lastSyncedAt: null }
  }

  function persistBusinessAndSync(reminders, syncMeta) {
    const businessWrite = write(REMINDER_STORAGE_KEYS.business, reminders)
    if (!businessWrite.ok) return businessWrite
    return write(REMINDER_STORAGE_KEYS.syncMeta, syncMeta)
  }

  function mutateReminder(reminderId, expectedRevision, mutation) {
    const consent = requireConsent()
    if (!consent.ok) return Promise.resolve(consent)
    const remindersResult = readReminders()
    if (!remindersResult.ok) return Promise.resolve(remindersResult)
    const index = remindersResult.data.findIndex((item) => item.reminderId === reminderId)
    if (index < 0) return Promise.resolve(failure('NOT_FOUND', '没有找到这条提醒。'))
    const existing = remindersResult.data[index]
    if (existing.revision !== expectedRevision) {
      return Promise.resolve(failure('REVISION_CONFLICT', '提醒已经发生变化，请重新打开后再修改。'))
    }
    const current = timestamp()
    if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
    const changed = mutation(existing, current)
    if (!changed.ok) return Promise.resolve(changed)
    const syncResult = readSyncMeta()
    if (!syncResult.ok) return Promise.resolve(syncResult)
    const nextReminders = remindersResult.data.slice()
    nextReminders[index] = changed.data
    const nextSync = { ...syncResult.data, [reminderId]: localOnlyMeta(reminderId) }
    const persisted = persistBusinessAndSync(nextReminders, nextSync)
    return Promise.resolve(persisted.ok ? success(cloneValue(changed.data)) : persisted)
  }

  return {
    createReminder(input) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const remindersResult = readReminders()
      if (!remindersResult.ok) return Promise.resolve(remindersResult)
      const syncResult = readSyncMeta()
      if (!syncResult.ok) return Promise.resolve(syncResult)
      const current = timestamp()
      if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))

      let reminderId = createReminderId(current, randomText())
      if (remindersResult.data.some((item) => item.reminderId === reminderId)) {
        reminderId = createReminderId(current, `${randomText()}_${remindersResult.data.length + 1}`)
      }
      const created = createTreatmentReminder(input, { now: current, reminderId })
      if (!created.ok) return Promise.resolve(created)
      const nextReminders = remindersResult.data.concat(created.data)
      const nextSync = { ...syncResult.data, [reminderId]: localOnlyMeta(reminderId) }
      const persisted = persistBusinessAndSync(nextReminders, nextSync)
      return Promise.resolve(persisted.ok ? success(cloneValue(created.data)) : persisted)
    },

    getReminder(reminderId, options = {}) {
      const result = readReminders()
      if (!result.ok) return Promise.resolve(result)
      const found = result.data.find((item) => item.reminderId === reminderId)
      if (!found || (found.deletedAt !== null && options.includeDeleted !== true)) {
        return Promise.resolve(failure('NOT_FOUND', '没有找到这条提醒。'))
      }
      return Promise.resolve(success(cloneValue(found)))
    },

    listReminders(options = {}) {
      const result = readReminders()
      if (!result.ok) return Promise.resolve(result)
      const filtered = result.data
        .filter((item) => options.includeDeleted === true || item.deletedAt === null)
        .filter((item) => options.includeInactive === true || item.status === 'active')
        .filter((item) => !options.fromDate || item.localDate >= options.fromDate)
        .filter((item) => !options.toDate || item.localDate <= options.toDate)
        .sort((left, right) => left.scheduledAt - right.scheduledAt || left.reminderId.localeCompare(right.reminderId))
      return Promise.resolve(success(cloneValue(filtered)))
    },

    updateReminder(reminderId, input, expectedRevision) {
      return mutateReminder(reminderId, expectedRevision, (existing, current) => (
        updateTreatmentReminder(existing, input, current)
      ))
    },

    cancelReminder(reminderId, expectedRevision) {
      return mutateReminder(reminderId, expectedRevision, (existing, current) => (
        cancelTreatmentReminder(existing, current)
      ))
    },

    completeReminder(reminderId, eventId, expectedRevision) {
      return mutateReminder(reminderId, expectedRevision, (existing, current) => (
        completeTreatmentReminder(existing, eventId, current)
      ))
    },

    getDeviceMeta(reminderId) {
      const result = readDeviceMeta()
      if (!result.ok) return Promise.resolve(result)
      const meta = result.data[reminderId]
      return Promise.resolve(meta
        ? success(cloneValue(meta))
        : failure('NOT_FOUND', '这条提醒还没有添加到手机日历。'))
    },

    saveDeviceMeta(reminderId, meta) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const remindersResult = readReminders()
      if (!remindersResult.ok) return Promise.resolve(remindersResult)
      if (!remindersResult.data.some((item) => item.reminderId === reminderId)) {
        return Promise.resolve(failure('NOT_FOUND', '没有找到这条提醒。'))
      }
      if (!isValidDeviceMetaItem(meta, reminderId)) {
        return Promise.resolve(failure('INVALID_DEVICE_META', '手机日历状态格式无效。'))
      }
      const deviceResult = readDeviceMeta()
      if (!deviceResult.ok) return Promise.resolve(deviceResult)
      const written = write(REMINDER_STORAGE_KEYS.deviceMeta, {
        ...deviceResult.data,
        [reminderId]: meta
      })
      return Promise.resolve(written.ok ? success(cloneValue(meta)) : written)
    },

    clearLocalReminderData() {
      if (!storage || typeof storage.remove !== 'function' || typeof storage.get !== 'function') {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '暂时没有清除成功，请再试一次。'))
      }
      let failed = false
      for (const key of Object.values(REMINDER_STORAGE_KEYS)) {
        try { storage.remove(key) } catch (error) { failed = true }
      }
      for (const key of Object.values(REMINDER_STORAGE_KEYS)) {
        try {
          const remaining = storage.get(key)
          if (remaining !== undefined && remaining !== null && remaining !== '') failed = true
        } catch (error) {
          failed = true
        }
      }
      return Promise.resolve(failed
        ? failure('STORAGE_WRITE_FAILED', '暂时没有清除成功，请再试一次。')
        : success(null))
    }
  }
}

module.exports = {
  REMINDER_STORAGE_KEYS,
  createLocalTreatmentReminderRepository
}
