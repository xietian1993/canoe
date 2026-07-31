const { STAGES } = require('../../domain/stages')
const { MOODS } = require('../../domain/moods')
const { validateJourneyRecord, MAX_NOTE_LENGTH } = require('../../domain/journey-record')
const { getJourneyRepository } = require('../../repositories/journey-repository')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'
const JOURNEY_ROUTE = '/pages/journey/journey'
const SAVE_ERROR = '没有保存成功，请再试一次'

function getCanonicalStage(stageId) {
  return STAGES.find((stage) => stage.id === stageId) || null
}

function isCompleteProfile(profile) {
  return Boolean(profile)
    && Boolean(getCanonicalStage(profile.stageId))
    && Boolean(profile.consent)
    && profile.consent.accepted === true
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
    note: noteResult.data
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
      return { ok: true, data: { redirectToOnboarding: false, stageId: result.data.stageId } }
    },

    async save(input) {
      const form = {
        stageId: input && input.stageId,
        moodId: input && input.moodId,
        note: input && input.note
      }
      const validation = validateProgressInput(form)
      if (!validation.ok) return failure(validation.error.message, form)

      const stageResult = await invoke(repository, 'saveStage', [validation.data.stageId], SAVE_ERROR)
      if (!stageResult.ok) return failure(SAVE_ERROR, form)

      const recordResult = await invoke(repository, 'addJourneyRecord', [validation.data], SAVE_ERROR)
      if (!recordResult.ok) return failure(SAVE_ERROR, form)
      return { ok: true, data: recordResult.data }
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

  return {
    data: {
      viewState: 'loading',
      inlineError: '',
      isSaving: false,
      stages: STAGES,
      moods: MOODS,
      form: { stageId: '', moodId: '', note: '' },
      noteCount: 0
    },

    onShow() {
      this.loadProgress()
    },

    onHide() {
      this._loadToken = (this._loadToken || 0) + 1
      this._saveToken = (this._saveToken || 0) + 1
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
      this._saveToken = (this._saveToken || 0) + 1
    },

    async loadProgress() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', inlineError: '', isSaving: false })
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
      this.setData({
        viewState: 'ready',
        form: Object.assign({}, this.data.form, { stageId }),
        noteCount: Array.from(this.data.form.note || '').length
      })
    },

    onRetry() {
      this.loadProgress()
    },

    onStageSelect(event) {
      const stageId = event && event.detail && event.detail.stageId
      if (!getCanonicalStage(stageId)) return
      this.setData({ form: Object.assign({}, this.data.form, { stageId }), inlineError: '' })
    },

    onMoodSelect(event) {
      const moodId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.moodId
      if (!MOODS.some((mood) => mood.id === moodId)) return
      this.setData({ form: Object.assign({}, this.data.form, { moodId }), inlineError: '' })
    },

    onNoteInput(event) {
      const rawNote = event && event.detail && event.detail.value
      const note = typeof rawNote === 'string' ? Array.from(rawNote).slice(0, MAX_NOTE_LENGTH).join('') : ''
      this.setData({
        form: Object.assign({}, this.data.form, { note }),
        noteCount: Array.from(note).length,
        inlineError: ''
      })
    },

    async onSave() {
      if (this.data.isSaving) return
      const form = Object.assign({}, this.data.form)
      const validation = validateProgressInput(form)
      if (!validation.ok) {
        this.setData({ inlineError: validation.error.message })
        return
      }
      const token = (this._saveToken || 0) + 1
      this._saveToken = token
      this.setData({ isSaving: true, inlineError: '' })
      const controller = createProgressController({ repository: getRepository() })
      const result = await controller.save(form)
      if (token !== this._saveToken) return
      if (!result.ok) {
        this.setData({ isSaving: false, inlineError: result.error.message })
        return
      }
      navigateToJourney()
    }
  }
}

if (typeof Page === 'function') Page(createProgressPageDefinition())

module.exports = {
  JOURNEY_ROUTE,
  ONBOARDING_ROUTE,
  SAVE_ERROR,
  createProgressController,
  createProgressPageDefinition,
  isCompleteProfile,
  normalizeNote,
  returnToJourney,
  validateProgressInput
}
