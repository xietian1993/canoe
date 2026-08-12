const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createTreatmentRecordController,
  createTreatmentRecordPageDefinition,
  emptyDraft,
  eventIdForReminder
} = require('../../miniprogram/pages/treatment-record/treatment-record')

function dependencies(healthOverrides = {}) {
  const journeyRepository = {
    getProfile: async () => ({
      ok: true,
      data: {
        stageId: 'radio-chemo-adjuvant',
        consent: { accepted: true, version: 'v1', updatedAt: 1 }
      }
    }),
    listCustomMoods: async () => ({ ok: true, data: [] })
  }
  const healthRepository = Object.assign({
    getHealthEvent: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '记录不存在。' } }),
    createHealthEvent: async (input) => ({ ok: true, data: Object.assign({ eventId: 'evt_20260802_saved123' }, input) }),
    updateHealthEvent: async (eventId, input) => ({ ok: true, data: Object.assign({ eventId }, input) }),
    listRecentCatalogItems: async () => ({ ok: true, data: [] }),
    markCatalogItemUsed: async () => ({ ok: true, data: [] })
  }, healthOverrides)
  const reminderRepository = {
    getReminder: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '提醒不存在。' } }),
    completeReminder: async () => ({ ok: true, data: {} })
  }
  return {
    getJourneyRepository: () => journeyRepository,
    getHealthEventRepository: () => healthRepository,
    getTreatmentReminderRepository: () => reminderRepository,
    now: () => new Date(2026, 7, 2, 10, 20).getTime(),
    redirectTo: () => true,
    confirmDuplicateLabel: async () => true
  }
}

function storedMedicationReminder() {
  return {
    reminderId: 'rmd_20260802_a123456789',
    revision: 3,
    status: 'active',
    eventType: 'medication',
    stageId: 'radio-chemo-adjuvant',
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '原提醒内容'
  }
}

function pageFor(definition) {
  return {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

function readyMedicationPage(definition) {
  const page = pageFor(definition)
  page.data.step = 'form'
  page.data.selectedDate = '2026-08-02'
  page.data.selectedTime = '08:30'
  page.data.draft = {
    eventType: 'medication',
    stageId: 'radio-chemo-adjuvant',
    items: [{ catalogItemId: null, labelSnapshot: '来曲唑', source: 'custom' }],
    details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '',
    inputMethod: 'manual',
    attachments: []
  }
  return page
}

test('catalog loop keeps conditional choices in an adjacent compiler-safe block', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/pages/treatment-record/treatment-record.wxml'),
    'utf8'
  )

  assert.match(source, /<block wx:for="\{\{item\.items\}\}"[^>]*>[\s\S]*?<button wx:if="\{\{!option\.manual\}\}"[\s\S]*?<button wx:else/)
  assert.doesNotMatch(source, /<button[^>]*wx:for="\{\{item\.items\}\}"[^>]*wx:if=/)
})

test('plain create starts on type step and emotion deep link starts on form', () => {
  const definition = createTreatmentRecordPageDefinition(dependencies())
  const plain = pageFor(definition)
  definition.onLoad.call(plain, { date: '2026-08-02' })
  assert.equal(plain.data.step, 'type')

  const emotion = pageFor(definition)
  definition.onLoad.call(emotion, { date: '2026-08-02', eventType: 'emotion' })
  assert.equal(emotion.data.step, 'form')
  assert.equal(emotion.data.draft.eventType, 'emotion')
})

test('sleep and weight choices route immediately without entering the medical event flow', () => {
  const navigated = []
  const definition = createTreatmentRecordPageDefinition({
    ...dependencies(),
    navigateTo: (options) => navigated.push(options)
  })
  const page = pageFor(definition)
  definition.onTypeSelect.call(page, { currentTarget: { dataset: { eventType: 'sleep' } } })
  definition.onTypeSelect.call(page, { currentTarget: { dataset: { eventType: 'weight' } } })
  assert.deepEqual(navigated, [
    { url: '/subpackages/wellness/pages/record/record?type=sleep' },
    { url: '/subpackages/wellness/pages/record/record?type=weight' }
  ])
  assert.equal(page.data.draft.eventType, '')
})

