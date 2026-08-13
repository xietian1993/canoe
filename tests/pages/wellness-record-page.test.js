const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createWellnessRecordController,
  createInlineWeightTrendController,
  createWellnessRecordPageDefinition: createRecordPageDefinition
} = require('../../miniprogram/subpackages/wellness/pages/record/record')
const { withFontSizePreference } = require('../../miniprogram/services/with-font-size-preference')
const { createLocalWellnessRepository } = require('../../miniprogram/subpackages/wellness/repositories/local-wellness-repository')
const { createWellnessTrendsController } = require('../../miniprogram/subpackages/wellness/pages/trends/trends')

const NOW = new Date(2026, 7, 12, 9, 0).getTime()
const RECORD_WXML = path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxml')
const RECORD_WXSS = path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxss')

function createWellnessRecordPageDefinition(options = {}) {
  return createRecordPageDefinition({
    getJourneyRepository: () => ({
      getProfile: async () => successful({ consent: { accepted: true, version: 'v1', updatedAt: NOW } })
    }),
    ...options
  })
}

function successful(data) {
  return { ok: true, data }
}

function storedWeight(localDate, valueKg) {
  const measuredAt = new Date(`${localDate}T09:00:00`).getTime()
  return {
    schemaVersion: 1,
    recordId: `wgt_${localDate.replaceAll('-', '')}`,
    localDate,
    measuredAt,
    valueKg,
    inputUnit: 'kg',
    createdAt: measuredAt,
    updatedAt: measuredAt
  }
}

function fakeRepository(overrides = {}) {
  return {
    listSleepSessions: async () => successful([]),
    getSleepSession: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '没有找到这段睡眠记录。' } }),
    createSleepSession: async (input, options) => successful({ ...input, sessionId: options.sessionId }),
    updateSleepSession: async (sessionId, input) => successful({ ...input, sessionId }),
    deleteSleepSession: async () => successful(null),
    getWeightRecord: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '没有找到这天的体重记录。' } }),
    upsertWeightRecord: async (input) => successful({ ...input, recordId: 'wgt_20260812', valueKg: 60 }),
    getPreferences: async () => successful({ preferredWeightUnit: 'kg' }),
    updatePreferredWeightUnit: async (unit) => successful({ preferredWeightUnit: unit }),
    ...overrides
  }
}

function mutableWeightRepository(initialRecords = [], options = {}) {
  const records = initialRecords.map((record) => ({ ...record }))
  const repository = fakeRepository({
    listWeightRecords: async () => {
      if (options.failTrendAfterSave && repository.persisted) {
        return { ok: false, error: { code: 'STORAGE_READ_FAILED', message: '趋势读取失败。' } }
      }
      return successful(records.map((record) => ({ ...record })))
    },
    upsertWeightRecord: async (input) => {
      const valueKg = input.unit === 'jin' ? Number(input.value) / 2 : Number(input.value)
      const existing = records.find((record) => record.localDate === input.localDate)
      const persisted = {
        ...(existing || storedWeight(input.localDate, valueKg)),
        measuredAt: input.measuredAt,
        valueKg,
        inputUnit: input.unit,
        updatedAt: input.measuredAt
      }
      const index = records.findIndex((record) => record.localDate === input.localDate)
      if (index === -1) records.push(persisted)
      else records[index] = persisted
      repository.persisted = persisted
      return successful({ ...persisted })
    }
  })
  repository.records = records
  repository.persisted = null
  return repository
}

function pageFor(definition) {
  return {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

test('inline trend controller builds a selected-date seven-day jin series with missing entries', async () => {
  const controller = createInlineWeightTrendController({
    wellnessRepository: {
      listWeightRecords: async () => successful([storedWeight('2026-08-05', 60)])
    }
  })
  const result = await controller.load({ endDate: '2026-08-05', unit: 'jin' })
  assert.deepEqual(result.data.details.map((item) => item.localDate), [
    '2026-07-30', '2026-07-31', '2026-08-01', '2026-08-02',
    '2026-08-03', '2026-08-04', '2026-08-05'
  ])
  assert.equal(result.data.details.at(-1).label, '120.0 斤')
  assert.equal(result.data.details[0].label, '未记录')
})

test('inline trend controller retains a repository read failure without rewriting it', async () => {
  const repositoryFailure = {
    ok: false,
    error: { code: 'STORAGE_READ_FAILED', message: '原始读取失败信息。' }
  }
  const controller = createInlineWeightTrendController({
    wellnessRepository: { listWeightRecords: async () => repositoryFailure }
  })

  const result = await controller.load({ endDate: '2026-08-05', unit: 'kg' })

  assert.deepEqual(result, repositoryFailure)
})

test('inline trend refresh keeps the newest selected-date load when an older request finishes late', async () => {
  const pending = []
  const draws = []
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      listWeightRecords: () => new Promise((resolve) => { pending.push(resolve) })
    }),
    selectWellnessCanvas: async () => ({ node: {} }),
    drawWeightTrendCanvas: (canvas, series) => { draws.push(series.at(-1).localDate) }
  })
  const patches = []
  const page = pageFor(definition)
  page.setData = function setData(patch) {
    patches.push(patch)
    Object.assign(this.data, patch)
  }

  page.data.selectedDate = '2026-08-12'
  const older = definition.refreshInlineWeightTrend.call(page)
  page.data.selectedDate = '2026-08-13'
  const newer = definition.refreshInlineWeightTrend.call(page)
  assert.equal(pending.length, 2)

  pending[1](successful([storedWeight('2026-08-13', 60)]))
  await newer
  pending[0](successful([storedWeight('2026-08-12', 59)]))
  const stale = await older

  assert.equal(page.data.weightTrendEndDate, '2026-08-13')
  assert.deepEqual(draws, ['2026-08-13'])
  assert.equal(stale.stale, true)
  assert.equal(patches.some((patch) => patch.weightTrendEndDate === '2026-08-12'), false)
})

