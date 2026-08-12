const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { isAcceptedConsent } = require('../../domain/consent')
const { EVENT_TYPES } = require('../../domain/health-event')
const { MOODS } = require('../../domain/moods')
const { STAGES } = require('../../domain/stages')
const { buildCatalogSections } = require('../../domain/treatment-catalog')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { getTreatmentReminderRepository } = require('../../repositories/treatment-reminder-repository')
const { getPetRepository } = require('../../repositories/pet-repository')

const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'
const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'

const TYPE_OPTIONS = Object.freeze([
  Object.freeze({ id: 'medication', label: '用药', hint: '记下实际使用的药物' }),
  Object.freeze({ id: 'examination', label: '检查', hint: '记下已经完成的检查' }),
  Object.freeze({ id: 'treatment', label: '治疗', hint: '记下已经进行的治疗' }),
  Object.freeze({ id: 'surgery', label: '手术', hint: '记下手术与相关信息' }),
  Object.freeze({ id: 'emotion', label: '情绪', hint: '记下这一刻的感受' }),
  Object.freeze({ id: 'sleep', label: '睡眠', hint: '记下入睡、起床和午睡时间', route: '/subpackages/wellness/pages/record/record?type=sleep' }),
  Object.freeze({ id: 'weight', label: '体重', hint: '记下今天测得的体重', route: '/subpackages/wellness/pages/record/record?type=weight' })
])

