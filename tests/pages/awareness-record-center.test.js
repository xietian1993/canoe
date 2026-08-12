const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createAwarenessRecordCenterDefinition
} = require('../../miniprogram/subpackages/wellness/pages/center/center')

const NOW = new Date(2026, 7, 12, 9, 0).getTime()
const CONSENT = { accepted: true, version: 'v1', updatedAt: 1 }

function success(data) { return { ok: true, data } }

function observation(id = 'obs_12345678', overrides = {}) {
  return {
    id,
    observedAt: '2026-08-12',
    concernType: 'pain',
    note: '下次咨询时想问清楚。',
    nextStep: 'prepare-appointment',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides
  }
}

function sleep() {
  return {
    schemaVersion: 1,
    sessionId: 'slp_20260811_center',
    sleepAt: new Date(2026, 7, 10, 23, 0).getTime(),
    wakeAt: new Date(2026, 7, 11, 7, 0).getTime(),
    wakeDate: '2026-08-11',
    createdAt: NOW,
    updatedAt: NOW
  }
}

function weight() {
  return {
    schemaVersion: 1,
    recordId: 'wgt_20260810',
    localDate: '2026-08-10',
    measuredAt: new Date(2026, 7, 10, 8, 0).getTime(),
    valueKg: 60,
    inputUnit: 'kg',
    createdAt: NOW,
    updatedAt: NOW
  }
}

function repositories(overrides = {}) {
  return {
    journeyRepository: {
      getProfile: async () => success({ stageId: null, consent: CONSENT }),
      getExperienceMode: async () => success('awareness'),
      listAwarenessObservations: async () => success({ entries: [] }),
      ...overrides.journeyRepository
    },
    wellnessRepository: {
      listSleepSessions: async () => success([]),
      listWeightRecords: async () => success([]),
      ...overrides.wellnessRepository
    }
  }
}

function pageFor(definition) {
  return {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

test('awareness mode loads three empty sources without a treatment stage or onboarding redirect', async () => {
  const routes = []
  const definition = createAwarenessRecordCenterDefinition({
    ...repositories(),
    now: () => NOW,
    wxApi: { reLaunch: ({ url }) => routes.push(url) }
  })
  const page = pageFor(definition)

  const result = await definition.loadRecords.call(page)

  assert.equal(result.ok, true)
  assert.equal(page.data.viewState, 'ready')
  assert.equal(page.data.experienceMode, 'awareness')
  assert.deepEqual(page.data.items, [])
  assert.deepEqual(page.data.visibleItems, [])
  assert.deepEqual(page.data.counts, { all: 0, observation: 0, sleep: 0, weight: 0 })
  assert.deepEqual(routes, [])
})

test('care mode rejects the center with MODE_MISMATCH and routes to the treatment calendar', async () => {
  const routes = []
  let sourceReads = 0
  const definition = createAwarenessRecordCenterDefinition({
    ...repositories({
      journeyRepository: {
        getExperienceMode: async () => success('care-journey'),
        listAwarenessObservations: async () => { sourceReads += 1; return success({ entries: [] }) }
      },
      wellnessRepository: {
        listSleepSessions: async () => { sourceReads += 1; return success([]) },
        listWeightRecords: async () => { sourceReads += 1; return success([]) }
      }
    }),
    wxApi: { reLaunch: ({ url }) => routes.push(url) }
  })
  const page = pageFor(definition)

  const result = await definition.loadRecords.call(page)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'MODE_MISMATCH')
  assert.equal(page.data.viewState, 'redirecting')
  assert.deepEqual(routes, ['/pages/treatment-calendar/treatment-calendar'])
  assert.equal(sourceReads, 0)
})

test('invalid successful mode payload stays retryable without navigation and a retry can recover', async () => {
  const routes = []
  let mode = 'treatment'
  let sourceReads = 0
  const definition = createAwarenessRecordCenterDefinition({
    ...repositories({
      journeyRepository: {
        getExperienceMode: async () => success(mode),
        listAwarenessObservations: async () => { sourceReads += 1; return success({ entries: [] }) }
      },
      wellnessRepository: {
        listSleepSessions: async () => { sourceReads += 1; return success([]) },
        listWeightRecords: async () => { sourceReads += 1; return success([]) }
      }
    }),
    wxApi: { reLaunch: ({ url }) => routes.push(url) }
  })
  const page = pageFor(definition)

  const failed = await definition.loadRecords.call(page)

  assert.equal(failed.ok, false)
  assert.equal(failed.error.code, 'INVALID_EXPERIENCE_MODE')
  assert.equal(page.data.viewState, 'error')
  assert.match(page.data.inlineError, /使用方向/)
  assert.deepEqual(routes, [])
  assert.equal(sourceReads, 0)

  mode = 'awareness'
  const recovered = await definition.onRetry.call(page)

  assert.equal(recovered.ok, true)
  assert.equal(page.data.viewState, 'ready')
  assert.deepEqual(routes, [])
  assert.equal(sourceReads, 3)
})

test('record center mode read failure remains retryable and never navigates', async () => {
  const routes = []
  const definition = createAwarenessRecordCenterDefinition({
    ...repositories({
      journeyRepository: {
        getExperienceMode: async () => ({ ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'mode unreadable' } })
      }
    }),
    wxApi: { reLaunch: ({ url }) => routes.push(url) }
  })
  const page = pageFor(definition)

  const result = await definition.loadRecords.call(page)

  assert.equal(result.ok, false)
  assert.equal(page.data.viewState, 'error')
  assert.match(page.data.inlineError, /mode unreadable/)
  assert.deepEqual(routes, [])
})