test('stale inline Canvas completion cannot overwrite the newest failure or success', async (t) => {
  await t.test('an older Canvas resolve cannot draw or clear the newest read failure', async () => {
    let canvasResolve
    let reads = 0
    const draws = []
    const definition = createWellnessRecordPageDefinition({
      getWellnessRepository: () => fakeRepository({
        listWeightRecords: async () => {
          reads += 1
          return reads === 1
            ? successful([storedWeight('2026-08-12', 59)])
            : { ok: false, error: { code: 'STORAGE_READ_FAILED', message: '最新趋势读取失败。' } }
        }
      }),
      selectWellnessCanvas: () => new Promise((resolve) => { canvasResolve = resolve }),
      drawWeightTrendCanvas: (canvas, series) => { draws.push(series.at(-1).label) },
      now: () => NOW
    })
    const page = pageFor(definition)
    page.data.type = 'weight'

    const older = definition.refreshInlineWeightTrend.call(page)
    await new Promise((resolve) => setImmediate(resolve))
    const newest = await definition.refreshInlineWeightTrend.call(page)
    assert.equal(newest.ok, false)
    canvasResolve({ node: {} })
    const stale = await older

    assert.equal(stale.stale, true)
    assert.equal(page.data.weightTrendState, 'error')
    assert.equal(page.data.weightTrendNotice, '最新趋势读取失败。')
    assert.equal(page.data.canRetryWeightTrend, true)
    assert.deepEqual(draws, [])
  })

  await t.test('an older Canvas rejection cannot replace the newest successful draw', async () => {
    let rejectOlderCanvas
    let selections = 0
    let reads = 0
    const draws = []
    const definition = createWellnessRecordPageDefinition({
      getWellnessRepository: () => fakeRepository({
        listWeightRecords: async () => {
          reads += 1
          return reads === 1
            ? successful([storedWeight('2026-08-11', 59)])
            : successful([storedWeight('2026-08-12', 60)])
        }
      }),
      selectWellnessCanvas: () => {
        selections += 1
        if (selections === 1) return new Promise((resolve, reject) => { rejectOlderCanvas = reject })
        return Promise.resolve({ node: { request: 'newest' } })
      },
      drawWeightTrendCanvas: (canvas, series) => { draws.push([canvas.node.request, series.at(-1).label]) },
      now: () => NOW
    })
    const page = pageFor(definition)
    page.data.type = 'weight'
    page.data.selectedDate = '2026-08-11'

    const older = definition.refreshInlineWeightTrend.call(page)
    await new Promise((resolve) => setImmediate(resolve))
    page.data.selectedDate = '2026-08-12'
    const newest = await definition.refreshInlineWeightTrend.call(page)
    assert.equal(newest.ok, true)
    rejectOlderCanvas(new Error('older Canvas unavailable'))
    const stale = await older

    assert.equal(stale.stale, true)
    assert.equal(page.data.weightTrendState, 'ready')
    assert.equal(page.data.weightTrendEndDate, '2026-08-12')
    assert.equal(page.data.weightTrendNotice, '')
    assert.equal(page.data.canRetryWeightTrend, false)
    assert.deepEqual(draws, [['newest', '60.0 kg']])
  })
})

test('weight unit copy and inline trend card expose complete fallback controls', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxml'), 'utf8')

  assert.match(source, />公斤（kg）<\/button>/)
  assert.match(source, />斤（500g）<\/button>/)
  assert.match(source, /id="inlineWeightTrendCanvas"/)
  assert.match(source, /wx:for="\{\{weightTrendDetails\}\}"/)
  assert.match(source, /这 7 天还没有体重记录/)
  assert.match(source, /bindtap="onRetryWeightTrend"/)
})

test('inline details are committed before selecting the Canvas', async () => {
  let detailsAtSelection = null
  let page
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      listWeightRecords: async () => successful([storedWeight('2026-08-12', 60)])
    }),
    selectWellnessCanvas: async () => {
      detailsAtSelection = page.data.weightTrendDetails
      return { node: {} }
    },
    drawWeightTrendCanvas: () => null,
    now: () => NOW
  })
  page = pageFor(definition)
  page._type = 'weight'

  await definition.loadRecord.call(page)

  assert.equal(detailsAtSelection.length, 7)
  assert.equal(detailsAtSelection.at(-1).localDate, '2026-08-12')
  assert.equal(detailsAtSelection.at(-1).label, '60.0 kg')
})

test('inline Canvas fallback retains all text rows and exposes retryable notice', async () => {
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      listWeightRecords: async () => successful([storedWeight('2026-08-12', 60)])
    }),
    selectWellnessCanvas: async () => { throw new Error('Canvas unavailable') },
    now: () => NOW
  })
  const page = pageFor(definition)
  page.data.type = 'weight'

  const result = await definition.refreshInlineWeightTrend.call(page)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'CHART_UNAVAILABLE')
  assert.equal(page.data.weightTrendDetails.length, 7)
  assert.equal(page.data.weightTrendDetails.at(-1).label, '60.0 kg')
  assert.equal(page.data.weightTrendNotice, '图形暂时没有显示，下面的记录明细仍可查看。')
  assert.equal(page.data.canRetryWeightTrend, true)
})

test('empty inline trend keeps seven missing rows without selecting an absent Canvas', async () => {
  let selections = 0
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      listWeightRecords: async () => successful([])
    }),
    selectWellnessCanvas: async () => { selections += 1; return { node: {} } },
    drawWeightTrendCanvas: () => null,
    now: () => NOW
  })
  const page = pageFor(definition)
  page.data.type = 'weight'

  const result = await definition.refreshInlineWeightTrend.call(page)

  assert.equal(result.ok, true)
  assert.equal(page.data.weightTrendState, 'empty')
  assert.equal(page.data.weightTrendDetails.length, 7)
  assert.equal(page.data.weightTrendDetails.every((entry) => entry.label === '未记录'), true)
  assert.equal(selections, 0)
  assert.equal(page.data.weightTrendNotice, '')
  assert.equal(page.data.canRetryWeightTrend, false)
})

