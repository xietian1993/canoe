const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getWellnessRepository } = require('../../repositories/wellness-repository')
const { createWellnessConsentGuard } = require('../../services/wellness-consent-guard')
const {
  buildLocalDateWindow,
  buildSleepTrend,
  buildWeightTrend,
  buildSleepBarGeometry,
  buildWeightLineGeometry
} = require('../../domain/wellness-trend')

const CHART_FAILURE_NOTICE = '图形暂时没有显示，下面的记录明细仍可查看。'
const WINDOW_DAYS = new Set([7, 30])

function success(data) { return { ok: true, data } }

function failure(message) { return { ok: false, error: { code: 'REQUEST_FAILED', message } } }

function invoke(repository, method, message) {
  try {
    if (!repository || typeof repository[method] !== 'function') throw new Error('Repository unavailable')
    return Promise.resolve(repository[method]()).then((result) => (
      result && typeof result.ok === 'boolean' ? result : failure(message)
    )).catch(() => failure(message))
  } catch {
    return Promise.resolve(failure(message))
  }
}

function pad(value) { return String(value).padStart(2, '0') }

function localDateTime(timestamp) {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function sleepLabel(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${hours}小时${minutes}分钟`
}

function sleepDetail(entry) {
  if (entry.state === 'missing') return { localDate: entry.localDate, label: '未记录', segmentLabels: [] }
  return {
    localDate: entry.localDate,
    label: sleepLabel(entry.totalMinutes),
    segmentLabels: entry.segments
      .slice()
      .sort((left, right) => left.sleepAt - right.sleepAt)
      .map((segment) => `${localDateTime(segment.sleepAt)}—${localDateTime(segment.wakeAt)}`)
  }
}

function createWellnessTrendsController(options = {}) {
  const wellnessRepository = options.wellnessRepository
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(dayCount) {
      const days = WINDOW_DAYS.has(dayCount) ? dayCount : 7
      const [sleepResult, weightResult, preferencesResult] = await Promise.all([
        invoke(wellnessRepository, 'listSleepSessions', '暂时没能读取睡眠记录，请重新加载。'),
        invoke(wellnessRepository, 'listWeightRecords', '暂时没能读取体重记录，请重新加载。'),
        invoke(wellnessRepository, 'getPreferences', '暂时没能读取显示偏好，请重新加载。')
      ])
      if (!sleepResult.ok) return sleepResult
      if (!weightResult.ok) return weightResult
      if (!preferencesResult.ok) return preferencesResult
      const today = new Date(now())
      const dates = buildLocalDateWindow(`${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`, days)
      const unit = preferencesResult.data?.preferredWeightUnit === 'jin' ? 'jin' : 'kg'
      const sleepSeries = buildSleepTrend(sleepResult.data, dates)
      const weightSeries = buildWeightTrend(weightResult.data, dates, unit)
      return success({
        days,
        unit,
        sleepSeries,
        weightSeries,
        sleepDetails: sleepSeries.map(sleepDetail),
        weightDetails: weightSeries.map((entry) => ({ localDate: entry.localDate, label: entry.label }))
      })
    }
  }
}

function defaultSelectCanvas(canvasId) {
  return new Promise((resolve, reject) => {
    try {
      if (typeof wx === 'undefined' || typeof wx.createSelectorQuery !== 'function') throw new Error('Canvas unavailable')
      const query = wx.createSelectorQuery()
      query.select(`#${canvasId}`).fields({ node: true, size: true }, (result) => {
        result?.node ? resolve(result) : reject(new Error('Canvas unavailable'))
      }).exec()
    } catch (error) { reject(error) }
  })
}

function drawSleepChart(context, geometry) {
  context.clearRect(0, 0, geometry.width, geometry.height)
  context.fillStyle = '#8fa184'
  for (const bar of geometry.bars) context.fillRect(bar.x, bar.y, bar.width, bar.height)
}

