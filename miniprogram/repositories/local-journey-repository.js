const { STAGES } = require('../domain/stages')
const { validateJourneyRecord } = require('../domain/journey-record')
const { isAcceptedConsent, isSupportedConsentInput, isValidConsent } = require('../domain/consent')
const { CLEAR_LOCAL_ERROR } = require('../services/local-data-clear')
const { MOODS, createCustomMood, isValidCustomMood, normalizeCustomMoodLabel } = require('../domain/moods')
const { selectFeeling } = require('../domain/companion-state')
const { isValidStoredSupportGroupMembership, validateSupportGroupMembership } = require('../domain/support-group')

const MAX_CUSTOM_MOODS = 24

const STORAGE_KEYS = Object.freeze({
  profile: 'canoe:v1:profile',
  consent: 'canoe:v1:consent',
  journeyRecords: 'canoe:v1:journey-records',
  customMoods: 'canoe:v1:custom-moods',
  companionFeeling: 'canoe:v1:companion-feeling',
  supportGroupMembership: 'canoe:v1:support-group-membership',
  healthEvents: 'canoe:v2:health-events',
  healthEventSyncMeta: 'canoe:v2:health-event-sync-meta',
  journeyMigration: 'canoe:v2:journey-migration',
  treatmentCatalogRecent: 'canoe:v2:treatment-catalog-recent',
  healthEventsV3: 'canoe:v3:health-events',
  healthEventSyncMetaV3: 'canoe:v3:health-event-sync-meta',
  journeyMigrationV3: 'canoe:v3:journey-migration',
  treatmentCatalogRecentV3: 'canoe:v3:treatment-catalog-recent',
  healthEventSchemaMigrationV3: 'canoe:v3:health-event-migration',
  onboardingGuidance: 'canoe:v2:onboarding-guidance',
  treatmentReminders: 'canoe:v1:treatment-reminders',
  treatmentReminderSyncMeta: 'canoe:v1:treatment-reminder-sync-meta',
  treatmentReminderDeviceMeta: 'canoe:device:treatment-reminder-calendar-meta',
  petProfile: 'canoe:v1:pet-profile',
  petProgress: 'canoe:v1:pet-progress',
  petDialogueHistory: 'canoe:v1:pet-dialogue-history',
  petReplySequence: 'canoe:v1:pet-reply-sequence',
  treatmentPlans: 'canoe:v1:treatment-plans',
  treatmentOccurrences: 'canoe:v1:treatment-occurrences',
  treatmentCelebrations: 'canoe:v1:treatment-celebrations',
  treatmentPlanRecovery: 'canoe:v1:treatment-plan-recovery',
  treatmentPlanEntryQueue: 'canoe:v1:treatment-plan-entry-queue'
})

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isValidStageId(stageId) {
  return STAGES.some((stage) => stage.id === stageId)
}

function cloneValue(value) {
  const serialized = JSON.stringify(value)
  if (typeof serialized !== 'string') {
    throw new Error('Value is not JSON serializable')
  }
  return JSON.parse(serialized)
}

function isValidStoredRecord(record) {
  const recordValidation = validateJourneyRecord(record)
  return isPlainObject(record)
    && recordValidation.ok
    && record.visibility === 'private'
    && Number.isSafeInteger(record.createdAt)
    && record.createdAt >= 0
    && typeof record.id === 'string'
    && (record.operationId === undefined || (typeof record.operationId === 'string' && /^op_[A-Za-z0-9_-]{16,64}$/.test(record.operationId)))
    && new RegExp(`^${record.createdAt}-[1-9]\\d*$`).test(record.id)
}

function isValidCompanionFeeling(value) {
  return isPlainObject(value)
    && selectFeeling(value.feelingId).ok
    && Number.isSafeInteger(value.updatedAt)
    && value.updatedAt >= 0
}

function isValidOnboardingGuidance(value) {
  return isPlainObject(value)
    && value.schemaVersion === 1
    && (value.status === 'completed' || value.status === 'skipped')
    && Number.isSafeInteger(value.updatedAt)
    && value.updatedAt >= 0
}

function sameRecordPayload(record, input) {
  return record.stageId === input.stageId
    && record.moodId === input.moodId
    && record.moodLabel === input.moodLabel
    && record.note === input.note
    && record.visibility === input.visibility
}

/**
 * @param {{storage: {get: Function, set: Function, remove: Function}, now?: () => number}} options
 */
