const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { STAGES } = require('../../domain/stages')
const { buildJourneyViewModel, getCanonicalStage } = require('../../domain/journey-view-model')
const { validateJourneyRecord } = require('../../domain/journey-record')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { isAcceptedConsent } = require('../../domain/consent')
const { selectFeeling } = require('../../domain/companion-state')
const { buildPetTaskView, selectPetReply } = require('../../domain/pet-companion')
const { getPetRepository } = require('../../repositories/pet-repository')
const { getTreatmentReminderRepository } = require('../../repositories/treatment-reminder-repository')
const { resolveHeaderTopPx } = require('../../utils/safe-area')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'
const DETAIL_ROUTE = '/pages/stage-detail/stage-detail'
const EDIT_STAGE_ROUTE = `${ONBOARDING_ROUTE}?mode=edit-stage`
const PROFILE_ROUTE = '/pages/profile/profile'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'
const EMOTION_RECORD_ROUTE = '/pages/treatment-record/treatment-record?eventType=emotion'
const DEFAULT_COMPANION = Object.freeze({
  feelingId: null,
  pose: 'neutral',
  assetPath: '/assets/companion/companion-neutral.png',
  copy: '我想被陪一会儿',
  motionProfile: 'steady'
})

function failure(message) {
  return { ok: false, error: { message } }
}

function profileCanEnterJourney(profile) {
  return Boolean(profile)
    && Boolean(getCanonicalStage(profile.stageId))
    && isAcceptedConsent(profile.consent)
}

function latestPrivateRecord(records) {
  if (!Array.isArray(records)) return null
  return records
    .filter((record) => (
      record
      && record.visibility === 'private'
      && Number.isSafeInteger(record.createdAt)
      && record.createdAt >= 0
      && validateJourneyRecord(record).ok
    ))
    .sort((left, right) => right.createdAt - left.createdAt)[0] || null
}

function latestEmotionEvent(events) {
  if (!Array.isArray(events)) return null
  return events
    .filter((event) => (
      event
      && event.eventType === 'emotion'
      && event.deletedAt === null
      && Number.isSafeInteger(event.occurredAt)
      && event.occurredAt >= 0
      && typeof event.eventId === 'string'
      && typeof event.labelSnapshot === 'string'
      && event.labelSnapshot.length > 0
      && typeof event.note === 'string'
    ))
    .sort((left, right) => right.occurredAt - left.occurredAt || right.eventId.localeCompare(left.eventId))[0] || null
}

function emotionPreview(event) {
  if (!event) return null
  return {
    id: event.eventId,
    moodLabel: event.labelSnapshot,
    note: event.note,
    createdAt: event.occurredAt
  }
}

async function safelyCall(repository, method, fallbackMessage) {
  try {
    if (!repository || typeof repository[method] !== 'function') return failure(fallbackMessage)
    const result = await repository[method]()
    if (result && result.ok === true) return result
    if (result && result.ok === false && result.error && typeof result.error.message === 'string') return result
    return failure(fallbackMessage)
  } catch (error) {
    return failure(fallbackMessage)
  }
}

async function loadOptionalCompanionFeeling(repository) {
  try {
    if (!repository || typeof repository.getCompanionFeeling !== 'function') return null
    const result = await repository.getCompanionFeeling()
    return result && result.ok === true ? result.data : null
  } catch (error) {
    return null
  }
}

function buildJourneyCompanion(storedFeeling) {
  const selected = selectFeeling(storedFeeling && storedFeeling.feelingId)
  if (!selected.ok) return Object.assign({}, DEFAULT_COMPANION)
  return {
    feelingId: selected.data.id,
    pose: selected.data.pose,
    assetPath: selected.data.assetPath,
    copy: selected.data.journeyCopy,
    motionProfile: selected.data.motionProfile
  }
}

async function loadJourneyPetFollow(options) {
  if (!options.includePetPrompt || !options.petRepository || !options.reminderRepository) return null
  try {
    const [profile, progress, history, reminders] = await Promise.all([
      options.petRepository.getProfile(),
      options.petRepository.getProgress(),
      options.petRepository.getDialogueHistory(),
      options.reminderRepository.listReminders()
    ])
    if (![profile, progress, history, reminders].every((result) => result && result.ok === true)) return null
    const tasks = buildPetTaskView(reminders.data, options.now, history.data.snoozedReminders)
    const task = tasks.find((item) => item.scheduledAt >= options.now && item.scheduledAt <= options.now + 24 * 60 * 60 * 1000)
    if (!task) return { nickname: profile.data.nickname, petPrompt: false }
    const reply = selectPetReply({
      nickname: profile.data.nickname,
      intent: 'today-plan',
      stageId: options.stageId,
      eventType: task.eventType,
      taskState: task.taskState,
      feelingId: null,
      timeBand: new Date(options.now).getHours() < 18 ? 'morning' : 'evening',
      recordCount: progress.data.processedEventIds.length
    }, { entries: history.data.entries, now: options.now })
    if (!reply.ok) return { nickname: profile.data.nickname, petPrompt: false }
    try {
      await options.petRepository.recordReply(reply.data.replyId)
    } catch (error) {
      // The prompt remains useful even if its local cooldown history cannot be written.
    }
    return {
      nickname: profile.data.nickname,
      copy: reply.data.text,
      petPrompt: true
    }
  } catch (error) {
    return null
  }
}

