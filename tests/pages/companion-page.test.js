const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  PET_PROFILE_ROUTE,
  createCompanionPageDefinition,
  createPetHomeController
} = require('../../miniprogram/pages/companion/companion')
const { derivePetRoomItems } = require('../../miniprogram/domain/pet-room')
const { createLocalPetRepository } = require('../../miniprogram/repositories/local-pet-repository')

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
      getExperienceMode: async () => ({ ok: true, data: 'care-journey' }),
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

function interactionPage(options = {}) {
  const definition = createCompanionPageDefinition(options)
  return {
    definition,
    page: {
      ...definition,
      data: {
        ...definition.data,
        nickname: '小舟',
        stageId: 'check-waiting',
        recordCount: 12,
        rewards: [
          { id: 'leaf-plant', kind: 'decoration', unlocked: true },
          { id: 'warm-lamp', kind: 'decoration', unlocked: true },
          { id: 'moon-cushion', kind: 'decoration', unlocked: true },
          { id: 'scarf-pin', kind: 'wearable', unlocked: true }
        ],
        unlockedItems: ['leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin'],
        tasks: [{
          reminderId: 'rmd_20260803_today1234',
          eventType: 'examination',
          taskState: 'today',
          labelSnapshot: '不应进入回应的检查名',
          note: '不应进入回应的备注',
          dose: '不应进入回应的剂量',
          result: '不应进入回应的结果'
        }]
      },
      setData(patch) { Object.assign(this.data, patch) }
    }
  }
}

async function loadAwarenessProgressReadFailure(getProgress) {
  const deps = petDependencies({
    journeyRepository: {
      getProfile: async () => ({
        ok: true,
        data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } }
      }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' })
    },
    petRepository: {
      syncPetProgress: async () => ({
        ok: false,
        error: { code: 'STORAGE_WRITE_FAILED', message: '成长解锁治疗同步失败' }
      }),
      getProgress,
      getAwarenessSummary: async () => ({
        ok: true,
        data: {
          observationCount: 0,
          latestObservationDate: null,
          hasPrepareConsultation: false,
          hasRecentSleep: false,
          hasRecentWeight: false
        }
      })
    }
  })
  const controller = await createPetHomeController(deps).load({ includeWelcome: false })
  const definition = createCompanionPageDefinition({
    getRepository: () => deps.journeyRepository,
    getPetRepository: () => deps.petRepository,
    getHealthEventRepository: () => deps.healthRepository,
    getTreatmentReminderRepository: () => deps.reminderRepository,
    getTreatmentPlanRepository: () => null,
    now: () => NOW
  })
  const page = {
    ...definition,
    data: { ...definition.data },
    setData(patch) { Object.assign(this.data, patch) }
  }
  await page.loadPetHome()
  return { controller, page }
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
  assert.equal(page.data.baseExpression, 'happy')
  assert.equal(page.data.expression, 'happy')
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
  assert.equal(page.data.baseExpression, 'soft')
  assert.equal(page.data.expression, 'soft')
})

test('saved feelings restore their exact base expression when the pet home is reopened', async () => {
  for (const [feelingId, expression] of [
    ['afraid', 'concerned'], ['sad', 'concerned'], ['tired', 'quiet'], ['quiet', 'quiet'],
    ['calm', 'soft'], ['reassured', 'soft'], ['stronger', 'happy'], ['okay', 'happy']
  ]) {
    const definition = createCompanionPageDefinition({
      getRepository: () => ({
        getCompanionFeeling: async () => ({ ok: true, data: { feelingId, updatedAt: 1 } })
      })
    })
    const page = {
      data: { ...definition.data },
      setData(patch) { Object.assign(this.data, patch) }
    }
    await definition.loadSavedFeeling.call(page)
    assert.equal(page.data.selectedFeelingId, feelingId)
    assert.equal(page.data.baseExpression, expression)
    assert.equal(page.data.expression, expression)
  }
})

test('missing saved feeling keeps a neutral base instead of treating fallback care as a selection', async () => {
  const definition = createCompanionPageDefinition({
    getRepository: () => ({ getCompanionFeeling: async () => ({ ok: true, data: null }) })
  })
  const page = { data: { ...definition.data }, setData(patch) { Object.assign(this.data, patch) } }
  await definition.loadSavedFeeling.call(page)
  assert.equal(page.data.selectedFeelingId, '')
  assert.equal(page.data.baseExpression, 'neutral')
  assert.equal(page.data.expression, 'neutral')
})

test('task home loading never overwrites a previously restored feeling expression', () => {
  const { definition, page } = interactionPage()
  page.data.selectedFeelingId = 'sad'
  page.data.baseExpression = 'concerned'
  page.data.expression = 'concerned'
  definition.applyPetHomeView.call(page, {
    profile: { nickname: '小舟', reducedMotion: false }, rewards: [], tasks: [{ taskState: 'today' }],
    reply: null, syncPending: false
  })
  assert.equal(page.data.baseExpression, 'concerned')
  assert.equal(page.data.expression, 'concerned')
  assert.equal(page.data.motion, 'look-task')
})

test('companion primary navigation follows the validated mode and keeps companion selected', () => {
  const calls = []
  const definition = createCompanionPageDefinition({
    navigateTo: ({ url }) => calls.push(['navigateTo', url]),
    reLaunch: ({ url }) => calls.push(['reLaunch', url])
  })
  for (const experienceMode of ['care-journey', 'awareness']) {
    const page = { data: { experienceMode } }
    for (const id of ['journey', 'record', 'companion', 'profile', 'square']) {
      definition.onNavSelect.call(page, { detail: { id } })
    }
  }
  assert.deepEqual(calls, [
    ['reLaunch', '/pages/journey/journey'],
    ['reLaunch', '/pages/treatment-calendar/treatment-calendar'],
    ['reLaunch', '/pages/profile/profile'],
    ['reLaunch', '/pages/breast-awareness/breast-awareness'],
    ['reLaunch', '/subpackages/wellness/pages/center/center'],
    ['reLaunch', '/pages/profile/profile']
  ])
  const template = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/companion/companion.wxml'), 'utf8')
  const styles = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/companion/companion.wxss'), 'utf8')
  assert.match(template, /<bottom-nav[^>]*active="companion"[^>]*mode="\{\{experienceMode\}\}"/)
  assert.match(styles, /\.companion\s*>\s*bottom-nav\s*\{[^}]*position:\s*fixed/s)
})

test('companion treats an absent stored mode as legacy care without reading awareness data', async () => {
  let awarenessReads = 0
  const deps = petDependencies({
    journeyRepository: { getExperienceMode: async () => ({ ok: true, data: undefined }) },
    petRepository: { getAwarenessSummary: async () => { awarenessReads += 1; return { ok: true, data: {} } } }
  })

  const result = await createPetHomeController(deps).load({ includeWelcome: false })

  assert.equal(result.ok, true)
  assert.equal(result.data.experienceMode, 'care-journey')
  assert.equal(awarenessReads, 0)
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

test('awareness pet home opens without a treatment stage and never touches treatment dependencies', async () => {
  const treatmentCall = async () => { throw new Error('awareness must not read treatment data') }
  let summaryReads = 0
  let progressReads = 0
  const deps = petDependencies({
    journeyRepository: {
      getProfile: async () => ({
        ok: true,
        data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } }
      }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' })
    },
    healthRepository: {
      migrateLegacyJourneyRecords: treatmentCall,
      listHealthEvents: treatmentCall
    },
    reminderRepository: { listReminders: treatmentCall },
    petRepository: {
      getProfile: async () => ({
        ok: true,
        data: { schemaVersion: 1, nickname: '阿福', reducedMotion: true, createdAt: 1, updatedAt: 1 }
      }),
      getProgress: treatmentCall,
      syncPetProgress: async (events) => {
        progressReads += 1
        assert.deepEqual(events, [])
        return {
          ok: true,
          data: {
            processedEventIds: [
              'evt_wellness_sleep_20260801',
              'evt_wellness_weight_20260802',
              'evt_20260803_retained123'
            ],
            recordCount: 3,
            level: 3,
            rewards: []
          }
        }
      },
      getAwarenessSummary: async () => {
        summaryReads += 1
        return {
          ok: true,
          data: {
            observationCount: 2,
            latestObservationDate: '2026-08-02',
            hasPrepareConsultation: true,
            hasRecentSleep: true,
            hasRecentWeight: true
          }
        }
      },
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } })
    }
  })
  deps.treatmentPlanRepository = {
    listPlans: treatmentCall,
    listOccurrences: treatmentCall
  }
  deps.reconcileTreatmentCompletions = treatmentCall

  const result = await createPetHomeController(deps).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.redirectToOnboarding, false)
  assert.equal(result.data.experienceMode, 'awareness')
  assert.equal(result.data.stageId, null)
  assert.equal(result.data.profile.nickname, '阿福')
  assert.equal(result.data.recordCount, 3)
  assert.equal(result.data.level, 3)
  assert.equal(result.data.tasks.length, 0)
  assert.equal(result.data.roomItems.some((item) => item.id === 'leaf-plant' && item.unlocked), true)
  assert.equal(summaryReads, 1)
  assert.equal(progressReads, 1)
})

test('awareness progress fallback exposes only a neutral room sync notice', async () => {
  const deps = petDependencies({
    journeyRepository: {
      getProfile: async () => ({
        ok: true,
        data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } }
      }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' })
    },
    petRepository: {
      getProfile: async () => ({
        ok: true,
        data: { schemaVersion: 1, nickname: '小舟', reducedMotion: false, createdAt: 1, updatedAt: 1 }
      }),
      syncPetProgress: async () => ({
        ok: false,
        error: { code: 'STORAGE_WRITE_FAILED', message: 'private fallback detail' }
      }),
      getProgress: async () => ({
        ok: true,
        data: { schemaVersion: 1, processedEventIds: [], level: 1, createdAt: 1, updatedAt: 1 }
      }),
      getAwarenessSummary: async () => ({
        ok: true,
        data: {
          observationCount: 0,
          latestObservationDate: null,
          hasPrepareConsultation: false,
          hasRecentSleep: false,
          hasRecentWeight: false
        }
      })
    }
  })
  const result = await createPetHomeController(deps).load({ includeWelcome: false })
  assert.equal(result.ok, true)
  assert.equal(result.data.syncPending, true)

  const { page } = interactionPage()
  page.applyPetHomeView(result.data)

  assert.equal(page.data.syncNotice, '小屋资料稍后会自动补齐。')
  assert.doesNotMatch(JSON.stringify(page.data), /成长|解锁|治疗/)
})

test('awareness progress fallback neutralizes a thrown getProgress read error', async () => {
  const result = await loadAwarenessProgressReadFailure(async () => {
    throw new Error('成长解锁治疗读取异常')
  })

  assert.equal(result.controller.ok, false)
  assert.equal(result.controller.error.message, '暂时没能读取小屋资料，请重新加载。')
  assert.equal(result.page.data.viewState, 'error')
  assert.equal(result.page.data.errorMessage, '暂时没能读取小屋资料，请重新加载。')
  assert.doesNotMatch(JSON.stringify(result), /成长|解锁|治疗/)
})

test('awareness progress fallback neutralizes an unavailable getProgress result', async () => {
  const result = await loadAwarenessProgressReadFailure(async () => ({
    ok: false,
    error: {
      code: 'RUNTIME_UNAVAILABLE',
      message: '宠物成长解锁治疗资料不可用。'
    }
  }))

  assert.equal(result.controller.ok, false)
  assert.equal(result.controller.error.code, 'RUNTIME_UNAVAILABLE')
  assert.equal(result.controller.error.message, '暂时没能读取小屋资料，请重新加载。')
  assert.equal(result.page.data.viewState, 'error')
  assert.equal(result.page.data.errorMessage, '暂时没能读取小屋资料，请重新加载。')
  assert.doesNotMatch(JSON.stringify(result), /成长|解锁|治疗/)
})

