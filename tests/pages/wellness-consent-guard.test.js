const test = require('node:test')
const assert = require('node:assert/strict')

const { withFontSizePreference } = require('../../miniprogram/services/with-font-size-preference')
const { createWellnessRecordPageDefinition } = require('../../miniprogram/subpackages/wellness/pages/record/record')
const { createWellnessTrendsPageDefinition } = require('../../miniprogram/subpackages/wellness/pages/trends/trends')
const { createWellnessRemindersPageDefinition } = require('../../miniprogram/subpackages/wellness/pages/reminders/reminders')

const NOW = new Date(2026, 7, 12, 9, 0).getTime()

function pageFor(definition) {
  const page = {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
  for (const [key, value] of Object.entries(definition)) {
    if (typeof value === 'function') page[key] = value
  }
  return page
}

function countedRepository(counter) {
  return new Proxy({}, {
    get(_target, method) {
      return async () => {
        counter[method] = (counter[method] || 0) + 1
        return { ok: true, data: [] }
      }
    }
  })
}

function definitionsFor(journeyResult, calls, redirects) {
  const journey = { getProfile: async () => journeyResult }
  const wellness = countedRepository(calls.wellness)
  const pet = countedRepository(calls.pet)
  const shared = {
    getJourneyRepository: () => journey,
    getWellnessRepository: () => wellness,
    reLaunch: (options) => redirects.push(options.url),
    now: () => NOW
  }
  return [
    ['record', withFontSizePreference(createWellnessRecordPageDefinition({ ...shared, getPetRepository: () => pet }))],
    ['trends', createWellnessTrendsPageDefinition({ ...shared, selectCanvas: () => { throw new Error('must not draw') } })],
    ['reminders', createWellnessRemindersPageDefinition(shared)]
  ]
}

for (const [scenario, journeyResult] of [
  ['missing profile', { ok: true, data: null }],
  ['withdrawn consent', { ok: true, data: { consent: { accepted: false, version: 'v1', updatedAt: NOW } } }],
  ['profile read failure', { ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'read failed' } }]
]) {
  test(`direct wellness routes reject ${scenario} before repository or pet access`, async () => {
    for (const [name, definition] of definitionsFor(journeyResult, { wellness: {}, pet: {} }, [])) {
      const calls = { wellness: {}, pet: {} }
      const redirects = []
      const directDefinition = definitionsFor(journeyResult, calls, redirects).find(([candidate]) => candidate === name)[1]
      const result = await directDefinition.onLoad.call(pageFor(directDefinition), { type: 'sleep' })

      assert.equal(result.ok, false, name)
      assert.equal(result.error.code, 'WELLNESS_CONSENT_REQUIRED', name)
      assert.deepEqual(redirects, ['/pages/onboarding/onboarding'], name)
      assert.deepEqual(calls.wellness, {}, name)
      assert.deepEqual(calls.pet, {}, name)
    }
  })
}

test('wellness share hooks stay static and do not read health repositories', () => {
  const calls = { wellness: {}, pet: {} }
  const redirects = []
  for (const [name, definition] of definitionsFor({ ok: true, data: null }, calls, redirects)) {
    const shared = definition.onShareAppMessage.call(pageFor(definition))
    assert.deepEqual(shared, {
      title: '轻舟陪伴｜乳腺健康记录与温和科普',
      path: '/pages/onboarding/onboarding',
      imageUrl: '/assets/companion/companion-neutral.png'
    }, name)
  }
  assert.deepEqual(calls, { wellness: {}, pet: {} })
  assert.deepEqual(redirects, [])
})