const DETAILS_BY_TYPE = Object.freeze({
  medication: Object.freeze({ doseValue: '', doseUnit: '', route: '' }),
  examination: Object.freeze({ hospital: '', resultSummary: '' }),
  treatment: Object.freeze({ sessionLabel: '', hospital: '' }),
  surgery: Object.freeze({ hospital: '' }),
  emotion: Object.freeze({ moodId: '', intensity: null })
})

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function emptyDraft(eventType = '', stageId = '') {
  return {
    eventType: EVENT_TYPES.includes(eventType) ? eventType : '',
    stageId,
    items: [],
    details: clone(DETAILS_BY_TYPE[eventType] || {}),
    note: '',
    inputMethod: 'manual',
    attachments: []
  }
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

function eventInput(draft, selectedDate, selectedTime) {
  const occurredAt = new Date(`${selectedDate}T${selectedTime}:00`).getTime()
  return {
    ...clone(draft),
    occurredAt,
    localDate: selectedDate,
    localTime: selectedTime,
    timezoneOffset: new Date(occurredAt).getTimezoneOffset()
  }
}

function draftFromReminder(reminder) {
  const details = clone(reminder.details)
  if (reminder.eventType === 'examination') details.resultSummary = ''
  return {
    eventType: reminder.eventType,
    stageId: reminder.stageId,
    items: [{
      catalogItemId: reminder.catalogItemId,
      labelSnapshot: reminder.labelSnapshot,
      source: reminder.catalogItemId === null ? 'custom' : 'catalog'
    }],
    details,
    note: reminder.note,
    inputMethod: 'manual',
    attachments: []
  }
}

function hashReminderId(value, seed) {
  let hash = seed >>> 0
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function eventIdForReminder(reminderId) {
  if (typeof reminderId !== 'string' || !/^rmd_[A-Za-z0-9_-]{16,80}$/.test(reminderId)) return ''
  const digest = [2166136261, 2246822519, 3266489917, 668265263]
    .map((seed) => hashReminderId(reminderId, seed))
    .join('')
  return `evt_reminder_${digest}`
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

function createTreatmentRecordController(options = {}) {
  const journeyRepository = options.journeyRepository
  const healthRepository = options.healthRepository
  const reminderRepository = options.reminderRepository
  const petRepository = options.petRepository
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(query = {}) {
      const profileResult = await invoke(journeyRepository, 'getProfile', [], '暂时没能读取你的阶段记录，请重新加载。')
      if (!profileResult.ok) return profileResult
      const profile = profileResult.data
      if (!profile || !STAGES.some((stage) => stage.id === profile.stageId) || !isAcceptedConsent(profile.consent)) {
        return { ok: true, data: { redirectToOnboarding: true } }
      }
      const moodsResult = await invoke(journeyRepository, 'listCustomMoods', [], '暂时没能读取自定义感受，请重新加载。')
      if (!moodsResult.ok) return moodsResult

      if (query.reminderId) {
        const reminderResult = await invoke(reminderRepository, 'getReminder', [query.reminderId], '暂时没能读取这项未来安排，请重新打开。')
        if (!reminderResult.ok) return reminderResult
        const reminder = reminderResult.data
        if (reminder.status !== 'active') {
          return { ok: false, error: { code: 'REMINDER_INACTIVE', message: '这项安排已经结束，不能重复记为已发生。' } }
        }
        const pendingEventId = eventIdForReminder(reminder.reminderId)
        const pendingEvent = await invoke(healthRepository, 'getHealthEvent', [pendingEventId], '暂时没能确认这项安排是否已有记录，请重新打开。')
        if (pendingEvent.ok) {
          const recentResult = await invoke(healthRepository, 'listRecentCatalogItems', [reminder.eventType], '暂时没能读取常用记录项。')
          if (!recentResult.ok) return recentResult
          return {
            ok: true,
            data: {
              redirectToOnboarding: false,
              mode: 'create',
              eventId: pendingEventId,
              expectedRevision: null,
              selectedDate: pendingEvent.data.localDate,
              selectedTime: pendingEvent.data.localTime,
              draft: emptyDraft(pendingEvent.data.eventType, pendingEvent.data.stageId),
              stored: pendingEvent.data,
              moods: MOODS.concat(moodsResult.data),
              recentItemIds: recentResult.data,
              sourceReminderId: reminder.reminderId,
              sourceReminderRevision: reminder.revision,
              completionPending: true
            }
          }
        }
        if (pendingEvent.error.code !== 'NOT_FOUND') return pendingEvent
        const recentResult = await invoke(healthRepository, 'listRecentCatalogItems', [reminder.eventType], '暂时没能读取常用记录项。')
        if (!recentResult.ok) return recentResult
        const current = localDateAndTime(now())
        return {
          ok: true,
          data: {
            redirectToOnboarding: false,
            mode: 'create',
            eventId: '',
            expectedRevision: null,
            selectedDate: current.localDate,
            selectedTime: current.localTime,
            draft: draftFromReminder(reminder),
            moods: MOODS.concat(moodsResult.data),
            recentItemIds: recentResult.data,
            sourceReminderId: reminder.reminderId,
            sourceReminderRevision: reminder.revision,
            completionPending: false
          }
        }
      }

      if (query.eventId) {
        const eventResult = await invoke(healthRepository, 'getHealthEvent', [query.eventId], '暂时没能读取这条记录，请重新打开。')
        if (!eventResult.ok) return eventResult
        const stored = eventResult.data
        const recentResult = stored.eventType === 'emotion'
          ? { ok: true, data: [] }
          : await invoke(healthRepository, 'listRecentCatalogItems', [stored.eventType], '暂时没能读取常用记录项。')
        if (!recentResult.ok) return recentResult
        return {
          ok: true,
          data: {
            redirectToOnboarding: false,
            mode: 'edit',
            eventId: stored.eventId,
            expectedRevision: stored.revision,
            selectedDate: stored.localDate,
            selectedTime: stored.localTime,
            draft: emptyDraft(stored.eventType, stored.stageId),
            stored,
            moods: MOODS.concat(moodsResult.data),
            recentItemIds: recentResult.data
          }
        }
      }

      const current = localDateAndTime(now())
      const selectedDate = isValidDate(query.date) && query.date <= current.localDate ? query.date : current.localDate
      const eventType = EVENT_TYPES.includes(query.eventType) ? query.eventType : ''
      const recentResult = eventType && eventType !== 'emotion'
        ? await invoke(healthRepository, 'listRecentCatalogItems', [eventType], '暂时没能读取常用记录项。')
        : { ok: true, data: [] }
      if (!recentResult.ok) return recentResult
      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          mode: 'create',
          eventId: '',
          expectedRevision: null,
          selectedDate,
          selectedTime: current.localTime,
          draft: emptyDraft(eventType, profile.stageId),
          moods: MOODS.concat(moodsResult.data),
          recentItemIds: recentResult.data,
          sourceReminderId: '',
          sourceReminderRevision: null
        }
      }
    },

    async save({ mode, eventId, expectedRevision, savedEventId, reminderId, sourceReminderRevision, input }) {
      const isCompletionRetry = mode !== 'edit' && typeof savedEventId === 'string' && /^evt_[A-Za-z0-9_-]{16,80}$/.test(savedEventId)
      const reminderEventId = reminderId ? eventIdForReminder(reminderId) : ''
      const result = mode === 'edit'
        ? await invoke(healthRepository, 'updateHealthEvent', [eventId, input, expectedRevision], '没有保存成功，请再试一次。')
        : isCompletionRetry
          ? { ok: true, data: { eventId: savedEventId } }
          : await invoke(healthRepository, 'createHealthEvent', [input, reminderEventId ? { eventId: reminderEventId } : {}], '没有保存成功，请再试一次。')
      if (!result.ok) return result
      let petGrowthPending = false
      if (mode !== 'edit' && !isCompletionRetry) {
        const registration = await invoke(
          petRepository,
          'registerPetRecord',
          [result.data.eventId],
          '宠物成长暂时没有保存，下次会自动补齐。'
        )
        petGrowthPending = !registration.ok
      }
      if (!isCompletionRetry) {
        for (const item of input.items.filter((candidate) => candidate.catalogItemId)) {
          await invoke(healthRepository, 'markCatalogItemUsed', [input.eventType, item.catalogItemId], '常用选项暂时没有更新。')
        }
      }
      if (reminderId) {
        const completion = await invoke(
          reminderRepository,
          'completeReminder',
          [reminderId, result.data.eventId, sourceReminderRevision],
          '治疗记录已保存，但未来安排状态暂时没有更新，请回到日历查看。'
        )
        if (!completion.ok) {
          return {
            ...completion,
            data: {
              eventSaved: true,
              eventId: result.data.eventId,
              petGrowthPending
            }
          }
        }
      }
      return { ...result, petGrowthPending }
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

function defaultDuplicateLabelConfirmation() {
  return new Promise((resolve) => {
    if (typeof wx === 'undefined' || typeof wx.showModal !== 'function') {
      resolve(false)
      return
    }
    wx.showModal({
      title: '保留同名项目吗？',
      content: '标准选项中已经有同名内容，仍要保留手动填写项吗？',
      confirmText: '仍然保留',
      cancelText: '不重复记',
      success: (result) => resolve(Boolean(result && result.confirm)),
      fail: () => resolve(false)
    })
  })
}

function selectedCatalogMap(items) {
  return Object.fromEntries((Array.isArray(items) ? items : [])
    .filter((item) => typeof item.catalogItemId === 'string')
    .map((item) => [item.catalogItemId, true]))
}

function createTreatmentRecordPageDefinition(options = {}) {
  const getJourney = typeof options.getJourneyRepository === 'function' ? options.getJourneyRepository : getJourneyRepository
  const getHealth = typeof options.getHealthEventRepository === 'function' ? options.getHealthEventRepository : getHealthEventRepository
  const getReminders = typeof options.getTreatmentReminderRepository === 'function'
    ? options.getTreatmentReminderRepository
    : getTreatmentReminderRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const now = typeof options.now === 'function' ? options.now : Date.now
  const redirectTo = typeof options.redirectTo === 'function'
    ? options.redirectTo
    : (navigationOptions) => callWx('redirectTo', navigationOptions)
  const reLaunch = typeof options.reLaunch === 'function'
    ? options.reLaunch
    : (navigationOptions) => callWx('reLaunch', navigationOptions)
  const navigateTo = typeof options.navigateTo === 'function'
    ? options.navigateTo
    : (navigationOptions) => callWx('navigateTo', navigationOptions)
  const confirmDuplicateLabel = typeof options.confirmDuplicateLabel === 'function'
    ? options.confirmDuplicateLabel
    : defaultDuplicateLabelConfirmation
  const initial = localDateAndTime(now())

  return {
    data: {
      mode: 'create',
      step: 'type',
      viewState: 'loading',
      selectedDate: initial.localDate,
      selectedTime: initial.localTime,
      today: initial.localDate,
      draft: emptyDraft(),
      catalogQuery: '',
      catalogSections: [],
      customLabelMode: false,
      manualLabelDraft: '',
      selectedCatalogMap: {},
      isSaving: false,
      inlineError: '',
      eventId: '',
      expectedRevision: null,
      sourceReminderId: '',
      sourceReminderRevision: null,
      completionPending: false,
      typeOptions: TYPE_OPTIONS,
      selectedTypeLabel: '',
      stages: STAGES,
      stageIndex: 0,
      moods: MOODS,
      intensityOptions: [
        { id: 'mild', label: '轻轻的' },
        { id: 'noticeable', label: '比较明显' },
        { id: 'strong', label: '很强烈' }
      ]
    },

    onLoad(query = {}) {
      this._query = {
        date: query.date,
        eventType: EVENT_TYPES.includes(query.eventType) ? query.eventType : '',
        eventId: typeof query.eventId === 'string' ? query.eventId : '',
        reminderId: typeof query.reminderId === 'string' ? query.reminderId : ''
      }
      const selectedDate = isValidDate(query.date) && query.date <= this.data.today ? query.date : this.data.today
      const selectedType = this._query.eventType
      this.setData({
        selectedDate,
        step: selectedType ? 'form' : 'type',
        selectedTypeLabel: TYPE_OPTIONS.find((item) => item.id === selectedType)?.label || '',
        draft: emptyDraft(selectedType, this.data.draft.stageId)
      })
      if (typeof this.loadRecord === 'function') this.loadRecord()
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    async loadRecord() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', inlineError: '' })
      const controller = createTreatmentRecordController({
        journeyRepository: getJourney(),
        healthRepository: getHealth(),
        reminderRepository: getReminders(),
        petRepository: getPet(),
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

      let draft = result.data.draft
      if (result.data.stored) {
        const stored = result.data.stored
        draft = {
          eventType: stored.eventType,
          stageId: stored.stageId,
          items: stored.items.map(({ catalogItemId, labelSnapshot, source }) => ({
            catalogItemId,
            labelSnapshot,
            source
          })),
          details: clone(stored.details),
          note: stored.note,
          inputMethod: 'manual',
          attachments: []
        }
      }
      this._recentItemIds = result.data.recentItemIds
      this._savedEventId = result.data.completionPending ? result.data.eventId : ''
      this.setData({
        viewState: 'ready',
        mode: result.data.mode,
        step: result.data.mode === 'edit' || draft.eventType ? 'form' : 'type',
        selectedTypeLabel: TYPE_OPTIONS.find((item) => item.id === draft.eventType)?.label || '',
        eventId: result.data.eventId,
        expectedRevision: result.data.expectedRevision,
        sourceReminderId: result.data.sourceReminderId || '',
        sourceReminderRevision: result.data.sourceReminderRevision ?? null,
        completionPending: Boolean(result.data.completionPending),
        selectedDate: result.data.selectedDate,
        selectedTime: result.data.selectedTime,
        draft,
        selectedCatalogMap: selectedCatalogMap(draft.items),
        manualLabelDraft: '',
        moods: result.data.moods,
        stageIndex: Math.max(0, STAGES.findIndex((stage) => stage.id === draft.stageId)),
        catalogSections: buildCatalogSections({
          type: draft.eventType,
          stageId: draft.stageId,
          recentItemIds: result.data.recentItemIds,
          query: ''
        })
      })
    },

    onRetry() {
      this.loadRecord()
    },

    onTypeSelect(event) {
      if (this.data.completionPending) return
      const eventType = event?.currentTarget?.dataset?.eventType
      const option = TYPE_OPTIONS.find((item) => item.id === eventType)
      if (option && option.route) {
        navigateTo({ url: option.route })
        return
      }
      if (!EVENT_TYPES.includes(eventType)) return
      const draft = emptyDraft(eventType, this.data.draft.stageId)
      this._recentItemIds = []
      this.setData({
        step: 'form',
        selectedTypeLabel: TYPE_OPTIONS.find((item) => item.id === eventType).label,
        draft,
        catalogQuery: '',
        catalogSections: buildCatalogSections({ type: eventType, stageId: draft.stageId }),
        customLabelMode: eventType === 'emotion',
        manualLabelDraft: '',
        selectedCatalogMap: {},
        inlineError: ''
      })
      const repository = getHealth()
      if (eventType !== 'emotion' && repository && typeof repository.listRecentCatalogItems === 'function') {
        repository.listRecentCatalogItems(eventType).then((result) => {
          if (!result || !result.ok || this.data.draft.eventType !== eventType) return
          this._recentItemIds = result.data
          this.setData({ catalogSections: buildCatalogSections({
            type: eventType,
            stageId: this.data.draft.stageId,
            recentItemIds: result.data,
            query: this.data.catalogQuery
          }) })
        }).catch(() => {})
      }
    },

    onChangeType() {
      if (this.data.completionPending) return
      if (this.data.mode === 'edit' || this.data.sourceReminderId) return
      this.setData({ step: 'type', inlineError: '' })
    },

    onDateChange(event) {
      if (this.data.completionPending) return
      const value = event?.detail?.value
      if (isValidDate(value) && value <= this.data.today) this.setData({ selectedDate: value, inlineError: '' })
    },

    onTimeChange(event) {
      if (this.data.completionPending) return
      const value = event?.detail?.value
      if (typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
        this.setData({ selectedTime: value, inlineError: '' })
      }
    },

    onStageChange(event) {
      if (this.data.completionPending) return
      const index = Number(event?.detail?.value)
      const stage = STAGES[index]
      if (!stage) return
      const draft = { ...this.data.draft, stageId: stage.id }
      this.setData({
        draft,
        stageIndex: index,
        catalogSections: buildCatalogSections({
          type: draft.eventType,
          stageId: stage.id,
          recentItemIds: this._recentItemIds || [],
          query: this.data.catalogQuery
        }),
        inlineError: ''
      })
    },

    onCatalogQuery(event) {
      if (this.data.completionPending) return
      const query = event?.detail?.value || ''
      this.setData({
        catalogQuery: query,
        catalogSections: buildCatalogSections({
          type: this.data.draft.eventType,
          stageId: this.data.draft.stageId,
          recentItemIds: this._recentItemIds || [],
          query
        })
      })
    },

    onCatalogToggle(event) {
      if (this.data.completionPending) return
      const dataset = event?.currentTarget?.dataset || {}
      if (typeof dataset.itemId !== 'string' || typeof dataset.label !== 'string') return
      const items = Array.isArray(this.data.draft.items) ? this.data.draft.items : []
      const selected = items.some((item) => item.catalogItemId === dataset.itemId)
      const nextItems = selected
        ? items.filter((item) => item.catalogItemId !== dataset.itemId)
        : items.concat({ catalogItemId: dataset.itemId, labelSnapshot: dataset.label, source: 'catalog' })
      this.setData({
        draft: { ...this.data.draft, items: nextItems },
        selectedCatalogMap: selectedCatalogMap(nextItems),
        inlineError: ''
      })
    },

    onManualChoice() {
      if (this.data.completionPending) return
      this.setData({
        customLabelMode: true,
        manualLabelDraft: '',
        inlineError: ''
      })
    },

    onManualLabelInput(event) {
      if (this.data.completionPending) return
      this.setData({
        manualLabelDraft: event?.detail?.value || '',
        inlineError: ''
      })
    },

    async onAddManualItem() {
      if (this.data.completionPending) return false
      const labelSnapshot = String(this.data.manualLabelDraft || '').trim()
      if (!labelSnapshot) {
        this.setData({ inlineError: '请先填写想记录的实际名称。' })
        return false
      }
      const items = Array.isArray(this.data.draft.items) ? this.data.draft.items : []
      const normalized = labelSnapshot.toLocaleLowerCase()
      if (items.some((item) => item.source === 'custom' && item.labelSnapshot.trim().toLocaleLowerCase() === normalized)) {
        this.setData({ inlineError: '同一个手动填写项目不需要重复添加。' })
        return false
      }
      if (items.some((item) => item.source === 'catalog' && item.labelSnapshot.trim().toLocaleLowerCase() === normalized)) {
        const confirmed = await confirmDuplicateLabel(labelSnapshot)
        if (!confirmed) return false
      }
      const nextItems = items.concat({ catalogItemId: null, labelSnapshot, source: 'custom' })
      this.setData({
        draft: { ...this.data.draft, items: nextItems },
        manualLabelDraft: '',
        customLabelMode: false,
        inlineError: ''
      })
      return true
    },

    onRemoveSelectedItem(event) {
      if (this.data.completionPending) return
      const index = Number(event?.currentTarget?.dataset?.index)
      const items = Array.isArray(this.data.draft.items) ? this.data.draft.items : []
      if (!Number.isInteger(index) || index < 0 || index >= items.length) return
      const nextItems = items.filter((item, itemIndex) => itemIndex !== index)
      this.setData({
        draft: { ...this.data.draft, items: nextItems },
        selectedCatalogMap: selectedCatalogMap(nextItems),
        inlineError: ''
      })
    },

    onDetailInput(event) {
      if (this.data.completionPending) return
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

    onMoodSelect(event) {
      if (this.data.completionPending) return
      const moodId = event?.currentTarget?.dataset?.moodId
      const mood = this.data.moods.find((candidate) => candidate.id === moodId)
      if (!mood) return
      this.setData({
        draft: {
          ...this.data.draft,
          items: [{ catalogItemId: null, labelSnapshot: mood.label, source: 'custom' }],
          details: { ...this.data.draft.details, moodId: mood.id }
        },
        inlineError: ''
      })
    },

    onIntensitySelect(event) {
      if (this.data.completionPending) return
      const intensity = event?.currentTarget?.dataset?.intensity
      const allowed = this.data.intensityOptions.some((item) => item.id === intensity)
      if (!allowed) return
      this.setData({
        draft: { ...this.data.draft, details: { ...this.data.draft.details, intensity } },
        inlineError: ''
      })
    },

    onNoteInput(event) {
      if (this.data.completionPending) return
      this.setData({ draft: { ...this.data.draft, note: event?.detail?.value || '' }, inlineError: '' })
    },

    async onSave() {
      if (this._savePromise) return this._savePromise
      const draftBeforeSave = clone(this.data.draft)
      this.setData({ isSaving: true, inlineError: '' })
      const input = eventInput(draftBeforeSave, this.data.selectedDate, this.data.selectedTime)
      const controller = createTreatmentRecordController({
        journeyRepository: getJourney(),
        healthRepository: getHealth(),
        reminderRepository: getReminders(),
        petRepository: getPet(),
        now
      })
      const pending = controller.save({
        mode: this.data.mode,
        eventId: this.data.eventId,
        expectedRevision: this.data.expectedRevision,
        savedEventId: this._savedEventId || (this.data.completionPending ? this.data.eventId : ''),
        reminderId: this.data.sourceReminderId,
        sourceReminderRevision: this.data.sourceReminderRevision,
        input
      })
      this._savePromise = pending
      try {
        const result = await pending
        if (!result.ok) {
          if (result.data && result.data.eventSaved) this._savedEventId = result.data.eventId
          this.setData({
            isSaving: false,
            inlineError: result.error.message,
            draft: draftBeforeSave,
            eventId: result.data && result.data.eventSaved ? result.data.eventId : this.data.eventId,
            completionPending: Boolean(result.data && result.data.eventSaved)
          })
          return result
        }
        this._savedEventId = ''
        this.setData({ isSaving: false, inlineError: '', completionPending: false })
        const petResponse = this.data.mode === 'edit'
          ? ''
          : `&petReply=record-saved&eventType=${encodeURIComponent(input.eventType)}`
        redirectTo({ url: `${CALENDAR_ROUTE}?date=${encodeURIComponent(input.localDate)}${petResponse}` })
        return result
      } finally {
        this._savePromise = null
      }
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createTreatmentRecordPageDefinition()))

module.exports = {
  CALENDAR_ROUTE,
  ONBOARDING_ROUTE,
  TYPE_OPTIONS,
  createTreatmentRecordController,
  createTreatmentRecordPageDefinition,
  emptyDraft,
  draftFromReminder,
  eventIdForReminder,
  eventInput,
  isValidDate,
  localDateAndTime
}