test('pet home rejects a malformed authoritative mode before reading pet or treatment data', async () => {
  let downstreamReads = 0
  const read = async () => { downstreamReads += 1; return { ok: true, data: {} } }
  const result = await createPetHomeController({
    journeyRepository: {
      getProfile: async () => ({
        ok: true,
        data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } }
      }),
      getExperienceMode: async () => ({ ok: true, data: 'unexpected-mode' })
    },
    healthRepository: { migrateLegacyJourneyRecords: read, listHealthEvents: read },
    reminderRepository: { listReminders: read },
    treatmentPlanRepository: { listPlans: read, listOccurrences: read },
    petRepository: { getProfile: read, getProgress: read, getAwarenessSummary: read }
  }).load()

  assert.equal(result.ok, false)
  assert.equal(downstreamReads, 0)
})

test('pet home keeps an authoritative mode read failure visible before downstream reads', async () => {
  let downstreamReads = 0
  const read = async () => { downstreamReads += 1; return { ok: true, data: {} } }
  const result = await createPetHomeController({
    journeyRepository: {
      getProfile: async () => ({
        ok: true,
        data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } }
      }),
      getExperienceMode: async () => ({
        ok: false,
        error: { code: 'STORAGE_READ_FAILED', message: 'mode unreadable' }
      })
    },
    healthRepository: { migrateLegacyJourneyRecords: read, listHealthEvents: read },
    reminderRepository: { listReminders: read },
    treatmentPlanRepository: { listPlans: read, listOccurrences: read },
    petRepository: { getProfile: read, getProgress: read, getAwarenessSummary: read }
  }).load()

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_READ_FAILED')
  assert.equal(downstreamReads, 0)
})

test('awareness reply receives only mode and five aggregates while storage writes stay marker-free', async () => {
  const marker = 'note-concern-family-imaging-value-time-duration-trend-private-marker'
  const sleepAt = new Date(2026, 7, 2, 22, 0).getTime()
  const wakeAt = new Date(2026, 7, 3, 6, 0).getTime()
  const values = new Map(Object.entries({
    'canoe:v1:breast-awareness-observations': {
      schemaVersion: 1,
      entries: [{
        id: 'obs_20260802_private',
        observedAt: '2026-08-02',
        concernType: 'imaging-follow-up',
        note: marker,
        nextStep: 'prepare-appointment',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    },
    'canoe:v1:wellness-sleep-sessions': {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        sessionId: 'slp_20260803_private1',
        sleepAt,
        wakeAt,
        wakeDate: '2026-08-03',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    },
    'canoe:v1:wellness-weight-records': {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        recordId: 'wgt_20260803',
        localDate: '2026-08-03',
        measuredAt: NOW,
        valueKg: 63.7,
        inputUnit: 'kg',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    }
  }))
  const progressWrites = []
  const storage = {
    get: (key) => values.get(key),
    set: (key, value) => {
      values.set(key, value)
      if (key === 'canoe:v1:pet-progress') progressWrites.push(value)
    },
    remove: (key) => values.delete(key)
  }
  const localPetRepository = createLocalPetRepository({ storage, now: () => NOW })
  const historyWrites = []
  const petRepository = {
    ...localPetRepository,
    recordReply: async (replyId) => {
      historyWrites.push(replyId)
      return localPetRepository.recordReply(replyId)
    }
  }
  const replyContexts = []
  const selectedReply = {
    replyId: 'awareness-safe-1',
    fragmentIds: ['generic-safe'],
    text: '小舟，我在这里陪你。'
  }
  const treatmentCall = async () => { throw new Error(marker) }
  const result = await createPetHomeController({
    journeyRepository: {
      getProfile: async () => ({
        ok: true,
        data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } }
      }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' })
    },
    healthRepository: { migrateLegacyJourneyRecords: treatmentCall, listHealthEvents: treatmentCall },
    reminderRepository: { listReminders: treatmentCall },
    treatmentPlanRepository: { listPlans: treatmentCall, listOccurrences: treatmentCall },
    reconcileTreatmentCompletions: treatmentCall,
    petRepository,
    now: () => NOW,
    selectAwarenessReply: (context) => {
      replyContexts.push(context)
      return { ok: true, data: selectedReply }
    }
  }).load()

  assert.equal(result.ok, true)
  assert.deepEqual(Object.keys(replyContexts[0]).sort(), [
    'hasPrepareConsultation', 'hasRecentSleep', 'hasRecentWeight',
    'latestObservationDate', 'mode', 'observationCount'
  ].sort())
  assert.deepEqual(replyContexts[0], {
    mode: 'awareness',
    observationCount: 1,
    latestObservationDate: '2026-08-02',
    hasPrepareConsultation: true,
    hasRecentSleep: true,
    hasRecentWeight: true
  })
  assert.equal((await petRepository.recordReply(result.data.reply.replyId)).ok, true)
  const history = await petRepository.getDialogueHistory()
  const progress = await petRepository.getProgress()
  const exposed = JSON.stringify({
    context: replyContexts,
    controller: result.data,
    selectedReply,
    historyWrites,
    history: history.data,
    progress: progress.data,
    progressWrites
  })
  assert.equal(exposed.includes(marker), false)
  assert.deepEqual(historyWrites, ['awareness-safe-1'])
  assert.equal(progressWrites.length, 1)
  assert.deepEqual(progressWrites[0].processedEventIds, [
    'evt_wellness_sleep_20260803',
    'evt_wellness_weight_20260803'
  ])
  assert.equal(JSON.stringify(progressWrites).includes(marker), false)
})

test('wellness-backed pet reconciliation keeps values, times, and notes out of controller, reply, and history', async () => {
  const sleepAt = new Date(2026, 7, 2, 23, 31, 12, 123).getTime()
  const wakeAt = new Date(2026, 7, 3, 6, 17, 34, 456).getTime()
  const measuredAt = new Date(2026, 7, 3, 8, 47, 56, 789).getTime()
  const privateNote = 'wellness-private-note-should-never-leave-storage'
  const values = new Map(Object.entries({
    'canoe:v1:wellness-sleep-sessions': {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        sessionId: 'slp_20260803_private1',
        sleepAt,
        wakeAt,
        wakeDate: '2026-08-03',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    },
    'canoe:v1:wellness-weight-records': {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        recordId: 'wgt_20260803',
        localDate: '2026-08-03',
        measuredAt,
        valueKg: 63.7,
        inputUnit: 'kg',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    }
  }))
  const storage = {
    get: (key) => values.get(key),
    set: (key, value) => values.set(key, value),
    remove: (key) => values.delete(key)
  }
  const petRepository = createLocalPetRepository({ storage, now: () => NOW })
  const deps = petDependencies({
    petRepository,
    healthRepository: {
      listHealthEvents: async () => ({ ok: true, data: [{
        eventId: 'evt_20260803_private123',
        eventType: 'emotion',
        localDate: '2026-08-03',
        note: privateNote,
        deletedAt: null
      }] })
    },
    reminderRepository: { listReminders: async () => ({ ok: true, data: [] }) }
  })

  const result = await createPetHomeController(deps).load()
  assert.equal(result.ok, true)
  assert.equal(result.data.recordCount, 3)
  if (result.data.reply) assert.equal((await petRepository.recordReply(result.data.reply.replyId)).ok, true)
  const history = await petRepository.getDialogueHistory()
  const progress = await petRepository.getProgress()

  assert.equal(history.ok, true)
  assert.deepEqual(progress.data.processedEventIds, [
    'evt_20260803_private123',
    'evt_wellness_sleep_20260803',
    'evt_wellness_weight_20260803'
  ])
  const exposed = JSON.stringify({ controller: result.data, reply: result.data.reply, history: history.data })
  for (const privateValue of ['63.7', String(sleepAt), String(wakeAt), String(measuredAt), privateNote]) {
    assert.equal(exposed.includes(privateValue), false, privateValue)
  }
})

test('pet home derives room furnishings from the cumulative local record count', async () => {
  const deps = petDependencies({
    healthRepository: {
      listHealthEvents: async () => ({ ok: true, data: [
        { eventId: 'evt_room_one_202608031', eventType: 'medication', deletedAt: null },
        { eventId: 'evt_room_two_202608032', eventType: 'examination', deletedAt: null },
        { eventId: 'evt_room_three_20260803', eventType: 'treatment', deletedAt: null }
      ] })
    }
  })

  const result = await createPetHomeController(deps).load()

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.roomItems.filter((item) => item.unlocked).map((item) => item.id), [
    'compact-desk',
    'desk-vase',
    'leaf-plant'
  ])
})

test('pet home includes a privacy-safe plan task and routes it back to its calendar occurrence', async () => {
  const deps = petDependencies()
  deps.treatmentPlanRepository = {
    reconcileCompletedEvents: async () => ({ ok: true, data: { completedIds: [] } }),
    listPlans: async () => ({ ok: true, data: [{ planId: 'tpl_plan00001', title: '绝不能进入宠物任务的方案名称', status: 'active' }] }),
    listOccurrences: async () => ({ ok: true, data: [{
      occurrenceId: 'toc_tpl_plan00001_0001', planId: 'tpl_plan00001', scheduledDate: '2026-08-03',
      actualDate: null, state: 'pending', completedEventId: null
    }] })
  }
  const result = await createPetHomeController(deps).load()
  const task = result.data.tasks.find((item) => item.sourceKind === 'treatment-plan')

  assert.equal(task.taskId, 'toc_tpl_plan00001_0001')
  assert.equal(task.title, '治疗安排')
  assert.equal(JSON.stringify(task).includes('绝不能进入'), false)

  const routes = []
  const definition = createCompanionPageDefinition({ navigateTo: ({ url }) => routes.push(url) })
  const page = {
    data: { ...definition.data, tasks: [task] },
    setData(patch) { Object.assign(this.data, patch) }
  }
  definition.onRecordTask.call(page, { currentTarget: { dataset: { taskId: task.taskId } } })
  assert.deepEqual(routes, ['/pages/treatment-calendar/treatment-calendar?occurrenceId=toc_tpl_plan00001_0001'])
})

test('pet home reconciles generated records before exposing plan tasks', async () => {
  const occurrence = {
    occurrenceId: 'toc_tpl_plan00001_0001', planId: 'tpl_plan00001', scheduledDate: '2026-08-03',
    actualDate: null, state: 'pending', completedEventId: null
  }
  const eventId = 'evt_plan_0123456789abcdef0123456789abcdef'
  const reconciliationCalls = []
  const deps = petDependencies({
    healthRepository: {
      listHealthEvents: async () => ({ ok: true, data: [{
        eventId, eventType: 'treatment', localDate: '2026-08-03', localTime: '10:00',
        occurredAt: NOW, deletedAt: null, items: [{ labelSnapshot: '本机方案名' }],
        details: { sessionLabel: '', hospital: '' }, note: ''
      }] })
    }
  })
  deps.treatmentPlanRepository = {
    reconcileCompletedEvents: async (events) => {
      reconciliationCalls.push(events)
      occurrence.state = 'completed'
      occurrence.actualDate = '2026-08-03'
      occurrence.completedEventId = eventId
      return { ok: true, data: { completedIds: [occurrence.occurrenceId] } }
    },
    listPlans: async () => ({ ok: true, data: [{ planId: 'tpl_plan00001', title: '本机方案名', status: 'active' }] }),
    listOccurrences: async () => ({ ok: true, data: [occurrence] })
  }

  const result = await createPetHomeController(deps).load()

  assert.equal(reconciliationCalls.length, 1)
  assert.equal(result.data.tasks.some((item) => item.sourceKind === 'treatment-plan'), false)
})

