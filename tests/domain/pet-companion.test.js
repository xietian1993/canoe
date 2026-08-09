const test = require('node:test')
const assert = require('node:assert/strict')

const {
  DEFAULT_PET_NICKNAME,
  buildPetTaskView,
  derivePetRewards,
  normalizePetNickname,
  selectPetReply
} = require('../../miniprogram/domain/pet-companion')
const { PET_REPLY_FRAGMENTS } = require('../../miniprogram/content/pet-reply-content')

const NOW = new Date(2026, 7, 3, 10, 0).getTime()

function reminder(overrides) {
  return {
    reminderId: 'rmd_default_123456789',
    eventType: 'examination',
    scheduledAt: new Date(2026, 7, 3, 14, 0).getTime(),
    localDate: '2026-08-03',
    localTime: '14:00',
    status: 'active',
    ...overrides
  }
}

test('nickname normalization counts Unicode characters and falls back for unsafe cache values', () => {
  assert.equal(DEFAULT_PET_NICKNAME, '小舟')
  assert.deepEqual(normalizePetNickname('  阿福  '), {
    ok: true,
    data: '阿福'
  })
  assert.deepEqual(normalizePetNickname('🌿🌿🌿🌿🌿🌿🌿🌿'), {
    ok: true,
    data: '🌿🌿🌿🌿🌿🌿🌿🌿'
  })

  for (const value of ['', '   ', '一二三四五六七八九', null, 123, {}]) {
    const result = normalizePetNickname(value)
    assert.equal(result.ok, false)
    assert.equal(result.data, DEFAULT_PET_NICKNAME)
    assert.equal(result.error.code, 'INVALID_PET_NICKNAME')
  }
})

test('growth rewards unlock at fixed record boundaries and never expose locked rewards as unlocked', () => {
  const expectations = [
    [0, []],
    [1, ['gentle-nod']],
    [3, ['gentle-nod', 'leaf-plant']],
    [5, ['gentle-nod', 'leaf-plant', 'warm-lamp']],
    [8, ['gentle-nod', 'leaf-plant', 'warm-lamp', 'moon-cushion']],
    [12, ['gentle-nod', 'leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin']],
    [18, ['gentle-nod', 'leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin', 'gentle-welcome']]
  ]

  for (const [recordCount, expectedIds] of expectations) {
    const rewards = derivePetRewards(recordCount)
    assert.deepEqual(rewards.filter((item) => item.unlocked).map((item) => item.id), expectedIds)
    assert.equal(rewards.length, 6)
    assert.equal(rewards.every((item) => item.unlocked === (recordCount >= item.requiredCount)), true)
  }

  assert.deepEqual(derivePetRewards(-1), derivePetRewards(0))
  assert.deepEqual(derivePetRewards('18'), derivePetRewards(0))
  assert.deepEqual(derivePetRewards(18).map((item) => item.id), [
    'gentle-nod',
    'leaf-plant',
    'warm-lamp',
    'moon-cushion',
    'scarf-pin',
    'gentle-welcome'
  ])
})

test('task view prioritizes overdue then today then nearest future and limits the result to three', () => {
  const reminders = [
    reminder({ reminderId: 'rmd_future_far_12345', localDate: '2026-08-06', localTime: '09:00', scheduledAt: new Date(2026, 7, 6, 9).getTime() }),
    reminder({ reminderId: 'rmd_today_late_12345', localTime: '17:00', scheduledAt: new Date(2026, 7, 3, 17).getTime() }),
    reminder({ reminderId: 'rmd_overdue_1234567', localDate: '2026-08-02', localTime: '08:00', scheduledAt: new Date(2026, 7, 2, 8).getTime() }),
    reminder({ reminderId: 'rmd_future_near_1234', localDate: '2026-08-04', localTime: '11:00', scheduledAt: new Date(2026, 7, 4, 11).getTime() }),
    reminder({ reminderId: 'rmd_cancelled_123456', status: 'cancelled' })
  ]

  const tasks = buildPetTaskView(reminders, NOW)

  assert.deepEqual(tasks.map((item) => item.reminderId), [
    'rmd_overdue_1234567',
    'rmd_today_late_12345',
    'rmd_future_near_1234'
  ])
  assert.deepEqual(tasks.map((item) => item.taskState), ['overdue', 'today', 'future'])
  assert.deepEqual(tasks.map((item) => item.stateLabel), ['已过原定时间', '今天', '接下来'])
  assert.deepEqual(tasks.map((item) => item.title), ['检查安排', '检查安排', '检查安排'])
  assert.equal(tasks.every((item) => !Object.hasOwn(item, 'note')), true)
  assert.equal(tasks.every((item) => !Object.hasOwn(item, 'labelSnapshot')), true)
})

