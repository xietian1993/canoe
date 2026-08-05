const test = require('node:test')
const assert = require('node:assert/strict')

const {
  NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS,
  deriveFeelingPresentation,
  isNegativeEncouragementReplyId,
  normalizeNegativeEncouragementContext,
  selectNegativeEncouragementReply,
  shouldShowNegativeEncouragement
} = require('../../miniprogram/domain/pet-feeling-presentation')

const NOW = Date.UTC(2026, 7, 4, 12, 0, 0)

test('every supported feeling derives one exact stable presentation', () => {
  const expected = {
    afraid: ['concerned', true],
    sad: ['concerned', true],
    tired: ['quiet', true],
    quiet: ['quiet', true],
    calm: ['soft', false],
    reassured: ['soft', false],
    stronger: ['happy', false],
    okay: ['happy', false]
  }
  for (const [feelingId, [expression, needsEncouragement]] of Object.entries(expected)) {
    assert.deepEqual(deriveFeelingPresentation(feelingId), {
      expression,
      idleMotion: 'breathe',
      needsEncouragement
    })
  }
  for (const value of [null, undefined, '', 'unknown', '__proto__', 'constructor', 'toString', {}, 3]) {
    assert.deepEqual(deriveFeelingPresentation(value), {
      expression: 'neutral', idleMotion: 'breathe', needsEncouragement: false
    })
  }
})

test('negative encouragement is eligible on the third successful interaction', () => {
  for (const feelingId of ['afraid', 'sad', 'tired', 'quiet']) {
    assert.equal(shouldShowNegativeEncouragement({
      feelingId,
      successfulInteractionCount: 2,
      sessionShown: false,
      dialogueHistory: { entries: [] },
      now: NOW
    }), false)
    assert.equal(shouldShowNegativeEncouragement({
      feelingId,
      successfulInteractionCount: 3,
      sessionShown: false,
      dialogueHistory: { entries: [] },
      now: NOW
    }), true)
  }
})

test('positive feelings and a completed page session never trigger negative encouragement', () => {
  for (const feelingId of ['calm', 'reassured', 'stronger', 'okay', null]) {
    assert.equal(shouldShowNegativeEncouragement({
      feelingId,
      successfulInteractionCount: 3,
      sessionShown: false,
      dialogueHistory: { entries: [] },
      now: NOW
    }), false)
  }
  assert.equal(shouldShowNegativeEncouragement({
    feelingId: 'sad',
    successfulInteractionCount: 9,
    sessionShown: true,
    dialogueHistory: { entries: [] },
    now: NOW
  }), false)
})

test('encouragement becomes eligible exactly six hours after its last history entry', () => {
  const replyId = 'pe-negative-shared-1'
  assert.equal(isNegativeEncouragementReplyId(replyId), true)
  assert.equal(isNegativeEncouragementReplyId('pi-head-1'), false)

  for (const age of [0, NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS - 1]) {
    assert.equal(shouldShowNegativeEncouragement({
      feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false,
      dialogueHistory: { entries: [{ replyId, shownAt: NOW - age }] }, now: NOW
    }), false)
  }
  assert.equal(shouldShowNegativeEncouragement({
    feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false,
    dialogueHistory: { entries: [{ replyId, shownAt: NOW - NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS }] }, now: NOW
  }), true)
})

test('a future encouragement timestamp stays inside cooldown after clock rollback', () => {
  assert.equal(shouldShowNegativeEncouragement({
    feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false,
    dialogueHistory: {
      entries: [{ replyId: 'pe-negative-shared-1', shownAt: NOW + 1 }]
    },
    now: NOW
  }), false)
})

test('packed history entries participate in the six-hour encouragement cooldown', () => {
  const shownAt = NOW - 60 * 60 * 1000
  const packed = `seen_v2_${shownAt.toString(36)}-pe-negative-shared-2`
  assert.equal(shouldShowNegativeEncouragement({
    feelingId: 'afraid', successfulInteractionCount: 3, sessionShown: false,
    dialogueHistory: { entries: [{ replyId: packed, shownAt }] }, now: NOW
  }), false)
})

test('invalid counts, time, and history fail closed without throwing', () => {
  for (const input of [
    { feelingId: 'sad', successfulInteractionCount: -1, sessionShown: false, dialogueHistory: { entries: [] }, now: NOW },
    { feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false, dialogueHistory: null, now: NOW },
    { feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false, dialogueHistory: { entries: 'bad' }, now: NOW },
    { feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false, dialogueHistory: { entries: [] }, now: NaN }
  ]) assert.equal(shouldShowNegativeEncouragement(input), false)
})

test('malformed individual history entries fail closed without throwing', () => {
  for (const entry of [
    { replyId: 'pe-negative-shared-1' },
    { replyId: 'pe-negative-shared-1', shownAt: NaN },
    { replyId: 'seen_v2_bad', shownAt: NOW },
    { replyId: 3, shownAt: NOW }
  ]) {
    assert.equal(shouldShowNegativeEncouragement({
      feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false,
      dialogueHistory: { entries: [entry] }, now: NOW
    }), false)
  }
})