test('pet home excludes paused and archived plans and contains thrown reconciliation failures', async () => {
  for (const status of ['paused', 'archived']) {
    const deps = petDependencies()
    deps.reconcileTreatmentCompletions = async () => { throw new Error('boom') }
    deps.treatmentPlanRepository = {
      reconcileCompletedEvents: async () => ({ ok: true, data: {} }),
      listPlans: async () => ({ ok: true, data: [{ planId: 'tpl_plan00001', title: '不主动提醒', status }] }),
      listOccurrences: async () => ({ ok: true, data: [{
        occurrenceId: 'toc_tpl_plan00001_0001', planId: 'tpl_plan00001', scheduledDate: '2026-08-03',
        actualDate: null, state: 'pending', completedEventId: null
      }] })
    }
    const result = await createPetHomeController(deps).load()
    assert.equal(result.ok, true)
    assert.equal(result.data.tasks.some((item) => item.sourceKind === 'treatment-plan'), false)
    assert.match(result.data.taskWarning, /同步|查看/)
  }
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

test('a cancelled pet home load does not record an unseen welcome reply', async () => {
  let resolveHistory
  const writes = []
  const history = new Promise((resolve) => { resolveHistory = resolve })
  const deps = petDependencies({
    petRepository: {
      getDialogueHistory: () => history,
      recordReply: async (replyId) => {
        writes.push(replyId)
        return { ok: true, data: {} }
      }
    }
  })
  const { page } = interactionPage({
    getRepository: () => deps.journeyRepository,
    getHealthEventRepository: () => deps.healthRepository,
    getTreatmentReminderRepository: () => deps.reminderRepository,
    getPetRepository: () => deps.petRepository,
    now: deps.now
  })

  const pending = page.loadPetHome()
  await new Promise((resolve) => setImmediate(resolve))
  page.onHide()
  resolveHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await pending

  assert.deepEqual(writes, [])
  assert.equal(page.data.reply, null)
  assert.equal(page._welcomed, undefined)
})

test('pet home exposes four guided intents, task actions and a dedicated pet profile entry', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/companion/companion.wxml'), 'utf8')
  for (const copy of ['看看今天安排', '记录刚刚发生的事', '说说现在的感受', '只想安静一下']) {
    assert.match(source, new RegExp(copy))
  }
  for (const handler of ['onPrepareTask', 'onSnoozeTask', 'onRecordTask', 'onPetProfile']) {
    assert.match(source, new RegExp(`bindtap="${handler}"`))
  }
  assert.match(source, /wx:key="taskId"/)
  assert.equal((source.match(/data-task-id="\{\{item\.taskId\}\}"/g) || []).length, 3)
  assert.doesNotMatch(source, /data-reminder-id="\{\{item\.reminderId\}\}"/)
  assert.match(source, /<pet-avatar/)
  assert.equal(PET_PROFILE_ROUTE, '/pages/pet-profile/pet-profile')
})

test('companion view replaces treatment growth and tasks with safe awareness entrances in awareness mode', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/companion/companion.wxml'), 'utf8')

  assert.match(source, /wx:if="\{\{experienceMode === 'awareness'\}\}" class="companion__awareness"/)
  for (const copy of ['日常关注', '去记录', '看看资料']) assert.match(source, new RegExp(copy))
  assert.match(source, /class="companion__growth"[^>]*wx:if="\{\{experienceMode === 'care-journey'\}\}"/)
  assert.match(source, /class="companion__tasks"[^>]*wx:if="\{\{experienceMode === 'care-journey'\}\}"/)
  assert.match(source, /最近安排/)
  assert.match(source, /一起收好了 \{\{recordCount\}\} 条记录/)
  assert.equal((source.match(/<pet-avatar\b/g) || []).length, 1)
  assert.equal((source.match(/<pet-room-scene\b/g) || []).length, 1)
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

test('all awareness replies keep using only mode plus five aggregate fields', async () => {
  const contexts = []
  const writes = []
  const { page } = interactionPage({
    now: () => NOW,
    selectAwarenessReply: (context) => {
      contexts.push(context)
      return {
        ok: true,
        data: {
          replyId: `awareness-page-${contexts.length}`,
          fragmentIds: ['generic-safe'],
          text: '小舟，我在这里陪你。'
        }
      }
    },
    getRepository: () => ({
      saveCompanionFeeling: async () => ({ ok: true, data: {} })
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    experienceMode: 'awareness',
    stageId: null,
    tasks: [],
    awarenessSummary: {
      observationCount: 1,
      latestObservationDate: '2026-08-02',
      hasPrepareConsultation: true,
      hasRecentSleep: false,
      hasRecentWeight: true
    }
  })

  await page.onFeelingSelect({ currentTarget: { dataset: { feelingId: 'calm' } } })
  await page.onIntentSelect({ currentTarget: { dataset: { intent: 'quiet' } } })
  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })

  assert.equal(contexts.length, 3)
  for (const context of contexts) {
    assert.deepEqual(Object.keys(context).sort(), [
      'hasPrepareConsultation', 'hasRecentSleep', 'hasRecentWeight',
      'latestObservationDate', 'mode', 'observationCount'
    ].sort())
  }
  assert.deepEqual(writes, ['awareness-page-1', 'awareness-page-2', 'awareness-page-3'])
  assert.equal(page.data.reply.replyId, 'awareness-page-3')
})

test('malformed in-memory awareness summary fails closed for ordinary and direct replies', async () => {
  let awarenessSelectorCalls = 0
  let careInteractionCalls = 0
  const writes = []
  const { page } = interactionPage({
    now: () => NOW,
    selectAwarenessReply: () => {
      awarenessSelectorCalls += 1
      return { ok: true, data: { replyId: 'unexpected-awareness', fragmentIds: [], text: 'unexpected' } }
    },
    selectInteractionReply: () => {
      careInteractionCalls += 1
      return { ok: true, data: { replyId: 'unexpected-care', fragmentIds: [], text: 'unexpected' } }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      getPetReplySequence: async () => ({ ok: true, data: {} }),
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    experienceMode: 'awareness',
    awarenessSummary: {
      observationCount: 1,
      latestObservationDate: '2026-02-31',
      hasPrepareConsultation: false,
      hasRecentSleep: false,
      hasRecentWeight: false
    }
  })

  await page.onIntentSelect({ currentTarget: { dataset: { intent: 'quiet' } } })
  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })

  assert.equal(awarenessSelectorCalls, 0)
  assert.equal(careInteractionCalls, 0)
  assert.deepEqual(writes, [])
  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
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

test('a feeling reply history read failure clears its pose and restores the selected base', async () => {
  const { page } = interactionPage({
    getRepository: () => ({ saveCompanionFeeling: async () => ({ ok: true, data: {} }) }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'read failed' } })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  await page.onFeelingSelect({ currentTarget: { dataset: { feelingId: 'sad' } } })

  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
})

test('a today-plan reply selector failure clears its pose and restores the selected base', async () => {
  const throwingEntries = new Proxy([], {
    get(target, property, receiver) {
      if (property === 'flatMap') throw new Error('selector failed')
      return Reflect.get(target, property, receiver)
    }
  })
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: throwingEntries, snoozedReminders: [] } })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  await page.onIntentSelect({ currentTarget: { dataset: { intent: 'today-plan' } } })

  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
})

test('a quiet reply history read failure clears its pose and restores the selected base', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'read failed' } })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  await page.onIntentSelect({ currentTarget: { dataset: { intent: 'quiet' } } })

  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
})

