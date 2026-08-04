const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { getCanonicalStage } = require('../../domain/journey-view-model')
const { isAcceptedConsent } = require('../../domain/consent')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const {
  CLEAR_LOCAL_ERROR,
  CLEAR_NAVIGATION_NOTICE,
  createLocalDataClearController,
  requestClearConfirmation,
  requestReLaunch
} = require('../../services/local-data-clear')
const { startNetworkStatusMonitor } = require('../../services/network-status')

const JOURNEY_ROUTE = '/pages/journey/journey'
const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'
const EDIT_STAGE_ROUTE = `${ONBOARDING_ROUTE}?mode=edit-stage`
const PRIVACY_ROUTE = '/pages/privacy/privacy'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'
const RELEASE_VERSION = '1.2.0'

function failure(message) {
  return { ok: false, error: { message } }
}

function isCompleteProfile(profile) {
  return Boolean(profile)
    && Boolean(getCanonicalStage(profile.stageId))
    && isAcceptedConsent(profile.consent)
}

async function safelyCall(repository, method, fallbackMessage) {
  try {
    if (!repository || typeof repository[method] !== 'function') return failure(fallbackMessage)
    const result = await repository[method]()
    if (result && (result.ok === true || result.ok === false)) return result
    return failure(fallbackMessage)
  } catch (error) {
    return failure(fallbackMessage)
  }
}

function resolveVersion(wxApi) {
  try {
    if (!wxApi || typeof wxApi.getAccountInfoSync !== 'function') return `${RELEASE_VERSION} 开发体验版`
    const account = wxApi.getAccountInfoSync()
    const miniProgram = account && account.miniProgram
    const version = miniProgram && typeof miniProgram.version === 'string' ? miniProgram.version.trim() : ''
    const envVersion = miniProgram && miniProgram.envVersion
    if (version) return version
    if (envVersion === 'trial') return `${RELEASE_VERSION} 体验版`
    if (envVersion === 'release') return `${RELEASE_VERSION} 正式版`
    return `${RELEASE_VERSION} 开发版`
  } catch (error) {
    return `${RELEASE_VERSION} 开发体验版`
  }
}

function createProfileController(options) {
  const repository = options && options.repository
  return {
    async load() {
      const profileResult = await safelyCall(repository, 'getProfile', '暂时没能读取你的本机资料，请重新加载。')
      if (!profileResult.ok) return profileResult
      if (!isCompleteProfile(profileResult.data)) return { ok: true, data: { redirectToOnboarding: true } }

      const stage = getCanonicalStage(profileResult.data.stageId)
      const membershipResult = await safelyCall(repository, 'getSupportGroupMembership', '旧版本名单状态暂时无法读取，你仍可正常使用阶段与记录功能。')
      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          stage,
          legacyMembership: membershipResult.ok ? membershipResult.data : null,
          serviceNotice: membershipResult.ok ? '' : membershipResult.error.message
        }
      }
    },

    leaveLegacyMembership() {
      return safelyCall(repository, 'leaveSupportGroupMembership', '暂时没能删除旧版本名单，请稍后重试。')
    }
  }
}

function callWx(wxApi, method, options) {
  try {
    if (wxApi && typeof wxApi[method] === 'function') {
      wxApi[method](options)
      return true
    }
  } catch (error) {
    return false
  }
  return false
}

