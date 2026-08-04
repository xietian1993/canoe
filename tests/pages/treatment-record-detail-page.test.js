const test = require('node:test')
const assert = require('node:assert/strict')

const {
  DELETE_MODAL_OPTIONS,
  createTreatmentRecordDetailController,
  createTreatmentRecordDetailPageDefinition,
  presentEvent,
  requestDeleteConfirmation
} = require('../../miniprogram/pages/treatment-record-detail/treatment-record-detail')

function activeEvent() {
  return {
    eventId: 'evt_20260802_a123456789',
    localDate: '2026-08-02',
    revision: 1,
    deletedAt: null
  }
}

test('delete confirmation uses calm explicit copy', async () => {
  let received
  const confirmed = await requestDeleteConfirmation((options) => {
    received = options
    options.success({ confirm: true })
  })
  assert.equal(confirmed, true)
  assert.deepEqual(received, {
    ...DELETE_MODAL_OPTIONS,
    success: received.success,
    fail: received.fail
  })
})

test('edit route carries stable event id', () => {
  const routes = []
  const definition = createTreatmentRecordDetailPageDefinition({
    navigateTo: ({ url }) => routes.push(url)
  })
  definition.onEdit.call({ data: { event: { eventId: 'evt_20260802_a123456789' } } })
  assert.deepEqual(routes, ['/pages/treatment-record/treatment-record?eventId=evt_20260802_a123456789'])
})

test('detail presentation lists every combination item and its source', () => {
  const display = presentEvent({
    eventType: 'examination',
    localDate: '2026-08-02',
    localTime: '10:30',
    stageId: 'radio-chemo-adjuvant',
    items: [
      { itemId: 'itm_12345678', catalogItemId: 'exam-blood-routine', labelSnapshot: '血常规', source: 'catalog' },
      { itemId: 'itm_23456789', catalogItemId: null, labelSnapshot: '专项检查', source: 'custom' }
    ],
    details: { hospital: '示例医院', resultSummary: '' },
    note: '',
    updatedAt: new Date(2026, 7, 2, 11, 0).getTime()
  })

  assert.equal(display.title, '血常规、专项检查')
  assert.deepEqual(display.items, [
    { label: '血常规', sourceLabel: '标准词库' },
    { label: '专项检查', sourceLabel: '手动填写' }
  ])
})

test('plan-generated record detail does not expose the internal noon timestamp', () => {
  const display = presentEvent({
    eventId: 'evt_plan_0123456789abcdef0123456789abcdef',
    eventType: 'treatment',
    localDate: '2026-08-04',
    localTime: '12:00',
    stageId: 'radio-chemo-adjuvant',
    items: [{ itemId: 'itm_12345678', catalogItemId: null, labelSnapshot: '本机方案名', source: 'custom' }],
    details: { sessionLabel: '', hospital: '' },
    note: '',
    updatedAt: new Date(2026, 7, 4, 12).getTime()
  })

  assert.equal(display.dateTimeLabel, '2026-08-04 · 具体时间未记录')
})

test('cancelled delete does not touch repository', async () => {
  const calls = []
  const result = await createTreatmentRecordDetailController({
    repository: {
      softDeleteHealthEvent: async (...args) => { calls.push(args); return { ok: true } }
    },
    confirmDelete: async () => false
  }).remove(activeEvent())

  assert.deepEqual(result, { ok: true, data: { cancelled: true } })
  assert.deepEqual(calls, [])
})

test('confirmed delete passes expected revision and returns deleted event date', async () => {
  const calls = []
  const event = activeEvent()
  const result = await createTreatmentRecordDetailController({
    repository: {
      softDeleteHealthEvent: async (...args) => {
        calls.push(args)
        return { ok: true, data: Object.assign({}, event, { revision: 2, deletedAt: 200 }) }
      }
    },
    confirmDelete: async () => true
  }).remove(event)

  assert.deepEqual(calls, [[event.eventId, event.revision]])
  assert.equal(result.data.localDate, '2026-08-02')
})

test('failed delete keeps an actionable error and missing records never render success', async () => {
  const controller = createTreatmentRecordDetailController({
    repository: {
      getHealthEvent: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '记录不存在。' } }),
      softDeleteHealthEvent: async () => ({ ok: false, error: { message: '没有删除成功，请再试一次。' } })
    },
    confirmDelete: async () => true
  })

  assert.equal((await controller.load('invalid')).ok, false)
  assert.equal((await controller.remove(activeEvent())).error.message, '没有删除成功，请再试一次。')
})

test('page redirects to the deleted event date and keeps errors inline', async () => {
  const routes = []
  const event = activeEvent()
  const definition = createTreatmentRecordDetailPageDefinition({
    getHealthEventRepository: () => ({
      softDeleteHealthEvent: async () => ({ ok: true, data: { ...event, deletedAt: 200, revision: 2 } })
    }),
    confirmDelete: async () => true,
    redirectTo: ({ url }) => routes.push(url)
  })
  const page = {
    data: { ...definition.data, event },
    setData(patch) { Object.assign(this.data, patch) }
  }
  await definition.onDelete.call(page)
  assert.deepEqual(routes, ['/pages/treatment-calendar/treatment-calendar?date=2026-08-02'])
})
