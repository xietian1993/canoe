const { isAcceptedConsent } = require('../../domain/consent')
const { STAGES } = require('../../domain/stages')
const {
  TYPE_LABELS,
  buildDayTimeline,
  buildMonthGrid,
  shiftMonth
} = require('../../domain/treatment-calendar')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { resolveHeaderTopPx } = require('../../utils/safe-area')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'
const RECORD_ROUTE = '/pages/treatment-record/treatment-record'
const DETAIL_ROUTE = '/pages/treatment-record-detail/treatment-record-detail'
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
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(requestedDate) {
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

      const today = localDate(now())
      const selectedDate = isValidLocalDate(requestedDate) && requestedDate <= today ? requestedDate : today
      const selectedParts = parts(selectedDate)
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
          days: buildMonthGrid(
            selectedParts.year,
            selectedParts.monthIndex,
            eventsResult.data,
            selectedDate,
            today
          ),
          timeline: buildDayTimeline(eventsResult.data, selectedDate),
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
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (value) => callWx('navigateTo', value)
  const reLaunch = typeof options.reLaunch === 'function' ? options.reLaunch : (value) => callWx('reLaunch', value)
  const now = typeof options.now === 'function' ? options.now : Date.now
  const getWxApi = typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)
  const initialToday = localDate(now())
  const initialParts = parts(initialToday)

  function renderMonth(page, year, monthIndex, selectedDate) {
    const todayParts = parts(page.data.today)
    const canNext = year < todayParts.year || (year === todayParts.year && monthIndex < todayParts.monthIndex)
    page.setData({
      year,
      monthIndex,
      monthLabel: monthLabel(year, monthIndex),
      selectedDate,
      days: buildMonthGrid(year, monthIndex, page.data.events, selectedDate, page.data.today),
      timeline: buildDayTimeline(page.data.events, selectedDate),
      canNext
    })
  }

  function moveMonth(page, delta) {
    const shifted = shiftMonth(page.data.year, page.data.monthIndex, delta)
    if (!shifted) return
    const todayParts = parts(page.data.today)
    if (shifted.year > todayParts.year || (shifted.year === todayParts.year && shifted.monthIndex > todayParts.monthIndex)) return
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
      timeline: [],
      currentStage: null,
      legendItems: LEGEND_ITEMS,
      canNext: false,
      weekdayLabels: ['一', '二', '三', '四', '五', '六', '日']
    },

    onLoad(query = {}) {
      this._requestedDate = isValidLocalDate(query.date) ? query.date : initialToday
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
        journeyRepository: getJourney(), healthRepository: getHealth(), now
      })
      const result = await controller.load(requestedDate)
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        reLaunch({ url: ONBOARDING_ROUTE })
        return
      }
      const todayParts = parts(result.data.today)
      this.setData({
        ...result.data,
        viewState: 'ready',
        errorMessage: '',
        canNext: result.data.year < todayParts.year
          || (result.data.year === todayParts.year && result.data.monthIndex < todayParts.monthIndex)
      })
    },

    onRetry() {
      this.loadCalendar(this.data.selectedDate)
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
      if (!isValidLocalDate(selectedDate) || selectedDate > this.data.today) return
      const selectedParts = parts(selectedDate)
      renderMonth(this, selectedParts.year, selectedParts.monthIndex, selectedDate)
    },

    onAdd() {
      navigateTo({ url: `${RECORD_ROUTE}?date=${encodeURIComponent(this.data.selectedDate)}` })
    },

    onEventSelect(event) {
      const eventId = event?.currentTarget?.dataset?.eventId
      if (typeof eventId !== 'string' || !eventId) return
      navigateTo({ url: `${DETAIL_ROUTE}?eventId=${encodeURIComponent(eventId)}` })
    },

    onNavSelect(event) {
      const id = event?.detail?.id
      if (id === 'journey') reLaunch({ url: JOURNEY_ROUTE })
      if (id === 'profile') reLaunch({ url: PROFILE_ROUTE })
    }
  }
}

if (typeof Page === 'function') Page(createTreatmentCalendarPageDefinition())

module.exports = {
  DETAIL_ROUTE,
  LEGEND_ITEMS,
  RECORD_ROUTE,
  createTreatmentCalendarController,
  createTreatmentCalendarPageDefinition,
  isValidLocalDate,
  localDate,
  monthLabel
}