test('mixed malformed packed history and empty ordinary reply IDs fail closed', () => {
  const shownAt = NOW
  const mixedPacked = `seen_v2_bad_${shownAt.toString(36)}-pe-negative-shared-1`
  for (const entry of [
    { replyId: mixedPacked, shownAt },
    { replyId: '', shownAt }
  ]) {
    assert.equal(shouldShowNegativeEncouragement({
      feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false,
      dialogueHistory: { entries: [entry] },
      now: NOW + NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS
    }), false)
  }
})

test('encouragement selection uses only its four-field privacy allowlist', () => {
  const input = {
    nickname: '  小舟  ', feelingId: 'sad', interactionType: 'stroke', timeBand: 'evening',
    note: '私密备注', labelSnapshot: '私密检查名', dose: '私密剂量', result: '私密结果', phone: '13800138000'
  }
  assert.deepEqual(normalizeNegativeEncouragementContext(input), {
    nickname: '小舟', feelingId: 'sad', interactionType: 'stroke', timeBand: 'evening'
  })
  const result = selectNegativeEncouragementReply(input, { entries: [], now: NOW })
  assert.equal(result.ok, true)
  assert.match(result.data.replyId, /^pe-negative-[a-z]+-\d$/)
  assert.match(result.data.text, /^小舟，/)
  for (const privateValue of ['私密备注', '私密检查名', '私密剂量', '私密结果', '13800138000']) {
    assert.equal(JSON.stringify(result).includes(privateValue), false)
  }
})

test('encouragement replies skip complete IDs seen within seven days', () => {
  const context = { nickname: '小舟', feelingId: 'sad', interactionType: 'tap', timeBand: 'morning' }
  const first = selectNegativeEncouragementReply(context, { entries: [], now: NOW })
  const second = selectNegativeEncouragementReply(context, {
    entries: [{ replyId: first.data.replyId, shownAt: NOW - 60 * 1000 }], now: NOW
  })
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.notEqual(second.data.replyId, first.data.replyId)
})

test('an encouragement reply becomes selectable again exactly seven days later', () => {
  const context = { nickname: '小舟', feelingId: 'sad', interactionType: 'tap', timeBand: 'morning' }
  const first = selectNegativeEncouragementReply(context, { entries: [], now: NOW })
  const afterSevenDays = selectNegativeEncouragementReply(context, {
    entries: [{ replyId: first.data.replyId, shownAt: NOW - 7 * 24 * 60 * 60 * 1000 }],
    now: NOW
  })
  assert.equal(afterSevenDays.ok, true)
  assert.equal(afterSevenDays.data.replyId, first.data.replyId)
})

test('encouragement selection fails closed for positive feelings or exhausted candidates', () => {
  assert.equal(selectNegativeEncouragementReply({
    nickname: '小舟', feelingId: 'calm', interactionType: 'tap', timeBand: 'morning'
  }, { entries: [], now: NOW }).ok, false)

  const context = { nickname: '小舟', feelingId: 'quiet', interactionType: 'long-press', timeBand: 'evening' }
  const entries = []
  for (let index = 0; index < 6; index += 1) {
    const reply = selectNegativeEncouragementReply(context, { entries, now: NOW })
    assert.equal(reply.ok, true)
    entries.push({ replyId: reply.data.replyId, shownAt: NOW })
  }
  assert.deepEqual(selectNegativeEncouragementReply(context, { entries, now: NOW }), {
    ok: false,
    error: { code: 'NO_COMPATIBLE_NEGATIVE_ENCOURAGEMENT', message: '小舟会继续安静陪在这里。' }
  })
})

test('encouragement selection fails closed for mixed malformed packed history', () => {
  const context = { nickname: '小舟', feelingId: 'sad', interactionType: 'tap', timeBand: 'morning' }
  const shownAt = NOW - 60 * 1000
  const mixedPacked = `seen_v2_bad_${shownAt.toString(36)}-pe-negative-tender-1`
  assert.deepEqual(selectNegativeEncouragementReply(context, {
    entries: [{ replyId: mixedPacked, shownAt }], now: NOW
  }), {
    ok: false,
    error: { code: 'NO_COMPATIBLE_NEGATIVE_ENCOURAGEMENT', message: '小舟会继续安静陪在这里。' }
  })
})

test('encouragement selection fails closed without a history object', () => {
  const context = { nickname: '小舟', feelingId: 'sad', interactionType: 'tap', timeBand: 'morning' }
  const failure = {
    ok: false,
    error: { code: 'NO_COMPATIBLE_NEGATIVE_ENCOURAGEMENT', message: '小舟会继续安静陪在这里。' }
  }
  assert.doesNotThrow(() => selectNegativeEncouragementReply(context, null))
  assert.deepEqual(selectNegativeEncouragementReply(context, null), failure)
  assert.deepEqual(selectNegativeEncouragementReply(context), failure)
})
