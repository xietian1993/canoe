const {
  createSleepSession,
  normalizeWeightRecord,
  isStoredSleepSession,
  isStoredWeightRecord
} = require('../domain/wellness-record')
const isPossibleStoredLocalDateForTimestamp = require('../../../domain/stored-local-date')

const WELLNESS_STORAGE_KEYS = Object.freeze({
  sleepSessions: 'canoe:v1:wellness-sleep-sessions',
  weightRecords: 'canoe:v1:wellness-weight-records',
  preferences: 'canoe:v1:wellness-preferences'
})

const DEFAULT_PREFERENCES = Object.freeze({
  schemaVersion: 1,
  preferredWeightUnit: 'kg',
  sleepReminder: Object.freeze({
    enabled: false,
    time: '22:00',
    phoneCalendarFingerprint: null,
    phoneCalendarState: 'not-added'
  }),
  weightReminder: Object.freeze({
    enabled: false,
    time: '09:00',
    phoneCalendarFingerprint: null,
    phoneCalendarState: 'not-added'
  }),
  updatedAt: 0
})

const SESSION_ID_PATTERN = /^slp_[A-Za-z0-9_-]{8,80}$/
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const FINGERPRINT_PATTERN = /^fp_[a-z0-9]{6,64}$/
const PHONE_CALENDAR_STATES = new Set(['not-added', 'added', 'unknown'])

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function clone(value) {
  const encoded = JSON.stringify(value)
  if (typeof encoded !== 'string') throw new Error('Value is not JSON serializable')
  return JSON.parse(encoded)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function hasExactKeys(value, fields) {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value).sort()
  const expected = [...fields].sort()
  return keys.length === expected.length && keys.every((key, index) => key === expected[index])
}