test('one rejected source leaves other records visible and filters never reread repositories', async () => {
  const calls = { observation: 0, sleep: 0, weight: 0 }
  const definition = createAwarenessRecordCenterDefinition({
    ...repositories({
      journeyRepository: {
        listAwarenessObservations: async () => { calls.observation += 1; return success({ entries: [observation()] }) }
      },
      wellnessRepository: {
        listSleepSessions: async () => { calls.sleep += 1; throw new Error('sleep unavailable') },
        listWeightRecords: async () => { calls.weight += 1; return success([weight()]) }
      }
    })
  })
  const page = pageFor(definition)
  await definition.loadRecords.call(page)

  assert.deepEqual(page.data.items.map((item) => item.type), ['observation', 'weight'])
  assert.equal(page.data.sources.sleep.ok, false)
  assert.deepEqual(page.data.sourceErrors, [{
    type: 'sleep',
    label: '睡眠记录',
    message: '睡眠记录暂时没有读取成功。'
  }])
  assert.deepEqual(page.data.visibleSourceErrors, page.data.sourceErrors)
  assert.equal(page.data.showEmptyState, false)
  for (const filter of ['observation', 'sleep', 'weight', 'all']) {
    definition.onFilterSelect.call(page, { currentTarget: { dataset: { filter } } })
    assert.equal(page.data.activeFilter, filter)
    assert.equal(page.data.visibleItems.every((item) => filter === 'all' || item.type === filter), true)
    assert.deepEqual(page.data.visibleSourceErrors.map((item) => item.type), ['sleep'].filter((type) => filter === 'all' || type === filter))
    assert.equal(page.data.showEmptyState, false)
  }
  assert.deepEqual(calls, { observation: 1, sleep: 1, weight: 1 })
})

