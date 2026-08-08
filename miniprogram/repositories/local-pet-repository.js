const {
  DEFAULT_PET_NICKNAME,
  derivePetRewards,
  normalizePetNickname
} = require('../domain/pet-companion')
const {
  PACKED_REPLY_PREFIX,
  unpackReplyHistoryEntry
} = require('../domain/pet-reply-history')

const PET_STORAGE_KEYS = Object.freeze({
  profile: 'canoe:v1:pet-profile',
  progress: 'canoe:v1:pet-progress',
  dialogueHistory: 'canoe:v1:pet-dialogue-history',
  replySequence: 'canoe:v1:pet-reply-sequence'
})

const EVENT_ID_PATTERN = /^evt_[A-Za-z0-9_-]{16,80}$/
const TASK_ID_PATTERN = /^(?:rmd_[A-Za-z0-9_-]{16,80}|toc_[A-Za-z0-9_-]{8,160})$/
const REPLY_ID_PATTERN = /^[A-Za-z0-9_-]{1,240}$/
const REPLY_SEQUENCE_SCENE_ID_PATTERN = /^[a-z][a-z0-9-]{0,63}$/
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const EVENT_TYPES = new Set(['medication', 'examination', 'treatment', 'surgery', 'emotion'])
const HISTORY_LIMIT = 20
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function hasExactKeys(value, expectedKeys) {
  if (!isPlainObject(value)) return false
  const actual = Object.keys(value).sort()
  const expected = expectedKeys.slice().sort()
  return actual.length === expected.length && actual.every((key, index) => key === expected[index])
}

