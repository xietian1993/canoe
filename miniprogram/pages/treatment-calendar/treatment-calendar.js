const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { isAcceptedConsent } = require('../../domain/consent')
const { STAGES } = require('../../domain/stages')
const { buildPetTaskView, selectPetReply } = require('../../domain/pet-companion')
const {
  buildDayTimeline,
  buildMonthGrid,
  buildReminderTimeline,
  calendarDayMode,
  shiftMonth
} = require('../../domain/treatment-calendar')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { getTreatmentReminderRepository } = require('../../repositories/treatment-reminder-repository')
const { getPetRepository } = require('../../repositories/pet-repository')
const { resolveHeaderTopPx } = require('../../utils/safe-area')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'
const RECORD_ROUTE = '/pages/treatment-record/treatment-record'
const DETAIL_ROUTE = '/pages/treatment-record-detail/treatment-record-detail'
const REMINDER_ROUTE = '/pages/treatment-reminder/treatment-reminder'
const REMINDER_DETAIL_ROUTE = '/pages/treatment-reminder-detail/treatment-reminder-detail'
const JOURNEY_ROUTE = '/pages/journey/journey'
const PROFILE_ROUTE = '/pages/profile/profile'

const LEGEND_ITEMS = Object.freeze([
  Object.freeze({ id: 'medication', label: '用药' }),
  Object.freeze({ id: 'examination', label: '检查' }),
  Object.freeze({ id: 'treatment', label: '治疗' }),
  Object.freeze({ id: 'surgery', label: '手术' }),
  Object.freeze({ id: 'emotion', label: '情绪' })
])

function pad(value) {
  return String(value).padStart(2, '0')
}