test('empty drafts reserve cloud and OCR-compatible fields without enabling them', () => {
  assert.deepEqual(emptyDraft('surgery', 'surgery-recovery'), {
    eventType: 'surgery',
    stageId: 'surgery-recovery',
    items: [],
    details: { hospital: '' },
    note: '',
    inputMethod: 'manual',
    attachments: []
  })
})

test('catalog choices toggle multiple ids with historical label snapshots', () => {
  const definition = createTreatmentRecordPageDefinition(dependencies())
  const page = pageFor(definition)
  page.data.draft = emptyDraft('examination', 'check-waiting')
  definition.onCatalogToggle.call(page, {
    currentTarget: { dataset: { itemId: 'exam-breast-ultrasound', label: '乳腺超声' } }
  })
  definition.onCatalogToggle.call(page, {
    currentTarget: { dataset: { itemId: 'exam-blood-routine', label: '血常规' } }
  })

  assert.deepEqual(page.data.draft.items, [
    { catalogItemId: 'exam-breast-ultrasound', labelSnapshot: '乳腺超声', source: 'catalog' },
    { catalogItemId: 'exam-blood-routine', labelSnapshot: '血常规', source: 'catalog' }
  ])
  definition.onCatalogToggle.call(page, {
    currentTarget: { dataset: { itemId: 'exam-breast-ultrasound', label: '乳腺超声' } }
  })
  assert.deepEqual(page.data.draft.items.map((item) => item.labelSnapshot), ['血常规'])
})

test('manual items trim input, reject custom duplicates and confirm catalog label collisions', async () => {
  let confirmations = 0
  const definition = createTreatmentRecordPageDefinition({
    ...dependencies(),
    confirmDuplicateLabel: async () => { confirmations += 1; return false }
  })
  const page = pageFor(definition)
  page.data.draft = {
    ...emptyDraft('examination', 'check-waiting'),
    items: [{ catalogItemId: 'exam-blood-routine', labelSnapshot: '血常规', source: 'catalog' }]
  }
  page.data.manualLabelDraft = '  血常规  '
  await definition.onAddManualItem.call(page)
  assert.equal(confirmations, 1)
  assert.equal(page.data.draft.items.length, 1)

  page.data.manualLabelDraft = ' 专项检查 '
  await definition.onAddManualItem.call(page)
  assert.equal(page.data.draft.items[1].labelSnapshot, '专项检查')
  page.data.manualLabelDraft = '专项检查'
  await definition.onAddManualItem.call(page)
  assert.match(page.data.inlineError, /不需要重复添加/)
})

test('controller saves exactly one event and records every standard item as recent', async () => {
  const calls = []
  const deps = dependencies({
    createHealthEvent: async (input) => {
      calls.push(['create', input])
      return { ok: true, data: { eventId: 'evt_20260802_saved123', ...input } }
    },
    markCatalogItemUsed: async (type, itemId) => {
      calls.push(['recent', type, itemId])
      return { ok: true, data: [itemId] }
    }
  })
  const controller = createTreatmentRecordController({
    journeyRepository: deps.getJourneyRepository(),
    healthRepository: deps.getHealthEventRepository(),
    now: deps.now
  })
  const input = {
    ...readyMedicationPage(createTreatmentRecordPageDefinition(deps)).data.draft,
    occurredAt: new Date(2026, 7, 2, 8, 30).getTime(),
    localDate: '2026-08-02',
    localTime: '08:30',
    timezoneOffset: new Date(2026, 7, 2, 8, 30).getTimezoneOffset(),
    items: [
      { catalogItemId: 'med-endocrine-letrozole', labelSnapshot: '来曲唑', source: 'catalog' },
      { catalogItemId: 'med-chemo-paclitaxel', labelSnapshot: '紫杉醇', source: 'catalog' }
    ]
  }
  const result = await controller.save({ mode: 'create', input })

  assert.equal(result.ok, true)
  assert.deepEqual(calls.map((call) => call[0]), ['create', 'recent', 'recent'])
})

