const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { isAcceptedConsent } = require('../../domain/consent')
const { STAGES } = require('../../domain/stages')
const { buildPetTaskView, selectPetReply } = require('../../domain/pet-companion')
const { buildCalendarItems, buildPetScheduleItems } = require('../../domain/calendar-item-view')
const { selectTreatmentCelebration } = require('../../domain/treatment-celebration')
const { isDeterministicTreatmentEventForOccurrence } = require('../../domain/treatment-plan')
const { MAX_PLAN_SPAN_DAYS, buildSchedulePreview } = require('../../domain/treatment-schedule')
const {
  buildDayTimeline,
  buildMonthGrid,
  buildReminderTimeline,
  buildUnifiedDayItems,
  calendarDayMode,
  normalizeUnifiedCalendarItems,
  shiftMonth
} = require('../../domain/treatment-calendar')
const {
  completeTreatmentOccurrence,
  reconcileTreatmentCompletions
} = require('../../services/treatment-plan-completion')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { getTreatmentReminderRepository } = require('../../repositories/treatment-reminder-repository')
const { getTreatmentPlanRepository } = require('../../repositories/treatment-plan-repository')
const { getPetRepository } = require('../../repositories/pet-repository')
const { resolveHeaderTopPx } = require('../../utils/safe-area')
const { resolvePrimaryNavigation, resolvePrimaryDestination } = require('../../domain/primary-navigation')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'
const AWARENESS_ROUTE = '/pages/breast-awareness/breast-awareness'
const RECORD_ROUTE = '/pages/treatment-record/treatment-record'
const DETAIL_ROUTE = '/pages/treatment-record-detail/treatment-record-detail'
const REMINDER_ROUTE = '/pages/treatment-reminder/treatment-reminder'
const REMINDER_DETAIL_ROUTE = '/pages/treatment-reminder-detail/treatment-reminder-detail'
const JOURNEY_ROUTE = '/pages/journey/journey'
const PROFILE_ROUTE = '/pages/profile/profile'
const PLAN_HISTORY_ROUTE = '/pages/treatment-plan-history/treatment-plan-history'
const COMPLETE_SCHEDULE_PAGE_SIZE = MAX_PLAN_SPAN_DAYS + 1
const ACTIONABLE_OCCURRENCE_STATES = new Set(['pending', 'needs-review'])
const TERMINAL_OCCURRENCE_STATES = new Set(['completed', 'skipped', 'cancelled'])

const LEGEND_ITEMS = Object.freeze([
  Object.freeze({ id: 'medication', label: '用药' }),
  Object.freeze({ id: 'examination', label: '检查' }),
  Object.freeze({ id: 'treatment', label: '治疗' }),
  Object.freeze({ id: 'surgery', label: '手术' }),
  Object.freeze({ id: 'emotion', label: '情绪' })
])

function logicalScheduleProgress(plan, occurrences) {
  let schedule
  try {
    schedule = buildSchedulePreview(plan, { page: 1, pageSize: COMPLETE_SCHEDULE_PAGE_SIZE })
  } catch (error) {
    return null
  }
  if (!schedule.ok
    || schedule.data.totalPages !== 1
    || schedule.data.dates.length !== schedule.data.totalCount) return null

  const logicalDates = new Set(schedule.data.dates)
  const statesByLogicalDate = new Map(schedule.data.dates.map((date) => [date, []]))
  for (const occurrence of occurrences) {
    if (!occurrence || occurrence.planId !== plan.planId) continue
    const logicalDate = logicalDates.has(occurrence.plannedDate)
      ? occurrence.plannedDate
      : (logicalDates.has(occurrence.scheduledDate) ? occurrence.scheduledDate : null)
    if (logicalDate) statesByLogicalDate.get(logicalDate).push(occurrence.state)
  }

  let completedCount = 0
  let remainingCount = 0
  for (const states of statesByLogicalDate.values()) {
    if (states.includes('completed')) completedCount += 1
    if (states.some((state) => ACTIONABLE_OCCURRENCE_STATES.has(state))
      || !states.some((state) => TERMINAL_OCCURRENCE_STATES.has(state))) remainingCount += 1
  }
  return { completedCount, remainingCount, totalCount: schedule.data.totalCount }
}