function localDate(timestamp) {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function isValidLocalDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00`)
  return Number.isFinite(date.getTime()) && localDate(date.getTime()) === value
}

function parts(value) {
  const [year, month, day] = value.split('-').map(Number)
  return { year, monthIndex: month - 1, day }
}

function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
}

function monthLabel(year, monthIndex) {
  return `${year}年${monthIndex + 1}月`
}

function ledgerCopy(dayMode) {
  if (dayMode === 'future') return {
    title: '这一天的安排',
    emptyTitle: '这一天还没有安排',
    emptyCopy: '有需要时，可以先记下未来的用药、检查、治疗或手术安排。'
  }
  if (dayMode === 'today') return {
    title: '今天的记录与安排',
    emptyTitle: '今天还没有记录或安排',
    emptyCopy: '想记的时候再写，不需要每天都完成。'
  }
  return {
    title: '这一天的记录',
    emptyTitle: '这一天还没有记录',
    emptyCopy: '想记的时候再写下一件已经发生的事，不需要每天都完成。'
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

function createTreatmentCalendarController(options = {}) {
  const journeyRepository = options.journeyRepository
  const healthRepository = options.healthRepository
  const reminderRepository = options.reminderRepository
  const petRepository = options.petRepository
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(requestedDate, petContext = {}) {
      const profileResult = await invoke(journeyRepository, 'getProfile', [], '暂时没能读取你的阶段记录，请重新加载。')
      if (!profileResult.ok) return profileResult
      const stage = STAGES.find((item) => item.id === profileResult.data?.stageId)
      if (!stage || !isAcceptedConsent(profileResult.data?.consent)) {
        return { ok: true, data: { redirectToOnboarding: true } }
      }

      const migrationResult = await invoke(healthRepository, 'migrateLegacyJourneyRecords', [], '旧记录迁移还没有完成，请重新加载。')
      if (!migrationResult.ok) return migrationResult
      const eventsResult = await invoke(healthRepository, 'listHealthEvents', [], '暂时没能读取治疗记录，请重新加载。')
      if (!eventsResult.ok) return eventsResult
      const remindersResult = reminderRepository
        ? await invoke(reminderRepository, 'listReminders', [], '暂时没能读取未来安排，请重新加载。')
        : { ok: true, data: [] }
      if (!remindersResult.ok) return remindersResult

      const currentTime = now()
      const today = localDate(currentTime)
      const selectedDate = isValidLocalDate(requestedDate) ? requestedDate : today
      const selectedParts = parts(selectedDate)
      const dayMode = calendarDayMode(selectedDate, today)
      let petFollow = null
      if (petRepository) {
        const petProfile = await invoke(petRepository, 'getProfile', [], '暂时没能读取宠物资料。')
        const petHistory = await invoke(petRepository, 'getDialogueHistory', [], '暂时没能读取陪伴记录。')
        if (petProfile.ok && petHistory.ok) {
          const task = buildPetTaskView(remindersResult.data, currentTime, petHistory.data.snoozedReminders)
            .find((item) => item.scheduledAt >= currentTime && item.scheduledAt <= currentTime + 24 * 60 * 60 * 1000)
          const petProgress = typeof petRepository.getProgress === 'function'
            ? await invoke(petRepository, 'getProgress', [], '暂时没能读取宠物成长。')
            : { ok: true, data: { processedEventIds: [] } }
          const recordReply = petContext.recordSaved
            ? selectPetReply({
              nickname: petProfile.data.nickname,
              intent: 'record-event',
              stageId: stage.id,
              eventType: petContext.eventType,
              taskState: null,
              feelingId: null,
              timeBand: new Date(currentTime).getHours() < 12 ? 'morning' : 'evening',
              recordCount: petProgress.ok && Array.isArray(petProgress.data.processedEventIds)
                ? petProgress.data.processedEventIds.length
                : 0
            }, { entries: petHistory.data.entries, now: currentTime })
            : null
          const copy = petContext.recordSaved && recordReply && recordReply.ok
            ? recordReply.data.text
            : task
              ? `${task.stateLabel}有一项${task.title}，可以先确认时间和地点。`
              : '这会儿没有要提醒的安排，我会安静待在这里。'
          petFollow = {
            nickname: petProfile.data.nickname,
            reducedMotion: petProfile.data.reducedMotion,
            copy,
            taskState: task ? task.taskState : 'quiet',
            recordSaved: Boolean(petContext.recordSaved),
            replyId: recordReply && recordReply.ok ? recordReply.data.replyId : ''
          }
        }
      }
      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          currentStage: stage,
          today,
          selectedDate,
          year: selectedParts.year,
          monthIndex: selectedParts.monthIndex,
          monthLabel: monthLabel(selectedParts.year, selectedParts.monthIndex),
          events: eventsResult.data,
          reminders: remindersResult.data,
          days: buildMonthGrid(
            selectedParts.year,
            selectedParts.monthIndex,
            eventsResult.data,
            selectedDate,
            today,
            remindersResult.data
          ),
          timeline: buildDayTimeline(eventsResult.data, selectedDate),
          reminderTimeline: buildReminderTimeline(remindersResult.data, selectedDate, currentTime),
          petFollow,
          dayMode,
          ...ledgerCopy(dayMode),
          migratedCount: migrationResult.data?.migrated || 0
        }
      }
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

function createTreatmentCalendarPageDefinition(options = {}) {
  const getJourney = typeof options.getJourneyRepository === 'function' ? options.getJourneyRepository : getJourneyRepository
  const getHealth = typeof options.getHealthEventRepository === 'function' ? options.getHealthEventRepository : getHealthEventRepository
  const getReminders = typeof options.getTreatmentReminderRepository === 'function'
    ? options.getTreatmentReminderRepository
    : getTreatmentReminderRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (value) => callWx('navigateTo', value)
  const reLaunch = typeof options.reLaunch === 'function' ? options.reLaunch : (value) => callWx('reLaunch', value)
  const now = typeof options.now === 'function' ? options.now : Date.now
  const getWxApi = typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)
  const initialToday = localDate(now())
  const initialParts = parts(initialToday)

  function renderMonth(page, year, monthIndex, selectedDate) {
    const dayMode = calendarDayMode(selectedDate, page.data.today)
    const copy = ledgerCopy(dayMode)
    page.setData({
      year,
      monthIndex,
      monthLabel: monthLabel(year, monthIndex),
      selectedDate,
      days: buildMonthGrid(year, monthIndex, page.data.events, selectedDate, page.data.today, page.data.reminders),
      timeline: buildDayTimeline(page.data.events, selectedDate),
      reminderTimeline: buildReminderTimeline(page.data.reminders, selectedDate, now()),
      dayMode,
      ...copy,
      canNext: true,
      addChoiceVisible: false
    })
  }

  function moveMonth(page, delta) {
    const shifted = shiftMonth(page.data.year, page.data.monthIndex, delta)
    if (!shifted) return
    const selectedDay = parts(page.data.selectedDate).day
    const day = Math.min(selectedDay, daysInMonth(shifted.year, shifted.monthIndex))
    const selectedDate = `${shifted.year}-${pad(shifted.monthIndex + 1)}-${pad(day)}`
    renderMonth(page, shifted.year, shifted.monthIndex, selectedDate)
  }

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      headerStyle: '',
      today: initialToday,
      selectedDate: initialToday,
      year: initialParts.year,
      monthIndex: initialParts.monthIndex,
      monthLabel: monthLabel(initialParts.year, initialParts.monthIndex),
      days: [],
      events: [],
      reminders: [],
      timeline: [],
      reminderTimeline: [],
      dayMode: 'today',
      title: '今天的记录与安排',
      emptyTitle: '今天还没有记录或安排',
      emptyCopy: '想记的时候再写，不需要每天都完成。',
      addChoiceVisible: false,
      currentStage: null,
      legendItems: LEGEND_ITEMS,
      canNext: true,
      weekdayLabels: ['一', '二', '三', '四', '五', '六', '日'],
      petFollow: null
    },

    onLoad(query = {}) {
      this._requestedDate = isValidLocalDate(query.date) ? query.date : initialToday
      this._petContext = {
        recordSaved: query.petReply === 'record-saved',
        eventType: typeof query.eventType === 'string' ? query.eventType : ''
      }
      const headerTopPx = resolveHeaderTopPx(getWxApi())
      if (headerTopPx !== null) this.setData({ headerStyle: `padding-top: ${headerTopPx}px;` })
    },

    onShow() {
      this.loadCalendar(this._requestedDate || this.data.selectedDate)
      this._requestedDate = ''
    },

    onHide() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    async loadCalendar(requestedDate) {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', errorMessage: '' })
      const controller = createTreatmentCalendarController({
        journeyRepository: getJourney(),
        healthRepository: getHealth(),
        reminderRepository: getReminders(),
        petRepository: getPet(),
        now
      })
      const result = await controller.load(requestedDate, this._petContext || {})
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        reLaunch({ url: ONBOARDING_ROUTE })
        return
      }
      this.setData({
        ...result.data,
        viewState: 'ready',
        errorMessage: '',
        canNext: true,
        addChoiceVisible: false
      })
      const petContext = this._petContext
      this._petContext = null
      if (petContext && petContext.recordSaved && result.data.petFollow?.replyId) {
        await invoke(getPet(), 'recordReply', [result.data.petFollow.replyId], '这次回应暂时没有记录。')
      }
    },

    onRetry() {
      this.loadCalendar(this.data.selectedDate)
    },

    onDismissPetFollow() {
      this.setData({ petFollow: null })
    },

    onPreviousMonth() {
      moveMonth(this, -1)
    },

    onNextMonth() {
      moveMonth(this, 1)
    },

    onToday() {
      const todayParts = parts(this.data.today)
      renderMonth(this, todayParts.year, todayParts.monthIndex, this.data.today)
    },

    onDaySelect(event) {
      const selectedDate = event?.currentTarget?.dataset?.date
      if (!isValidLocalDate(selectedDate)) return
      const selectedParts = parts(selectedDate)
      renderMonth(this, selectedParts.year, selectedParts.monthIndex, selectedDate)
    },

    onAdd() {
      if (this.data.selectedDate > this.data.today) {
        navigateTo({ url: `${REMINDER_ROUTE}?date=${encodeURIComponent(this.data.selectedDate)}` })
        return
      }
      if (this.data.selectedDate === this.data.today) {
        this.setData({ addChoiceVisible: true })
        return
      }
      navigateTo({ url: `${RECORD_ROUTE}?date=${encodeURIComponent(this.data.selectedDate)}` })
    },

    onCloseAddChoice() {
      this.setData({ addChoiceVisible: false })
    },

    onChoiceStay() {},

    onAddRecord() {
      this.setData({ addChoiceVisible: false })
      navigateTo({ url: `${RECORD_ROUTE}?date=${encodeURIComponent(this.data.selectedDate)}` })
    },

    onAddReminder() {
      this.setData({ addChoiceVisible: false })
      navigateTo({ url: `${REMINDER_ROUTE}?date=${encodeURIComponent(this.data.selectedDate)}` })
    },

    onEventSelect(event) {
      const eventId = event?.currentTarget?.dataset?.eventId
      if (typeof eventId !== 'string' || !eventId) return
      navigateTo({ url: `${DETAIL_ROUTE}?eventId=${encodeURIComponent(eventId)}` })
    },

    onReminderSelect(event) {
      const reminderId = event?.currentTarget?.dataset?.reminderId
      if (typeof reminderId !== 'string' || !reminderId) return
      navigateTo({ url: `${REMINDER_DETAIL_ROUTE}?reminderId=${encodeURIComponent(reminderId)}` })
    },

    onNavSelect(event) {
      const id = event?.detail?.id
      if (id === 'journey') reLaunch({ url: JOURNEY_ROUTE })
      if (id === 'profile') reLaunch({ url: PROFILE_ROUTE })
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createTreatmentCalendarPageDefinition()))

module.exports = {
  DETAIL_ROUTE,
  LEGEND_ITEMS,
  RECORD_ROUTE,
  REMINDER_DETAIL_ROUTE,
  REMINDER_ROUTE,
  createTreatmentCalendarController,
  createTreatmentCalendarPageDefinition,
  isValidLocalDate,
  localDate,
  monthLabel
}
