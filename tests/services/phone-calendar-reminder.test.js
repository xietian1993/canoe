const test = require('node:test')
const assert = require('node:assert/strict')

const { createTreatmentReminder } = require('../../miniprogram/domain/treatment-reminder')
const {
  addReminderToPhoneCalendar,
  addRemindersToPhoneCalendar,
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

test('adds reminder batches sequentially and continues after an ordinary native failure', async () => {
  const first = storedReminder()
  const second = { ...storedReminder(), reminderId: 'rmd_20260802_b123456789', labelSnapshot: '戈舍瑞林' }
  const third = { ...storedReminder(), reminderId: 'rmd_20260802_c123456789', labelSnapshot: '复查' }
  const order = []
  const result = await addRemindersToPhoneCalendar([first, second, third], {
    now: () => NOW,
    addOne: async (reminder) => {
      order.push(reminder.reminderId)
      return {
        ok: true,
        data: {
          reminderId: reminder.reminderId,
          calendarState: reminder === second ? 'failed' : 'added',
          addedAt: reminder === second ? null : NOW,
          addedFingerprint: null,
          lastErrorCode: reminder === second ? 'native failed' : null
        }
      }
    }
  })

  assert.equal(result.ok, true)
  assert.deepEqual(order, [first.reminderId, second.reminderId, third.reminderId])
  assert.deepEqual(result.data.map((item) => item.calendarState), ['added', 'failed', 'added'])
})

test('keeps earlier results when one reminder becomes invalid during sequential export', async () => {
  const reminders = [
    storedReminder(),
    { ...storedReminder(), reminderId: 'rmd_20260802_b123456789' },
    { ...storedReminder(), reminderId: 'rmd_20260802_c123456789' }
  ]
  const result = await addRemindersToPhoneCalendar(reminders, {
    addOne: async (reminder) => reminder === reminders[1]
      ? { ok: false, error: { code: 'REMINDER_EXPIRED', message: '时间已到。' } }
      : {
          ok: true,
          data: {
            reminderId: reminder.reminderId,
            calendarState: 'added',
            addedAt: NOW,
            addedFingerprint: `fp_${reminder.reminderId}`,
            lastErrorCode: null
          }
        }
  })

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.map((item) => item.calendarState), ['added', 'failed', 'added'])
  assert.equal(result.data[1].lastErrorCode, 'REMINDER_EXPIRED')
})

test('normalizes a rejected single-item export without losing its native error detail', async () => {
  const reminders = [
    storedReminder(),
    { ...storedReminder(), reminderId: 'rmd_20260802_b123456789' }
  ]
  const result = await addRemindersToPhoneCalendar(reminders, {
    addOne: async (reminder) => {
      if (reminder === reminders[0]) throw new Error('native calendar rejected')
      return {
        ok: true,
        data: {
          reminderId: reminder.reminderId,
          calendarState: 'added',
          addedAt: NOW,
          addedFingerprint: null,
          lastErrorCode: null
        }
      }
    }
  })

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.map((item) => item.calendarState), ['failed', 'added'])
  assert.equal(result.data[0].lastErrorCode, 'CALENDAR_ITEM_FAILED')
})

test('stops a reminder batch after permission denial and marks later items skipped', async () => {
  const reminders = [
    storedReminder(),
    { ...storedReminder(), reminderId: 'rmd_20260802_b123456789' },
    { ...storedReminder(), reminderId: 'rmd_20260802_c123456789' }
  ]
  let calls = 0
  const result = await addRemindersToPhoneCalendar(reminders, {
    addOne: async (reminder) => {
      calls += 1
      return {
        ok: true,
        data: {
          reminderId: reminder.reminderId,
          calendarState: 'denied',
          addedAt: null,
          addedFingerprint: null,
          lastErrorCode: 'auth deny'
        }
      }
    }
  })

  assert.equal(result.ok, true)
  assert.equal(calls, 1)
  assert.deepEqual(result.data.map((item) => item.calendarState), ['denied', 'skipped', 'skipped'])
})

test('stops a reminder batch when the device does not support calendar writes', async () => {
  const reminders = [
    storedReminder(),
    { ...storedReminder(), reminderId: 'rmd_20260802_b123456789' }
  ]
  let calls = 0
  const result = await addRemindersToPhoneCalendar(reminders, {
    addOne: async (reminder) => {
      calls += 1
      return {
        ok: true,
        data: {
          reminderId: reminder.reminderId,
          calendarState: 'unsupported',
          addedAt: null,
          addedFingerprint: null,
          lastErrorCode: 'unavailable'
        }
      }
    }
  })

  assert.equal(result.ok, true)
  assert.equal(calls, 1)
  assert.deepEqual(result.data.map((item) => item.calendarState), ['unsupported', 'skipped'])
})

test('rejects an empty or malformed phone calendar batch', async () => {
  const empty = await addRemindersToPhoneCalendar([])
  const malformed = await addRemindersToPhoneCalendar([storedReminder(), null])

  assert.equal(empty.ok, false)
  assert.equal(empty.error.code, 'INVALID_REMINDER_BATCH')
  assert.equal(malformed.ok, false)
  assert.equal(malformed.error.code, 'INVALID_REMINDER_BATCH')
})
