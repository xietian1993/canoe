const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { STAGES } = require('../../domain/stages')
const { buildJourneyViewModel, getCanonicalStage } = require('../../domain/journey-view-model')
const { validateJourneyRecord } = require('../../domain/journey-record')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { isAcceptedConsent } = require('../../domain/consent')
const { selectFeeling } = require('../../domain/companion-state')
const { buildPetTaskView, selectPetReply } = require('../../domain/pet-companion')
const {
  normalizePetInteraction,
  normalizePetInteractionContext,
  selectPetInteractionReply
} = require('../../domain/pet-interaction')
const { getPetRepository } = require('../../repositories/pet-repository')
const { getTreatmentReminderRepository } = require('../../repositories/treatment-reminder-repository')
const { resolveHeaderTopPx } = require('../../utils/safe-area')
const { resolvePrimaryNavigation, resolvePrimaryDestination } = require('../../domain/primary-navigation')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'
const AWARENESS_ROUTE = '/pages/breast-awareness/breast-awareness'
const DETAIL_ROUTE = '/pages/stage-detail/stage-detail'
const EDIT_STAGE_ROUTE = `${ONBOARDING_ROUTE}?mode=edit-stage`
const PROFILE_ROUTE = '/pages/profile/profile'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'
const EMOTION_RECORD_ROUTE = '/pages/treatment-record/treatment-record?eventType=emotion'
const SCIENCE_LIBRARY_ROUTE = '/subpackages/science-library/pages/search/search'
const SCIENCE_QUERY_MAX_LENGTH = 80
const DEFAULT_COMPANION = Object.freeze({
  feelingId: null,
  expression: 'neutral',
  motion: 'breathe',
  copy: '我想被陪一会儿',
  nickname: '小舟',
  reducedMotion: false,
  petPrompt: false
})
const FEELING_REACTIONS = Object.freeze({
  afraid: ['concerned', 'lower-head'],
  sad: ['concerned', 'lower-head'],
  tired: ['quiet', 'curl'],
  quiet: ['quiet', 'curl'],
  calm: ['soft', 'breathe'],
  reassured: ['soft', 'gentle-nod'],
  stronger: ['happy', 'look-up'],
  okay: ['happy', 'smile']
})

function failure(message) {
  return { ok: false, error: { message } }
}

function nextPetMotionRun(page) {
  return (Number.isSafeInteger(page.data.motionRun) ? page.data.motionRun : 0) + 1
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
  const reaction = FEELING_REACTIONS[selected.data.id]
  return {
    feelingId: selected.data.id,
    expression: reaction[0],
    motion: reaction[1],
    copy: selected.data.journeyCopy,
    nickname: DEFAULT_COMPANION.nickname,
    reducedMotion: false,
    petPrompt: false
  }
}

