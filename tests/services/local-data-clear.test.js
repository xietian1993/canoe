const test = require('node:test')
const assert = require('node:assert/strict')

const {
  CLEAR_CONFIRM_CONTENT,
  CLEAR_LOCAL_ERROR,
  PET_INTERACTION_HINT_KEY,
  createLocalDataClearController,
  requestClearConfirmation,
  requestReLaunch
} = require('../../miniprogram/services/local-data-clear')

const PENDING = Symbol('pending')

function settleWithoutHanging(promise) {
  return Promise.race([
    promise,
    new Promise((resolve) => setImmediate(() => resolve(PENDING)))
  ])
}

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
  assert.match(modalOptions.content, /自定义感受标签/)
  assert.match(modalOptions.content, /最近一次陪伴感受/)
  assert.match(modalOptions.content, /电子宠物的名字、成长和陪伴记录/)
  assert.match(modalOptions.content, /旧版本留下的本机名单/)
  assert.match(modalOptions.content, /治疗日历/)
  assert.match(modalOptions.content, /治疗方案和周期日历/)
  assert.match(modalOptions.content, /完成反馈状态/)
  assert.match(modalOptions.content, /未来安排/)
  assert.match(modalOptions.content, /睡眠记录/)
  assert.match(modalOptions.content, /体重记录/)
  assert.match(modalOptions.content, /提醒偏好/)
  assert.match(modalOptions.content, /手机系统日历中的事项不会自动删除/)
  assert.match(modalOptions.content, /迁移和同步状态/)
  assert.match(modalOptions.content, /操作引导状态/)
  assert.match(modalOptions.content, /当前版本不上传跨用户数据/)
  assert.match(modalOptions.content, /无法恢复/)
  assert.match(modalOptions.content, /删除当前设备/)
})

test('shared confirmation observes promise results and keeps the first callback or promise settlement', async () => {
  const rejected = Promise.reject(new Error('modal rejected'))
  rejected.catch(() => {})
  const cases = [
    { label: 'promise confirm', showModal: () => Promise.resolve({ confirm: true }), expected: true },
    { label: 'promise cancel', showModal: () => Promise.resolve({ confirm: false, cancel: true }), expected: false },
    { label: 'promise rejection', showModal: () => rejected, expected: false },
    {
      label: 'generic thenable confirm',
      showModal: () => ({ then(resolve) { resolve({ confirm: true }) } }),
      expected: true
    },
    { label: 'malformed promise value', showModal: () => Promise.resolve(true), expected: false },
    { label: 'explicit false', showModal: () => false, expected: false },
    { label: 'synchronous throw', showModal: () => { throw new Error('modal throw') }, expected: false },
    {
      label: 'callback wins before promise',
      showModal(options) {
        options.success({ confirm: true })
        return Promise.resolve({ confirm: false, cancel: true })
      },
      expected: true
    },
    {
      label: 'callback cancellation wins before promise',
      showModal(options) {
        options.success({ confirm: false, cancel: true })
        return Promise.resolve({ confirm: true })
      },
      expected: false
    },
    {
      label: 'promise wins before later callback',
      showModal(options) {
        setImmediate(() => options.success({ confirm: false, cancel: true }))
        return Promise.resolve({ confirm: true })
      },
      expected: true
    }
  ]

  for (const scenario of cases) {
    const outcome = await settleWithoutHanging(requestClearConfirmation(scenario.showModal))
    assert.notEqual(outcome, PENDING, `${scenario.label} did not settle`)
    assert.equal(outcome, scenario.expected, scenario.label)
  }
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

test('confirmed all-local clear removes and verifies the one-time pet interaction hint', async () => {
  const values = new Map([[PET_INTERACTION_HINT_KEY, true]])
  const controller = createLocalDataClearController({
    repository: { clearLocalDemoData: async () => ({ ok: true, data: null }) },
    confirm: async () => true,
    getWxApi: () => ({
      getStorageSync: (key) => values.get(key),
      removeStorageSync: (key) => values.delete(key)
    })
  })

  assert.equal(PET_INTERACTION_HINT_KEY, 'canoe:v1:pet-interaction-hint-seen')
  assert.deepEqual(await controller.run(), { ok: true, data: null })
  assert.equal(values.has(PET_INTERACTION_HINT_KEY), false)
  assert.match(CLEAR_CONFIRM_CONTENT, /宠物互动提示状态/)
})

test('all-local clear reports failure when the pet interaction hint remains after removal', async () => {
  const controller = createLocalDataClearController({
    repository: { clearLocalDemoData: async () => ({ ok: true, data: null }) },
    confirm: async () => true,
    getWxApi: () => ({
      getStorageSync: () => true,
      removeStorageSync: () => {}
    })
  })

  const result = await controller.run()
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED')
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
