const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  PET_PROFILE_ROUTE,
  createCompanionPageDefinition,
  createPetHomeController
} = require('../../miniprogram/pages/companion/companion')

const NOW = new Date(2026, 7, 3, 10, 0).getTime()

function petDependencies(overrides = {}) {
  const petRepository = Object.assign({
    getProfile: async () => ({ ok: true, data: { schemaVersion: 1, nickname: '小舟', reducedMotion: false, createdAt: 1, updatedAt: 1 } }),
    getProgress: async () => ({ ok: true, data: { schemaVersion: 1, processedEventIds: [], createdAt: 1, updatedAt: 1 } }),
    syncPetProgress: async (events) => ({
      ok: true,
      data: { processedEventIds: events.map((item) => item.eventId), recordCount: events.length, addedCount: events.length, rewards: [] }
    }),
    getDialogueHistory: async () => ({ ok: true, data: { schemaVersion: 1, entries: [], snoozedReminders: [], updatedAt: 1 } }),
    recordReply: async () => ({ ok: true, data: {} }),
    snoozeReminder: async () => ({ ok: true, data: {} })
  }, overrides.petRepository)
  return {
    journeyRepository: Object.assign({
      getProfile: async () => ({ ok: true, data: { stageId: 'check-waiting', consent: { accepted: true, version: 'v1', updatedAt: 1 } } }),
      getCompanionFeeling: async () => ({ ok: true, data: null }),
      saveCompanionFeeling: async () => ({ ok: true, data: {} })
    }, overrides.journeyRepository),
    healthRepository: Object.assign({
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: [
        { eventId: 'evt_20260802_active1234', eventType: 'medication', deletedAt: null },
        { eventId: 'evt_20260801_deleted123', eventType: 'emotion', deletedAt: NOW }
      ] })
    }, overrides.healthRepository),
    reminderRepository: Object.assign({
      listReminders: async () => ({ ok: true, data: [{
        reminderId: 'rmd_20260803_today1234',
        eventType: 'examination',
        scheduledAt: new Date(2026, 7, 3, 14).getTime(),
        localDate: '2026-08-03',
        localTime: '14:00',
        status: 'active',
        labelSnapshot: '不应进入对话的检查名'
      }] })
    }, overrides.reminderRepository),
    petRepository,
    now: () => NOW
  }
}