test('task view fills available slots with sorted overdue items and treats an elapsed time today as overdue', () => {
  const tasks = buildPetTaskView([
    reminder({ reminderId: 'rmd_today_past_123456', localTime: '09:00', scheduledAt: new Date(2026, 7, 3, 9).getTime() }),
    reminder({ reminderId: 'rmd_overdue_old_123456', localDate: '2026-08-01', localTime: '08:00', scheduledAt: new Date(2026, 7, 1, 8).getTime() }),
    reminder({ reminderId: 'rmd_overdue_new_123456', localDate: '2026-08-02', localTime: '08:00', scheduledAt: new Date(2026, 7, 2, 8).getTime() }),
    reminder({ reminderId: 'rmd_future_hidden_12345', localDate: '2026-08-04', localTime: '10:00', scheduledAt: new Date(2026, 7, 4, 10).getTime() })
  ], NOW)

  assert.deepEqual(tasks.map((item) => item.reminderId), [
    'rmd_overdue_old_123456',
    'rmd_overdue_new_123456',
    'rmd_today_past_123456'
  ])
  assert.deepEqual(tasks.map((item) => item.taskState), ['overdue', 'overdue', 'overdue'])
})

test('date-only treatment plan task remains today after noon and sorts stably by date', () => {
  const afterNoon = new Date(2026, 7, 3, 18).getTime()
  const tasks = buildPetTaskView([
    {
      taskId: 'toc_tpl_plan00001_0002', sourceKind: 'treatment-plan', sourceId: 'toc_tpl_plan00001_0002',
      eventType: 'treatment', scheduledAt: new Date(2026, 7, 3, 12).getTime(), localDate: '2026-08-03',
      localTime: '具体时间未记录', status: 'active', taskState: 'today'
    },
    {
      taskId: 'toc_tpl_plan00001_0001', sourceKind: 'treatment-plan', sourceId: 'toc_tpl_plan00001_0001',
      eventType: 'treatment', scheduledAt: new Date(2026, 7, 3, 12).getTime(), localDate: '2026-08-03',
      localTime: '具体时间未记录', status: 'active', taskState: 'today'
    }
  ], afterNoon)

  assert.deepEqual(tasks.map((item) => item.taskId), ['toc_tpl_plan00001_0001', 'toc_tpl_plan00001_0002'])
  assert.deepEqual(tasks.map((item) => item.taskState), ['today', 'today'])
})

test('task view fills all three slots with future reminders and backfills after snoozing the nearest one', () => {
  const reminders = [
    reminder({ reminderId: 'rmd_future_one_1234567', localDate: '2026-08-04', scheduledAt: new Date(2026, 7, 4, 9).getTime(), localTime: '09:00' }),
    reminder({ reminderId: 'rmd_future_two_1234567', localDate: '2026-08-05', scheduledAt: new Date(2026, 7, 5, 9).getTime(), localTime: '09:00' }),
    reminder({ reminderId: 'rmd_future_three_12345', localDate: '2026-08-06', scheduledAt: new Date(2026, 7, 6, 9).getTime(), localTime: '09:00' }),
    reminder({ reminderId: 'rmd_future_four_123456', localDate: '2026-08-07', scheduledAt: new Date(2026, 7, 7, 9).getTime(), localTime: '09:00' })
  ]

  assert.deepEqual(buildPetTaskView(reminders, NOW).map((item) => item.reminderId), [
    'rmd_future_one_1234567',
    'rmd_future_two_1234567',
    'rmd_future_three_12345'
  ])
  assert.deepEqual(buildPetTaskView(reminders, NOW, [{
    reminderId: 'rmd_future_one_1234567',
    untilDate: '2026-08-04'
  }]).map((item) => item.reminderId), [
    'rmd_future_two_1234567',
    'rmd_future_three_12345',
    'rmd_future_four_123456'
  ])
})

