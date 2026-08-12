const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { verifyJourneyPages } = require('../../scripts/verify-miniprogram')
const { EVENT_TYPES } = require('../../miniprogram/domain/health-event')
const { STAGES } = require('../../miniprogram/domain/stages')
const { getStageRecordEntryOptions } = require('../../miniprogram/content/stage-record-entry-options')
const { genericStageReminderRoute, stageReminderRoute } = require('../../miniprogram/pages/stage-detail/stage-detail')

const rootDir = path.resolve(__dirname, '../..')
const journeyPage = path.join(rootDir, 'miniprogram/pages/journey/journey.wxml')
const journeyLogic = path.join(rootDir, 'miniprogram/pages/journey/journey.js')
const journeyStyle = path.join(rootDir, 'miniprogram/pages/journey/journey.wxss')
const journeyConfig = path.join(rootDir, 'miniprogram/pages/journey/journey.json')
const detailPage = path.join(rootDir, 'miniprogram/pages/stage-detail/stage-detail.wxml')
const petStyle = path.join(rootDir, 'miniprogram/components/pet-avatar/pet-avatar.wxss')

function cssNumber(style, selector, property) {
  const body = style.match(new RegExp(`\\.${selector}\\s*\\{([^}]*)\\}`, 's'))?.[1] || ''
  return Number(body.match(new RegExp(`(?:^|;)\\s*${property}:\\s*(-?\\d+)(?:rpx)?`, 'm'))?.[1])
}

function overlaps(left, right) {
  return left.x < right.x + right.width && left.x + left.width > right.x
    && left.y < right.y + right.height && left.y + left.height > right.y
}

test('journey verifier confirms every expected offline page has a complete native bundle', () => {
  const result = verifyJourneyPages(rootDir)

  assert.equal(result.ok, true, result.errors.join('\n'))
  for (const page of [
    'pages/onboarding/onboarding',
    'pages/journey/journey',
    'pages/stage-detail/stage-detail',
    'pages/treatment-calendar/treatment-calendar',
    'pages/treatment-record/treatment-record',
    'pages/treatment-reminder/treatment-reminder',
    'pages/treatment-plan-editor/treatment-plan-editor',
    'pages/science-article/science-article',
    'subpackages/wellness/pages/record/record',
    'subpackages/wellness/pages/trends/trends',
    'subpackages/wellness/pages/reminders/reminders',
    'subpackages/wellness/pages/center/center'
  ]) assert.equal(result.pages.includes(page), true, page)
})

test('stage 1–8 taxonomy, medical record types, entry mappings, and reminder routes stay unchanged', () => {
  assert.deepEqual(STAGES.map(({ id, order, label, optional }) => ({ id, order, label, optional })), [
    { id: 'check-waiting', order: 1, label: '检查与等待', optional: false },
    { id: 'diagnosis-understanding', order: 2, label: '确诊与了解', optional: false },
    { id: 'treatment-planning', order: 3, label: '制定治疗方案', optional: false },
    { id: 'preoperative-treatment', order: 4, label: '术前治疗', optional: true },
    { id: 'surgery-recovery', order: 5, label: '手术与恢复', optional: false },
    { id: 'radio-chemo-adjuvant', order: 6, label: '放化疗与辅助治疗', optional: false },
    { id: 'long-term-recovery', order: 7, label: '长期恢复', optional: false },
    { id: 'follow-up-life', order: 8, label: '随访生活', optional: false }
  ])
  assert.deepEqual(EVENT_TYPES, ['medication', 'examination', 'treatment', 'surgery', 'emotion'])

  const expectedEntries = {
    'check-waiting': [
      ['waiting-imaging-check', 'examination'],
      ['waiting-biopsy-pathology', 'examination'],
      ['waiting-result-follow-up', 'examination']
    ],
    'diagnosis-understanding': [
      ['diagnosis-pathology-biomarker', 'examination'],
      ['diagnosis-staging-evaluation', 'examination'],
      ['diagnosis-second-opinion', 'examination']
    ],
    'treatment-planning': [
      ['planning-treatment-assessment', 'examination'],
      ['planning-preoperative-check', 'examination'],
      ['planning-treatment-start', 'treatment']
    ],
    'preoperative-treatment': [
      ['preoperative-treatment-session', 'treatment'],
      ['preoperative-treatment-check', 'examination'],
      ['preoperative-response-evaluation', 'examination']
    ],
    'surgery-recovery': [
      ['surgery-date', 'surgery'],
      ['preoperative-check', 'examination'],
      ['postoperative-follow-up', 'treatment']
    ],
    'radio-chemo-adjuvant': [],
    'long-term-recovery': [
      ['recovery-rehabilitation', 'treatment'],
      ['recovery-long-term-medication', 'medication'],
      ['recovery-follow-up-examination', 'examination']
    ],
    'follow-up-life': [
      ['follow-up-examination', 'examination'],
      ['follow-up-consultation', 'examination'],
      ['follow-up-medication', 'medication']
    ]
  }

  for (const stage of STAGES) {
    const actual = getStageRecordEntryOptions(stage.id).map(({ id, eventType }) => [id, eventType])
    assert.deepEqual(actual, expectedEntries[stage.id], stage.id)
    for (const [id, eventType] of expectedEntries[stage.id]) {
      assert.equal(
        stageReminderRoute(stage.id, { id, eventType }),
        `/pages/treatment-reminder/treatment-reminder?stageId=${stage.id}&eventType=${eventType}&presetId=${id}`
      )
    }
    if (stage.id !== 'radio-chemo-adjuvant') {
      assert.equal(
        genericStageReminderRoute(stage.id),
        `/pages/treatment-reminder/treatment-reminder?stageId=${stage.id}`
      )
    }
  }
})

