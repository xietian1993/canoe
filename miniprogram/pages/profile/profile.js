const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { getCanonicalStage } = require('../../domain/journey-view-model')
const { isAcceptedConsent } = require('../../domain/consent')
const { resolvePrimaryNavigation, resolvePrimaryDestination } = require('../../domain/primary-navigation')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { getPetRepository } = require('../../repositories/pet-repository')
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
const CARE_CHOICE_ROUTE = `${ONBOARDING_ROUTE}?mode=choose-care`
const PRIVACY_ROUTE = '/pages/privacy/privacy'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'
const AWARENESS_ROUTE = '/pages/breast-awareness/breast-awareness'
const AWARENESS_PROFILE_ROUTE = '/subpackages/breast-awareness/pages/profile/profile'
const WELLNESS_CENTER_ROUTE = '/subpackages/wellness/pages/center/center'
const COMPANION_ROUTE = '/pages/companion/companion'
const AWARENESS_SHORTCUTS = Object.freeze(['awareness', 'records', 'companion', 'font'])
const AWARENESS_SUMMARY_FIELDS = Object.freeze([
  'hasPrepareConsultation',
  'hasRecentSleep',
  'hasRecentWeight',
  'latestObservationDate',
  'observationCount'
])
const RELEASE_VERSION = '1.4.0'

function success(data) {
  return { ok: true, data }
}

function failure(message, code = 'REQUEST_FAILED') {
  return { ok: false, error: { code, message } }
}

function isCompleteProfile(profile) {
  return Boolean(profile) && Boolean(getCanonicalStage(profile.stageId)) && isAcceptedConsent(profile.consent)
}

function isLocalDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function normalizeAwarenessSummary(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const keys = Object.keys(value).sort()
  if (keys.length !== AWARENESS_SUMMARY_FIELDS.length ||
      !keys.every((key, index) => key === AWARENESS_SUMMARY_FIELDS[index])) return null
  if (!Number.isSafeInteger(value.observationCount) || value.observationCount < 0) return null
  if (value.latestObservationDate !== null && !isLocalDate(value.latestObservationDate)) return null
  if (typeof value.hasPrepareConsultation !== 'boolean' ||
      typeof value.hasRecentSleep !== 'boolean' ||
      typeof value.hasRecentWeight !== 'boolean') return null
  return {
    observationCount: value.observationCount,
    latestObservationDate: value.latestObservationDate,
    hasPrepareConsultation: value.hasPrepareConsultation,
    hasRecentSleep: value.hasRecentSleep,
    hasRecentWeight: value.hasRecentWeight
  }
}

function isAwarenessProfileComplete(profile) {
  return Boolean(profile) &&
    Number.isSafeInteger(profile.createdAt) && profile.createdAt >= 0 &&
    Number.isSafeInteger(profile.updatedAt) && profile.updatedAt >= profile.createdAt &&
    profile.updatedAt > 0
}

async function safelyCall(repository, method, args, message) {
  try {
    if (!repository || typeof repository[method] !== 'function') return failure(message)
    const result = await repository[method](...(args || []))
    if (result && result.ok === true) return result
    if (result && result.ok === false && result.error && typeof result.error.message === 'string') return result
    return failure(message)
  } catch {
    return failure(message)
  }
}

function resolveVersion(wxApi) {
  try {
    if (!wxApi || typeof wxApi.getAccountInfoSync !== 'function') return `${RELEASE_VERSION} 开发体验版`
    const accountInfo = wxApi.getAccountInfoSync()
    const miniProgram = accountInfo && accountInfo.miniProgram
    const version = miniProgram && typeof miniProgram.version === 'string' ? miniProgram.version.trim() : ''
    const envVersion = miniProgram && miniProgram.envVersion
    if (version) return version
    if (envVersion === 'trial') return `${RELEASE_VERSION} 体验版`
    if (envVersion === 'release') return `${RELEASE_VERSION} 正式版`
    return `${RELEASE_VERSION} 开发版`
  } catch {
    return `${RELEASE_VERSION} 开发体验版`
  }
}