test('failed save preserves the complete draft', async () => {
  const definition = createTreatmentRecordPageDefinition(dependencies({
    createHealthEvent: async () => ({ ok: false, error: { message: '没有保存成功，请再试一次。' } })
  }))
  const page = readyMedicationPage(definition)
  const before = JSON.parse(JSON.stringify(page.data.draft))

  await definition.onSave.call(page)

  assert.deepEqual(page.data.draft, before)
  assert.equal(page.data.inlineError, '没有保存成功，请再试一次。')
})

test('edit mode preserves revision and updates the existing stable id', async () => {
  const calls = []
  const controller = createTreatmentRecordController({
    journeyRepository: dependencies().getJourneyRepository(),
    healthRepository: dependencies({
      updateHealthEvent: async (...args) => {
        calls.push(args)
        return { ok: true, data: { eventId: args[0], revision: args[2] + 1, ...args[1] } }
      }
    }).getHealthEventRepository(),
    now: dependencies().now
  })
  const draft = readyMedicationPage(createTreatmentRecordPageDefinition(dependencies())).data.draft
  const occurredAt = new Date(2026, 7, 2, 8, 30).getTime()
  const result = await controller.save({
    mode: 'edit',
    eventId: 'evt_20260802_saved123',
    expectedRevision: 4,
    input: {
      ...draft,
      occurredAt,
      localDate: '2026-08-02',
      localTime: '08:30',
      timezoneOffset: new Date(occurredAt).getTimezoneOffset()
    }
  })

  assert.equal(result.ok, true)
  assert.equal(calls[0][0], 'evt_20260802_saved123')
  assert.equal(calls[0][2], 4)
})

test('reminder prefill keeps snapshot but defaults actual occurrence to now', async () => {
  const deps = dependencies()
  const reminder = storedMedicationReminder()
  const result = await createTreatmentRecordController({
    journeyRepository: deps.getJourneyRepository(),
    healthRepository: deps.getHealthEventRepository(),
    reminderRepository: {
      getReminder: async () => ({ ok: true, data: reminder })
    },
    now: deps.now
  }).load({ reminderId: reminder.reminderId })

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.draft.items, [{
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    source: 'catalog'
  }])
  assert.equal(result.data.selectedDate, '2026-08-02')
  assert.equal(result.data.selectedTime, '10:20')
  assert.equal(result.data.sourceReminderRevision, 3)
})

test('reminder conversion uses a deterministic health event id and reopens in locked completion-retry mode', async () => {
  const reminder = storedMedicationReminder()
  const pendingEventId = eventIdForReminder(reminder.reminderId)
  assert.match(pendingEventId, /^evt_[A-Za-z0-9_-]{16,80}$/)
  const deps = dependencies({
    getHealthEvent: async (eventId) => eventId === pendingEventId
      ? { ok: true, data: {
          eventId,
          eventType: 'medication',
          stageId: 'radio-chemo-adjuvant',
          occurredAt: new Date(2026, 7, 2, 10, 20).getTime(),
          localDate: '2026-08-02',
          localTime: '10:20',
          items: [{ catalogItemId: null, labelSnapshot: '来曲唑', source: 'custom' }],
          details: { doseValue: '1', doseUnit: '片', route: '口服' },
          note: '首次保存的内容'
        } }
      : { ok: false, error: { code: 'NOT_FOUND', message: '记录不存在。' } }
  })
  const result = await createTreatmentRecordController({
    journeyRepository: deps.getJourneyRepository(),
    healthRepository: deps.getHealthEventRepository(),
    reminderRepository: { getReminder: async () => ({ ok: true, data: reminder }) },
    now: deps.now
  }).load({ reminderId: reminder.reminderId })

  assert.equal(result.ok, true)
  assert.equal(result.data.completionPending, true)
  assert.equal(result.data.eventId, pendingEventId)
  assert.equal(result.data.stored.note, '首次保存的内容')
})

