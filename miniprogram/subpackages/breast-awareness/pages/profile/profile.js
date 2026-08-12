const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getJourneyRepository } = require('../../../../repositories/journey-repository')
const { isAcceptedConsent } = require('../../../../domain/consent')
const {
  EXPERIENCE_MODES,
  buildAwarenessDiscussionChecklist,
  createDefaultAwarenessProfile,
  normalizeExperienceMode
} = require('../../../../domain/breast-awareness')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'

const AGE_OPTIONS = Object.freeze([
  { value: 'under-30', label: '30 岁以下' },
  { value: '30-39', label: '30–39 岁' },
  { value: '40-49', label: '40–49 岁' },
  { value: '50-59', label: '50–59 岁' },
  { value: '60-plus', label: '60 岁及以上' },
  { value: 'prefer-not-to-say', label: '暂不说明' }
])
const FAMILY_OPTIONS = Object.freeze({
  breastCancer: Object.freeze([
    { value: 'none', label: '没有或不清楚' },
    { value: 'first-degree', label: '一级亲属有' },
    { value: 'other-relative', label: '其他亲属有' },
    { value: 'unknown', label: '暂不清楚' }
  ]),
  ovarianCancer: Object.freeze([
    { value: 'none', label: '没有或不清楚' },
    { value: 'yes', label: '有' },
    { value: 'unknown', label: '暂不清楚' }
  ]),
  knownPathogenicVariant: Object.freeze([
    { value: 'no', label: '没有或不清楚' },
    { value: 'yes', label: '有已知变异' },
    { value: 'unknown', label: '暂不清楚' }
  ])
})

function success(data) { return { ok: true, data } }
function failure(message, extra = {}) { return { ok: false, error: { message }, ...extra } }
function optionLabel(options, value) { return (options.find((item) => item.value === value) || {}).label || '暂不说明' }
function safeProfile(profile) {
  return profile && typeof profile === 'object' && profile.familyHistory && typeof profile.familyHistory === 'object'
    ? profile
    : createDefaultAwarenessProfile(0)
}
function profileLabels(profile) {
  return {
    ageBand: optionLabel(AGE_OPTIONS, profile.ageBand),
    breastCancer: optionLabel(FAMILY_OPTIONS.breastCancer, profile.familyHistory.breastCancer),
    ovarianCancer: optionLabel(FAMILY_OPTIONS.ovarianCancer, profile.familyHistory.ovarianCancer),
    knownPathogenicVariant: optionLabel(FAMILY_OPTIONS.knownPathogenicVariant, profile.familyHistory.knownPathogenicVariant)
  }
}
async function invoke(repository, method, args, message) {
  try {
    if (!repository || typeof repository[method] !== 'function') return failure(message)
    const result = await repository[method](...(args || []))
    return result && typeof result.ok === 'boolean' ? result : failure(message)
  } catch {
    return failure(message)
  }
}

