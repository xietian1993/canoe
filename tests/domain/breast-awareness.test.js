const test = require('node:test')
const assert = require('node:assert/strict')

const {
  AWARENESS_AGE_BANDS,
  AWARENESS_CONCERN_TYPES,
  DEFAULT_EXPERIENCE_MODE,
  EXPERIENCE_MODES,
  buildAwarenessDiscussionChecklist,
  createAwarenessObservation,
  createDefaultAwarenessProfile,
  normalizeExperienceMode,
  validateAwarenessObservation,
  validateAwarenessProfile
} = require('../../miniprogram/domain/breast-awareness')

test('experience mode defaults legacy users to the care journey and accepts only the two public modes', () => {
  assert.equal(DEFAULT_EXPERIENCE_MODE, 'care-journey')
  assert.deepEqual(EXPERIENCE_MODES, ['awareness', 'care-journey'])
  assert.deepEqual(normalizeExperienceMode(null), { ok: true, data: 'care-journey' })
  assert.deepEqual(normalizeExperienceMode('awareness'), { ok: true, data: 'awareness' })
  assert.equal(normalizeExperienceMode('treatment').ok, false)
})

test('awareness profile stores age bands and coarse family-history facts without a risk score', () => {
  const profile = createDefaultAwarenessProfile(100)
  assert.equal(validateAwarenessProfile(profile).ok, true)
  assert.deepEqual(AWARENESS_AGE_BANDS, ['under-30', '30-39', '40-49', '50-59', '60-plus', 'prefer-not-to-say'])

  const result = validateAwarenessProfile({
    schemaVersion: 1,
    ageBand: '40-49',
    familyHistory: {
      breastCancer: 'first-degree',
      ovarianCancer: 'none',
      knownPathogenicVariant: 'unknown'
    },
    createdAt: 100,
    updatedAt: 101
  })
  assert.equal(result.ok, true)
  assert.equal(validateAwarenessProfile({ ...profile, ageBand: '45' }).ok, false)
})

test('awareness observation accepts a small local note and rejects diagnostic fields or oversized text', () => {
  assert.ok(AWARENESS_CONCERN_TYPES.includes('new-lump'))
  const created = createAwarenessObservation({
    observedAt: '2026-08-08',
    concernType: 'new-lump',
    note: '想在下次就诊时问清楚。',
    nextStep: 'prepare-appointment'
  }, { id: 'obs_12345678', now: 100 })
  assert.equal(created.ok, true)
  assert.equal(validateAwarenessObservation(created.data).ok, true)
  assert.equal(validateAwarenessObservation({ ...created.data, diagnosis: '良性' }).ok, false)
  assert.equal(createAwarenessObservation({ ...created.data, note: '啊'.repeat(301) }, { id: 'obs_12345678', now: 100 }).ok, false)
})

test('discussion checklist changes only its questions for age and family history and never returns a risk label', () => {
  const profile = {
    schemaVersion: 1,
    ageBand: '40-49',
    familyHistory: {
      breastCancer: 'first-degree',
      ovarianCancer: 'yes',
      knownPathogenicVariant: 'unknown'
    },
    createdAt: 1,
    updatedAt: 1
  }
  const checklist = buildAwarenessDiscussionChecklist(profile)
  assert.equal(checklist.some((item) => item.includes('家族')), true)
  assert.equal(checklist.some((item) => /低风险|高风险|风险等级/.test(item)), false)
  assert.equal(checklist.every((item) => typeof item === 'string' && item.length > 0), true)
})
