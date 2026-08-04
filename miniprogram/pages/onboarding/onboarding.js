const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { STAGES } = require('../../domain/stages')
const {
  createOnboardingState,
  setStep,
  selectStage,
  setConsent,
  canContinueToJourney
} = require('../../domain/onboarding-state')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { CONSENT_VERSION, isAcceptedConsent } = require('../../domain/consent')
const {
  CLEAR_LOCAL_ERROR,
  CLEAR_SUCCESS_NOTICE,
  createLocalDataClearController,
  requestClearConfirmation,
  requestReLaunch
} = require('../../services/local-data-clear')

const JOURNEY_ROUTE = '/pages/journey/journey'

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function isCanonicalStageId(stageId) {
  return STAGES.some((stage) => stage.id === stageId)
}

function profileCanEnterJourney(profile) {
  return Boolean(profile)
    && isCanonicalStageId(profile.stageId)
    && isAcceptedConsent(profile.consent)
}

function safeResult(result, fallbackCode, fallbackMessage) {
  if (result && result.ok === true) return result
  if (result && result.ok === false && result.error && typeof result.error.message === 'string') {
    return result
  }
  return failure(fallbackCode, fallbackMessage)
}

async function invoke(repository, method, args, fallbackCode, fallbackMessage) {
  try {
    if (!repository || typeof repository[method] !== 'function') {
      return failure(fallbackCode, fallbackMessage)
    }
    return safeResult(await repository[method](...args), fallbackCode, fallbackMessage)
  } catch (error) {
    return failure(fallbackCode, fallbackMessage)
  }
}

/**
 * Coordinates repository persistence without exposing storage implementation to the page.
 * @param {{repository: Object, reLaunch?: (options: {url: string}) => void}} options
 */
function createOnboardingController(options) {
  const repository = options && options.repository
  const reLaunch = options && typeof options.reLaunch === 'function' ? options.reLaunch : null

  async function navigate() {
    if (!reLaunch) return success(null)
    const navigated = await requestReLaunch(reLaunch, JOURNEY_ROUTE)
    return navigated
      ? success(null)
      : failure('NAVIGATION_FAILED', '已保存你的选择，请重新打开页面继续。')
  }

  return {
    async loadExistingProfile() {
      const result = await invoke(
        repository,
        'getProfile',
        [],
        'PROFILE_READ_FAILED',
        '暂时没能读取你的阶段记录，请重新加载。'
      )
      if (!result.ok) return Object.assign({}, result, { shouldReLaunch: false })
      if (!profileCanEnterJourney(result.data)) {
        return { ok: true, shouldReLaunch: false, profile: result.data }
      }
      const navigation = await navigate()
      return navigation.ok
        ? { ok: true, shouldReLaunch: true, profile: result.data }
        : Object.assign({}, navigation, { shouldReLaunch: false })
    },

    async finish(state) {
      if (!canContinueToJourney(state)) {
        return failure('ONBOARDING_INCOMPLETE', '请先选择阶段并单独同意本地保存说明。')
      }
      const consentResult = await invoke(
        repository,
        'saveConsent',
        [{ accepted: true, version: CONSENT_VERSION }],
        'CONSENT_SAVE_FAILED',
        '暂时没有保存成功，请再试一次。'
      )
      if (!consentResult.ok) return consentResult

      const stageResult = await invoke(
        repository,
        'saveStage',
        [state.stageId],
        'STAGE_SAVE_FAILED',
        '暂时没有保存成功，请再试一次。'
      )
      if (!stageResult.ok) return stageResult

      return navigate()
    }
  }
}

function createStageEditController(options) {
  const repository = options && options.repository
  const reLaunch = options && typeof options.reLaunch === 'function' ? options.reLaunch : null

  return {
    async load() {
      const result = await invoke(
        repository,
        'getProfile',
        [],
        'PROFILE_READ_FAILED',
        '暂时没能读取你的阶段记录，请重新加载。'
      )
      if (!result.ok) return result
      if (!profileCanEnterJourney(result.data)) {
        return { ok: true, data: { fallbackToOnboarding: true } }
      }
      return {
        ok: true,
        data: { fallbackToOnboarding: false, stageId: result.data.stageId }
      }
    },

    async save(stageId) {
      if (!isCanonicalStageId(stageId)) {
        return failure('INVALID_STAGE', '请选择有效的当前阶段。')
      }
      const result = await invoke(
        repository,
        'saveStage',
        [stageId],
        'STAGE_SAVE_FAILED',
        '暂时没有保存成功，请再试一次。'
      )
      if (!result.ok) return result
      if (!reLaunch) return success(null)
      try {
        reLaunch({ url: JOURNEY_ROUTE })
        return success(null)
      } catch (error) {
        return failure('NAVIGATION_FAILED', '已保存你的选择，请重新打开页面继续。')
      }
    }
  }
}

