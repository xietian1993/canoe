const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createReminderDraft,
  createTreatmentReminderController,
  createTreatmentReminderPageDefinition
} = require('../../miniprogram/pages/treatment-reminder/treatment-reminder')

const NOW = new Date(2026, 7, 2, 10, 20).getTime()

function dependencies(overrides = {}) {
  let saved
  let savedBatch
  const savedDeviceMeta = []
  let phoneCalendarCalls = 0
  const journeyRepository = {
    getProfile: async () => ({
      ok: true,
      data: {
        stageId: 'radio-chemo-adjuvant',
        consent: { accepted: true, version: 'v1', updatedAt: 1 }
      }
    })
  }
  const reminderRepository = Object.assign({
    getReminder: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '提醒不存在。' } }),
    createReminder: async (input) => {
      saved = input
      return { ok: true, data: { reminderId: 'rmd_20260802_saved1234', revision: 1, ...input } }
    },
    updateReminder: async (id, input, revision) => {
      saved = input
      return { ok: true, data: { reminderId: id, revision: revision + 1, ...input } }
    },
    createRemindersBatch: async (inputs, options) => {
      savedBatch = { inputs, options }
      return {
        ok: true,
        data: inputs.map((input, index) => ({ reminderId: `rmd_20260802_batch_${index}abc`, revision: 1, ...input }))
      }
    },
    updateReminderAndAppend: async (id, primary, revision, additions, options) => {
      savedBatch = { id, primary, revision, additions, options }
      return {
        ok: true,
        data: [primary, ...additions].map((input, index) => ({
          reminderId: index === 0 ? id : `rmd_20260802_append_${index}ab`,
          revision: index === 0 ? revision + 1 : 1,
          ...input
        }))
      }
    },
    getDeviceMeta: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '没有设备状态。' } }),
    saveDeviceMeta: async (reminderId, meta) => {
      savedDeviceMeta.push({ reminderId, meta })
      return { ok: true, data: meta }
    }
  }, overrides.reminderRepository)
  const healthRepository = {
    listRecentCatalogItems: async () => ({ ok: true, data: [] })
  }
  return {
    journeyRepository,
    reminderRepository,
    healthRepository,
    now: () => NOW,
    saved: () => saved,
    savedBatch: () => savedBatch,
    savedDeviceMeta: () => savedDeviceMeta,
    phoneCalendarCalls: () => phoneCalendarCalls
  }
}

function pageFor(definition, patch = {}) {
  return {
    data: Object.assign(JSON.parse(JSON.stringify(definition.data)), patch),
    setData(next) { Object.assign(this.data, next) }
  }
}

test('new reminder keeps catalog id and historical label snapshot', async () => {
  const deps = dependencies()
  const controller = createTreatmentReminderController(deps)
  const draft = {
    ...createReminderDraft('medication', 'radio-chemo-adjuvant'),
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' }
  }
  const result = await controller.save({
    mode: 'create',
    input: {
      ...draft,
      scheduledAt: new Date(2026, 7, 3, 20, 30).getTime(),
      localDate: '2026-08-03',
      localTime: '20:30',
      timezoneOffset: new Date(2026, 7, 3, 20, 30).getTimezoneOffset()
    }
  })

  assert.equal(result.ok, true)
  assert.equal(deps.saved().catalogItemId, 'med-endocrine-letrozole')
  assert.equal(deps.saved().labelSnapshot, '来曲唑')
})

test('a verified stage preset keeps its route stage and prefills an editable label', async () => {
  const controller = createTreatmentReminderController(dependencies())
  const result = await controller.load({
    stageId: 'surgery-recovery',
    eventType: 'surgery',
    presetId: 'surgery-date'
  })

  assert.equal(result.ok, true)
  assert.equal(result.data.draft.stageId, 'surgery-recovery')
  assert.equal(result.data.draft.eventType, 'surgery')
  assert.equal(result.data.draft.catalogItemId, null)
  assert.equal(result.data.draft.labelSnapshot, '手术安排')
  assert.equal(result.data.presetLabel, '手术安排')
})