test('failed health-event save leaves source reminder active', async () => {
  let completionCalls = 0
  const deps = dependencies({
    createHealthEvent: async () => ({ ok: false, error: { message: '没有保存成功，请再试一次。' } })
  })
  const controller = createTreatmentRecordController({
    journeyRepository: deps.getJourneyRepository(),
    healthRepository: deps.getHealthEventRepository(),
    reminderRepository: {
      completeReminder: async () => { completionCalls += 1; return { ok: true, data: {} } }
    },
    now: deps.now
  })
  const result = await controller.save({
    mode: 'create',
    reminderId: 'rmd_20260802_a123456789',
    sourceReminderRevision: 3,
    input: {
      ...readyMedicationPage(createTreatmentRecordPageDefinition(deps)).data.draft,
      occurredAt: deps.now(),
      localDate: '2026-08-02',
      localTime: '10:20',
      timezoneOffset: new Date(deps.now()).getTimezoneOffset()
    }
  })
  assert.equal(result.ok, false)
  assert.equal(completionCalls, 0)
})

test('successful event save then completes the source reminder with the stable event id', async () => {
  const calls = []
  const deps = dependencies({
    createHealthEvent: async (input) => {
      calls.push(['event', input])
      return { ok: true, data: { eventId: 'evt_20260802_saved123', ...input } }
    }
  })
  const controller = createTreatmentRecordController({
    journeyRepository: deps.getJourneyRepository(),
    healthRepository: deps.getHealthEventRepository(),
    reminderRepository: {
      completeReminder: async (...args) => {
        calls.push(['complete', ...args])
        return { ok: true, data: { status: 'completed' } }
      }
    },
    now: deps.now
  })
  const result = await controller.save({
    mode: 'create',
    reminderId: 'rmd_20260802_a123456789',
    sourceReminderRevision: 3,
    input: {
      ...readyMedicationPage(createTreatmentRecordPageDefinition(deps)).data.draft,
      occurredAt: deps.now(),
      localDate: '2026-08-02',
      localTime: '10:20',
      timezoneOffset: new Date(deps.now()).getTimezoneOffset()
    }
  })

  assert.equal(result.ok, true)
  assert.deepEqual(calls.map((call) => call[0]), ['event', 'complete'])
  assert.deepEqual(calls[1].slice(1), ['rmd_20260802_a123456789', 'evt_20260802_saved123', 3])
})

test('retry after reminder completion failure reuses the saved event and does not advance growth twice', async () => {
  let createCalls = 0
  let growthCalls = 0
  let completionCalls = 0
  const deps = dependencies({
    createHealthEvent: async (input) => {
      createCalls += 1
      return { ok: true, data: { eventId: 'evt_20260802_saved123', ...input } }
    }
  })
  const controller = createTreatmentRecordController({
    journeyRepository: deps.getJourneyRepository(),
    healthRepository: deps.getHealthEventRepository(),
    reminderRepository: {
      completeReminder: async () => {
        completionCalls += 1
        return completionCalls === 1
          ? { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '记录已保存，但安排状态暂时没有更新。' } }
          : { ok: true, data: { status: 'completed' } }
      }
    },
    petRepository: {
      registerPetRecord: async () => {
        growthCalls += 1
        return { ok: true, data: { added: true } }
      }
    },
    now: deps.now
  })
  const input = {
    ...readyMedicationPage(createTreatmentRecordPageDefinition(deps)).data.draft,
    occurredAt: deps.now(),
    localDate: '2026-08-02',
    localTime: '10:20',
    timezoneOffset: new Date(deps.now()).getTimezoneOffset()
  }

  const first = await controller.save({
    mode: 'create',
    reminderId: 'rmd_20260802_a123456789',
    sourceReminderRevision: 3,
    input
  })
  assert.equal(first.ok, false)
  assert.equal(first.data.eventSaved, true)

  const retried = await controller.save({
    mode: 'create',
    savedEventId: first.data.eventId,
    reminderId: 'rmd_20260802_a123456789',
    sourceReminderRevision: 3,
    input
  })

  assert.equal(retried.ok, true)
  assert.equal(createCalls, 1)
  assert.equal(growthCalls, 1)
  assert.equal(completionCalls, 2)
})

