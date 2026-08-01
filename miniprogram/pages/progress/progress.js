const { STAGES } = require('../../domain/stages')
const { MOODS } = require('../../domain/moods')
const { validateJourneyRecord, MAX_NOTE_LENGTH } = require('../../domain/journey-record')
const {
  buildProgressTimeline,
  insertProgressTimelineRecord
} = require('../../domain/progress-timeline')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { isAcceptedConsent } = require('../../domain/consent')
const {
  CLEAR_CONFIRM_CONTENT,
  CLEAR_LOCAL_ERROR,
  CLEAR_NAVIGATION_NOTICE,
  createLocalDataClearController,
  requestClearConfirmation,
  requestReLaunch
} = require('../../services/local-data-clear')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'
const JOURNEY_ROUTE = '/pages/journey/journey'
const SAVE_ERROR = '没有保存成功，请再试一次'
const PARTIAL_SAVE_DETAIL = '治疗阶段可能已经更新，但今天的记录尚未确认；再次保存可以安全重试，不会重复记录。'

function getCanonicalStage(stageId) {
  return STAGES.find((stage) => stage.id === stageId) || null
}

function isCompleteProfile(profile) {
  return Boolean(profile)
    && Boolean(getCanonicalStage(profile.stageId))
    && isAcceptedConsent(profile.consent)
}

function normalizeNote(value) {
  if (typeof value !== 'string') {
    return { ok: false, error: { message: '记录内容需要是文字。' } }
  }
  const characters = Array.from(value)
  if (characters.length > MAX_NOTE_LENGTH) {
    return { ok: false, error: { message: '记录内容不能超过 200 个字符。' } }
  }
  return { ok: true, data: value }
}

function validateProgressInput(input) {
  const noteResult = normalizeNote(input && input.note)
  if (!noteResult.ok) return noteResult
  return validateJourneyRecord({
    stageId: input && input.stageId,
    moodId: input && input.moodId,
    note: noteResult.data,
    operationId: input && input.operationId
  })
}

function failure(message, data) {
  return { ok: false, error: { message }, data }
}

async function invoke(repository, method, args, fallbackMessage) {
  try {
    if (!repository || typeof repository[method] !== 'function') return failure(fallbackMessage)
    const result = await repository[method](...args)
    if (result && result.ok === true) return result
    return failure(fallbackMessage)
  } catch (error) {
    return failure(fallbackMessage)
  }
}

function createProgressController(options) {
  const repository = options && options.repository

  return {
    async load() {
      const result = await invoke(repository, 'getProfile', [], '暂时没能读取你的旅程，请重新加载。')
      if (!result.ok) return result
      if (!isCompleteProfile(result.data)) return { ok: true, data: { redirectToOnboarding: true } }
      const recordsResult = await invoke(repository, 'listJourneyRecords', [], '暂时没能读取你的记录，请重新加载。')
      if (!recordsResult.ok) return recordsResult
      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          stageId: result.data.stageId,
          timeline: buildProgressTimeline(recordsResult.data)
        }
      }
    },

    async save(input, operationId) {
      const form = {
        stageId: input && input.stageId,
        moodId: input && input.moodId,
        note: input && input.note
      }
      if (operationId !== undefined) form.operationId = operationId
      const validation = validateProgressInput(form)
      if (!validation.ok) return failure(validation.error.message, form)

      const stageResult = await invoke(repository, 'saveStage', [validation.data.stageId], SAVE_ERROR)
      if (!stageResult.ok) return failure(SAVE_ERROR, form)

      const recordResult = await invoke(repository, 'addJourneyRecord', [validation.data], SAVE_ERROR)
      if (!recordResult.ok) return { ok: false, error: { message: SAVE_ERROR, detail: PARTIAL_SAVE_DETAIL }, data: form }
      return { ok: true, data: recordResult.data }
    }
  }
}

function createOperationId() {
  const random = Math.random().toString(36).slice(2, 18).padEnd(16, '0')
  return `op_${Date.now().toString(36)}${random}`.slice(0, 67)
}

