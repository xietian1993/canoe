const { isStoredWeightRecord, summarizeSleepByWakeDate } = require('./wellness-record')

const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function pad(value) {
  return String(value).padStart(2, '0')
}

function isLocalDate(value) {
  if (typeof value !== 'string' || !LOCAL_DATE_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function localDateFor(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function buildLocalDateWindow(today, dayCount) {
  if (!isLocalDate(today) || !Number.isInteger(dayCount) || dayCount < 1) return []
  const [year, month, day] = today.split('-').map(Number)
  const cursor = new Date(year, month - 1, day)
  cursor.setDate(cursor.getDate() - dayCount + 1)
  const dates = []
  for (let index = 0; index < dayCount; index += 1) {
    dates.push(localDateFor(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return dates
}

function normalizedDates(dates) {
  return Array.isArray(dates) ? dates.filter(isLocalDate) : []
}

function buildSleepTrend(sessions, dates) {
  const summaries = new Map(summarizeSleepByWakeDate(sessions).map((entry) => [entry.localDate, entry]))
  return normalizedDates(dates).map((localDate) => {
    const summary = summaries.get(localDate)
    return summary
      ? { localDate, state: 'recorded', totalMinutes: summary.totalMinutes, segments: summary.segments.slice() }
      : { localDate, state: 'missing', totalMinutes: null, segments: [] }
  })
}

function preferredUnit(unit) {
  return unit === 'jin' ? 'jin' : 'kg'
}

function weightLabel(valueKg, unit) {
  const preferred = preferredUnit(unit)
  const value = preferred === 'jin' ? valueKg * 2 : valueKg
  return `${value.toFixed(1)} ${preferred === 'jin' ? '斤' : 'kg'}`
}

function buildWeightTrend(records, dates, unit) {
  const byDate = new Map()
  for (const record of (Array.isArray(records) ? records : []).filter(isStoredWeightRecord)) {
    byDate.set(record.localDate, record)
  }
  return normalizedDates(dates).map((localDate) => {
    const record = byDate.get(localDate)
    return record
      ? { localDate, state: 'recorded', value: record.valueKg, label: weightLabel(record.valueKg, unit) }
      : { localDate, state: 'missing', value: null, label: '未记录' }
  })
}

function canvasSize(width, height) {
  return {
    width: Number.isFinite(width) && width > 0 ? width : 1,
    height: Number.isFinite(height) && height > 0 ? height : 1
  }
}

function xFor(index, count, width, horizontalPadding) {
  if (count <= 1) return width / 2
  return horizontalPadding + index * ((width - horizontalPadding * 2) / (count - 1))
}

function buildSleepBarGeometry(series, width, height) {
  const size = canvasSize(width, height)
  const entries = Array.isArray(series) ? series : []
  const top = 16
  const bottom = 20
  const horizontalPadding = 12
  const plotHeight = Math.max(1, size.height - top - bottom)
  const recorded = entries.filter((entry) => entry?.state === 'recorded' && Number.isFinite(entry.totalMinutes) && entry.totalMinutes > 0)
  const maxMinutes = recorded.reduce((maximum, entry) => Math.max(maximum, entry.totalMinutes), 0)
  const slotWidth = Math.max(1, (size.width - horizontalPadding * 2) / Math.max(entries.length, 1))
  const barWidth = Math.max(1, Math.min(slotWidth * 0.62, 32))
  const bars = entries.flatMap((entry, index) => {
    if (entry?.state !== 'recorded' || !Number.isFinite(entry.totalMinutes) || entry.totalMinutes <= 0 || maxMinutes === 0) return []
    const barHeight = Math.max(1, plotHeight * entry.totalMinutes / maxMinutes)
    return [{
      localDate: entry.localDate,
      totalMinutes: entry.totalMinutes,
      x: horizontalPadding + index * slotWidth + (slotWidth - barWidth) / 2,
      y: top + plotHeight - barHeight,
      width: barWidth,
      height: barHeight
    }]
  })
  return { ...size, top, bottom, maxMinutes, bars }
}

function buildWeightLineGeometry(series, width, height) {
  const size = canvasSize(width, height)
  const entries = Array.isArray(series) ? series : []
  const top = 16
  const bottom = 20
  const horizontalPadding = 16
  const plotHeight = Math.max(1, size.height - top - bottom)
  const values = entries.filter((entry) => entry?.state === 'recorded' && Number.isFinite(entry.value)).map((entry) => entry.value)
  if (!values.length) return { ...size, top, bottom, scaleMin: null, scaleMax: null, points: [], lineSegments: [] }

  let scaleMin = Math.min(...values)
  let scaleMax = Math.max(...values)
  if (scaleMin === scaleMax) {
    const padding = Math.max(Math.abs(scaleMin) * 0.02, 0.5)
    scaleMin -= padding
    scaleMax += padding
  }
  const range = scaleMax - scaleMin
  const points = entries.flatMap((entry, index) => {
    if (entry?.state !== 'recorded' || !Number.isFinite(entry.value)) return []
    return [{
      localDate: entry.localDate,
      value: entry.value,
      x: xFor(index, entries.length, size.width, horizontalPadding),
      y: top + (scaleMax - entry.value) / range * plotHeight,
      index
    }]
  })
  const byIndex = new Map(points.map((point) => [point.index, point]))
  const lineSegments = []
  for (let index = 1; index < entries.length; index += 1) {
    const left = byIndex.get(index - 1)
    const right = byIndex.get(index)
    if (left && right) lineSegments.push({ from: left, to: right })
  }
  return { ...size, top, bottom, scaleMin, scaleMax, points, lineSegments }
}

module.exports = {
  buildLocalDateWindow,
  buildSleepTrend,
  buildWeightTrend,
  buildSleepBarGeometry,
  buildWeightLineGeometry,
  weightLabel
}