test('dismissing a reply while history is pending prevents the old reply from reappearing or recording', async () => {
  let resolveHistory
  let writes = 0
  const history = new Promise((resolve) => { resolveHistory = resolve })
  const { page } = interactionPage({
    selectInteractionReply: () => ({
      ok: true, data: { replyId: 'reply-deferred', fragmentIds: ['fixture'], text: '小舟，我在这里。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: () => history,
      recordReply: async () => { writes += 1; return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  const pending = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  page.onDismissReply()
  resolveHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await pending

  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
  assert.equal(writes, 0)
})

test('hiding the page while history is pending prevents the old reply from reappearing or recording', async () => {
  let resolveHistory
  let writes = 0
  const history = new Promise((resolve) => { resolveHistory = resolve })
  const { page } = interactionPage({
    selectInteractionReply: () => ({
      ok: true, data: { replyId: 'reply-hidden', fragmentIds: ['fixture'], text: '小舟，我在这里。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: () => history,
      recordReply: async () => { writes += 1; return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  const pending = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  page.onHide()
  resolveHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await pending

  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
  assert.equal(writes, 0)
})

test('a previous run motion end cannot complete a new interaction whose history is still pending', async () => {
  let historyReads = 0
  let resolveSecondHistory
  const secondHistory = new Promise((resolve) => { resolveSecondHistory = resolve })
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => {
        historyReads += 1
        if (historyReads === 2) return secondHistory
        return { ok: true, data: { entries: [], snoozedReminders: [] } }
      },
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'tired', baseExpression: 'quiet', expression: 'quiet'
  })

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  const previousRun = page.data.motionRun
  page.onDismissReply()
  const pending = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  await page.onPetMotionEnd({ detail: { motionRun: previousRun } })

  assert.equal(page._petInteractionState.phase, 'reacting')
  assert.equal(page._petInteractionState.active.hitZone, 'body')
  resolveSecondHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await pending
  assert.equal(page.data.motion, 'smile')
  assert.equal(page.data.expression, 'happy')
})

test('pet home reload preserves every transient reply field while an interaction is reacting', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })
  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  const transient = {
    reply: page.data.reply,
    replyVisible: page.data.replyVisible,
    motion: page.data.motion,
    expression: page.data.expression
  }

  page.applyPetHomeView({
    profile: { nickname: '小舟', reducedMotion: false }, rewards: [], tasks: [{ taskState: 'today' }],
    reply: null, syncPending: false
  })

  assert.equal(page.data.reply, transient.reply)
  assert.equal(page.data.replyVisible, transient.replyVisible)
  assert.equal(page.data.motion, transient.motion)
  assert.equal(page.data.expression, transient.expression)
})

test('pet home reload preserves every transient reply field while an interaction is quiet', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })
  await page.handlePetInteraction({
    interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null
  })
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  assert.equal(page._petInteractionState.phase, 'quiet')
  const transient = {
    reply: page.data.reply,
    replyVisible: page.data.replyVisible,
    motion: page.data.motion,
    expression: page.data.expression
  }

  page.applyPetHomeView({
    profile: { nickname: '小舟', reducedMotion: false }, rewards: [], tasks: [{ taskState: 'today' }],
    reply: null, syncPending: false
  })

  assert.equal(page.data.reply, transient.reply)
  assert.equal(page.data.replyVisible, transient.replyVisible)
  assert.equal(page.data.motion, transient.motion)
  assert.equal(page.data.expression, transient.expression)
})

test('care to awareness mode switch cancels a reacting pending reply and clears care transients', async () => {
  let resolveHistory
  const history = new Promise((resolve) => { resolveHistory = resolve })
  let selectorCalls = 0
  const writes = []
  const { page } = interactionPage({
    selectInteractionReply: () => {
      selectorCalls += 1
      return { ok: true, data: { replyId: 'stale-care-reply', fragmentIds: [], text: 'stale care' } }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => history,
      getPetReplySequence: async () => ({ ok: true, data: {} }),
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    experienceMode: 'care-journey',
    reply: { replyId: 'old-care-visible', fragmentIds: [], text: 'old care' },
    replyVisible: true,
    motion: 'look-task',
    selectedFeelingId: 'sad',
    baseExpression: 'concerned',
    expression: 'concerned',
    showFeelings: true,
    expandedTaskId: 'rmd_old_care_task1234',
    saveNotice: 'old care notice'
  })

  const pending = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  assert.equal(page._petInteractionState.phase, 'reacting')
  page.applyPetHomeView({
    experienceMode: 'awareness',
    profile: { nickname: '小舟', reducedMotion: false },
    rewards: [],
    roomItems: derivePetRoomItems(0, 1),
    tasks: [],
    reply: null,
    syncPending: false,
    taskWarning: '',
    awarenessSummary: {
      observationCount: 0,
      latestObservationDate: null,
      hasPrepareConsultation: false,
      hasRecentSleep: false,
      hasRecentWeight: false
    }
  })
  resolveHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await pending

  assert.equal(page.data.experienceMode, 'awareness')
  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.baseExpression, 'neutral')
  assert.equal(page.data.expression, 'neutral')
  assert.equal(page.data.selectedFeelingId, '')
  assert.equal(page.data.care.id, 'quiet')
  assert.equal(page.data.showFeelings, false)
  assert.equal(page.data.expandedTaskId, '')
  assert.equal(page.data.saveNotice, '')
  assert.equal(selectorCalls, 0)
  assert.deepEqual(writes, [])
})

test('care to awareness mode switch dismisses an already quiet interaction', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  await page.handlePetInteraction({
    interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null
  })
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  assert.equal(page._petInteractionState.phase, 'quiet')

  page.applyPetHomeView({
    experienceMode: 'awareness',
    profile: { nickname: '小舟', reducedMotion: false },
    rewards: [],
    tasks: [],
    reply: null,
    syncPending: false,
    awarenessSummary: {
      observationCount: 0,
      latestObservationDate: null,
      hasPrepareConsultation: false,
      hasRecentSleep: false,
      hasRecentWeight: false
    }
  })

  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'neutral')
})

test('awareness to care mode switch cancels a pending awareness reply symmetrically', async () => {
  let resolveHistory
  const history = new Promise((resolve) => { resolveHistory = resolve })
  let selectorCalls = 0
  const writes = []
  const { page } = interactionPage({
    selectAwarenessReply: () => {
      selectorCalls += 1
      return { ok: true, data: { replyId: 'stale-awareness-reply', fragmentIds: [], text: 'stale awareness' } }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => history,
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    experienceMode: 'awareness',
    awarenessSummary: {
      observationCount: 1,
      latestObservationDate: '2026-08-03',
      hasPrepareConsultation: false,
      hasRecentSleep: true,
      hasRecentWeight: false
    },
    reply: { replyId: 'old-awareness-visible', fragmentIds: [], text: 'old awareness' },
    replyVisible: true,
    motion: 'listen',
    expression: 'happy',
    showFeelings: true,
    saveNotice: 'old awareness notice'
  })

  const pending = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  page.applyPetHomeView({
    experienceMode: 'care-journey',
    profile: { nickname: '小舟', reducedMotion: false },
    rewards: [],
    tasks: [],
    reply: null,
    syncPending: false,
    taskWarning: ''
  })
  resolveHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await pending

  assert.equal(page.data.experienceMode, 'care-journey')
  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'neutral')
  assert.equal(page.data.showFeelings, false)
  assert.equal(page.data.saveNotice, '')
  assert.equal(selectorCalls, 0)
  assert.deepEqual(writes, [])
})

test('care to awareness mode switch invalidates a delayed saved feeling restore', async () => {
  let resolveFeeling
  const feeling = new Promise((resolve) => { resolveFeeling = resolve })
  const { page } = interactionPage({
    getRepository: () => ({
      getCompanionFeeling: async () => feeling
    })
  })

  const pending = page.loadSavedFeeling()
  page.applyPetHomeView({
    experienceMode: 'awareness',
    profile: { nickname: '小舟', reducedMotion: false },
    rewards: [],
    tasks: [],
    reply: null,
    syncPending: false,
    awarenessSummary: {
      observationCount: 0,
      latestObservationDate: null,
      hasPrepareConsultation: false,
      hasRecentSleep: false,
      hasRecentWeight: false
    }
  })
  resolveFeeling({ ok: true, data: { feelingId: 'sad', updatedAt: NOW } })
  await pending

  assert.equal(page.data.experienceMode, 'awareness')
  assert.equal(page.data.selectedFeelingId, '')
  assert.equal(page.data.baseExpression, 'neutral')
  assert.equal(page.data.expression, 'neutral')
  assert.equal(page.data.care.id, 'quiet')
})

test('awareness to care mode switch invalidates a delayed feeling save before reply work', async () => {
  let resolveSave
  const save = new Promise((resolve) => { resolveSave = resolve })
  const writes = []
  const { page } = interactionPage({
    getRepository: () => ({
      saveCompanionFeeling: async () => save
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    experienceMode: 'awareness',
    awarenessSummary: {
      observationCount: 0,
      latestObservationDate: null,
      hasPrepareConsultation: false,
      hasRecentSleep: false,
      hasRecentWeight: false
    }
  })

  const pending = page.onFeelingSelect({ currentTarget: { dataset: { feelingId: 'sad' } } })
  page.applyPetHomeView({
    experienceMode: 'care-journey',
    profile: { nickname: '小舟', reducedMotion: false },
    rewards: [],
    tasks: [],
    reply: null,
    syncPending: false,
    taskWarning: ''
  })
  resolveSave({ ok: true, data: { feelingId: 'sad', updatedAt: NOW } })
  await pending

  assert.equal(page.data.experienceMode, 'care-journey')
  assert.equal(page.data.selectedFeelingId, '')
  assert.equal(page.data.baseExpression, 'neutral')
  assert.equal(page.data.expression, 'neutral')
  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.deepEqual(writes, [])
})

test('care to awareness mode switch prevents a delayed snooze result from restoring care notice', async () => {
  let resolveSnooze
  const snooze = new Promise((resolve) => { resolveSnooze = resolve })
  const { page } = interactionPage({
    getPetRepository: () => ({
      snoozeReminder: async () => snooze
    })
  })
  const taskId = page.data.tasks[0].reminderId

  const pending = page.onSnoozeTask({ currentTarget: { dataset: { taskId } } })
  page.applyPetHomeView({
    experienceMode: 'awareness',
    profile: { nickname: '小舟', reducedMotion: false },
    rewards: [],
    tasks: [],
    reply: null,
    syncPending: false,
    awarenessSummary: {
      observationCount: 0,
      latestObservationDate: null,
      hasPrepareConsultation: false,
      hasRecentSleep: false,
      hasRecentWeight: false
    }
  })
  resolveSnooze({ ok: true, data: {} })
  await pending

  assert.equal(page.data.experienceMode, 'awareness')
  assert.deepEqual(page.data.tasks, [])
  assert.equal(page.data.saveNotice, '')
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'neutral')
})

test('hide cancels a reacting page interaction and restores the selected base', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })
  await page.handlePetInteraction({
    interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null
  })

  page.onHide()

  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
})

test('unload cancels a quiet page interaction and restores the selected base', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })
  await page.handlePetInteraction({
    interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null
  })
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  assert.equal(page._petInteractionState.phase, 'quiet')

  page.onUnload()

  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
})

test('a semantic head interaction shows one safe response and records one reply ID', async () => {
  const writes = []
  const { definition, page } = interactionPage({
    now: () => NOW,
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })

  await definition.onPetInteract.call(page, {
    detail: { interactionType: 'tap', hitZone: 'head', itemId: null, direction: null }
  })

  assert.equal(page.data.replyVisible, true)
  assert.match(page.data.reply.text, /^小舟，/)
  assert.equal(page.data.motion, 'gentle-nod')
  assert.equal(page.data.expression, 'soft')
  assert.deepEqual(writes, [page.data.reply.replyId])
})

test('body, scarf, quiet, stroke and unlocked items keep their own normalized safe contexts', async () => {
  const contexts = []
  const selectInteractionReply = (context) => {
    contexts.push(context)
    return {
      ok: true,
      data: {
        replyId: `reply-${contexts.length}`,
        fragmentIds: ['fixture'],
        text: '小舟，我在这里。'
      }
    }
  }
  const { definition, page } = interactionPage({
    now: () => NOW,
    selectInteractionReply,
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  const interactions = [
    { interactionType: 'tap', hitZone: 'body', itemId: null, direction: null },
    { interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null },
    { interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null },
    { interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'left' },
    ...['leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin'].map((itemId) => ({
      interactionType: 'item', hitZone: null, itemId, direction: null
    }))
  ]

  for (const interaction of interactions) {
    await page.handlePetInteraction(interaction)
    if (interaction.interactionType === 'long-press') page.onDismissReply()
    else await page.onPetMotionEnd()
  }

  assert.deepEqual(contexts.map(({ interactionType, hitZone, itemId }) => ({ interactionType, hitZone, itemId })), [
    { interactionType: 'tap', hitZone: 'body', itemId: null },
    { interactionType: 'tap', hitZone: 'scarf', itemId: null },
    { interactionType: 'long-press', hitZone: 'body', itemId: null },
    { interactionType: 'stroke', hitZone: 'body', itemId: null },
    { interactionType: 'item', hitZone: null, itemId: 'leaf-plant' },
    { interactionType: 'item', hitZone: null, itemId: 'warm-lamp' },
    { interactionType: 'item', hitZone: null, itemId: 'moon-cushion' },
    { interactionType: 'item', hitZone: null, itemId: 'scarf-pin' }
  ])
  assert.deepEqual(Object.keys(contexts[0]), [
    'nickname', 'interactionType', 'hitZone', 'itemId', 'stageId',
    'taskState', 'feelingId', 'timeBand', 'recordCount', 'scene', 'interactionCount'
  ])
  assert.equal(JSON.stringify(contexts).includes('不应进入'), false)
})

test('locked item interactions are ignored before reply selection or history writes', async () => {
  let selections = 0
  let writes = 0
  const { page } = interactionPage({
    selectInteractionReply: () => { selections += 1; return { ok: false, error: { message: 'unused' } } },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [] } }),
      recordReply: async () => { writes += 1; return { ok: true, data: {} } }
    })
  })
  page.data.unlockedItems = ['leaf-plant']

  await page.handlePetInteraction({
    interactionType: 'item', hitZone: null, itemId: 'warm-lamp', direction: null
  })

  assert.equal(selections, 0)
  assert.equal(writes, 0)
  assert.equal(page.data.reply, null)
})

test('companion home ignores a synthetic journey tap before selection or success counting', async () => {
  let historyReads = 0
  let selections = 0
  const { page } = interactionPage({
    selectInteractionReply: () => {
      selections += 1
      return {
        ok: true,
        data: { replyId: 'journey-only', fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => {
        historyReads += 1
        return { ok: true, data: { entries: [], snoozedReminders: [] } }
      },
      recordReply: async () => ({ ok: true, data: {} })
    })
  })

  await page.handlePetInteraction({
    interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null
  })

  assert.equal(historyReads, 0)
  assert.equal(selections, 0)
  assert.equal(page._successfulPetInteractions || 0, 0)
  assert.equal(page.data.reply, null)
})

test('a history write failure keeps the interaction reply and never mutates tasks or growth', async () => {
  const { page } = interactionPage({
    now: () => NOW,
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: 'write failed' } })
    })
  })
  const tasks = structuredClone(page.data.tasks)
  const rewards = structuredClone(page.data.rewards)

  await page.handlePetInteraction({
    interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'right'
  })

  assert.equal(page.data.replyVisible, true)
  assert.match(page.data.reply.text, /^小舟，/)
  assert.equal(page.data.recordCount, 12)
  assert.deepEqual(page.data.tasks, tasks)
  assert.deepEqual(page.data.rewards, rewards)
})