const MILESTONE_CELEBRATIONS = new Set(['first', 'half', 'final'])

function celebrationCopy(kind) {
  if (kind === 'first') return '第一次确认的治疗安排已经记录好了，今天也可以慢慢休息。'
  if (kind === 'half') return '已经记录到这套安排的一半，今天这一步也收好了。'
  if (kind === 'final') return '这套安排中最后一次确认也记录好了，先照顾好自己。'
  return '今天这一步已经记录好了，要休息一会儿也可以。'
}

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

function monthGridBounds(year, monthIndex) {
  const first = new Date(year, monthIndex, 1)
  const offset = (first.getDay() + 6) % 7
  const from = new Date(year, monthIndex, 1 - offset)
  const to = new Date(year, monthIndex, 42 - offset)
  return { fromDate: localDate(from.getTime()), toDate: localDate(to.getTime()) }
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
  const treatmentPlanRepository = options.treatmentPlanRepository
  const petRepository = options.petRepository
  const reconcileCompletions = typeof options.reconcileTreatmentCompletions === 'function'
    ? options.reconcileTreatmentCompletions
    : reconcileTreatmentCompletions
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(requestedDate, petContext = {}) {
      const profileResult = await invoke(journeyRepository, 'getProfile', [], '暂时没能读取你的阶段记录，请重新加载。')
      if (!profileResult.ok) return profileResult
      if (!isAcceptedConsent(profileResult.data?.consent)) {
        return { ok: true, data: { redirectToOnboarding: true } }
      }
      const modeResult = journeyRepository && typeof journeyRepository.getExperienceMode === 'function'
        ? await invoke(journeyRepository, 'getExperienceMode', [], '暂时没能读取使用方向，请重新加载。')
        : { ok: true, data: 'care-journey' }
      if (!modeResult.ok) return modeResult
      const navigation = resolvePrimaryNavigation(modeResult.data)
      if (!navigation.ok) return navigation
      if (navigation.data.mode === 'awareness') {
        return { ok: true, data: { redirectToAwareness: true } }
      }
      const stage = STAGES.find((item) => item.id === profileResult.data?.stageId)
      if (!stage) {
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
      let plans = []
      let occurrences = []
      let planWarning = ''
      let planDataState = treatmentPlanRepository ? 'ready' : 'unavailable'
      if (treatmentPlanRepository) {
        let reconciliation
        try {
          reconciliation = await reconcileCompletions({
            healthEvents: { listHealthEvents: async () => eventsResult },
            treatmentPlans: treatmentPlanRepository
          })
        } catch (error) {
          reconciliation = null
        }
        if (!reconciliation || !reconciliation.ok) {
          planWarning = reconciliation?.error?.message || '治疗方案暂时没有同步，现有记录与手工安排仍可查看。'
          planDataState = 'degraded'
        } else {
          const plansResult = await invoke(
            treatmentPlanRepository,
            'listPlans',
            [{ includeInactive: true }],
            '治疗方案暂时没有读取到，现有记录与手工安排仍可查看。'
          )
          if (!plansResult.ok) {
            planWarning = plansResult.error.message
            planDataState = 'degraded'
          } else {
            const bounds = monthGridBounds(selectedParts.year, selectedParts.monthIndex)
            const occurrencesResult = await invoke(
              treatmentPlanRepository,
              'listOccurrences',
              [{ ...bounds, today, includeInactive: true }],
              '治疗安排暂时没有读取到，现有记录与手工安排仍可查看。'
            )
            if (!occurrencesResult.ok) {
              planWarning = occurrencesResult.error.message
              planDataState = 'degraded'
            }
            else {
              plans = plansResult.data
              occurrences = occurrencesResult.data
            }
          }
        }
      }
      const rawCalendarItems = buildCalendarItems({
        events: eventsResult.data,
        reminders: remindersResult.data.map((reminder) => ({
          ...reminder,
          deletedAt: reminder.deletedAt ?? null
        })),
        plans,
        occurrences,
        now: currentTime
      })
      const calendarItems = normalizeUnifiedCalendarItems(rawCalendarItems)
      let petFollow = null
      if (petRepository) {
        const petProfile = await invoke(petRepository, 'getProfile', [], '暂时没能读取宠物资料。')
        const petHistory = await invoke(petRepository, 'getDialogueHistory', [], '暂时没能读取陪伴记录。')
        if (petProfile.ok && petHistory.ok) {
          const taskInputs = buildPetScheduleItems(rawCalendarItems).map((item) => ({
            taskId: item.itemId,
            sourceKind: item.sourceKind === 'reminder' ? 'manual-reminder' : item.sourceKind,
            sourceId: item.sourceId,
            eventType: item.eventType,
            scheduledAt: item.sortTimestamp,
            localDate: item.localDate,
            localTime: item.localTime,
            status: 'active',
            taskState: item.taskState,
            labelSnapshot: item.labelSnapshot
          }))
          const task = buildPetTaskView(taskInputs, currentTime, petHistory.data.snoozedReminders)
            .find((item) => item.taskState === 'today'
              || (item.taskState === 'future' && item.scheduledAt <= currentTime + 24 * 60 * 60 * 1000))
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
            replyId: recordReply && recordReply.ok ? recordReply.data.replyId : '',
            motion: petContext.recordSaved ? 'gentle-nod' : 'look-task',
            motionRun: 0
          }
        }
      }
      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          redirectToAwareness: false,
          experienceMode: navigation.data.mode,
          currentStage: stage,
          today,
          selectedDate,
          year: selectedParts.year,
          monthIndex: selectedParts.monthIndex,
          monthLabel: monthLabel(selectedParts.year, selectedParts.monthIndex),
          events: eventsResult.data,
          reminders: remindersResult.data,
          plans,
          occurrences,
          items: calendarItems,
          dayItems: buildUnifiedDayItems(calendarItems, selectedDate),
          planWarning,
          planDataState,
          days: buildMonthGrid(
            selectedParts.year,
            selectedParts.monthIndex,
            eventsResult.data,
            selectedDate,
            today,
            remindersResult.data,
            calendarItems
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
  const getPlans = typeof options.getTreatmentPlanRepository === 'function'
    ? options.getTreatmentPlanRepository
    : getTreatmentPlanRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const completeOccurrence = typeof options.completeTreatmentOccurrence === 'function'
    ? options.completeTreatmentOccurrence
    : completeTreatmentOccurrence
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
      days: buildMonthGrid(year, monthIndex, page.data.events, selectedDate, page.data.today, page.data.reminders, page.data.items),
      timeline: buildDayTimeline(page.data.events, selectedDate),
      reminderTimeline: buildReminderTimeline(page.data.reminders, selectedDate, now()),
      dayItems: buildUnifiedDayItems(page.data.items, selectedDate),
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
    return typeof page.loadCalendar === 'function'
      ? page.loadCalendar(selectedDate)
      : renderMonth(page, shifted.year, shifted.monthIndex, selectedDate)
  }

  function historyUrl(occurrence) {
    return `${PLAN_HISTORY_ROUTE}?planId=${encodeURIComponent(occurrence.planId)}&origin=calendar`
  }

  function convergedCompletion(page, occurrenceId, eventId) {
    const occurrence = page.data.occurrences.find((item) => item.occurrenceId === occurrenceId)
    const event = page.data.events.find((item) => item.eventId === eventId)
    return isDeterministicTreatmentEventForOccurrence(occurrence, event)
  }

  async function celebrationForCompletion(page, occurrenceId) {
    const occurrence = page.data.occurrences.find((item) => item.occurrenceId === occurrenceId)
    if (!occurrence
      || occurrence.state !== 'completed'
      || occurrence.completionSource !== 'today'
      || occurrence.actualDate !== localDate(now())) return null
    const plan = page.data.plans.find((item) => item.planId === occurrence.planId)
    if (!plan || plan.status !== 'active') return null
    const repository = getPlans()
    const [occurrencesResult, seenResult] = await Promise.all([
      invoke(repository, 'listOccurrences', [{ planId: plan.planId, includeInactive: true, today: localDate(now()) }], '这次反馈状态暂时没有读取。'),
      invoke(repository, 'getCelebrationState', [plan.planId], '这次反馈状态暂时没有读取。')
    ])
    if (!occurrencesResult.ok || !seenResult.ok) {
      page.setData({ actionNotice: '治疗记录已经保存，这次反馈状态暂时没有读取，因此没有重复播放动画。' })
      return null
    }
    const progress = logicalScheduleProgress(plan, occurrencesResult.data)
    if (!progress) return null
    const selected = selectTreatmentCelebration({
      occurrenceId,
      completedCount: progress.completedCount,
      totalCount: progress.totalCount,
      remainingCount: progress.remainingCount,
      endedBy: 'completed',
      isCompletionAction: true,
      isHistoryBackfill: false,
      seen: seenResult.data
    })
    return selected ? { ...selected, planId: plan.planId, occurrenceId } : null
  }

  function setDataAfterRender(page, patch) {
    if (typeof page.setData !== 'function') return Promise.resolve()
    return new Promise((resolve) => page.setData(patch, resolve))
  }

  async function renderCelebration(page, feedback) {
    if (!feedback || !feedback.key || !feedback.planId || !feedback.occurrenceId) return null
    if (!page._celebrationKeys) page._celebrationKeys = new Set()
    if (page._celebrationKeys.has(feedback.key)) return null
    page._celebrationKeys.add(feedback.key)
    const currentPetFollow = page.data.petFollow || {}
    const reducedMotion = Boolean(currentPetFollow.reducedMotion)
    const motion = MILESTONE_CELEBRATIONS.has(feedback.kind)
      ? 'treatment-milestone'
      : 'treatment-celebrate'
    const motionRun = Math.max(
      Number.isSafeInteger(page._celebrationMotionRun) ? page._celebrationMotionRun : 0,
      Number.isSafeInteger(currentPetFollow.motionRun) ? currentPetFollow.motionRun : 0
    ) + 1
    page._celebrationMotionRun = motionRun
    const celebration = {
      kind: feedback.kind,
      key: feedback.key,
      planId: feedback.planId,
      occurrenceId: feedback.occurrenceId,
      reducedMotion
    }
    await setDataAfterRender(page, {
      celebration,
      petFollow: {
        ...currentPetFollow,
        nickname: currentPetFollow.nickname || '小舟',
        reducedMotion,
        copy: celebrationCopy(feedback.kind),
        taskState: 'today',
        recordSaved: true,
        occurrenceId: feedback.occurrenceId,
        replyId: '',
        motion: reducedMotion ? 'breathe' : motion,
        motionRun
      }
    })
    const acknowledged = await invoke(
      getPlans(),
      'markCelebrated',
      [feedback.planId, feedback.key],
      '这次反馈状态暂时没有保存。'
    )
    if (!acknowledged.ok) {
      page.setData({ actionNotice: '回应已经显示，但这次反馈状态暂时没有保存；本次打开不会重复播放。' })
    }
    return acknowledged
  }

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      experienceMode: '',
      headerStyle: '',
      today: initialToday,
      selectedDate: initialToday,
      year: initialParts.year,
      monthIndex: initialParts.monthIndex,
      monthLabel: monthLabel(initialParts.year, initialParts.monthIndex),
      days: [],
      events: [],
      reminders: [],
      plans: [],
      occurrences: [],
      items: [],
      dayItems: [],
      timeline: [],
      reminderTimeline: [],
      planWarning: '',
      actionError: '',
      actionNotice: '',
      pendingOccurrenceId: '',
      occurrenceAction: null,
      dayMode: 'today',
      title: '今天的记录与安排',
      emptyTitle: '今天还没有记录或安排',
      emptyCopy: '想记的时候再写，不需要每天都完成。',
      addChoiceVisible: false,
      currentStage: null,
      legendItems: LEGEND_ITEMS,
      canNext: true,
      weekdayLabels: ['一', '二', '三', '四', '五', '六', '日'],
      petFollow: null,
      celebration: null
    },

    onLoad(query = {}) {
      this._requestedDate = isValidLocalDate(query.date) ? query.date : initialToday
      this._requestedOccurrenceId = typeof query.occurrenceId === 'string' ? query.occurrenceId : ''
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
      this._celebrationRevision = (this._celebrationRevision || 0) + 1
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
      this._celebrationRevision = (this._celebrationRevision || 0) + 1
    },

    async loadCalendar(requestedDate) {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this._celebrationRevision = (this._celebrationRevision || 0) + 1
      this.setData({ viewState: 'loading', errorMessage: '', celebration: null })
      const controller = createTreatmentCalendarController({
        journeyRepository: getJourney(),
        healthRepository: getHealth(),
        reminderRepository: getReminders(),
        treatmentPlanRepository: getPlans(),
        petRepository: getPet(),
        now
      })
      const result = await controller.load(requestedDate, this._petContext || {})
      if (token !== this._loadToken) return null
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return result
      }
      if (result.data.redirectToAwareness) {
        reLaunch({ url: AWARENESS_ROUTE })
        return result
      }
      if (result.data.redirectToOnboarding) {
        reLaunch({ url: ONBOARDING_ROUTE })
        return result
      }
      this.setData({
        ...result.data,
        viewState: 'ready',
        errorMessage: '',
        canNext: true,
        addChoiceVisible: false
      })
      if (this._requestedOccurrenceId) {
        const target = result.data.items.find((item) => (
          item.sourceKind === 'treatment-plan' && item.sourceId === this._requestedOccurrenceId
        ))
        this._requestedOccurrenceId = ''
        if (target) {
          const targetParts = parts(target.localDate)
          renderMonth(this, targetParts.year, targetParts.monthIndex, target.localDate)
        }
      }
      const petContext = this._petContext
      this._petContext = null
      if (petContext && petContext.recordSaved && result.data.petFollow?.replyId) {
        await invoke(getPet(), 'recordReply', [result.data.petFollow.replyId], '这次回应暂时没有记录。')
      }
      return result
    },

    onRetry() {
      this.loadCalendar(this.data.selectedDate)
    },

    onDismissPetFollow() {
      this._celebrationRevision = (this._celebrationRevision || 0) + 1
      this.setData({ petFollow: null, celebration: null })
    },

    showCelebration(feedback) {
      return renderCelebration(this, feedback)
    },

    onPetCelebrationMotionEnd(event) {
      const motion = event?.detail?.motion
      const motionRun = event?.detail?.motionRun
      if (!this.data.celebration
        || this.data.celebration.reducedMotion
        || !['treatment-celebrate', 'treatment-milestone'].includes(motion)
        || motionRun !== this.data.petFollow?.motionRun) return
      this.setData({
        celebration: null,
        petFollow: { ...this.data.petFollow, motion: 'breathe' }
      })
    },

    onPreviousMonth() {
      return moveMonth(this, -1)
    },

    onNextMonth() {
      return moveMonth(this, 1)
    },

    onToday() {
      return this.loadCalendar(this.data.today)
    },

    onDaySelect(event) {
      const selectedDate = event?.currentTarget?.dataset?.date
      if (!isValidLocalDate(selectedDate)) return
      const selectedParts = parts(selectedDate)
      if (selectedParts.year !== this.data.year || selectedParts.monthIndex !== this.data.monthIndex) {
        return this.loadCalendar(selectedDate)
      }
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

    onAdjustOccurrence(event) {
      const occurrenceId = event?.currentTarget?.dataset?.occurrenceId
      const occurrence = this.data.occurrences.find((item) => item.occurrenceId === occurrenceId)
      if (!occurrence) return
      this.setData({
        occurrenceAction: { occurrenceId, choice: 'reschedule', nextDate: occurrence.scheduledDate },
        actionError: '',
        actionNotice: ''
      })
    },

    onOccurrenceNotDone(event) {
      const occurrenceId = event?.currentTarget?.dataset?.occurrenceId
      const occurrence = this.data.occurrences.find((item) => item.occurrenceId === occurrenceId)
      if (!occurrence) return
      this.setData({
        occurrenceAction: { occurrenceId, choice: '', nextDate: occurrence.scheduledDate },
        actionError: '',
        actionNotice: ''
      })
    },

    onOccurrenceChoice(event) {
      if (!this.data.occurrenceAction) return
      const choice = event?.currentTarget?.dataset?.choice
      if (!['reschedule', 'skipped', 'cancelled'].includes(choice)) return
      this.setData({ occurrenceAction: { ...this.data.occurrenceAction, choice }, actionError: '' })
    },

    onOccurrenceDateChange(event) {
      const nextDate = event?.detail?.value
      if (!this.data.occurrenceAction || !isValidLocalDate(nextDate)) return
      this.setData({ occurrenceAction: { ...this.data.occurrenceAction, nextDate }, actionError: '' })
    },

    onCloseOccurrenceAction() {
      if (this._occurrenceActionPromise) return
      this.setData({ occurrenceAction: null, actionError: '' })
    },

    async onConfirmOccurrenceAction() {
      if (this._occurrenceActionPromise || !this.data.occurrenceAction) return this._occurrenceActionPromise
      const action = this.data.occurrenceAction
      const occurrence = this.data.occurrences.find((item) => item.occurrenceId === action.occurrenceId)
      if (!occurrence || !['reschedule', 'skipped', 'cancelled'].includes(action.choice)) {
        this.setData({ actionError: '请先选择这次安排如何处理。' })
        return null
      }
      if (action.choice === 'reschedule' && !isValidLocalDate(action.nextDate)) {
        this.setData({ actionError: '请选择新的日期。' })
        return null
      }
      const repository = getPlans()
      const pending = action.choice === 'reschedule'
        ? invoke(repository, 'rescheduleOccurrence', [occurrence.occurrenceId, action.nextDate, occurrence.revision], '这次安排暂时没有调整成功，请再试一次。')
        : invoke(repository, 'setOccurrenceState', [occurrence.occurrenceId, action.choice, occurrence.revision], '这次安排暂时没有更新成功，请再试一次。')
      this._occurrenceActionPromise = pending
      this.setData({ pendingOccurrenceId: occurrence.occurrenceId, actionError: '' })
      try {
        const result = await pending
        if (!result.ok) {
          if (result.error.code === 'REVISION_CONFLICT') {
            let reloaded
            try { reloaded = await this.loadCalendar(this.data.selectedDate) } catch (error) { reloaded = null }
            if (!reloaded?.ok || reloaded.data?.planDataState !== 'ready') {
              this.setData({
                occurrenceAction: null,
                actionError: '',
                actionNotice: '安排已经变化，暂时没能刷新。请重新打开后再处理。'
              })
              return result
            }
            const refreshed = this.data.occurrences.find((item) => item.occurrenceId === action.occurrenceId)
            if (!refreshed || !['pending', 'needs-review'].includes(refreshed.state)) {
              this.setData({ occurrenceAction: null, actionError: '', actionNotice: '这次安排已经更新，请查看最新状态。' })
              return result
            }
            this.setData({ actionError: '安排已经更新，请核对后再次确认。' })
            return result
          }
          this.setData({ actionError: result.error.message })
          return result
        }
        this.setData({ occurrenceAction: null, actionNotice: '这次安排已按你的选择更新。' })
        await this.loadCalendar(this.data.selectedDate)
        return result
      } finally {
        this._occurrenceActionPromise = null
        this.setData({ pendingOccurrenceId: '' })
      }
    },

    onConfirmOccurrence(event) {
      const occurrenceId = event?.currentTarget?.dataset?.occurrenceId
      if (typeof occurrenceId !== 'string' || !occurrenceId) return null
      const occurrence = this.data.occurrences.find((item) => item.occurrenceId === occurrenceId)
      if (!occurrence) return null
      if (occurrence.state !== 'pending' || occurrence.scheduledDate !== localDate(now())) {
        navigateTo({ url: historyUrl(occurrence) })
        return null
      }
      if (this._occurrenceCompletionPromise) return this._occurrenceCompletionPromise
      const pending = (async () => {
        this.setData({ pendingOccurrenceId: occurrenceId, actionError: '', actionNotice: '' })
        const result = await completeOccurrence({
          occurrenceId,
          actualDate: localDate(now()),
          completionSource: 'today'
        }, {
          treatmentPlans: getPlans(),
          healthEvents: getHealth(),
          pet: getPet(),
          now
        })
        const mayHaveConverged = Boolean(result?.ok && result.data?.occurrenceCompleted) || Boolean(result?.data?.eventSaved)
        let reloaded = null
        if (mayHaveConverged) {
          try { reloaded = await this.loadCalendar(this.data.selectedDate) } catch (error) { reloaded = null }
        }
        const converged = Boolean(reloaded?.ok
          && reloaded.data?.planDataState === 'ready'
          && convergedCompletion(this, occurrenceId, result?.data?.eventId))
        if (converged) {
          if (!this._feedbackOccurrenceIds) this._feedbackOccurrenceIds = new Set()
          if (!this._feedbackOccurrenceIds.has(occurrenceId)) {
            this._feedbackOccurrenceIds.add(occurrenceId)
            this.setData({
              petFollow: {
                nickname: this.data.petFollow?.nickname || '小舟',
                reducedMotion: Boolean(this.data.petFollow?.reducedMotion),
                copy: '今天这一步已经记录好了，要休息一会儿也可以。',
                taskState: 'today',
                recordSaved: true,
                occurrenceId,
                replyId: '',
                motion: 'gentle-nod',
                motionRun: 0
              }
            })
            const celebrationRevision = (this._celebrationRevision || 0) + 1
            this._celebrationRevision = celebrationRevision
            const feedback = await celebrationForCompletion(this, occurrenceId)
            if (feedback && celebrationRevision === this._celebrationRevision) {
              await renderCelebration(this, feedback)
            }
          }
          return result
        }
        this.setData({
          actionError: result?.data?.eventSaved
            ? '治疗记录已经保存，安排状态会在下次打开时继续修复。'
            : result?.error?.message || '这次治疗记录暂时没有保存成功，请再试一次。'
        })
        return result
      })()
      this._occurrenceCompletionPromise = pending
      return pending.finally(() => {
        this._occurrenceCompletionPromise = null
        this.setData({ pendingOccurrenceId: '' })
      })
    },

    onReviewOccurrence(event) {
      const occurrenceId = event?.currentTarget?.dataset?.occurrenceId
      const occurrence = this.data.occurrences.find((item) => item.occurrenceId === occurrenceId)
      if (occurrence) navigateTo({ url: historyUrl(occurrence) })
    },

    onRepairOccurrence(event) {
      const occurrenceId = event?.currentTarget?.dataset?.occurrenceId
      const occurrence = this.data.occurrences.find((item) => item.occurrenceId === occurrenceId)
      if (!occurrence || occurrence.state !== 'completed' || !isValidLocalDate(occurrence.actualDate)) return null
      if (this._occurrenceCompletionPromise) return this._occurrenceCompletionPromise
      const pending = (async () => {
        this.setData({ pendingOccurrenceId: occurrenceId, actionError: '', actionNotice: '' })
        const result = await completeOccurrence({
          occurrenceId,
          actualDate: occurrence.actualDate,
          completionSource: occurrence.completionSource === 'history-backfill' ? 'history-backfill' : 'today'
        }, {
          treatmentPlans: getPlans(), healthEvents: getHealth(), pet: getPet(), now
        })
        if (result?.ok) {
          let reloaded
          try { reloaded = await this.loadCalendar(this.data.selectedDate) } catch (error) { reloaded = null }
          this.setData({ actionNotice: reloaded?.ok ? '缺失的治疗记录已修复。' : '', actionError: reloaded?.ok ? '' : '记录已修复，请重新加载日历确认。' })
        } else this.setData({ actionError: result?.error?.message || '缺失记录暂时没有修复成功，请再试一次。' })
        return result
      })()
      this._occurrenceCompletionPromise = pending
      return pending.finally(() => {
        this._occurrenceCompletionPromise = null
        this.setData({ pendingOccurrenceId: '' })
      })
    },

    onNavSelect(event) {
      const destination = resolvePrimaryDestination(this.data.experienceMode, event?.detail?.id)
      if (!destination.ok || destination.data.id === 'record') return
      const methods = { navigateTo, reLaunch }
      const navigate = methods[destination.data.method]
      if (typeof navigate === 'function') navigate({ url: destination.data.route })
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
