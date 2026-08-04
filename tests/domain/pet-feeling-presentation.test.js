const test = require('node:test')
const assert = require('node:assert/strict')

const {
  NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS,
  deriveFeelingPresentation,
  isNegativeEncouragementReplyId,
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