function isTimestamp(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function compactDialogueEntries(entries, replyId, timestamp) {
  const atomicById = new Map()
  const opaque = []
  for (const entry of entries.concat({ replyId, shownAt: timestamp })) {
    for (const atom of unpackReplyHistoryEntry(entry)) {
      if (timestamp < atom.shownAt || timestamp - atom.shownAt >= SEVEN_DAYS_MS) continue
      if (/^[A-Za-z0-9-]+$/.test(atom.replyId)) {
        atomicById.set(atom.replyId, Math.max(atomicById.get(atom.replyId) || 0, atom.shownAt))
      } else {
        opaque.push({ replyId: atom.replyId, shownAt: atom.shownAt })
      }
    }
  }

  const atoms = Array.from(atomicById, ([id, shownAt]) => ({ id, shownAt }))
    .sort((left, right) => left.shownAt - right.shownAt || left.id.localeCompare(right.id))
  const packed = []
  let tokens = []
  let packedShownAt = 0
  const flush = () => {
    if (!tokens.length) return
    packed.push({ replyId: `${PACKED_REPLY_PREFIX}${tokens.join('_')}`, shownAt: packedShownAt })
    tokens = []
    packedShownAt = 0
  }
  for (const item of atoms) {
    const token = `${item.shownAt.toString(36)}-${item.id}`
    const candidate = `${PACKED_REPLY_PREFIX}${tokens.concat(token).join('_')}`
    if (candidate.length > 240) flush()
    if (`${PACKED_REPLY_PREFIX}${token}`.length > 240) {
      opaque.push({ replyId: item.id, shownAt: item.shownAt })
    } else {
      tokens.push(token)
      packedShownAt = Math.max(packedShownAt, item.shownAt)
    }
  }
  flush()
  return opaque.concat(packed)
    .sort((left, right) => left.shownAt - right.shownAt || left.replyId.localeCompare(right.replyId))
    .slice(-HISTORY_LIMIT)
}

function isValidProfile(value) {
  return hasExactKeys(value, ['schemaVersion', 'nickname', 'reducedMotion', 'createdAt', 'updatedAt'])
    && value.schemaVersion === 1
    && normalizePetNickname(value.nickname).ok
    && typeof value.reducedMotion === 'boolean'
    && isTimestamp(value.createdAt)
    && isTimestamp(value.updatedAt)
    && value.updatedAt >= value.createdAt
}

function isValidProgress(value) {
  if (!hasExactKeys(value, ['schemaVersion', 'processedEventIds', 'createdAt', 'updatedAt'])) return false
  if (value.schemaVersion !== 1 || !Array.isArray(value.processedEventIds)) return false
  if (!value.processedEventIds.every((eventId) => EVENT_ID_PATTERN.test(eventId))) return false
  if (new Set(value.processedEventIds).size !== value.processedEventIds.length) return false
  return isTimestamp(value.createdAt) && isTimestamp(value.updatedAt) && value.updatedAt >= value.createdAt
}

function isValidDialogueHistory(value) {
  if (!hasExactKeys(value, ['schemaVersion', 'entries', 'snoozedReminders', 'updatedAt'])) return false
  if (value.schemaVersion !== 1 || !isTimestamp(value.updatedAt)) return false
  if (!Array.isArray(value.entries) || value.entries.length > HISTORY_LIMIT) return false
  if (!value.entries.every((entry) => (
    hasExactKeys(entry, ['replyId', 'shownAt'])
    && REPLY_ID_PATTERN.test(entry.replyId)
    && isTimestamp(entry.shownAt)
  ))) return false
  if (!Array.isArray(value.snoozedReminders)) return false
  if (!value.snoozedReminders.every((entry) => (
    hasExactKeys(entry, ['reminderId', 'untilDate'])
    && TASK_ID_PATTERN.test(entry.reminderId)
    && LOCAL_DATE_PATTERN.test(entry.untilDate)
  ))) return false
  return new Set(value.snoozedReminders.map((entry) => entry.reminderId)).size === value.snoozedReminders.length
}

function isValidPetReplySequence(value) {
  if (!hasExactKeys(value, ['schemaVersion', 'scenes', 'createdAt', 'updatedAt'])) return false
  if (value.schemaVersion !== 1 || !isPlainObject(value.scenes)) return false
  if (!isTimestamp(value.createdAt) || !isTimestamp(value.updatedAt) || value.updatedAt < value.createdAt) return false
  return Object.entries(value.scenes).every(([sceneId, scene]) => (
    REPLY_SEQUENCE_SCENE_ID_PATTERN.test(sceneId)
    && hasExactKeys(scene, ['cursor', 'lastFragmentId', 'updatedAt'])
    && Number.isSafeInteger(scene.cursor)
    && scene.cursor >= 0
    && (scene.lastFragmentId === null || (typeof scene.lastFragmentId === 'string' && REPLY_ID_PATTERN.test(scene.lastFragmentId)))
    && isTimestamp(scene.updatedAt)
    && scene.updatedAt >= value.createdAt
    && scene.updatedAt <= value.updatedAt
  ))
}

function createLocalPetRepository(options = {}) {
  const storage = options.storage
  const now = typeof options.now === 'function' ? options.now : Date.now

  function currentTimestamp() {
    const timestamp = now()
    if (!isTimestamp(timestamp)) throw new Error('Clock returned an invalid timestamp')
    return timestamp
  }

  function defaultProfile(timestamp) {
    return {
      schemaVersion: 1,
      nickname: DEFAULT_PET_NICKNAME,
      reducedMotion: false,
      createdAt: timestamp,
      updatedAt: timestamp
    }
  }

  function defaultProgress(timestamp) {
    return {
      schemaVersion: 1,
      processedEventIds: [],
      createdAt: timestamp,
      updatedAt: timestamp
    }
  }

  function defaultDialogueHistory(timestamp) {
    return {
      schemaVersion: 1,
      entries: [],
      snoozedReminders: [],
      updatedAt: timestamp
    }
  }

  function defaultPetReplySequence(timestamp) {
    return {
      schemaVersion: 1,
      scenes: {},
      createdAt: timestamp,
      updatedAt: timestamp
    }
  }

  function emptySceneReplySequence() {
    return {
      cursor: 0,
      lastFragmentId: null
    }
  }

  function read(key, createFallback, validate) {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage adapter unavailable')
      const value = storage.get(key)
      if (value === undefined || value === null || value === '') return success(createFallback(currentTimestamp()))
      if (!validate(value)) throw new Error('Malformed stored value')
      return success(clone(value))
    } catch (error) {
      return failure('STORAGE_READ_FAILED', '暂时没能读取宠物资料，请重新加载。')
    }
  }

  function write(key, value) {
    try {
      if (!storage || typeof storage.set !== 'function') throw new Error('Storage adapter unavailable')
      const safeValue = clone(value)
      storage.set(key, safeValue)
      return success(clone(safeValue))
    } catch (error) {
      return failure('STORAGE_WRITE_FAILED', '宠物资料没有保存成功，请稍后再试。')
    }
  }

  function readProfile() {
    return read(PET_STORAGE_KEYS.profile, defaultProfile, isValidProfile)
  }

  function readProgress() {
    return read(PET_STORAGE_KEYS.progress, defaultProgress, isValidProgress)
  }

  function readDialogueHistory() {
    return read(PET_STORAGE_KEYS.dialogueHistory, defaultDialogueHistory, isValidDialogueHistory)
  }

  function readPetReplySequence() {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage adapter unavailable')
      const value = storage.get(PET_STORAGE_KEYS.replySequence)
      if (value === undefined || value === null || value === '') {
        return success(defaultPetReplySequence(currentTimestamp()))
      }
      return success(isValidPetReplySequence(value)
        ? clone(value)
        : defaultPetReplySequence(currentTimestamp()))
    } catch (error) {
      return failure('STORAGE_READ_FAILED', '暂时没能读取宠物资料，请重新加载。')
    }
  }

  function isValidReplySequenceInput(sceneId, fragmentId) {
    return typeof sceneId === 'string'
      && REPLY_SEQUENCE_SCENE_ID_PATTERN.test(sceneId)
      && typeof fragmentId === 'string'
      && REPLY_ID_PATTERN.test(fragmentId)
  }

  function progressView(progress, addedCount) {
    return {
      processedEventIds: progress.processedEventIds.slice(),
      recordCount: progress.processedEventIds.length,
      added: addedCount > 0,
      addedCount,
      rewards: derivePetRewards(progress.processedEventIds.length)
    }
  }

  return {
    getProfile() {
      return Promise.resolve(readProfile())
    },

    saveProfile(input) {
      const nickname = normalizePetNickname(input && input.nickname)
      if (!nickname.ok || !input || typeof input.reducedMotion !== 'boolean') {
        return Promise.resolve(failure('INVALID_PET_PROFILE', '请输入 1–8 个字符的宠物名字。'))
      }
      const existing = readProfile()
      if (!existing.ok) return Promise.resolve(existing)
      try {
        const timestamp = currentTimestamp()
        return Promise.resolve(write(PET_STORAGE_KEYS.profile, {
          schemaVersion: 1,
          nickname: nickname.data,
          reducedMotion: input.reducedMotion,
          createdAt: existing.data.createdAt,
          updatedAt: timestamp
        }))
      } catch (error) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '宠物资料没有保存成功，请稍后再试。'))
      }
    },

    getProgress() {
      return Promise.resolve(readProgress())
    },

    registerPetRecord(eventId) {
      if (typeof eventId !== 'string' || !EVENT_ID_PATTERN.test(eventId)) {
        return Promise.resolve(failure('INVALID_EVENT_ID', '这条健康记录暂时无法计入成长。'))
      }
      const current = readProgress()
      if (!current.ok) return Promise.resolve(current)
      if (current.data.processedEventIds.includes(eventId)) {
        return Promise.resolve(success(progressView(current.data, 0)))
      }
      try {
        const next = {
          ...current.data,
          processedEventIds: current.data.processedEventIds.concat(eventId),
          updatedAt: currentTimestamp()
        }
        const saved = write(PET_STORAGE_KEYS.progress, next)
        return Promise.resolve(saved.ok ? success(progressView(saved.data, 1)) : saved)
      } catch (error) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '宠物成长暂时没有保存，下次会自动补齐。'))
      }
    },

    syncPetProgress(healthEvents) {
      const current = readProgress()
      if (!current.ok) return Promise.resolve(current)
      const incoming = Array.isArray(healthEvents)
        ? healthEvents
          .filter((event) => isPlainObject(event) && EVENT_ID_PATTERN.test(event.eventId) && EVENT_TYPES.has(event.eventType))
          .map((event) => event.eventId)
        : []
      const nextIds = current.data.processedEventIds.slice()
      for (const eventId of incoming) {
        if (!nextIds.includes(eventId)) nextIds.push(eventId)
      }
      if (nextIds.length === current.data.processedEventIds.length) {
        return Promise.resolve(success(progressView(current.data, 0)))
      }
      try {
        const next = {
          ...current.data,
          processedEventIds: nextIds,
          updatedAt: currentTimestamp()
        }
        const saved = write(PET_STORAGE_KEYS.progress, next)
        return Promise.resolve(saved.ok ? success(progressView(saved.data, nextIds.length - current.data.processedEventIds.length)) : saved)
      } catch (error) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '宠物成长暂时没有保存，下次会自动补齐。'))
      }
    },

    getDialogueHistory() {
      return Promise.resolve(readDialogueHistory())
    },

    getPetReplySequence(sceneId) {
      if (typeof sceneId !== 'string' || !REPLY_SEQUENCE_SCENE_ID_PATTERN.test(sceneId)) {
        return Promise.resolve(failure('INVALID_PET_REPLY_SEQUENCE', '这次陪伴回应暂时无法继续排序。'))
      }
      const current = readPetReplySequence()
      if (!current.ok) return Promise.resolve(current)
      const scene = Object.hasOwn(current.data.scenes, sceneId)
        ? current.data.scenes[sceneId]
        : null
      return Promise.resolve(success(scene
        ? clone({ cursor: scene.cursor, lastFragmentId: scene.lastFragmentId })
        : emptySceneReplySequence()))
    },

    advancePetReplySequence(sceneId, fragmentId) {
      if (!isValidReplySequenceInput(sceneId, fragmentId)) {
        return Promise.resolve(failure('INVALID_PET_REPLY_SEQUENCE', '这次陪伴回应暂时无法继续排序。'))
      }
      const current = readPetReplySequence()
      if (!current.ok) return Promise.resolve(current)
      const existing = Object.hasOwn(current.data.scenes, sceneId)
        ? current.data.scenes[sceneId]
        : emptySceneReplySequence()
      if (existing.cursor >= Number.MAX_SAFE_INTEGER) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '这次陪伴回应暂时无法继续排序。'))
      }
      try {
        const timestamp = currentTimestamp()
        const next = {
          ...current.data,
          scenes: {
            ...current.data.scenes,
            [sceneId]: {
              cursor: existing.cursor + 1,
              lastFragmentId: fragmentId,
              updatedAt: timestamp
            }
          },
          updatedAt: timestamp
        }
        const saved = write(PET_STORAGE_KEYS.replySequence, next)
        return Promise.resolve(saved.ok
          ? success(clone({ cursor: saved.data.scenes[sceneId].cursor, lastFragmentId: saved.data.scenes[sceneId].lastFragmentId }))
          : saved)
      } catch (error) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '这次陪伴回应暂时无法继续排序。'))
      }
    },

    recordReply(replyId) {
      if (typeof replyId !== 'string' || !REPLY_ID_PATTERN.test(replyId)) {
        return Promise.resolve(failure('INVALID_REPLY_ID', '这次陪伴回应暂时无法记录。'))
      }
      const current = readDialogueHistory()
      if (!current.ok) return Promise.resolve(current)
      try {
        const timestamp = currentTimestamp()
        const next = {
          ...current.data,
          entries: compactDialogueEntries(current.data.entries, replyId, timestamp),
          updatedAt: timestamp
        }
        return Promise.resolve(write(PET_STORAGE_KEYS.dialogueHistory, next))
      } catch (error) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '这次陪伴回应暂时无法记录。'))
      }
    },

    snoozeReminder(reminderId, untilDate) {
      if (typeof reminderId !== 'string' || !TASK_ID_PATTERN.test(reminderId)
        || typeof untilDate !== 'string' || !LOCAL_DATE_PATTERN.test(untilDate)) {
        return Promise.resolve(failure('INVALID_SNOOZE', '暂时无法隐藏这项安排。'))
      }
      const current = readDialogueHistory()
      if (!current.ok) return Promise.resolve(current)
      try {
        const timestamp = currentTimestamp()
        const others = current.data.snoozedReminders.filter((item) => item.reminderId !== reminderId)
        const next = {
          ...current.data,
          snoozedReminders: others.concat({ reminderId, untilDate }),
          updatedAt: timestamp
        }
        return Promise.resolve(write(PET_STORAGE_KEYS.dialogueHistory, next))
      } catch (error) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '暂时无法隐藏这项安排。'))
      }
    },

    async clearLocalPetData() {
      let failed = false
      for (const key of Object.values(PET_STORAGE_KEYS)) {
        try {
          if (!storage || typeof storage.remove !== 'function') throw new Error('Storage adapter unavailable')
          storage.remove(key)
        } catch (error) {
          failed = true
        }
      }
      for (const key of Object.values(PET_STORAGE_KEYS)) {
        try {
          if (!storage || typeof storage.get !== 'function') {
            failed = true
            continue
          }
          const remaining = storage.get(key)
          if (remaining !== undefined && remaining !== null && remaining !== '') failed = true
        } catch (error) {
          failed = true
        }
      }
      return failed
        ? failure('STORAGE_WRITE_FAILED', '未能确认全部宠物资料已清除，可以再试一次。')
        : success(null)
    }
  }
}

module.exports = {
  PET_STORAGE_KEYS,
  createLocalPetRepository,
  isValidDialogueHistory,
  isValidPetReplySequence,
  isValidProfile,
  isValidProgress
}
