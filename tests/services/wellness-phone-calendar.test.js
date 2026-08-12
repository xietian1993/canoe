const test = require('node:test')
const assert = require('node:assert/strict')

const {
  addDailyWellnessReminder,
  buildRepeatCalendarPayload,
  reminderFingerprint
} = require('../../miniprogram/subpackages/wellness/services/wellness-phone-calendar')

function localTimestamp(year, monthIndex, day, hour, minute, second = 0) {
  return new Date(year, monthIndex, day, hour, minute, second, 0).getTime()
}

test('builds exact privacy-safe daily payloads for weight and sleep', () => {
  const now = localTimestamp(2026, 7, 12, 8, 59, 59)
  assert.deepEqual(buildRepeatCalendarPayload('weight', '09:00', now), {
    title: '轻舟陪伴 · 记录体重',
    startTime: Math.floor(localTimestamp(2026, 7, 12, 9, 0) / 1000),
    description: '如果今天测了体重，可以顺手记下来。',
    alarm: true,
    alarmOffset: 0,
    repeatInterval: 'day'
  })
  assert.deepEqual(buildRepeatCalendarPayload('sleep', '22:00', now), {
    title: '轻舟陪伴 · 记录睡眠',
    startTime: Math.floor(localTimestamp(2026, 7, 12, 22, 0) / 1000),
    description: '准备休息时，可以顺手记下睡眠。',
    alarm: true,
    alarmOffset: 0,
    repeatInterval: 'day'
  })

  const encoded = JSON.stringify([
    buildRepeatCalendarPayload('weight', '09:00', now),
    buildRepeatCalendarPayload('sleep', '22:00', now)
  ])
  for (const privateValue of ['60.0', '120斤', '7小时30分钟', '23:30', '06:30', '备注', 'BMI']) {
    assert.equal(encoded.includes(privateValue), false, privateValue)
  }
})

test('uses the earliest strictly future device-local occurrence before, at, and after the selected minute', () => {
  assert.equal(
    buildRepeatCalendarPayload('weight', '09:00', localTimestamp(2026, 7, 12, 8, 59, 59)).startTime,
    Math.floor(localTimestamp(2026, 7, 12, 9, 0) / 1000)
  )
  assert.equal(
    buildRepeatCalendarPayload('weight', '09:00', localTimestamp(2026, 7, 12, 9, 0)).startTime,
    Math.floor(localTimestamp(2026, 7, 13, 9, 0) / 1000)
  )
  assert.equal(
    buildRepeatCalendarPayload('weight', '09:00', localTimestamp(2026, 7, 12, 9, 0, 1)).startTime,
    Math.floor(localTimestamp(2026, 7, 13, 9, 0) / 1000)
  )
})

test('advances local calendar dates across month and year boundaries without fixed-day arithmetic', () => {
  assert.equal(
    buildRepeatCalendarPayload('sleep', '22:00', localTimestamp(2026, 7, 31, 23, 0)).startTime,
    Math.floor(localTimestamp(2026, 8, 1, 22, 0) / 1000)
  )
  assert.equal(
    buildRepeatCalendarPayload('weight', '09:00', localTimestamp(2026, 11, 31, 10, 0)).startTime,
    Math.floor(localTimestamp(2027, 0, 1, 9, 0) / 1000)
  )
})

test('skips a DST gap whose selected wall time does not exist and keeps searching local calendar dates', { concurrency: false }, () => {
  const originalTimezone = process.env.TZ
  process.env.TZ = 'America/New_York'
  try {
    const now = new Date(2026, 2, 7, 12, 0, 0, 0).getTime()
    const expected = new Date(2026, 2, 9, 2, 30, 0, 0).getTime()
    const payload = buildRepeatCalendarPayload('sleep', '02:30', now)
    const occurrence = new Date(payload.startTime * 1000)

    assert.equal(payload.startTime, Math.floor(expected / 1000))
    assert.deepEqual(
      [occurrence.getFullYear(), occurrence.getMonth(), occurrence.getDate(), occurrence.getHours(), occurrence.getMinutes()],
      [2026, 2, 9, 2, 30]
    )
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ
    else process.env.TZ = originalTimezone
  }
})

test('chooses the second matching wall time during a DST fallback when the first has passed', { concurrency: false }, () => {
  const originalTimezone = process.env.TZ
  process.env.TZ = 'America/New_York'
  try {
    const firstOccurrence = new Date(2026, 10, 1, 1, 30, 0, 0).getTime()
    const now = firstOccurrence + 15 * 60 * 1000
    const secondOccurrence = firstOccurrence + 60 * 60 * 1000
    const payload = buildRepeatCalendarPayload('sleep', '01:30', now)
    const occurrence = new Date(payload.startTime * 1000)

    assert.equal(payload.startTime, Math.floor(secondOccurrence / 1000))
    assert.deepEqual(
      [occurrence.getFullYear(), occurrence.getMonth(), occurrence.getDate(), occurrence.getHours(), occurrence.getMinutes()],
      [2026, 10, 1, 1, 30]
    )
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ
    else process.env.TZ = originalTimezone
  }
})