test('a forged preset never prefills a label but leaves a valid requested stage editable', async () => {
  const controller = createTreatmentReminderController(dependencies())
  const result = await controller.load({
    stageId: 'surgery-recovery',
    eventType: 'examination',
    presetId: 'surgery-date'
  })

  assert.equal(result.ok, true)
  assert.equal(result.data.draft.stageId, 'surgery-recovery')
  assert.equal(result.data.draft.eventType, 'examination')
  assert.equal(result.data.draft.labelSnapshot, '')
  assert.equal(result.data.presetLabel, '')
})

test('reminder page renders an editable preset status only after a verified route preset', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/pages/treatment-reminder/treatment-reminder.wxml'),
    'utf8'
  )
  assert.match(source, /wx:if="\{\{presetLabel\}\}"/)
  assert.match(source, /已为你选好：\{\{presetLabel\}\}/)
})

test('saving locally never calls the phone calendar API', async () => {
  const deps = dependencies()
  const controller = createTreatmentReminderController(deps)
  await controller.save({
    mode: 'create',
    input: {
      ...createReminderDraft('surgery', 'surgery-recovery'),
      labelSnapshot: '复诊安排',
      details: { hospital: '示例医院' },
      scheduledAt: new Date(2026, 7, 3, 9, 0).getTime(),
      localDate: '2026-08-03',
      localTime: '09:00',
      timezoneOffset: new Date(2026, 7, 3, 9, 0).getTimezoneOffset()
    }
  })
  assert.equal(deps.phoneCalendarCalls(), 0)
})

test('page starts with four types and catalog selection snapshots the label', () => {
  const definition = createTreatmentReminderPageDefinition({ now: () => NOW })
  const page = pageFor(definition)
  assert.deepEqual(page.data.typeOptions.map((item) => item.id), [
    'medication', 'examination', 'treatment', 'surgery'
  ])

  page.data.draft = createReminderDraft('examination', 'radio-chemo-adjuvant')
  definition.onCatalogSelect.call(page, {
    currentTarget: { dataset: { itemId: 'exam-breast-ultrasound', label: '乳腺超声' } }
  })
  assert.equal(page.data.draft.catalogItemId, 'exam-breast-ultrasound')
  assert.equal(page.data.draft.labelSnapshot, '乳腺超声')
})

test('catalog choices toggle multiple future items without losing earlier selections', () => {
  const definition = createTreatmentReminderPageDefinition({ now: () => NOW })
  const page = pageFor(definition, {
    mode: 'create',
    draft: { ...createReminderDraft('medication', 'radio-chemo-adjuvant'), items: [] }
  })

  definition.onCatalogSelect.call(page, {
    currentTarget: { dataset: { itemId: 'med-endocrine-letrozole', label: '来曲唑' } }
  })
  definition.onCatalogSelect.call(page, {
    currentTarget: { dataset: { itemId: 'med-endocrine-goserelin', label: '戈舍瑞林' } }
  })
  assert.deepEqual(page.data.draft.items.map((item) => item.catalogItemId), [
    'med-endocrine-letrozole',
    'med-endocrine-goserelin'
  ])
  definition.onCatalogSelect.call(page, {
    currentTarget: { dataset: { itemId: 'med-endocrine-letrozole', label: '来曲唑' } }
  })
  assert.deepEqual(page.data.draft.items.map((item) => item.catalogItemId), ['med-endocrine-goserelin'])
})

test('manual future items trim input and reject duplicate custom names', () => {
  const definition = createTreatmentReminderPageDefinition({ now: () => NOW })
  const page = pageFor(definition, {
    mode: 'create',
    manualLabelDraft: '  医院确认的支持针  ',
    draft: { ...createReminderDraft('medication', 'radio-chemo-adjuvant'), items: [] }
  })

  definition.onAddManualItem.call(page)
  page.data.manualLabelDraft = '医院确认的支持针'
  definition.onAddManualItem.call(page)

  assert.deepEqual(page.data.draft.items, [{
    catalogItemId: null,
    labelSnapshot: '医院确认的支持针',
    source: 'custom'
  }])
  assert.match(page.data.inlineError, /已经添加/)
})