function isTimestamp(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function isValidEnvelope(value, entryValidator, identityFor) {
  if (!hasExactKeys(value, ['schemaVersion', 'entries', 'updatedAt'])
    || value.schemaVersion !== 1
    || !Array.isArray(value.entries)
    || !isTimestamp(value.updatedAt)
    || !value.entries.every(entryValidator)
    || value.entries.some((entry) => entry.updatedAt > value.updatedAt)) return false
  const identities = value.entries.map(identityFor)
  return new Set(identities).size === identities.length
}

function isSleepStore(value) {
  if (!isValidEnvelope(value, isStoredSleepSession, (entry) => entry.sessionId)) return false
  return value.entries.every((entry, index) => value.entries.slice(index + 1).every((other) => (
    entry.sleepAt >= other.wakeAt || other.sleepAt >= entry.wakeAt
  )))
}

function isWeightStore(value) {
  return isValidEnvelope(value, isStoredWeightRecord, (entry) => entry.localDate)
    && value.entries.every((entry) => entry.recordId === `wgt_${entry.localDate.replaceAll('-', '')}`)
}

function isValidTime(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return false
  const [hour, minute] = value.split(':').map(Number)
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59
}

function isValidReminder(value) {
  if (!hasExactKeys(value, [
    'enabled', 'time', 'phoneCalendarFingerprint', 'phoneCalendarState'
  ])) return false
  const fingerprint = value.phoneCalendarFingerprint
  if (typeof value.enabled !== 'boolean'
    || !isValidTime(value.time)
    || !PHONE_CALENDAR_STATES.has(value.phoneCalendarState)
    || !(fingerprint === null || (typeof fingerprint === 'string' && FINGERPRINT_PATTERN.test(fingerprint)))) return false
  if (value.phoneCalendarState === 'added') return fingerprint !== null
  if (value.phoneCalendarState === 'not-added') return fingerprint === null
  return true
}

function isPreferences(value) {
  return hasExactKeys(value, [
    'schemaVersion', 'preferredWeightUnit', 'sleepReminder', 'weightReminder', 'updatedAt'
  ])
    && value.schemaVersion === 1
    && (value.preferredWeightUnit === 'kg' || value.preferredWeightUnit === 'jin')
    && isValidReminder(value.sleepReminder)
    && isValidReminder(value.weightReminder)
    && isTimestamp(value.updatedAt)
}

function sameSleepContent(left, right) {
  return left.sessionId === right.sessionId
    && left.sleepAt === right.sleepAt
    && left.wakeAt === right.wakeAt
    && left.wakeDate === right.wakeDate
}

function createLocalWellnessRepository(options = {}) {
  const storage = options.storage
  const now = typeof options.now === 'function' ? options.now : Date.now

  function readNow() {
    const value = now()
    if (!isTimestamp(value)) throw new Error('Clock returned an invalid timestamp')
    return value
  }

  function read(key, fallback, validator) {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage unavailable')
      const stored = storage.get(key)
      if (stored === undefined || stored === null || stored === '') return success(clone(fallback))
      if (!validator(stored)) throw new Error('Stored value is malformed')
      return success(clone(stored))
    } catch {
      return failure('STORAGE_READ_FAILED', '暂时没能读取本机健康记录，请重新加载。')
    }
  }

  function persist(key, value, validator) {
    try {
      if (!storage || typeof storage.set !== 'function' || typeof storage.get !== 'function') {
        throw new Error('Storage unavailable')
      }
      const intended = clone(value)
      if (!validator(intended)) throw new Error('Attempted to store malformed value')
      storage.set(key, intended)
      const stored = storage.get(key)
      if (!validator(stored) || JSON.stringify(stored) !== JSON.stringify(intended)) {
        throw new Error('Storage verification failed')
      }
      return success(clone(stored))
    } catch {
      return failure('STORAGE_WRITE_FAILED', '本机健康记录没有保存成功，请再试一次。')
    }
  }

  function readSleepStore() {
    return read(WELLNESS_STORAGE_KEYS.sleepSessions, { schemaVersion: 1, entries: [], updatedAt: 0 }, isSleepStore)
  }

  function readWeightStore() {
    return read(WELLNESS_STORAGE_KEYS.weightRecords, { schemaVersion: 1, entries: [], updatedAt: 0 }, isWeightStore)
  }

  function notFound(message) {
    return failure('NOT_FOUND', message)
  }

  return {
    async listSleepSessions() {
      const store = readSleepStore()
      return store.ok ? success(clone(store.data.entries)) : store
    },

    async getSleepSession(sessionId) {
      const store = readSleepStore()
      if (!store.ok) return store
      const session = store.data.entries.find((entry) => entry.sessionId === sessionId)
      return session ? success(clone(session)) : notFound('没有找到这段睡眠记录。')
    },

    async createSleepSession(input, createOptions = {}) {
      const store = readSleepStore()
      if (!store.ok) return store
      let timestamp
      try {
        timestamp = readNow()
      } catch {
        return failure('STORAGE_WRITE_FAILED', '本机健康记录没有保存成功，请再试一次。')
      }
      const normalized = createSleepSession(input, {
        sessionId: createOptions.sessionId,
        existingSessions: store.data.entries.filter((entry) => entry.sessionId !== createOptions.sessionId),
        now: () => timestamp
      })
      if (!normalized.ok) return normalized
      const existing = store.data.entries.find((entry) => entry.sessionId === createOptions.sessionId)
      if (existing) {
        return sameSleepContent(existing, normalized.data)
          ? success(clone(existing))
          : failure('OPERATION_CONFLICT', '这段睡眠记录与之前保存的内容不一致。')
      }
      const written = persist(WELLNESS_STORAGE_KEYS.sleepSessions, {
        schemaVersion: 1,
        entries: store.data.entries.concat(normalized.data),
        updatedAt: timestamp
      }, isSleepStore)
      return written.ok ? success(clone(normalized.data)) : written
    },

    async updateSleepSession(sessionId, input) {
      const store = readSleepStore()
      if (!store.ok) return store
      const index = store.data.entries.findIndex((entry) => entry.sessionId === sessionId)
      if (index < 0) return notFound('没有找到这段睡眠记录。')
      let timestamp
      try {
        timestamp = readNow()
      } catch {
        return failure('STORAGE_WRITE_FAILED', '本机健康记录没有保存成功，请再试一次。')
      }
      const normalized = createSleepSession(input, {
        sessionId,
        existingSessions: store.data.entries.filter((entry) => entry.sessionId !== sessionId),
        now: () => timestamp
      })
      if (!normalized.ok) return normalized
      const storedWakeDate = store.data.entries[index].wakeDate
      if (!isPossibleStoredLocalDateForTimestamp(storedWakeDate, normalized.data.wakeAt)) {
        return failure(
          'SLEEP_WAKE_DATE_CHANGE_NOT_ALLOWED',
          '已保存的睡眠不能改到另一个起床日期；如需改日期，请删除后按新日期新增。'
        )
      }
      const updated = {
        ...normalized.data,
        wakeDate: storedWakeDate,
        createdAt: store.data.entries[index].createdAt,
        updatedAt: timestamp
      }
      const entries = store.data.entries.slice()
      entries[index] = updated
      const written = persist(WELLNESS_STORAGE_KEYS.sleepSessions, {
        schemaVersion: 1, entries, updatedAt: timestamp
      }, isSleepStore)
      return written.ok ? success(clone(updated)) : written
    },

    async deleteSleepSession(sessionId) {
      const store = readSleepStore()
      if (!store.ok) return store
      if (typeof sessionId !== 'string' || !SESSION_ID_PATTERN.test(sessionId)
        || !store.data.entries.some((entry) => entry.sessionId === sessionId)) {
        return notFound('没有找到这段睡眠记录。')
      }
      let timestamp
      try {
        timestamp = readNow()
      } catch {
        return failure('STORAGE_WRITE_FAILED', '本机健康记录没有保存成功，请再试一次。')
      }
      const written = persist(WELLNESS_STORAGE_KEYS.sleepSessions, {
        schemaVersion: 1,
        entries: store.data.entries.filter((entry) => entry.sessionId !== sessionId),
        updatedAt: timestamp
      }, isSleepStore)
      return written.ok ? success(null) : written
    },

    async listWeightRecords() {
      const store = readWeightStore()
      return store.ok ? success(clone(store.data.entries)) : store
    },

    async getWeightRecord(localDate) {
      const store = readWeightStore()
      if (!store.ok) return store
      const record = store.data.entries.find((entry) => entry.localDate === localDate)
      return record ? success(clone(record)) : notFound('没有找到这天的体重记录。')
    },

    async upsertWeightRecord(input) {
      const store = readWeightStore()
      if (!store.ok) return store
      let timestamp
      try {
        timestamp = readNow()
      } catch {
        return failure('STORAGE_WRITE_FAILED', '本机健康记录没有保存成功，请再试一次。')
      }
      const localDate = isPlainObject(input) ? input.localDate : ''
      const recordId = LOCAL_DATE_PATTERN.test(localDate) ? `wgt_${localDate.replaceAll('-', '')}` : ''
      const normalized = normalizeWeightRecord(input, { recordId, now: () => timestamp })
      if (!normalized.ok) return normalized
      const index = store.data.entries.findIndex((entry) => entry.localDate === normalized.data.localDate)
      const record = index < 0
        ? normalized.data
        : { ...normalized.data, recordId: store.data.entries[index].recordId, createdAt: store.data.entries[index].createdAt }
      const entries = store.data.entries.slice()
      if (index < 0) entries.push(record)
      else entries[index] = record
      const written = persist(WELLNESS_STORAGE_KEYS.weightRecords, {
        schemaVersion: 1, entries, updatedAt: timestamp
      }, isWeightStore)
      return written.ok ? success(clone(record)) : written
    },

    async getPreferences() {
      return read(WELLNESS_STORAGE_KEYS.preferences, DEFAULT_PREFERENCES, isPreferences)
    },

    async savePreferences(input) {
      if (!hasExactKeys(input, ['preferredWeightUnit', 'sleepReminder', 'weightReminder'])) {
        return failure('INVALID_PREFERENCES', '提醒偏好格式无效。')
      }
      let timestamp
      try {
        timestamp = readNow()
      } catch {
        return failure('STORAGE_WRITE_FAILED', '本机健康偏好没有保存成功，请再试一次。')
      }
      const candidate = { schemaVersion: 1, ...input, updatedAt: timestamp }
      if (!isPreferences(candidate)) return failure('INVALID_PREFERENCES', '提醒偏好格式无效。')
      const current = read(WELLNESS_STORAGE_KEYS.preferences, DEFAULT_PREFERENCES, isPreferences)
      if (!current.ok) return current
      return persist(WELLNESS_STORAGE_KEYS.preferences, candidate, isPreferences)
    },

    async updatePreferredWeightUnit(unit) {
      if (unit !== 'kg' && unit !== 'jin') {
        return failure('INVALID_PREFERENCES', '体重单位偏好无效。')
      }
      let timestamp
      try {
        timestamp = readNow()
      } catch {
        return failure('STORAGE_WRITE_FAILED', '本机健康偏好没有保存成功，请再试一次。')
      }
      const current = read(WELLNESS_STORAGE_KEYS.preferences, DEFAULT_PREFERENCES, isPreferences)
      if (!current.ok) return current
      return persist(WELLNESS_STORAGE_KEYS.preferences, {
        ...current.data,
        preferredWeightUnit: unit,
        updatedAt: timestamp
      }, isPreferences)
    },

    async clearLocalWellnessData() {
      let failed = false
      if (!storage || typeof storage.remove !== 'function' || typeof storage.get !== 'function') {
        return failure('STORAGE_WRITE_FAILED', '未能确认全部本机健康记录已清除，请再试一次。')
      }
      for (const key of Object.values(WELLNESS_STORAGE_KEYS)) {
        try {
          storage.remove(key)
        } catch {
          failed = true
        }
      }
      for (const key of Object.values(WELLNESS_STORAGE_KEYS)) {
        try {
          const remaining = storage.get(key)
          if (remaining !== undefined && remaining !== null && remaining !== '') failed = true
        } catch {
          failed = true
        }
      }
      return failed
        ? failure('STORAGE_WRITE_FAILED', '未能确认全部本机健康记录已清除，请再试一次。')
        : success(null)
    }
  }
}

module.exports = {
  DEFAULT_PREFERENCES,
  WELLNESS_STORAGE_KEYS,
  createLocalWellnessRepository,
  isPreferences,
  isSleepStore,
  isWeightStore
}