function formFingerprint(form) {
  return [form.stageId, form.moodId, form.note].join('\u0000')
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

function returnToJourney() {
  const reLaunch = () => callWx('reLaunch', { url: JOURNEY_ROUTE })
  const didRequestBack = callWx('navigateBack', { delta: 1, fail: reLaunch })
  if (!didRequestBack) reLaunch()
}

function createProgressPageDefinition(options) {
  const getRepository = options && typeof options.getRepository === 'function'
    ? options.getRepository
    : getJourneyRepository
  const navigateToJourney = options && typeof options.returnToJourney === 'function'
    ? options.returnToJourney
    : returnToJourney
  const makeOperationId = options && typeof options.createOperationId === 'function'
    ? options.createOperationId
    : createOperationId
  const confirmClearLocalData = options && typeof options.confirmClearLocalData === 'function'
    ? options.confirmClearLocalData
    : () => requestClearConfirmation((modalOptions) => {
        if (typeof wx === 'undefined' || typeof wx.showModal !== 'function') return false
        return wx.showModal(modalOptions)
      })
  const reLaunchOnboarding = options && typeof options.reLaunchOnboarding === 'function'
    ? options.reLaunchOnboarding
    : () => requestReLaunch((navigationOptions) => {
        if (typeof wx === 'undefined' || typeof wx.reLaunch !== 'function') return false
        return wx.reLaunch(navigationOptions)
      }, ONBOARDING_ROUTE)
  const navigateFromBottomNav = options && typeof options.navigateFromBottomNav === 'function'
    ? options.navigateFromBottomNav
    : () => callWx('reLaunch', { url: JOURNEY_ROUTE })
  const showFutureToast = options && typeof options.showFutureToast === 'function'
    ? options.showFutureToast
    : (title) => callWx('showToast', { title, icon: 'none' })

  function invalidateSettledSubmission(page) {
    if (page._submission && page._submission.settled && page._submission.fingerprint !== formFingerprint(page.data.form)) {
      page._submission = null
    }
  }

  function surfaceSettlement(page, submission) {
    if (!submission.settled || page._visible === false) return
    if (submission.result.ok) {
      if (submission.handled) return
      submission.handled = true
      const stageId = page.data.form.stageId
      page._loadToken = (page._loadToken || 0) + 1
      page.setData({
        isSaving: false,
        inlineError: '',
        saveDetail: '',
        saveNotice: '已保存到本机',
        timeline: insertProgressTimelineRecord(page.data.timeline, submission.result.data),
        form: { stageId, moodId: '', note: '' },
        noteCount: 0
      })
      page._formDirty = true
      page._submission = null
      return
    }
    page.setData({
      isSaving: false,
      inlineError: submission.result.error.message,
      saveDetail: submission.result.error.detail || '',
      saveNotice: ''
    })
  }

  return {
    data: {
      viewState: 'loading',
      inlineError: '',
      isSaving: false,
      isClearing: false,
      clearError: '',
      clearNotice: '',
      saveDetail: '',
      saveNotice: '',
      stages: STAGES,
      moods: MOODS,
      timeline: [],
      form: { stageId: '', moodId: '', note: '' },
      noteCount: 0
    },

    onShow() {
      this._visible = true
      this.loadProgress()
      if (this._submission) surfaceSettlement(this, this._submission)
    },

    onHide() {
      this._loadToken = (this._loadToken || 0) + 1
      this._visible = false
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
      this._visible = false
    },

    async loadProgress() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', inlineError: '', saveDetail: '', isSaving: Boolean(this._submission && !this._submission.settled) })
      const controller = createProgressController({ repository: getRepository() })
      const result = await controller.load()
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        callWx('reLaunch', { url: ONBOARDING_ROUTE })
        return
      }
      const stageId = result.data.stageId
      const form = this._formDirty
        ? this.data.form
        : Object.assign({}, this.data.form, { stageId })
      this.setData({
        viewState: 'ready',
        form,
        noteCount: Array.from(form.note || '').length,
        timeline: result.data.timeline
      })
    },

    onRetry() {
      this.loadProgress()
    },

    onNavSelect(event) {
      if (event && event.detail && event.detail.id === 'journey') navigateFromBottomNav()
    },

    onFuture() {
      showFutureToast('下一阶段开放')
    },

    onReturnToJourney() {
      navigateToJourney()
    },

    onStageSelect(event) {
      if (this._submission && !this._submission.settled) return
      const stageId = event && event.detail && event.detail.stageId
      if (!getCanonicalStage(stageId)) return
      this._formDirty = true
      this.setData({ form: Object.assign({}, this.data.form, { stageId }), inlineError: '', saveNotice: '' })
      invalidateSettledSubmission(this)
    },

    onMoodSelect(event) {
      if (this._submission && !this._submission.settled) return
      const moodId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.moodId
      if (!MOODS.some((mood) => mood.id === moodId)) return
      this._formDirty = true
      this.setData({ form: Object.assign({}, this.data.form, { moodId }), inlineError: '', saveNotice: '' })
      invalidateSettledSubmission(this)
    },

    onNoteInput(event) {
      if (this._submission && !this._submission.settled) return
      const rawNote = event && event.detail && event.detail.value
      const note = typeof rawNote === 'string' ? Array.from(rawNote).slice(0, MAX_NOTE_LENGTH).join('') : ''
      this._formDirty = true
      this.setData({
        form: Object.assign({}, this.data.form, { note }),
        noteCount: Array.from(note).length,
        inlineError: '',
        saveNotice: ''
      })
      invalidateSettledSubmission(this)
    },

    async onSave() {
      if (this._submission && !this._submission.settled) return this._submission.promise
      if (this.data.isSaving) return
      const form = Object.assign({}, this.data.form)
      const validation = validateProgressInput(form)
      if (!validation.ok) {
        this.setData({ inlineError: validation.error.message })
        return
      }
      const fingerprint = formFingerprint(form)
      const operationId = this._submission && this._submission.settled && this._submission.fingerprint === fingerprint
        ? this._submission.operationId
        : makeOperationId()
      const submission = { operationId, fingerprint, settled: false, handled: false, result: null, promise: null }
      this._submission = submission
      this.setData({ isSaving: true, inlineError: '', saveDetail: '', saveNotice: '' })
      const controller = createProgressController({ repository: getRepository() })
      submission.promise = controller.save(form, operationId).then((result) => {
        submission.settled = true
        submission.result = result
        surfaceSettlement(this, submission)
        return result
      })
      return submission.promise
    },

    async onClearLocalData() {
      if (this._clearPromise) return this._clearPromise
      const pending = (async () => {
        const controller = createLocalDataClearController({
          repository: getRepository(),
          confirm: async () => {
            const confirmed = await confirmClearLocalData()
            if (confirmed) this.setData({ isClearing: true, clearError: '', clearNotice: '' })
            return confirmed
          }
        })
        const result = await controller.run()
        if (result.ok && result.data && result.data.cancelled) return result
        if (!result.ok) {
          this.setData({ isClearing: false, clearError: CLEAR_LOCAL_ERROR, clearNotice: '' })
          return result
        }
        let navigated = false
        try {
          navigated = await reLaunchOnboarding() === true
        } catch (error) {
          navigated = false
        }
        if (!navigated) {
          this.setData({ isClearing: false, clearError: '', clearNotice: CLEAR_NAVIGATION_NOTICE })
          return { ok: false, error: { code: 'NAVIGATION_FAILED', message: CLEAR_NAVIGATION_NOTICE }, data: { cleared: true } }
        }
        return result
      })()
      this._clearPromise = pending
      try {
        return await pending
      } finally {
        this._clearPromise = null
      }
    }
  }
}

if (typeof Page === 'function') Page(createProgressPageDefinition())

module.exports = {
  JOURNEY_ROUTE,
  ONBOARDING_ROUTE,
  SAVE_ERROR,
  PARTIAL_SAVE_DETAIL,
  CLEAR_CONFIRM_CONTENT,
  CLEAR_LOCAL_ERROR,
  CLEAR_NAVIGATION_NOTICE,
  createOperationId,
  createProgressController,
  createProgressPageDefinition,
  isCompleteProfile,
  normalizeNote,
  returnToJourney,
  validateProgressInput
}
