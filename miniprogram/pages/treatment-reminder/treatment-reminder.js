const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { isAcceptedConsent } = require('../../domain/consent')
const { STAGES } = require('../../domain/stages')
const { REMINDER_TYPES } = require('../../domain/treatment-reminder')
const { buildCatalogSections } = require('../../domain/treatment-catalog')
const { getStageRecordEntryPreset } = require('../../content/stage-record-entry-options')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { getTreatmentReminderRepository } = require('../../repositories/treatment-reminder-repository')

const DETAIL_ROUTE = '/pages/treatment-reminder-detail/treatment-reminder-detail'
const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'

const TYPE_OPTIONS = Object.freeze([
  Object.freeze({ id: 'medication', label: '用药', hint: '记下未来需要使用的药物' }),
  Object.freeze({ id: 'examination', label: '检查', hint: '记下预约或计划进行的检查' }),
  Object.freeze({ id: 'treatment', label: '治疗', hint: '记下下一次治疗安排' }),
  Object.freeze({ id: 'surgery', label: '手术', hint: '记下手术日期和地点' })
])

const DETAILS_BY_TYPE = Object.freeze({
  medication: Object.freeze({ doseValue: '', doseUnit: '', route: '' }),
  examination: Object.freeze({ hospital: '' }),
  treatment: Object.freeze({ sessionLabel: '', hospital: '' }),
  surgery: Object.freeze({ hospital: '' })
})

