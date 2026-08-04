const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { isStoredHealthEvent } = require('../../domain/health-event')
const { STAGES } = require('../../domain/stages')
const { TYPE_LABELS, summarizeEventItems } = require('../../domain/treatment-calendar')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')

const EDIT_ROUTE = '/pages/treatment-record/treatment-record'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'

const DELETE_MODAL_OPTIONS = Object.freeze({
  title: '删除这条记录？',
  content: '删除后会从日历中隐藏。以后开启云端同步时，也会同步这次删除。',
  confirmText: '确认删除',
  confirmColor: '#B45D50',
  cancelText: '先保留'
})

function requestDeleteConfirmation(showModal) {
  return new Promise((resolve) => {
    if (typeof showModal !== 'function') {
      resolve(false)
      return
    }
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    try {
      const returned = showModal({
        ...DELETE_MODAL_OPTIONS,
        success: (result) => finish(Boolean(result && result.confirm)),
        fail: () => finish(false)
      })
      if (returned && typeof returned.then === 'function') {
        returned.then((result) => finish(Boolean(result && result.confirm))).catch(() => finish(false))
      }
    } catch (error) {
      finish(false)
    }
  })
}

function safeResult(result, fallbackMessage) {
  if (result && result.ok === true) return result
  if (result && result.error && typeof result.error.message === 'string') return result
  return { ok: false, error: { code: 'REQUEST_FAILED', message: fallbackMessage } }
}

