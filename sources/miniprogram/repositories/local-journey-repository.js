const { STAGES } = require('../domain/stages')
const { isAcceptedConsent } = require('../domain/consent')
const {
  DEFAULT_EXPERIENCE_MODE,
  normalizeExperienceMode
} = require('../domain/breast-awareness')
const {
  CLEAR_LOCAL_ERROR,
  STORAGE_KEYS,
  createLocalJourneyRepository: createBaseLocalJourneyRepository
} = require('./local-journey-repository-base')
const { runExperienceModeTransaction } = require('./experience-mode-transaction')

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

function isValidStageId(stageId) {
  return STAGES.some((stage) => stage.id === stageId)
}

function isValidStoredMode(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) &&
    value.schemaVersion === 1 && normalizeExperienceMode(value.mode).ok &&
    Number.isSafeInteger(value.createdAt) && value.createdAt >= 0 &&
    Number.isSafeInteger(value.updatedAt) && value.updatedAt >= value.createdAt
}

function createLocalJourneyRepository(options) {
  const storage = options && options.storage
  const now = options && typeof options.now === 'function' ? options.now : Date.now
  const repository = createBaseLocalJourneyRepository(options)

  function readMode() {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage adapter is unavailable')
      const value = storage.get(STORAGE_KEYS.experienceMode)
      if (value === undefined || value === null || value === '') return success(DEFAULT_EXPERIENCE_MODE)
      if (!isValidStoredMode(value)) throw new Error('Stored mode is malformed')
      return success(value.mode)
    } catch {
      return failure('STORAGE_READ_FAILED', '暂时没能读取使用方向，请重新加载。')
    }
  }

  function readProfile() {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage adapter is unavailable')
      const value = storage.get(STORAGE_KEYS.profile)
      if (value === undefined || value === null || value === '') return success({ stageId: null })
      if (!value || typeof value !== 'object' || Array.isArray(value) ||
          (value.stageId !== null && !isValidStageId(value.stageId))) {
        throw new Error('Stored profile is malformed')
      }
      return success(cloneValue(value))
    } catch {
      return failure('STORAGE_READ_FAILED', '暂时没能读取记录，请重新加载。')
    }
  }

  function write(key, value) {
    try {
      if (!storage || typeof storage.set !== 'function') throw new Error('Storage adapter is unavailable')
      const cloned = cloneValue(value)
      storage.set(key, cloned)
      return success(cloneValue(cloned))
    } catch {
      return failure('STORAGE_WRITE_FAILED', '没有保存成功，请再试一次。')
    }
  }

  return Object.assign({}, repository, {
    async switchExperienceMode(input, finalize) {
      const profile = await repository.getProfile()
      if (!profile.ok) return profile
      if (!isAcceptedConsent(profile.data && profile.data.consent)) {
        return failure('CONSENT_REQUIRED', '请先单独同意敏感信息处理说明。')
      }
      return runExperienceModeTransaction({
        storage,
        storageKeys: STORAGE_KEYS,
        cloneValue,
        normalizeMode: normalizeExperienceMode,
        isValidStageId,
        isValidStoredMode,
        readMode,
        readProfile,
        write,
        now,
        input,
        finalize
      })
    }
  })
}

module.exports = {
  CLEAR_LOCAL_ERROR,
  STORAGE_KEYS,
  createLocalJourneyRepository
}