test('inline trend layout uses responsive normal flow and wrapping text rows', () => {
  const style = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxss'), 'utf8')
  const cardRule = style.match(/(?:^|})\.wellness-record__trend-card\{([^}]*)\}/s)?.[1] || ''
  const canvasRule = style.match(/(?:^|})\.wellness-record__trend-canvas\{([^}]*)\}/s)?.[1] || ''
  const rowRule = style.match(/(?:^|})\.wellness-record__trend-row\{([^}]*)\}/s)?.[1] || ''
  const narrowRule = style.slice(style.indexOf('@media(max-width:500px)'))

  assert.match(cardRule, /margin-top:28rpx/)
  assert.match(cardRule, /padding:28rpx/)
  assert.match(cardRule, /border-radius:28rpx/)
  assert.match(cardRule, /linear-gradient/)
  assert.match(canvasRule, /width:100%/)
  assert.match(canvasRule, /height:300rpx/)
  assert.match(rowRule, /flex-wrap:wrap/)
  assert.match(narrowRule, /\.wellness-record__trend-canvas\{height:260rpx\}/)
  assert.match(narrowRule, /\.wellness-record__trend-row text\{flex:1 1 220rpx\}/)
  assert.doesNotMatch(style, /\.wellness-record__trend-[^{]+\{[^}]*(?:position:absolute|position:fixed)/s)
})

test('successful weight date change refreshes the inline trend through the selected date', async () => {
  const drawnEndDates = []
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      getWeightRecord: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '未找到。' } }),
      listWeightRecords: async () => successful([storedWeight('2026-08-11', 59)])
    }),
    selectWellnessCanvas: async () => ({ node: {} }),
    drawWeightTrendCanvas: (canvas, series) => { drawnEndDates.push(series.at(-1).localDate) },
    now: () => NOW
  })
  const page = pageFor(definition)
  page.data.type = 'weight'

  await definition.onWeightDateChange.call(page, { detail: { value: '2026-08-11' } })

  assert.equal(page.data.weightTrendEndDate, '2026-08-11')
  assert.equal(page.data.weightTrendDetails.at(-1).label, '59.0 kg')
  assert.deepEqual(drawnEndDates, ['2026-08-11'])
})

test('weight unit change rebuilds inline trend labels in the selected display unit', async () => {
  const drawnLabels = []
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      listWeightRecords: async () => successful([storedWeight('2026-08-12', 60)])
    }),
    selectWellnessCanvas: async () => ({ node: {} }),
    drawWeightTrendCanvas: (canvas, series) => { drawnLabels.push(series.at(-1).label) },
    now: () => NOW
  })
  const page = pageFor(definition)
  page.data.type = 'weight'

  const result = await definition.onUnitChange.call(page, { currentTarget: { dataset: { unit: 'jin' } } })

  assert.equal(result.ok, true)
  assert.equal(page.data.weightTrendUnit, 'jin')
  assert.equal(page.data.weightTrendDetails.at(-1).label, '120.0 斤')
  assert.deepEqual(drawnLabels, ['120.0 斤'])
})

test('new weight save commits the final inline row and renderer point before resolving', async () => {
  const saveNow = new Date(2026, 7, 13, 9, 0).getTime()
  const repository = mutableWeightRepository()
  const rendered = []
  let saveResolved = false
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => repository,
    getPetRepository: () => ({ registerPetRecord: async () => successful({ added: true }) }),
    selectWellnessCanvas: async () => ({ node: {} }),
    drawWeightTrendCanvas: (canvas, series) => {
      assert.equal(saveResolved, false)
      rendered.push(series.map((entry) => ({ ...entry })))
    },
    now: () => saveNow
  })
  const page = pageFor(definition)
  Object.assign(page.data, {
    type: 'weight',
    today: '2026-08-13',
    selectedDate: '2026-08-13',
    weightValue: '61',
    weightUnit: 'kg'
  })

  const pending = definition.onSaveWeight.call(page)
  pending.then(() => { saveResolved = true })
  const result = await pending

  assert.equal(result.ok, true)
  assert.equal(page.data.weightTrendDetails.length, 7)
  assert.equal(page.data.weightTrendDetails.at(-1).label, '61.0 kg')
  assert.equal(rendered.at(-1).at(-1).label, '61.0 kg')
  assert.equal(result.trendPending, false)
})

test('same-date weight save refreshes one updated record and one trend point', async () => {
  const saveNow = new Date(2026, 7, 13, 9, 0).getTime()
  const repository = mutableWeightRepository([storedWeight('2026-08-13', 60)])
  const rendered = []
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => repository,
    getPetRepository: () => ({ registerPetRecord: async () => successful({ added: true }) }),
    selectWellnessCanvas: async () => ({ node: {} }),
    drawWeightTrendCanvas: (canvas, series) => { rendered.push(series.map((entry) => ({ ...entry }))) },
    now: () => saveNow
  })
  const page = pageFor(definition)
  Object.assign(page.data, {
    type: 'weight',
    today: '2026-08-13',
    selectedDate: '2026-08-13',
    weightValue: '61',
    weightUnit: 'kg'
  })

  const result = await definition.onSaveWeight.call(page)

  assert.equal(result.ok, true)
  assert.equal(repository.records.length, 1)
  assert.equal(repository.records[0].valueKg, 61)
  assert.equal(page.data.weightTrendDetails.length, 7)
  assert.equal(page.data.weightTrendDetails.at(-1).label, '61.0 kg')
  assert.equal(rendered.at(-1).filter((entry) => entry.state === 'recorded').length, 1)
})