function formatTimestamp(timestamp) {
  if (!Number.isSafeInteger(timestamp) || timestamp < 0) return ''
  const date = new Date(timestamp)
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function nonemptyField(label, value) {
  return typeof value === 'string' && value.trim() ? { label, value } : null
}

function buildDisplayFields(event) {
  const fields = []
  if (event.eventType === 'medication') {
    const dose = [event.details.doseValue, event.details.doseUnit].filter(Boolean).join(' ')
    fields.push(nonemptyField('实际用量', dose), nonemptyField('使用方式', event.details.route))
  } else if (event.eventType === 'examination') {
    fields.push(nonemptyField('检查地点或医院', event.details.hospital), nonemptyField('结果摘要', event.details.resultSummary))
  } else if (event.eventType === 'treatment') {
    fields.push(nonemptyField('次数或疗程标记', event.details.sessionLabel), nonemptyField('治疗地点或医院', event.details.hospital))
  } else if (event.eventType === 'surgery') {
    fields.push(nonemptyField('手术地点或医院', event.details.hospital))
  } else if (event.eventType === 'emotion' && event.details.intensity) {
    const intensities = { mild: '轻轻的', noticeable: '比较明显', strong: '很强烈' }
    fields.push(nonemptyField('感受强度', intensities[event.details.intensity] || event.details.intensity))
  }
  return fields.filter(Boolean)
}

function presentEvent(event) {
  const stage = STAGES.find((item) => item.id === event.stageId)
  const generatedByPlan = typeof event.eventId === 'string' && event.eventId.startsWith('evt_plan_')
  return {
    title: summarizeEventItems(event.items),
    typeLabel: TYPE_LABELS[event.eventType],
    dateTimeLabel: `${event.localDate} · ${generatedByPlan ? '具体时间未记录' : event.localTime}`,
    stageLabel: stage ? stage.label : '',
    items: event.items.map((item) => ({
      label: item.labelSnapshot,
      sourceLabel: item.source === 'catalog' ? '标准词库' : '手动填写'
    })),
    fields: buildDisplayFields(event),
    note: event.note,
    updatedLabel: formatTimestamp(event.updatedAt)
  }
}

function createTreatmentRecordDetailController(options = {}) {
  const repository = options.repository
  const confirmDelete = typeof options.confirmDelete === 'function' ? options.confirmDelete : async () => false

  return {
    async load(eventId) {
      try {
        if (!repository || typeof repository.getHealthEvent !== 'function') throw new Error('Repository unavailable')
        const result = safeResult(await repository.getHealthEvent(eventId), '暂时没能读取这条记录，请重新打开。')
        if (!result.ok) return result
        if (!isStoredHealthEvent(result.data) || result.data.deletedAt !== null) {
          return { ok: false, error: { code: 'RECORD_UNAVAILABLE', message: '这条记录现在无法显示。' } }
        }
        return { ok: true, data: { event: result.data, display: presentEvent(result.data) } }
      } catch (error) {
        return { ok: false, error: { code: 'REQUEST_FAILED', message: '暂时没能读取这条记录，请重新打开。' } }
      }
    },

    async remove(event) {
      if (!event || typeof event.eventId !== 'string' || !Number.isSafeInteger(event.revision) || typeof event.localDate !== 'string') {
        return { ok: false, error: { code: 'INVALID_EVENT', message: '这条记录现在无法删除。' } }
      }
      let confirmed = false
      try { confirmed = await confirmDelete() } catch (error) { confirmed = false }
      if (!confirmed) return { ok: true, data: { cancelled: true } }

      try {
        if (!repository || typeof repository.softDeleteHealthEvent !== 'function') throw new Error('Repository unavailable')
        const result = safeResult(
          await repository.softDeleteHealthEvent(event.eventId, event.revision),
          '没有删除成功，请再试一次。'
        )
        if (!result.ok) return result
        return { ok: true, data: { localDate: event.localDate, event: result.data } }
      } catch (error) {
        return { ok: false, error: { code: 'REQUEST_FAILED', message: '没有删除成功，请再试一次。' } }
      }
    }
  }
}

function callWx(method, options) {
  try {
    if (typeof wx !== 'undefined' && typeof wx[method] === 'function') {
      wx[method](options)
      return true
    }
  } catch (error) {
    return false
  }
  return false
}

function createTreatmentRecordDetailPageDefinition(options = {}) {
  const getRepository = typeof options.getHealthEventRepository === 'function'
    ? options.getHealthEventRepository
    : getHealthEventRepository
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (value) => callWx('navigateTo', value)
  const redirectTo = typeof options.redirectTo === 'function' ? options.redirectTo : (value) => callWx('redirectTo', value)
  const confirmDelete = typeof options.confirmDelete === 'function'
    ? options.confirmDelete
    : () => requestDeleteConfirmation((modalOptions) => {
        if (typeof wx === 'undefined' || typeof wx.showModal !== 'function') return false
        return wx.showModal(modalOptions)
      })

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      deleteError: '',
      isDeleting: false,
      event: null,
      display: null
    },

    onLoad(query = {}) {
      this._eventId = typeof query.eventId === 'string' ? query.eventId : ''
    },

    onShow() {
      if (this._eventId) this.loadDetail()
      else this.setData({ viewState: 'error', errorMessage: '没有找到要查看的记录。' })
    },

    onHide() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    async loadDetail() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', errorMessage: '', deleteError: '' })
      const result = await createTreatmentRecordDetailController({ repository: getRepository(), confirmDelete }).load(this._eventId)
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      this.setData({ viewState: 'ready', event: result.data.event, display: result.data.display })
    },

    onRetry() {
      this.loadDetail()
    },

    onEdit() {
      const eventId = this.data.event?.eventId
      if (typeof eventId === 'string' && eventId) {
        navigateTo({ url: `${EDIT_ROUTE}?eventId=${encodeURIComponent(eventId)}` })
      }
    },

    async onDelete() {
      if (this._deletePromise || !this.data.event) return this._deletePromise
      this.setData({ isDeleting: true, deleteError: '' })
      const pending = createTreatmentRecordDetailController({
        repository: getRepository(), confirmDelete
      }).remove(this.data.event)
      this._deletePromise = pending
      try {
        const result = await pending
        if (!result.ok) {
          this.setData({ isDeleting: false, deleteError: result.error.message })
          return result
        }
        if (result.data.cancelled) {
          this.setData({ isDeleting: false, deleteError: '' })
          return result
        }
        redirectTo({ url: `${CALENDAR_ROUTE}?date=${encodeURIComponent(result.data.localDate)}` })
        return result
      } finally {
        this._deletePromise = null
      }
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createTreatmentRecordDetailPageDefinition()))

module.exports = {
  CALENDAR_ROUTE,
  DELETE_MODAL_OPTIONS,
  EDIT_ROUTE,
  buildDisplayFields,
  createTreatmentRecordDetailController,
  createTreatmentRecordDetailPageDefinition,
  presentEvent,
  requestDeleteConfirmation
}