function pageState(state) {
  return {
    onboarding: state,
    canFinish: canContinueToJourney(state)
  }
}

function createOnboardingPageDefinition(options) {
  const getRepository = options && typeof options.getRepository === 'function'
    ? options.getRepository
    : getJourneyRepository
  const reLaunch = options && typeof options.reLaunch === 'function'
    ? options.reLaunch
    : (navigationOptions) => {
        if (typeof wx === 'undefined' || typeof wx.reLaunch !== 'function') throw new Error('Navigation unavailable')
        return wx.reLaunch(navigationOptions)
      }
  const confirmClearLocalData = options && typeof options.confirmClearLocalData === 'function'
    ? options.confirmClearLocalData
    : () => requestClearConfirmation((modalOptions) => {
        if (typeof wx === 'undefined' || typeof wx.showModal !== 'function') return false
        return wx.showModal(modalOptions)
      })
  const scrollToPrivacy = options && typeof options.scrollToPrivacy === 'function'
    ? options.scrollToPrivacy
    : (scrollOptions) => {
        try {
          if (typeof wx === 'undefined' || typeof wx.pageScrollTo !== 'function') return false
          wx.pageScrollTo(scrollOptions)
          return true
        } catch (error) {
          return false
        }
      }

  return {
    data: Object.assign({
      stages: STAGES,
      pageMode: 'onboarding',
      inlineError: '',
      isSubmitting: false,
      isLoadingProfile: true,
      loadFailed: false,
      isClearing: false,
      clearError: '',
      clearNotice: '',
      guideStep: '',
      isGuideVisible: false
    }, pageState(createOnboardingState())),

    async onLoad(options) {
      if (options && options.mode === 'edit-stage') {
        this.setData({ pageMode: 'edit-stage' })
        await this.loadStageEdit()
        return
      }
      await this.loadExistingProfile()
    },

    async loadStageEdit() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      const result = await createStageEditController({
        repository: getRepository(),
        reLaunch
      }).load()
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ isLoadingProfile: false, loadFailed: true, inlineError: result.error.message })
        return
      }
      if (result.data.fallbackToOnboarding) {
        this.setData(Object.assign({
          pageMode: 'onboarding',
          isLoadingProfile: false,
          loadFailed: false,
          inlineError: ''
        }, pageState(createOnboardingState())))
        return
      }
      const stepResult = setStep(createOnboardingState(), 2)
      const consentState = setConsent(stepResult.data, true)
      const stageResult = selectStage(consentState, result.data.stageId)
      this.setData(Object.assign({
        isLoadingProfile: false,
        loadFailed: false,
        inlineError: ''
      }, pageState(stageResult.data)))
    },

    async loadExistingProfile() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      const repository = getRepository()
      const controller = createOnboardingController({
        repository,
        reLaunch
      })
      const result = await controller.loadExistingProfile()
      if (token !== this._loadToken) return
      if (result.shouldReLaunch) return
      this._guidanceStatus = 'completed'
      if (result.ok && repository && typeof repository.getOnboardingGuidance === 'function') {
        const guidanceResult = await invoke(
          repository,
          'getOnboardingGuidance',
          [],
          'GUIDANCE_READ_FAILED',
          '操作引导状态暂时无法读取。'
        )
        if (token !== this._loadToken) return
        if (guidanceResult.ok) this._guidanceStatus = guidanceResult.data.status
      }
      this.setData({
        isLoadingProfile: false,
        loadFailed: !result.ok,
        inlineError: result.ok ? '' : result.error.message
      })
    },

    onContinue() {
      if (this.data.onboarding.step === 2
        && (!this.data.onboarding.stageId || !this.data.onboarding.consentAccepted)) {
        this.setData({ inlineError: '请先选择当前阶段，并阅读后自主勾选本机保存说明。' })
        return
      }
      const result = setStep(this.data.onboarding, this.data.onboarding.step + 1)
      if (!result.ok) {
        this.setData({ inlineError: result.error.message })
        return
      }
      const guidancePatch = result.data.step === 2 && this._guidanceStatus === 'pending'
        ? { guideStep: 'stage', isGuideVisible: true }
        : { guideStep: '', isGuideVisible: false }
      this.setData(Object.assign({ inlineError: '' }, guidancePatch, pageState(result.data)))
    },

    onBack() {
      const result = setStep(this.data.onboarding, this.data.onboarding.step - 1)
      if (!result.ok) return
      this.setData(Object.assign({ inlineError: '', guideStep: '', isGuideVisible: false }, pageState(result.data)))
    },

    onStageSelect(event) {
      const result = selectStage(this.data.onboarding, event.detail.stageId)
      if (!result.ok) {
        this.setData({ inlineError: result.error.message })
        return
      }
      const shouldAdvanceGuide = this.data.isGuideVisible && this.data.guideStep === 'stage'
      this.setData(Object.assign({
        inlineError: '',
        guideStep: shouldAdvanceGuide ? 'privacy' : this.data.guideStep
      }, pageState(result.data)))
      if (shouldAdvanceGuide) {
        scrollToPrivacy({ selector: '#onboarding-privacy-target', duration: 350 })
      }
    },

    async onConsentChange(event) {
      const state = setConsent(this.data.onboarding, event.detail.checked === true)
      const completesGuide = state.consentAccepted
        && this.data.isGuideVisible
        && this.data.guideStep === 'privacy'
      this.setData(Object.assign({
        inlineError: '',
        guideStep: completesGuide ? '' : this.data.guideStep,
        isGuideVisible: completesGuide ? false : this.data.isGuideVisible
      }, pageState(state)))
      if (completesGuide) {
        this._guidanceStatus = 'completed'
        const repository = getRepository()
        if (repository && typeof repository.saveOnboardingGuidance === 'function') {
          await invoke(
            repository,
            'saveOnboardingGuidance',
            ['completed'],
            'GUIDANCE_WRITE_FAILED',
            '操作引导状态暂时无法保存。'
          )
        }
      }
    },

    async onSkipGuide() {
      this.setData({ guideStep: '', isGuideVisible: false })
      this._guidanceStatus = 'skipped'
      const repository = getRepository()
      if (repository && typeof repository.saveOnboardingGuidance === 'function') {
        await invoke(
          repository,
          'saveOnboardingGuidance',
          ['skipped'],
          'GUIDANCE_WRITE_FAILED',
          '操作引导状态暂时无法保存。'
        )
      }
    },

    onCancelStageEdit() {
      try {
        reLaunch({ url: JOURNEY_ROUTE })
      } catch (error) {
        this.setData({ inlineError: '暂时没有返回成功，请再试一次。' })
      }
    },

    async onSaveStageEdit() {
      if (this.data.isSubmitting) return
      const stageId = this.data.onboarding.stageId
      if (!isCanonicalStageId(stageId)) {
        this.setData({ inlineError: '请选择有效的当前阶段。' })
        return
      }
      this.setData({ isSubmitting: true, inlineError: '' })
      const result = await createStageEditController({
        repository: getRepository(),
        reLaunch
      }).save(stageId)
      if (!result.ok) {
        this.setData({ isSubmitting: false, inlineError: result.error.message })
      }
    },

    async onFinish() {
      if (this.data.isSubmitting) return
      if (!canContinueToJourney(this.data.onboarding)) {
        this.setData({ inlineError: '请先选择阶段并单独同意本地保存说明。' })
        return
      }

      this.setData({ isSubmitting: true, inlineError: '' })
      const controller = createOnboardingController({
        repository: getRepository(),
        reLaunch
      })
      const result = await controller.finish(this.data.onboarding)
      if (!result.ok) {
        this.setData({ isSubmitting: false, inlineError: result.error.message })
      }
    },

    onRetry() {
      if (this.data.loadFailed) {
        this.setData({ isLoadingProfile: true, inlineError: '', loadFailed: false })
        if (this.data.pageMode === 'edit-stage') this.loadStageEdit()
        else this.loadExistingProfile()
        return
      }
      if (this.data.pageMode === 'edit-stage') this.onSaveStageEdit()
      else this.onFinish()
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

        this._loadToken = (this._loadToken || 0) + 1
        this._guidanceStatus = 'pending'
        this.setData(Object.assign({
          pageMode: 'onboarding',
          inlineError: '',
          isSubmitting: false,
          isLoadingProfile: false,
          loadFailed: false,
          isClearing: false,
          clearError: '',
          clearNotice: CLEAR_SUCCESS_NOTICE,
          guideStep: '',
          isGuideVisible: false
        }, pageState(createOnboardingState())))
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

if (typeof Page === 'function') Page(withFontSizePreference(createOnboardingPageDefinition()))

module.exports = {
  CONSENT_VERSION,
  JOURNEY_ROUTE,
  createOnboardingController,
  createOnboardingPageDefinition,
  createStageEditController,
  profileCanEnterJourney
}
