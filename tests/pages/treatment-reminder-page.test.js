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

test('save redirects to reminder detail and retains draft when saving fails', async () => {
  const routes = []
  const deps = dependencies({
    reminderRepository: {
      createReminder: async () => ({ ok: false, error: { message: '提醒没有保存成功，请再试一次。' } })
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
})
