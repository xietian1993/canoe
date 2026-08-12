const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { createWellnessTrendsController, createWellnessTrendsPageDefinition } = require('../../miniprogram/subpackages/wellness/pages/trends/trends')

const NOW = new Date(2026, 7, 12, 9, 0).getTime()

function successful(data) { return { ok: true, data } }

function sleep(localDate, minutes) {
  const wakeAt = new Date(`${localDate}T08:00:00`).getTime()
  return {
    schemaVersion: 1, sessionId: `slp_${localDate.replaceAll('-', '')}_record`, sleepAt: wakeAt - minutes * 60 * 1000,
    wakeAt, wakeDate: localDate, createdAt: wakeAt, updatedAt: wakeAt
  }
}

function weight(localDate, valueKg) {
  const measuredAt = new Date(`${localDate}T09:00:00`).getTime()
  return {
    schemaVersion: 1, recordId: `wgt_${localDate.replaceAll('-', '')}`, localDate, measuredAt, valueKg,
    inputUnit: 'kg', createdAt: measuredAt, updatedAt: measuredAt
  }
}

function fakeRepository(overrides = {}) {
  return {
    listSleepSessions: async () => successful([]),
    listWeightRecords: async () => successful([]),
    getPreferences: async () => successful({ preferredWeightUnit: 'kg' }),
    ...overrides
  }
}

function pageFor(definition) {
  return { data: JSON.parse(JSON.stringify(definition.data)), setData(patch) { Object.assign(this.data, patch) } }
}

test('trends controller returns seven complete text rows before canvas drawing data', async () => {
  const controller = createWellnessTrendsController({
    wellnessRepository: fakeRepository({
      listSleepSessions: async () => successful([sleep('2026-08-12', 450)]),
      listWeightRecords: async () => successful([weight('2026-08-12', 60)])
    }),
    now: () => NOW
  })
  const result = await controller.load(7)
  assert.equal(result.ok, true)
  assert.equal(result.data.sleepDetails.length, 7)
  assert.equal(result.data.weightDetails.length, 7)
  assert.deepEqual(result.data.sleepDetails.at(-1), {
    localDate: '2026-08-12', label: '7小时30分钟', segmentLabels: ['2026-08-12 00:30—2026-08-12 08:00']
  })
  assert.deepEqual(result.data.weightDetails.at(-1), { localDate: '2026-08-12', label: '60.0 kg' })
  assert.equal(result.data.sleepDetails[0].label, '未记录')
  assert.equal(result.data.weightDetails[0].label, '未记录')
})

test('trends page retains complete details and offers retry when canvas selection fails', async () => {
  const definition = createWellnessTrendsPageDefinition({
    getWellnessRepository: () => fakeRepository({ listWeightRecords: async () => successful([weight('2026-08-12', 60)]) }),
    now: () => NOW,
    selectCanvas: () => { throw new Error('canvas unavailable') }
  })
  const page = pageFor(definition)
  await definition.onLoad.call(page)

  assert.equal(page.data.viewState, 'ready')
  assert.equal(page.data.weightDetails.length, 7)
  assert.equal(page.data.chartNotice, '图形暂时没有显示，下面的记录明细仍可查看。')
  assert.equal(page.data.canRetryCharts, true)
})

test('trends page exposes accessible tabs, separate canvases, full details, and neutral sharing', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/trends/trends.wxml'), 'utf8')
  const style = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/trends/trends.wxss'), 'utf8')
  const definition = createWellnessTrendsPageDefinition({ now: () => NOW })

  assert.match(source, /<button[^>]*data-days="7"[^>]*bindtap="onWindowChange"/)
  assert.match(source, /<button[^>]*data-days="30"[^>]*bindtap="onWindowChange"/)
  assert.match(source, /<canvas[^>]*id="sleepTrendCanvas"/)
  assert.match(source, /<canvas[^>]*id="weightTrendCanvas"/)
  assert.match(source, /wx:for="\{\{sleepDetails\}\}"/)
  assert.match(source, /wx:for="\{\{weightDetails\}\}"/)
  assert.match(source, /bindtap="onRetryCharts"/)
  assert.match(style, /overflow-x:hidden/)
  assert.match(style, /@media\(max-width:500px\)/)
  assert.deepEqual(definition.onShareAppMessage.call({ data: { weightDetails: [{ localDate: '2026-08-12', label: '60.0 kg' }] } }), {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    path: '/pages/onboarding/onboarding',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})