function createProfilePageDefinition(options) {
  const getRepository = options && typeof options.getRepository === 'function'
    ? options.getRepository
    : getJourneyRepository
  const getWxApi = options && typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)
  const confirmClearLocalData = options && typeof options.confirmClearLocalData === 'function'
    ? options.confirmClearLocalData
    : () => requestClearConfirmation((modalOptions) => {
        const wxApi = getWxApi()
        return wxApi && typeof wxApi.showModal === 'function' ? wxApi.showModal(modalOptions) : false
      })
  const reLaunchOnboarding = options && typeof options.reLaunchOnboarding === 'function'
    ? options.reLaunchOnboarding
    : () => requestReLaunch((navigationOptions) => {
        const wxApi = getWxApi()
        return wxApi && typeof wxApi.reLaunch === 'function' ? wxApi.reLaunch(navigationOptions) : false
      }, ONBOARDING_ROUTE)
  const confirmLeaveMembership = options && typeof options.confirmLeaveMembership === 'function'
    ? options.confirmLeaveMembership
    : () => new Promise((resolve) => {
        const requested = callWx(getWxApi(), 'showModal', {
          title: '删除旧版本名单？',
          content: '这会删除旧版本在本机留下的群内识别名、就诊地点、医院和展示选择，不影响个人阶段和健康记录。',
          confirmText: '确认删除',
          cancelText: '先保留',
          success: (result) => resolve(Boolean(result && result.confirm)),
          fail: () => resolve(false)
        })
        if (!requested) resolve(false)
      })

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      stage: null,
      legacyMembership: null,
      serviceNotice: '',
      networkNotice: '',
      actionError: '',
      actionNotice: '',
      isLeaving: false,
      isClearing: false,
      versionLabel: resolveVersion(getWxApi())
    },

    onLoad() {
      this._stopNetworkMonitor = startNetworkStatusMonitor(getWxApi(), (networkNotice) => {
        this.setData({ networkNotice })
      })
    },

    onShow() {
      this.loadProfile()
    },

    onUnload() {
      if (typeof this._stopNetworkMonitor === 'function') this._stopNetworkMonitor()
    },

    async loadProfile() {
      this.setData({ viewState: 'loading', errorMessage: '', actionError: '', actionNotice: '' })
      const result = await createProfileController({ repository: getRepository() }).load()
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        callWx(getWxApi(), 'reLaunch', { url: ONBOARDING_ROUTE })
        return
      }
      this.setData({
        viewState: 'ready',
        stage: result.data.stage,
        legacyMembership: result.data.legacyMembership,
        serviceNotice: result.data.serviceNotice
      })
    },

    onRetry() {
      this.loadProfile()
    },

    onEditStage() {
      callWx(getWxApi(), 'navigateTo', { url: EDIT_STAGE_ROUTE })
    },

    onOpenProgress() {
      callWx(getWxApi(), 'reLaunch', { url: CALENDAR_ROUTE })
    },

    onOpenCompanion() {
      callWx(getWxApi(), 'navigateTo', { url: '/pages/companion/companion' })
    },

    onOpenPrivacy() {
      callWx(getWxApi(), 'navigateTo', { url: PRIVACY_ROUTE })
    },

    async onLeaveLegacyMembership() {
      if (this.data.isLeaving || !this.data.legacyMembership || !(await confirmLeaveMembership())) return
      this.setData({ isLeaving: true, actionError: '', actionNotice: '' })
      const result = await createProfileController({ repository: getRepository() }).leaveLegacyMembership()
      if (!result.ok) {
        this.setData({ isLeaving: false, actionError: result.error.message })
        return
      }
      this.setData({ isLeaving: false, legacyMembership: null, actionNotice: '旧版本本机名单已删除。' })
    },

    async onClearLocalData() {
      if (this._clearPromise) return this._clearPromise
      const pending = (async () => {
        const controller = createLocalDataClearController({
          repository: getRepository(),
          confirm: async () => {
            const confirmed = await confirmClearLocalData()
            if (confirmed) this.setData({ isClearing: true, actionError: '', actionNotice: '' })
            return confirmed
          }
        })
        const result = await controller.run()
        if (result.ok && result.data && result.data.cancelled) return result
        if (!result.ok) {
          this.setData({ isClearing: false, actionError: CLEAR_LOCAL_ERROR })
          return result
        }
        const navigated = await reLaunchOnboarding()
        if (!navigated) {
          this.setData({ isClearing: false, actionNotice: CLEAR_NAVIGATION_NOTICE })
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
    },

    onNavSelect(event) {
      if (event && event.detail && event.detail.id === 'journey') {
        callWx(getWxApi(), 'reLaunch', { url: JOURNEY_ROUTE })
      } else if (event && event.detail && event.detail.id === 'record') {
        callWx(getWxApi(), 'reLaunch', { url: CALENDAR_ROUTE })
      }
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createProfilePageDefinition()))

module.exports = {
  EDIT_STAGE_ROUTE,
  CALENDAR_ROUTE,
  JOURNEY_ROUTE,
  ONBOARDING_ROUTE,
  PRIVACY_ROUTE,
  createProfileController,
  createProfilePageDefinition,
  isCompleteProfile,
  resolveVersion
}