function createProfileController(options = {}) {
  const repository = options.repository
  const petRepository = options.petRepository
  return {
    async load() {
      const profile = await safelyCall(repository, 'getProfile', [], '暂时没能读取你的本机资料，请重新加载。')
      if (!profile.ok) return profile
      if (!isAcceptedConsent(profile.data && profile.data.consent)) return success({ redirectToOnboarding: true })
      const mode = await safelyCall(repository, 'getExperienceMode', [], '暂时没能读取使用方向，请重新加载。')
      if (!mode.ok) return mode
      const navigation = resolvePrimaryNavigation(mode.data)
      if (!navigation.ok) return navigation
      const experienceMode = navigation.data.mode

      if (experienceMode === 'awareness') {
        const [awarenessProfile, summaryResult] = await Promise.all([
          safelyCall(repository, 'getAwarenessProfile', [], '暂时没能读取日常关注资料，请重新加载。'),
          safelyCall(petRepository, 'getAwarenessSummary', [], '暂时没能读取日常关注摘要，请重新加载。')
        ])
        if (!awarenessProfile.ok) return awarenessProfile
        if (!summaryResult.ok) return summaryResult
        const summary = normalizeAwarenessSummary(summaryResult.data)
        if (!summary) return failure('日常关注摘要资料不正确，请重新加载。', 'INVALID_AWARENESS_SUMMARY')
        if (!awarenessProfile.data || typeof awarenessProfile.data !== 'object' ||
            !Number.isSafeInteger(awarenessProfile.data.createdAt) || awarenessProfile.data.createdAt < 0 ||
            !Number.isSafeInteger(awarenessProfile.data.updatedAt) ||
            awarenessProfile.data.updatedAt < awarenessProfile.data.createdAt) {
          return failure('日常关注资料不正确，请重新加载。', 'INVALID_AWARENESS_PROFILE')
        }
        return success({
          experienceMode: 'awareness',
          observationCount: summary.observationCount,
          latestObservationDate: summary.latestObservationDate,
          awarenessProfileComplete: isAwarenessProfileComplete(awarenessProfile.data),
          shortcuts: AWARENESS_SHORTCUTS.slice()
        })
      }

      if (!isCompleteProfile(profile.data)) return success({ redirectToOnboarding: true })
      const stage = getCanonicalStage(profile.data.stageId)
      const membership = await safelyCall(
        repository,
        'getSupportGroupMembership',
        [],
        '旧版本名单状态暂时无法读取，你仍可正常使用阶段与记录功能。'
      )
      return success({
        experienceMode: 'care-journey',
        stage,
        legacyMembership: membership.ok ? membership.data : null,
        serviceNotice: membership.ok ? '' : membership.error.message
      })
    },
    async switchToAwareness() {
      const saved = await safelyCall(
        repository,
        'saveExperienceMode',
        ['awareness'],
        '使用方向没有保存成功，请再试一次。'
      )
      if (!saved.ok) return saved
      if (saved.data !== 'awareness') {
        return failure('使用方向没有保存成功，请再试一次。', 'MODE_WRITE_NOT_VERIFIED')
      }
      const verified = await safelyCall(
        repository,
        'getExperienceMode',
        [],
        '暂时没能确认使用方向，请重新加载。'
      )
      if (!verified.ok) return verified
      if (verified.data !== 'awareness') {
        return failure('暂时没能确认使用方向，请重新加载。', 'MODE_READ_BACK_MISMATCH')
      }
      return success('awareness')
    },
    leaveLegacyMembership() {
      return safelyCall(repository, 'leaveSupportGroupMembership', [], '暂时没能删除旧版本名单，请稍后重试。')
    }
  }
}

function callWx(wxApi, method, options) {
  try {
    if (wxApi && typeof wxApi[method] === 'function') {
      wxApi[method](options)
      return true
    }
  } catch {}
  return false
}

function requestAwarenessSwitchConfirmation(wxApi) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    try {
      if (!wxApi || typeof wxApi.showModal !== 'function') return finish(false)
      wxApi.showModal({
        title: '切换到日常关注？',
        content: '只改变默认首页和导航，不删除任何资料',
        confirmText: '确认切换',
        cancelText: '先保留',
        success: (result) => finish(Boolean(result && result.confirm)),
        fail: () => finish(false)
      })
    } catch {
      finish(false)
    }
  })
}

