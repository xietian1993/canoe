const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getWellnessRepository } = require('../../repositories/wellness-repository')
const { getPetRepository } = require('../../../../repositories/pet-repository')
const {
  createSleepSession,
  sleepGrowthEventId,
  weightGrowthEventId
} = require('../../domain/wellness-record')
const { buildLocalDateWindow, buildWeightTrend } = require('../../domain/wellness-trend')
const { createWellnessConsentGuard } = require('../../services/wellness-consent-guard')
const {
  drawWeightTrendCanvas,
  selectWellnessCanvas
} = require('../../services/wellness-chart-canvas')

const RECORD_TYPES = new Set(['sleep', 'weight'])
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const WELLNESS_ERROR_MESSAGES = Object.freeze({
  INVALID_SLEEP_SESSION: '这段睡眠的时间无效，请重新选择。',
  INVALID_SLEEP_INTERVAL: '起床时间需要晚于入睡时间，请重新选择。',
  SLEEP_DURATION_TOO_LONG: '单段睡眠不能超过24小时，请重新选择。',
  SLEEP_WAKE_IN_FUTURE: '起床时间不能晚于现在，请重新选择。',
  SLEEP_OVERLAPS: '这段睡眠与已有记录重叠，请调整入睡或起床时间后再保存。',
  SLEEP_WAKE_DATE_CHANGE_NOT_ALLOWED: '已保存的睡眠不能改到另一个起床日期；如需改日期，请删除后按新日期新增。',
  INVALID_TIMESTAMP: '日期或时间无效，请重新选择。',
  INVALID_SESSION_ID: '这段睡眠暂时无法保存，请再试一次。',
  INVALID_WEIGHT_RECORD: '体重记录无效，请重新填写。',
  INVALID_WEIGHT_VALUE: '请输入有效的体重数值。',
  WEIGHT_OUT_OF_RANGE: '体重需要在 1–500 kg 范围内，请重新填写。',
  INVALID_WEIGHT_UNIT: '请选择 kg 或斤后再保存。',
  INVALID_LOCAL_DATE: '请选择有效的测量日期。',
  WEIGHT_DATE_IN_FUTURE: '测量日期不能晚于今天，请重新选择。',
  INVALID_RECORD_ID: '这条体重记录暂时无法保存，请再试一次。',
  STORAGE_READ_FAILED: '暂时没能读取本机健康记录，请重新加载。',
  STORAGE_WRITE_FAILED: '本机健康记录没有保存成功，请再试一次。',
  OPERATION_CONFLICT: '这段睡眠与之前保存的内容不一致，请重新打开后再试。',
  RUNTIME_UNAVAILABLE: '当前环境暂时不能读取本机健康记录。',
  NOT_FOUND: '没有找到这条记录，请重新加载。'
})

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return {
    ok: false,
    error: message === undefined
      ? { code: 'REQUEST_FAILED', message: code }
      : { code, message }
  }
}

function messageForWellnessError(code, fallback) {
  return WELLNESS_ERROR_MESSAGES[code] || fallback
}

function normalizeResult(result, fallback) {
  if (!result || typeof result.ok !== 'boolean') return failure(fallback)
  if (result.ok) return result
  const error = result.error && typeof result.error === 'object' ? result.error : {}
  const code = typeof error.code === 'string' ? error.code : 'REQUEST_FAILED'
  return {
    ...result,
    error: {
      ...error,
      code,
      message: messageForWellnessError(code, fallback)
    }
  }
}

