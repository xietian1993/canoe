const test = require('node:test')
const assert = require('node:assert/strict')

const {
  classifyPetGesture,
  normalizePetInteraction,
  normalizePetInteractionContext,
  createPetInteractionState,
  queuePetInteraction,
  markPetReplyShown,
  completePetMotion,
  dismissPetInteraction
} = require('../../miniprogram/domain/pet-interaction')

const headTap = {
  interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
}
const scarfTap = {
  interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null
}

test('gesture classification honors long-press, stroke, and rejection boundaries', () => {
  assert.deepEqual(classifyPetGesture({ durationMs: 600, deltaXRpx: 12, deltaYRpx: 12 }), {
    interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null
  })
  assert.deepEqual(classifyPetGesture({ durationMs: 120, deltaXRpx: 24, deltaYRpx: 24 }), {
    interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'right'
  })
  assert.deepEqual(classifyPetGesture({ durationMs: 120, deltaXRpx: -24, deltaYRpx: -24 }), {
    interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'left'
  })
  assert.equal(classifyPetGesture({ durationMs: 500, deltaXRpx: 20, deltaYRpx: 30 }), null)
  assert.equal(classifyPetGesture({ durationMs: 1100, deltaXRpx: 50, deltaYRpx: 0 }), null)
  assert.equal(classifyPetGesture({ durationMs: 200, deltaXRpx: 121, deltaYRpx: 0 }), null)
})

test('interaction normalization allows supported zones and items while rejecting unknown values', () => {
  assert.deepEqual(normalizePetInteraction(headTap), headTap)
  assert.deepEqual(normalizePetInteraction({
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  }), {
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  })
  assert.deepEqual(normalizePetInteraction(scarfTap), scarfTap)

  for (const itemId of ['leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin']) {
    assert.deepEqual(normalizePetInteraction({
      interactionType: 'item', hitZone: null, itemId, direction: null
    }), {
      interactionType: 'item', hitZone: null, itemId, direction: null
    })
  }

  assert.equal(normalizePetInteraction({
    interactionType: 'tap', hitZone: 'tail', itemId: null, direction: null
  }), null)
  assert.equal(normalizePetInteraction({
    interactionType: 'item', hitZone: null, itemId: 'unknown-item', direction: null
  }), null)
})

test('interaction context exposes only the privacy-safe allowlist', () => {
  const context = normalizePetInteractionContext({
    nickname: '阿福',
    interactionType: 'tap',
    hitZone: 'head',
    itemId: null,
    stageId: 'check-waiting',
    taskState: 'today',
    feelingId: 'calm',
    timeBand: 'morning',
    recordCount: 3,
    note: '不应被复制',
    labelSnapshot: '不应被复制',
    reminderId: 'rmd_private'
  })

  assert.deepEqual(context, {
    nickname: '阿福',
    interactionType: 'tap',
    hitZone: 'head',
    itemId: null,
    stageId: 'check-waiting',
    taskState: 'today',
    feelingId: 'calm',
    timeBand: 'morning',
    recordCount: 3
  })
  assert.deepEqual(Object.keys(context), [
    'nickname', 'interactionType', 'hitZone', 'itemId', 'stageId', 'taskState', 'feelingId', 'timeBand', 'recordCount'
  ])
})

test('interaction state queues one follow-up and promotes it after motion completes', () => {
  const idle = createPetInteractionState()
  const first = queuePetInteraction(idle, headTap)
  assert.equal(first.phase, 'reacting')
  assert.equal(first.active.hitZone, 'head')

  const queued = queuePetInteraction(first, scarfTap)
  assert.equal(queued.active.hitZone, 'head')
  assert.equal(queued.queued.hitZone, 'scarf')

  const next = completePetMotion(queued)
  assert.equal(next.phase, 'reacting')
  assert.equal(next.active.hitZone, 'scarf')
  assert.equal(next.queued, null)
})

test('interaction state replaces a third input, replies, becomes quiet, and dismisses cleanly', () => {
  const bodyTap = {
    interactionType: 'tap', hitZone: 'body', itemId: null, direction: null
  }
  const first = queuePetInteraction(createPetInteractionState(), headTap)
  const second = queuePetInteraction(first, scarfTap)
  const third = queuePetInteraction(second, bodyTap)
  const reply = markPetReplyShown(first)
  const longPress = queuePetInteraction(createPetInteractionState(), {
    interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null
  })
  const quiet = completePetMotion(longPress)

  assert.equal(third.queued.hitZone, 'body')
  assert.equal(reply.phase, 'replying')
  assert.equal(quiet.phase, 'quiet')
  assert.deepEqual(dismissPetInteraction(third), createPetInteractionState())
})

test('a new interaction replaces the visible reply instead of queueing behind its old motion', () => {
  const reply = markPetReplyShown(queuePetInteraction(createPetInteractionState(), headTap))
  const replacement = queuePetInteraction(reply, scarfTap)

  assert.equal(replacement.phase, 'reacting')
  assert.equal(replacement.active.hitZone, 'scarf')
  assert.equal(replacement.queued, null)
})