const ALARM_OPTIONS = Object.freeze([
  Object.freeze({ seconds: 0, label: '到时间提醒' }),
  Object.freeze({ seconds: 1800, label: '提前 30 分钟' }),
  Object.freeze({ seconds: 7200, label: '提前 2 小时' }),
  Object.freeze({ seconds: 86400, label: '提前 1 天' })
])

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function localDateAndTime(timestamp) {
  const date = new Date(timestamp)
  return {
    localDate: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    localTime: `${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const timestamp = new Date(`${value}T00:00:00`).getTime()
  return Number.isFinite(timestamp) && localDateAndTime(timestamp).localDate === value
}

function validStageId(value) {
  return typeof value === 'string' && STAGES.some((stage) => stage.id === value) ? value : null
}

function resolveCreatePreset(query, profileStageId) {
  const eventType = REMINDER_TYPES.includes(query?.eventType) ? query.eventType : ''
  const requestedStageId = validStageId(query?.stageId)
  const preset = requestedStageId && eventType
    ? getStageRecordEntryPreset(requestedStageId, eventType, query?.presetId)
    : null
  return {
    stageId: requestedStageId || profileStageId,
    eventType,
    preset
  }
}

function createReminderDraft(eventType = '', stageId = '') {
  return {
    eventType: REMINDER_TYPES.includes(eventType) ? eventType : '',
    stageId,
    catalogItemId: null,
    labelSnapshot: '',
    details: clone(DETAILS_BY_TYPE[eventType] || {}),
    note: '',
    alarmOffsetSeconds: 1800
  }
}

function reminderInput(draft, selectedDate, selectedTime) {
  const scheduledAt = new Date(`${selectedDate}T${selectedTime}:00`).getTime()
  return {
    ...clone(draft),
    scheduledAt,
    localDate: selectedDate,
    localTime: selectedTime,
    timezoneOffset: new Date(scheduledAt).getTimezoneOffset()
  }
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

function createTreatmentReminderController(options = {}) {
  const journeyRepository = options.journeyRepository
  const reminderRepository = options.reminderRepository
  const healthRepository = options.healthRepository
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(query = {}) {
      const profileResult = await invoke(journeyRepository, 'getProfile', [], '暂时没能读取你的阶段记录，请重新加载。')
      if (!profileResult.ok) return profileResult
      const profile = profileResult.data
      if (!profile || !STAGES.some((stage) => stage.id === profile.stageId) || !isAcceptedConsent(profile.consent)) {
        return { ok: true, data: { redirectToOnboarding: true } }
      }

      if (query.reminderId) {
        const reminderResult = await invoke(reminderRepository, 'getReminder', [query.reminderId], '暂时没能读取这条提醒，请重新打开。')
        if (!reminderResult.ok) return reminderResult
        const stored = reminderResult.data
        const recentResult = await invoke(healthRepository, 'listRecentCatalogItems', [stored.eventType], '暂时没能读取常用选项。')
        if (!recentResult.ok) return recentResult
        return {
          ok: true,
          data: {
            redirectToOnboarding: false,
            mode: 'edit',
            reminderId: stored.reminderId,
            expectedRevision: stored.revision,
            selectedDate: stored.localDate,
            selectedTime: stored.localTime,
            draft: {
              eventType: stored.eventType,
              stageId: stored.stageId,
              catalogItemId: stored.catalogItemId,
              labelSnapshot: stored.labelSnapshot,
              details: clone(stored.details),
              note: stored.note,
              alarmOffsetSeconds: stored.alarmOffsetSeconds
            },
            recentItemIds: recentResult.data
          }
        }
      }

      const currentTimestamp = now()
      const current = localDateAndTime(currentTimestamp)
      const requestedDate = isValidDate(query.date) && query.date >= current.localDate ? query.date : current.localDate
      const future = localDateAndTime(currentTimestamp + 30 * 60 * 1000)
      const selectedDate = requestedDate === current.localDate && future.localDate !== current.localDate
        ? future.localDate
        : requestedDate
      const selectedTime = selectedDate === current.localDate ? future.localTime : '09:00'
      const resolved = resolveCreatePreset(query, profile.stageId)
      const eventType = resolved.eventType
      const recentResult = eventType
        ? await invoke(healthRepository, 'listRecentCatalogItems', [eventType], '暂时没能读取常用选项。')
        : { ok: true, data: [] }
      if (!recentResult.ok) return recentResult
      const draft = createReminderDraft(eventType, resolved.stageId)
      if (resolved.preset) draft.labelSnapshot = resolved.preset.label
      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          mode: 'create',
          reminderId: '',
          expectedRevision: null,
          selectedDate,
          selectedTime,
          draft,
          recentItemIds: recentResult.data,
          presetLabel: resolved.preset ? resolved.preset.label : ''
        }
      }
    },

    async save({ mode, reminderId, expectedRevision, input }) {
      const result = mode === 'edit'
        ? await invoke(reminderRepository, 'updateReminder', [reminderId, input, expectedRevision], '提醒没有保存成功，请再试一次。')
        : await invoke(reminderRepository, 'createReminder', [input], '提醒没有保存成功，请再试一次。')
      if (!result.ok) return result
      if (input.catalogItemId) {
        await invoke(healthRepository, 'markCatalogItemUsed', [input.eventType, input.catalogItemId], '常用选项暂时没有更新。')
      }
      return result
    }
  }
}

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

function createTreatmentReminderPageDefinition(options = {}) {
  const getJourney = typeof options.getJourneyRepository === 'function' ? options.getJourneyRepository : getJourneyRepository
  const getReminders = typeof options.getTreatmentReminderRepository === 'function'
    ? options.getTreatmentReminderRepository
    : getTreatmentReminderRepository
  const getHealth = typeof options.getHealthEventRepository === 'function' ? options.getHealthEventRepository : getHealthEventRepository
  const now = typeof options.now === 'function' ? options.now : Date.now
  const redirectTo = typeof options.redirectTo === 'function'
    ? options.redirectTo
    : (value) => callWx('redirectTo', value)
  const reLaunch = typeof options.reLaunch === 'function'
    ? options.reLaunch
    : (value) => callWx('reLaunch', value)
  const initial = localDateAndTime(now() + 30 * 60 * 1000)
  const today = localDateAndTime(now()).localDate

  function updateCatalog(page) {
    page.setData({
      catalogSections: buildCatalogSections({
        type: page.data.draft.eventType,
        stageId: page.data.draft.stageId,
        recentItemIds: page._recentItemIds || [],
        query: page.data.catalogQuery
      })
    })
  }

  return {
    data: {
      mode: 'create',
      step: 'type',
      viewState: 'loading',
      selectedDate: initial.localDate,
      selectedTime: initial.localTime,
      today,
      draft: createReminderDraft(),
      catalogQuery: '',
      catalogSections: [],
      customLabelMode: false,
      presetLabel: '',
      isSaving: false,
      inlineError: '',
      reminderId: '',
      expectedRevision: null,
      typeOptions: TYPE_OPTIONS,
      selectedTypeLabel: '',
      stages: STAGES,
      stageIndex: 0,
      alarmOptions: ALARM_OPTIONS,
      alarmIndex: 1
    },

    onLoad(query = {}) {
      this._query = {
        date: query.date,
        eventType: REMINDER_TYPES.includes(query.eventType) ? query.eventType : '',
        stageId: typeof query.stageId === 'string' ? query.stageId : '',
        presetId: typeof query.presetId === 'string' ? query.presetId : '',
        reminderId: typeof query.reminderId === 'string' ? query.reminderId : ''
      }
      if (typeof this.loadReminder === 'function') this.loadReminder()
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    async loadReminder() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', inlineError: '' })
      const controller = createTreatmentReminderController({
        journeyRepository: getJourney(),
        reminderRepository: getReminders(),
        healthRepository: getHealth(),
        now
      })
      const result = await controller.load(this._query || {})
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        reLaunch({ url: ONBOARDING_ROUTE })
        return
      }
      const draft = result.data.draft
      this._recentItemIds = result.data.recentItemIds
      this.setData({
        viewState: 'ready',
        mode: result.data.mode,
        step: result.data.mode === 'edit' || draft.eventType ? 'form' : 'type',
        selectedTypeLabel: TYPE_OPTIONS.find((item) => item.id === draft.eventType)?.label || '',
        reminderId: result.data.reminderId,
        expectedRevision: result.data.expectedRevision,
        selectedDate: result.data.selectedDate,
        selectedTime: result.data.selectedTime,
        draft,
        presetLabel: result.data.presetLabel || '',
        customLabelMode: Boolean(result.data.presetLabel),
        stageIndex: Math.max(0, STAGES.findIndex((stage) => stage.id === draft.stageId)),
        alarmIndex: Math.max(0, ALARM_OPTIONS.findIndex((item) => item.seconds === draft.alarmOffsetSeconds)),
        catalogSections: buildCatalogSections({
          type: draft.eventType,
          stageId: draft.stageId,
          recentItemIds: result.data.recentItemIds,
          query: ''
        })
      })
    },

    onRetry() { this.loadReminder() },

    onTypeSelect(event) {
      const eventType = event?.currentTarget?.dataset?.eventType
      if (!REMINDER_TYPES.includes(eventType)) return
      const draft = createReminderDraft(eventType, this.data.draft.stageId)
      this._recentItemIds = []
      this.setData({
        step: 'form',
        selectedTypeLabel: TYPE_OPTIONS.find((item) => item.id === eventType).label,
        draft,
        customLabelMode: false,
        presetLabel: '',
        catalogQuery: '',
        catalogSections: buildCatalogSections({ type: eventType, stageId: draft.stageId }),
        inlineError: ''
      })
      getHealth().listRecentCatalogItems(eventType).then((result) => {
        if (!result?.ok || this.data.draft.eventType !== eventType) return
        this._recentItemIds = result.data
        updateCatalog(this)
      }).catch(() => {})
    },

    onChangeType() {
      if (this.data.mode !== 'edit') this.setData({ step: 'type', customLabelMode: false, presetLabel: '', inlineError: '' })
    },

    onDateChange(event) {
      const value = event?.detail?.value
      if (isValidDate(value) && value >= this.data.today) this.setData({ selectedDate: value, inlineError: '' })
    },

    onTimeChange(event) {
      const value = event?.detail?.value
      if (typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
        this.setData({ selectedTime: value, inlineError: '' })
      }
    },

    onStageChange(event) {
      const index = Number(event?.detail?.value)
      const stage = STAGES[index]
      if (!stage) return
      this.setData({ draft: { ...this.data.draft, stageId: stage.id }, stageIndex: index, presetLabel: '', inlineError: '' })
      updateCatalog(this)
    },

    onAlarmChange(event) {
      const index = Number(event?.detail?.value)
      const alarm = ALARM_OPTIONS[index]
      if (!alarm) return
      this.setData({
        alarmIndex: index,
        draft: { ...this.data.draft, alarmOffsetSeconds: alarm.seconds },
        inlineError: ''
      })
    },

    onCatalogQuery(event) {
      this.setData({ catalogQuery: event?.detail?.value || '' })
      updateCatalog(this)
    },

    onCatalogSelect(event) {
      const dataset = event?.currentTarget?.dataset || {}
      if (typeof dataset.itemId !== 'string' || typeof dataset.label !== 'string') return
      this.setData({
        draft: { ...this.data.draft, catalogItemId: dataset.itemId, labelSnapshot: dataset.label },
        customLabelMode: false,
        presetLabel: '',
        inlineError: ''
      })
    },

    onManualChoice() {
      this.setData({
        draft: { ...this.data.draft, catalogItemId: null, labelSnapshot: '' },
        customLabelMode: true,
        presetLabel: '',
        inlineError: ''
      })
    },

    onManualLabelInput(event) {
      this.setData({
        draft: { ...this.data.draft, catalogItemId: null, labelSnapshot: event?.detail?.value || '' },
        presetLabel: '',
        inlineError: ''
      })
    },

    onDetailInput(event) {
      const field = event?.currentTarget?.dataset?.field
      if (!Object.hasOwn(this.data.draft.details, field)) return
      this.setData({
        draft: {
          ...this.data.draft,
          details: { ...this.data.draft.details, [field]: event?.detail?.value || '' }
        },
        inlineError: ''
      })
    },

    onNoteInput(event) {
      this.setData({ draft: { ...this.data.draft, note: event?.detail?.value || '' }, inlineError: '' })
    },

    async onSave() {
      if (this.data.isSaving) return
      const input = reminderInput(this.data.draft, this.data.selectedDate, this.data.selectedTime)
      this.setData({ isSaving: true, inlineError: '' })
      const controller = createTreatmentReminderController({
        journeyRepository: getJourney(),
        reminderRepository: getReminders(),
        healthRepository: getHealth(),
        now
      })
      const result = await controller.save({
        mode: this.data.mode,
        reminderId: this.data.reminderId,
        expectedRevision: this.data.expectedRevision,
        input
      })
      if (!result.ok) {
        this.setData({ isSaving: false, inlineError: result.error.message })
        return
      }
      redirectTo({ url: `${DETAIL_ROUTE}?reminderId=${encodeURIComponent(result.data.reminderId)}` })
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createTreatmentReminderPageDefinition()))

module.exports = {
  ALARM_OPTIONS,
  TYPE_OPTIONS,
  createReminderDraft,
  createTreatmentReminderController,
  createTreatmentReminderPageDefinition,
  reminderInput,
  resolveCreatePreset,
  validStageId
}