test('observation create, update and delete require local consent, use only journey CRUD, and refresh the projection', async () => {
  let consentAccepted = false
  let entries = []
  const calls = []
  let wellnessReads = 0
  const journeyRepository = {
    getProfile: async () => success({ stageId: null, consent: consentAccepted ? CONSENT : null }),
    getExperienceMode: async () => success('awareness'),
    listAwarenessObservations: async () => { calls.push('list'); return success({ entries: structuredClone(entries) }) },
    createAwarenessObservation: async (input) => {
      calls.push(['create', input])
      const saved = observation('obs_created1', input)
      entries.push(saved)
      return success(saved)
    },
    updateAwarenessObservation: async (id, input) => {
      calls.push(['update', id, input])
      entries = entries.map((entry) => entry.id === id ? { ...entry, ...input } : entry)
      return success(entries.find((entry) => entry.id === id))
    },
    deleteAwarenessObservation: async (id) => {
      calls.push(['delete', id])
      entries = entries.filter((entry) => entry.id !== id)
      return success(null)
    }
  }
  const wellnessRepository = {
    listSleepSessions: async () => { wellnessReads += 1; return success([]) },
    listWeightRecords: async () => { wellnessReads += 1; return success([]) }
  }
  const redirects = []
  const definition = createAwarenessRecordCenterDefinition({
    journeyRepository,
    wellnessRepository,
    now: () => NOW,
    wxApi: { reLaunch: ({ url }) => redirects.push(url) }
  })
  const page = pageFor(definition)
  const input = {
    observedAt: '2026-08-12', concernType: 'pain', note: '新的变化', nextStep: 'prepare-appointment'
  }
  page.data.observationDraft = input

  const denied = await definition.onSaveObservation.call(page)
  assert.equal(denied.ok, false)
  assert.equal(denied.error.code, 'WELLNESS_CONSENT_REQUIRED')
  assert.deepEqual(redirects, ['/pages/onboarding/onboarding'])
  assert.equal(calls.some((call) => Array.isArray(call)), false)

  consentAccepted = true
  const created = await definition.onSaveObservation.call(page)
  assert.equal(created.ok, true)
  assert.deepEqual(calls.find((call) => Array.isArray(call) && call[0] === 'create'), ['create', input])
  assert.equal(page.data.items.length, 1)
  assert.equal(page.data.actionNotice, '已经帮你记下，可以带给医生看看')

  definition.onEditObservation.call(page, { currentTarget: { dataset: { id: 'obs_created1' } } })
  page.data.observationDraft = { ...page.data.observationDraft, note: '更新后' }
  const updated = await definition.onSaveObservation.call(page)
  assert.equal(updated.ok, true)
  assert.deepEqual(calls.find((call) => Array.isArray(call) && call[0] === 'update').slice(0, 2), ['update', 'obs_created1'])
  assert.equal(page.data.actionNotice, '已经帮你记下，可以带给医生看看')

  const removed = await definition.onDeleteObservation.call(page, { currentTarget: { dataset: { id: 'obs_created1' } } })
  assert.equal(removed.ok, true)
  assert.equal(page.data.items.length, 0)
  assert.deepEqual(calls.find((call) => Array.isArray(call) && call[0] === 'delete'), ['delete', 'obs_created1'])
  assert.equal(page.data.actionNotice, '已经帮你记下，可以带给医生看看')
  assert.equal(wellnessReads, 6)
})

test('observation CRUD never enters pet, health, or celebration workflows', async () => {
  const forbiddenCalls = []
  let entries = []
  const forbidden = (name) => async () => { forbiddenCalls.push(name); throw new Error(name) }
  const definition = createAwarenessRecordCenterDefinition({
    ...repositories({
      journeyRepository: {
        registerPetRecord: forbidden('pet'),
        createHealthEvent: forbidden('health'),
        celebrate: forbidden('celebration'),
        listAwarenessObservations: async () => success({ entries }),
        createAwarenessObservation: async (input) => {
          entries = [observation('obs_plain123', input)]
          return success(entries[0])
        },
        updateAwarenessObservation: async (id, input) => {
          entries = [{ ...entries[0], ...input }]
          return success(entries[0])
        },
        deleteAwarenessObservation: async () => { entries = []; return success(null) }
      }
    }),
    now: () => NOW,
    petRepository: { registerPetRecord: forbidden('pet-repository') },
    healthRepository: { createHealthEvent: forbidden('health-repository') },
    celebrationService: { celebrate: forbidden('celebration-service') }
  })
  const page = pageFor(definition)
  page.data.observationDraft = { observedAt: '2026-08-12', concernType: 'pain', note: '', nextStep: 'not-decided' }

  await definition.onSaveObservation.call(page)
  definition.onEditObservation.call(page, { currentTarget: { dataset: { id: 'obs_plain123' } } })
  await definition.onSaveObservation.call(page)
  await definition.onDeleteObservation.call(page, { currentTarget: { dataset: { id: 'obs_plain123' } } })

  assert.deepEqual(forbiddenCalls, [])
})