test('no-feeling direct interactions continue their ordered reply sequence across pages', async () => {
  const sequence = { cursor: 0, lastFragmentId: null }
  const reads = []
  const advances = []
  const selected = []
  const fragments = {
    ordinary: ['ordinary-1', 'ordinary-2'],
    encouragement: ['encourage-1', 'encourage-2']
  }
  const selectInteractionReply = (context, history) => {
    selected.push({ context, sequence: history.sequence })
    const tier = context.interactionCount < 3 ? 'ordinary' : 'encouragement'
    const pool = fragments[tier]
    const lastIndex = pool.indexOf(history.sequence.lastFragmentId)
    const fragmentId = pool[lastIndex >= 0
      ? (lastIndex + 1) % pool.length
      : history.sequence.cursor % pool.length]
    return {
      ok: true,
      data: { replyId: `reply-${fragmentId}`, fragmentIds: [fragmentId], text: `小舟，${fragmentId}` }
    }
  }
  const petRepository = {
    getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
    getPetReplySequence: async (sceneId) => {
      reads.push(sceneId)
      return { ok: true, data: { ...sequence } }
    },
    recordReply: async () => ({ ok: true, data: {} }),
    advancePetReplySequence: async (sceneId, fragmentId) => {
      advances.push([sceneId, fragmentId])
      sequence.cursor += 1
      sequence.lastFragmentId = fragmentId
      return { ok: true, data: { ...sequence } }
    }
  }
  const pageOptions = { selectInteractionReply, getPetRepository: () => petRepository }
  const { page } = interactionPage(pageOptions)
  const interaction = { interactionType: 'tap', hitZone: 'body', itemId: null, direction: null }

  for (let count = 1; count <= 4; count += 1) {
    await page.handlePetInteraction(interaction)
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }

  assert.deepEqual(selected.map(({ context }) => context.scene), [
    'home-direct', 'home-direct', 'home-direct', 'home-direct'
  ])
  assert.deepEqual(selected.map(({ context }) => context.interactionCount), [1, 2, 3, 4])
  assert.deepEqual(selected.map(({ sequence: replySequence }) => replySequence.lastFragmentId), [
    null, 'ordinary-1', 'ordinary-2', 'encourage-1'
  ])
  assert.deepEqual(advances, [
    ['home-direct', 'ordinary-1'],
    ['home-direct', 'ordinary-2'],
    ['home-direct', 'encourage-1'],
    ['home-direct', 'encourage-2']
  ])
  assert.deepEqual(reads, ['home-direct', 'home-direct', 'home-direct', 'home-direct'])

  const { page: reopenedPage } = interactionPage(pageOptions)
  await reopenedPage.handlePetInteraction(interaction)

  assert.equal(reopenedPage.data.reply.fragmentIds[0], 'ordinary-1')
  assert.equal(selected[4].context.interactionCount, 1)
  assert.deepEqual(selected[4].sequence, { cursor: 4, lastFragmentId: 'encourage-2' })
})

test('a direct sequence write failure keeps the reply visible without advancing its cursor', async () => {
  const sequence = { cursor: 0, lastFragmentId: null }
  let advanceCalls = 0
  const { page } = interactionPage({
    selectInteractionReply: (context, history) => {
      assert.equal(context.scene, 'home-direct')
      assert.equal(context.interactionCount, 1)
      assert.deepEqual(history.sequence, sequence)
      return {
        ok: true,
        data: { replyId: 'reply-ordinary-1', fragmentIds: ['ordinary-1'], text: '小舟，ordinary-1' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      getPetReplySequence: async () => ({ ok: true, data: { ...sequence } }),
      recordReply: async () => ({ ok: true, data: {} }),
      advancePetReplySequence: async () => {
        advanceCalls += 1
        return { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: 'sequence write failed' } }
      }
    })
  })

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })

  assert.equal(page.data.replyVisible, true)
  assert.equal(page.data.reply.fragmentIds[0], 'ordinary-1')
  assert.equal(advanceCalls, 1)
  assert.deepEqual(sequence, { cursor: 0, lastFragmentId: null })
})

test('a direct sequence read failure keeps the reply visible without advancing a cursor', async () => {
  let advanceCalls = 0
  const { page } = interactionPage({
    selectInteractionReply: (context, history) => {
      assert.equal(context.scene, 'home-direct')
      assert.equal(context.interactionCount, 1)
      assert.deepEqual(history.sequence, {})
      return {
        ok: true,
        data: { replyId: 'reply-read-failure', fragmentIds: ['ordinary-1'], text: '小舟，ordinary-1' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      getPetReplySequence: async () => ({ ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'sequence read failed' } }),
      recordReply: async () => ({ ok: true, data: {} }),
      advancePetReplySequence: async () => { advanceCalls += 1; return { ok: true, data: {} } }
    })
  })

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })

  assert.equal(page.data.replyVisible, true)
  assert.equal(page.data.reply.fragmentIds[0], 'ordinary-1')
  assert.equal(advanceCalls, 0)
})

