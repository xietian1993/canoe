const test = require('node:test')
const assert = require('node:assert/strict')

const PET_PROFILE_KEY = 'canoe:v1:pet-profile'

function loadRegisteredApp(wxApi) {
  const filename = require.resolve('../miniprogram/app')
  const repositoryModules = [
    require.resolve('../miniprogram/repositories/pet-repository'),
    require.resolve('../miniprogram/repositories/local-pet-repository'),
    require.resolve('../miniprogram/services/storage')
  ]
  const previousApp = global.App
  const previousWx = global.wx
  let definition = null
  try {
    global.App = (candidate) => { definition = candidate }
    global.wx = wxApi
    delete require.cache[filename]
    for (const dependency of repositoryModules) delete require.cache[dependency]
    require(filename)
  } finally {
    if (previousApp === undefined) delete global.App
    else global.App = previousApp
    if (previousWx === undefined) delete global.wx
    else global.wx = previousWx
    delete require.cache[filename]
    for (const dependency of repositoryModules) delete require.cache[dependency]
  }
  return definition
}

function storageApi(readProfile) {
  return {
    getStorageSync(key) { return key === PET_PROFILE_KEY ? readProfile() : undefined },
    setStorageSync() {},
    removeStorageSync() {}
  }
}

test('production App projects only reducedMotion from the private pet profile', async () => {
  const appDefinition = loadRegisteredApp(storageApi(() => ({
    schemaVersion: 1,
    nickname: '不能进入公开投影',
    reducedMotion: true,
    createdAt: 10,
    updatedAt: 20
  })))
  assert.ok(appDefinition)
  const app = {
    ...appDefinition,
    globalData: {
      uiPreferences: { ...appDefinition.globalData.uiPreferences },
      uiPreferencesReady: appDefinition.globalData.uiPreferencesReady
    }
  }
  await app.onLaunch()

  assert.deepEqual(app.globalData.uiPreferences, { reducedMotion: true })
  assert.equal(await app.globalData.uiPreferencesReady, true)
  assert.deepEqual(Object.keys(app.globalData).sort(), ['uiPreferences', 'uiPreferencesReady'])
  assert.doesNotMatch(JSON.stringify(app.globalData), /nickname|createdAt|updatedAt|不能进入公开投影/)
})

test('production App fails safe and refreshes the public projection when shown again', async () => {
  const states = [new Error('read failed'), {
    schemaVersion: 1,
    nickname: '小舟',
    reducedMotion: true,
    createdAt: 1,
    updatedAt: 2
  }]
  const appDefinition = loadRegisteredApp(storageApi(() => {
    const next = states.shift()
    if (next instanceof Error) throw next
    return next
  }))
  const app = {
    ...appDefinition,
    globalData: {
      uiPreferences: { ...appDefinition.globalData.uiPreferences },
      uiPreferencesReady: appDefinition.globalData.uiPreferencesReady
    }
  }

  await app.onLaunch()
  assert.deepEqual(app.globalData.uiPreferences, { reducedMotion: false })
  assert.equal(await app.globalData.uiPreferencesReady, false)
  await app.onShow()
  assert.deepEqual(app.globalData.uiPreferences, { reducedMotion: true })
  assert.equal(await app.globalData.uiPreferencesReady, true)
})

test('a slower launch refresh cannot overwrite or resolve behind a newer onShow refresh', async () => {
  const { createAppDefinition } = require('../miniprogram/app')
  const pending = []
  const app = createAppDefinition({
    petRepository: {
      getProfile: () => new Promise((resolve) => pending.push(resolve))
    }
  })

  const launch = app.onLaunch()
  const show = app.onShow()
  pending[1]({ ok: true, data: { reducedMotion: true } })
  assert.equal(await show, true)
  pending[0]({ ok: true, data: { reducedMotion: false } })

  assert.equal(await launch, true)
  assert.deepEqual(app.globalData.uiPreferences, { reducedMotion: true })
  assert.equal(await app.globalData.uiPreferencesReady, true)
})

test('an explicit profile save projection supersedes an older pending App refresh', async () => {
  const { createAppDefinition } = require('../miniprogram/app')
  const { publishPublicReducedMotion } = require('../miniprogram/services/public-ui-preferences')
  let resolveProfile
  const app = createAppDefinition({
    petRepository: {
      getProfile: () => new Promise((resolve) => { resolveProfile = resolve })
    }
  })

  const launch = app.onLaunch()
  assert.equal(publishPublicReducedMotion(app, true), true)
  resolveProfile({ ok: true, data: { reducedMotion: false } })

  assert.equal(await launch, true)
  assert.deepEqual(app.globalData.uiPreferences, { reducedMotion: true })
  assert.equal(await app.globalData.uiPreferencesReady, true)
})
