const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getJourneyRepository } = require('../../../../repositories/journey-repository')
const {
  buildAwarenessDiscussionChecklist,
  createDefaultAwarenessProfile
} = require('../../../../domain/breast-awareness')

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

function failure(message) { return { ok: false, error: { message } } }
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
  const initialProfile = createDefaultAwarenessProfile(0)
  const definition = {
    data: {
      viewState: 'loading', errorMessage: '', actionNotice: '', isReadOnly: false,
      isSavingProfile: false, awarenessProfile: initialProfile,
      profileLabels: profileLabels(initialProfile), discussionChecklist: [],
      ageOptions: AGE_OPTIONS, familyOptions: FAMILY_OPTIONS
    },
    onLoad(query = {}) {
      this.setData({ isReadOnly: query.preview === '1' })
      return definition.loadProfile.call(this)
    },
    async loadProfile() {
      this.setData({ viewState: 'loading', errorMessage: '', actionNotice: '' })
      const result = await invoke(journeyRepository, 'getAwarenessProfile', [], '暂时没能读取日常关注资料，请重新加载。')
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return result
      }
      const awarenessProfile = safeProfile(result.data)
      this.setData({
        viewState: 'ready', awarenessProfile, profileLabels: profileLabels(awarenessProfile),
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
      if (this.data.isReadOnly || this.data.isSavingProfile) return failure('当前资料不可修改。')
      this.setData({ isSavingProfile: true, actionNotice: '' })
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
