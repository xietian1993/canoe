const test = require('node:test')
const assert = require('node:assert/strict')

const {
  PET_LEVEL_THRESHOLDS,
  derivePetLevel,
  effectivePetLevel,
  normalizePetLevel
} = require('../../miniprogram/domain/pet-growth')

test('pet level is derived from retained growth milestones', () => {
  assert.equal(derivePetLevel(0), 1)
  assert.equal(derivePetLevel(1), 2)
  assert.equal(derivePetLevel(3), 3)
  assert.equal(derivePetLevel(200), PET_LEVEL_THRESHOLDS.length)
  assert.equal(derivePetLevel(-1), 1)
})

test('a cached level never drops and can unlock future same-level content', () => {
  assert.equal(effectivePetLevel(3, 8), 8)
  assert.equal(effectivePetLevel(45, 2), derivePetLevel(45))
  assert.equal(normalizePetLevel('8'), 1)
})