test('task view excludes completed, malformed and snoozed reminders without mutating its inputs', () => {
  const active = reminder({ reminderId: 'rmd_active_123456789' })
  const reminders = [
    active,
    reminder({ reminderId: 'rmd_done_1234567890', status: 'completed' }),
    reminder({ reminderId: 'rmd_bad_date_1234567', localDate: '03/08/2026' }),
    null
  ]
  const snapshot = JSON.parse(JSON.stringify(reminders))

  assert.deepEqual(buildPetTaskView(reminders, NOW, [{
    reminderId: active.reminderId,
    untilDate: '2026-08-04'
  }]), [])
  assert.deepEqual(reminders, snapshot)
  assert.deepEqual(buildPetTaskView(null, NOW), [])
  assert.deepEqual(buildPetTaskView(reminders, Number.NaN), [])
})

test('each task provides only non-medical preparation prompts and stable user actions', () => {
  const tasks = buildPetTaskView([
    reminder({ reminderId: 'rmd_medication_12345', eventType: 'medication' }),
    reminder({ reminderId: 'rmd_surgery_12345678', eventType: 'surgery', localTime: '16:00', scheduledAt: new Date(2026, 7, 3, 16).getTime() })
  ], NOW)

  assert.deepEqual(tasks[0].actions, ['prepare', 'snooze', 'record'])
  assert.match(tasks[0].preparation, /时间|资料|问题/)
  for (const task of tasks) {
    assert.doesNotMatch(task.preparation, /剂量|疗效|康复|应该用|必须/)
  }
})

test('task view normalizes legacy reminders and accepts privacy-safe treatment occurrences', () => {
  const tasks = buildPetTaskView([
    reminder({
      reminderId: 'rmd_manual_1234567890',
      labelSnapshot: '用户填写的检查名称'
    }),
    {
      taskId: 'toc_tpl_plan00001_0001',
      sourceKind: 'treatment-plan',
      sourceId: 'toc_tpl_plan00001_0001',
      eventType: 'treatment',
      scheduledAt: new Date(2026, 7, 3, 12).getTime(),
      localDate: '2026-08-03',
      localTime: '具体时间未记录',
      status: 'active',
      labelSnapshot: '治疗安排',
      title: '绝不能进入宠物任务的方案名称',
      note: '绝不能进入宠物任务的备注'
    }
  ], NOW)

  assert.deepEqual(tasks.map((item) => [item.taskId, item.sourceKind]), [
    ['toc_tpl_plan00001_0001', 'treatment-plan'],
    ['rmd_manual_1234567890', 'manual-reminder']
  ])
  assert.equal(tasks[0].title, '治疗安排')
  assert.equal(JSON.stringify(tasks).includes('绝不能进入'), false)
  assert.equal(JSON.stringify(tasks).includes('用户填写'), false)
})

test('reviewed reply library stays within the planned size and safety boundaries', () => {
  assert.equal(PET_REPLY_FRAGMENTS.length, 240)
  assert.equal(new Set(PET_REPLY_FRAGMENTS.map((item) => item.id)).size, 240)
  assert.equal(new Set(PET_REPLY_FRAGMENTS.map((item) => item.text)).size, 240)

  for (const fragment of PET_REPLY_FRAGMENTS) {
    assert.match(fragment.id, /^[a-z0-9-]+$/)
    assert.equal(typeof fragment.text, 'string')
    assert.equal(Array.from(fragment.text).length <= 64, true, fragment.id)
    assert.doesNotMatch(fragment.text, /一定会好|肯定康复|治愈|疗效|必须坚持|不能放弃|输了|失败|不努力|明天再看|先喝口水/)
  }
})