test('rapid pet inputs keep only the last queued interaction and motion end consumes it', async () => {
  const selected = []
  const writes = []
  const { page } = interactionPage({
    selectInteractionReply: (context) => {
      selected.push(`${context.interactionType}:${context.hitZone || context.itemId}`)
      return {
        ok: true,
        data: { replyId: `reply-${selected.length}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  const first = page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })
  page.handlePetInteraction({ interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null })

  await first
  assert.deepEqual(selected, ['tap:head'])
  await page.onPetMotionEnd()

  assert.deepEqual(selected, ['tap:head', 'tap:scarf'])
  assert.deepEqual(writes, ['reply-1', 'reply-2'])
  await page.onPetMotionEnd()
  assert.equal(page.data.motion, 'breathe')
})

test('queued interactions restart the same finite motion with a new run token', async () => {
  const selected = []
  const { page } = interactionPage({
    selectInteractionReply: (context) => {
      selected.push(`${context.interactionType}:${context.hitZone || context.itemId}`)
      return {
        ok: true,
        data: { replyId: `same-motion-${selected.length}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null
  })
  page.handlePetInteraction({
    interactionType: 'item', hitZone: null, itemId: 'scarf-pin', direction: null
  })
  await first
  assert.equal(page.data.motion, 'scarf-sway')
  assert.equal(page.data.motionRun, 1)

  await page.onPetMotionEnd()
  assert.equal(page.data.motion, 'scarf-sway')
  assert.equal(page.data.motionRun, 2)
  assert.deepEqual(selected, ['tap:scarf', 'item:scarf-pin'])

  await page.onPetMotionEnd()
  assert.equal(page._petInteractionState.phase, 'idle')
})

test('queued promotion declares its new run before an old run can complete it and starts once', async () => {
  let resolveFirstHistory
  let historyReads = 0
  let promotion
  let duplicateCompletion
  let phaseAfterDuplicate
  const selected = []
  const firstHistory = new Promise((resolve) => { resolveFirstHistory = resolve })
  const { page } = interactionPage({
    selectInteractionReply: (context) => {
      selected.push(`${context.interactionType}:${context.hitZone}`)
      return {
        ok: true,
        data: { replyId: `queued-run-${selected.length}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: () => {
        historyReads += 1
        return historyReads === 1
          ? firstHistory
          : Promise.resolve({ ok: true, data: { entries: [], snoozedReminders: [] } })
      },
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  page.setData = function setData(patch) {
    Object.assign(this.data, patch)
    if (patch.motionRun === 1 && !promotion) {
      promotion = this.onPetMotionEnd({ detail: { motionRun: 1 } })
      duplicateCompletion = this.onPetMotionEnd({ detail: { motionRun: 1 } })
      phaseAfterDuplicate = this._petInteractionState.phase
    }
  }

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  resolveFirstHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await first
  await Promise.all([promotion, duplicateCompletion])

  assert.equal(phaseAfterDuplicate, 'reacting')
  assert.deepEqual(selected, ['tap:head', 'tap:body'])
  assert.equal(page.data.motionRun, 2)
  assert.equal(page._petInteractionState.phase, 'reacting')
  assert.equal(page._petInteractionState.active.hitZone, 'body')
})

async function assertQueuedPromotionCancellation(lifecycleMethod) {
  let resolveFirstHistory
  let historyReads = 0
  let promotion
  let writes = 0
  const firstHistory = new Promise((resolve) => { resolveFirstHistory = resolve })
  const { page } = interactionPage({
    selectInteractionReply: (context) => ({
      ok: true,
      data: { replyId: `cancel-${context.hitZone}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: () => {
        historyReads += 1
        return historyReads === 1
          ? firstHistory
          : Promise.resolve({ ok: true, data: { entries: [], snoozedReminders: [] } })
      },
      recordReply: async () => { writes += 1; return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })
  page.setData = function setData(patch) {
    Object.assign(this.data, patch)
    if (patch.motionRun === 1 && !promotion) {
      promotion = this.onPetMotionEnd({ detail: { motionRun: 1 } })
      this[lifecycleMethod]()
    }
  }

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  resolveFirstHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await first
  await promotion

  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
  assert.equal(writes, 0)
}

test('dismiss during queued promotion prevents its awaited continuation from reviving the reply', async () => {
  await assertQueuedPromotionCancellation('onDismissReply')
})

test('hide during queued promotion prevents its awaited continuation from reviving the reply', async () => {
  await assertQueuedPromotionCancellation('onHide')
})

test('unload during queued promotion prevents its awaited continuation from reviving the reply', async () => {
  await assertQueuedPromotionCancellation('onUnload')
})

test('reduced motion drains queued same-motion interactions once per run token', async () => {
  const selected = []
  const { page } = interactionPage({
    selectInteractionReply: (context) => {
      selected.push(`${context.interactionType}:${context.hitZone || context.itemId}`)
      return {
        ok: true,
        data: { replyId: `reduced-same-${selected.length}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  page.data.reducedMotion = true
  page.setData = function setData(patch) {
    const previousRun = this.data.motionRun
    Object.assign(this.data, patch)
    if (patch.motionRun > previousRun) this.onPetMotionEnd()
  }

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null
  })
  const second = page.handlePetInteraction({
    interactionType: 'item', hitZone: null, itemId: 'scarf-pin', direction: null
  })
  await Promise.all([first, second])

  assert.deepEqual(selected, ['tap:scarf', 'item:scarf-pin'])
  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page.data.motionRun, 2)
})

test('duplicate active component events write once and long press stays quiet until dismissed', async () => {
  let writes = 0
  const { definition, page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [] } }),
      recordReply: async () => { writes += 1; return { ok: true, data: {} } }
    })
  })
  const event = { detail: { interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null } }

  await Promise.all([
    definition.onPetInteract.call(page, event),
    definition.onPetInteract.call(page, event)
  ])
  await page.onPetMotionEnd()

  assert.equal(writes, 1)
  assert.equal(page.data.motion, 'curl')
  assert.equal(page.data.replyVisible, true)
  page.onDismissReply()
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.replyVisible, false)
})

test('visible pet controls dispatch through the same semantic interaction coordinator', async () => {
  const interactions = []
  const { definition, page } = interactionPage()
  page.handlePetInteraction = async (interaction) => { interactions.push(interaction) }

  await definition.onStrokePet.call(page)
  await definition.onQuietWithPet.call(page)

  assert.deepEqual(interactions, [
    { interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'right' },
    { interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null }
  ])
})

test('a history read failure resets pet interaction state so the next input can recover', async () => {
  let readFails = true
  let writes = 0
  const repository = {
    getDialogueHistory: async () => readFails
      ? { ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'read failed' } }
      : { ok: true, data: { entries: [], snoozedReminders: [] } },
    recordReply: async () => { writes += 1; return { ok: true, data: {} } }
  }
  const { page } = interactionPage({
    now: () => NOW,
    getPetRepository: () => repository
  })

  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  assert.equal(page._petInteractionState.phase, 'idle')

  readFails = false
  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null
  })
  assert.equal(page.data.motion, 'scarf-sway')
  assert.equal(page.data.replyVisible, true)
  assert.equal(writes, 1)
})

test('an exhausted interaction reply pool calmly resets active and queued interactions', async () => {
  const { page } = interactionPage({
    selectInteractionReply: () => ({
      ok: false,
      error: {
        code: 'NO_COMPATIBLE_PET_INTERACTION_REPLY',
        message: '小舟会先安静陪在这里。'
      }
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => { throw new Error('must not write without a reply') }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null
  })
  await first

  assert.deepEqual(page._petInteractionState, {
    phase: 'idle', active: null, queued: null
  })
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'concerned')
  assert.equal(page.data.replyVisible, false)
})

test('dismissal, motion completion, and reply failure restore the selected negative base expression', async () => {
  const { page } = interactionPage({
    selectInteractionReply: () => ({
      ok: true, data: { replyId: 'reply-head', fragmentIds: ['fixture'], text: '小舟，我在这里。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned' })

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })
  assert.equal(page.data.expression, 'happy')
  page.onDismissReply()
  assert.equal(page.data.expression, 'concerned')

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  assert.equal(page.data.expression, 'concerned')
})

test('an old motion completion event cannot overwrite a newer interaction', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'tired', baseExpression: 'quiet' })
  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  const oldRun = page.data.motionRun
  page.onDismissReply()
  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })
  await page.onPetMotionEnd({ detail: { motionRun: oldRun } })
  assert.equal(page.data.motion, 'smile')
  assert.equal(page.data.expression, 'happy')
})

test('a dismissed interaction motion end cannot overwrite a newer feeling response pose', async () => {
  const { page } = interactionPage({
    getRepository: () => ({
      saveCompanionFeeling: async () => ({ ok: true, data: {} })
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })

  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  const dismissedRun = page.data.motionRun
  page.onDismissReply()

  await page.onFeelingSelect({ currentTarget: { dataset: { feelingId: 'sad' } } })
  const newerReply = page.data.reply
  assert.equal(page.data.motion, 'lower-head')
  assert.equal(page.data.expression, 'concerned')
  assert.equal(page.data.replyVisible, true)

  await page.onPetMotionEnd({ detail: { motionRun: dismissedRun } })

  assert.equal(page.data.motion, 'lower-head')
  assert.equal(page.data.expression, 'concerned')
  assert.equal(page.data.reply, newerReply)
  assert.equal(page.data.replyVisible, true)
})

test('a pending older pet reply cannot overwrite a newer today-plan response', async () => {
  let resolvePetHistory
  let historyReads = 0
  const petHistory = new Promise((resolve) => { resolvePetHistory = resolve })
  const { page } = interactionPage({
    selectInteractionReply: () => ({
      ok: true,
      data: { replyId: 'pet-late', fragmentIds: ['fixture'], text: '小舟，旧的宠物回应。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: () => {
        historyReads += 1
        return historyReads === 1
          ? petHistory
          : Promise.resolve({ ok: true, data: { entries: [], snoozedReminders: [] } })
      },
      recordReply: async () => ({ ok: true, data: {} })
    })
  })

  const pet = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  await page.onIntentSelect({ currentTarget: { dataset: { intent: 'today-plan' } } })
  const ordinaryReply = page.data.reply

  assert.equal(page.data.motion, 'look-task')
  assert.equal(page.data.expression, 'soft')
  assert.equal(page.data.replyVisible, true)
  assert.notEqual(ordinaryReply.replyId, 'pet-late')

  resolvePetHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await pet

  assert.equal(page.data.motion, 'look-task')
  assert.equal(page.data.expression, 'soft')
  assert.equal(page.data.reply, ordinaryReply)
  assert.equal(page.data.replyVisible, true)
  assert.equal(page._petInteractionState.phase, 'idle')
})

test('a consumed pending interaction owner cannot publish after its history returns', async () => {
  let resolveHistory
  const history = new Promise((resolve) => { resolveHistory = resolve })
  const writes = []
  const { page } = interactionPage({
    selectInteractionReply: () => ({
      ok: true,
      data: { replyId: 'pet-consumed', fragmentIds: ['fixture'], text: '小舟，旧的宠物回应。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: () => history,
      recordReply: async (replyId) => {
        writes.push(replyId)
        return { ok: true, data: {} }
      }
    })
  })

  const pending = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  const reservedRun = page._petMotionRun
  await page.onPetMotionEnd({ detail: { motionRun: reservedRun } })

  resolveHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await pending

  assert.equal(page.data.reply, null)
  assert.equal(page.data.replyVisible, false)
  assert.equal(page._successfulPetInteractions || 0, 0)
  assert.deepEqual(writes, [])
})

test('a reduced-motion ordinary response outranks a private queued promotion without stale writes', async () => {
  let resolveQueuedHistory
  let queuedHistoryStarted
  let historyReads = 0
  const queuedStarted = new Promise((resolve) => { queuedHistoryStarted = resolve })
  const queuedHistory = new Promise((resolve) => { resolveQueuedHistory = resolve })
  const selected = []
  const writes = []
  const { page } = interactionPage({
    selectInteractionReply: (context) => {
      const target = context.hitZone || context.itemId
      selected.push(`${context.interactionType}:${target}`)
      return {
        ok: true,
        data: { replyId: `pet-${target}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: () => {
        historyReads += 1
        if (historyReads === 2) {
          queuedHistoryStarted()
          return queuedHistory
        }
        return Promise.resolve({ ok: true, data: { entries: [], snoozedReminders: [] } })
      },
      recordReply: async (replyId) => {
        writes.push(replyId)
        return { ok: true, data: {} }
      }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned', reducedMotion: true
  })
  const motionCompletions = []
  page.setData = function setData(patch) {
    const previousRun = this.data.motionRun
    Object.assign(this.data, patch)
    if (Number.isSafeInteger(patch.motionRun) && patch.motionRun > previousRun && patch.motion !== 'breathe') {
      motionCompletions.push(Promise.resolve(
        this.onPetMotionEnd({ detail: { motionRun: patch.motionRun } })
      ))
    }
  }

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  page.handlePetInteraction({
    interactionType: 'item', hitZone: null, itemId: 'scarf-pin', direction: null
  })
  await queuedStarted

  const privatePromotionRun = page._petMotionRun
  assert.equal(page.data.motionRun, 1)
  assert.equal(privatePromotionRun, 2)
  assert.equal(page._successfulPetInteractions, 1)

  await page.onIntentSelect({ currentTarget: { dataset: { intent: 'today-plan' } } })
  const ordinaryReply = page.data.reply
  const takeoverRun = page.data.motionRun

  assert.ok(takeoverRun > privatePromotionRun)

  resolveQueuedHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await first
  await Promise.all(motionCompletions)

  assert.equal(page.data.motion, 'look-task')
  assert.equal(page.data.expression, 'soft')
  assert.equal(page.data.reply, ordinaryReply)
  assert.equal(page.data.replyVisible, true)
  assert.equal(page.data.motionRun, takeoverRun)
  assert.equal(page._petInteractionState.phase, 'idle')
  assert.equal(page._petInteractionState.queued, null)
  assert.equal(page._successfulPetInteractions, 1)
  assert.deepEqual(selected, ['tap:body'])
  assert.deepEqual(writes, ['pet-body', ordinaryReply.replyId])
})

test('a throwing interaction selector resets deterministically and permits the next interaction', async () => {
  let shouldThrow = true
  let writes = 0
  const { page } = interactionPage({
    selectInteractionReply: () => {
      if (shouldThrow) throw new Error('selector failed')
      return {
        ok: true,
        data: { replyId: 'reply-recovered', fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => { writes += 1; return { ok: true, data: {} } }
    })
  })

  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  assert.equal(page._petInteractionState.phase, 'idle')

  shouldThrow = false
  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  assert.equal(page._petInteractionState.phase, 'reacting')
  assert.equal(page.data.motion, 'smile')
  assert.equal(page.data.replyVisible, true)
  assert.equal(writes, 1)
})

async function assertPendingOrdinaryCannotOverwritePet(ordinaryHistoryResult) {
  let resolveOrdinaryHistory
  let historyReads = 0
  const writes = []
  const ordinaryHistory = new Promise((resolve) => { resolveOrdinaryHistory = resolve })
  const { page } = interactionPage({
    selectInteractionReply: () => ({
      ok: true,
      data: { replyId: 'pet-wins', fragmentIds: ['fixture'], text: '小舟，宠物回应。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: () => {
        historyReads += 1
        return historyReads === 1
          ? ordinaryHistory
          : Promise.resolve({ ok: true, data: { entries: [], snoozedReminders: [] } })
      },
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  const ordinary = page.onIntentSelect({ currentTarget: { dataset: { intent: 'today-plan' } } })
  await page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  const petReply = page.data.reply
  resolveOrdinaryHistory(ordinaryHistoryResult)
  await ordinary

  assert.equal(page._petInteractionState.phase, 'reacting')
  assert.equal(page.data.reply, petReply)
  assert.equal(page.data.reply.replyId, 'pet-wins')
  assert.equal(page.data.replyVisible, true)
  assert.equal(page.data.motion, 'smile')
  assert.equal(page.data.expression, 'happy')
  assert.deepEqual(writes, ['pet-wins'])
}

test('a pending ordinary read failure cannot hide a newer completed pet interaction', async () => {
  await assertPendingOrdinaryCannotOverwritePet({
    ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'read failed' }
  })
})

test('a pending ordinary reply success cannot overwrite or record after a pet interaction takes ownership', async () => {
  await assertPendingOrdinaryCannotOverwritePet({
    ok: true, data: { entries: [], snoozedReminders: [] }
  })
})

test('pet interaction still runs while an ordinary reply history write is pending', async () => {
  let releaseOrdinaryWrite
  let ordinaryWriteStarted
  const started = new Promise((resolve) => { ordinaryWriteStarted = resolve })
  const writes = []
  const repository = {
    getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
    recordReply: async (replyId) => {
      writes.push(replyId)
      if (writes.length === 1) {
        ordinaryWriteStarted()
        await new Promise((resolve) => { releaseOrdinaryWrite = resolve })
      }
      return { ok: true, data: {} }
    }
  }
  const { page } = interactionPage({
    now: () => NOW,
    getPetRepository: () => repository
  })
  const ordinary = page.onIntentSelect({ currentTarget: { dataset: { intent: 'today-plan' } } })
  await started

  const pet = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  const pending = Symbol('pending')
  const outcome = await Promise.race([
    Promise.resolve(pet).then(() => 'completed'),
    new Promise((resolve) => setImmediate(() => resolve(pending)))
  ])

  releaseOrdinaryWrite()
  await Promise.all([ordinary, pet])
  assert.notEqual(outcome, pending)
  assert.equal(page.data.motion, 'gentle-nod')
  assert.equal(page._petInteractionState.phase, 'reacting')
  assert.equal(writes.length, 2)
})

test('reduced-motion completion drains a second input while the first history write is delayed and fails', async () => {
  let releaseFirstWrite
  let firstWriteStarted
  const started = new Promise((resolve) => { firstWriteStarted = resolve })
  const writes = []
  const selected = []
  const repository = {
    getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
    recordReply: async (replyId) => {
      writes.push(replyId)
      if (writes.length === 1) {
        firstWriteStarted()
        await new Promise((resolve) => { releaseFirstWrite = resolve })
        return { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: 'write failed' } }
      }
      return { ok: true, data: {} }
    }
  }
  const { page } = interactionPage({
    getPetRepository: () => repository,
    selectInteractionReply: (context) => {
      selected.push(`${context.interactionType}:${context.hitZone}`)
      return {
        ok: true,
        data: { replyId: `reduced-${selected.length}`, fragmentIds: ['fixture'], text: `小舟，回应${selected.length}。` }
      }
    }
  })
  page.data.reducedMotion = true
  page.setData = function setData(patch) {
    Object.assign(this.data, patch)
    if (patch.motion && patch.motion !== 'breathe') this.onPetMotionEnd()
  }

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  await started
  const second = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null
  })
  await new Promise((resolve) => setImmediate(resolve))
  const beforeRelease = {
    selected: selected.slice(),
    replyId: page.data.reply && page.data.reply.replyId,
    replyVisible: page.data.replyVisible
  }

  releaseFirstWrite()
  await Promise.all([first, second])

  assert.deepEqual(beforeRelease, {
    selected: ['tap:head', 'tap:scarf'],
    replyId: 'reduced-2',
    replyVisible: true
  })
  assert.deepEqual(writes, ['reduced-1', 'reduced-2'])
})

test('dismissal lets a second interaction start while the first history write is pending', async () => {
  let releaseFirstWrite
  let firstWriteStarted
  const started = new Promise((resolve) => { firstWriteStarted = resolve })
  const writes = []
  const selected = []
  const repository = {
    getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
    recordReply: async (replyId) => {
      writes.push(replyId)
      if (writes.length === 1) {
        firstWriteStarted()
        await new Promise((resolve) => { releaseFirstWrite = resolve })
      }
      return { ok: true, data: {} }
    }
  }
  const { page } = interactionPage({
    getPetRepository: () => repository,
    selectInteractionReply: (context) => {
      selected.push(`${context.interactionType}:${context.hitZone}`)
      return {
        ok: true,
        data: { replyId: `dismiss-${selected.length}`, fragmentIds: ['fixture'], text: `小舟，回应${selected.length}。` }
      }
    }
  })

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  await started
  page.onDismissReply()
  const second = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  await new Promise((resolve) => setImmediate(resolve))
  const beforeRelease = {
    selected: selected.slice(),
    replyId: page.data.reply && page.data.reply.replyId,
    motion: page.data.motion,
    replyVisible: page.data.replyVisible
  }

  releaseFirstWrite()
  await Promise.all([first, second])

  assert.deepEqual(beforeRelease, {
    selected: ['tap:head', 'tap:body'],
    replyId: 'dismiss-2',
    motion: 'smile',
    replyVisible: true
  })
  assert.deepEqual(writes, ['dismiss-1', 'dismiss-2'])
})

test('the third successful interaction with a negative feeling shows one gentle encouragement', async () => {
  const writes = []
  const ordinary = []
  const encouragement = []
  const { page } = interactionPage({
    now: () => NOW,
    selectInteractionReply: (context) => {
      ordinary.push(context.interactionType)
      return { ok: true, data: { replyId: `ordinary-${ordinary.length}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' } }
    },
    selectEncouragementReply: (context) => {
      encouragement.push(context)
      return { ok: true, data: { replyId: 'pe-negative-tender-1', fragmentIds: ['negative-tender-1'], text: '小舟，我在这里，陪你慢慢来。' } }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned', canGentleNod: true
  })

  for (const hitZone of ['head', 'body', 'scarf']) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone, itemId: null, direction: null })
    if (hitZone !== 'scarf') await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }

  assert.deepEqual(ordinary, ['tap', 'tap'])
  assert.equal(encouragement.length, 1)
  assert.deepEqual(Object.keys(encouragement[0]).sort(), ['feelingId', 'interactionType', 'nickname', 'timeBand'])
  assert.equal(page.data.reply.replyId, 'pe-negative-tender-1')
  assert.equal(page.data.expression, 'soft')
  assert.equal(page.data.motion, 'gentle-nod')
  assert.deepEqual(writes, ['ordinary-1', 'ordinary-2', 'pe-negative-tender-1'])

  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  assert.equal(page.data.expression, 'concerned')
})

test('negative encouragement is suppressed by session and six-hour history gates', async () => {
  let encouragementSelections = 0
  const recent = { replyId: 'pe-negative-tender-1', shownAt: NOW - 60 * 60 * 1000 }
  const { page } = interactionPage({
    now: () => NOW,
    selectEncouragementReply: () => {
      encouragementSelections += 1
      return { ok: true, data: { replyId: 'pe-negative-tender-2', fragmentIds: ['negative-tender-2'], text: '小舟，我陪你待一会儿。' } }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [recent], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'afraid', baseExpression: 'concerned' })
  for (let index = 0; index < 4; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }
  assert.equal(encouragementSelections, 0)
})

test('positive feelings never request negative encouragement', async () => {
  let encouragementSelections = 0
  const { page } = interactionPage({
    selectEncouragementReply: () => { encouragementSelections += 1; throw new Error('must not run') },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'okay', baseExpression: 'happy' })
  for (let index = 0; index < 3; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }
  assert.equal(encouragementSelections, 0)
})

test('reduced motion keeps encouragement static and restores the base on dismissal', async () => {
  const { page } = interactionPage({
    selectEncouragementReply: () => ({
      ok: true, data: { replyId: 'pe-negative-quiet-1', fragmentIds: ['negative-quiet-1'], text: '小舟，我陪你安静待着。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: 'write failed' } })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'tired', baseExpression: 'quiet', reducedMotion: true
  })
  for (let index = 0; index < 3; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    if (index < 2) await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }
  assert.equal(page.data.reply.replyId, 'pe-negative-quiet-1')
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'soft')
  page.onDismissReply()
  assert.equal(page.data.expression, 'quiet')
  assert.equal(page._negativeEncouragementShown, true)
})

test('one visible page session shows at most one negative encouragement', async () => {
  let encouragementSelections = 0
  const { page } = interactionPage({
    selectEncouragementReply: () => {
      encouragementSelections += 1
      return {
        ok: true,
        data: {
          replyId: 'pe-negative-tender-1',
          fragmentIds: ['negative-tender-1'],
          text: '小舟，我在这里，陪你慢慢来。'
        }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'sad', baseExpression: 'concerned' })
  for (let index = 0; index < 6; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
    if (index === 2) assert.equal(page._negativeEncouragementShown, true)
  }
  assert.equal(encouragementSelections, 1)
})

test('an unavailable encouragement falls back to an ordinary reply and counts only displayed replies', async () => {
  let encouragementSelections = 0
  let ordinarySelections = 0
  let readFails = true
  const { page } = interactionPage({
    now: () => NOW,
    selectEncouragementReply: () => {
      encouragementSelections += 1
      throw new Error('encouragement selector failed')
    },
    selectInteractionReply: () => {
      ordinarySelections += 1
      if (ordinarySelections === 2) return { ok: false, error: { code: 'NO_REPLY', message: 'unused' } }
      return {
        ok: true,
        data: { replyId: `ordinary-${ordinarySelections}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => readFails
        ? { ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'read failed' } }
        : { ok: true, data: { entries: [], snoozedReminders: [] } },
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'sad', baseExpression: 'concerned' })

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  assert.equal(page._successfulPetInteractions || 0, 0)
  readFails = false

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })
  assert.equal(page._successfulPetInteractions, 1)
  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null })
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })

  assert.equal(encouragementSelections, 1)
  assert.equal(page.data.reply.replyId, 'ordinary-4')
  assert.equal(page._successfulPetInteractions, 3)
  assert.equal(page._negativeEncouragementShown, false)
})

test('a failed third-interaction encouragement selection retries on interaction four', async () => {
  let encouragementSelections = 0
  let ordinarySelections = 0
  const writes = []
  const { page } = interactionPage({
    now: () => NOW,
    selectEncouragementReply: () => {
      encouragementSelections += 1
      return encouragementSelections === 1
        ? { ok: false, error: { code: 'NO_REPLY', message: 'temporarily unavailable' } }
        : {
            ok: true,
            data: {
              replyId: 'pe-negative-tender-1',
              fragmentIds: ['negative-tender-1'],
              text: '小舟，我在这里，陪你慢慢来。'
            }
          }
    },
    selectInteractionReply: () => {
      ordinarySelections += 1
      return {
        ok: true,
        data: {
          replyId: `ordinary-retry-${ordinarySelections}`,
          fragmentIds: ['fixture'],
          text: '小舟，我在这里。'
        }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async (replyId) => {
        writes.push(replyId)
        return { ok: true, data: {} }
      }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  for (let interaction = 1; interaction <= 4; interaction += 1) {
    await page.handlePetInteraction({
      interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
    })
    if (interaction < 4) {
      await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
    }
  }

  assert.equal(encouragementSelections, 2)
  assert.equal(ordinarySelections, 3)
  assert.equal(page._successfulPetInteractions, 4)
  assert.equal(page._negativeEncouragementShown, true)
  assert.equal(page.data.reply.replyId, 'pe-negative-tender-1')
  assert.deepEqual(writes, [
    'ordinary-retry-1', 'ordinary-retry-2', 'ordinary-retry-3', 'pe-negative-tender-1'
  ])
})

test('showing the page resets encouragement session state without changing the saved base expression', () => {
  const { page } = interactionPage()
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })
  page._successfulPetInteractions = 4
  page._negativeEncouragementShown = true
  page.loadPetHome = () => {}
  page.loadSavedFeeling = () => {}

  page.onShow()

  assert.equal(page._successfulPetInteractions, 0)
  assert.equal(page._negativeEncouragementShown, false)
  assert.equal(page.data.baseExpression, 'concerned')
  assert.equal(page.data.expression, 'concerned')
})

test('duplicate, locked, and cancelled interaction work do not increase the success count', async () => {
  let resolveSecondHistory
  let historyReads = 0
  const secondHistory = new Promise((resolve) => { resolveSecondHistory = resolve })
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: () => {
        historyReads += 1
        return historyReads === 1
          ? Promise.resolve({ ok: true, data: { entries: [], snoozedReminders: [] } })
          : secondHistory
      },
      recordReply: async () => ({ ok: true, data: {} })
    })
  })

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  assert.equal(page._successfulPetInteractions, 1)
  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  await page.handlePetInteraction({ interactionType: 'item', hitZone: null, itemId: 'locked-item', direction: null })
  assert.equal(page._successfulPetInteractions, 1)

  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  const cancelled = page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })
  page.onHide()
  resolveSecondHistory({ ok: true, data: { entries: [], snoozedReminders: [] } })
  await cancelled

  assert.equal(page._successfulPetInteractions, 1)
})

test('interaction work invalidated while publishing its reply does not commit session counters', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => { throw new Error('cancelled work must not write') }
    })
  })
  page.setData = function setData(patch) {
    Object.assign(this.data, patch)
    if (patch.reply) this.onHide()
  }

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })

  assert.equal(page._successfulPetInteractions || 0, 0)
  assert.equal(page._negativeEncouragementShown === true, false)
  assert.equal(page.data.replyVisible, false)
})