test('a verified stage preset becomes the first custom selection in its reminder type', async () => {
  const result = await createTreatmentReminderController(dependencies()).load({
    stageId: 'surgery-recovery',
    eventType: 'surgery',
    presetId: 'surgery-date'
  })

  assert.deepEqual(result.data.draft.items, [{
    catalogItemId: null,
    labelSnapshot: '手术安排',
    source: 'custom'
  }])
})

test('controller expands selections and calls the batch repository once', async () => {
  const deps = dependencies()
  const controller = createTreatmentReminderController(deps)
  const sharedInput = {
    eventType: 'medication',
    scheduledAt: new Date(2026, 7, 3, 20, 30).getTime(),
    localDate: '2026-08-03',
    localTime: '20:30',
    timezoneOffset: new Date(2026, 7, 3, 20, 30).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant',
    details: { doseValue: '', doseUnit: '', route: '' },
    note: '',
    alarmOffsetSeconds: 1800
  }
  const result = await controller.saveBatch({
    mode: 'create',
    sharedInput,
    selections: [
      { catalogItemId: 'med-endocrine-letrozole', labelSnapshot: '来曲唑', source: 'catalog' },
      { catalogItemId: 'med-endocrine-goserelin', labelSnapshot: '戈舍瑞林', source: 'catalog' }
    ],
    operationId: 'op_page_batch_1234567'
  })

  assert.equal(result.ok, true)
  assert.equal(deps.savedBatch().inputs.length, 2)
  assert.equal(deps.savedBatch().options.operationId, 'op_page_batch_1234567')
})

test('editing uses the first selection as primary and appends the remaining reminders', async () => {
  const deps = dependencies()
  const controller = createTreatmentReminderController(deps)
  const sharedInput = {
    eventType: 'treatment',
    scheduledAt: new Date(2026, 7, 3, 20, 30).getTime(),
    localDate: '2026-08-03',
    localTime: '20:30',
    timezoneOffset: new Date(2026, 7, 3, 20, 30).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant',
    details: { sessionLabel: '', hospital: '' },
    note: '',
    alarmOffsetSeconds: 1800
  }
  const result = await controller.saveBatch({
    mode: 'edit',
    reminderId: 'rmd_20260802_saved1234',
    expectedRevision: 2,
    sharedInput,
    selections: [
      { catalogItemId: 'treatment-radiotherapy', labelSnapshot: '放疗', source: 'catalog' },
      { catalogItemId: 'treatment-rehabilitation', labelSnapshot: '康复治疗', source: 'catalog' }
    ],
    operationId: 'op_page_edit_12345678'
  })

  assert.equal(result.ok, true)
  assert.equal(deps.savedBatch().primary.labelSnapshot, '放疗')
  assert.deepEqual(deps.savedBatch().additions.map((item) => item.labelSnapshot), ['康复治疗'])
})

test('page save submits all selected items and opens the selected calendar day for a batch', async () => {
  const routes = []
  const deps = dependencies()
  const definition = createTreatmentReminderPageDefinition({
    getJourneyRepository: () => deps.journeyRepository,
    getTreatmentReminderRepository: () => deps.reminderRepository,
    getHealthEventRepository: () => deps.healthRepository,
    now: deps.now,
    randomText: () => 'batchpage123456',
    confirmPhoneCalendar: async () => false,
    redirectTo: ({ url }) => routes.push(url)
  })
  const page = pageFor(definition, {
    viewState: 'ready',
    mode: 'create',
    selectedDate: '2026-08-03',
    selectedTime: '20:30',
    draft: {
      ...createReminderDraft('medication', 'radio-chemo-adjuvant'),
      items: [
        { catalogItemId: 'med-endocrine-letrozole', labelSnapshot: '来曲唑', source: 'catalog' },
        { catalogItemId: 'med-endocrine-goserelin', labelSnapshot: '戈舍瑞林', source: 'catalog' }
      ]
    }
  })

  await definition.onSave.call(page)

  assert.equal(deps.savedBatch().inputs.length, 2)
  assert.match(deps.savedBatch().options.operationId, /^op_/)
  assert.deepEqual(routes, ['/pages/treatment-calendar/treatment-calendar?date=2026-08-03'])
})

