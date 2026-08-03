const test = require('node:test')
const assert = require('node:assert/strict')

const {
  migrateLegacyJourneyRecord
} = require('../../miniprogram/domain/legacy-health-event-migration')
const { createCustomMood } = require('../../miniprogram/domain/moods')
const { isStoredHealthEvent } = require('../../miniprogram/domain/health-event')

test('legacy record migration is deterministic and lossless', () => {
  const old = {
    id: '1785637200000-1',
    createdAt: 1785637200000,
    stageId: 'radio-chemo-adjuvant',
    moodId: 'calm',
    note: '今天慢一点',
    visibility: 'private'
  }
  const first = migrateLegacyJourneyRecord(old)

  assert.deepEqual(migrateLegacyJourneyRecord(old), first)
  assert.equal(first.eventType, 'emotion')
  assert.equal(first.legacySourceId, old.id)
  assert.equal(first.items[0].labelSnapshot, '平静')
  assert.equal(first.note, old.note)
  assert.equal(first.occurredAt, old.createdAt)
  assert.equal(isStoredHealthEvent(first), true)
})

test('migration preserves custom mood snapshots and rejects malformed public records', () => {
  const mood = createCustomMood('今天有希望')
  const migrated = migrateLegacyJourneyRecord({
    id: '1785637200000-2',
    createdAt: 1785637200000,
    stageId: 'long-term-recovery',
    moodId: mood.id,
    moodLabel: mood.label,
    note: '',
    visibility: 'private'
  })

  assert.equal(migrated.details.moodId, mood.id)
  assert.equal(migrated.items[0].labelSnapshot, mood.label)
  assert.equal(migrateLegacyJourneyRecord({ ...migrated, visibility: 'public' }), null)
})