test('successful weight save remains successful when inline trend refresh fails', async () => {
  const saveNow = new Date(2026, 7, 13, 9, 0).getTime()
  const repository = mutableWeightRepository([], { failTrendAfterSave: true })
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => repository,
    getPetRepository: () => ({ registerPetRecord: async () => successful({ added: true }) }),
    now: () => saveNow
  })
  const page = pageFor(definition)
  Object.assign(page.data, {
    type: 'weight',
    today: '2026-08-13',
    selectedDate: '2026-08-13',
    weightValue: '61',
    weightUnit: 'kg'
  })

  const result = await definition.onSaveWeight.call(page)

  assert.equal(result.ok, true)
  assert.equal(result.trendPending, true)
  assert.match(page.data.inlineError, /体重已保存，趋势暂时没有刷新/)
  assert.equal(repository.persisted.valueKg, 61)
})

test('superseded save refresh stays pending when the newest trend refresh fails', async () => {
  const saveNow = new Date(2026, 7, 13, 9, 0).getTime()
  const repository = mutableWeightRepository()
  let reads = 0
  let resolveSaveRefresh
  repository.listWeightRecords = () => {
    reads += 1
    if (reads === 1) return new Promise((resolve) => { resolveSaveRefresh = resolve })
    return Promise.resolve({
      ok: false,
      error: { code: 'STORAGE_READ_FAILED', message: '最新趋势刷新失败。' }
    })
  }
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => repository,
    getPetRepository: () => ({ registerPetRecord: async () => successful({ added: true }) }),
    now: () => saveNow
  })
  const page = pageFor(definition)
  Object.assign(page.data, {
    type: 'weight',
    today: '2026-08-13',
    selectedDate: '2026-08-13',
    weightValue: '61',
    weightUnit: 'kg'
  })

  const saving = definition.onSaveWeight.call(page)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(typeof resolveSaveRefresh, 'function')
  const newest = await definition.refreshInlineWeightTrend.call(page)
  assert.equal(newest.ok, false)
  resolveSaveRefresh(successful(repository.records.map((record) => ({ ...record }))))
  const result = await saving

  assert.equal(result.ok, true)
  assert.equal(result.trendPending, true)
  assert.match(page.data.inlineError, /体重已保存，趋势暂时没有刷新/)
  assert.equal(repository.persisted.valueKg, 61)
  assert.equal(page.data.weightTrendState, 'error')
  assert.equal(page.data.weightTrendNotice, '最新趋势刷新失败。')
  assert.equal(page.data.canRetryWeightTrend, true)
})

test('retrying the inline trend only reads and redraws without any weight write', async () => {
  let reads = 0
  let writes = 0
  let draws = 0
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      listWeightRecords: async () => { reads += 1; return successful([storedWeight('2026-08-12', 60)]) },
      upsertWeightRecord: async () => { writes += 1; return successful(null) },
      updatePreferredWeightUnit: async () => { writes += 1; return successful(null) }
    }),
    selectWellnessCanvas: async () => ({ node: {} }),
    drawWeightTrendCanvas: () => { draws += 1 },
    now: () => NOW
  })
  const page = pageFor(definition)
  page.data.type = 'weight'

  assert.equal(typeof definition.onRetryWeightTrend, 'function')
  if (typeof definition.onRetryWeightTrend !== 'function') return
  const result = await definition.onRetryWeightTrend.call(page)

  assert.equal(result.ok, true)
  assert.equal(reads, 1)
  assert.equal(draws, 1)
  assert.equal(writes, 0)
})

test('weight save updates the same date and registers one stable growth id', async () => {
  const registered = []
  const controller = createWellnessRecordController({
    wellnessRepository: fakeRepository(),
    petRepository: { registerPetRecord: async (id) => { registered.push(id); return successful({ added: true }) } },
    now: () => NOW
  })
  const result = await controller.saveWeight({ localDate: '2026-08-12', value: '120', unit: 'jin' })
  assert.equal(result.ok, true)
  assert.deepEqual(registered, ['evt_wellness_weight_20260812'])
})

test('load defaults to today, repairs pet progress, and presents a cross-midnight sleep segment', async () => {
  const repaired = []
  const sleepAt = new Date(2026, 7, 11, 23, 30).getTime()
  const wakeAt = new Date(2026, 7, 12, 6, 30).getTime()
  const controller = createWellnessRecordController({
    wellnessRepository: fakeRepository({
      listSleepSessions: async () => successful([{ sessionId: 'slp_existing01', sleepAt, wakeAt, wakeDate: '2026-08-12' }])
    }),
    petRepository: { syncPetProgress: async (events) => { repaired.push(events); return successful({}) } },
    now: () => NOW
  })
  const result = await controller.load({ type: 'sleep' })
  assert.equal(result.ok, true)
  assert.equal(result.data.selectedDate, '2026-08-12')
  assert.deepEqual(repaired, [[]])
  assert.deepEqual(result.data.sleepSegments.map((segment) => [segment.sleepLabel, segment.wakeLabel]), [['2026-08-11 23:30', '2026-08-12 06:30']])
})

test('sleep save keeps overlap error editable and retry shares one generated session id', async () => {
  let sessionId = ''
  const controller = createWellnessRecordController({
    wellnessRepository: fakeRepository({
      createSleepSession: async (input, options) => {
        sessionId = options.sessionId
        return { ok: false, error: { code: 'SLEEP_OVERLAPS', message: '这段睡眠与已有记录重叠。' } }
      }
    }),
    now: () => NOW
  })
  const input = { sleepDate: '2026-08-11', sleepTime: '23:30', wakeDate: '2026-08-12', wakeTime: '06:30' }
  const first = await controller.saveSleep(input, 'slp_retry123')
  const second = await controller.saveSleep(input, 'slp_retry123')
  assert.equal(first.ok, false)
  assert.equal(second.ok, false)
  assert.equal(sessionId, 'slp_retry123')
})

