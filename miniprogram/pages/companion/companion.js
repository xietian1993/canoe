const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { SUPPORTED_FEELINGS, selectFeeling } = require('../../domain/companion-state')
const {
  buildPetTaskView,
  derivePetRewards,
  selectPetReply
} = require('../../domain/pet-companion')
const { isAcceptedConsent } = require('../../domain/consent')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { getTreatmentReminderRepository } = require('../../repositories/treatment-reminder-repository')
const { getPetRepository } = require('../../repositories/pet-repository')

const JOURNEY_ROUTE = '/pages/journey/journey'
const PROFILE_ROUTE = '/pages/profile/profile'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'
const RECORD_ROUTE = '/pages/treatment-record/treatment-record'
const PET_PROFILE_ROUTE = '/pages/pet-profile/pet-profile'

function callWx(method, options) {
  try {
    if (typeof wx !== 'undefined' && typeof wx[method] === 'function') {
      wx[method](options)
      return true
    }
  } catch (error) {
    return false
  }
  return false
}

function safeResult(result, fallbackMessage) {
  if (result && result.ok === true) return result
  if (result && result.error && typeof result.error.message === 'string') return result
  return { ok: false, error: { code: 'REQUEST_FAILED', message: fallbackMessage } }
}

async function invoke(repository, method, args, fallbackMessage) {
  try {
    if (!repository || typeof repository[method] !== 'function') throw new Error('Repository unavailable')
    return safeResult(await repository[method](...args), fallbackMessage)
  } catch (error) {
    return { ok: false, error: { code: 'REQUEST_FAILED', message: fallbackMessage } }
  }
}

function timeBand(timestamp) {
  return new Date(timestamp).getHours() < 18 ? 'morning' : 'evening'
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function nextLocalDate(timestamp) {
  const date = new Date(timestamp)
  date.setDate(date.getDate() + 1)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function unlockedDecorationMap(rewards) {
  const ids = new Set(rewards.filter((item) => item.unlocked).map((item) => item.id))
  return {
    canGentleNod: ids.has('gentle-nod'),
    welcomeUnlocked: ids.has('gentle-welcome'),
    showPlant: ids.has('leaf-plant'),
    showLamp: ids.has('warm-lamp'),
    showCushion: ids.has('moon-cushion'),
    showPin: ids.has('scarf-pin')
  }
}

function createPetHomeController(options = {}) {
  const journeyRepository = options.journeyRepository
  const healthRepository = options.healthRepository
  const reminderRepository = options.reminderRepository
  const petRepository = options.petRepository
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(loadOptions = {}) {
      const journey = await invoke(journeyRepository, 'getProfile', [], '暂时没能读取当前阶段，请重新加载。')
      if (!journey.ok) return journey
      if (!journey.data || !journey.data.stageId || !isAcceptedConsent(journey.data.consent)) {
        return { ok: true, data: { redirectToOnboarding: true } }
      }
      const migration = await invoke(healthRepository, 'migrateLegacyJourneyRecords', [], '旧记录迁移还没有完成，请重新加载。')
      if (!migration.ok) return migration
      const events = await invoke(healthRepository, 'listHealthEvents', [{ includeDeleted: true }], '暂时没能读取健康记录。')
      if (!events.ok) return events
      const reminders = await invoke(reminderRepository, 'listReminders', [], '暂时没能读取未来安排。')
      if (!reminders.ok) return reminders
      const profile = await invoke(petRepository, 'getProfile', [], '暂时没能读取宠物资料。')
      if (!profile.ok) return profile
      const history = await invoke(petRepository, 'getDialogueHistory', [], '暂时没能读取陪伴记录。')
      if (!history.ok) return history

      let progress = await invoke(petRepository, 'syncPetProgress', [events.data], '宠物成长暂时没有补齐。')
      if (!progress.ok) {
        const stored = await invoke(petRepository, 'getProgress', [], '暂时没能读取宠物成长。')
        if (!stored.ok) return stored
        progress = {
          ok: true,
          data: {
            processedEventIds: stored.data.processedEventIds,
            recordCount: stored.data.processedEventIds.length,
            addedCount: 0,
            rewards: derivePetRewards(stored.data.processedEventIds.length),
            syncPending: true
          }
        }
      }

      const currentTime = now()
      const tasks = buildPetTaskView(reminders.data, currentTime, history.data.snoozedReminders)
      const rewards = derivePetRewards(progress.data.recordCount)
      let reply = null
      if (loadOptions.includeWelcome !== false) {
        const replyResult = selectPetReply({
          nickname: profile.data.nickname,
          intent: tasks.length ? 'today-plan' : 'quiet',
          stageId: journey.data.stageId,
          eventType: tasks[0]?.eventType || null,
          taskState: tasks[0]?.taskState || null,
          feelingId: tasks.length ? null : 'quiet',
          timeBand: timeBand(currentTime),
          recordCount: progress.data.recordCount
        }, { entries: history.data.entries, now: currentTime })
        if (replyResult.ok) {
          reply = replyResult.data
          await invoke(petRepository, 'recordReply', [reply.replyId], '这次回应暂时没有记录。')
        }
      }

      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          profile: profile.data,
          stageId: journey.data.stageId,
          recordCount: progress.data.recordCount,
          rewards,
          tasks,
          reply,
          syncPending: Boolean(progress.data.syncPending),
          ...unlockedDecorationMap(rewards)
        }
      }
    }
  }
}