function createLocalJourneyRepository(options) {
  const storage = options && options.storage
  const now = options && typeof options.now === 'function' ? options.now : Date.now

  function read(key, fallback, isValid) {
    try {
      if (!storage || typeof storage.get !== 'function') {
        throw new Error('Storage adapter is unavailable')
      }
      const value = storage.get(key)
      if (value === undefined || value === null || value === '') {
        return success(cloneValue(fallback))
      }
      if (!isValid(value)) {
        throw new Error('Stored value is malformed')
      }
      return success(cloneValue(value))
    } catch (storageError) {
      return failure('STORAGE_READ_FAILED', '暂时没能读取记录，请重新加载。')
    }
  }

  function write(key, value) {
    try {
      if (!storage || typeof storage.set !== 'function') {
        throw new Error('Storage adapter is unavailable')
      }
      const storedValue = cloneValue(value)
      storage.set(key, storedValue)
      return success(cloneValue(storedValue))
    } catch (storageError) {
      return failure('STORAGE_WRITE_FAILED', '没有保存成功，请再试一次。')
    }
  }

  function readConsent() {
    return read(STORAGE_KEYS.consent, null, isValidConsent)
  }

  function readProfile() {
    return read(STORAGE_KEYS.profile, { stageId: null }, (value) => (
      isPlainObject(value)
      && (value.stageId === null || isValidStageId(value.stageId))
    ))
  }

  function readRecords() {
    return read(STORAGE_KEYS.journeyRecords, [], (value) => (
      Array.isArray(value) && value.every(isValidStoredRecord)
    ))
  }

  function readCustomMoods() {
    return read(STORAGE_KEYS.customMoods, [], (value) => {
      if (!Array.isArray(value) || value.length > MAX_CUSTOM_MOODS || !value.every(isValidCustomMood)) return false
      const ids = new Set(value.map((mood) => mood.id))
      const labels = new Set(value.map((mood) => mood.label))
      return ids.size === value.length && labels.size === value.length
    })
  }

  function readCompanionFeeling() {
    return read(STORAGE_KEYS.companionFeeling, null, (value) => value === null || isValidCompanionFeeling(value))
  }

  function readSupportGroupMembership() {
    return read(STORAGE_KEYS.supportGroupMembership, null, (value) => value === null || isValidStoredSupportGroupMembership(value))
  }

  function readOnboardingGuidance() {
    return read(
      STORAGE_KEYS.onboardingGuidance,
      { schemaVersion: 1, status: 'pending', updatedAt: null },
      isValidOnboardingGuidance
    )
  }

  function currentTimestamp() {
    const timestamp = now()
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
      throw new Error('Clock returned an invalid timestamp')
    }
    return timestamp
  }

  function hasAcceptedConsent() {
    const consentResult = readConsent()
    if (!consentResult.ok) {
      return consentResult
    }
    if (!isAcceptedConsent(consentResult.data)) {
      return failure('CONSENT_REQUIRED', '请先单独同意敏感信息处理说明。')
    }
    return success(consentResult.data)
  }

  return {
    supportGroupMode: 'local',

    getProfile() {
      const profileResult = readProfile()
      if (!profileResult.ok) {
        return Promise.resolve(profileResult)
      }
      const consentResult = readConsent()
      if (!consentResult.ok) {
        return Promise.resolve(consentResult)
      }
      return Promise.resolve(success({
        stageId: profileResult.data.stageId,
        consent: consentResult.data
      }))
    },

    saveConsent(consent) {
      if (!isSupportedConsentInput(consent)) {
        return Promise.resolve(failure('INVALID_CONSENT', '请确认隐私同意信息。'))
      }
      try {
        return Promise.resolve(write(STORAGE_KEYS.consent, {
          accepted: consent.accepted,
          version: consent.version,
          updatedAt: currentTimestamp()
        }))
      } catch (storageError) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '没有保存成功，请再试一次。'))
      }
    },

    saveStage(stageId) {
      const consentResult = hasAcceptedConsent()
      if (!consentResult.ok) {
        return Promise.resolve(consentResult)
      }
      if (!isValidStageId(stageId)) {
        return Promise.resolve(failure('INVALID_STAGE', '请选择有效的当前阶段。'))
      }
      return Promise.resolve(write(STORAGE_KEYS.profile, { stageId }))
    },

    listJourneyRecords() {
      return Promise.resolve(readRecords())
    },

    listCustomMoods() {
      return Promise.resolve(readCustomMoods())
    },

    saveCustomMood(label) {
      const consentResult = hasAcceptedConsent()
      if (!consentResult.ok) return Promise.resolve(consentResult)
      const normalized = normalizeCustomMoodLabel(label)
      if (!normalized.ok) return Promise.resolve(normalized)

      const canonical = MOODS.find((mood) => mood.label === normalized.data)
      if (canonical) return Promise.resolve(success(cloneValue(canonical)))

      const moodsResult = readCustomMoods()
      if (!moodsResult.ok) return Promise.resolve(moodsResult)
      const existing = moodsResult.data.find((mood) => mood.label === normalized.data)
      if (existing) return Promise.resolve(success(cloneValue(existing)))
      if (moodsResult.data.length >= MAX_CUSTOM_MOODS) {
        return Promise.resolve(failure('CUSTOM_MOOD_LIMIT', '已经保存了很多自定义感受，可以先继续使用已有标签。'))
      }

      const mood = createCustomMood(normalized.data)
      const writeResult = write(STORAGE_KEYS.customMoods, moodsResult.data.concat(mood))
      return Promise.resolve(writeResult.ok ? success(cloneValue(mood)) : writeResult)
    },

    getCompanionFeeling() {
      return Promise.resolve(readCompanionFeeling())
    },

    getOnboardingGuidance() {
      return Promise.resolve(readOnboardingGuidance())
    },

    saveOnboardingGuidance(status) {
      if (status !== 'completed' && status !== 'skipped') {
        return Promise.resolve(failure('INVALID_GUIDANCE_STATUS', '请使用有效的操作引导状态。'))
      }
      try {
        return Promise.resolve(write(STORAGE_KEYS.onboardingGuidance, {
          schemaVersion: 1,
          status,
          updatedAt: currentTimestamp()
        }))
      } catch (storageError) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '没有保存成功，请再试一次。'))
      }
    },

    saveCompanionFeeling(feelingId) {
      const consentResult = hasAcceptedConsent()
      if (!consentResult.ok) return Promise.resolve(consentResult)
      if (!selectFeeling(feelingId).ok) {
        return Promise.resolve(failure('INVALID_FEELING', '请选择一种现在的感受。'))
      }
      try {
        return Promise.resolve(write(STORAGE_KEYS.companionFeeling, {
          feelingId,
          updatedAt: currentTimestamp()
        }))
      } catch (storageError) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '没有保存成功，请再试一次。'))
      }
    },

    getSupportGroupMembership() {
      return Promise.resolve(readSupportGroupMembership())
    },

    listSupportGroupMembers() {
      return Promise.resolve(success({ sameHospital: [], sameCity: [], sameStage: [] }))
    },

    saveSupportGroupMembership(input) {
      const consentResult = hasAcceptedConsent()
      if (!consentResult.ok) return Promise.resolve(consentResult)
      const validation = validateSupportGroupMembership(input)
      if (!validation.ok) return Promise.resolve(validation)
      try {
        return Promise.resolve(write(STORAGE_KEYS.supportGroupMembership, Object.assign({
          joinedAt: currentTimestamp()
        }, validation.data)))
      } catch (storageError) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '没有保存成功，请再试一次。'))
      }
    },

    leaveSupportGroupMembership() {
      try {
        if (!storage || typeof storage.remove !== 'function' || typeof storage.get !== 'function') {
          throw new Error('Storage adapter is unavailable')
        }
        storage.remove(STORAGE_KEYS.supportGroupMembership)
        const remaining = storage.get(STORAGE_KEYS.supportGroupMembership)
        return Promise.resolve(remaining === undefined || remaining === null || remaining === ''
          ? success(null)
          : failure('STORAGE_WRITE_FAILED', '暂时没有退出成功，请再试一次。'))
      } catch (storageError) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '暂时没有退出成功，请再试一次。'))
      }
    },

    addJourneyRecord(input) {
      const consentResult = hasAcceptedConsent()
      if (!consentResult.ok) {
        return Promise.resolve(consentResult)
      }
      const validation = validateJourneyRecord(input)
      if (!validation.ok) {
        return Promise.resolve(validation)
      }
      const recordsResult = readRecords()
      if (!recordsResult.ok) {
        return Promise.resolve(recordsResult)
      }
      if (validation.data.operationId) {
        const existing = recordsResult.data.find((record) => record.operationId === validation.data.operationId)
        if (existing) {
          return Promise.resolve(sameRecordPayload(existing, validation.data)
            ? success(cloneValue(existing))
            : failure('OPERATION_CONFLICT', '这次记录与之前的保存内容不一致，请重新保存。'))
        }
      }
      try {
        const createdAt = currentTimestamp()
        const record = Object.assign({
          id: `${createdAt}-${recordsResult.data.length + 1}`,
          createdAt
        }, validation.data)
        const nextRecords = recordsResult.data.concat(record)
        const writeResult = write(STORAGE_KEYS.journeyRecords, nextRecords)
        return Promise.resolve(writeResult.ok ? success(cloneValue(record)) : writeResult)
      } catch (storageError) {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '没有保存成功，请再试一次。'))
      }
    },

    clearLocalDemoData() {
      const keys = Object.values(STORAGE_KEYS)
      let failed = false
      if (!storage || typeof storage.remove !== 'function' || typeof storage.get !== 'function') {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', CLEAR_LOCAL_ERROR))
      }
      for (const key of keys) {
        try {
          storage.remove(key)
        } catch (storageError) {
          failed = true
        }
      }
      for (const key of keys) {
        try {
          const value = storage.get(key)
          if (value !== undefined && value !== null && value !== '') failed = true
        } catch (storageError) {
          failed = true
        }
      }
      return Promise.resolve(failed
        ? failure('STORAGE_WRITE_FAILED', CLEAR_LOCAL_ERROR)
        : success(null))
    }
  }
}

module.exports = { CLEAR_LOCAL_ERROR, STORAGE_KEYS, createLocalJourneyRepository }