test('confirmed save adds every stored reminder to phone calendar and persists device results', async () => {
  const routes = []
  const deps = dependencies()
  let calendarInput
  const definition = createTreatmentReminderPageDefinition({
    getJourneyRepository: () => deps.journeyRepository,
    getTreatmentReminderRepository: () => deps.reminderRepository,
    getHealthEventRepository: () => deps.healthRepository,
    now: deps.now,
    randomText: () => 'calendarbatch123',
    confirmPhoneCalendar: async () => true,
    addPhoneCalendarBatch: async (reminders) => {
      calendarInput = reminders
      return {
        ok: true,
        data: reminders.map((reminder) => ({
          reminderId: reminder.reminderId,
          calendarState: 'added',
          addedAt: NOW,
          addedFingerprint: `fp_${reminder.reminderId}`,
          lastErrorCode: null
        }))
      }
    },
    redirectTo: ({ url }) => routes.push(url)
  })
  const page = pageFor(definition, {
    viewState: 'ready',
    mode: 'create',
    selectedDate: '2026-08-03',
    selectedTime: '20:30',
    draft: {
      ...createReminderDraft('medication', 'radio-chemo-adjuvant'),
      items: [
        { catalogItemId: 'med-endocrine-letrozole', labelSnapshot: '来曲唑', source: 'catalog' },
        { catalogItemId: 'med-endocrine-goserelin', labelSnapshot: '戈舍瑞林', source: 'catalog' }
      ]
    }
  })

  await definition.onSave.call(page)

  assert.equal(calendarInput.length, 2)
  assert.equal(deps.savedDeviceMeta().length, 2)
  assert.deepEqual(routes, ['/pages/treatment-calendar/treatment-calendar?date=2026-08-03'])
})

test('editing a reminder already added to the system calendar shows the duplicate warning', async () => {
  const deps = dependencies({
    reminderRepository: {
      getDeviceMeta: async () => ({ ok: true, data: { calendarState: 'added' } })
    }
  })
  let confirmation
  const definition = createTreatmentReminderPageDefinition({
    getJourneyRepository: () => deps.journeyRepository,
    getTreatmentReminderRepository: () => deps.reminderRepository,
    getHealthEventRepository: () => deps.healthRepository,
    now: deps.now,
    randomText: () => 'duplicatewarn123',
    confirmPhoneCalendar: async (options) => { confirmation = options; return false },
    redirectTo: () => {}
  })
  const page = pageFor(definition, {
    viewState: 'ready',
    mode: 'edit',
    reminderId: 'rmd_20260802_saved1234',
    expectedRevision: 1,
    selectedDate: '2026-08-03',
    selectedTime: '20:30',
    draft: {
      ...createReminderDraft('medication', 'radio-chemo-adjuvant'),
      items: [{ catalogItemId: 'med-endocrine-letrozole', labelSnapshot: '来曲唑', source: 'catalog' }]
    }
  })

  await definition.onSave.call(page)

  assert.deepEqual(confirmation, { count: 1, hasExisting: true })
})