function createProfilePageDefinition(options = {}) {
  const getRepository = typeof options.getRepository === 'function' ? options.getRepository : getJourneyRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const getWxApi = typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx === 'undefined' ? null : wx)
  const confirmClearLocalData = typeof options.confirmClearLocalData === 'function'
    ? options.confirmClearLocalData
    : () => requestClearConfirmation((modalOptions) => {
      const wxApi = getWxApi()
      return Boolean(wxApi && typeof wxApi.showModal === 'function' && wxApi.showModal(modalOptions))
    })
  const reLaunchOnboarding = typeof options.reLaunchOnboarding === 'function'
    ? options.reLaunchOnboarding
    : () => requestReLaunch((navigation) => callWx(getWxApi(), 'reLaunch', navigation), ONBOARDING_ROUTE)
  const confirmLeaveMembership = typeof options.confirmLeaveMembership === 'function'
    ? options.confirmLeaveMembership
    : () => new Promise((resolve) => {
      callWx(getWxApi(), 'showModal', {
        title: '删除旧版本名单？',
        content: '这会删除旧版本在本机留下的群内识别名、就诊地点、医院和展示选择，不影响个人阶段和健康记录。',
        confirmText: '确认删除',
        cancelText: '先保留',
        success: (result) => resolve(Boolean(result && result.confirm)),
        fail: () => resolve(false)
      }) || resolve(false)
    })

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      stage: null,
      experienceMode: null,
      observationCount: 0,
      latestObservationDate: null,
      awarenessProfileComplete: false,
      shortcuts: [],
      legacyMembership: null,
      serviceNotice: '',
      networkNotice: '',
      actionError: '',
      actionNotice: '',
      isLeaving: false,
      isClearing: false,
      isSwitchingMode: false,
      versionLabel: resolveVersion(getWxApi())
    },
    onLoad() {
      this._stopNetworkMonitor = startNetworkStatusMonitor(getWxApi(), (networkNotice) => {
        this.setData({ networkNotice })
      })
    },
    onShow() { return this.loadProfile() },
    onUnload() {
      if (typeof this._stopNetworkMonitor === 'function') this._stopNetworkMonitor()
    },
    async loadProfile() {
      this.setData({ viewState: 'loading', errorMessage: '', actionError: '', actionNotice: '' })
      const result = await createProfileController({
        repository: getRepository(),
        petRepository: getPet()
      }).load()
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return result
      }
      if (result.data.redirectToOnboarding) {
        callWx(getWxApi(), 'reLaunch', { url: ONBOARDING_ROUTE })
        return result
      }
      if (result.data.experienceMode === 'awareness') {
        this.setData({
          viewState: 'ready',
          experienceMode: result.data.experienceMode,
          stage: null,
          observationCount: result.data.observationCount,
          latestObservationDate: result.data.latestObservationDate,
          awarenessProfileComplete: result.data.awarenessProfileComplete,
          shortcuts: result.data.shortcuts,
          legacyMembership: null,
          serviceNotice: ''
        })
      } else {
        this.setData({
          viewState: 'ready',
          experienceMode: result.data.experienceMode,
          stage: result.data.stage,
          observationCount: 0,
          latestObservationDate: null,
          awarenessProfileComplete: false,
          shortcuts: [],
          legacyMembership: result.data.legacyMembership,
          serviceNotice: result.data.serviceNotice
        })
      }
      return result
    },
    onRetry() { return this.loadProfile() },
    onEditStage() { callWx(getWxApi(), 'navigateTo', { url: EDIT_STAGE_ROUTE }) },
    onOpenProgress() { callWx(getWxApi(), 'reLaunch', { url: CALENDAR_ROUTE }) },
    onOpenRecords() {
      if (this.data.experienceMode === 'awareness') {
        callWx(getWxApi(), 'navigateTo', { url: WELLNESS_CENTER_ROUTE })
      } else if (this.data.experienceMode === 'care-journey') {
        callWx(getWxApi(), 'reLaunch', { url: CALENDAR_ROUTE })
      }
    },
    onOpenCompanion() { callWx(getWxApi(), 'navigateTo', { url: COMPANION_ROUTE }) },
    onOpenAwareness() {
      if (this.data.experienceMode === 'awareness') {
        callWx(getWxApi(), 'navigateTo', { url: AWARENESS_PROFILE_ROUTE })
      } else if (this.data.experienceMode === 'care-journey') {
        callWx(getWxApi(), 'navigateTo', { url: `${AWARENESS_ROUTE}?preview=1` })
      }
    },
    async onSwitchExperienceMode() {
      if (this.data.isSwitchingMode) return failure('正在切换使用方向。', 'MODE_SWITCH_PENDING')
      if (this.data.experienceMode === 'awareness') {
        callWx(getWxApi(), 'navigateTo', { url: CARE_CHOICE_ROUTE })
        return success({ pendingStageSelection: true })
      }
      if (this.data.experienceMode !== 'care-journey') {
        return failure('暂时没能确认当前使用方向，请重新加载。', 'INVALID_EXPERIENCE_MODE')
      }
      const confirmed = await requestAwarenessSwitchConfirmation(getWxApi())
      if (!confirmed) return success({ cancelled: true })

      this.setData({ isSwitchingMode: true, actionError: '', actionNotice: '' })
      const result = await createProfileController({ repository: getRepository(), petRepository: getPet() }).switchToAwareness()
      if (!result.ok) {
        this.setData({ isSwitchingMode: false, actionError: result.error.message })
        return result
      }
      const reLaunched = await requestReLaunch((navigation) => {
        const wxApi = getWxApi()
        if (!wxApi || typeof wxApi.reLaunch !== 'function') return false
        return wxApi.reLaunch(navigation)
      }, AWARENESS_ROUTE)
      if (!reLaunched) {
        const navigationFailure = failure('已保存使用方向，请重新打开页面继续。', 'NAVIGATION_FAILED')
        this.setData({ isSwitchingMode: false, actionError: navigationFailure.error.message })
        return navigationFailure
      }
      return result
    },
    onOpenPrivacy() { callWx(getWxApi(), 'navigateTo', { url: PRIVACY_ROUTE }) },
    async onLeaveLegacyMembership() {
      if (this.data.isLeaving || !this.data.legacyMembership || !await confirmLeaveMembership()) return
      this.setData({ isLeaving: true, actionError: '', actionNotice: '' })
      const result = await createProfileController({ repository: getRepository(), petRepository: getPet() }).leaveLegacyMembership()
      if (result.ok) {
        this.setData({ isLeaving: false, legacyMembership: null, actionNotice: '旧版本本机名单已删除。' })
      } else {
        this.setData({ isLeaving: false, actionError: result.error.message })
      }
    },
    async onClearLocalData() {
      if (this._clearPromise) return this._clearPromise
      const promise = (async () => {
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
        if (await reLaunchOnboarding()) return result
        this.setData({ isClearing: false, actionNotice: CLEAR_NAVIGATION_NOTICE })
        return {
          ok: false,
          error: { code: 'NAVIGATION_FAILED', message: CLEAR_NAVIGATION_NOTICE },
          data: { cleared: true }
        }
      })()
      this._clearPromise = promise
      try {
        return await promise
      } finally {
        this._clearPromise = null
      }
    },
    onNavSelect(event) {
      const destination = resolvePrimaryDestination(this.data.experienceMode, event?.detail?.id)
      if (!destination.ok || destination.data.id === 'profile') return
      callWx(getWxApi(), destination.data.method, { url: destination.data.route })
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createProfilePageDefinition()))

module.exports = {
  EDIT_STAGE_ROUTE,
  CARE_CHOICE_ROUTE,
  CALENDAR_ROUTE,
  AWARENESS_ROUTE,
  AWARENESS_PROFILE_ROUTE,
  WELLNESS_CENTER_ROUTE,
  COMPANION_ROUTE,
  JOURNEY_ROUTE,
  ONBOARDING_ROUTE,
  PRIVACY_ROUTE,
  createProfileController,
  createProfilePageDefinition,
  isAwarenessProfileComplete,
  isCompleteProfile,
  normalizeAwarenessSummary,
  resolveVersion
}
