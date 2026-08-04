const test = require('node:test')
const assert = require('node:assert/strict')

const {
  isTreatmentCelebrationKey,
  selectTreatmentCelebration
} = require('../../miniprogram/domain/treatment-celebration')

test('selects first, half and final once without celebrating skipped endings', () => {
  assert.equal(selectTreatmentCelebration({ completedCount: 1, totalCount: 6, isCompletionAction: true, seen: [] }).kind, 'first')
  assert.equal(selectTreatmentCelebration({ completedCount: 3, totalCount: 6, isCompletionAction: true, seen: ['first'] }).kind, 'half')
  assert.equal(selectTreatmentCelebration({ completedCount: 6, totalCount: 6, remainingCount: 0, isCompletionAction: true, seen: ['first', 'half'] }).kind, 'final')
  assert.equal(selectTreatmentCelebration({ completedCount: 5, totalCount: 6, remainingCount: 0, endedBy: 'cancelled', seen: [] }), null)
})

test('uses ordinary feedback only for an uncelebrated completion and summary only for backfill', () => {
  assert.equal(selectTreatmentCelebration({ completedCount: 2, totalCount: 6, isCompletionAction: true, seen: [] }).kind, 'ordinary')
  assert.equal(selectTreatmentCelebration({ completedCount: 2, totalCount: 6, isCompletionAction: false, seen: [] }), null)
  assert.equal(selectTreatmentCelebration({ isHistoryBackfill: true, completedCount: 2, totalCount: 6, seen: [] }).kind, 'static-summary')
  assert.equal(selectTreatmentCelebration({ isHistoryBackfill: true, completedCount: 2, totalCount: 6, seen: ['static-summary'] }), null)
})

test('keys ordinary acknowledgement by occurrence while milestones remain per plan', () => {
  const ordinary = selectTreatmentCelebration({
    occurrenceId: 'toc_tpl_plan00001_0002',
    completedCount: 2,
    totalCount: 6,
    isCompletionAction: true,
    seen: ['first', 'occurrence:toc_tpl_plan00001_0001']
  })
  assert.deepEqual(ordinary, {
    kind: 'ordinary',
    key: 'occurrence:toc_tpl_plan00001_0002'
  })
  assert.equal(selectTreatmentCelebration({
    occurrenceId: 'toc_tpl_plan00001_0002',
    completedCount: 2,
    totalCount: 6,
    isCompletionAction: true,
    seen: ['occurrence:toc_tpl_plan00001_0002']
  }), null)
  assert.deepEqual(selectTreatmentCelebration({
    occurrenceId: 'toc_tpl_plan00001_0003',
    completedCount: 3,
    totalCount: 6,
    isCompletionAction: true,
    seen: ['first']
  }), { kind: 'half', key: 'half' })
})

test('accepts every canonical occurrence id in an acknowledgement key and nothing extra', () => {
  assert.equal(isTreatmentCelebrationKey('occurrence:toc_tpl_Upper-Case_0001'), true)
  assert.equal(isTreatmentCelebrationKey('occurrence:toc_tpl_A_b-12345678_42'), true)
  assert.equal(isTreatmentCelebrationKey('occurrence:toc_tpl_Upper-Case_0001:extra'), false)
  assert.equal(isTreatmentCelebrationKey('occurrence:toc_tpl_Upper-Case_0000'), false)
  assert.equal(isTreatmentCelebrationKey('occurrence:toc_tpl_short_0001'), false)
})