test('partial reminder completion locks the page draft and retry only updates reminder status', async () => {
  let createCalls = 0
  let completionCalls = 0
  const deps = {
    ...dependencies({
      createHealthEvent: async (input, options) => {
        createCalls += 1
        return { ok: true, data: { eventId: options.eventId, ...input } }
      }
    }),
    getTreatmentReminderRepository: () => ({
      completeReminder: async () => {
        completionCalls += 1
        return completionCalls === 1
          ? { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '记录已保存，但安排状态暂时没有更新。' } }
          : { ok: true, data: { status: 'completed' } }
      }
    })
  }
  const definition = createTreatmentRecordPageDefinition(deps)
  const page = readyMedicationPage(definition)
  page.data.sourceReminderId = 'rmd_20260802_a123456789'
  page.data.sourceReminderRevision = 3

  const first = await definition.onSave.call(page)
  assert.equal(first.ok, false)
  assert.equal(page.data.completionPending, true)
  assert.equal(page.data.eventId, eventIdForReminder(page.data.sourceReminderId))

  const savedDraft = JSON.parse(JSON.stringify(page.data.draft))
  definition.onNoteInput.call(page, { detail: { value: '不应写入的修改' } })
  assert.deepEqual(page.data.draft, savedDraft)

  const second = await definition.onSave.call(page)
  assert.equal(second.ok, true)
  assert.equal(createCalls, 1)
  assert.equal(completionCalls, 2)
})

test('new record advances pet growth once while editing the same event never advances it again', async () => {
  const calls = []
  const deps = dependencies()
  const petRepository = {
    registerPetRecord: async (eventId) => {
      calls.push(eventId)
      return { ok: true, data: { recordCount: 1, added: true } }
    }
  }
  const controller = createTreatmentRecordController({
    journeyRepository: deps.getJourneyRepository(),
    healthRepository: deps.getHealthEventRepository(),
    petRepository,
    now: deps.now
  })
  const input = {
    ...readyMedicationPage(createTreatmentRecordPageDefinition(deps)).data.draft,
    occurredAt: deps.now(),
    localDate: '2026-08-02',
    localTime: '10:20',
    timezoneOffset: new Date(deps.now()).getTimezoneOffset()
  }

  assert.equal((await controller.save({ mode: 'create', input })).ok, true)
  assert.equal((await controller.save({
    mode: 'edit',
    eventId: 'evt_20260802_saved123',
    expectedRevision: 1,
    input
  })).ok, true)
  assert.deepEqual(calls, ['evt_20260802_saved123'])
})

test('pet storage failure never rolls back a successfully saved health record', async () => {
  const deps = dependencies()
  const controller = createTreatmentRecordController({
    journeyRepository: deps.getJourneyRepository(),
    healthRepository: deps.getHealthEventRepository(),
    petRepository: {
      registerPetRecord: async () => ({ ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '成长暂时没有保存。' } })
    },
    now: deps.now
  })
  const input = {
    ...readyMedicationPage(createTreatmentRecordPageDefinition(deps)).data.draft,
    occurredAt: deps.now(),
    localDate: '2026-08-02',
    localTime: '10:20',
    timezoneOffset: new Date(deps.now()).getTimezoneOffset()
  }

  const result = await controller.save({ mode: 'create', input })
  assert.equal(result.ok, true)
  assert.equal(result.data.eventId, 'evt_20260802_saved123')
  assert.equal(result.petGrowthPending, true)
})

test('new record returns with one pet response marker while an edit returns quietly', async () => {
  const routes = []
  const deps = {
    ...dependencies(),
    getPetRepository: () => ({ registerPetRecord: async () => ({ ok: true, data: { added: true } }) }),
    redirectTo: ({ url }) => { routes.push(url); return true }
  }
  const definition = createTreatmentRecordPageDefinition(deps)
  const createdPage = readyMedicationPage(definition)
  await definition.onSave.call(createdPage)

  const editedPage = readyMedicationPage(definition)
  editedPage.data.mode = 'edit'
  editedPage.data.eventId = 'evt_20260802_saved123'
  editedPage.data.expectedRevision = 1
  await definition.onSave.call(editedPage)

  assert.match(routes[0], /petReply=record-saved/)
  assert.match(routes[0], /eventType=medication/)
  assert.match(routes[0], /^\/pages\/treatment-calendar\/treatment-calendar\?date=2026-08-02&petReply=record-saved&eventType=medication$/)
  assert.doesNotMatch(routes[1], /petReply=/)
})
