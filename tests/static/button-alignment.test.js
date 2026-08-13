const fs = require('fs')
const path = require('path')
const os = require('node:os')
const test = require('node:test')
const assert = require('node:assert/strict')
const { tokenizeWxmlElements } = require('../../scripts/verify-miniprogram')
const { ACTION_CLASS, assertButtonsClassified, hasStaticClass } = require('../helpers/button-alignment-assertions')

const ROOT = path.resolve(__dirname, '../..')
const stylePath = path.join(ROOT, 'miniprogram/styles/action-button.wxss')

function findWxmlWithButtons(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name)
    if (entry.isDirectory()) findWxmlWithButtons(target, files)
    else if (entry.name.endsWith('.wxml') && fs.readFileSync(target, 'utf8').includes('<button')) files.push(target)
  }
  return files.sort()
}

const companionAndActionComponents = [
  'miniprogram/pages/companion/companion.wxml',
  'miniprogram/components/pet-avatar/pet-avatar.wxml',
  'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxml',
  'miniprogram/components/science-article-view/science-article-view.wxml',
  'miniprogram/components/science-reader/science-reader.wxml',
  'miniprogram/components/state-panel/state-panel.wxml'
].map((file) => path.join(ROOT, file))
const corePageFiles = [
  'miniprogram/pages/journey/journey.wxml',
  'miniprogram/pages/onboarding/onboarding.wxml',
  'miniprogram/pages/pet-profile/pet-profile.wxml',
  'miniprogram/pages/privacy/privacy.wxml',
  'miniprogram/pages/profile/profile.wxml',
  'miniprogram/pages/science-article/science-article.wxml',
  'miniprogram/pages/stage-detail/stage-detail.wxml',
  'miniprogram/pages/support-group/support-group.wxml'
].map((file) => path.join(ROOT, file))
const coreContentButtons = new Set([
  'journey__stage',
  'journey__shortcut',
  'onboarding__mode',
  'profile__row',
  'stage-detail__science-card',
  'stage-detail__record-option',
  'stage-detail__type-option'
])
const treatmentPageFiles = [
  'miniprogram/pages/treatment-calendar/treatment-calendar.wxml',
  'miniprogram/pages/treatment-plan-editor/treatment-plan-editor.wxml',
  'miniprogram/pages/treatment-plan-history/treatment-plan-history.wxml',
  'miniprogram/pages/treatment-plan-list/treatment-plan-list.wxml',
  'miniprogram/pages/treatment-record/treatment-record.wxml',
  'miniprogram/pages/treatment-record-detail/treatment-record-detail.wxml',
  'miniprogram/pages/treatment-reminder/treatment-reminder.wxml',
  'miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.wxml',
  'miniprogram/subpackages/wellness/pages/record/record.wxml',
  'miniprogram/subpackages/wellness/pages/reminders/reminders.wxml',
  'miniprogram/subpackages/wellness/pages/trends/trends.wxml',
  'miniprogram/subpackages/wellness/pages/center/center.wxml'
].map((file) => path.join(ROOT, file))
const treatmentContentButtons = new Set([
  'calendar-page__month-button',
  'calendar-page__day',
  'calendar-page__add',
  'calendar-page__choice-button',
  'treatment-plan-editor__choice',
  'treatment-plan-editor__chip',
  'treatment-plan-history__select-all',
  'treatment-plan-history__checkbox',
  'treatment-plan-list__resume-option',
  'record-page__type'
])
const awarenessAndScienceFiles = [
  'miniprogram/subpackages/breast-awareness/pages/home/home.wxml',
  'miniprogram/subpackages/breast-awareness/pages/article/article.wxml',
  'miniprogram/subpackages/breast-awareness/pages/profile/profile.wxml',
  'miniprogram/subpackages/science-library/pages/search/search.wxml',
  'miniprogram/subpackages/science-library/pages/article/article.wxml',
  'miniprogram/subpackages/science-check-waiting/pages/article/article.wxml',
  'miniprogram/subpackages/science-diagnosis-understanding/pages/article/article.wxml',
  'miniprogram/subpackages/science-treatment-planning/pages/article/article.wxml',
  'miniprogram/subpackages/science-preoperative-treatment/pages/article/article.wxml',
  'miniprogram/subpackages/science-surgery-recovery/pages/article/article.wxml',
  'miniprogram/subpackages/science-radio-chemo-adjuvant/pages/article/article.wxml',
  'miniprogram/subpackages/science-long-term-recovery/pages/article/article.wxml',
  'miniprogram/subpackages/science-follow-up-life/pages/article/article.wxml'
].map((file) => path.join(ROOT, file))
const intentionallySpecializedComponents = [
  'miniprogram/components/bottom-nav/bottom-nav.wxml',
  'miniprogram/components/font-size-control/font-size-control.wxml',
  'miniprogram/components/privacy-card/privacy-card.wxml',
  'miniprogram/components/stage-path/stage-path.wxml'
].map((file) => path.join(ROOT, file))
const allPlannedButtonFiles = [
  ...companionAndActionComponents,
  ...corePageFiles,
  ...treatmentPageFiles,
  ...awarenessAndScienceFiles,
  ...intentionallySpecializedComponents
].sort()