function createAwarenessProfileDefinition(options = {}) {
  const journeyRepository = options.journeyRepository || getJourneyRepository()
  const wxApi = options.wxApi || (typeof wx === 'undefined' ? null : wx)
  const initialProfile = createDefaultAwarenessProfile(0)

  function redirectToOnboarding() {
    try {
      if (wxApi && typeof wxApi.reLaunch === 'function') wxApi.reLaunch({ url: ONBOARDING_ROUTE })
    } catch {}
  }

  async function authorize(preview) {
    const profileReadError = '暂时没能确认本机隐私状态，请重新加载。'
    const profileResult = await invoke(
      journeyRepository,
      'getProfile',
      [],
      profileReadError
    )
    if (!profileResult.ok) return failure(profileReadError)
    if (!isAcceptedConsent(profileResult.data && profileResult.data.consent)) {
      redirectToOnboarding()
      return failure('请先完成本机隐私确认，再查看日常关注资料。', { redirectToOnboarding: true })
    }
    const modeReadError = '暂时没能读取使用方向，请重新加载。'
    const modeResult = await invoke(
      journeyRepository,
      'getExperienceMode',
      [],
      modeReadError
    )
    if (!modeResult.ok) return failure(modeReadError)
    if (!EXPERIENCE_MODES.includes(modeResult.data)) {
      return failure('使用方向资料不正确，请重新加载。')
    }
    const normalizedMode = normalizeExperienceMode(modeResult.data)
    if (!normalizedMode.ok) return failure('使用方向资料不正确，请重新加载。')
    return success({
      mode: normalizedMode.data,
      isReadOnly: preview || normalizedMode.data === 'care-journey'
    })
  }

  const definition = {
    data: {
      viewState: 'loading', errorMessage: '', actionNotice: '', isReadOnly: false,
      isSavingProfile: false, awarenessProfile: initialProfile,
      profileLabels: profileLabels(initialProfile), discussionChecklist: [],
      ageOptions: AGE_OPTIONS, familyOptions: FAMILY_OPTIONS
    },
    onLoad(query = {}) {
      this._awarenessProfilePreview = query.preview === '1'
      this.setData({ isReadOnly: this._awarenessProfilePreview })
      return definition.loadProfile.call(this)
    },
    async loadProfile() {
      this.setData({ viewState: 'loading', errorMessage: '', actionNotice: '' })
      const authorization = await authorize(this._awarenessProfilePreview === true)
      if (!authorization.ok) {
        this.setData({
          viewState: authorization.redirectToOnboarding ? 'redirecting' : 'error',
          errorMessage: authorization.error.message
        })
        return authorization
      }
      const result = await invoke(journeyRepository, 'getAwarenessProfile', [], '暂时没能读取日常关注资料，请重新加载。')
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return result
      }
      const awarenessProfile = safeProfile(result.data)
      this.setData({
        viewState: 'ready', isReadOnly: authorization.data.isReadOnly,
        awarenessProfile, profileLabels: profileLabels(awarenessProfile),
        discussionChecklist: buildAwarenessDiscussionChecklist(awarenessProfile)
      })
      return result
    },
    onRetry() { return definition.loadProfile.call(this) },
    onAgeChange(event) {
      if (this.data.isReadOnly) return
      const option = AGE_OPTIONS[Number(event && event.detail && event.detail.value)]
      if (!option) return
      const awarenessProfile = { ...this.data.awarenessProfile, ageBand: option.value }
      this.setData({
        awarenessProfile, profileLabels: profileLabels(awarenessProfile),
        discussionChecklist: buildAwarenessDiscussionChecklist(awarenessProfile), actionNotice: ''
      })
    },
    onFamilyChange(event) {
      if (this.data.isReadOnly) return
      const field = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.field
      const optionsForField = FAMILY_OPTIONS[field]
      const option = optionsForField && optionsForField[Number(event && event.detail && event.detail.value)]
      if (!option) return
      const awarenessProfile = {
        ...this.data.awarenessProfile,
        familyHistory: { ...this.data.awarenessProfile.familyHistory, [field]: option.value }
      }
      this.setData({
        awarenessProfile, profileLabels: profileLabels(awarenessProfile),
        discussionChecklist: buildAwarenessDiscussionChecklist(awarenessProfile), actionNotice: ''
      })
    },
    async onSaveProfile() {
      if (this.data.isSavingProfile) return failure('正在保存资料。')
      this.setData({ isSavingProfile: true, actionNotice: '' })
      const authorization = await authorize(this._awarenessProfilePreview === true)
      if (!authorization.ok) {
        this.setData({ isSavingProfile: false, actionNotice: authorization.error.message })
        return authorization
      }
      if (authorization.data.isReadOnly) {
        const readOnly = failure('当前资料为只读，不可修改。')
        this.setData({ isSavingProfile: false, isReadOnly: true, actionNotice: readOnly.error.message })
        return readOnly
      }
      const profile = this.data.awarenessProfile
      const result = await invoke(
        journeyRepository,
        'saveAwarenessProfile',
        [{ ageBand: profile.ageBand, familyHistory: profile.familyHistory }],
        '日常关注资料没有保存成功，请再试一次。'
      )
      if (!result.ok) {
        this.setData({ isSavingProfile: false, actionNotice: result.error.message })
        return result
      }
      const awarenessProfile = safeProfile(result.data)
      this.setData({
        isSavingProfile: false, awarenessProfile, profileLabels: profileLabels(awarenessProfile),
        discussionChecklist: buildAwarenessDiscussionChecklist(awarenessProfile), actionNotice: '已保存到当前设备。'
      })
      return result
    }
  }
  return definition
}

if (typeof Page === 'function') Page(withFontSizePreference(createAwarenessProfileDefinition()))

module.exports = { createAwarenessProfileDefinition }
