const test = require('node:test')
const assert = require('node:assert/strict')

const { PET_INTERACTION_FRAGMENTS } = require('../../miniprogram/content/pet-interaction-content')

const FORBIDDEN_COPY = /保证|治愈|一定会好|必须坚持|不能放弃|听医生的就行|做得不够|输|赢|药名|剂量|检查结果/
const REQUIRED_CONTEXT_IDS = [
  'tap-head', 'tap-body', 'tap-scarf', 'long-press', 'stroke',
  'leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin',
  'check-waiting', 'diagnosis-understanding', 'treatment-planning', 'preoperative-treatment',
  'surgery-recovery', 'radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life', 'calm',
  'afraid', 'sad', 'tired', 'quiet', 'stronger', 'reassured', 'okay'
]

test('interaction fragments have the reviewed schema, size, and safe text', () => {
  assert.equal(PET_INTERACTION_FRAGMENTS.length, 120)
  assert.equal(new Set(PET_INTERACTION_FRAGMENTS.map((item) => item.id)).size, PET_INTERACTION_FRAGMENTS.length)

  for (const item of PET_INTERACTION_FRAGMENTS) {
    assert.equal(Object.isFrozen(item), true)
    assert.deepEqual(Object.keys(item).sort(), ['contextId', 'id', 'scope', 'text'])
    assert.equal(typeof item.id, 'string')
    assert.equal(typeof item.scope, 'string')
    assert.equal(typeof item.contextId, 'string')
    assert.equal(typeof item.text, 'string')
    assert.match(item.text, /^[^。！？]{8,88}[。！？]$/)
    assert.equal(FORBIDDEN_COPY.test(item.text), false)
  }
})

test('interaction fragments cover every required touch, item, stage, and calm fallback', () => {
  for (const contextId of REQUIRED_CONTEXT_IDS) {
    assert.ok(PET_INTERACTION_FRAGMENTS.some((item) => item.contextId === contextId), `missing ${contextId}`)
  }

  for (const contextId of ['tap-head', 'tap-body', 'tap-scarf', 'long-press', 'stroke']) {
    assert.equal(PET_INTERACTION_FRAGMENTS.filter((item) => item.contextId === contextId).length, 8, `missing interaction coverage for ${contextId}`)
  }
  for (const contextId of ['leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin']) {
    assert.equal(PET_INTERACTION_FRAGMENTS.filter((item) => item.contextId === contextId).length, 6, `missing item coverage for ${contextId}`)
  }
  for (const contextId of REQUIRED_CONTEXT_IDS.slice(9, 17)) {
    assert.ok(PET_INTERACTION_FRAGMENTS.some((item) => item.contextId === contextId), `missing stage coverage for ${contextId}`)
  }
  for (const contextId of REQUIRED_CONTEXT_IDS.slice(18)) {
    assert.ok(PET_INTERACTION_FRAGMENTS.some((item) => item.scope === 'feeling' && item.contextId === contextId), `missing feeling coverage for ${contextId}`)
  }
  assert.ok(PET_INTERACTION_FRAGMENTS.filter((item) => item.contextId === 'calm').length >= 8)
})