test('shared action button style centers a wrapping label without fixing its height', () => {
  const style = fs.readFileSync(stylePath, 'utf8')
  const rule = style.match(/\.ui-action-button\.ui-action-button\s*\{([^}]*)\}/s)?.[1] || ''
  assert.match(rule, /display:\s*flex/)
  assert.match(rule, /box-sizing:\s*border-box/)
  assert.match(rule, /min-height:\s*var\(--touch-target\)/)
  assert.match(rule, /align-items:\s*center/)
  assert.match(rule, /justify-content:\s*center/)
  assert.match(rule, /padding:\s*12rpx\s+[^;]+/)
  assert.match(rule, /line-height:\s*1\.4/)
  assert.match(rule, /text-align:\s*center/)
  assert.match(rule, /white-space:\s*normal/)
  assert.match(rule, /overflow-wrap:\s*anywhere/)
  assert.doesNotMatch(rule, /(?:^|;)\s*height\s*:/)
})

test('the app imports the shared action button style', () => {
  const appStyle = fs.readFileSync(path.join(ROOT, 'miniprogram/app.wxss'), 'utf8')
  assert.match(appStyle, /@import\s+["']\.\/styles\/action-button\.wxss["'];/)
})

test('button classifier rejects an unclassified native button', () => {
  const fixture = path.join(ROOT, 'tests/fixtures/button-alignment-unclassified.wxml')
  assert.throws(
    () => assertButtonsClassified([fixture], new Set()),
    /unclassified button/
  )
})

test('button classifier rejects a content exception with the shared action class', () => {
  const fixture = path.join(ROOT, 'tests/fixtures/button-alignment-content-shared.wxml')
  assert.throws(
    () => assertButtonsClassified([fixture], new Set(['content-button'])),
    /content button cannot use ui-action-button/
  )
})

test('companion and isolated action components classify every native button', () => {
  assertButtonsClassified(companionAndActionComponents, new Set())
})

test('isolated action components import the shared alignment style', () => {
  const styles = [
    'miniprogram/components/pet-avatar/pet-avatar.wxss',
    'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss',
    'miniprogram/components/science-article-view/science-article-view.wxss',
    'miniprogram/components/science-reader/science-reader.wxss',
    'miniprogram/components/state-panel/state-panel.wxss'
  ]
  for (const file of styles) {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8')
    assert.match(source, /@import\s+["']\.\.\/\.\.\/styles\/action-button\.wxss["'];/)
  }
})

test('companion intent actions retain their larger page-specific minimum height', () => {
  const source = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/companion/companion.wxss'), 'utf8')
  assert.match(source, /\.companion__intents\s+\.ui-action-button\s*\{[^}]*min-height:\s*104rpx/s)
})

test('core pages classify every native button', () => {
  assertButtonsClassified(corePageFiles, coreContentButtons)
})

test('treatment workflow classifies every native button', () => {
  assertButtonsClassified(treatmentPageFiles, treatmentContentButtons)
})

test('wellness action inventory rejects a normal action without ui-action-button', () => {
  assert.deepEqual(treatmentPageFiles.slice(-4).map((file) => path.relative(ROOT, file)), [
    'miniprogram/subpackages/wellness/pages/record/record.wxml',
    'miniprogram/subpackages/wellness/pages/reminders/reminders.wxml',
    'miniprogram/subpackages/wellness/pages/trends/trends.wxml',
    'miniprogram/subpackages/wellness/pages/center/center.wxml'
  ])
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-wellness-button-'))
  const fixture = path.join(fixtureRoot, 'record.wxml')
  try {
    fs.writeFileSync(fixture, '<button class="wellness-record__save" bindtap="onSaveWeight">保存</button>\n')
    assert.throws(() => assertButtonsClassified([fixture], new Set()), /unclassified button/)
  } finally {
    fs.rmSync(fixtureRoot, { recursive: true, force: true })
  }
})

test('treatment calendar icon controls remain specialized exceptions without the shared class', () => {
  const file = path.join(ROOT, 'miniprogram/pages/treatment-calendar/treatment-calendar.wxml')
  const buttons = tokenizeWxmlElements(fs.readFileSync(file, 'utf8')).filter((node) => node.tagName === 'button')
  for (const [className, expectedCount] of [
    ['calendar-page__month-button', 2],
    ['calendar-page__add', 1]
  ]) {
    const specialized = buttons.filter((button) => hasStaticClass(button.attributeMap.class, className))
    assert.equal(specialized.length, expectedCount, `${className} must remain a stable calendar exception`)
    for (const button of specialized) {
      assert.equal(
        hasStaticClass(button.attributeMap.class, ACTION_CLASS),
        false,
        `${className} cannot also use ${ACTION_CLASS}`
      )
    }
  }
})

test('awareness and science packages classify every native button', () => {
  assertButtonsClassified(awarenessAndScienceFiles, new Set([
    'awareness__article',
    'science-library-search__result'
  ]))
})

test('record center observation actions use a wrapping flow row', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'miniprogram/subpackages/wellness/pages/center/center.wxml'), 'utf8')
  const styles = fs.readFileSync(path.join(ROOT, 'miniprogram/subpackages/wellness/pages/center/center.wxss'), 'utf8')
  const actionRow = wxml.match(/<view\s+[^>]*class="record-center__observation-actions"[^>]*>([\s\S]*?)<\/view>/)?.[1] || ''
  const rowRule = styles.match(/\.record-center__observation-actions\s*\{([^}]*)\}/s)?.[1] || ''

  assert.match(actionRow, /class="record-center__edit ui-action-button"/)
  assert.match(actionRow, /class="record-center__delete ui-action-button"/)
  assert.match(rowRule, /display:\s*flex/)
  assert.match(rowRule, /flex-wrap:\s*wrap/)
  assert.match(rowRule, /gap:\s*[^;]+/)
  assert.doesNotMatch(styles, /\.record-center__(?:edit|delete)[^}]*position:\s*absolute/s)
})

test('every WXML file containing a button is covered by the alignment audit', () => {
  const discovered = findWxmlWithButtons(path.join(ROOT, 'miniprogram'))
  assert.deepEqual(discovered, allPlannedButtonFiles)
})

test('specialized components keep their deliberate content layouts', () => {
  assertButtonsClassified(intentionallySpecializedComponents, new Set([
    'bottom-nav__item',
    'font-size-control__option',
    'privacy-card__check',
    'stage-path__node',
    'stage-path__branch'
  ]))
})
