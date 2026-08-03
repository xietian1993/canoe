const test = require('node:test')
const assert = require('node:assert/strict')

const { selectFeeling, SUPPORTED_FEELINGS } = require('../../miniprogram/domain/companion-state')

test('each supported feeling maps to fixed non-medical grounding care', () => {
  const expectedLabels = ['害怕', '难过', '疲惫', '只想安静一下', '平静', '安心', '有一点力量', '今天还不错']
  const expectedPoses = ['afraid', 'sad', 'tired', 'quiet', 'calm', 'reassured', 'stronger', 'okay']

  assert.deepEqual(SUPPORTED_FEELINGS.map((feeling) => feeling.label), expectedLabels)
  assert.deepEqual(SUPPORTED_FEELINGS.map((feeling) => feeling.pose), expectedPoses)
  assert.equal(new Set(SUPPORTED_FEELINGS.map((feeling) => feeling.pose)).size, 8)
  assert.equal(new Set(SUPPORTED_FEELINGS.map((feeling) => feeling.guidanceTitle)).size, 8)
  assert.equal(new Set(SUPPORTED_FEELINGS.map((feeling) => feeling.guidanceCopy)).size, 8)
  assert.equal(new Set(SUPPORTED_FEELINGS.map((feeling) => feeling.supportTitle)).size, 8)
  assert.equal(new Set(SUPPORTED_FEELINGS.map((feeling) => feeling.supportCopy)).size, 8)
  assert.equal(new Set(SUPPORTED_FEELINGS.map((feeling) => feeling.journeyCopy)).size, 8)
  for (const feeling of SUPPORTED_FEELINGS) {
    const result = selectFeeling(feeling.id)
    assert.equal(result.ok, true)
    assert.equal(result.data.includesDiagnosis, false)
    assert.equal(expectedPoses.includes(result.data.pose), true)
    assert.equal(result.data.copy.includes('诊断'), false)
    assert.equal(result.data.copy.includes('治疗'), false)
    assert.match(result.data.copy, /如果愿意|如果舒服/)
    assert.equal(typeof result.data.guidanceCopy, 'string')
    assert.equal(typeof result.data.supportTitle, 'string')
    assert.equal(typeof result.data.supportCopy, 'string')
    assert.match(result.data.assetPath, new RegExp(`/companion-${result.data.pose}\\.png$`))
  }
})

test('positive stable feelings offer gentle acknowledgement without demanding optimism', () => {
  for (const id of ['calm', 'reassured', 'stronger', 'okay']) {
    const result = selectFeeling(id)

    assert.equal(result.ok, true)
    assert.match(result.data.copy, /我在这里陪你/)
    assert.doesNotMatch(result.data.copy, /必须|应该|坚强|乐观/)
  }
})

test('each companion feeling exposes its low-stimulation journey motion profile', () => {
  const expected = {
    afraid: 'grounding',
    sad: 'grounding',
    tired: 'resting',
    quiet: 'resting',
    calm: 'steady',
    reassured: 'steady',
    stronger: 'uplifted',
    okay: 'uplifted'
  }

  for (const [feelingId, motionProfile] of Object.entries(expected)) {
    const result = selectFeeling(feelingId)
    assert.equal(result.ok, true)
    assert.equal(result.data.motionProfile, motionProfile)
  }
})

test('quiet feeling produces a genuinely quiet fixed response', () => {
  const result = selectFeeling('quiet')

  assert.equal(result.ok, true)
  assert.equal(result.data.id, 'quiet')
  assert.equal(result.data.label, '只想安静一下')
  assert.equal(result.data.pose, 'quiet')
  assert.equal(result.data.copy, '我在这里陪你。如果舒服，我们可以先不说话，只安静待一会儿。')
  assert.equal(result.data.guidanceTitle, '如果舒服，就安静待一会儿')
  assert.equal(result.data.journeyCopy, '安静陪你一会儿')
})

test('unsupported feelings are rejected without a generated fallback', () => {
  for (const value of ['', 'angry', null, undefined, {}]) {
    assert.deepEqual(selectFeeling(value), {
      ok: false,
      error: { code: 'INVALID_FEELING', message: '请选择一种现在的感受。' }
    })
  }
})

test('returned care data cannot mutate the deterministic feeling map', () => {
  const first = selectFeeling('afraid')
  first.data.copy = 'changed'
  first.data.motionProfile = 'changed'
  const second = selectFeeling('afraid')

  assert.notEqual(second.data.copy, 'changed')
  assert.notEqual(second.data.motionProfile, 'changed')
  assert.equal(Object.isFrozen(SUPPORTED_FEELINGS), true)
  assert.equal(Object.isFrozen(SUPPORTED_FEELINGS[0]), true)
})