test('sleep and weight actions use their record routes while trends and reminders keep existing pages', () => {
  const routes = []
  const definition = createAwarenessRecordCenterDefinition({
    ...repositories(),
    wxApi: { navigateTo: ({ url }) => routes.push(url) }
  })
  const page = pageFor(definition)

  definition.onAddRecord.call(page, { currentTarget: { dataset: { type: 'sleep' } } })
  definition.onAddRecord.call(page, { currentTarget: { dataset: { type: 'weight' } } })
  definition.onOpenTrends.call(page)
  definition.onOpenReminders.call(page)

  assert.deepEqual(routes, [
    '/subpackages/wellness/pages/record/record?type=sleep',
    '/subpackages/wellness/pages/record/record?type=weight',
    '/subpackages/wellness/pages/trends/trends',
    '/subpackages/wellness/pages/reminders/reminders'
  ])
})

test('record center static page exposes accessible controls without fixed one-line clipping', () => {
  const root = path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/center/center')
  const config = JSON.parse(fs.readFileSync(`${root}.json`, 'utf8'))
  const template = fs.readFileSync(`${root}.wxml`, 'utf8')
  const styles = fs.readFileSync(`${root}.wxss`, 'utf8')

  assert.equal(config.usingComponents['font-size-control'], '/components/font-size-control/font-size-control')
  assert.equal(config.usingComponents['bottom-nav'], '/components/bottom-nav/bottom-nav')
  assert.match(template, /<bottom-nav[^>]*active="record"[^>]*mode="\{\{experienceMode\}\}"/)
  assert.match(styles, /\.record-center\s*>\s*bottom-nav\s*\{[^}]*position:\s*fixed/s)
  assert.match(template, /<picker mode="date"/)
  for (const label of ['全部', '观察卡', '睡眠', '体重']) assert.match(template, new RegExp(`>${label}<`))
  assert.match(template, /bindtap="onRetry"/)
  assert.match(template, /wx:for="\{\{visibleSourceErrors\}\}"/)
  assert.match(template, /wx:if="\{\{showEmptyState\}\}"/)
  assert.match(template, /还没有日常记录/)
  assert.match(template, /class="[^"]*ui-action-button[^"]*"/)
  assert.match(styles, /min-height:\s*var\(--touch-target\)/)
  assert.doesNotMatch(styles, /white-space:\s*nowrap/)
  assert.doesNotMatch(styles, /text-overflow:\s*ellipsis/)
  assert.doesNotMatch(styles, /(?:^|[;{])\s*height:\s*[^;}]*(?:;|})/m)
})

test('record center primary navigation uses awareness destinations and keeps record selected', () => {
  const routes = []
  const definition = createAwarenessRecordCenterDefinition({
    ...repositories(),
    wxApi: {
      reLaunch: ({ url }) => routes.push(['reLaunch', url]),
      navigateTo: ({ url }) => routes.push(['navigateTo', url])
    }
  })
  const page = pageFor(definition)
  page.data.experienceMode = 'awareness'
  for (const id of ['journey', 'record', 'companion', 'profile', 'unknown']) {
    definition.onNavSelect.call(page, { detail: { id } })
  }

  assert.deepEqual(routes, [
    ['reLaunch', '/pages/breast-awareness/breast-awareness'],
    ['reLaunch', '/pages/companion/companion'],
    ['reLaunch', '/pages/profile/profile']
  ])
})
