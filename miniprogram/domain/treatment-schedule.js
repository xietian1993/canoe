const TREATMENT_TYPES = Object.freeze([
  'chemotherapy',
  'radiotherapy',
  'targeted',
  'endocrine',
  'immunotherapy',
  'other'
])

const SCHEDULE_KINDS = Object.freeze(['interval', 'weekdays', 'daily', 'explicit-dates'])
const MAX_PLAN_SPAN_DAYS = 3653
const MATERIALIZATION_WINDOW_DAYS = 90

function pad(value) {
  return String(value).padStart(2, '0')
}

function validateLocalDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function dateOrdinal(value) {
  const [year, month, day] = value.split('-').map(Number)
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000)
}

function addLocalDays(value, amount) {
  if (!validateLocalDate(value) || !Number.isInteger(amount)) return null
  const date = new Date((dateOrdinal(value) + amount) * 86400000)
  if (date.getUTCFullYear() < 0 || date.getUTCFullYear() > 9999) return null
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function failure(code) {
  return { ok: false, error: { code } }
}

function normalizeWeekdays(value) {
  if (!Array.isArray(value)) return null
  const weekdays = [...new Set(value)]
  if (!weekdays.length || weekdays.some((weekday) => !Number.isInteger(weekday) || weekday < 0 || weekday > 6)) return null
  return weekdays.sort((left, right) => left - right)
}

function normalizedExplicitDates(value) {
  if (!Array.isArray(value) || !value.length || value.some((date) => !validateLocalDate(date))) return null
  return [...new Set(value)].sort()
}

function validateEnd(scheduleEnd) {
  if (!scheduleEnd || typeof scheduleEnd !== 'object') return { error: 'SCHEDULE_END_REQUIRED' }
  if (scheduleEnd.kind === 'start-only') return { kind: 'start-only' }
  if (scheduleEnd.kind === 'count') {
    if (!Number.isInteger(scheduleEnd.count) || scheduleEnd.count < 1) return { error: 'INVALID_SCHEDULE_COUNT' }
    return { kind: 'count', count: scheduleEnd.count }
  }
  if (scheduleEnd.kind === 'end-date') {
    if (!validateLocalDate(scheduleEnd.endDate)) return { error: 'INVALID_END_DATE' }
    return { kind: 'end-date', endDate: scheduleEnd.endDate }
  }
  return { error: 'INVALID_SCHEDULE_END' }
}

function inPlanSpan(startDate, date) {
  return date <= maxPlanEndDate(startDate)
}

function maxPlanEndDate(startDate) {
  const [year, month, day] = startDate.split('-').map(Number)
  const endYear = year + 10
  if (endYear > 9999) return '9999-12-31'
  const lastDay = new Date(Date.UTC(endYear, month, 0)).getUTCDate()
  return `${endYear}-${pad(month)}-${pad(Math.min(day, lastDay))}`
}

function dateWeekday(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

function pushDate(dates, startDate, date) {
  if (!inPlanSpan(startDate, date)) return false
  dates.push(date)
  return true
}

function buildRegularDates(startDate, rule, scheduleEnd) {
  if (scheduleEnd.kind === 'start-only') return { dates: [startDate] }
  const dates = []
  const maxDate = maxPlanEndDate(startDate)
  const shouldInclude = (date) => {
    if (scheduleEnd.kind === 'count') return dates.length < scheduleEnd.count
    return date <= scheduleEnd.endDate
  }
  const addCandidate = (date) => {
    if (!shouldInclude(date)) return 'end'
    if (date > maxDate) return 'span'
    pushDate(dates, startDate, date)
    return 'added'
  }

  if (rule.kind === 'daily' || rule.kind === 'interval') {
    const step = rule.kind === 'daily' ? 1 : rule.everyDays
    let candidate = startDate
    while (true) {
      const state = addCandidate(candidate)
      if (state === 'end') return { dates }
      if (state === 'span') return { error: 'MAX_PLAN_SPAN_EXCEEDED' }
      if (scheduleEnd.kind === 'count' && dates.length === scheduleEnd.count) return { dates }
      if (scheduleEnd.kind === 'end-date' && candidate === scheduleEnd.endDate) return { dates }
      candidate = addLocalDays(candidate, step)
      if (!candidate) return { error: 'MAX_PLAN_SPAN_EXCEEDED' }
    }
  }

  let candidate = startDate
  while (true) {
    if (scheduleEnd.kind === 'end-date' && candidate > scheduleEnd.endDate) return { dates }
    if (candidate > maxDate) return { error: 'MAX_PLAN_SPAN_EXCEEDED' }
    if (rule.weekdays.includes(dateWeekday(candidate))) {
      const state = addCandidate(candidate)
      if (state === 'end') return { dates }
      if (scheduleEnd.kind === 'count' && dates.length === scheduleEnd.count) return { dates }
    }
    if (scheduleEnd.kind === 'end-date' && candidate === scheduleEnd.endDate) return { dates }
    candidate = addLocalDays(candidate, 1)
    if (!candidate) return { error: 'MAX_PLAN_SPAN_EXCEEDED' }
  }
}

function buildSchedule(input) {
  if (!input || typeof input !== 'object') return failure('INVALID_SCHEDULE_INPUT')
  if (!validateLocalDate(input.startDate)) return failure('INVALID_LOCAL_DATE')
  const rule = input.scheduleRule
  if (!rule || typeof rule !== 'object' || !SCHEDULE_KINDS.includes(rule.kind)) return failure('INVALID_SCHEDULE_RULE')

  if (rule.kind === 'explicit-dates') {
    const dates = normalizedExplicitDates(rule.dates)
    if (!dates) return failure('INVALID_EXPLICIT_DATES')
    if (dates.some((date) => !inPlanSpan(input.startDate, date) || date < input.startDate)) return failure('MAX_PLAN_SPAN_EXCEEDED')
    return success(dates)
  }

  const scheduleEnd = validateEnd(input.scheduleEnd)
  if (scheduleEnd.error) return failure(scheduleEnd.error)
  if (scheduleEnd.kind === 'end-date') {
    if (scheduleEnd.endDate < input.startDate) return failure('INVALID_END_DATE')
    if (!inPlanSpan(input.startDate, scheduleEnd.endDate)) return failure('MAX_PLAN_SPAN_EXCEEDED')
  }

  let normalizedRule
  if (rule.kind === 'interval') {
    if (!Number.isInteger(rule.everyDays) || rule.everyDays < 1) return failure('INVALID_INTERVAL')
    normalizedRule = { kind: 'interval', everyDays: rule.everyDays }
  } else if (rule.kind === 'weekdays') {
    const weekdays = normalizeWeekdays(rule.weekdays)
    if (!weekdays) return failure('INVALID_WEEKDAYS')
    normalizedRule = { kind: 'weekdays', weekdays }
  } else {
    normalizedRule = { kind: 'daily' }
  }

  const generated = buildRegularDates(input.startDate, normalizedRule, scheduleEnd)
  if (generated.error) return failure(generated.error)
  if (!generated.dates.length) return failure('SCHEDULE_HAS_NO_DATES')
  return success(generated.dates)
}

function success(dates) {
  return {
    ok: true,
    data: {
      dates,
      totalCount: dates.length,
      firstDate: dates[0] || null,
      lastDate: dates.at(-1) || null
    }
  }
}

function buildSchedulePreview(input, options = {}) {
  const result = buildSchedule(input)
  if (!result.ok) return result
  const page = Number.isInteger(options.page) && options.page > 0 ? options.page : 1
  const pageSize = Number.isInteger(options.pageSize) && options.pageSize > 0 ? options.pageSize : MATERIALIZATION_WINDOW_DAYS
  const totalPages = Math.max(1, Math.ceil(result.data.totalCount / pageSize))
  const start = (page - 1) * pageSize
  return {
    ok: true,
    data: {
      ...result.data,
      dates: result.data.dates.slice(start, start + pageSize),
      page,
      pageSize,
      totalPages
    }
  }
}

function sliceScheduleWindow(schedule, fromDate, toDate) {
  if (!schedule || !Array.isArray(schedule.dates) || !validateLocalDate(fromDate) || !validateLocalDate(toDate) || fromDate > toDate) return []
  const windowEnd = addLocalDays(fromDate, MATERIALIZATION_WINDOW_DAYS - 1) || '9999-12-31'
  const effectiveToDate = toDate < windowEnd ? toDate : windowEnd
  return schedule.dates
    .map((localDate, index) => ({ sequence: index + 1, localDate }))
    .filter((occurrence) => occurrence.localDate >= fromDate && occurrence.localDate <= effectiveToDate)
}

module.exports = {
  TREATMENT_TYPES,
  SCHEDULE_KINDS,
  MAX_PLAN_SPAN_DAYS,
  MATERIALIZATION_WINDOW_DAYS,
  validateLocalDate,
  addLocalDays,
  buildSchedule,
  buildSchedulePreview,
  sliceScheduleWindow
}