test('encouragement library includes the four user-requested tones without medical promises', () => {
  const texts = new Set(PET_REPLY_FRAGMENTS.map((item) => item.text))
  for (const text of [
    '每一个日出，都是生命给你的温柔拥抱。',
    '别怕，这条路上，你从来不是一个人。',
    '勇敢不是不害怕，而是即便害怕，依然选择向前。',
    '花开有期，恢复的路也可以一步一步走。',
    '向阳而生，破茧成蝶。',
    '可以相信希望，也把身体的感受交给专业医疗团队一起照顾。'
  ]) {
    assert.equal(texts.has(text), true, text)
  }
  for (const fragment of PET_REPLY_FRAGMENTS.filter((item) => (
    item.text.includes('生命给你的温柔拥抱')
    || item.text.includes('勇敢不是不害怕')
    || item.text.includes('恢复的路也可以一步一步走')
    || item.text.includes('向阳而生')
  ))) {
    assert.match(fragment.id, /^[a-z0-9-]+$/)
    assert.doesNotMatch(fragment.text, /免疫良药|自我痊愈力|离康复的明天更近|疾病只是其中微小的一页/)
  }
})

test('reply selection returns one complete compatible reply instead of stitching template fragments', () => {
  const now = new Date(2026, 7, 3, 9, 0).getTime()
  const result = selectPetReply({
    nickname: '阿福',
    intent: 'today-plan',
    stageId: 'check-waiting',
    eventType: 'examination',
    taskState: 'today',
    feelingId: null,
    timeBand: 'morning',
    recordCount: 3
  }, { entries: [], now })

  assert.equal(result.ok, true)
  assert.match(result.data.text, /^阿福，/)
  assert.equal(result.data.fragmentIds.length, 1)
  const fragments = result.data.fragmentIds.map((id) => PET_REPLY_FRAGMENTS.find((item) => item.id === id))
  assert.equal(fragments.every(Boolean), true)
  assert.equal(fragments.every((item) => item.scope === 'generic' || (
    item.scope === 'intent' && item.contextId === 'today-plan'
  ) || (
    item.scope === 'stage' && item.contextId === 'check-waiting'
  ) || (
    item.scope === 'task' && item.contextId === 'today'
  ) || (
    item.scope === 'time' && item.contextId === 'morning'
  )), true)
  assert.equal(fragments.some((item) => item.scope === 'event'), false)
  assert.doesNotMatch(result.data.text, /记下一次|已经安稳地收好|已经被留下/)
  assert.match(result.data.text, /^阿福，[^。！？]{8,88}[。！？]$/)
})

test('reply selection prioritizes the concrete task, record, or feeling context before generic copy', () => {
  const now = new Date(2026, 7, 3, 9, 0).getTime()
  const fixtures = [
    [{
      nickname: '小舟', intent: 'today-plan', stageId: 'radio-chemo-adjuvant', eventType: 'treatment',
      taskState: 'today', feelingId: null, timeBand: 'morning', recordCount: 8
    }, 'task'],
    [{
      nickname: '小舟', intent: 'record-event', stageId: 'surgery-recovery', eventType: 'surgery',
      taskState: null, feelingId: null, timeBand: 'evening', recordCount: 8
    }, 'event'],
    [{
      nickname: '小舟', intent: 'share-feeling', stageId: 'check-waiting', eventType: 'emotion',
      taskState: null, feelingId: 'afraid', timeBand: 'evening', recordCount: 8
    }, 'feeling']
  ]

  for (const [context, expectedScope] of fixtures) {
    const result = selectPetReply(context, { entries: [], now })
    assert.equal(result.ok, true)
    const reply = PET_REPLY_FRAGMENTS.find((item) => item.id === result.data.fragmentIds[0])
    assert.equal(reply.scope, expectedScope)
  }
})