test('record page uses native pickers, supports a second segment, locks duplicate saves, and shows converted weight copy', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxml'), 'utf8')
  assert.match(source, /<picker mode="date"/)
  assert.match(source, /<picker mode="time"/)
  assert.match(source, /wx:for="\{\{persistedSleepSegments\}\}" wx:key="sessionId"/)
  assert.match(source, /wx:for="\{\{pendingSleepSegments\}\}" wx:key="sessionId"/)
  assert.match(source, /data-session-id="\{\{item\.sessionId\}\}" bindtap="onDeleteSleepSegment"/)

  let resolveSave
  let saveCalls = 0
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      createSleepSession: () => {
        saveCalls += 1
        return new Promise((resolve) => { resolveSave = resolve })
      }
    }),
    now: () => NOW
  })
  const page = pageFor(definition)
  definition.onLoad.call(page, { type: 'sleep' })
  await definition.loadRecord.call(page)
  page.data.sleepDate = '2026-08-11'
  page.data.sleepTime = '23:30'
  page.data.wakeDate = '2026-08-12'
  page.data.wakeTime = '06:30'
  definition.onAddSleepSegment.call(page)
  assert.equal(page.data.sleepSegments.length, 1)
  const first = definition.onSaveSleep.call(page)
  const second = definition.onSaveSleep.call(page)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(saveCalls, 1)
  resolveSave(successful({ sessionId: page.data.pendingSessionId }))
  await first

  const weight = pageFor(createWellnessRecordPageDefinition({ now: () => NOW }))
  await definition.onUnitChange.call(weight, { currentTarget: { dataset: { unit: 'jin' } } })
  definition.onWeightInput.call(weight, { detail: { value: '120' } })
  assert.equal(weight.data.weightConvertedCopy, '约 60.0 kg')
})

test('record page defines wrap-safe action wiring and both branches of the 3×2 font/width contract', () => {
  const source = fs.readFileSync(RECORD_WXML, 'utf8')
  const style = fs.readFileSync(RECORD_WXSS, 'utf8')
  const rootRule = style.match(/\.wellness-record\{([^}]*)\}/s)?.[1] || ''
  const canvasRule = style.match(/\.wellness-record__trend-canvas\{([^}]*)\}/s)?.[1] || ''
  const narrowRule = style.slice(style.indexOf('@media(max-width:500px)'))

  assert.match(source, /^<view class="wellness-record \{\{fontSizeClass\}\}">/)
  assert.match(rootRule, /box-sizing:border-box/)
  assert.match(rootRule, /overflow-x:hidden/)
  assert.match(style, /\.wellness-record__units,\.wellness-record__actions\{[^}]*display:flex;flex-wrap:wrap/s)
  assert.match(style, /\.wellness-record__secondary,\.wellness-record__save,\.wellness-record__segment button\{[^}]*min-height:var\(--touch-target\)/s)
  assert.doesNotMatch(style, /\.wellness-record__(?:actions|secondary|save)[^}]*position:(?:absolute|fixed)/s)

  for (const level of ['standard', 'large', 'extra-large']) {
    const definition = withFontSizePreference(createWellnessRecordPageDefinition(), {
      getWxApi: () => ({ getStorageSync: () => 'standard', setStorageSync() {} })
    })
    const page = pageFor(definition)
    definition.onGlobalFontSizeChange.call(page, { detail: { level } })
    assert.equal(page.data.fontSizeClass, `font-size--${level}`)

    for (const width of [390, 320]) {
      assert.doesNotMatch(style, /wellness-record__trend-(?:card|details|row)[^{]*\{[^}]*(?:position:fixed|position:absolute)/s, `${level}:${width}`)
      if (width === 320) {
        assert.match(narrowRule, /\.wellness-record__fields\{grid-template-columns:1fr\}/)
        assert.match(narrowRule, /\.wellness-record__segment button\{width:100%\}/)
        assert.match(narrowRule, /\.wellness-record__trend-canvas/)
      } else {
        assert.match(style, /\.wellness-record__fields\{[^}]*grid-template-columns:1fr 1fr/s)
      }
      assert.match(source, /class="ui-action-button wellness-record__save"/)
      assert.match(source, /class="ui-action-button wellness-record__secondary" bindtap="onOpenTrends"/)
      assert.match(source, /class="ui-action-button wellness-record__secondary" bindtap="onOpenReminders"/)
    }
  }
  assert.match(canvasRule, /box-sizing:border-box/)
  assert.match(canvasRule, /max-width:100%/)
})

test('weight page copy distinguishes save from same-date update and growth failure stays pending', async () => {
  const controller = createWellnessRecordController({
    wellnessRepository: fakeRepository(),
    petRepository: { registerPetRecord: async () => ({ ok: false, error: { message: '稍后补齐。' } }) },
    now: () => NOW
  })
  const saved = await controller.saveWeight({ localDate: '2026-08-12', value: '60', unit: 'kg' })
  assert.equal(saved.ok, true)
  assert.equal(saved.growthPending, true)

  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({ getWeightRecord: async () => successful({ localDate: '2026-08-12', valueKg: 60, inputUnit: 'kg' }) }),
    now: () => NOW
  })
  const page = pageFor(definition)
  await definition.onLoad.call(page, { type: 'weight' })
  await definition.loadRecord.call(page)
  assert.equal(page.data.weightSaveLabel, '更新今天的体重')
})

