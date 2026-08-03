const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { verifyJourneyPages } = require('../../scripts/verify-miniprogram')

const rootDir = path.resolve(__dirname, '../..')
const journeyPage = path.join(rootDir, 'miniprogram/pages/journey/journey.wxml')
const journeyLogic = path.join(rootDir, 'miniprogram/pages/journey/journey.js')
const journeyStyle = path.join(rootDir, 'miniprogram/pages/journey/journey.wxss')
const journeyConfig = path.join(rootDir, 'miniprogram/pages/journey/journey.json')
const detailPage = path.join(rootDir, 'miniprogram/pages/stage-detail/stage-detail.wxml')

test('journey verifier confirms all fourteen offline MVP pages have complete native bundles', () => {
  const result = verifyJourneyPages(rootDir)

  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.deepEqual(result.pages, [
    'pages/onboarding/onboarding',
    'pages/journey/journey',
    'pages/stage-detail/stage-detail',
    'pages/progress/progress',
    'pages/companion/companion',
    'pages/pet-profile/pet-profile',
    'pages/profile/profile',
    'pages/privacy/privacy',
    'pages/treatment-calendar/treatment-calendar',
    'pages/treatment-record/treatment-record',
    'pages/treatment-record-detail/treatment-record-detail',
    'pages/treatment-reminder/treatment-reminder',
    'pages/treatment-reminder-detail/treatment-reminder-detail',
    'pages/science-article/science-article'
  ])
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

  assert.match(source, /src="\{\{companion\.assetPath\}\}"/)
  assert.match(source, />\{\{companion\.copy\}\}<\/text>/)
  assert.match(logic, /我想被陪一会儿/)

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
    assert.match(style, new RegExp(`\\.journey__mascot--${order}\\s*\\{`))
  }

  const mapOffset = Number(style.match(/\.journey__map\s*\{[^}]*margin-top:\s*(-?\d+)rpx/s)?.[1])
  const stageSixTop = Number(style.match(/\.journey__stage--6\s*\{[^}]*top:\s*(\d+)rpx/s)?.[1])
  const mascotSixTop = Number(style.match(/\.journey__mascot--6\s*\{[^}]*top:\s*(\d+)rpx/s)?.[1])

  assert.ok(mapOffset <= -64, 'the illustration should tuck beneath the header instead of leaving a large blank band')
  assert.ok(
    mascotSixTop - (stageSixTop + 160) >= 20,
    'stage 6 and its companion should keep separate touch targets'
  )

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

test('journey companion applies emotion motion only to the inner image', () => {
  const source = fs.readFileSync(journeyPage, 'utf8')

  assert.match(
    source,
    /<image\s+class="journey__mascot-image journey__mascot-image--\{\{companion\.motionProfile\}\}"/
  )
  assert.doesNotMatch(
    source,
    /<button[^>]*class="[^"]*journey__mascot-image--\{\{companion\.motionProfile\}\}/s
  )
})

test('journey companion motion stays slow, transform-only and timer-free', () => {
  const logic = fs.readFileSync(journeyLogic, 'utf8')
  const style = fs.readFileSync(journeyStyle, 'utf8')
  const motionStyle = style.match(/\/\* companion-motion:start \*\/([\s\S]*?)\/\* companion-motion:end \*\//)?.[1] || ''

  for (const profile of ['grounding', 'resting', 'steady', 'uplifted']) {
    assert.match(motionStyle, new RegExp(`\\.journey__mascot-image--${profile}\\s*\\{`))
    assert.match(motionStyle, new RegExp(`@keyframes journey-companion-${profile}\\s*\\{`))
  }

  assert.match(motionStyle, /journey-companion-grounding 5\.8s/)
  assert.match(motionStyle, /journey-companion-resting 6\.4s/)
  assert.match(motionStyle, /journey-companion-steady 4\.8s/)
  assert.match(motionStyle, /journey-companion-uplifted 5\.2s/)
  assert.doesNotMatch(logic, /setInterval|setTimeout|requestAnimationFrame/)
  assert.doesNotMatch(motionStyle, /translateY\(-(?:9|[1-9]\d+)rpx\)/)
  assert.doesNotMatch(motionStyle, /scale\(1\.(?:0(?:3[6-9]|[4-9]\d)|[1-9]\d{2,})\)/)
  assert.doesNotMatch(motionStyle, /rotate\(-?(?:[3-9]|[1-9]\d+)deg\)/)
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