function drawWeightChart(context, geometry) {
  context.clearRect(0, 0, geometry.width, geometry.height)
  context.strokeStyle = '#8879a4'
  context.lineWidth = 2
  for (const segment of geometry.lineSegments) {
    context.beginPath()
    context.moveTo(segment.from.x, segment.from.y)
    context.lineTo(segment.to.x, segment.to.y)
    context.stroke()
  }
  context.fillStyle = '#8879a4'
  for (const point of geometry.points) {
    context.beginPath()
    context.arc(point.x, point.y, 3, 0, Math.PI * 2)
    context.fill()
  }
}

function drawCanvas(result, draw, geometry) {
  const node = result.node
  const context = node?.getContext?.('2d')
  if (!context) throw new Error('Canvas unavailable')
  const width = Number(result.width) || 300
  const height = Number(result.height) || 160
  const ratio = Number(result.pixelRatio) || 1
  node.width = Math.round(width * ratio)
  node.height = Math.round(height * ratio)
  if (typeof context.scale === 'function') context.scale(ratio, ratio)
  draw(context, geometry(width, height))
}

function createWellnessTrendsPageDefinition(options = {}) {
  const getWellness = typeof options.getWellnessRepository === 'function' ? options.getWellnessRepository : getWellnessRepository
  const now = typeof options.now === 'function' ? options.now : Date.now
  const selectCanvas = typeof options.selectCanvas === 'function' ? options.selectCanvas : defaultSelectCanvas
  const requireConsent = createWellnessConsentGuard(options)

  function controller() { return createWellnessTrendsController({ wellnessRepository: getWellness(), now }) }

  const definition = {
    data: {
      viewState: 'loading',
      windowDays: 7,
      unit: 'kg',
      sleepDetails: [],
      weightDetails: [],
      chartNotice: '',
      canRetryCharts: false,
      inlineError: ''
    },
    onLoad() { return definition.loadTrends.call(this) },
    async loadTrends(dayCount = this.data.windowDays) {
      const days = WINDOW_DAYS.has(dayCount) ? dayCount : 7
      this.setData({ viewState: 'loading', inlineError: '', chartNotice: '', canRetryCharts: false })
      const consent = await requireConsent()
      if (!consent.ok) {
        this.setData({ viewState: 'redirecting', inlineError: '' })
        return consent
      }
      const result = await controller().load(days)
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return result
      }
      this._trendSeries = { sleep: result.data.sleepSeries, weight: result.data.weightSeries }
      this.setData({
        viewState: 'ready',
        windowDays: result.data.days,
        unit: result.data.unit,
        sleepDetails: result.data.sleepDetails,
        weightDetails: result.data.weightDetails
      })
      await definition.drawCharts.call(this)
      return result
    },
    async drawCharts() {
      try {
        const series = this._trendSeries
        if (!series) throw new Error('Trend data unavailable')
        const [sleepCanvas, weightCanvas] = await Promise.all([selectCanvas('sleepTrendCanvas'), selectCanvas('weightTrendCanvas')])
        drawCanvas(sleepCanvas, drawSleepChart, (width, height) => buildSleepBarGeometry(series.sleep, width, height))
        drawCanvas(weightCanvas, drawWeightChart, (width, height) => buildWeightLineGeometry(series.weight, width, height))
        this.setData({ chartNotice: '', canRetryCharts: false })
        return success(null)
      } catch {
        this.setData({ chartNotice: CHART_FAILURE_NOTICE, canRetryCharts: true })
        return failure(CHART_FAILURE_NOTICE)
      }
    },
    onRetry() { return definition.loadTrends.call(this, this.data.windowDays) },
    onRetryCharts() { return definition.drawCharts.call(this) },
    onWindowChange(event) {
      const days = Number(event?.currentTarget?.dataset?.days)
      return WINDOW_DAYS.has(days) ? definition.loadTrends.call(this, days) : undefined
    }
  }
  return withFontSizePreference(definition)
}

if (typeof Page === 'function') Page(createWellnessTrendsPageDefinition())

module.exports = {
  CHART_FAILURE_NOTICE,
  createWellnessTrendsController,
  createWellnessTrendsPageDefinition,
  sleepDetail,
  sleepLabel
}
