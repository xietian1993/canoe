const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createWellnessTrendsController,
  createWellnessTrendsPageDefinition: createTrendsPageDefinition
} = require('../../miniprogram/subpackages/wellness/pages/trends/trends')

const NOW = new Date(2026, 7, 12, 9, 0).getTime()

function createWellnessTrendsPageDefinition(options = {}) {
  return createTrendsPageDefinition({
    getJourneyRepository: () => ({
      getProfile: async () => successful({ consent: { accepted: true, version: 'v1', updatedAt: NOW } })
    }),
    ...options
  })
}

function successful(data) { return { ok: true, data } }

function persistFontSize(definition, page, level) {
  const previousWx = global.wx
  global.wx = { getStorageSync: () => 'standard', setStorageSync() {} }
  try {
    return definition.onGlobalFontSizeChange.call(page, { detail: { level } })
  } finally {
    if (previousWx === undefined) delete global.wx
    else global.wx = previousWx
  }
}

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

test('trend page defines text fallback, action wiring, and both branches of the 3×2 font/width contract', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/trends/trends.wxml'), 'utf8')
  const style = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/trends/trends.wxss'), 'utf8')
  const rootRule = style.match(/\.wellness-trends\{([^}]*)\}/s)?.[1] || ''
  const narrowRule = style.slice(style.indexOf('@media(max-width:500px)'))

  assert.match(source, /^<view class="wellness-trends \{\{fontSizeClass\}\}">/)
  assert.match(rootRule, /box-sizing:border-box/)
  assert.match(rootRule, /overflow-x:hidden/)
  assert.match(style, /\.wellness-trends__tabs\{[^}]*display:flex;flex-wrap:wrap/s)
  assert.match(style, /\.wellness-trends__button\{[^}]*min-height:var\(--touch-target\)/s)
  assert.doesNotMatch(style, /\.wellness-trends__(?:tabs|button|notice)[^}]*position:(?:absolute|fixed)/s)

  for (const level of ['standard', 'large', 'extra-large']) {
    for (const width of [750, 500]) {
      const definition = createWellnessTrendsPageDefinition({
        getWellnessRepository: () => fakeRepository({
          listSleepSessions: async () => successful([sleep('2026-08-12', 450)]),
          listWeightRecords: async () => successful([weight('2026-08-12', 60)])
        }),
        now: () => NOW,
        selectCanvas: () => { throw new Error('canvas unavailable') }
      })
      const page = pageFor(definition)
      await definition.onLoad.call(page)
      persistFontSize(definition, page, level)

      assert.equal(page.data.fontSizeClass, `font-size--${level}`)
      assert.equal(page.data.sleepDetails.length, 7)
      assert.equal(page.data.weightDetails.length, 7)
      assert.equal(page.data.chartNotice, '图形暂时没有显示，下面的记录明细仍可查看。')
      assert.equal(page.data.canRetryCharts, true)
      assert.match(source, /wx:if="\{\{canRetryCharts\}\}" class="ui-action-button wellness-trends__button" bindtap="onRetryCharts"/)
      if (width <= 500) {
        assert.match(narrowRule, /\.wellness-trends__date\{flex-basis:100%\}/)
        assert.match(narrowRule, /\.wellness-trends__canvas\{height:280rpx\}/)
      } else {
        assert.match(style, /\.wellness-trends__date\{flex:0 1 190rpx/)
        assert.match(style, /\.wellness-trends__canvas\{[^}]*width:100%;height:320rpx/s)
      }
    }
  }
})
