const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createPetProfileController,
  createPetProfilePageDefinition
} = require('../../miniprogram/pages/pet-profile/pet-profile')

function repository(overrides = {}) {
  return Object.assign({
    getProfile: async () => ({ ok: true, data: {
      schemaVersion: 1,
      nickname: '小舟',
      reducedMotion: false,
      createdAt: 1,
      updatedAt: 1
    } }),
    getProgress: async () => ({ ok: true, data: {
      schemaVersion: 1,
      processedEventIds: [
        'evt_20260801_profile123',
        'evt_20260802_profile123',
        'evt_20260803_profile123'
      ],
      createdAt: 1,
      updatedAt: 1
    } }),
    saveProfile: async (input) => ({ ok: true, data: { schemaVersion: 1, ...input, createdAt: 1, updatedAt: 2 } })
  }, overrides)
}

test('pet profile loads nickname, motion preference and unlocked rewards', async () => {
  const result = await createPetProfileController({ petRepository: repository() }).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.profile.nickname, '小舟')
  assert.equal(result.data.recordCount, 3)
  assert.deepEqual(result.data.rewards.filter((item) => item.unlocked).map((item) => item.id), [
    'gentle-nod',
    'leaf-plant'
  ])
  assert.deepEqual(result.data.roomGroups.map((group) => group.label), [
    '桌边日常',
    '墙面收纳',
    '厨房储物',
    '安静地面'
  ])
  assert.deepEqual(result.data.roomGroups[0].items.filter((item) => item.unlocked).map((item) => item.id), [
    'compact-desk',
    'desk-vase',
    'leaf-plant'
  ])
})

test('pet profile trims a valid Unicode nickname and persists reduced motion', async () => {
  const saves = []
  const controller = createPetProfileController({
    petRepository: repository({
      saveProfile: async (input) => { saves.push(input); return { ok: true, data: input } }
    })
  })

  const result = await controller.save({ nickname: '  🌿小叶  ', reducedMotion: true })
  assert.equal(result.ok, true)
  assert.deepEqual(saves, [{ nickname: '🌿小叶', reducedMotion: true }])
})

test('saving the profile immediately updates only the App public motion projection', async () => {
  const app = {
    globalData: {
      uiPreferences: { reducedMotion: false },
      privateSentinel: 'must remain unrelated'
    }
  }
  const definition = createPetProfilePageDefinition({
    getPetRepository: () => repository(),
    getApp: () => app
  })
  const page = {
    data: { ...structuredClone(definition.data), nickname: '阿福', reducedMotion: true },
    setData(patch) { Object.assign(this.data, patch) }
  }

  const result = await definition.onSave.call(page)

  assert.equal(result.ok, true)
  assert.deepEqual(app.globalData.uiPreferences, { reducedMotion: true })
  assert.equal(await app.globalData.uiPreferencesReady, true)
  assert.equal(app.globalData.privateSentinel, 'must remain unrelated')
  assert.doesNotMatch(JSON.stringify(app.globalData.uiPreferences), /阿福|nickname|createdAt|updatedAt/)
})

test('pet profile rejects an empty or overlong nickname before touching storage', async () => {
  let saves = 0
  const controller = createPetProfileController({
    petRepository: repository({ saveProfile: async () => { saves += 1; return { ok: true, data: {} } } })
  })

  assert.equal((await controller.save({ nickname: '', reducedMotion: false })).error.code, 'INVALID_PET_NICKNAME')
  assert.equal((await controller.save({ nickname: '一二三四五六七八九', reducedMotion: false })).error.code, 'INVALID_PET_NICKNAME')
  assert.equal(saves, 0)
})

test('pet profile page exposes rename, reduced motion, rewards and explicit virtual identity', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/pet-profile/pet-profile.wxml'), 'utf8')
  for (const copy of ['宠物名字', '减少动态', '已解锁', '还未解锁', '小屋陈设', '初始陈设', '虚拟电子宠物', '不是真人或医生', '只保存在当前设备']) {
    assert.match(source, new RegExp(copy))
  }
  assert.match(source, /<input[^>]*maxlength="8"/)
  assert.match(source, /<switch[^>]*bindchange="onReducedMotionChange"/)
  assert.match(source, /bindtap="onSave"/)
  assert.match(source, /wx:for="\{\{roomGroups\}\}"/)

  const definition = createPetProfilePageDefinition({ getPetRepository: () => repository() })
  assert.equal(definition.data.nickname, '小舟')
  assert.equal(definition.data.welcomeUnlocked, false)
  assert.match(source, /motion="\{\{welcomeUnlocked \? 'welcome' : 'breathe'\}\}"/)
})
