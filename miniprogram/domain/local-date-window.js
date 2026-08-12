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

module.exports = {
  buildLocalDateWindow,
  isLocalDate
}
