const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { createWellnessRecordController, createWellnessRecordPageDefinition } = require('../../miniprogram/subpackages/wellness/pages/record/record')
const { withFontSizePreference } = require('../../miniprogram/services/with-font-size-preference')

const NOW = new Date(2026, 7, 12, 9, 0).getTime()

function successful(data) {
  return { ok: true, data }
}

function fakeRepository(overrides = {}) {
  return {
    listSleepSessions: async () => successful([]),
    createSleepSession: async (input, options) => successful({ ...input, sessionId: options.sessionId }),
    deleteSleepSession: async () => successful(null),
    getWeightRecord: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '没有找到这天的体重记录。' } }),
    upsertWeightRecord: async (input) => successful({ ...input, recordId: 'wgt_20260812', valueKg: 60 }),
    ...overrides
  }
}

function pageFor(definition) {
  return {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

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
  assert.match(source, /wx:for="\{\{sleepSegments\}\}" wx:key="sessionId"/)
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
  definition.onAddSleepSegment.call(page)
  assert.equal(page.data.sleepSegments.length, 1)
  const first = definition.onSaveSleep.call(page)
  const second = definition.onSaveSleep.call(page)
  assert.equal(saveCalls, 1)
  resolveSave(successful({ sessionId: page.data.pendingSessionId }))
  await first

  const weight = pageFor(createWellnessRecordPageDefinition({ now: () => NOW }))
  definition.onUnitChange.call(weight, { currentTarget: { dataset: { unit: 'jin' } } })
  definition.onWeightInput.call(weight, { detail: { value: '120' } })
  assert.equal(weight.data.weightConvertedCopy, '约 60.0 kg')
})

test('record page defines wrap-safe action wiring and both branches of the 3×2 font/width contract', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxml'), 'utf8')
  const style = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxss'), 'utf8')
  const rootRule = style.match(/\.wellness-record\{([^}]*)\}/s)?.[1] || ''
  const narrowRule = style.slice(style.indexOf('@media(max-width:500px)'))

  assert.match(source, /^<view class="wellness-record \{\{fontSizeClass\}\}">/)
  assert.match(rootRule, /box-sizing:border-box/)
  assert.match(rootRule, /overflow-x:hidden/)
  assert.match(style, /\.wellness-record__units,\.wellness-record__actions\{[^}]*display:flex;flex-wrap:wrap/s)
  assert.match(style, /\.wellness-record__secondary,\.wellness-record__save,\.wellness-record__segment button\{[^}]*min-height:var\(--touch-target\)/s)
  assert.doesNotMatch(style, /\.wellness-record__(?:actions|secondary|save)[^}]*position:(?:absolute|fixed)/s)

  for (const level of ['standard', 'large', 'extra-large']) {
    const definition = withFontSizePreference(createWellnessRecordPageDefinition())
    const page = pageFor(definition)
    definition.onGlobalFontSizeChange.call(page, { detail: { level } })
    assert.equal(page.data.fontSizeClass, `font-size--${level}`)

    for (const width of [750, 500]) {
      if (width <= 500) {
        assert.match(narrowRule, /\.wellness-record__fields\{grid-template-columns:1fr\}/)
        assert.match(narrowRule, /\.wellness-record__segment button\{width:100%\}/)
      } else {
        assert.match(style, /\.wellness-record__fields\{[^}]*grid-template-columns:1fr 1fr/s)
      }
      assert.match(source, /class="ui-action-button wellness-record__save"/)
      assert.match(source, /class="ui-action-button wellness-record__secondary" bindtap="onOpenTrends"/)
      assert.match(source, /class="ui-action-button wellness-record__secondary" bindtap="onOpenReminders"/)
    }
  }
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
