const test = require('node:test')
const assert = require('node:assert/strict')

const {
  normalizePetReplySequence,
  selectOrderedPetFragment
} = require('../../miniprogram/domain/pet-reply-sequence')

const ordinaryFragments = [
  { id: 'ordinary-1', text: '暖意一' },
  { id: 'ordinary-2', text: '暖意二' }
]
const encouragementFragments = [
  { id: 'encourage-1', text: '鼓励一' },
  { id: 'encourage-2', text: '鼓励二' }
]

test('ordered selector uses ordinary replies for the first two interactions in declaration order', () => {
  const first = selectOrderedPetFragment({
    ordinaryFragments,
    encouragementFragments,
    interactionCount: 1,
    cursor: 0,
    lastFragmentId: null
  })
  const second = selectOrderedPetFragment({
    ordinaryFragments,
    encouragementFragments,
    interactionCount: 2,
    cursor: 0,
    lastFragmentId: first.data.fragment.id
  })

  assert.equal(first.data.fragment.id, 'ordinary-1')
  assert.equal(first.data.tier, 'ordinary')
  assert.equal(second.data.fragment.id, 'ordinary-2')
  assert.equal(second.data.tier, 'ordinary')
})

test('ordered selector uses encouragement replies from the third interaction in declaration order', () => {
  const third = selectOrderedPetFragment({
    ordinaryFragments,
    encouragementFragments,
    interactionCount: 3,
    cursor: 0,
    lastFragmentId: null
  })
  const fourth = selectOrderedPetFragment({
    ordinaryFragments,
    encouragementFragments,
    interactionCount: 4,
    cursor: 0,
    lastFragmentId: third.data.fragment.id
  })

  assert.equal(third.data.fragment.id, 'encourage-1')
  assert.equal(third.data.tier, 'encouragement')
  assert.equal(fourth.data.fragment.id, 'encourage-2')
  assert.equal(fourth.data.tier, 'encouragement')
})

test('ordered selector resumes after the last stable fragment id and wraps within its tier', () => {
  const selected = selectOrderedPetFragment({
    ordinaryFragments,
    encouragementFragments,
    interactionCount: 3,
    cursor: 0,
    lastFragmentId: 'encourage-2'
  })

  assert.equal(selected.data.fragment.id, 'encourage-1')
  assert.equal(selected.data.nextCursor, 0)
})

test('sequence normalization safely falls back for malformed state', () => {
  assert.deepEqual(normalizePetReplySequence({ cursor: -1, lastFragmentId: 42 }), {
    cursor: 0,
    lastFragmentId: null
  })
})