test('changing the weight date loads an existing record and the error state exposes retry', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxml'), 'utf8')
  assert.match(source, /wx:elif="\{\{viewState === 'error'\}\}"[\s\S]*?bindtap="onRetry"/)

  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      getWeightRecord: async (date) => date === '2026-08-11'
        ? successful({ localDate: date, valueKg: 60, inputUnit: 'jin' })
        : { ok: false, error: { code: 'NOT_FOUND', message: '没有找到这天的体重记录。' } }
    }),
    now: () => NOW
  })
  const page = pageFor(definition)
  page.data.type = 'weight'
  page.data.today = '2026-08-12'
  await definition.onWeightDateChange.call(page, { detail: { value: '2026-08-11' } })
  assert.equal(page.data.selectedDate, '2026-08-11')
  assert.equal(page.data.weightValue, '120')
  assert.equal(page.data.weightUnit, 'jin')
  assert.equal(page.data.weightSaveLabel, '更新今天的体重')
})

test('wellness domain error codes without messages become actionable copy and retain their code', async () => {
  const sleepInput = { sleepDate: '2026-08-11', sleepTime: '23:30', wakeDate: '2026-08-12', wakeTime: '06:30' }
  for (const [code, expected] of [
    ['SLEEP_OVERLAPS', /与已有记录重叠/],
    ['INVALID_SLEEP_INTERVAL', /晚于入睡时间/],
    ['SLEEP_DURATION_TOO_LONG', /不能超过24小时/],
    ['SLEEP_WAKE_IN_FUTURE', /不能晚于现在/]
  ]) {
    const result = await createWellnessRecordController({
      wellnessRepository: fakeRepository({ createSleepSession: async () => ({ ok: false, error: { code } }) }),
      now: () => NOW
    }).saveSleep(sleepInput, 'slp_error123')
    assert.equal(result.error.code, code)
    assert.match(result.error.message, expected)
  }

  for (const [code, expected] of [
    ['INVALID_WEIGHT_VALUE', /有效的体重数值/],
    ['WEIGHT_OUT_OF_RANGE', /1–500 kg/],
    ['UNRECOGNIZED_CODE', /体重暂时没有保存/]
  ]) {
    const result = await createWellnessRecordController({
      wellnessRepository: fakeRepository({ upsertWeightRecord: async () => ({ ok: false, error: { code } }) }),
      now: () => NOW
    }).saveWeight({ localDate: '2026-08-12', value: '60', unit: 'kg' })
    assert.equal(result.error.code, code)
    assert.match(result.error.message, expected)
  }
})

test('sleep overlap failure without a repository message leaves the editable draft intact', async () => {
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      createSleepSession: async () => ({ ok: false, error: { code: 'SLEEP_OVERLAPS' } })
    }),
    now: () => NOW
  })
  const page = pageFor(definition)
  page.data.sleepDate = '2026-08-11'
  page.data.sleepTime = '23:30'
  page.data.wakeDate = '2026-08-12'
  page.data.wakeTime = '06:30'
  const before = [page.data.sleepDate, page.data.sleepTime, page.data.wakeDate, page.data.wakeTime]

  const result = await definition.onSaveSleep.call(page)

  assert.equal(result.error.code, 'SLEEP_OVERLAPS')
  assert.match(page.data.inlineError, /与已有记录重叠/)
  assert.deepEqual([page.data.sleepDate, page.data.sleepTime, page.data.wakeDate, page.data.wakeTime], before)
})

function storedSleep(sessionId, sleepAt, wakeAt, wakeDate = '2026-08-12') {
  return {
    schemaVersion: 1,
    sessionId,
    sleepAt,
    wakeAt,
    wakeDate,
    createdAt: NOW,
    updatedAt: NOW
  }
}

test('sleep drafts stay separate and invalid or overlapping additions never look saved', async () => {
  const overnight = storedSleep(
    'slp_existing01',
    new Date(2026, 7, 11, 23, 30).getTime(),
    new Date(2026, 7, 12, 6, 30).getTime()
  )
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({ listSleepSessions: async () => successful([overnight]) }),
    now: () => NOW
  })
  const page = pageFor(definition)
  page._type = 'sleep'
  await definition.loadRecord.call(page)

  page.data.sleepDate = '2026-08-12'
  page.data.sleepTime = '08:00'
  page.data.wakeDate = '2026-08-12'
  page.data.wakeTime = '08:00'
  const zero = definition.onAddSleepSegment.call(page)
  assert.equal(zero.error.code, 'INVALID_SLEEP_INTERVAL')
  assert.equal(page.data.persistedSleepSegments.length, 1)
  assert.equal(page.data.pendingSleepSegments.length, 0)

  page.data.sleepDate = '2026-08-12'
  page.data.sleepTime = '06:00'
  page.data.wakeTime = '07:00'
  const overlap = definition.onAddSleepSegment.call(page)
  assert.equal(overlap.error.code, 'SLEEP_OVERLAPS')
  assert.equal(page.data.pendingSleepSegments.length, 0)
})

test('deleting a pending sleep draft is local-only', async () => {
  let deletes = 0
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      deleteSleepSession: async () => { deletes += 1; return successful(null) }
    }),
    now: () => NOW
  })
  const page = pageFor(definition)
  page._type = 'sleep'
  await definition.loadRecord.call(page)
  page.data.sleepDate = '2026-08-11'
  page.data.sleepTime = '23:30'
  page.data.wakeDate = '2026-08-12'
  page.data.wakeTime = '06:30'
  const added = definition.onAddSleepSegment.call(page)

  assert.equal(added.ok, true)
  assert.equal(page.data.pendingSleepSegments.length, 1)
  const pendingId = page.data.pendingSleepSegments[0].sessionId
  const removed = await definition.onDeleteSleepSegment.call(page, { currentTarget: { dataset: { sessionId: pendingId } } })
  assert.equal(removed.ok, true)
  assert.equal(page.data.pendingSleepSegments.length, 0)
  assert.equal(deletes, 0)
})