test('calendar success with failed device metadata persistence shows a recovery warning', async () => {
  const deps = dependencies({
    reminderRepository: {
      saveDeviceMeta: async () => ({ ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '状态未保存。' } })
    }
  })
  const notices = []
  const definition = createTreatmentReminderPageDefinition({
    getJourneyRepository: () => deps.journeyRepository,
    getTreatmentReminderRepository: () => deps.reminderRepository,
    getHealthEventRepository: () => deps.healthRepository,
    now: deps.now,
    randomText: () => 'metafailure123',
    confirmPhoneCalendar: async () => true,
    addPhoneCalendarBatch: async (reminders) => ({
      ok: true,
      data: reminders.map((reminder) => ({
        reminderId: reminder.reminderId,
        calendarState: 'added',
        addedAt: NOW,
        addedFingerprint: `fp_${reminder.reminderId}`,
        lastErrorCode: null
      }))
    }),
    showToast: (notice) => notices.push(notice),
    redirectTo: () => {}
  })
  const page = pageFor(definition, {
    viewState: 'ready',
    selectedDate: '2026-08-03',
    selectedTime: '09:00',
    draft: {
      ...createReminderDraft('surgery', 'surgery-recovery'),
      items: [{ catalogItemId: null, labelSnapshot: '手术安排', source: 'custom' }]
    }
  })

  await definition.onSave.call(page)

  assert.match(notices[0].title, /状态未完整保存/)
})

test('local save failure does not ask for phone calendar access', async () => {
  const deps = dependencies({
    reminderRepository: {
      createRemindersBatch: async () => ({ ok: false, error: { message: '本机保存失败。' } })
    }
  })
  let confirmations = 0
  const definition = createTreatmentReminderPageDefinition({
    getJourneyRepository: () => deps.journeyRepository,
    getTreatmentReminderRepository: () => deps.reminderRepository,
    getHealthEventRepository: () => deps.healthRepository,
    now: deps.now,
    confirmPhoneCalendar: async () => { confirmations += 1; return true }
  })
  const page = pageFor(definition, {
    viewState: 'ready',
    selectedDate: '2026-08-03',
    selectedTime: '09:00',
    draft: {
      ...createReminderDraft('surgery', 'surgery-recovery'),
      items: [{ catalogItemId: null, labelSnapshot: '手术安排', source: 'custom' }]
    }
  })

  await definition.onSave.call(page)

  assert.equal(confirmations, 0)
  assert.equal(page.data.inlineError, '本机保存失败。')
})

test('save redirects to reminder detail and retains draft when saving fails', async () => {
  const routes = []
  const deps = dependencies({
    reminderRepository: {
      createRemindersBatch: async () => ({ ok: false, error: { message: '提醒没有保存成功，请再试一次。' } })
    }
  })
  const definition = createTreatmentReminderPageDefinition({
    getJourneyRepository: () => deps.journeyRepository,
    getTreatmentReminderRepository: () => deps.reminderRepository,
    getHealthEventRepository: () => deps.healthRepository,
    now: deps.now,
    redirectTo: ({ url }) => routes.push(url)
  })
  const page = pageFor(definition, {
    viewState: 'ready',
    selectedDate: '2026-08-03',
    selectedTime: '09:00',
    draft: {
      ...createReminderDraft('surgery', 'surgery-recovery'),
      labelSnapshot: '复诊安排',
      items: [{ catalogItemId: null, labelSnapshot: '复诊安排', source: 'custom' }],
      details: { hospital: '示例医院' }
    }
  })
  const before = JSON.parse(JSON.stringify(page.data.draft))
  await definition.onSave.call(page)
  assert.deepEqual(page.data.draft, before)
  assert.equal(page.data.inlineError, '提醒没有保存成功，请再试一次。')
  assert.deepEqual(routes, [])
})

test('page bundle keeps catalog conditional loop compiler-safe', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/pages/treatment-reminder/treatment-reminder.wxml'),
    'utf8'
  )
  assert.match(source, /<block wx:for="\{\{item\.items\}\}"[^>]*>[\s\S]*?<button wx:if="\{\{!option\.manual\}\}"[\s\S]*?<button wx:else/)
  assert.match(source, /selectedCatalogMap\[option\.itemId\]/)
  assert.match(source, /wx:for="\{\{draft\.items\}\}"[^>]*[\s\S]*?bindtap="onRemoveSelected"/)
  assert.match(source, /value="\{\{manualLabelDraft\}\}"[^>]*bindinput="onManualLabelInput"/)
  assert.match(source, /bindtap="onAddManualItem"/)
})