async function loadJourneyPetFollow(options) {
  try {
    const repository = options.petRepository
    if (!repository || typeof repository.getProfile !== 'function') return null
    const profile = await repository.getProfile()
    if (!profile || profile.ok !== true || !profile.data) return null
    const pet = {
      nickname: profile.data.nickname || DEFAULT_COMPANION.nickname,
      reducedMotion: Boolean(profile.data.reducedMotion)
    }
    const quiet = { companion: pet, petPrompt: null }
    if (!options.includePetPrompt || !options.reminderRepository) return quiet
    const [progress, history, reminders] = await Promise.all([
      repository.getProgress(), repository.getDialogueHistory(), options.reminderRepository.listReminders()
    ])
    if (![progress, history, reminders].every((result) => result && result.ok === true)) return quiet
    const task = buildPetTaskView(reminders.data, options.now, history.data.snoozedReminders)
      .find((item) => item.scheduledAt >= options.now && item.scheduledAt <= options.now + 86400000)
    if (!task) return quiet
    const reply = selectPetReply({
      nickname: pet.nickname,
      intent: 'today-plan',
      stageId: options.stageId,
      eventType: task.eventType,
      taskState: task.taskState,
      feelingId: null,
      timeBand: new Date(options.now).getHours() < 18 ? 'morning' : 'evening',
      recordCount: progress.data.processedEventIds.length
    }, { entries: history.data.entries, now: options.now })
    if (!reply.ok) return quiet
    return {
      companion: pet,
      petPrompt: { replyId: reply.data.replyId, text: reply.data.text }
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
      const modeResult = repository && typeof repository.getExperienceMode === 'function'
        ? await safelyCall(repository, 'getExperienceMode', '暂时没能读取使用方向，请重新加载。')
        : { ok: true, data: 'care-journey' }
      if (!modeResult.ok) return modeResult
      const navigation = resolvePrimaryNavigation(modeResult.data)
      if (!navigation.ok) return navigation
      const experienceMode = navigation.data.mode
      if (experienceMode === 'awareness' && isAcceptedConsent(profileResult.data && profileResult.data.consent)) {
        return { ok: true, data: { redirectToAwareness: true, redirectToOnboarding: false } }
      }
      if (!profileCanEnterJourney(profileResult.data)) {
        return { ok: true, data: { redirectToAwareness: false, redirectToOnboarding: true } }
      }

      const migrationResult = await safelyCall(healthRepository, 'migrateLegacyJourneyRecords', '旧记录迁移还没有完成，请重新加载。')
      if (!migrationResult.ok) return migrationResult
      const recordsResult = await safelyCall(healthRepository, 'listHealthEvents', '暂时没能读取你的记录，请重新加载。')
      if (!recordsResult.ok) return recordsResult
      const currentStage = getCanonicalStage(profileResult.data.stageId)
      const [companionFeeling, petFollow] = await Promise.all([
        loadOptionalCompanionFeeling(repository),
        loadJourneyPetFollow({
          includePetPrompt: loadOptions.includePetPrompt === true,
          petRepository,
          reminderRepository,
          now: now(),
          stageId: currentStage.id
        })
      ])

      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          redirectToAwareness: false,
          experienceMode,
          currentStage,
          stages: buildJourneyViewModel(STAGES, currentStage.id),
          latestRecord: emotionPreview(latestEmotionEvent(recordsResult.data)),
          companion: Object.assign(buildJourneyCompanion(companionFeeling), petFollow && petFollow.companion),
          petPrompt: petFollow && petFollow.petPrompt || null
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

function normalizeScienceEntryQuery(value) {
  try {
    if (typeof value !== 'string') return ''
    const query = value.trim().replace(/\s+/gu, ' ')
    return query && Array.from(query).length <= SCIENCE_QUERY_MAX_LENGTH ? query : ''
  } catch (error) {
    return ''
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
  const selectInteractionReply = options && typeof options.selectInteractionReply === 'function'
    ? options.selectInteractionReply
    : selectPetInteractionReply
  const navigateTo = options && typeof options.navigateTo === 'function'
    ? options.navigateTo
    : (navigationOptions) => callWx('navigateTo', navigationOptions)
  const reLaunch = options && typeof options.reLaunch === 'function'
    ? options.reLaunch
    : (navigationOptions) => callWx('reLaunch', navigationOptions)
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
      experienceMode: '',
      companion: Object.assign({}, DEFAULT_COMPANION),
      motionRun: 0,
      headerStyle: '',
      scienceQuery: ''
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
      const petRepository = getPet()
      const result = await createJourneyController({
        repository: getRepository(),
        healthRepository: getHealthRepository(),
        petRepository,
        reminderRepository: getReminders(),
        now
      }).load({ includePetPrompt: !this._petPrompted })
      if (token !== this._loadToken) return

      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      if (result.data.redirectToAwareness) {
        reLaunch({ url: AWARENESS_ROUTE })
        return
      }
      if (result.data.redirectToOnboarding) {
        reLaunch({ url: ONBOARDING_ROUTE })
        return
      }
      const displayPetPrompt = Boolean(result.data.petPrompt)
        && !this._journeyPetPrompted
        && !this._petPrompted
      const companion = this._journeyPetPrompted
        ? Object.assign({}, result.data.companion, {
          copy: this.data.companion.copy,
          expression: this.data.companion.expression,
          motion: 'breathe',
          petPrompt: true
        })
        : displayPetPrompt
          ? Object.assign({}, result.data.companion, {
            copy: result.data.petPrompt.text,
            petPrompt: true
          })
          : result.data.companion
      this.setData({
        viewState: result.data.latestRecord ? 'success' : 'empty',
        stages: result.data.stages,
        currentStage: result.data.currentStage,
        latestRecord: result.data.latestRecord,
        experienceMode: result.data.experienceMode,
        companion
      })
      if (displayPetPrompt) {
        this._petPrompted = true
        if (petRepository && typeof petRepository.recordReply === 'function') {
          try { await petRepository.recordReply(result.data.petPrompt.replyId) } catch (error) {}
        }
      }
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

    onOpenAwareness() {
      navigateTo({ url: `${AWARENESS_ROUTE}?preview=1` })
    },

    onScienceSearchInput(event) {
      let value = ''
      try { value = event && event.detail && event.detail.value } catch (error) {}
      this.setData({ scienceQuery: typeof value === 'string' ? value : '' })
    },

    onOpenScienceLibrary() {
      let value = ''
      try { value = this && this.data && this.data.scienceQuery } catch (error) {}
      const query = normalizeScienceEntryQuery(value)
      let delivered = false
      try {
        navigateTo({
          url: SCIENCE_LIBRARY_ROUTE,
          success(result) {
            if (delivered) return
            delivered = true
            try {
              const channel = result && result.eventChannel
              if (query && channel && typeof channel.emit === 'function') {
                channel.emit('scienceQuery', { query })
              }
            } catch (error) {}
          }
        })
      } catch (error) {}
    },

    onRecordProgress() {
      navigateTo({ url: EMOTION_RECORD_ROUTE })
    },

    async onJourneyPetInteract(event) {
      const interaction = normalizePetInteraction(event && event.detail)
      if (!interaction || interaction.interactionType !== 'journey-tap') return
      if (this._journeyPetPrompted) return this._journeyPetPromise
      this._journeyPetPrompted = true
      const nickname = this.data.companion.nickname || DEFAULT_COMPANION.nickname
      const fallback = `${nickname}，我在这里陪你。`
      this.setData({
        motionRun: nextPetMotionRun(this),
        companion: Object.assign({}, this.data.companion, {
          copy: fallback,
          expression: 'soft',
          motion: 'gentle-nod',
          petPrompt: true
        })
      })
      const pending = (async () => {
        try {
          const petRepository = getPet()
          if (!petRepository || typeof petRepository.getDialogueHistory !== 'function') return
          const history = await petRepository.getDialogueHistory()
          if (!history || history.ok !== true) return
          const reply = selectInteractionReply(normalizePetInteractionContext({
            nickname,
            interactionType: interaction.interactionType,
            hitZone: interaction.hitZone,
            itemId: interaction.itemId,
            direction: interaction.direction,
            stageId: this.data.currentStage && this.data.currentStage.id,
            feelingId: this.data.companion.feelingId
          }), { entries: history.data && history.data.entries, now: now() })
          if (!reply || reply.ok !== true) return
          this.setData({ companion: Object.assign({}, this.data.companion, {
            copy: reply.data.text,
            expression: 'soft',
            motion: 'gentle-nod',
            petPrompt: true
          }) })
          if (typeof petRepository.recordReply === 'function') {
            let saved = false
            try { saved = (await petRepository.recordReply(reply.data.replyId)).ok === true } catch (error) {}
            if (!saved) this.setData({ companion: Object.assign({}, this.data.companion, { copy: fallback }) })
          }
        } catch (error) {
          // The in-place acknowledgement and journey map remain available.
        }
      })()
      this._journeyPetPromise = pending
      try {
        await pending
      } finally {
        if (this._journeyPetPromise === pending) this._journeyPetPromise = null
      }
    },

    onJourneyPetMotionEnd() {
      if (!this._journeyPetPrompted) return
      this.setData({ companion: Object.assign({}, this.data.companion, { motion: 'breathe' }) })
    },

    onOpenCompanion() {
      navigateTo({ url: '/pages/companion/companion' })
    },

    onNavSelect(event) {
      const destination = resolvePrimaryDestination(this.data.experienceMode, event?.detail?.id)
      if (!destination.ok || destination.data.id === 'journey') return
      const methods = { navigateTo, reLaunch }
      const navigate = methods[destination.data.method]
      if (typeof navigate === 'function') navigate({ url: destination.data.route })
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createJourneyPageDefinition()))

module.exports = {
  DETAIL_ROUTE,
  EDIT_STAGE_ROUTE,
  AWARENESS_ROUTE,
  ONBOARDING_ROUTE,
  PROFILE_ROUTE,
  CALENDAR_ROUTE,
  EMOTION_RECORD_ROUTE,
  SCIENCE_LIBRARY_ROUTE,
  createJourneyController,
  createJourneyPageDefinition,
  buildJourneyCompanion,
  emotionPreview,
  latestEmotionEvent,
  latestPrivateRecord,
  profileCanEnterJourney
}
