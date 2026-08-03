const test = require('node:test')
const assert = require('node:assert/strict')

const { createTreatmentReminder } = require('../../miniprogram/domain/treatment-reminder')
const {
  addReminderToPhoneCalendar,
  buildPhoneCalendarPayload,
  reminderFingerprint
} = require('../../miniprogram/services/phone-calendar-reminder')

const NOW = Date.UTC(2026, 7, 2, 8, 0)
const FUTURE = Date.UTC(2026, 7, 3, 12, 30)

function storedReminder() {
  return createTreatmentReminder({
    eventType: 'medication',
    scheduledAt: FUTURE,
    localDate: '2026-08-03',
    localTime: '12:30',
    timezoneOffset: 0,
    stageId: 'radio-chemo-adjuvant',
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '按自己记录的安排查看。',
    alarmOffsetSeconds: 1800
  }, {
    now: NOW,
    reminderId: 'rmd_20260802_a123456789'
  }).data
}

test('maps one reminder to an explicit system calendar alarm', async () => {
  const calls = []
  const reminder = storedReminder()
  const result = await addReminderToPhoneCalendar(reminder, {
    now: () => NOW,
    wxApi: {
      addPhoneCalendar(options) {
        calls.push(options)
        options.success({ errMsg: 'addPhoneCalendar:ok' })
      }
    }
  })

  assert.equal(result.ok, true)
  assert.equal(result.data.calendarState, 'added')
  assert.equal(result.data.addedAt, NOW)
  assert.equal(result.data.addedFingerprint, reminderFingerprint(reminder))
  assert.deepEqual({
    title: calls[0].title,
    startTime: calls[0].startTime,
    description: calls[0].description,
    location: calls[0].location,
    alarm: calls[0].alarm,
    alarmOffset: calls[0].alarmOffset
  }, {
    title: '轻舟陪伴 · 用药 · 来曲唑',
    startTime: Math.floor(FUTURE / 1000),
    description: '按自己记录的安排查看。请以医护人员给出的安排为准。',
    location: '',
    alarm: true,
    alarmOffset: 1800
  })
})

test('builds stable payload and fingerprint from user-visible fields', () => {
  const reminder = storedReminder()
  assert.deepEqual(buildPhoneCalendarPayload(reminder), {
    title: '轻舟陪伴 · 用药 · 来曲唑',
    startTime: Math.floor(FUTURE / 1000),
    description: '按自己记录的安排查看。请以医护人员给出的安排为准。',
    location: '',
    alarm: true,
    alarmOffset: 1800
  })
  assert.equal(reminderFingerprint({ ...reminder, revision: 99 }), reminderFingerprint(reminder))
  assert.notEqual(reminderFingerprint({ ...reminder, labelSnapshot: '另一项安排' }), reminderFingerprint(reminder))
})

test('normalizes unsupported, denied, native failure and thrown cases', async () => {
  const reminder = storedReminder()
  const unsupported = await addReminderToPhoneCalendar(reminder, { wxApi: null, now: () => NOW })
  const denied = await addReminderToPhoneCalendar(reminder, {
    now: () => NOW,
    wxApi: { addPhoneCalendar(options) { options.fail({ errMsg: 'addPhoneCalendar:fail auth deny' }) } }
  })
  const failed = await addReminderToPhoneCalendar(reminder, {
    now: () => NOW,
    wxApi: { addPhoneCalendar(options) { options.fail({ errMsg: 'addPhoneCalendar:fail native error' }) } }
  })
  const thrown = await addReminderToPhoneCalendar(reminder, {
    now: () => NOW,
    wxApi: { addPhoneCalendar() { throw new Error('bridge unavailable') } }
  })

  assert.equal(unsupported.data.calendarState, 'unsupported')
  assert.equal(denied.data.calendarState, 'denied')
  assert.equal(failed.data.calendarState, 'failed')
  assert.equal(thrown.data.calendarState, 'failed')
})

test('never invokes native calendar for inactive or overdue reminders', async () => {
  let calls = 0
  const wxApi = { addPhoneCalendar() { calls += 1 } }
  const overdue = await addReminderToPhoneCalendar(storedReminder(), {
    wxApi,
    now: () => FUTURE
  })

  assert.equal(overdue.ok, false)
  assert.equal(overdue.error.code, 'REMINDER_EXPIRED')
  assert.equal(calls, 0)
})