test('a new visible session waits for its captured encouragement write before reading history', async () => {
  let releaseEncouragementWrite
  let markEncouragementWriteStarted
  let historyReads = 0
  let ordinarySelections = 0
  let encouragementSelections = 0
  let entries = []
  const encouragementWriteStarted = new Promise((resolve) => { markEncouragementWriteStarted = resolve })
  const { page } = interactionPage({
    now: () => NOW,
    selectInteractionReply: () => {
      ordinarySelections += 1
      return {
        ok: true,
        data: { replyId: `ordinary-${ordinarySelections}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    selectEncouragementReply: () => {
      encouragementSelections += 1
      return {
        ok: true,
        data: { replyId: 'pe-negative-tender-1', fragmentIds: ['negative-tender-1'], text: '小舟，我陪你慢慢来。' }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => {
        historyReads += 1
        return { ok: true, data: { entries: entries.slice(), snoozedReminders: [] } }
      },
      recordReply: async (replyId) => {
        if (replyId === 'pe-negative-tender-1') {
          markEncouragementWriteStarted()
          await new Promise((resolve) => { releaseEncouragementWrite = resolve })
          entries = entries.concat({ replyId, shownAt: NOW })
        }
        return { ok: true, data: {} }
      }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })
  page.loadPetHome = () => {}
  page.loadSavedFeeling = () => {}

  for (let index = 0; index < 2; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }
  const sessionAEncouragement = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  await encouragementWriteStarted

  page.onHide()
  page.onShow()
  const sessionBFirst = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  await new Promise((resolve) => setImmediate(resolve))
  const readsBeforeRelease = historyReads

  releaseEncouragementWrite()
  await Promise.all([sessionAEncouragement, sessionBFirst])
  for (let index = 0; index < 2; index += 1) {
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })
  }

  assert.equal(readsBeforeRelease, 3)
  assert.equal(encouragementSelections, 1)
  assert.equal(page.data.reply.replyId, 'ordinary-5')
})

test('displayed pet replies queued before hide still write in selection order exactly once', async () => {
  let releaseFirstWrite
  let markFirstWriteStarted
  let ordinarySelections = 0
  const writes = []
  const firstWriteStarted = new Promise((resolve) => { markFirstWriteStarted = resolve })
  const { page } = interactionPage({
    now: () => NOW,
    selectInteractionReply: () => {
      ordinarySelections += 1
      return {
        ok: true,
        data: { replyId: `ordinary-${ordinarySelections}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' }
      }
    },
    selectEncouragementReply: () => ({
      ok: true,
      data: { replyId: 'pe-negative-tender-1', fragmentIds: ['negative-tender-1'], text: '小舟，我陪你慢慢来。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async (replyId) => {
        writes.push(replyId)
        if (writes.length === 1) {
          markFirstWriteStarted()
          await new Promise((resolve) => { releaseFirstWrite = resolve })
        }
        return { ok: true, data: {} }
      }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
  })

  const first = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
  })
  await firstWriteStarted
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })

  const second = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(page.data.reply.replyId, 'ordinary-2')
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })

  const encouragement = page.handlePetInteraction({
    interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(page.data.reply.replyId, 'pe-negative-tender-1')
  page.onHide()

  releaseFirstWrite()
  await Promise.all([first, second, encouragement])

  assert.deepEqual(writes, ['ordinary-1', 'ordinary-2', 'pe-negative-tender-1'])
})