test('rejects invalid kinds, times, and current instants before a native call', async () => {
  for (const [kind, time, now] of [
    ['steps', '09:00', localTimestamp(2026, 7, 12, 8, 0)],
    ['weight', '9:00', localTimestamp(2026, 7, 12, 8, 0)],
    ['weight', '24:00', localTimestamp(2026, 7, 12, 8, 0)],
    ['sleep', '22:60', localTimestamp(2026, 7, 12, 8, 0)],
    ['sleep', '22:00', Number.NaN]
  ]) assert.equal(buildRepeatCalendarPayload(kind, time, now), null)

  let calls = 0
  const result = await addDailyWellnessReminder('weight', '24:00', {
    now: () => localTimestamp(2026, 7, 12, 8, 0),
    wxApi: { addPhoneRepeatCalendar() { calls += 1 } }
  })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'INVALID_REMINDER')
  assert.equal(calls, 0)
})

test('adds one repeated calendar entry and returns the stable fingerprint', async () => {
  const calls = []
  const now = localTimestamp(2026, 7, 12, 8, 0)
  const result = await addDailyWellnessReminder('weight', '09:00', {
    now: () => now,
    wxApi: {
      addPhoneRepeatCalendar(options) {
        calls.push(options)
        options.success({ errMsg: 'addPhoneRepeatCalendar:ok' })
      }
    }
  })

  assert.equal(result.ok, true)
  assert.deepEqual(result.data, {
    kind: 'weight',
    calendarState: 'added',
    addedAt: now,
    addedFingerprint: 'fp_dbbe0472',
    lastErrorCode: null
  })
  assert.equal(calls.length, 1)
  const { success, fail, ...payload } = calls[0]
  assert.equal(typeof success, 'function')
  assert.equal(typeof fail, 'function')
  assert.deepEqual(payload, buildRepeatCalendarPayload('weight', '09:00', now))
  assert.equal(reminderFingerprint('sleep', '22:00'), 'fp_63ba0766')
  assert.equal(reminderFingerprint('sleep', '23:00'), 'fp_db750feb')
})

test('all daily reminder fingerprints use one stable fixed-width repository-safe namespace', () => {
  const fingerprints = new Set()
  for (const kind of ['sleep', 'weight']) {
    for (let minuteOfDay = 0; minuteOfDay < 24 * 60; minuteOfDay += 1) {
      const hour = String(Math.floor(minuteOfDay / 60)).padStart(2, '0')
      const minute = String(minuteOfDay % 60).padStart(2, '0')
      const time = `${hour}:${minute}`
      const fingerprint = reminderFingerprint(kind, time)
      assert.match(fingerprint, /^fp_[0-9a-f]{8}$/, `${kind} ${time}`)
      assert.equal(reminderFingerprint(kind, time), fingerprint, `${kind} ${time}`)
      assert.equal(fingerprints.has(fingerprint), false, `${kind} ${time}`)
      fingerprints.add(fingerprint)
    }
  }
  assert.equal(fingerprints.size, 2 * 24 * 60)
})

test('normalizes unsupported, denied, failed, and synchronously thrown native results truthfully', async () => {
  const now = () => localTimestamp(2026, 7, 12, 8, 0)
  const unsupported = await addDailyWellnessReminder('sleep', '22:00', { wxApi: null, now })
  const denied = await addDailyWellnessReminder('sleep', '22:00', {
    now,
    wxApi: { addPhoneRepeatCalendar(options) { options.fail({ errMsg: 'addPhoneRepeatCalendar:fail auth deny' }) } }
  })
  const failed = await addDailyWellnessReminder('sleep', '22:00', {
    now,
    wxApi: { addPhoneRepeatCalendar(options) { options.fail({ errMsg: 'addPhoneRepeatCalendar:fail native error' }) } }
  })
  const thrown = await addDailyWellnessReminder('sleep', '22:00', {
    now,
    wxApi: { addPhoneRepeatCalendar() { throw new Error('bridge unavailable') } }
  })

  assert.equal(unsupported.ok, true)
  assert.equal(unsupported.data.calendarState, 'unsupported')
  assert.equal(denied.data.calendarState, 'denied')
  assert.equal(failed.data.calendarState, 'failed')
  assert.equal(thrown.data.calendarState, 'failed')
  assert.match(denied.data.lastErrorCode, /auth deny/)
  assert.match(thrown.data.lastErrorCode, /bridge unavailable/)
})

test('never falls back to one-time phone calendar entries', async () => {
  let oneTimeCalls = 0
  const result = await addDailyWellnessReminder('weight', '09:00', {
    now: () => localTimestamp(2026, 7, 12, 8, 0),
    wxApi: { addPhoneCalendar() { oneTimeCalls += 1 } }
  })
  assert.equal(result.ok, true)
  assert.equal(result.data.calendarState, 'unsupported')
  assert.equal(oneTimeCalls, 0)
})