test('editing a persisted sleep segment updates its stable id and recomputes the wake-date total', async () => {
  const overnight = storedSleep(
    'slp_existing01',
    new Date(2026, 7, 11, 23, 30).getTime(),
    new Date(2026, 7, 12, 6, 30).getTime()
  )
  const nap = storedSleep(
    'slp_existing02',
    new Date(2026, 7, 12, 13, 0).getTime(),
    new Date(2026, 7, 12, 13, 30).getTime()
  )
  let createCalls = 0
  const updates = []
  const registeredGrowthIds = []
  const processedGrowthIds = new Set(['evt_wellness_sleep_20260812'])
  const repository = fakeRepository({
    listSleepSessions: async () => successful([overnight, nap]),
    getSleepSession: async (sessionId) => successful([overnight, nap].find((session) => session.sessionId === sessionId)),
    createSleepSession: async () => { createCalls += 1; return successful(null) },
    updateSleepSession: async (sessionId, input) => {
      updates.push([sessionId, input])
      return successful({ ...overnight, ...input, sessionId, updatedAt: NOW + 1 })
    }
  })
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => repository,
    getPetRepository: () => ({
      syncPetProgress: async () => successful({}),
      registerPetRecord: async (eventId) => {
        registeredGrowthIds.push(eventId)
        const added = !processedGrowthIds.has(eventId)
        processedGrowthIds.add(eventId)
        return successful({ added })
      }
    }),
    now: () => NOW
  })
  const page = pageFor(definition)
  page._type = 'sleep'
  await definition.loadRecord.call(page)
  assert.equal(page.data.savedSleepTotalLabel, '7小时30分钟')

  definition.onEditSleepSegment.call(page, { currentTarget: { dataset: { sessionId: 'slp_existing01' } } })
  page.data.sleepTime = '23:00'
  const result = await definition.onSaveSleep.call(page)

  assert.equal(result.ok, true)
  assert.deepEqual(updates.map(([sessionId]) => sessionId), ['slp_existing01'])
  assert.equal(createCalls, 0)
  assert.equal(page.data.persistedSleepSegments.length, 2)
  assert.equal(page.data.savedSleepTotalLabel, '8小时0分钟')
  assert.equal(page.data.editingSessionId, '')
  assert.deepEqual(registeredGrowthIds, ['evt_wellness_sleep_20260812'])
  assert.deepEqual([...processedGrowthIds], ['evt_wellness_sleep_20260812'])
})

test('persisted sleep edits cannot change wake date and have zero update or growth side effects', async () => {
  const overnight = storedSleep(
    'slp_crossdate01',
    new Date(2026, 7, 11, 23, 30).getTime(),
    new Date(2026, 7, 12, 6, 30).getTime()
  )
  let updates = 0
  let growthWrites = 0
  const controller = createWellnessRecordController({
    wellnessRepository: fakeRepository({
      getSleepSession: async () => successful(overnight),
      updateSleepSession: async () => { updates += 1; return successful(overnight) }
    }),
    petRepository: {
      registerPetRecord: async () => { growthWrites += 1; return successful({ added: true }) }
    },
    now: () => NOW
  })

  const result = await controller.updateSleep({
    sleepDate: '2026-08-10',
    sleepTime: '23:30',
    wakeDate: '2026-08-11',
    wakeTime: '06:30',
    authoritativeWakeDate: overnight.wakeDate
  }, overnight.sessionId)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'SLEEP_WAKE_DATE_CHANGE_NOT_ALLOWED')
  assert.match(result.error.message, /删除后按新日期新增/)
  assert.equal(updates, 0)
  assert.equal(growthWrites, 0)
})

test('sleep edit date picker reports the delete-and-recreate policy without leaving edit mode', async () => {
  const overnight = storedSleep(
    'slp_editdate001',
    new Date(2026, 7, 11, 23, 30).getTime(),
    new Date(2026, 7, 12, 6, 30).getTime()
  )
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({ listSleepSessions: async () => successful([overnight]) }),
    now: () => NOW
  })
  const page = pageFor(definition)
  page._type = 'sleep'
  await definition.loadRecord.call(page)
  definition.onEditSleepSegment.call(page, { currentTarget: { dataset: { sessionId: overnight.sessionId } } })

  const result = await definition.onWakeDateChange.call(page, { detail: { value: '2026-08-11' } })

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'SLEEP_WAKE_DATE_CHANGE_NOT_ALLOWED')
  assert.match(page.data.inlineError, /删除后按新日期新增/)
  assert.equal(page.data.editingSessionId, overnight.sessionId)
  assert.equal(page.data.wakeDate, '2026-08-12')
})

test('changing wake date refreshes only that date and summarizes all of its persisted segments', async () => {
  const records = [
    storedSleep('slp_current01', new Date(2026, 7, 11, 23, 30).getTime(), new Date(2026, 7, 12, 6, 30).getTime()),
    storedSleep('slp_current02', new Date(2026, 7, 12, 13, 0).getTime(), new Date(2026, 7, 12, 13, 30).getTime()),
    storedSleep('slp_previous1', new Date(2026, 7, 10, 22, 0).getTime(), new Date(2026, 7, 11, 0, 0).getTime(), '2026-08-11')
  ]
  let reads = 0
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({ listSleepSessions: async () => { reads += 1; return successful(records) } }),
    now: () => NOW
  })
  const page = pageFor(definition)
  page._type = 'sleep'
  await definition.loadRecord.call(page)
  assert.equal(page.data.persistedSleepSegments.length, 2)
  assert.equal(page.data.savedSleepTotalLabel, '7小时30分钟')

  const switched = await definition.onWakeDateChange.call(page, { detail: { value: '2026-08-11' } })
  assert.equal(switched.ok, true)
  assert.equal(reads, 2)
  assert.deepEqual(page.data.persistedSleepSegments.map((item) => item.sessionId), ['slp_previous1'])
  assert.equal(page.data.savedSleepTotalLabel, '2小时0分钟')
})

