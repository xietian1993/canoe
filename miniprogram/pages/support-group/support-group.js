const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { isAcceptedConsent } = require('../../domain/consent')
const { getCanonicalStage } = require('../../domain/journey-view-model')
const {
  MAX_GROUP_ALIAS_LENGTH,
  MAX_GROUP_HOSPITAL_LENGTH,
  MAX_GROUP_LOCATION_LENGTH,
  SUPPORT_GROUP_CONSENT_VERSION,
  SUPPORT_STATUSES,
  getSupportStatus,
  validateSupportGroupMembership
} = require('../../domain/support-group')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { NATIONAL_CITY_GROUPS, citiesForProvinceIndex } = require('../../data/national-cities')

const JOURNEY_ROUTE = '/pages/journey/journey'
const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'

function buildCityPickerRange(provinceIndex) {
  return [
    NATIONAL_CITY_GROUPS.map((item) => item.province),
    citiesForProvinceIndex(provinceIndex)
  ]
}

function formatCareLocation(province, city) {
  if (!province || !city) return ''
  return province === city ? city : `${province} ${city}`
}

function chooseHospitalWithWx() {
  return new Promise((resolve) => {
    try {
      if (typeof wx === 'undefined' || typeof wx.chooseLocation !== 'function') {
        resolve(null)
        return
      }
      wx.chooseLocation({
        success: (result) => resolve(result || null),
        fail: () => resolve(null)
      })
    } catch (error) {
      resolve(null)
    }
  })
}

const EXAMPLE_MEMBERS = Object.freeze([
  Object.freeze({ id: 'example-xiaoman', alias: '小满', statusId: 'share', example: true }),
  Object.freeze({ id: 'example-qinghe', alias: '青禾', statusId: 'encourage', example: true })
])

const MATCH_TYPES = Object.freeze([
  Object.freeze({ id: 'hospital', label: '同医院' }),
  Object.freeze({ id: 'city', label: '同城' }),
  Object.freeze({ id: 'stage', label: '同阶段' })
])

function emptyForm() {
  return {
    alias: '',
    location: '',
    hospital: '',
    statusId: '',
    displayConsent: false,
    visibilityCity: false,
    visibilityHospital: false
  }
}

function emptyMatchGroups() {
  return { hospital: [], city: [], stage: [] }
}

function failure(message) {
  return { ok: false, error: { message } }
}

function canEnterSupportGroup(profile) {
  return Boolean(profile)
    && Boolean(getCanonicalStage(profile.stageId))
    && isAcceptedConsent(profile.consent)
}

function decorateMember(member, stageLabel) {
  const status = getSupportStatus(member.statusId)
  const carePlaceLabel = [member.location, member.hospital].filter(Boolean).join(' · ')
  return {
    id: member.id || 'self',
    alias: member.alias,
    initial: Array.from(member.alias || '?')[0] || '?',
    statusLabel: status ? status.label : '',
    carePlaceLabel,
    stageLabel,
    self: member.self === true,
    example: member.example === true
  }
}

function buildMemberList(stage, membership, candidates, includeExamples = true) {
  if (!stage) return []
  const members = []
  if (membership && membership.stageId === stage.id) {
    members.push(decorateMember(Object.assign({ self: true }, membership), stage.label))
  }
  if (Array.isArray(candidates)) {
    return members.concat(candidates.map((member) => decorateMember(member, stage.label)))
  }
  return includeExamples
    ? members.concat(EXAMPLE_MEMBERS.map((member) => decorateMember(member, stage.label)))
    : members
}

function decorateMatchGroups(stage, matches) {
  const source = matches || {}
  return {
    hospital: (Array.isArray(source.sameHospital) ? source.sameHospital : []).slice(),
    city: (Array.isArray(source.sameCity) ? source.sameCity : []).slice(),
    stage: (Array.isArray(source.sameStage) ? source.sameStage : []).slice()
  }
}

function chooseInitialMatchType(groups) {
  if (groups.hospital.length) return 'hospital'
  if (groups.city.length) return 'city'
  return 'stage'
}