test('journey home renders the approved watercolor garden as native interactive layers', () => {
  const source = fs.readFileSync(journeyPage, 'utf8')
  const logic = fs.readFileSync(journeyLogic, 'utf8')
  const style = fs.readFileSync(journeyStyle, 'utf8')
  const config = JSON.parse(fs.readFileSync(journeyConfig, 'utf8'))

  for (const copy of [
    '慢慢走，也是在向前',
    '了解这一站',
    '此刻想说',
    '查看这个阶段',
    '记录今天的一小步',
    '了解这一站'
  ]) {
    assert.match(source, new RegExp(copy))
  }

  assert.match(source, /<pet-avatar[\s\S]*size="medium"[\s\S]*interactive="\{\{true\}\}"[\s\S]*interaction-mode="journey"/)
  assert.match(source, /bind:interact="onJourneyPetInteract"/)
  assert.match(source, /bind:motionend="onJourneyPetMotionEnd"/)
  assert.match(source, /bind:openhome="onOpenCompanion"/)
  assert.match(source, />\{\{companion\.copy\}\}<\/text>/)
  assert.match(logic, /我想被陪一会儿/)
  assert.equal(config.usingComponents['pet-avatar'], '/components/pet-avatar/pet-avatar')
  assert.doesNotMatch(source, /companion\.assetPath|companion\.motionProfile/)
  assert.doesNotMatch(logic, /\/assets\/companion\/companion-[^'"`]+\.png/)

  assert.equal(config.navigationStyle, 'custom')
  assert.match(source, /src="\/assets\/journey\/journey-map\.jpg"/)
  assert.match(source, /wx:for="\{\{stages\}\}"/)
  assert.match(source, /data-stage-id="\{\{item\.id\}\}"[^>]*bindtap="onStageSelect"/)
  assert.match(source, /item\.current/)
  assert.match(source, /item\.reached/)
  assert.match(source, /item\.optional/)
  assert.doesNotMatch(source, /<stage-path/)
  assert.match(source, /<state-panel[^>]*bind:retry="onRetry"/)
  assert.match(source, /aria-label="乳腺健康阶段导览"/)
  assert.doesNotMatch(source, /旅程/)
  assert.doesNotMatch(fs.readFileSync(detailPage, 'utf8'), /旅程/)
  assert.match(style, /\.journey__nav\s*\{[^}]*position:\s*fixed/s)

  for (let order = 1; order <= 8; order += 1) {
    assert.match(style, new RegExp(`\\.journey__stage--${order}\\s*\\{`))
  }
  assert.match(style, /\.journey__companion\s*\{/)

  const mapOffset = Number(style.match(/\.journey__map\s*\{[^}]*margin-top:\s*(-?\d+)rpx/s)?.[1])
  assert.ok(mapOffset <= -64, 'the illustration should tuck beneath the header instead of leaving a large blank band')

  for (const asset of [
    'journey-map.jpg',
    'shortcut-envelope.jpg',
    'shortcut-journal.jpg'
  ]) {
    const assetPath = path.join(rootDir, 'miniprogram/assets/journey', asset)
    assert.equal(fs.existsSync(assetPath), true, `${asset} should be packaged locally`)
    const stat = fs.lstatSync(assetPath)
    assert.equal(stat.isSymbolicLink(), false, `${asset} must not be a symlink`)
    assert.ok(stat.size > 0, `${asset} must not be empty`)
    assert.ok(stat.size < 450 * 1024, `${asset} should remain package-friendly`)
  }
})

test('all eight stage and companion rectangles stay visible without sharing touch targets', () => {
  const source = fs.readFileSync(journeyPage, 'utf8')
  const style = fs.readFileSync(journeyStyle, 'utf8')
  const avatarStyle = fs.readFileSync(petStyle, 'utf8')

  assert.match(source, /companion\.petPrompt/)
  assert.match(style, /\.journey__companion-copy\s*\{[^}]*(white-space:\s*normal|overflow-wrap:\s*anywhere)[^}]*\}/s)
  assert.match(avatarStyle, /\.pet-avatar__open-home\s*\{[^}]*min-height:\s*88rpx/s)
  assert.equal(cssNumber(avatarStyle, 'pet-avatar--size-medium', 'width'), 240)
  assert.equal(cssNumber(avatarStyle, 'pet-avatar--size-medium \\.pet-avatar__surface', 'height'), 240)

  assert.match(
    source,
    /<\/button>\s*<\/view>\s*<view class="journey__companion">\s*<pet-avatar/,
    'pet, CTA and reply must flow after the clipped map'
  )

  const map = { x: 0, y: 0, width: cssNumber(style, 'journey__map', 'width'), height: cssNumber(style, 'journey__map', 'height') }
  const stageWidth = cssNumber(style, 'journey__stage', 'width')
  const stageHeight = cssNumber(style, 'journey__stage', 'min-height')
  const stages = Array.from({ length: 8 }, (_, index) => ({
    order: index + 1,
    x: cssNumber(style, `journey__stage--${index + 1}`, 'left'),
    y: cssNumber(style, `journey__stage--${index + 1}`, 'top'),
    width: stageWidth,
    height: stageHeight
  }))

  for (const stage of stages) {
    assert.ok(stage.x >= map.x && stage.y >= map.y, `stage ${stage.order} starts outside the map`)
    assert.ok(stage.x + stage.width <= map.width, `stage ${stage.order} is clipped horizontally`)
    assert.ok(stage.y + stage.height <= map.height, `stage ${stage.order} is clipped vertically`)
  }
  for (let left = 0; left < stages.length; left += 1) {
    for (let right = left + 1; right < stages.length; right += 1) {
      assert.equal(overlaps(stages[left], stages[right]), false, `stage ${left + 1} overlaps stage ${right + 1}`)
    }
  }

  const companionStyle = style.match(/\.journey__companion\s*\{([^}]*)\}/s)?.[1] || ''
  assert.equal(cssNumber(style, 'journey__companion', 'width'), 696)
  assert.ok(cssNumber(style, 'journey__companion', 'min-height') >= 240)
  assert.doesNotMatch(companionStyle, /position:\s*absolute/)
  assert.match(companionStyle, /min-height:\s*\d+rpx/)
  assert.doesNotMatch(companionStyle, /^\s*height:/m)
  const replyStyle = style.match(/\.journey__companion-copy\s*\{([^}]*)\}/s)?.[1] || ''
  assert.doesNotMatch(replyStyle, /^\s*height:/m)
})

test('stage detail presents offline science library cards without treatment recommendations', () => {
  const source = fs.readFileSync(detailPage, 'utf8')

  for (const copy of [
    '平台阶段说明',
    '先了解这一站',
    '可离线阅读',
    'scienceDisclaimer'
  ]) {
    assert.match(source, new RegExp(copy))
  }
  assert.match(source, /wx:for="\{\{scienceCards\}\}"/)
  assert.match(source, /item\.title/)
  assert.match(source, /item\.description/)
  assert.match(source, /bindtap="openScienceArticle"/)
  assert.doesNotMatch(source, /这里以后会有什么|原型演示内容/)
  assert.doesNotMatch(source, /立即进群|医生排名|用药剂量|治疗方案推荐/)
})
