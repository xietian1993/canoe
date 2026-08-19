const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { derivePetRewards, normalizePetNickname } = require('../../domain/pet-companion')
const { derivePetRoomItems, groupPetRoomItems } = require('../../domain/pet-room')
const { getPetRepository } = require('../../repositories/pet-repository')
const { publishPublicReducedMotion } = require('../../services/public-ui-preferences')

function safeResult(result, fallbackMessage) {
  if (result && result.ok === true) return result
  if (result && result.error && typeof result.error.message === 'string') return result
  return { ok: false, error: { code: 'REQUEST_FAILED', message: fallbackMessage } }
}

async function invoke(repository, method, args, fallbackMessage) {
  try {
    if (!repository || typeof repository[method] !== 'function') throw new Error('Repository unavailable')
    return safeResult(await repository[method](...args), fallbackMessage)
  } catch (error) {
    return { ok: false, error: { code: 'REQUEST_FAILED', message: fallbackMessage } }
  }
}

function createPetProfileController(options = {}) {
  const petRepository = options.petRepository
  return {
    async load() {
      const profile = await invoke(petRepository, 'getProfile', [], '暂时没能读取宠物资料。')
      if (!profile.ok) return profile
      const progress = await invoke(petRepository, 'getProgress', [], '暂时没能读取宠物成长。')
      if (!progress.ok) return progress
      const recordCount = progress.data.processedEventIds.length
      const level = Number.isSafeInteger(progress.data.level) && progress.data.level >= 1
        ? progress.data.level
        : undefined
      const rewards = derivePetRewards(recordCount, level)
      const roomGroups = groupPetRoomItems(derivePetRoomItems(recordCount, level))
      return {
        ok: true,
        data: {
          profile: profile.data,
          recordCount,
          level,
          rewards,
          roomGroups,
          welcomeUnlocked: rewards.some((item) => item.id === 'gentle-welcome' && item.unlocked)
        }
      }
    },

    async save(input) {
      const nickname = normalizePetNickname(input && input.nickname)
      if (!nickname.ok) return nickname
      if (!input || typeof input.reducedMotion !== 'boolean') {
        return { ok: false, error: { code: 'INVALID_PET_PROFILE', message: '请重新选择动态设置。' } }
      }
      return invoke(petRepository, 'saveProfile', [{
        nickname: nickname.data,
        reducedMotion: input.reducedMotion
      }], '宠物资料没有保存成功，请再试一次。')
    }
  }
}

function callNavigateBack() {
  try {
    if (typeof wx !== 'undefined' && typeof wx.navigateBack === 'function') {
      wx.navigateBack({ delta: 1 })
      return true
    }
  } catch (error) {
    return false
  }
  return false
}

function createPetProfilePageDefinition(options = {}) {
  const getRepository = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const getAppInstance = typeof options.getApp === 'function'
    ? options.getApp
    : () => (typeof getApp === 'function' ? getApp() : null)
  const navigateBack = typeof options.navigateBack === 'function' ? options.navigateBack : callNavigateBack
  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      nickname: '小舟',
      reducedMotion: false,
      recordCount: 0,
      level: 1,
      rewards: derivePetRewards(0, 1),
      roomGroups: groupPetRoomItems(derivePetRoomItems(0, 1)),
      welcomeUnlocked: false,
      isSaving: false,
      saveNotice: ''
    },

    onShow() {
      this.loadProfile()
    },

    async loadProfile() {
      this.setData({ viewState: 'loading', errorMessage: '' })
      const result = await createPetProfileController({ petRepository: getRepository() }).load()
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      this.setData({
        viewState: 'ready',
        nickname: result.data.profile.nickname,
        reducedMotion: result.data.profile.reducedMotion,
        recordCount: result.data.recordCount,
        level: result.data.level,
        rewards: result.data.rewards,
        roomGroups: result.data.roomGroups,
        welcomeUnlocked: result.data.welcomeUnlocked,
        saveNotice: ''
      })
    },

    onRetry() {
      this.loadProfile()
    },

    onNicknameInput(event) {
      this.setData({ nickname: event?.detail?.value || '', saveNotice: '' })
    },

    onReducedMotionChange(event) {
      this.setData({ reducedMotion: Boolean(event?.detail?.value), saveNotice: '' })
    },

    async onSave() {
      if (this.data.isSaving) return
      this.setData({ isSaving: true, saveNotice: '' })
      const result = await createPetProfileController({ petRepository: getRepository() }).save({
        nickname: this.data.nickname,
        reducedMotion: this.data.reducedMotion
      })
      if (!result.ok) {
        this.setData({ isSaving: false, saveNotice: result.error.message })
        return result
      }
      this.setData({
        isSaving: false,
        nickname: result.data.nickname,
        reducedMotion: result.data.reducedMotion,
        saveNotice: '已保存在当前设备。'
      })
      publishPublicReducedMotion(getAppInstance(), result.data.reducedMotion)
      return result
    },

    onBack() {
      navigateBack()
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createPetProfilePageDefinition()))

module.exports = {
  createPetProfileController,
  createPetProfilePageDefinition
}