async function safelyCall(repository, method, args, message) {
  try {
    if (!repository || typeof repository[method] !== 'function') return failure(message)
    const result = await repository[method](...(args || []))
    if (result && (result.ok === true || result.ok === false)) return result
    return failure(message)
  } catch (error) {
    return failure(message)
  }
}

function createSupportGroupController(options) {
  const repository = options && options.repository
  return {
    async load() {
      const profileResult = await safelyCall(repository, 'getProfile', [], '暂时没能读取你的阶段，请重新加载。')
      if (!profileResult.ok) return profileResult
      if (!canEnterSupportGroup(profileResult.data)) {
        return { ok: true, data: { redirectToOnboarding: true } }
      }
      const membershipResult = await safelyCall(repository, 'getSupportGroupMembership', [], '暂时没能读取小组名单，请重新加载。')
      if (!membershipResult.ok) return membershipResult
      const stage = getCanonicalStage(profileResult.data.stageId)
      const membership = membershipResult.data && membershipResult.data.stageId === stage.id
        ? membershipResult.data
        : null
      const syncMode = repository && repository.supportGroupMode === 'cloud' ? 'cloud' : 'local'
      let matchData = { sameHospital: [], sameCity: [], sameStage: [] }
      let matchWarning = ''
      if (membership && repository && typeof repository.listSupportGroupMembers === 'function') {
        const matchesResult = await safelyCall(repository, 'listSupportGroupMembers', [], '暂时没能读取匹配成员，请稍后再试。')
        if (matchesResult.ok) matchData = matchesResult.data
        else matchWarning = matchesResult.error.message
      }
      const matchGroups = decorateMatchGroups(stage, matchData)
      const selectedMatchType = chooseInitialMatchType(matchGroups)
      const showExamples = syncMode !== 'cloud' || !membership
      return {
        ok: true,
        data: {
          redirectToOnboarding: false,
          stage,
          membership,
          syncMode,
          matchWarning,
          matchGroups,
          matchCounts: {
            hospital: matchGroups.hospital.length,
            city: matchGroups.city.length,
            stage: matchGroups.stage.length
          },
          selectedMatchType,
          members: buildMemberList(stage, membership, showExamples ? undefined : matchGroups[selectedMatchType], showExamples)
        }
      }
    },

    async join(input) {
      const validation = validateSupportGroupMembership(input)
      if (!validation.ok) return validation
      return safelyCall(repository, 'saveSupportGroupMembership', [input], '暂时没有加入成功，请再试一次。')
    },

    async leave() {
      return safelyCall(repository, 'leaveSupportGroupMembership', [], '暂时没有退出成功，请再试一次。')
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

function createSupportGroupPageDefinition(options) {
  const getRepository = options && typeof options.getRepository === 'function'
    ? options.getRepository
    : getJourneyRepository
  const confirmLeave = options && typeof options.confirmLeave === 'function'
    ? options.confirmLeave
    : () => new Promise((resolve) => {
      if (!callWx('showModal', {
        title: '退出安心小组？',
        content: '退出后，已保存的群内识别名、就诊地点、医院和展示选择会被移除。',
        confirmText: '确认退出',
        cancelText: '先留下',
        success: (result) => resolve(Boolean(result && result.confirm)),
        fail: () => resolve(false)
      })) resolve(false)
    })
  const chooseHospital = options && typeof options.chooseHospital === 'function'
    ? options.chooseHospital
    : chooseHospitalWithWx

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      inlineError: '',
      notice: '',
      stage: null,
      membership: null,
      members: [],
      syncMode: 'local',
      matchTypes: MATCH_TYPES,
      matchGroups: emptyMatchGroups(),
      matchCounts: { hospital: 0, city: 0, stage: 0 },
      selectedMatchType: 'stage',
      matchWarning: '',
      statuses: SUPPORT_STATUSES,
      locationPickerRange: buildCityPickerRange(0),
      locationPickerValue: [0, 0],
      maxAliasLength: MAX_GROUP_ALIAS_LENGTH,
      maxLocationLength: MAX_GROUP_LOCATION_LENGTH,
      maxHospitalLength: MAX_GROUP_HOSPITAL_LENGTH,
      form: emptyForm(),
      isSaving: false,
      isLeaving: false,
      isChoosingHospital: false
    },

    onShow() {
      if (this._skipReloadAfterHospitalPicker) {
        this._skipReloadAfterHospitalPicker = false
        return
      }
      this.loadGroup()
    },

    onHide() {
      if (this.data.isChoosingHospital) {
        this._skipReloadAfterHospitalPicker = true
      }
    },

    async loadGroup() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', errorMessage: '', inlineError: '', notice: '' })
      const result = await createSupportGroupController({ repository: getRepository() }).load()
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        callWx('reLaunch', { url: ONBOARDING_ROUTE })
        return
      }
      const membership = result.data.membership
      this.setData({
        viewState: 'ready',
        stage: result.data.stage,
        membership,
        members: result.data.members,
        syncMode: result.data.syncMode,
        matchGroups: result.data.matchGroups,
        matchCounts: result.data.matchCounts,
        selectedMatchType: result.data.selectedMatchType,
        matchWarning: result.data.matchWarning,
        form: membership
          ? {
              alias: membership.alias,
              location: membership.location || '',
              hospital: membership.hospital || '',
              statusId: membership.statusId,
              displayConsent: membership.consentVersion === SUPPORT_GROUP_CONSENT_VERSION,
              visibilityCity: membership.consentVersion === SUPPORT_GROUP_CONSENT_VERSION && membership.visibilityCity === true,
              visibilityHospital: membership.consentVersion === SUPPORT_GROUP_CONSENT_VERSION && membership.visibilityHospital === true
            }
          : emptyForm()
      })
    },

    onRetry() {
      this.loadGroup()
    },

    onAliasInput(event) {
      if (this.data.isSaving) return
      this.setData({
        form: Object.assign({}, this.data.form, { alias: event && event.detail ? event.detail.value : '' }),
        inlineError: '',
        notice: ''
      })
    },

    onLocationPick(event) {
      if (this.data.isSaving || this.data.isLeaving) return
      const value = event && event.detail && Array.isArray(event.detail.value) ? event.detail.value : []
      const provinceIndex = Number(value[0])
      const cityIndex = Number(value[1])
      const group = Number.isInteger(provinceIndex) ? NATIONAL_CITY_GROUPS[provinceIndex] : null
      const city = group && Number.isInteger(cityIndex) ? group.cities[cityIndex] : null
      if (!group || !city) return
      this.setData({
        form: Object.assign({}, this.data.form, {
          location: formatCareLocation(group.province, city),
          hospital: '',
          visibilityHospital: false
        }),
        locationPickerValue: [provinceIndex, cityIndex],
        inlineError: '',
        notice: ''
      })
    },

    onLocationColumnChange(event) {
      if (this.data.isSaving || this.data.isLeaving) return
      const column = Number(event && event.detail && event.detail.column)
      const value = Number(event && event.detail && event.detail.value)
      if (column !== 0 || !Number.isInteger(value) || !NATIONAL_CITY_GROUPS[value]) return
      this.setData({
        locationPickerRange: buildCityPickerRange(value),
        locationPickerValue: [value, 0]
      })
    },

    onLocationInput(event) {
      if (this.data.isSaving || this.data.isLeaving) return
      const location = event && event.detail ? event.detail.value : ''
      this.setData({
        form: Object.assign({}, this.data.form, { location }),
        inlineError: '',
        notice: ''
      })
    },

    async onChooseHospital() {
      if (this.data.isSaving || this.data.isLeaving || this.data.isChoosingHospital) return
      this.setData({ isChoosingHospital: true, inlineError: '', notice: '' })
      const result = await chooseHospital()
      const hospital = result && typeof result.name === 'string' ? result.name.trim() : ''
      if (!hospital) {
        this.setData({ isChoosingHospital: false })
        return
      }
      this.setData({
        isChoosingHospital: false,
        form: Object.assign({}, this.data.form, { hospital }),
        notice: '已填入所选医院名称；地图坐标不会保存到小组资料。'
      })
    },

    onHospitalInput(event) {
      if (this.data.isSaving || this.data.isLeaving) return
      this.setData({
        form: Object.assign({}, this.data.form, { hospital: event && event.detail ? event.detail.value : '' }),
        inlineError: '',
        notice: ''
      })
    },

    onStatusSelect(event) {
      if (this.data.isSaving) return
      const statusId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.statusId
      if (!getSupportStatus(statusId)) return
      this.setData({ form: Object.assign({}, this.data.form, { statusId }), inlineError: '', notice: '' })
    },

    onVisibilityChange(event) {
      if (this.data.isSaving) return
      const values = event && event.detail && Array.isArray(event.detail.value) ? event.detail.value : []
      this.setData({
        form: Object.assign({}, this.data.form, {
          displayConsent: values.includes('stage'),
          visibilityCity: values.includes('city'),
          visibilityHospital: values.includes('hospital')
        }),
        inlineError: '',
        notice: ''
      })
    },

    onMatchSelect(event) {
      const matchType = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.matchType
      if (!MATCH_TYPES.some((item) => item.id === matchType) || matchType === this.data.selectedMatchType) return
      this.setData({
        selectedMatchType: matchType,
        members: buildMemberList(this.data.stage, this.data.membership, this.data.matchGroups[matchType], false)
      })
    },

    async onJoin() {
      if (this.data.isSaving || !this.data.stage) return
      const input = Object.assign({}, this.data.form, { stageId: this.data.stage.id })
      const validation = validateSupportGroupMembership(input)
      if (!validation.ok) {
        this.setData({ inlineError: validation.error.message, notice: '' })
        return
      }
      this.setData({ isSaving: true, inlineError: '', notice: '' })
      const result = await createSupportGroupController({ repository: getRepository() }).join(input)
      if (!result.ok) {
        this.setData({ isSaving: false, inlineError: result.error.message })
        return
      }
      await this.loadGroup()
      this.setData({
        isSaving: false,
        notice: this.data.syncMode === 'cloud'
          ? '已同步到云端真实名单，只会按你勾选的范围展示。'
          : '已加入本机验证名单。启用云环境前，这些信息不会同步给其他病友。'
      })
    },

    async onLeave() {
      if (this.data.isLeaving || !this.data.membership || !(await confirmLeave())) return
      this.setData({ isLeaving: true, inlineError: '', notice: '' })
      const result = await createSupportGroupController({ repository: getRepository() }).leave()
      if (!result.ok) {
        this.setData({ isLeaving: false, inlineError: result.error.message })
        return
      }
      this.setData({
        isLeaving: false,
        membership: null,
        members: buildMemberList(this.data.stage, null),
        matchGroups: emptyMatchGroups(),
        matchCounts: { hospital: 0, city: 0, stage: 0 },
        selectedMatchType: 'stage',
        form: emptyForm(),
        notice: this.data.syncMode === 'cloud' ? '已退出并删除云端名单记录。' : '已从本机验证名单退出。'
      })
    },

    onNavSelect(event) {
      if (event && event.detail && event.detail.id === 'journey') callWx('reLaunch', { url: JOURNEY_ROUTE })
    },

    onFuture() {
      callWx('showToast', { title: '下一阶段开放', icon: 'none' })
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createSupportGroupPageDefinition()))

module.exports = {
  NATIONAL_CITY_GROUPS,
  EXAMPLE_MEMBERS,
  MATCH_TYPES,
  JOURNEY_ROUTE,
  ONBOARDING_ROUTE,
  buildMemberList,
  buildCityPickerRange,
  decorateMatchGroups,
  canEnterSupportGroup,
  createSupportGroupController,
  createSupportGroupPageDefinition,
  formatCareLocation
}