test('pet home derives component items, large interactive bindings, visible alternatives and a wrapping one-time hint', async () => {
  const root = path.resolve(__dirname, '../..')
  const source = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxml'), 'utf8')
  const styles = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxss'), 'utf8')
  const storage = new Map()
  const { definition, page } = interactionPage({
    getWxApi: () => ({
      getStorageSync: (key) => storage.get(key),
      setStorageSync: (key, value) => storage.set(key, value)
    })
  })
  page.data.rewards.push({ id: 'gentle-welcome', kind: 'motion', unlocked: true })

  definition.applyPetHomeView.call(page, {
    profile: { nickname: '小舟', reducedMotion: true },
    rewards: page.data.rewards,
    roomItems: derivePetRoomItems(12),
    tasks: [],
    reply: null
  })
  assert.deepEqual(page.data.unlockedItems, ['leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin'])
  assert.deepEqual(page.data.roomUnlockedItems, [
    'compact-desk',
    'desk-vase',
    'leaf-plant',
    'warm-lamp',
    'moon-cushion',
    'reading-notebook'
  ])
  assert.equal(page.data.reducedMotion, true)
  assert.equal(page.data.gestureHintVisible, true)
  definition.onDismissGestureHint.call(page)
  assert.equal(page.data.gestureHintVisible, false)
  assert.equal(storage.get('canoe:v1:pet-interaction-hint-seen'), true)

  assert.match(source, /<pet-avatar[\s\S]*size="large"[\s\S]*motion-run="\{\{motionRun\}\}"[\s\S]*interactive="\{\{true\}\}"[\s\S]*interaction-mode="home"[\s\S]*unlocked-items="\{\{unlockedItems\}\}"[\s\S]*bind:interact="onPetInteract"[\s\S]*bind:motionend="onPetMotionEnd"/)
  assert.match(source, /<pet-room-scene[\s\S]*unlocked-items="\{\{roomUnlockedItems\}\}"[\s\S]*reduced-motion="\{\{reducedMotion\}\}"[\s\S]*\/>[\s\S]*<pet-avatar/)
  assert.match(source, />\s*\u6478\u6478\{\{nickname\}\}\s*</)
  assert.match(source, />\s*\u966a\u6211\u5750\u4f1a\u513f\s*</)
  assert.match(source, /gestureHintVisible[\s\S]*bindtap="onDismissGestureHint"/)
  assert.match(styles, /\.companion__pet-control[^{]*\{[^}]*min-height:\s*88rpx/)
  assert.match(styles, /\.companion__speech-anchor/)
  assert.match(styles, /\.companion__room-scene[^}]*z-index:\s*0/s)
  assert.match(styles, /\.companion__pet-avatar[^}]*z-index:\s*10/s)
})

test('companion reply uses one mouth-anchored bubble and removes the old lower reply panel', () => {
  const root = path.resolve(__dirname, '../..')
  const wxml = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxss'), 'utf8')
  const bubbleWxml = fs.readFileSync(path.join(root, 'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxml'), 'utf8')
  const bubbleWxss = fs.readFileSync(path.join(root, 'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss'), 'utf8')
  const config = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.json'), 'utf8'))

  assert.equal(config.usingComponents['pet-speech-bubble'], '/components/pet-speech-bubble/pet-speech-bubble')
  assert.equal((wxml.match(/<pet-speech-bubble\b/g) || []).length, 1)
  assert.match(wxml, /class="companion__speech-anchor"/)
  assert.match(wxml, /wx:if="\{\{replyVisible && reply\}\}" class="companion__speech-reserve"/)
  assert.match(wxml, /bind:dismiss="onDismissReply"/)
  assert.match(wxml, /companion__scene-dismiss[^"]*"[^>]*bindtap="onDismissReply"/)
  assert.doesNotMatch(wxml, /class="companion__reply"/)
  assert.match(wxss, /\.companion__speech-anchor/)
  assert.match(wxss, /\.font-size--large \.companion__speech-reserve[^}]*height:/s)
  assert.match(wxss, /\.font-size--extra-large \.companion__speech-reserve[^}]*height:/s)
  assert.match(wxss, /@media \(max-width: 340px\)[\s\S]*\.companion__speech-reserve[^}]*height:[^}]*[\s\S]*\.companion__speech-anchor/s)
  assert.doesNotMatch(wxss, /\.companion__pet-controls--reply-visible[^}]*margin-top:/s)
  assert.match(bubbleWxml, /<scroll-view[^>]*scroll-y="\{\{true\}\}"/)
  const scrollHeight = Number(bubbleWxss.match(/\.pet-speech-bubble__scroll[^}]*max-height:\s*(\d+)rpx/s)[1])
  const reserveHeight = Number(wxss.match(/\.font-size--extra-large \.companion__speech-reserve[^}]*height:\s*(\d+)rpx/s)[1])
  assert.ok(320 + reserveHeight >= 12 + scrollHeight + 24 + 18 + 12 + 88)
})

test('pet home keeps identity, profile and a clear mouth-side reply inside one scene', () => {
  const root = path.resolve(__dirname, '../..')
  const wxml = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxss'), 'utf8')

  assert.match(wxml, /class="companion__scene-identity"[\s\S]*宠物小屋[\s\S]*\{\{nickname\}\}/)
  assert.match(wxml, /class="companion__pet-controls[^\"]*"[\s\S]*bindtap="onPetProfile"[\s\S]*bindtap="onStrokePet"[\s\S]*bindtap="onQuietWithPet"/)
  assert.match(wxml, /companion__scene--reply-visible[\s\S]*class="companion__speech-anchor"/)
  assert.match(wxss, /\.companion__scene-identity[^{]*\{[^}]*position:\s*relative/s)
  assert.match(wxss, /\.companion__scene--reply-visible \.companion__pet-avatar[^{]*\{[^}]*transform:/s)
  assert.match(wxss, /\.companion__speech-anchor[^{]*\{[^}]*right:\s*\d+rpx[^}]*left:\s*auto/s)
  assert.match(wxss, /\.companion__pet-controls[^{]*\{[^}]*grid-template-columns:\s*repeat\(3,/s)
  assert.match(wxss, /@media \(max-width: 340px\)[\s\S]*\.companion__pet-controls[^}]*grid-template-columns:\s*1fr/s)
})

test('pet avatar stays in front of room furnishings when the reply is dismissed', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/companion/companion.wxss'), 'utf8')
  assert.match(source, /\.companion__room-scene\s*\{[^}]*z-index:\s*0/)
  assert.match(source, /\.companion__pet-avatar\s*\{[^}]*z-index:\s*10/)
  assert.match(source, /\.companion__speech-anchor\s*\{[^}]*z-index:\s*20/)
})

test('pet home keeps the speech bubble body clear of the avatar', () => {
  const root = path.resolve(__dirname, '../..')
  const wxss = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxss'), 'utf8')
  const bubbleWxss = fs.readFileSync(path.join(root, 'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss'), 'utf8')

  assert.match(wxss, /\.companion__speech-anchor[^{]*\{[^}]*--pet-speech-bubble-width:\s*220rpx[^}]*--pet-speech-bubble-tail-width:\s*112rpx[^}]*--pet-speech-bubble-tail-height:\s*10rpx[^}]*--pet-speech-bubble-tail-top:\s*128rpx[^}]*--pet-speech-bubble-tail-offset:\s*-104rpx[^}]*--pet-speech-bubble-tail-rotation:\s*-12deg[^}]*right:\s*20rpx[^}]*max-width:\s*calc\(100%\s*-\s*424rpx\)/s)
  assert.equal(690 - 20 - 220 - (34 + 320), 96)
  assert.match(wxss, /@media \(max-width: 340px\)[\s\S]*\.companion__scene--reply-visible \.companion__pet-avatar[^}]*margin-left:\s*20rpx[^}]*margin-right:\s*auto/s)
  assert.match(bubbleWxss, /\.pet-speech-bubble__pointer[^}]*top:\s*var\(--pet-speech-bubble-tail-top,\s*auto\)[^}]*bottom:\s*var\(--pet-speech-bubble-tail-bottom,\s*30rpx\)[^}]*width:\s*var\(--pet-speech-bubble-tail-width,\s*14rpx\)[^}]*height:\s*var\(--pet-speech-bubble-tail-height,\s*36rpx\)/s)
  assert.match(bubbleWxss, /\.pet-speech-bubble--right \.pet-speech-bubble__pointer[^}]*left:\s*var\(--pet-speech-bubble-tail-offset,\s*-4rpx\)[^}]*transform:\s*rotate\(var\(--pet-speech-bubble-tail-rotation,\s*-45deg\)\)/s)
  assert.doesNotMatch(bubbleWxss, /@media \(max-width: 340px\)[\s\S]*\.pet-speech-bubble--right \.pet-speech-bubble__pointer[^}]*right:/s)
})

test('pet speech bubble has a rounded surface and slender cheek-side tail', () => {
  const root = path.resolve(__dirname, '../..')
  const bubbleWxss = fs.readFileSync(path.join(root, 'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss'), 'utf8')

  assert.match(bubbleWxss, /\.pet-speech-bubble[^{]*\{[^}]*border-radius:\s*50rpx/s)
  assert.match(bubbleWxss, /\.pet-speech-bubble__pointer[^}]*top:\s*var\(--pet-speech-bubble-tail-top,\s*auto\)[^}]*bottom:\s*var\(--pet-speech-bubble-tail-bottom,\s*30rpx\)[^}]*width:\s*var\(--pet-speech-bubble-tail-width,\s*14rpx\)[^}]*height:\s*var\(--pet-speech-bubble-tail-height,\s*36rpx\)/s)
  assert.match(bubbleWxss, /\.pet-speech-bubble--right \.pet-speech-bubble__pointer[^}]*left:\s*var\(--pet-speech-bubble-tail-offset,\s*-4rpx\)[^}]*transform:\s*rotate\(var\(--pet-speech-bubble-tail-rotation,\s*-45deg\)\)/s)
  assert.doesNotMatch(bubbleWxss, /@media \(max-width: 340px\)[\s\S]*\.pet-speech-bubble--right \.pet-speech-bubble__pointer[^}]*right:/s)
})
