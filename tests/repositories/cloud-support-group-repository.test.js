const test = require('node:test')
const assert = require('node:assert/strict')

const { createCloudSupportGroupRepository } = require('../../miniprogram/repositories/cloud-support-group-repository')
const { composeJourneyRepository } = require('../../miniprogram/repositories/journey-repository')

test('cloud support-group repository sends only named actions and validates envelopes', async () => {
  const calls = []
  const wxApi = {
    cloud: {
      callFunction(options) {
        calls.push({ name: options.name, data: options.data })
        options.success({ result: { ok: true, data: options.data.action === 'list'
          ? { sameHospital: [], sameCity: [], sameStage: [] }
          : null } })
      }
    }
  }
  const repository = createCloudSupportGroupRepository({ wxApi, functionName: 'support-group' })

  assert.deepEqual(await repository.getSupportGroupMembership(), { ok: true, data: null })
  assert.deepEqual(await repository.listSupportGroupMembers(), { ok: true, data: { sameHospital: [], sameCity: [], sameStage: [] } })
  await repository.saveSupportGroupMembership({ alias: '小满' })
  await repository.leaveSupportGroupMembership()

  assert.deepEqual(calls.map((call) => call.data.action), ['getSelf', 'list', 'save', 'leave'])
  assert.equal(calls.every((call) => call.name === 'support-group'), true)
  assert.deepEqual(calls[2].data.membership, { alias: '小满' })
})

test('cloud repository fails closed and composes only the support-group methods', async () => {
  const cloud = createCloudSupportGroupRepository({ wxApi: {}, functionName: 'support-group' })
  assert.equal((await cloud.listSupportGroupMembers()).error.code, 'CLOUD_UNAVAILABLE')

  const local = {
    supportGroupMode: 'local',
    getProfile: () => 'local-profile',
    getSupportGroupMembership: () => 'local-membership'
  }
  const composed = composeJourneyRepository(local, cloud)
  assert.equal(composed.supportGroupMode, 'cloud')
  assert.equal(composed.getProfile(), 'local-profile')
  assert.notEqual(composed.getSupportGroupMembership, local.getSupportGroupMembership)
})
