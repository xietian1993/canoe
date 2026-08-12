const test = require('node:test')
const assert = require('node:assert/strict')

const {
  PUBLIC_METHODS,
  unavailableRepository
} = require('../../miniprogram/repositories/pet-repository')

test('runtime pet repository exposes reply sequence methods and keeps them safely unavailable outside WeChat', async () => {
  const repository = unavailableRepository()

  assert.equal(PUBLIC_METHODS.includes('getAwarenessSummary'), true)
  assert.equal(PUBLIC_METHODS.includes('getPetReplySequence'), true)
  assert.equal(PUBLIC_METHODS.includes('advancePetReplySequence'), true)
  assert.equal((await repository.getAwarenessSummary()).error.code, 'RUNTIME_UNAVAILABLE')
  assert.equal((await repository.getPetReplySequence('home-direct')).error.code, 'RUNTIME_UNAVAILABLE')
  assert.equal((await repository.advancePetReplySequence('home-direct', 'encourage-1')).error.code, 'RUNTIME_UNAVAILABLE')
})