test('failed sleep save retains one stable pending id and retry promotes it to persisted', async () => {
  const ids = []
  let attempts = 0
  const definition = createWellnessRecordPageDefinition({
    getWellnessRepository: () => fakeRepository({
      createSleepSession: async (input, options) => {
        attempts += 1
        ids.push(options.sessionId)
        if (attempts === 1) return { ok: false, error: { code: 'STORAGE_WRITE_FAILED' } }
        return successful(storedSleep(options.sessionId, input.sleepAt, input.wakeAt))
      }
    }),
    now: () => NOW
  })
  const page = pageFor(definition)
  page._type = 'sleep'
  await definition.loadRecord.call(page)
  page.data.sleepDate = '2026-08-11'
  page.data.sleepTime = '23:30'
  page.data.wakeDate = '2026-08-12'
  page.data.wakeTime = '06:30'
  definition.onAddSleepSegment.call(page)
  const pendingId = page.data.pendingSleepSegments[0].sessionId

  const failed = await definition.onSaveSleep.call(page)
  assert.equal(failed.ok, false)
  assert.equal(page.data.pendingSleepSegments[0].sessionId, pendingId)
  const saved = await definition.onSaveSleep.call(page)
  assert.equal(saved.ok, true)
  assert.deepEqual(ids, [pendingId, pendingId])
  assert.equal(page.data.pendingSleepSegments.length, 0)
  assert.deepEqual(page.data.persistedSleepSegments.map((item) => item.sessionId), [pendingId])
})

test('sleep page labels pending and persisted state and exposes stable-id editing', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxml'), 'utf8')
  assert.match(source, /已保存累计/)
  assert.match(source, /wx:for="\{\{persistedSleepSegments\}\}"/)
  assert.match(source, /待保存片段/)
  assert.match(source, /wx:for="\{\{pendingSleepSegments\}\}"/)
  assert.match(source, /bindtap="onEditSleepSegment"/)
})

test('weight unit fresh-merges reminder changes and persists across dates into trend labels', async () => {
  let currentNow = new Date(2026, 7, 12, 9, 0).getTime()
  const values = new Map()
  const storage = {
    get: (key) => values.has(key) ? JSON.parse(JSON.stringify(values.get(key))) : undefined,
    set: (key, value) => values.set(key, JSON.parse(JSON.stringify(value))),
    remove: (key) => values.delete(key)
  }
  const repository = createLocalWellnessRepository({ storage, now: () => currentNow })
  const acceptedOptions = {
    getWellnessRepository: () => repository,
    getPetRepository: () => ({
      syncPetProgress: async () => successful({}),
      registerPetRecord: async () => successful({ added: true })
    }),
    now: () => currentNow
  }
  const dayOneDefinition = createWellnessRecordPageDefinition(acceptedOptions)
  const dayOne = pageFor(dayOneDefinition)
  dayOne._type = 'weight'
  await dayOneDefinition.loadRecord.call(dayOne)

  const externalReminderUpdate = {
    preferredWeightUnit: 'kg',
    sleepReminder: {
      enabled: true, time: '22:30', phoneCalendarFingerprint: 'fp_1234abcd', phoneCalendarState: 'added'
    },
    weightReminder: {
      enabled: true, time: '09:15', phoneCalendarFingerprint: 'fp_abcd1234', phoneCalendarState: 'unknown'
    }
  }
  assert.equal((await repository.savePreferences(externalReminderUpdate)).ok, true)

  const selected = await dayOneDefinition.onUnitChange.call(dayOne, { currentTarget: { dataset: { unit: 'jin' } } })
  assert.equal(selected.ok, true)
  assert.equal(dayOne.data.preferredWeightUnit, 'jin')
  let preferences = (await repository.getPreferences()).data
  assert.equal(preferences.preferredWeightUnit, 'jin')
  assert.deepEqual(preferences.sleepReminder, externalReminderUpdate.sleepReminder)
  assert.deepEqual(preferences.weightReminder, externalReminderUpdate.weightReminder)

  dayOneDefinition.onWeightInput.call(dayOne, { detail: { value: '120' } })
  const saved = await dayOneDefinition.onSaveWeight.call(dayOne)
  assert.equal(saved.ok, true)

  assert.equal((await repository.upsertWeightRecord({
    localDate: '2026-08-11',
    measuredAt: new Date(2026, 7, 11, 9, 0).getTime(),
    value: '61',
    unit: 'kg'
  })).ok, true)
  await dayOneDefinition.onWeightDateChange.call(dayOne, { detail: { value: '2026-08-11' } })
  assert.equal(dayOne.data.weightUnit, 'kg')
  assert.equal(dayOne.data.preferredWeightUnit, 'jin')
  await dayOneDefinition.onWeightDateChange.call(dayOne, { detail: { value: '2026-08-10' } })
  assert.equal(dayOne.data.weightValue, '')
  assert.equal(dayOne.data.weightUnit, 'jin')
  assert.equal(dayOne.data.preferredWeightUnit, 'jin')

  currentNow = new Date(2026, 7, 13, 9, 0).getTime()
  const dayTwoDefinition = createWellnessRecordPageDefinition(acceptedOptions)
  const dayTwo = pageFor(dayTwoDefinition)
  dayTwo._type = 'weight'
  await dayTwoDefinition.loadRecord.call(dayTwo)
  assert.equal(dayTwo.data.weightValue, '')
  assert.equal(dayTwo.data.weightUnit, 'jin')

  const trend = await createWellnessTrendsController({ wellnessRepository: repository, now: () => currentNow }).load(7)
  assert.equal(trend.ok, true)
  assert.equal(trend.data.unit, 'jin')
  assert.equal(trend.data.weightDetails.find((entry) => entry.localDate === '2026-08-12').label, '120.0 斤')

  preferences = (await repository.getPreferences()).data
  assert.deepEqual(preferences.sleepReminder, externalReminderUpdate.sleepReminder)
  assert.deepEqual(preferences.weightReminder, externalReminderUpdate.weightReminder)
})
