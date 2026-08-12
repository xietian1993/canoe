const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getWellnessRepository } = require('../../repositories/wellness-repository')
const { getPetRepository } = require('../../../../repositories/pet-repository')
const { sleepGrowthEventId, weightGrowthEventId } = require('../../domain/wellness-record')

const RECORD_TYPES = new Set(['sleep', 'weight'])
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const WELLNESS_ERROR_MESSAGES = Object.freeze({
  INVALID_SLEEP_SESSION: '这段睡眠的时间无效，请重新选择。',
  INVALID_SLEEP_INTERVAL: '起床时间需要晚于入睡时间，请重新选择。',
  SLEEP_DURATION_TOO_LONG: '单段睡眠不能超过24小时，请重新选择。',
  SLEEP_WAKE_IN_FUTURE: '起床时间不能晚于现在，请重新选择。',
  SLEEP_OVERLAPS: '这段睡眠与已有记录重叠，请调整入睡或起床时间后再保存。',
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

function failure(message) {
  return { ok: false, error: { code: 'REQUEST_FAILED', message } }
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
      return success({
        type: normalizeType(type),
        selectedDate: current.localDate,
        selectedTime: current.localTime,
        sleepSegments: sleepResult.data.map(sessionPresentation),
        weightRecord: weightResult.ok ? weightResult.data : null,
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
  const initial = localDateTime(now())

  function controller() {
    return createWellnessRecordController({ wellnessRepository: getWellness(), petRepository: getPet(), now })
  }

  return {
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
      pendingSessionId: '',
      weightValue: '',
      weightUnit: 'kg',
      weightConvertedCopy: '',
      weightSaveLabel: '保存今天的体重',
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
      const result = await controller().load({ type: this._type || this.data.type })
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return result
      }
      const weight = result.data.weightRecord
      this.setData({
        viewState: 'ready',
        today: result.data.selectedDate,
        selectedDate: result.data.selectedDate,
        selectedTime: result.data.selectedTime,
        sleepDate: result.data.selectedDate,
        sleepTime: result.data.selectedTime,
        wakeDate: result.data.selectedDate,
        wakeTime: result.data.selectedTime,
        sleepSegments: result.data.sleepSegments,
        weightValue: weight ? String(weight.inputUnit === 'jin' ? weight.valueKg * 2 : weight.valueKg) : '',
        weightUnit: weight?.inputUnit || 'kg',
        weightConvertedCopy: weight ? convertedWeightCopy(weight.inputUnit === 'jin' ? weight.valueKg * 2 : weight.valueKg, weight.inputUnit) : '',
        weightSaveLabel: weight ? '更新今天的体重' : '保存今天的体重',
        growthPending: result.data.growthPending
      })
      return result
    },

    onRetry() { return this.loadRecord() },
    onSleepDateChange(event) { const value = event?.detail?.value; if (DATE_PATTERN.test(value)) this.setData({ sleepDate: value, inlineError: '' }) },
    onSleepTimeChange(event) { const value = event?.detail?.value; if (TIME_PATTERN.test(value)) this.setData({ sleepTime: value, inlineError: '' }) },
    onWakeDateChange(event) { const value = event?.detail?.value; if (DATE_PATTERN.test(value)) this.setData({ wakeDate: value, inlineError: '' }) },
    onWakeTimeChange(event) { const value = event?.detail?.value; if (TIME_PATTERN.test(value)) this.setData({ wakeTime: value, inlineError: '' }) },
    async onWeightDateChange(event) {
      const value = event?.detail?.value
      if (!DATE_PATTERN.test(value) || value > this.data.today) return
      const result = await invoke(getWellness(), 'getWeightRecord', [value], '暂时没能读取这天的体重，请重新加载。')
      if (!result.ok && result.error?.code !== 'NOT_FOUND') {
        this.setData({ inlineError: result.error.message })
        return
      }
      const record = result.ok ? result.data : null
      const weightValue = record ? String(record.inputUnit === 'jin' ? record.valueKg * 2 : record.valueKg) : ''
      const weightUnit = record?.inputUnit || this.data.weightUnit
      this.setData({
        selectedDate: value,
        weightValue,
        weightUnit,
        weightConvertedCopy: record ? convertedWeightCopy(weightValue, weightUnit) : '',
        weightSaveLabel: record ? '更新今天的体重' : '保存今天的体重',
        inlineError: ''
      })
    },
    onWeightInput(event) {
      const weightValue = event?.detail?.value || ''
      this.setData({ weightValue, weightConvertedCopy: convertedWeightCopy(weightValue, this.data.weightUnit), inlineError: '' })
    },
    onUnitChange(event) {
      const weightUnit = event?.currentTarget?.dataset?.unit
      if (weightUnit !== 'kg' && weightUnit !== 'jin') return
      this.setData({ weightUnit, weightConvertedCopy: convertedWeightCopy(this.data.weightValue, weightUnit), inlineError: '' })
    },
    onAddSleepSegment() {
      if (this.data.pendingSessionId) return
      const sessionId = generatedSessionId(now)
      const sleepAt = localTimestamp(this.data.sleepDate, this.data.sleepTime)
      const wakeAt = localTimestamp(this.data.wakeDate, this.data.wakeTime)
      this.setData({
        pendingSessionId: sessionId,
        sleepSegments: sleepAt !== null && wakeAt !== null
          ? this.data.sleepSegments.concat(sessionPresentation({ sessionId, sleepAt, wakeAt }))
          : this.data.sleepSegments,
        inlineError: ''
      })
    },
    async onSaveSleep() {
      if (this._savePromise) return this._savePromise
      const pendingSessionId = this.data.pendingSessionId || generatedSessionId(now)
      if (!this.data.pendingSessionId) this.setData({ pendingSessionId })
      this.setData({ isSaving: true, inlineError: '' })
      const pending = controller().saveSleep({
        sleepDate: this.data.sleepDate, sleepTime: this.data.sleepTime, wakeDate: this.data.wakeDate, wakeTime: this.data.wakeTime
      }, pendingSessionId)
      this._savePromise = pending
      try {
        const result = await pending
        if (!result.ok) {
          this.setData({ isSaving: false, inlineError: result.error.message })
          return result
        }
        this.setData({
          isSaving: false,
          pendingSessionId: '',
          sleepSegments: this.data.sleepSegments.some((item) => item.sessionId === pendingSessionId)
            ? this.data.sleepSegments.map((item) => item.sessionId === pendingSessionId ? sessionPresentation(result.data) : item)
            : this.data.sleepSegments.concat(sessionPresentation(result.data)),
          growthPending: result.growthPending,
          inlineError: result.growthPending ? '睡眠已保存，宠物成长稍后会自动补齐。' : ''
        })
        return result
      } finally { this._savePromise = null }
    },
    async onSaveWeight() {
      if (this._savePromise) return this._savePromise
      this.setData({ isSaving: true, inlineError: '' })
      const pending = controller().saveWeight({ localDate: this.data.selectedDate, value: this.data.weightValue, unit: this.data.weightUnit })
      this._savePromise = pending
      try {
        const result = await pending
        if (!result.ok) {
          this.setData({ isSaving: false, inlineError: result.error.message })
          return result
        }
        this.setData({ isSaving: false, weightSaveLabel: '更新今天的体重', growthPending: result.growthPending, inlineError: result.growthPending ? '体重已保存，宠物成长稍后会自动补齐。' : '' })
        return result
      } finally { this._savePromise = null }
    },
    async onDeleteSleepSegment(event) {
      const sessionId = event?.currentTarget?.dataset?.sessionId
      const result = await controller().deleteSleepSegment(sessionId)
      if (result.ok) this.setData({ sleepSegments: this.data.sleepSegments.filter((item) => item.sessionId !== sessionId), inlineError: '' })
      else this.setData({ inlineError: result.error.message })
      return result
    },
    onOpenTrends() { navigateTo({ url: `/subpackages/wellness/pages/trends/trends?type=${this.data.type}` }) },
    onOpenReminders() { navigateTo({ url: `/subpackages/wellness/pages/reminders/reminders?type=${this.data.type}` }) }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createWellnessRecordPageDefinition()))

module.exports = { createWellnessRecordController, createWellnessRecordPageDefinition, convertedWeightCopy, localDateTime }
