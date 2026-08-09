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
  dismissPetInteraction,
  selectPetInteractionReply
} = require('../../miniprogram/domain/pet-interaction')
const { PET_INTERACTION_FRAGMENTS } = require('../../miniprogram/content/pet-interaction-content')

const headTap = {
  interactionType: 'tap', hitZone: 'head', itemId: null, direction: null
}
const scarfTap = {
  interactionType: 'tap', hitZone: 'scarf', itemId: null, direction: null
}
const NOW = Date.UTC(2026, 7, 3, 9, 0, 0)

function headTapContext(overrides = {}) {
  return {
    nickname: '  阿福  ',
    interactionType: 'tap',
    hitZone: 'head',
    itemId: null,
    direction: null,
    stageId: 'check-waiting',
    taskState: 'today',
    feelingId: 'calm',
    timeBand: 'morning',
    recordCount: 3,
    ...overrides
  }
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

test('gesture classification rejects move-away-return paths by their maximum excursion', () => {
  assert.equal(classifyPetGesture({
    durationMs: 700,
    deltaXRpx: 0,
    deltaYRpx: 0,
    maxDeltaXRpx: 20,
    maxDeltaYRpx: 0
  }), null)
  assert.equal(classifyPetGesture({
    durationMs: 300,
    deltaXRpx: 50,
    deltaYRpx: 0,
    maxDeltaXRpx: 121,
    maxDeltaYRpx: 0
  }), null)
  assert.deepEqual(classifyPetGesture({
    durationMs: 300,
    deltaXRpx: 50,
    deltaYRpx: 0,
    maxDeltaXRpx: 80,
    maxDeltaYRpx: 10
  }), {
    interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'right'
  })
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

test('journey avatar taps normalize without leaking a hit zone or item identifier', () => {
  assert.deepEqual(normalizePetInteraction({
    interactionType: 'journey-tap',
    hitZone: null,
    itemId: null,
    direction: null,
    projectData: { stageName: '不应被复制' }
  }), {
    interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null
  })
  assert.equal(normalizePetInteraction({
    interactionType: 'journey-tap', hitZone: 'head', itemId: null, direction: null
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

test('the exact nine-field stroke context remains valid when normalized at both page and selector boundaries', () => {
  const pageContext = normalizePetInteractionContext({
    nickname: '阿福',
    interactionType: 'stroke',
    hitZone: 'body',
    itemId: null,
    direction: 'left',
    stageId: 'check-waiting',
    taskState: 'today',
    feelingId: 'calm',
    timeBand: 'morning',
    recordCount: 3
  })

  assert.deepEqual(normalizePetInteractionContext(pageContext), pageContext)
  assert.equal(selectPetInteractionReply(pageContext, { entries: [], now: NOW }).ok, true)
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

test('interaction reply starts with the normalized local nickname and is one complete response', () => {
  const result = selectPetInteractionReply(headTapContext(), { entries: [], now: NOW })

  assert.equal(result.ok, true)
  assert.match(result.data.text, /^阿福，/)
  assert.equal(result.data.fragmentIds.length, 1)
  assert.match(result.data.text, /^阿福，[^。！？]{8,88}[。！？]$/)
  assert.match(result.data.replyId, /^pi-[A-Za-z0-9-]+$/)
  assert.ok(result.data.replyId.length < 240)
})

test('direct pet interactions include the requested encouragement tones and stay safe', () => {
  assert.equal(PET_INTERACTION_FRAGMENTS.length, 120)
  const texts = new Set(PET_INTERACTION_FRAGMENTS.map((item) => item.text))
  for (const text of [
    '每一个日出，都是生命给你的温柔拥抱。',
    '勇敢不是不害怕，而是即便害怕，依然选择向前。',
    '花开有期，恢复的路也可以一步一步走。',
    '向阳而生，破茧成蝶。',
    '照顾自己，温暖他人。'
  ]) {
    assert.equal(texts.has(text), true, text)
  }
  for (const fragment of PET_INTERACTION_FRAGMENTS) {
    assert.doesNotMatch(fragment.text, /免疫良药|自我痊愈力|离康复的明天更近|治愈自己/)
  }
})

test('direct interaction prefers encouragement matched to the selected feeling', () => {
  const result = selectPetInteractionReply(headTapContext({ feelingId: 'afraid' }), { entries: [], now: NOW })
  const fragment = PET_INTERACTION_FRAGMENTS.find((item) => item.id === result.data.fragmentIds[0])

  assert.equal(result.ok, true)
  assert.equal(fragment.scope, 'feeling')
  assert.equal(fragment.contextId, 'afraid')
})

test('home direct interactions without a feeling use the persistent ordinary and encouragement pools in order', () => {
  const context = headTapContext({ feelingId: null, scene: 'home-direct', interactionCount: 1 })
  const first = selectPetInteractionReply(context, {
    entries: [],
    now: NOW,
    sequence: { cursor: 0, lastFragmentId: null }
  })
  const third = selectPetInteractionReply({ ...context, interactionCount: 3 }, {
    entries: [],
    now: NOW,
    sequence: { cursor: 0, lastFragmentId: null }
  })

  assert.equal(first.ok, true)
  assert.deepEqual(first.data.fragmentIds, ['interaction-head-1'])
  assert.equal(third.ok, true)
  assert.deepEqual(third.data.fragmentIds, ['generic-calm-1'])
})

test('home direct ordered replies skip a phrase seen within seven days without leaving its tier', () => {
  const context = headTapContext({ feelingId: null, scene: 'home-direct', interactionCount: 1 })
  const first = selectPetInteractionReply(context, {
    entries: [],
    now: NOW,
    sequence: { cursor: 0, lastFragmentId: null }
  })
  const next = selectPetInteractionReply(context, {
    entries: [{ replyId: first.data.replyId, shownAt: NOW - 60 * 1000 }],
    now: NOW,
    sequence: { cursor: 0, lastFragmentId: null }
  })

  assert.equal(next.ok, true)
  assert.deepEqual(next.data.fragmentIds, ['interaction-head-2'])
})

test('interaction reply skips a complete reply seen within seven days', () => {
  const first = selectPetInteractionReply(headTapContext(), { entries: [], now: NOW })
  const second = selectPetInteractionReply(headTapContext(), {
    entries: [{ replyId: first.data.replyId, shownAt: NOW - 60 * 1000 }],
    now: NOW
  })

  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.notEqual(second.data.replyId, first.data.replyId)
})

test('interaction reply is eligible again exactly seven days after it was shown', () => {
  const first = selectPetInteractionReply(headTapContext(), { entries: [], now: NOW })
  const afterSevenDays = selectPetInteractionReply(headTapContext(), {
    entries: [{ replyId: first.data.replyId, shownAt: NOW - 7 * 24 * 60 * 60 * 1000 }],
    now: NOW
  })

  assert.equal(first.ok, true)
  assert.equal(afterSevenDays.ok, true)
  assert.equal(afterSevenDays.data.replyId, first.data.replyId)
})

test('interaction reply fails closed after all compatible complete replies are exhausted', () => {
  const entries = []
  let result = selectPetInteractionReply(headTapContext(), { entries, now: NOW })
  for (let index = 0; index < PET_INTERACTION_FRAGMENTS.length && result.ok; index += 1) {
    entries.push({ replyId: result.data.replyId, shownAt: NOW })
    result = selectPetInteractionReply(headTapContext(), { entries, now: NOW })
  }

  assert.deepEqual(result, {
    ok: false,
    error: { code: 'NO_COMPATIBLE_PET_INTERACTION_REPLY', message: '阿福会先安静陪在这里。' }
  })
})

test('interaction replies ignore private page fields and never echo them', () => {
  const safe = headTapContext({ nickname: '小舟' })
  const privateFields = headTapContext({
    nickname: '小舟',
    note: '私密备注',
    labelSnapshot: '私密标签',
    dose: '私密剂量',
    result: '私密结果',
    treatmentPlan: '私密计划',
    wechatNickname: '微信名称',
    phone: '13800138000'
  })
  const safeContext = normalizePetInteractionContext(safe)
  const privateContext = normalizePetInteractionContext(privateFields)
  const safeReply = selectPetInteractionReply(safe, { entries: [], now: NOW })
  const privateReply = selectPetInteractionReply(privateFields, { entries: [], now: NOW })

  assert.deepEqual(privateContext, safeContext)
  assert.deepEqual(privateReply, safeReply)
  for (const privateValue of ['私密备注', '私密标签', '私密剂量', '私密结果', '私密计划', '微信名称', '13800138000']) {
    assert.equal(privateReply.data.text.includes(privateValue), false)
    assert.equal(privateReply.data.replyId.includes(privateValue), false)
  }
})
