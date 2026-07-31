const test = require('node:test')
const assert = require('node:assert/strict')

const { latestPrivateRecord } = require('../../miniprogram/pages/journey/journey')

function validRecord(overrides = {}) {
  return Object.assign({
    id: '100-1',
    createdAt: 100,
    stageId: 'surgery-recovery',
    moodId: 'worried',
    note: '今天慢慢来。',
    visibility: 'private'
  }, overrides)
}

test('journey preview ignores a newer malformed private record and keeps the newest valid private record', () => {
  const valid = validRecord()
  const malformedNewer = validRecord({
    id: '200-1',
    createdAt: 200,
    stageId: 'not-a-stage'
  })

  assert.equal(latestPrivateRecord([valid, malformedNewer]), valid)
})

test('journey preview rejects malformed private timestamps before selecting the latest valid record', () => {
  const valid = validRecord()
  const invalidNegativeTime = validRecord({ id: '300-1', createdAt: -1 })
  const invalidFractionalTime = validRecord({ id: '301-1', createdAt: 301.5 })
  const invalidUnsafeTime = validRecord({ id: '302-1', createdAt: Number.MAX_SAFE_INTEGER + 1 })

  assert.equal(latestPrivateRecord([invalidNegativeTime, valid, invalidFractionalTime, invalidUnsafeTime]), valid)
})