function createCompanionPageDefinition(options = {}) {
  const getJourney = typeof options.getRepository === 'function' ? options.getRepository : getJourneyRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const getHealth = typeof options.getHealthEventRepository === 'function' ? options.getHealthEventRepository : getHealthEventRepository
  const getReminders = typeof options.getTreatmentReminderRepository === 'function'
    ? options.getTreatmentReminderRepository
    : getTreatmentReminderRepository
  const navigateFromBottomNav = typeof options.navigateFromBottomNav === 'function'
    ? options.navigateFromBottomNav
    : () => callWx('reLaunch', { url: JOURNEY_ROUTE })
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (value) => callWx('navigateTo', value)
  const reLaunch = typeof options.reLaunch === 'function' ? options.reLaunch : (value) => callWx('reLaunch', value)
  const now = typeof options.now === 'function' ? options.now : Date.now
  const initial = selectFeeling('quiet').data

  async function showReply(page, intent, extras = {}) {
    if (page._replyPromise) return page._replyPromise
    const pending = (async () => {
      const repository = getPet()
      const history = await invoke(repository, 'getDialogueHistory', [], '暂时没能读取陪伴记录。')
      if (!history.ok) return
      const result = selectPetReply({
        nickname: page.data.nickname,
        intent,
        stageId: page.data.stageId,
        eventType: extras.eventType || null,
        taskState: extras.taskState || null,
        feelingId: extras.feelingId || null,
        timeBand: timeBand(now()),
        recordCount: page.data.recordCount
      }, { entries: history.data.entries, now: now() })
      if (!result.ok) return
      page.setData({ reply: result.data, replyVisible: true })
      await invoke(repository, 'recordReply', [result.data.replyId], '这次回应暂时没有记录。')
    })()
    page._replyPromise = pending
    try {
      return await pending
    } finally {
      if (page._replyPromise === pending) page._replyPromise = null
    }
  }

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      nickname: '小舟',
      stageId: '',
      recordCount: 0,
      rewards: derivePetRewards(0),
      tasks: [],
      reply: null,
      replyVisible: false,
      motion: 'breathe',
      expression: 'neutral',
      reducedMotion: false,
      showPlant: false,
      showLamp: false,
      showCushion: false,
      showPin: false,
      canGentleNod: false,
      welcomeUnlocked: false,
      expandedTaskId: '',
      showFeelings: false,
      feelings: SUPPORTED_FEELINGS,
      tenderFeelings: SUPPORTED_FEELINGS.slice(0, 4),
      steadyFeelings: SUPPORTED_FEELINGS.slice(4),
      selectedFeelingId: initial.id,
      care: initial,
      saveNotice: '',
      syncNotice: ''
    },

    onShow() {
      this.loadPetHome()
      this.loadSavedFeeling()
    },

    onHide() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    async loadPetHome() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', errorMessage: '' })
      const result = await createPetHomeController({
        journeyRepository: getJourney(),
        healthRepository: getHealth(),
        reminderRepository: getReminders(),
        petRepository: getPet(),
        now
      }).load({ includeWelcome: !this._welcomed })
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        reLaunch({ url: '/pages/onboarding/onboarding' })
        return
      }
      if (result.data.reply) this._welcomed = true
      this.setData({
        ...result.data,
        nickname: result.data.profile.nickname,
        reducedMotion: result.data.profile.reducedMotion,
        replyVisible: Boolean(result.data.reply),
        motion: result.data.tasks.length ? 'look-task' : (result.data.reply && result.data.welcomeUnlocked ? 'welcome' : 'breathe'),
        expression: result.data.tasks.length ? 'soft' : 'neutral',
        syncNotice: result.data.syncPending ? '成长记录稍后会自动补齐。' : '',
        viewState: 'ready',
        errorMessage: ''
      })
    },

    onRetry() {
      this.loadPetHome()
    },

    async loadSavedFeeling() {
      const revision = this._feelingRevision || 0
      const result = await invoke(getJourney(), 'getCompanionFeeling', [], '暂时没能读取最近的感受。')
      if (revision !== (this._feelingRevision || 0) || !result.ok || !result.data) return
      const selected = selectFeeling(result.data.feelingId)
      if (!selected.ok) return
      this.setData({ selectedFeelingId: selected.data.id, care: selected.data, saveNotice: '' })
    },

    async onFeelingSelect(event) {
      const feelingId = event?.currentTarget?.dataset?.feelingId
      const result = selectFeeling(feelingId)
      if (!result.ok) return
      this._feelingRevision = (this._feelingRevision || 0) + 1
      const quiet = ['afraid', 'sad', 'tired', 'quiet'].includes(feelingId)
      this.setData({
        selectedFeelingId: result.data.id,
        care: result.data,
        saveNotice: '',
        expression: quiet ? 'concerned' : 'happy',
        motion: quiet ? 'lower-head' : 'look-up'
      })
      const saved = await invoke(getJourney(), 'saveCompanionFeeling', [result.data.id], '这次感受暂时没有留在本机。')
      if (!saved.ok) this.setData({ saveNotice: '这次感受暂时没有留在本机，但我仍然陪着你。' })
      await showReply(this, 'share-feeling', { feelingId, eventType: 'emotion' })
    },

    async onIntentSelect(event) {
      const intent = event?.currentTarget?.dataset?.intent
      if (intent === 'record-event') {
        navigateTo({ url: RECORD_ROUTE })
        return
      }
      if (intent === 'share-feeling') {
        this.setData({ showFeelings: true, motion: 'listen', expression: 'soft' })
        return
      }
      if (intent === 'today-plan') {
        this.setData({ showFeelings: false, motion: 'look-task', expression: 'soft' })
        await showReply(this, intent, this.data.tasks[0] || {})
        return
      }
      if (intent === 'quiet') {
        this.setData({ showFeelings: false, motion: 'curl', expression: 'quiet' })
        await showReply(this, intent, { feelingId: 'quiet' })
      }
    },

    onPrepareTask(event) {
      const reminderId = event?.currentTarget?.dataset?.reminderId
      if (!this.data.tasks.some((item) => item.reminderId === reminderId)) return
      this.setData({
        expandedTaskId: this.data.expandedTaskId === reminderId ? '' : reminderId,
        motion: 'look-task',
        expression: 'soft'
      })
    },

    async onSnoozeTask(event) {
      const reminderId = event?.currentTarget?.dataset?.reminderId
      if (!this.data.tasks.some((item) => item.reminderId === reminderId)) return
      const result = await invoke(getPet(), 'snoozeReminder', [reminderId, nextLocalDate(now())], '暂时无法隐藏这项安排。')
      if (!result.ok) {
        this.setData({ saveNotice: result.error.message })
        return
      }
      const reminders = await invoke(getReminders(), 'listReminders', [], '暂时没能读取未来安排。')
      const history = await invoke(getPet(), 'getDialogueHistory', [], '暂时没能读取陪伴记录。')
      const tasks = reminders.ok && history.ok
        ? buildPetTaskView(reminders.data, now(), history.data.snoozedReminders)
        : this.data.tasks.filter((item) => item.reminderId !== reminderId)
      this.setData({
        tasks,
        expandedTaskId: '',
        saveNotice: '已收好，明天再看。',
        motion: this.data.canGentleNod ? 'gentle-nod' : 'breathe'
      })
    },

    onRecordTask(event) {
      const reminderId = event?.currentTarget?.dataset?.reminderId
      if (this.data.tasks.some((item) => item.reminderId === reminderId)) {
        navigateTo({ url: `${RECORD_ROUTE}?reminderId=${encodeURIComponent(reminderId)}` })
      }
    },

    onPetProfile() {
      navigateTo({ url: PET_PROFILE_ROUTE })
    },

    onDismissReply() {
      this.setData({ replyVisible: false })
    },

    onNavSelect(event) {
      if (event?.detail?.id === 'journey') navigateFromBottomNav()
      else if (event?.detail?.id === 'record') callWx('reLaunch', { url: CALENDAR_ROUTE })
      else if (event?.detail?.id === 'profile') callWx('reLaunch', { url: PROFILE_ROUTE })
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createCompanionPageDefinition()))

module.exports = {
  CALENDAR_ROUTE,
  JOURNEY_ROUTE,
  PET_PROFILE_ROUTE,
  PROFILE_ROUTE,
  RECORD_ROUTE,
  createCompanionPageDefinition,
  createPetHomeController,
  nextLocalDate
}
