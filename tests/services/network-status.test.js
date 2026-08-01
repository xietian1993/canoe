const test = require('node:test')
const assert = require('node:assert/strict')

const {
  OFFLINE_NOTICE,
  UNKNOWN_NOTICE,
  startNetworkStatusMonitor
} = require('../../miniprogram/services/network-status')

test('network monitor reports offline, recovers online and unregisters the same listener', () => {
  const notices = []
  let listener
  let removed
  const stop = startNetworkStatusMonitor({
    getNetworkType({ success }) { success({ networkType: 'none' }) },
    onNetworkStatusChange(callback) { listener = callback },
    offNetworkStatusChange(callback) { removed = callback }
  }, (notice) => notices.push(notice))

  assert.equal(notices[0], OFFLINE_NOTICE)
  listener({ isConnected: true })
  assert.equal(notices.at(-1), '')
  stop()
  assert.equal(removed, listener)
})

test('network monitor gives a calm explicit fallback when status lookup fails', () => {
  const notices = []
  startNetworkStatusMonitor({
    getNetworkType({ fail }) { fail() }
  }, (notice) => notices.push(notice))

  assert.deepEqual(notices, [UNKNOWN_NOTICE])
})
