const test = require('node:test')
const assert = require('node:assert/strict')

const {
  buildProgressTimeline,
  insertProgressTimelineRecord
} = require('../../miniprogram/domain/progress-timeline')
const { createCustomMood } = require('../../miniprogram/domain/moods')

function localTimestamp(year, monthIndex, day, hour, minute) {
  return new Date(year, monthIndex, day, hour, minute, 0, 0).getTime()
}

function record(overrides = {}) {
  return Object.assign({
    id: '100-1',
    createdAt: 100,
    stageId: 'surgery-recovery',
    moodId: 'calm',
    note: '',
    visibility: 'private'
  }, overrides)
}

test('timeline filters invalid and non-private records, maps labels, and sorts newest first', () => {
  const olderAt = localTimestamp(2026, 6, 31, 8, 5)
  const newerAt = localTimestamp(2026, 7, 1, 9, 7)
  const timeline = buildProgressTimeline([
    record({ id: `${olderAt}-1`, createdAt: olderAt, note: '慢慢走' }),
    record({
      id: `${newerAt}-2`,
      createdAt: newerAt,
      stageId: 'follow-up-life',
      moodId: 'worried',
      note: '今天复查'
    }),
    record({ id: `${newerAt}-3`, createdAt: newerAt, visibility: 'public' }),
    record({ id: `${newerAt}-4`, createdAt: newerAt, stageId: 'unknown' })
  ])

  assert.deepEqual(timeline.map((item) => item.id), [`${newerAt}-2`, `${olderAt}-1`])
  assert.deepEqual(timeline[0], {
    id: `${newerAt}-2`,
    createdAt: newerAt,
    dateLabel: '2026年8月1日',
    timeLabel: '09:07',
    stageId: 'follow-up-life',
    stageLabel: '随访生活',
    moodId: 'worried',
    moodLabel: '有点担心',
    note: '今天复查'
  })
})

test('timeline uses descending id for equal timestamps and preserves complete notes', () => {
  const createdAt = localTimestamp(2026, 7, 1, 9, 7)
  const note = '🙂'.repeat(200)
  const timeline = buildProgressTimeline([
    record({ id: `${createdAt}-1`, createdAt, note }),
    record({ id: `${createdAt}-2`, createdAt }),
    record({ id: '-1-3', createdAt: -1 }),
    record({ id: '1.5-4', createdAt: 1.5 }),
    record({ id: 'unsafe-5', createdAt: Number.MAX_SAFE_INTEGER + 1 })
  ])

  assert.deepEqual(timeline.map((item) => item.id), [`${createdAt}-2`, `${createdAt}-1`])
  assert.equal(timeline[1].note, note)
})

test('inserting a saved record is ordered and idempotent', () => {
  const initial = buildProgressTimeline([record({ id: '100-1', createdAt: 100 })])
  const saved = record({ id: '200-2', createdAt: 200, moodId: 'tired', note: '保存成功' })

  const inserted = insertProgressTimelineRecord(initial, saved)
  const repeated = insertProgressTimelineRecord(inserted, saved)

  assert.deepEqual(inserted.map((item) => item.id), ['200-2', '100-1'])
  assert.deepEqual(repeated, inserted)
})

test('timeline displays the label embedded in a valid custom mood record', () => {
  const mood = createCustomMood('松了一口气')
  const timeline = buildProgressTimeline([
    record({ moodId: mood.id, moodLabel: mood.label })
  ])

  assert.equal(timeline.length, 1)
  assert.equal(timeline[0].moodId, mood.id)
  assert.equal(timeline[0].moodLabel, '松了一口气')
})
