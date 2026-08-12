const test = require('node:test')
const assert = require('node:assert/strict')

const {
  PUBLIC_METHODS,
  getWellnessRepository,
  unavailableRepository
} = require('../../miniprogram/subpackages/wellness/repositories/wellness-repository')

const EXPECTED_METHODS = [
  'listSleepSessions', 'getSleepSession', 'createSleepSession', 'updateSleepSession', 'deleteSleepSession',
  'listWeightRecords', 'getWeightRecord', 'upsertWeightRecord',
  'getPreferences', 'savePreferences', 'updatePreferredWeightUnit', 'clearLocalWellnessData'
]

test('public wellness facade exposes the complete stable method inventory', () => {
  assert.deepEqual(PUBLIC_METHODS, EXPECTED_METHODS)
  assert.deepEqual(Object.keys(unavailableRepository()), EXPECTED_METHODS)
})

test('every unavailable wellness method resolves RUNTIME_UNAVAILABLE without throwing', async () => {
  for (const method of EXPECTED_METHODS) {
    const result = await unavailableRepository()[method]('ignored')
    assert.equal(result.ok, false, method)
    assert.equal(result.error.code, 'RUNTIME_UNAVAILABLE', method)
  }

  const repository = getWellnessRepository()
  assert.equal((await repository.listSleepSessions()).error.code, 'RUNTIME_UNAVAILABLE')
})