function invoke(repository, method, args, message) {
  try {
    if (!repository || typeof repository[method] !== 'function') throw new Error('Repository unavailable')
    return Promise.resolve(repository[method](...args)).then((result) => normalizeResult(result, message)).catch(() => failure(message))
  } catch {
    return Promise.resolve(failure(message))
  }
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function localDateTime(timestamp) {
  const date = new Date(timestamp)
  return {
    localDate: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    localTime: `${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
}

function localTimestamp(date, time) {
  if (!DATE_PATTERN.test(date) || !TIME_PATTERN.test(time)) return null
  const timestamp = new Date(`${date}T${time}:00`).getTime()
  const presentation = localDateTime(timestamp)
  return Number.isSafeInteger(timestamp) && presentation.localDate === date && presentation.localTime === time ? timestamp : null
}

function formatDateTime(timestamp) {
  const value = localDateTime(timestamp)
  return `${value.localDate} ${value.localTime}`
}

function sessionPresentation(session) {
  return {
    ...session,
    sleepLabel: formatDateTime(session.sleepAt),
    wakeLabel: formatDateTime(session.wakeAt)
  }
}

function sleepTotalLabel(sessions) {
  const totalMinutes = sessions.reduce((total, session) => (
    total + Math.round((session.wakeAt - session.sleepAt) / 60000)
  ), 0)
  return `${Math.floor(totalMinutes / 60)}小时${totalMinutes % 60}分钟`
}

function sleepInputFromPage(page) {
  return {
    sleepAt: localTimestamp(page.data.sleepDate, page.data.sleepTime),
    wakeAt: localTimestamp(page.data.wakeDate, page.data.wakeTime)
  }
}

function convertedWeightCopy(value, unit) {
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(String(value || ''))) return ''
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return ''
  return unit === 'jin' ? `约 ${(numeric / 2).toFixed(1)} kg` : `约 ${(numeric * 2).toFixed(1)} 斤`
}

function generatedSessionId(now) {
  return `slp_${now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

function normalizeType(type) {
  return RECORD_TYPES.has(type) ? type : 'sleep'
}

function createInlineWeightTrendController(options = {}) {
  const wellnessRepository = options.wellnessRepository

  return {
    async load({ endDate, unit } = {}) {
      let records
      try {
        if (!wellnessRepository || typeof wellnessRepository.listWeightRecords !== 'function') {
          return failure('暂时没能读取体重记录，请重新加载。')
        }
        records = await wellnessRepository.listWeightRecords()
      } catch {
        return failure('暂时没能读取体重记录，请重新加载。')
      }
      if (!records || typeof records.ok !== 'boolean') return failure('暂时没能读取体重记录，请重新加载。')
      if (!records.ok) return records

      const dates = buildLocalDateWindow(endDate, 7)
      const displayUnit = unit === 'jin' ? 'jin' : 'kg'
      const series = buildWeightTrend(records.data, dates, displayUnit)
      return success({
        endDate,
        unit: displayUnit,
        series,
        details: series.map((entry) => ({ localDate: entry.localDate, label: entry.label })),
        isEmpty: series.every((entry) => entry.state === 'missing')
      })
    }
  }
}

function createWellnessRecordController(options = {}) {
  const wellnessRepository = options.wellnessRepository
  const petRepository = options.petRepository
  const now = typeof options.now === 'function' ? options.now : Date.now

  async function registerGrowth(eventId) {
    const registration = await invoke(petRepository, 'registerPetRecord', [eventId], '宠物成长暂时没有保存，下次会自动补齐。')
    return !registration.ok
  }

  return {
    async load({ type } = {}) {
      const current = localDateTime(now())
      const repair = await invoke(petRepository, 'syncPetProgress', [[]], '宠物成长暂时没有补齐。')
      const sleepResult = type === 'weight' ? success([]) : await invoke(wellnessRepository, 'listSleepSessions', [], '暂时没能读取睡眠记录，请重新加载。')
      if (!sleepResult.ok) return sleepResult
      const weightResult = type === 'sleep'
        ? { ok: false, error: { code: 'NOT_FOUND' } }
        : await invoke(wellnessRepository, 'getWeightRecord', [current.localDate], '暂时没能读取今天的体重，请重新加载。')
      if (!weightResult.ok && weightResult.error?.code !== 'NOT_FOUND') return weightResult
      const preferencesResult = type === 'sleep'
        ? success({ preferredWeightUnit: 'kg' })
        : await invoke(wellnessRepository, 'getPreferences', [], '暂时没能读取体重单位偏好，请重新加载。')
      if (!preferencesResult.ok) return preferencesResult
      return success({
        type: normalizeType(type),
        selectedDate: current.localDate,
        selectedTime: current.localTime,
        sleepSessions: sleepResult.data,
        sleepSegments: sleepResult.data.filter((session) => session.wakeDate === current.localDate).map(sessionPresentation),
        weightRecord: weightResult.ok ? weightResult.data : null,
        preferredWeightUnit: preferencesResult.data?.preferredWeightUnit === 'jin' ? 'jin' : 'kg',
        growthPending: !repair.ok
      })
    },

    async saveSleep({ sleepDate, sleepTime, wakeDate, wakeTime }, sessionId) {
      const sleepAt = localTimestamp(sleepDate, sleepTime)
      const wakeAt = localTimestamp(wakeDate, wakeTime)
      if (sleepAt === null || wakeAt === null) return failure('请通过日期和时间选择器补全这段睡眠。')
      const result = await invoke(wellnessRepository, 'createSleepSession', [{ sleepAt, wakeAt }, { sessionId }], '这段睡眠暂时没有保存，请再试一次。')
      if (!result.ok) return result
      const growthPending = await registerGrowth(sleepGrowthEventId(result.data.wakeDate))
      return { ...result, growthPending }
    },

    async updateSleep({ sleepDate, sleepTime, wakeDate, wakeTime, authoritativeWakeDate }, sessionId) {
      const existing = await invoke(wellnessRepository, 'getSleepSession', [sessionId], '没有找到这段睡眠记录，请重新加载。')
      if (!existing.ok) return existing
      const requestedWakeDate = authoritativeWakeDate || wakeDate
      const existingLocalWakeDate = localDateTime(existing.data.wakeAt).localDate
      if (requestedWakeDate !== existing.data.wakeDate || wakeDate !== existingLocalWakeDate) {
        return normalizeResult({ ok: false, error: { code: 'SLEEP_WAKE_DATE_CHANGE_NOT_ALLOWED' } }, '')
      }
      const sleepAt = localTimestamp(sleepDate, sleepTime)
      const wakeAt = localTimestamp(wakeDate, wakeTime)
      if (sleepAt === null || wakeAt === null) return failure('请通过日期和时间选择器补全这段睡眠。')
      const result = await invoke(wellnessRepository, 'updateSleepSession', [sessionId, { sleepAt, wakeAt }], '这段睡眠暂时没有更新，请再试一次。')
      if (!result.ok) return result
      const growthPending = await registerGrowth(sleepGrowthEventId(existing.data.wakeDate))
      return { ...result, growthPending }
    },

    async listSleepSessions() {
      return invoke(wellnessRepository, 'listSleepSessions', [], '暂时没能读取睡眠记录，请重新加载。')
    },

    async saveWeight({ localDate, value, unit }) {
      const measuredAt = localTimestamp(localDate, localDateTime(now()).localTime)
      if (measuredAt === null) return failure('请通过日期选择器选择测量日期。')
      const result = await invoke(wellnessRepository, 'upsertWeightRecord', [{ localDate, measuredAt, value, unit }], '体重暂时没有保存，请再试一次。')
      if (!result.ok) return result
      const growthPending = await registerGrowth(weightGrowthEventId(result.data.localDate))
      return { ...result, growthPending }
    },

    async deleteSleepSegment(sessionId) {
      return invoke(wellnessRepository, 'deleteSleepSession', [sessionId], '这段睡眠暂时没有删除，请再试一次。')
    }
  }
}

function callWx(method, options) {
  try {
    if (typeof wx !== 'undefined' && typeof wx[method] === 'function') {
      wx[method](options)
      return true
    }
  } catch {}
  return false
}

function createWellnessRecordPageDefinition(options = {}) {
  const getWellness = typeof options.getWellnessRepository === 'function' ? options.getWellnessRepository : getWellnessRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const now = typeof options.now === 'function' ? options.now : Date.now
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (navigation) => callWx('navigateTo', navigation)
  const selectCanvas = typeof options.selectWellnessCanvas === 'function' ? options.selectWellnessCanvas : selectWellnessCanvas
  const drawWeightCanvas = typeof options.drawWeightTrendCanvas === 'function' ? options.drawWeightTrendCanvas : drawWeightTrendCanvas
  const initial = localDateTime(now())
  const requireConsent = createWellnessConsentGuard(options)

  function controller() {
    return createWellnessRecordController({ wellnessRepository: getWellness(), petRepository: getPet(), now })
  }

  function inlineWeightTrendController() {
    return createInlineWeightTrendController({ wellnessRepository: getWellness() })
  }

  function refreshSleepView(page, wakeDate = page.data.wakeDate) {
    const persisted = (page._allSleepSessions || [])
      .filter((session) => session.wakeDate === wakeDate)
      .sort((left, right) => left.sleepAt - right.sleepAt)
    const pending = (page._pendingSleepSessions || [])
      .filter((session) => session.wakeDate === wakeDate)
      .sort((left, right) => left.sleepAt - right.sleepAt)
    const persistedPresentation = persisted.map(sessionPresentation)
    const pendingPresentation = pending.map(sessionPresentation)
    page.setData({
      persistedSleepSegments: persistedPresentation,
      pendingSleepSegments: pendingPresentation,
      sleepSegments: persistedPresentation.concat(pendingPresentation),
      pendingSessionId: pendingPresentation[0]?.sessionId || '',
      savedSleepTotalLabel: sleepTotalLabel(persisted)
    })
  }

  function validateSleepDraft(page, sessionId) {
    const input = sleepInputFromPage(page)
    if (input.sleepAt === null || input.wakeAt === null) {
      return failure('请通过日期和时间选择器补全这段睡眠。')
    }
    return normalizeResult(createSleepSession(input, {
      sessionId,
      now,
      existingSessions: (page._allSleepSessions || [])
        .concat(page._pendingSleepSessions || [])
        .filter((session) => session.sessionId !== page.data.editingSessionId)
    }), '这段睡眠的时间无效，请重新选择。')
  }

  const definition = {
    data: {
      viewState: 'loading',
      type: 'sleep',
      today: initial.localDate,
      selectedDate: initial.localDate,
      selectedTime: initial.localTime,
      sleepDate: initial.localDate,
      sleepTime: initial.localTime,
      wakeDate: initial.localDate,
      wakeTime: initial.localTime,
      sleepSegments: [],
      persistedSleepSegments: [],
      pendingSleepSegments: [],
      pendingSessionId: '',
      editingSessionId: '',
      savedSleepTotalLabel: '0小时0分钟',
      weightValue: '',
      weightUnit: 'kg',
      preferredWeightUnit: 'kg',
      weightConvertedCopy: '',
      weightSaveLabel: '保存今天的体重',
      weightTrendState: 'idle',
      weightTrendEndDate: initial.localDate,
      weightTrendUnit: 'kg',
      weightTrendDetails: [],
      weightTrendNotice: '',
      canRetryWeightTrend: false,
      highlightedWeightDate: '',
      isSaving: false,
      inlineError: '',
      growthPending: false
    },

    onLoad(query = {}) {
      this._type = normalizeType(query.type)
      this.setData({ type: this._type })
      if (typeof this.loadRecord === 'function') return this.loadRecord()
      return undefined
    },

    async loadRecord() {
      this.setData({ viewState: 'loading', inlineError: '' })
      const consent = await requireConsent()
      if (!consent.ok) {
        this.setData({ viewState: 'redirecting', inlineError: '' })
        return consent
      }
      const result = await controller().load({ type: this._type || this.data.type })
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return result
      }
      const weight = result.data.weightRecord
      this._allSleepSessions = Array.isArray(result.data.sleepSessions) ? result.data.sleepSessions.slice() : []
      this._pendingSleepSessions = Array.isArray(this._pendingSleepSessions) ? this._pendingSleepSessions : []
      this.setData({
        viewState: 'ready',
        today: result.data.selectedDate,
        selectedDate: result.data.selectedDate,
        selectedTime: result.data.selectedTime,
        sleepDate: result.data.selectedDate,
        sleepTime: result.data.selectedTime,
        wakeDate: result.data.selectedDate,
        wakeTime: result.data.selectedTime,
        editingSessionId: '',
        weightValue: weight ? String(weight.inputUnit === 'jin' ? weight.valueKg * 2 : weight.valueKg) : '',
        weightUnit: weight?.inputUnit || result.data.preferredWeightUnit,
        preferredWeightUnit: result.data.preferredWeightUnit,
        weightConvertedCopy: weight ? convertedWeightCopy(weight.inputUnit === 'jin' ? weight.valueKg * 2 : weight.valueKg, weight.inputUnit) : '',
        weightSaveLabel: weight ? '更新今天的体重' : '保存今天的体重',
        growthPending: result.data.growthPending
      })
      refreshSleepView(this, result.data.selectedDate)
      if (result.data.type === 'weight') await definition.refreshInlineWeightTrend.call(this)
      return result
    },

    onRetry() { return this.loadRecord() },
    async refreshInlineWeightTrend({ highlightedDate = '' } = {}) {
      const requestId = (this._weightTrendRequestId || 0) + 1
      this._weightTrendRequestId = requestId
      this.setData({ weightTrendState: 'loading' })
      const result = await inlineWeightTrendController().load({
        endDate: this.data.selectedDate,
        unit: this.data.weightUnit
      })
      if (requestId !== this._weightTrendRequestId) return { ok: true, data: null, stale: true }
      if (!result.ok) {
        this.setData({
          weightTrendState: 'error',
          weightTrendNotice: result.error.message,
          canRetryWeightTrend: true
        })
        return result
      }

      this._inlineWeightTrendSeries = result.data.series
      this.setData({
        weightTrendState: result.data.isEmpty ? 'empty' : 'ready',
        weightTrendEndDate: result.data.endDate,
        weightTrendUnit: result.data.unit,
        weightTrendDetails: result.data.details,
        highlightedWeightDate: highlightedDate
      })
      if (requestId !== this._weightTrendRequestId) return { ok: true, data: null, stale: true }
      if (result.data.isEmpty) {
        this.setData({ weightTrendNotice: '', canRetryWeightTrend: false })
        return result
      }
      const drawn = await definition.drawInlineWeightTrend.call(this, {
        requestId,
        series: result.data.series,
        highlightedDate
      })
      if (drawn.stale) return drawn
      return drawn.ok ? result : drawn
    },
    async drawInlineWeightTrend({
      requestId = this._weightTrendRequestId,
      series = this._inlineWeightTrendSeries,
      highlightedDate = this.data.highlightedWeightDate
    } = {}) {
      try {
        const canvas = await selectCanvas('inlineWeightTrendCanvas')
        if (requestId !== this._weightTrendRequestId) return { ok: true, data: null, stale: true }
        drawWeightCanvas(canvas, series, { highlightedDate })
        this.setData({ weightTrendNotice: '', canRetryWeightTrend: false })
        return success(null)
      } catch {
        if (requestId !== this._weightTrendRequestId) return { ok: true, data: null, stale: true }
        const message = '图形暂时没有显示，下面的记录明细仍可查看。'
        this.setData({ weightTrendNotice: message, canRetryWeightTrend: true })
        return failure('CHART_UNAVAILABLE', message)
      }
    },
    onRetryWeightTrend() {
      return definition.refreshInlineWeightTrend.call(this, {
        highlightedDate: this.data.highlightedWeightDate
      })
    },
    onSleepDateChange(event) { const value = event?.detail?.value; if (DATE_PATTERN.test(value)) this.setData({ sleepDate: value, inlineError: '' }) },
    onSleepTimeChange(event) { const value = event?.detail?.value; if (TIME_PATTERN.test(value)) this.setData({ sleepTime: value, inlineError: '' }) },
    async onWakeDateChange(event) {
      const value = event?.detail?.value
      if (!DATE_PATTERN.test(value) || value > this.data.today) return
      if (this.data.editingSessionId && value !== this._editingLocalWakeDate) {
        const result = normalizeResult({ ok: false, error: { code: 'SLEEP_WAKE_DATE_CHANGE_NOT_ALLOWED' } }, '')
        this.setData({ inlineError: result.error.message })
        return result
      }
      if (this.data.editingSessionId) return success(null)
      this.setData({ wakeDate: value, editingSessionId: '', inlineError: '' })
      const consent = await requireConsent()
      if (!consent.ok) return consent
      const result = await controller().listSleepSessions()
      if (!result.ok) {
        this.setData({ inlineError: result.error.message })
        return result
      }
      this._allSleepSessions = result.data.slice()
      refreshSleepView(this, value)
      return result
    },
    onWakeTimeChange(event) { const value = event?.detail?.value; if (TIME_PATTERN.test(value)) this.setData({ wakeTime: value, inlineError: '' }) },
    async onWeightDateChange(event) {
      const value = event?.detail?.value
      if (!DATE_PATTERN.test(value) || value > this.data.today) return
      const consent = await requireConsent()
      if (!consent.ok) return consent
      const result = await invoke(getWellness(), 'getWeightRecord', [value], '暂时没能读取这天的体重，请重新加载。')
      if (!result.ok && result.error?.code !== 'NOT_FOUND') {
        this.setData({ inlineError: result.error.message })
        return
      }
      const record = result.ok ? result.data : null
      const weightValue = record ? String(record.inputUnit === 'jin' ? record.valueKg * 2 : record.valueKg) : ''
      const weightUnit = record?.inputUnit || this.data.preferredWeightUnit
      this.setData({
        selectedDate: value,
        weightValue,
        weightUnit,
        weightConvertedCopy: record ? convertedWeightCopy(weightValue, weightUnit) : '',
        weightSaveLabel: record ? '更新今天的体重' : '保存今天的体重',
        inlineError: ''
      })
      await definition.refreshInlineWeightTrend.call(this)
      return result
    },
    onWeightInput(event) {
      const weightValue = event?.detail?.value || ''
      this.setData({ weightValue, weightConvertedCopy: convertedWeightCopy(weightValue, this.data.weightUnit), inlineError: '' })
    },
    async onUnitChange(event) {
      const weightUnit = event?.currentTarget?.dataset?.unit
      if (weightUnit !== 'kg' && weightUnit !== 'jin') return
      const consent = await requireConsent()
      if (!consent.ok) return consent
      const result = await invoke(getWellness(), 'updatePreferredWeightUnit', [weightUnit], '体重单位偏好没有保存成功，请再试一次。')
      this.setData({
        weightUnit,
        preferredWeightUnit: result.ok ? weightUnit : this.data.preferredWeightUnit,
        weightConvertedCopy: convertedWeightCopy(this.data.weightValue, weightUnit),
        inlineError: result.ok ? '' : result.error.message
      })
      const trend = await definition.refreshInlineWeightTrend.call(this)
      return { ...result, trendPending: !trend.ok }
    },
    onAddSleepSegment() {
      const sessionId = generatedSessionId(now)
      const result = validateSleepDraft(this, sessionId)
      if (!result.ok) {
        this.setData({ inlineError: result.error.message })
        return result
      }
      this._pendingSleepSessions = (this._pendingSleepSessions || []).concat(result.data)
      this.setData({ editingSessionId: '', inlineError: '' })
      refreshSleepView(this, this.data.wakeDate)
      return result
    },
    onEditSleepSegment(event) {
      const sessionId = event?.currentTarget?.dataset?.sessionId
      const session = (this._allSleepSessions || []).find((entry) => entry.sessionId === sessionId)
      if (!session) return failure('没有找到这段睡眠记录。')
      const sleep = localDateTime(session.sleepAt)
      const wake = localDateTime(session.wakeAt)
      this.setData({
        editingSessionId: sessionId,
        sleepDate: sleep.localDate,
        sleepTime: sleep.localTime,
        wakeDate: wake.localDate,
        wakeTime: wake.localTime,
        inlineError: ''
      })
      this._editingLocalWakeDate = wake.localDate
      this._editingStoredWakeDate = session.wakeDate
      refreshSleepView(this, session.wakeDate)
      return success(sessionPresentation(session))
    },
    onSaveSleep() {
      if (this._savePromise) return this._savePromise
      const operation = (async () => {
        const consent = await requireConsent()
        if (!consent.ok) return consent
        this.setData({ isSaving: true, inlineError: '' })
        const input = {
          sleepDate: this.data.sleepDate,
          sleepTime: this.data.sleepTime,
          wakeDate: this.data.wakeDate,
          wakeTime: this.data.wakeTime,
          authoritativeWakeDate: this._editingStoredWakeDate
        }

        if (this.data.editingSessionId) {
          const sessionId = this.data.editingSessionId
          const validated = validateSleepDraft(this, sessionId)
          if (!validated.ok) {
            this.setData({ isSaving: false, inlineError: validated.error.message })
            return validated
          }
          const result = await controller().updateSleep(input, sessionId)
          if (!result.ok) {
            this.setData({ isSaving: false, inlineError: result.error.message })
            return result
          }
          this._allSleepSessions = (this._allSleepSessions || []).map((session) => (
            session.sessionId === sessionId ? result.data : session
          ))
          this.setData({
            isSaving: false,
            editingSessionId: '',
            growthPending: result.growthPending,
            inlineError: result.growthPending ? '睡眠已保存，宠物成长稍后会自动补齐。' : ''
          })
          this._editingLocalWakeDate = ''
          this._editingStoredWakeDate = ''
          refreshSleepView(this, result.data.wakeDate)
          return result
        }

        let drafts = (this._pendingSleepSessions || []).filter((session) => session.wakeDate === this.data.wakeDate)
        if (drafts.length === 0) {
          const sessionId = generatedSessionId(now)
          const added = validateSleepDraft(this, sessionId)
          if (!added?.ok) {
            this.setData({ isSaving: false, inlineError: added.error.message })
            return added
          }
          this._pendingSleepSessions = (this._pendingSleepSessions || []).concat(added.data)
          refreshSleepView(this, this.data.wakeDate)
          drafts = [added.data]
        }

        let lastResult = success(null)
        let growthPending = false
        for (const draft of drafts) {
          const result = await controller().saveSleep({
            sleepDate: localDateTime(draft.sleepAt).localDate,
            sleepTime: localDateTime(draft.sleepAt).localTime,
            wakeDate: localDateTime(draft.wakeAt).localDate,
            wakeTime: localDateTime(draft.wakeAt).localTime
          }, draft.sessionId)
          if (!result.ok) {
            this.setData({ isSaving: false, inlineError: result.error.message })
            refreshSleepView(this, this.data.wakeDate)
            return result
          }
          const persisted = { ...draft, ...result.data, sessionId: draft.sessionId }
          this._pendingSleepSessions = this._pendingSleepSessions.filter((session) => session.sessionId !== draft.sessionId)
          this._allSleepSessions = this._allSleepSessions
            .filter((session) => session.sessionId !== draft.sessionId)
            .concat(persisted)
          growthPending = growthPending || Boolean(result.growthPending)
          lastResult = { ...result, data: persisted }
        }
        this.setData({
          isSaving: false,
          growthPending,
          inlineError: growthPending ? '睡眠已保存，宠物成长稍后会自动补齐。' : ''
        })
        refreshSleepView(this, this.data.wakeDate)
        return lastResult
      })()
      this._savePromise = operation
      return operation.finally(() => { this._savePromise = null })
    },
    onSaveWeight() {
      if (this._savePromise) return this._savePromise
      const operation = (async () => {
        const consent = await requireConsent()
        if (!consent.ok) return consent
        this.setData({ isSaving: true, inlineError: '' })
        const result = await controller().saveWeight({ localDate: this.data.selectedDate, value: this.data.weightValue, unit: this.data.weightUnit })
        if (!result.ok) {
          this.setData({ isSaving: false, inlineError: result.error.message })
          return result
        }
        const preference = await invoke(getWellness(), 'updatePreferredWeightUnit', [this.data.weightUnit], '体重已保存，但单位偏好没有保存成功。')
        const trend = await definition.refreshInlineWeightTrend.call(this, {
          highlightedDate: this.data.selectedDate
        })
        const trendPending = !trend.ok || trend.stale === true
        const notices = [
          result.growthPending ? '体重已保存，宠物成长稍后会自动补齐。' : '',
          preference.ok ? '' : preference.error.message,
          trendPending ? '体重已保存，趋势暂时没有刷新，请稍后重试。' : ''
        ].filter(Boolean)
        this.setData({
          isSaving: false,
          weightSaveLabel: '更新今天的体重',
          preferredWeightUnit: preference.ok ? this.data.weightUnit : this.data.preferredWeightUnit,
          growthPending: result.growthPending,
          inlineError: notices.join(' ')
        })
        return { ...result, preferencePending: !preference.ok, trendPending }
      })()
      this._savePromise = operation
      return operation.finally(() => { this._savePromise = null })
    },
    async onDeleteSleepSegment(event) {
      const sessionId = event?.currentTarget?.dataset?.sessionId
      if ((this._pendingSleepSessions || []).some((session) => session.sessionId === sessionId)) {
        this._pendingSleepSessions = this._pendingSleepSessions.filter((session) => session.sessionId !== sessionId)
        refreshSleepView(this, this.data.wakeDate)
        this.setData({ inlineError: '' })
        return success(null)
      }
      const consent = await requireConsent()
      if (!consent.ok) return consent
      const result = await controller().deleteSleepSegment(sessionId)
      if (result.ok) {
        this._allSleepSessions = (this._allSleepSessions || []).filter((item) => item.sessionId !== sessionId)
        refreshSleepView(this, this.data.wakeDate)
        this.setData({ inlineError: '' })
      }
      else this.setData({ inlineError: result.error.message })
      return result
    },
    onOpenTrends() { navigateTo({ url: `/subpackages/wellness/pages/trends/trends?type=${this.data.type}` }) },
    onOpenReminders() { navigateTo({ url: `/subpackages/wellness/pages/reminders/reminders?type=${this.data.type}` }) }
  }

  return definition
}

if (typeof Page === 'function') Page(withFontSizePreference(createWellnessRecordPageDefinition()))

module.exports = {
  createInlineWeightTrendController,
  createWellnessRecordController,
  createWellnessRecordPageDefinition,
  convertedWeightCopy,
  localDateTime
}