test('companion selection updates every guidance block and saves the feeling for the journey', async () => {
  const saves = []
  const definition = createCompanionPageDefinition({
    getRepository: () => ({
      saveCompanionFeeling: async (feelingId) => {
        saves.push(feelingId)
        return { ok: true, data: { feelingId, updatedAt: 1 } }
      }
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.onFeelingSelect.call(page, {
    currentTarget: { dataset: { feelingId: 'okay' } }
  })

  assert.equal(page.data.selectedFeelingId, 'okay')
  assert.equal(page.data.care.guidanceTitle, '允许今天就是还不错')
  assert.equal(page.data.care.supportTitle, '想把这份轻松保存下来')
  assert.equal(page.data.care.journeyCopy, '把今天的好收下')
  assert.deepEqual(saves, ['okay'])
})

test('companion restores the latest locally saved feeling when reopened', async () => {
  const definition = createCompanionPageDefinition({
    getRepository: () => ({
      getCompanionFeeling: async () => ({ ok: true, data: { feelingId: 'reassured', updatedAt: 1 } })
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.loadSavedFeeling.call(page)

  assert.equal(page.data.selectedFeelingId, 'reassured')
  assert.equal(page.data.care.pose, 'reassured')
})

test('companion navigation supports journey, record and profile only', () => {
  const calls = []
  const previousWx = global.wx
  global.wx = { reLaunch: ({ url }) => calls.push(url) }
  const definition = createCompanionPageDefinition()
  try {
    definition.onNavSelect({ detail: { id: 'journey' } })
    definition.onNavSelect({ detail: { id: 'record' } })
    definition.onNavSelect({ detail: { id: 'profile' } })
    definition.onNavSelect({ detail: { id: 'square' } })
  } finally {
    global.wx = previousWx
  }
  assert.deepEqual(calls, [
    '/pages/journey/journey',
    '/pages/treatment-calendar/treatment-calendar',
    '/pages/profile/profile'
  ])
})

test('pet home keeps calm care, virtual identity and support boundaries observable', () => {
  const root = path.resolve(__dirname, '../..')
  const source = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxml'), 'utf8')
  const domain = fs.readFileSync(path.join(root, 'miniprogram/domain/companion-state.js'), 'utf8')
  const companion = createCompanionPageDefinition()

  assert.deepEqual(companion.data.feelings.map((item) => item.label), [
    '害怕', '难过', '疲惫', '只想安静一下', '平静', '安心', '有一点力量', '今天还不错'
  ])
  for (const copy of ['我在这里陪你', '先陪自己慢慢呼吸', 'guidanceTitle', 'guidanceCopy', 'supportTitle', 'supportCopy']) {
    assert.match(source, new RegExp(copy))
  }
  assert.match(domain, /12356/)
  assert.match(source, /任何时候想多一双耳朵/)
  assert.doesNotMatch(`${source}\n${domain}`, /危险|伤害/)
  assert.match(source, /companion__support-note/)
  assert.match(source, /虚拟电子宠物/)
  assert.match(source, /不是真人或医生/)
  assert.match(source, /<bottom-nav[^>]*bind:select="onNavSelect"/)
  assert.doesNotMatch(source, /<input|<textarea|<form|治疗方案|诊断|保证|医生排名/)
})

test('companion page keeps save failures gentle and does not roll back the visible selection', async () => {
  const definition = createCompanionPageDefinition({
    getRepository: () => ({
      saveCompanionFeeling: async () => ({ ok: false, error: { message: 'write failed' } })
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }
  await definition.onFeelingSelect.call(page, { currentTarget: { dataset: { feelingId: 'sad' } } })
  assert.equal(page.data.selectedFeelingId, 'sad')
  assert.match(page.data.saveNotice, /仍然陪着你/)
})

test('pet home syncs deleted and active records, then derives at most three reminder tasks', async () => {
  const syncInputs = []
  const deps = petDependencies({
    petRepository: {
      syncPetProgress: async (events) => {
        syncInputs.push(events)
        return { ok: true, data: { processedEventIds: events.map((item) => item.eventId), recordCount: 2, addedCount: 2, rewards: [] } }
      }
    }
  })
  const result = await createPetHomeController(deps).load()

  assert.equal(result.ok, true)
  assert.equal(syncInputs[0].length, 2)
  assert.equal(result.data.recordCount, 2)
  assert.equal(result.data.tasks.length, 1)
  assert.equal(result.data.tasks[0].taskState, 'today')
  assert.equal(result.data.reply.text.includes('不应进入对话的检查名'), false)
})

test('pet home keeps reminder read failures visible instead of pretending there are no tasks', async () => {
  const deps = petDependencies({
    reminderRepository: {
      listReminders: async () => ({ ok: false, error: { code: 'STORAGE_READ_FAILED', message: '暂时没能读取未来安排。' } })
    }
  })
  const result = await createPetHomeController(deps).load()

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_READ_FAILED')
})

test('pet home exposes four guided intents, task actions and a dedicated pet profile entry', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/companion/companion.wxml'), 'utf8')
  for (const copy of ['看看今天安排', '记录刚刚发生的事', '说说现在的感受', '只想安静一下']) {
    assert.match(source, new RegExp(copy))
  }
  for (const handler of ['onPrepareTask', 'onSnoozeTask', 'onRecordTask', 'onPetProfile']) {
    assert.match(source, new RegExp(`bindtap="${handler}"`))
  }
  assert.match(source, /<pet-avatar/)
  assert.equal(PET_PROFILE_ROUTE, '/pages/pet-profile/pet-profile')
})

test('snoozing a task hides it until the next natural day', async () => {
  const snoozes = []
  const definition = createCompanionPageDefinition({
    now: () => NOW,
    getPetRepository: () => ({
      snoozeReminder: async (...args) => { snoozes.push(args); return { ok: true, data: {} } }
    })
  })
  const page = {
    data: {
      ...definition.data,
      tasks: [{ reminderId: 'rmd_20260803_today1234', taskState: 'today' }]
    },
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.onSnoozeTask.call(page, { currentTarget: { dataset: { reminderId: 'rmd_20260803_today1234' } } })

  assert.deepEqual(snoozes, [['rmd_20260803_today1234', '2026-08-04']])
  assert.deepEqual(page.data.tasks, [])
  assert.equal(page.data.motion, 'breathe')
})

test('the gentle nod motion is used after snoozing only after its reward is unlocked', async () => {
  const definition = createCompanionPageDefinition({
    now: () => NOW,
    getPetRepository: () => ({ snoozeReminder: async () => ({ ok: true, data: {} }) })
  })
  const page = {
    data: {
      ...definition.data,
      canGentleNod: true,
      tasks: [{ reminderId: 'rmd_20260803_today1234', taskState: 'today' }]
    },
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.onSnoozeTask.call(page, { currentTarget: { dataset: { reminderId: 'rmd_20260803_today1234' } } })
  assert.equal(page.data.motion, 'gentle-nod')
})

test('companion identity uses the saved nickname instead of hard-coding the default', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/companion/companion.wxml'), 'utf8')
  assert.match(source, /\{\{nickname\}\}是平台虚拟陪伴员/)
  assert.doesNotMatch(source, /小舟是平台虚拟陪伴员/)
})

test('rapid reply interactions serialize selection and history writes', async () => {
  let replyWrites = 0
  const definition = createCompanionPageDefinition({
    now: () => NOW,
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => {
        replyWrites += 1
        await new Promise((resolve) => setImmediate(resolve))
        return { ok: true, data: {} }
      }
    })
  })
  const page = {
    data: {
      ...definition.data,
      nickname: '小舟',
      stageId: 'check-waiting',
      recordCount: 3,
      tasks: [{ eventType: 'examination', taskState: 'today' }]
    },
    setData(patch) { Object.assign(this.data, patch) }
  }
  const event = { currentTarget: { dataset: { intent: 'today-plan' } } }

  await Promise.all([
    definition.onIntentSelect.call(page, event),
    definition.onIntentSelect.call(page, event)
  ])

  assert.equal(replyWrites, 1)
})
