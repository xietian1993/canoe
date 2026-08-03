const test = require('node:test')
const assert = require('node:assert/strict')

const { createTreatmentReminder } = require('../../miniprogram/domain/treatment-reminder')
const {
  calendarRecoveryFor,
  createTreatmentReminderDetailController,
  createTreatmentReminderDetailPageDefinition
} = require('../../miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail')

const NOW = new Date(2026, 7, 2, 10, 0).getTime()

function activeReminder() {
  return createTreatmentReminder({
    eventType: 'medication',
    scheduledAt: new Date(2026, 7, 3, 9, 0).getTime(),
    localDate: '2026-08-03',
    localTime: '09:00',
    timezoneOffset: new Date(2026, 7, 3, 9, 0).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant',
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '晚饭后查看。',
    alarmOffsetSeconds: 1800
  }, { now: NOW, reminderId: 'rmd_20260802_a123456789' }).data
}

function pageFor(definition, patch = {}) {
  return {
    data: Object.assign(JSON.parse(JSON.stringify(definition.data)), patch),
    setData(next) { Object.assign(this.data, next) }
  }
}

test('controller presents a valid active reminder and optional device state', async () => {
  const reminder = activeReminder()
  const result = await createTreatmentReminderDetailController({
    repository: {
      getReminder: async () => ({ ok: true, data: reminder }),
      getDeviceMeta: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '没有设备状态。' } })
    },
    now: () => NOW
  }).load(reminder.reminderId)

  assert.equal(result.ok, true)
  assert.equal(result.data.display.title, '来曲唑')
  assert.equal(result.data.display.statusLabel, '未来安排')
  assert.equal(result.data.deviceMeta, null)
})

test('phone calendar action persists only device metadata after native success', async () => {
  const reminder = activeReminder()
  let deviceMeta
  const definition = createTreatmentReminderDetailPageDefinition({
    getTreatmentReminderRepository: () => ({
      saveDeviceMeta: async (id, meta) => { deviceMeta = meta; return { ok: true, data: meta } }
    }),
    addToPhoneCalendar: async () => ({
      ok: true,
      data: {
        reminderId: reminder.reminderId,
        calendarState: 'added',
        addedAt: NOW,
        addedFingerprint: 'fp_123',
        lastErrorCode: null
      }
    })
  })
  const page = pageFor(definition, { viewState: 'ready', reminder })

  await definition.onAddToPhoneCalendar.call(page)
  assert.equal(deviceMeta.calendarState, 'added')
  assert.equal(page.data.reminder.calendarState, undefined)
  assert.equal(page.data.deviceMeta.calendarState, 'added')
  assert.equal(page.data.calendarRecovery.kind, 'added')
})

test('calendar states map to actionable permission, retry and notification guidance', () => {
  const denied = calendarRecoveryFor({ calendarState: 'denied', lastErrorCode: 'raw native error' })
  const failed = calendarRecoveryFor({ calendarState: 'failed', lastErrorCode: 'another raw error' })
  const added = calendarRecoveryFor({ calendarState: 'added', lastErrorCode: null })
  const unsupported = calendarRecoveryFor({ calendarState: 'unsupported', lastErrorCode: null })

  assert.equal(denied.kind, 'permission')
  assert.equal(denied.primaryAction, 'settings')
  assert.match(denied.message, /设置.*隐私与安全性.*日历.*微信/)
  assert.doesNotMatch(denied.message, /raw native error/)
  assert.equal(failed.primaryAction, 'retry')
  assert.match(added.secondaryHint, /通知.*日历/)
  assert.equal(unsupported.kind, 'unsupported')
})

test('permission recovery opens mini-program settings only after a user action', async () => {
  let calls = 0
  const definition = createTreatmentReminderDetailPageDefinition({
    openSetting: async () => { calls += 1; return true }
  })
  const page = pageFor(definition, {
    calendarRecovery: calendarRecoveryFor({ calendarState: 'denied' })
  })

  await definition.onOpenMiniProgramSettings.call(page)
  assert.equal(calls, 1)
  assert.match(page.data.actionMessage, /设置页/)
})

test('cancel warns about phone event but only cancels local reminder', async () => {
  const reminder = activeReminder()
  let cancelledReminder
  let nativeDeleteCalls = 0
  const routes = []
  const definition = createTreatmentReminderDetailPageDefinition({
    getTreatmentReminderRepository: () => ({
      cancelReminder: async () => {
        cancelledReminder = { ...reminder, status: 'cancelled', revision: 2 }
        return { ok: true, data: cancelledReminder }
      }
    }),
    confirmCancel: async () => true,
    nativeDelete: () => { nativeDeleteCalls += 1 },
    redirectTo: ({ url }) => routes.push(url)
  })
  const page = pageFor(definition, {
    viewState: 'ready',
    reminder,
    deviceMeta: {
      reminderId: reminder.reminderId,
      calendarState: 'added',
      addedAt: NOW,
      addedFingerprint: 'fp_123',
      lastErrorCode: null
    }
  })

  await definition.onCancel.call(page)
  assert.equal(cancelledReminder.status, 'cancelled')
  assert.equal(nativeDeleteCalls, 0)
  assert.deepEqual(routes, ['/pages/treatment-calendar/treatment-calendar?date=2026-08-03'])
})

test('conversion route carries only the stable reminder id', () => {
  const routes = []
  const reminder = activeReminder()
  const definition = createTreatmentReminderDetailPageDefinition({ navigateTo: ({ url }) => routes.push(url) })
  definition.onConvertToRecord.call(pageFor(definition, { reminder }))
  assert.deepEqual(routes, ['/pages/treatment-record/treatment-record?reminderId=rmd_20260802_a123456789'])
})
