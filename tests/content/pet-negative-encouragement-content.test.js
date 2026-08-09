const test = require('node:test')
const assert = require('node:assert/strict')
const { PET_NEGATIVE_ENCOURAGEMENTS } = require('../../miniprogram/content/pet-negative-encouragement-content')

const NEGATIVE_IDS = new Set(['afraid', 'sad', 'tired', 'quiet'])
const FORBIDDEN = /保证|治愈|一定会好|振作|别难过|必须开心|必须坚持|不能放弃|做得不够|输|赢|药名|剂量|检查结果/

test('negative encouragement copy is frozen, complete, and medically safe', () => {
  assert.equal(Object.isFrozen(PET_NEGATIVE_ENCOURAGEMENTS), true)
  assert.equal(PET_NEGATIVE_ENCOURAGEMENTS.length, 12)
  assert.equal(new Set(PET_NEGATIVE_ENCOURAGEMENTS.map((item) => item.id)).size, 12)
  for (const item of PET_NEGATIVE_ENCOURAGEMENTS) {
    assert.equal(Object.isFrozen(item), true)
    assert.equal(Object.isFrozen(item.feelingIds), true)
    assert.deepEqual(Object.keys(item).sort(), ['feelingIds', 'id', 'text'])
    assert.match(item.id, /^negative-[a-z]+-\d$/)
    assert.ok(item.text.length >= 8 && item.text.length <= 52)
    assert.equal(FORBIDDEN.test(item.text), false)
    assert.ok(item.feelingIds.length >= 2)
    assert.equal(item.feelingIds.every((id) => NEGATIVE_IDS.has(id)), true)
  }
})

test('negative feeling encouragement includes the requested warm and steady phrases', () => {
  const texts = new Set(PET_NEGATIVE_ENCOURAGEMENTS.map((item) => item.text))
  assert.equal(texts.has('别怕，这条路上，你从来不是一个人。'), true)
  assert.equal(texts.has('勇敢不是不害怕，而是即便害怕，依然选择向前。'), true)
  assert.equal(texts.has('照顾自己，温暖他人。'), true)
})

test('each negative feeling has six reviewed candidates', () => {
  for (const feelingId of NEGATIVE_IDS) {
    assert.equal(PET_NEGATIVE_ENCOURAGEMENTS.filter((item) => item.feelingIds.includes(feelingId)).length, 6)
  }
})