test('reply selection keeps complete responses out of the seven-day window', () => {
  const now = new Date(2026, 7, 3, 20, 0).getTime()
  const context = {
    nickname: '小舟',
    intent: 'quiet',
    stageId: 'follow-up-life',
    eventType: null,
    taskState: null,
    feelingId: 'quiet',
    timeBand: 'evening',
    recordCount: 8
  }
  const first = selectPetReply(context, { entries: [], now })
  const second = selectPetReply(context, {
    entries: [{ replyId: first.data.replyId, shownAt: now - 60 * 1000 }],
    now
  })

  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.notEqual(second.data.replyId, first.data.replyId)

  const afterSevenDays = selectPetReply(context, {
    entries: [{ replyId: first.data.replyId, shownAt: now - 8 * 24 * 60 * 60 * 1000 }],
    now
  })
  assert.equal(afterSevenDays.ok, true)
  assert.equal(afterSevenDays.data.replyId, first.data.replyId)
})

test('reply selection remains available after twenty recent responses and does not reuse those responses', () => {
  const now = new Date(2026, 7, 3, 20, 0).getTime()
  const entries = Array.from({ length: 20 }, (_, index) => ({
    replyId: `recent-reply-${index}`,
    shownAt: now - index * 60 * 1000
  }))
  const result = selectPetReply({
    nickname: '小舟',
    intent: 'today-plan',
    stageId: 'check-waiting',
    eventType: 'medication',
    taskState: 'today',
    feelingId: null,
    timeBand: 'evening',
    recordCount: 3
  }, { entries, now })

  assert.equal(result.ok, true)
  assert.equal(entries.some((entry) => entry.replyId === result.data.replyId), false)
})

test('every sampled medical-task reply uses the strict preparation-safe vocabulary', () => {
  const stages = ['check-waiting', 'diagnosis-understanding', 'treatment-planning', 'preoperative-treatment', 'surgery-recovery', 'radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']
  const unsafe = /明天再看|先喝口水|先吃|先喝|推迟|改期|停一停|等舒服些|只安排一件|舒服的速度|自己的节奏|不赶时间|暂时不方便|其他的可以先放|要不要继续/
  for (const eventType of ['medication', 'examination', 'treatment', 'surgery']) {
    for (const stageId of stages) {
      for (const taskState of ['overdue', 'today', 'future']) {
        for (const timeBand of ['morning', 'evening']) {
          for (let recordCount = 0; recordCount < 24; recordCount += 1) {
            const result = selectPetReply({
              nickname: '小舟',
              intent: 'today-plan',
              stageId,
              eventType,
              taskState,
              feelingId: null,
              timeBand,
              recordCount
            }, { entries: [], now: NOW })
            assert.equal(result.ok, true)
            assert.doesNotMatch(result.data.text, unsafe)
          }
        }
      }
    }
  }
})

test('reply selection ignores private reminder and note text and stays quiet for invalid context', () => {
  const privateText = '不应出现的项目名称与备注'
  const result = selectPetReply({
    nickname: '小舟',
    intent: 'record-event',
    stageId: 'surgery-recovery',
    eventType: 'surgery',
    taskState: null,
    feelingId: null,
    timeBand: 'morning',
    recordCount: 1,
    labelSnapshot: privateText,
    note: privateText
  }, { entries: [], now: NOW })

  assert.equal(result.ok, true)
  assert.equal(result.data.text.includes(privateText), false)
  assert.deepEqual(selectPetReply({ nickname: '小舟', intent: 'free-chat' }, { entries: [], now: NOW }), {
    ok: false,
    error: { code: 'NO_COMPATIBLE_PET_REPLY', message: '小舟会先安静陪在这里。' }
  })
})