function createJourneyController(options = {}) {
  const repository = options.repository
  const healthRepository = options.healthRepository
  const petRepository = options.petRepository
  const reminderRepository = options.reminderRepository
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(loadOptions = {}) {
      const profileResult = await safelyCall(repository, 'getProfile', '暂时没能读取你的阶段记录，请重新加载。')
      if (!profileResult.ok) return profileResult
      if (!profileCanEnterJourney(profileResult.data)) {
        return { ok: true, data: { redirectToOnboarding: true } }
      }

      const migrationResult = await safelyCall(healthRepository, 'migrateLegacyJourneyRecords', '旧记录迁移还没有完成，请重新加载。')
      if (!migrationResult.ok) return migrationResult
      const recordsResult = await safelyCall(healthRepository, 'listHealthEvents', '暂时没能读取你的记录，请重新加载。')
      if (!recordsResult.ok) return recordsResult
      const companionFeeling = await loadOptionalCompanionFeeling(repository)

      const currentStage = getCanonicalStage(profileResult.data.stageId)
      const petFollow = await loadJourneyPetFollow({
        includePetPrompt: loadOptions.includePetPrompt === true,
        petRepository,
        reminderRepository,
        now: now(),
        stageId: currentStage.id
      })
      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          currentStage,
          stages: buildJourneyViewModel(STAGES, currentStage.id),
          latestRecord: emotionPreview(latestEmotionEvent(recordsResult.data)),
          companion: Object.assign(buildJourneyCompanion(companionFeeling), petFollow || {})
        }
      }
    }
  }
}

function callWx(method, options) {
  try {
    if (typeof wx !== 'undefined' && typeof wx[method] === 'function') wx[method](options)
  } catch (error) {
    // A native navigation failure should never leave the page in a broken state.
  }
}

function createJourneyPageDefinition(options) {
  const getRepository = options && typeof options.getRepository === 'function'
    ? options.getRepository
    : getJourneyRepository
  const getHealthRepository = options && typeof options.getHealthEventRepository === 'function'
    ? options.getHealthEventRepository
    : getHealthEventRepository
  const getPet = options && typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const getReminders = options && typeof options.getTreatmentReminderRepository === 'function'
    ? options.getTreatmentReminderRepository
    : getTreatmentReminderRepository
  const now = options && typeof options.now === 'function' ? options.now : Date.now
  const navigateTo = options && typeof options.navigateTo === 'function'
    ? options.navigateTo
    : (navigationOptions) => callWx('navigateTo', navigationOptions)
  const getWxApi = options && typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      stages: [],
      currentStage: null,
      latestRecord: null,
      companion: Object.assign({}, DEFAULT_COMPANION),
      headerStyle: ''
    },

    onLoad() {
      this.applySafeLayout()
    },

    onShow() {
      this.loadJourney()
    },

    onHide() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    applySafeLayout() {
      const headerTopPx = resolveHeaderTopPx(getWxApi())
      if (headerTopPx === null) return
      this.setData({ headerStyle: `padding-top: ${headerTopPx}px;` })
    },

    async loadJourney() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', errorMessage: '' })
      const result = await createJourneyController({
        repository: getRepository(),
        healthRepository: getHealthRepository(),
        petRepository: getPet(),
        reminderRepository: getReminders(),
        now
      }).load({ includePetPrompt: !this._petPrompted })
      if (token !== this._loadToken) return

      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        callWx('reLaunch', { url: ONBOARDING_ROUTE })
        return
      }
      if (result.data.companion.petPrompt) this._petPrompted = true
      this.setData({
        viewState: result.data.latestRecord ? 'success' : 'empty',
        stages: result.data.stages,
        currentStage: result.data.currentStage,
        latestRecord: result.data.latestRecord,
        companion: result.data.companion
      })
    },

    onRetry() {
      this.loadJourney()
    },

    openStage(stageId) {
      if (!getCanonicalStage(stageId)) return
      navigateTo({ url: `${DETAIL_ROUTE}?stageId=${encodeURIComponent(stageId)}` })
    },

    onStageSelect(event) {
      const componentStageId = event && event.detail && event.detail.stageId
      const buttonStageId = event
        && event.currentTarget
        && event.currentTarget.dataset
        && event.currentTarget.dataset.stageId
      this.openStage(componentStageId || buttonStageId)
    },

    onViewCurrentStage() {
      this.openStage(this.data.currentStage && this.data.currentStage.id)
    },

    onEditStage() {
      navigateTo({ url: EDIT_STAGE_ROUTE })
    },

    onRecordProgress() {
      navigateTo({ url: EMOTION_RECORD_ROUTE })
    },

    onOpenCompanion() {
      callWx('navigateTo', { url: '/pages/companion/companion' })
    },

    onNavSelect(event) {
      if (event && event.detail && event.detail.id === 'record') {
        callWx('reLaunch', { url: CALENDAR_ROUTE })
      } else if (event && event.detail && event.detail.id === 'profile') {
        callWx('reLaunch', { url: PROFILE_ROUTE })
      }
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createJourneyPageDefinition()))

module.exports = {
  DETAIL_ROUTE,
  EDIT_STAGE_ROUTE,
  ONBOARDING_ROUTE,
  PROFILE_ROUTE,
  CALENDAR_ROUTE,
  EMOTION_RECORD_ROUTE,
  createJourneyController,
  createJourneyPageDefinition,
  buildJourneyCompanion,
  emotionPreview,
  latestEmotionEvent,
  latestPrivateRecord,
  profileCanEnterJourney
}
