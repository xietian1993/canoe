const test = require('node:test')
const assert = require('node:assert/strict')

const {
  CLEAR_CONFIRM_CONTENT,
  CLEAR_LOCAL_ERROR,
  createLocalDataClearController,
  requestClearConfirmation,
  requestReLaunch
} = require('../../miniprogram/services/local-data-clear')

test('shared local clear confirmation uses the calm explicit local-only contract', async () => {
  let modalOptions
  const confirmed = await requestClearConfirmation((options) => {
    modalOptions = options
    options.success({ confirm: false, cancel: true })
  })

  assert.equal(confirmed, false)
  assert.equal(modalOptions.confirmText, '确认清除')
  assert.equal(modalOptions.cancelText, '先保留')
  assert.equal(modalOptions.content, CLEAR_CONFIRM_CONTENT)
  assert.match(modalOptions.content, /治疗阶段/)
  assert.match(modalOptions.content, /隐私同意/)
  assert.match(modalOptions.content, /全部私密记录/)
  assert.match(modalOptions.content, /无法恢复/)
  assert.match(modalOptions.content, /只清除当前设备/)
})

test('shared clear controller cancels without touching storage and confirmed clear calls no profile writers', async () => {
  const calls = []
  let confirmed = false
  const repository = {
    clearLocalDemoData: async () => { calls.push('clear'); return { ok: true, data: null } },
    saveConsent: async () => { calls.push('consent'); throw new Error('must not write consent') },
    saveStage: async () => { calls.push('stage'); throw new Error('must not write stage') }
  }
  const controller = createLocalDataClearController({
    repository,
    confirm: async () => confirmed
  })

  assert.deepEqual(await controller.run(), { ok: true, data: { cancelled: true } })
  confirmed = true
  assert.deepEqual(await controller.run(), { ok: true, data: null })
  assert.deepEqual(calls, ['clear'])
})

test('shared clear controller converts rejected or malformed repository results to the calm retry error', async () => {
  const rejected = createLocalDataClearController({
    repository: { clearLocalDemoData: async () => { throw new Error('storage unavailable') } },
    confirm: async () => true
  })
  const malformed = createLocalDataClearController({
    repository: { clearLocalDemoData: async () => undefined },
    confirm: async () => true
  })

  for (const result of [await rejected.run(), await malformed.run()]) {
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'STORAGE_WRITE_FAILED')
    assert.equal(result.error.message, CLEAR_LOCAL_ERROR)
  }
})

test('awaitable relaunch observes native success, fail, throw, false and promise rejection', async () => {
  const route = '/pages/onboarding/onboarding'

  assert.equal(await requestReLaunch((options) => options.success(), route), true)
  assert.equal(await requestReLaunch((options) => options.fail(), route), false)
  assert.equal(await requestReLaunch(() => { throw new Error('navigation throw') }, route), false)
  assert.equal(await requestReLaunch(() => false, route), false)
  assert.equal(await requestReLaunch(() => Promise.reject(new Error('navigation rejected')), route), false)
  assert.equal(await requestReLaunch(() => Promise.resolve(true), route), true)
})
