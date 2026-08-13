const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { withFontSizePreference } = require('../../miniprogram/services/with-font-size-preference')
const { createWellnessRecordPageDefinition } = require('../../miniprogram/subpackages/wellness/pages/record/record')
const { createWellnessTrendsPageDefinition } = require('../../miniprogram/subpackages/wellness/pages/trends/trends')
const { createWellnessRemindersPageDefinition } = require('../../miniprogram/subpackages/wellness/pages/reminders/reminders')
const { createAwarenessRecordCenterDefinition } = require('../../miniprogram/subpackages/wellness/pages/center/center')

const projectRoot = path.resolve(__dirname, '../..')
const verifierPath = path.join(projectRoot, 'scripts/verify-miniprogram.js')
const {
  extractJsStringLiterals,
  REQUIRED_BOUNDARY_COPY,
  scanMiniProgram,
  verifyPackageSize,
  verifyVisualAssets
} = require('../../scripts/verify-miniprogram')

test('science packs avoid prohibited medical claims and oversized paragraphs', () => {
  const scienceRoot = path.join(projectRoot, 'miniprogram/content/science')
  const packFiles = fs.readdirSync(scienceRoot)
    .filter((name) => name.endsWith('.js') && !['science-sources.js', 'create-article.js', 'index.js'].includes(name))
  const source = packFiles.map((name) => fs.readFileSync(path.join(scienceRoot, name), 'utf8')).join('\n')

  assert.doesNotMatch(source, /专家审核|保证治愈|最佳方案|包治|百分之百治愈/)
  const { STAGE_SCIENCE_PACKS } = require('../../miniprogram/content/science')
  for (const article of STAGE_SCIENCE_PACKS.flatMap((pack) => pack.articles)) {
    for (const section of article.sections) {
      for (const paragraph of section.paragraphs) assert.ok(paragraph.length <= 450)
    }
  }
})

function makeFixture() {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-safety-'))
  fs.cpSync(path.join(projectRoot, 'project.config.json'), path.join(fixtureRoot, 'project.config.json'))
  fs.cpSync(path.join(projectRoot, 'miniprogram'), path.join(fixtureRoot, 'miniprogram'), { recursive: true })
  return fixtureRoot
}

function removeFixture(fixtureRoot) {
  fs.rmSync(fixtureRoot, { recursive: true, force: true })
}

test('registered mini-program UI exposes required boundaries without out-of-scope controls', () => {
  const result = scanMiniProgram(projectRoot)
  const visualAssets = verifyVisualAssets(projectRoot)
  const appConfig = JSON.parse(fs.readFileSync(path.join(projectRoot, 'miniprogram/app.json'), 'utf8'))
  const appSource = fs.readFileSync(path.join(projectRoot, 'miniprogram/app.js'), 'utf8')

  assert.deepEqual(result.missingRequiredCopy, [])
  assert.deepEqual(result.missingLocalClearPages, [])
  assert.deepEqual(result.forbiddenCopy, [])
  assert.deepEqual(result.legacyLanguageCopy, [])
  for (const copy of [
    '乳腺健康记录',
    '无论你正在筛查、等待结果、接受治疗或进入随访',
    '我现在所处的阶段',
    '先选择你现在所处的阶段',
    '我们不会自动替你同意'
  ]) {
    assert.equal(REQUIRED_BOUNDARY_COPY.includes(copy), true, `missing inclusive boundary: ${copy}`)
  }
  assert.equal(result.missingOnboardingGuideAction, false)
  for (const page of [
    'pages/onboarding/onboarding',
    'pages/journey/journey',
    'pages/stage-detail/stage-detail',
    'pages/companion/companion',
    'pages/profile/profile',
    'pages/privacy/privacy',
    'pages/treatment-calendar/treatment-calendar',
    'pages/treatment-record/treatment-record',
    'pages/treatment-reminder/treatment-reminder',
    'pages/treatment-plan-editor/treatment-plan-editor',
    'pages/science-article/science-article',
    'subpackages/wellness/pages/record/record',
    'subpackages/wellness/pages/trends/trends',
    'subpackages/wellness/pages/reminders/reminders',
    'subpackages/wellness/pages/center/center'
  ]) assert.equal(result.registeredPages.includes(page), true, page)
  for (const component of ['pet-avatar', 'pet-speech-bubble', 'state-panel']) {
    assert.equal(result.registeredComponents.includes(component), true, component)
  }
  assert.equal(result.assets.length, visualAssets.assets.length)
  assert.equal(Object.hasOwn(appConfig, 'permission'), false)
  assert.equal(Object.hasOwn(appConfig, 'requiredPrivateInfos'), false)
  assert.doesNotMatch(appSource, /wx\.cloud|cloud\.init|supportGroupCloudEnabled/)
})

test('wellness page shares stay neutral when private values, times, and notes are present', () => {
  const definitions = [
    withFontSizePreference(createWellnessRecordPageDefinition()),
    createWellnessTrendsPageDefinition(),
    createWellnessRemindersPageDefinition(),
    withFontSizePreference(createAwarenessRecordCenterDefinition())
  ]
  const privateData = {
    selectedDate: '2026-08-13',
    weightValue: '60',
    weightUnit: 'jin',
    valueKg: 63.7,
    sleepAt: 1786487400123,
    wakeAt: 1786512600456,
    note: '只应留在本机的 wellness 备注',
    recordId: 'wgt_20260813',
    weightTrendState: 'ready',
    weightTrendDetails: [{ localDate: '2026-08-13', label: '60.0 斤' }],
    weightDetails: [{ localDate: '2026-08-12', label: '63.7 kg' }]
  }

  for (const definition of definitions) {
    const appMessage = definition.onShareAppMessage.call({ data: privateData })
    const timeline = definition.onShareTimeline.call({ data: privateData })
    assert.deepEqual(appMessage, {
      title: '轻舟陪伴｜乳腺健康记录与温和科普',
      path: '/pages/onboarding/onboarding',
      imageUrl: '/assets/companion/companion-neutral.png'
    })
    assert.deepEqual(timeline, {
      title: '轻舟陪伴｜乳腺健康记录与温和科普',
      query: '',
      imageUrl: '/assets/companion/companion-neutral.png'
    })
    assert.doesNotMatch(JSON.stringify({ appMessage, timeline }), /60|63\.7|2026-08-13|1786487400123|1786512600456|wgt_|weightTrendDetails|jin|wellness 备注/)
  }
})

test('weight trend visuals stay static and avoid diagnostic direction colors', () => {
  const sources = [
    'miniprogram/subpackages/wellness/services/wellness-chart-canvas.js',
    'miniprogram/subpackages/wellness/pages/record/record.js',
    'miniprogram/subpackages/wellness/pages/record/record.wxss'
  ].map((file) => fs.readFileSync(path.join(projectRoot, file), 'utf8')).join('\n')

  assert.doesNotMatch(sources, /@keyframes|animation:|setInterval|setTimeout|requestAnimationFrame/)
  assert.doesNotMatch(sources, /#(?:ff0000|00ff00)|\bred\b|\bgreen\b/i)
})

test('treatment celebration stays finite, silent and free of background JavaScript timers', () => {
  const sources = [
    'miniprogram/components/pet-avatar/pet-avatar.js',
    'miniprogram/components/pet-avatar/pet-avatar.wxml',
    'miniprogram/components/pet-avatar/pet-avatar.wxss',
    'miniprogram/pages/treatment-calendar/treatment-calendar.js',
    'miniprogram/pages/treatment-calendar/treatment-calendar.wxml',
    'miniprogram/pages/treatment-calendar/treatment-calendar.wxss'
  ].map((file) => fs.readFileSync(path.join(projectRoot, file), 'utf8')).join('\n')

  assert.doesNotMatch(sources, /setInterval|setTimeout|requestAnimationFrame|\.gif\b|createInnerAudioContext|audioContext|<audio/i)
  assert.doesNotMatch(sources, /保证|治愈|胜利|必须坚持|不能放弃/)
  assert.match(sources, /pointer-events:\s*none/)
})

test('scanner rejects outdated journey language even when it is not interactive', () => {
  const fixtureRoot = makeFixture()
  try {
    const fixturePage = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    fs.appendFileSync(fixturePage, '\n<text>返回旅程</text>\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.legacyLanguageCopy, ['旅程'])
    assert.match(result.errors.join('\n'), /Outdated user-facing language: 旅程/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner reports an available forbidden control in a registered page fixture', () => {
  const fixtureRoot = makeFixture()
  try {
    const fixturePage = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    fs.appendFileSync(fixturePage, '\n<button bindtap="openChat">私聊</button>\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.forbiddenCopy, ['私聊'])
    assert.match(result.errors.join('\n'), /Forbidden available UI control: 私聊/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner treats event-bound generic WXML elements as interactive controls', () => {
  const fixtureRoot = makeFixture()
  try {
    const fixturePage = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    fs.appendFileSync(fixturePage, '\n<view bindtap="openChat">私聊</view>\n<view>不提供医院排名</view>\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.forbiddenCopy, ['私聊'])
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner evaluates nested and sibling interactive controls with descendant text and attributes', () => {
  const fixtureRoot = makeFixture()
  try {
    const fixturePage = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    fs.appendFileSync(fixturePage, [
      '',
      '<view class="wrapper">',
      '  <text>普通说明</text>',
      '  <button><view><text>私聊</text></view></button>',
      '  <button aria-label="用药推荐"><text>了解更多</text></button>',
      '  <view bindtap="openDoctor"><text>医生推荐</text></view>',
      '  <button><text>添加微信</text></button>',
      '</view>',
      ''
    ].join('\n'))

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.forbiddenCopy, ['医生推荐', '添加微信', '用药推荐', '私聊'].sort())
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner handles unclosed WXML deterministically and still inspects completed nested controls', () => {
  const fixtureRoot = makeFixture()
  try {
    const fixturePage = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    fs.appendFileSync(fixturePage, '\n<view><button><text>私聊</text></button><view bindtap="rank">医院排名')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.forbiddenCopy, ['医院排名', '私聊'].sort())
    assert.doesNotMatch(result.errors.join('\n'), /Unable to inspect source|Invalid or missing JSON/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner finds forbidden literals in registered component JavaScript but ignores comments', () => {
  const fixtureRoot = makeFixture()
  try {
    const fixtureScript = path.join(fixtureRoot, 'miniprogram/components/bottom-nav/bottom-nav.js')
    fs.appendFileSync(fixtureScript, "\n// 医院排名 is not a control here\nthis.setData({ label: '医生推荐' })\nwx.showActionSheet({ itemList: ['用药推荐'] })\n")

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.forbiddenCopy, ['医生推荐', '用药推荐'])
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner decodes escaped JavaScript strings and traverses template expressions', () => {
  const fixtureRoot = makeFixture()
  try {
    const fixtureScript = path.join(fixtureRoot, 'miniprogram/components/bottom-nav/bottom-nav.js')
    fs.appendFileSync(fixtureScript, [
      '',
      "this.setData({ label: '\\u533b\\u751f\\u63a8\\u8350' })",
      "wx.showActionSheet({ itemList: ['\\u{533b}\\u{751f}\\u{63a8}\\u{8350}'] })",
      "const quoted = '前缀\\'\\u533b\\u751f\\u63a8\\u8350'",
      "const templated = `前缀${'\\u533b\\u751f\\u63a8\\u8350'}后缀`",
      "const adjacent = '\\u533b\\u751f' + `推荐`",
      '// 医院排名 should remain a comment',
      ''
    ].join('\n'))

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.forbiddenCopy, ['医生推荐'])
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('literal decoder handles ECMAScript escapes and malformed escape sequences without evaluation', () => {
  const source = [
    "const basic = '\\x41\\u0042\\u{43}\\n\\t\\\\\\'\\\"'",
    "const continued = '医\\",
    "生推荐'",
    "const malformed = '\\u{not}'"
  ].join('\n')

  const values = extractJsStringLiterals(source)

  assert.equal(values[0], "ABC\n\t\\'\"")
  assert.equal(values.includes('医生推荐'), true)
  assert.equal(values.includes('u{not}'), true)
})

test('required boundary copy inside a WXML comment does not satisfy the scanner', () => {
  const fixtureRoot = makeFixture()
  try {
    const onboardingWxml = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.wxml')
    const source = fs.readFileSync(onboardingWxml, 'utf8')
    fs.writeFileSync(onboardingWxml, source.replace('这里不是诊疗工具', '<!-- 这里不是诊疗工具 -->'))
    const privacyWxml = path.join(fixtureRoot, 'miniprogram/pages/privacy/privacy.wxml')
    const privacySource = fs.readFileSync(privacyWxml, 'utf8')
    fs.writeFileSync(privacyWxml, privacySource.replace('这里不是诊疗工具', '<!-- 这里不是诊疗工具 -->'))

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.missingRequiredCopy, ['这里不是诊疗工具'])
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner requires the registered companion surfaces to disclose the platform identity', () => {
  const fixtureRoot = makeFixture()
  try {
    const companionPage = path.join(fixtureRoot, 'miniprogram/pages/companion/companion.wxml')
    const pageSource = fs.readFileSync(companionPage, 'utf8')
    fs.writeFileSync(companionPage, pageSource.replace('平台虚拟陪伴员', ''))

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.missingRequiredCopy, ['平台虚拟陪伴员'])
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects direct pet-avatar layer assets outside the shared renderer', () => {
  const fixtureRoot = makeFixture()
  try {
    const journeyPage = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    fs.appendFileSync(journeyPage, '\n<image class="journey__pet-copy" src="/assets/pet/avatar-v2/pet-static-fallback.png" />\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Direct pet-avatar asset outside shared renderer: pages\/journey\/journey/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects pet layer manifests imported under an indirect binding', () => {
  const fixtureRoot = makeFixture()
  try {
    const journeyLogic = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.js')
    const journeyMarkup = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    fs.appendFileSync(journeyLogic, '\nconst { PET_LAYER_ASSETS: reviewAssets } = require("../../components/pet-avatar/pet-avatar-assets")\n')
    fs.appendFileSync(journeyMarkup, '\n<image src="{{reviewAssets.fallback}}" />\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Pet layer manifest outside shared renderer: pages\/journey\/journey/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects direct pet-avatar layer assets from registered subpackage pages', () => {
  const fixtureRoot = makeFixture()
  try {
    const articlePage = path.join(fixtureRoot, 'miniprogram/subpackages/science-check-waiting/pages/article/article.wxml')
    fs.appendFileSync(articlePage, '\n<image src="/assets/pet/avatar-v2/pet-static-fallback.png" />\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Direct pet-avatar asset outside shared renderer: subpackages\/science-check-waiting\/pages\/article\/article/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects replacement pet anatomy assembled in a registered surface', () => {
  const fixtureRoot = makeFixture()
  try {
    const journeyWxml = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    const journeyWxss = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxss')
    fs.appendFileSync(journeyWxml, '\n<view class="pet-body"><view class="eye"></view><view class="mouth"></view></view>\n')
    fs.appendFileSync(journeyWxss, '\n.pet-body { border-radius: 50%; }\n.pet-body > .eye { border-radius: 50%; }\n.pet-body > .mouth { border-bottom: 2rpx solid; }\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Replacement pet anatomy renderer outside shared component: pages\/journey\/journey/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects pet shell containers assembled with prefixed face parts', () => {
  const fixtureRoot = makeFixture()
  try {
    const journeyWxml = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    const journeyWxss = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxss')
    fs.appendFileSync(journeyWxml, '\n<view class="pet-shell"><view class="pet-eye"></view><view class="pet-mouth"></view></view>\n')
    fs.appendFileSync(journeyWxss, '\n.pet-shell { border-radius: 50%; }\n.pet-eye { border-radius: 50%; }\n.pet-mouth { border-bottom: 2rpx solid; }\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Replacement pet anatomy renderer outside shared component: pages\/journey\/journey/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects onboarding illustrations nested inside interactive ancestors', () => {
  const fixtureRoot = makeFixture()
  try {
    const onboardingPage = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.wxml')
    const source = fs.readFileSync(onboardingPage, 'utf8')
    const illustration = '<image class="onboarding__companion" src="/assets/companion/companion-neutral.png" mode="aspectFit" />'
    const mutated = source.replace(illustration, `<view mut-bind:tap="onCompanionTap">${illustration}</view>`)
    assert.notEqual(mutated, source)
    fs.writeFileSync(onboardingPage, mutated)

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Interactive onboarding companion illustration: pages\/onboarding\/onboarding/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects onboarding illustrations nested inside native interactive controls', () => {
  const fixtureRoot = makeFixture()
  try {
    const onboardingPage = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.wxml')
    const source = fs.readFileSync(onboardingPage, 'utf8')
    const illustration = '<image class="onboarding__companion" src="/assets/companion/companion-neutral.png" mode="aspectFit" />'
    const mutated = source.replace(illustration, `<button>${illustration}</button>`)
    assert.notEqual(mutated, source)
    fs.writeFileSync(onboardingPage, mutated)

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Interactive onboarding companion illustration: pages\/onboarding\/onboarding/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects onboarding companion assets outside documented image tags', () => {
  const fixtureRoot = makeFixture()
  try {
    const onboardingLogic = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.js')
    fs.appendFileSync(onboardingLogic, '\nconst alternateCompanion = "/assets/companion/companion-neutral.png"\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Legacy companion asset outside documented onboarding illustration: pages\/onboarding\/onboarding/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects legacy companion assets inside the shared renderer', () => {
  const fixtureRoot = makeFixture()
  try {
    const petAvatarLogic = path.join(fixtureRoot, 'miniprogram/components/pet-avatar/pet-avatar.js')
    fs.appendFileSync(petAvatarLogic, '\nconst legacyFallback = "/assets/companion/companion-neutral.png"\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Legacy companion asset outside onboarding illustration: components\/pet-avatar\/pet-avatar/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner requires the user-facing local data clear entry on onboarding and profile', () => {
  const fixtureRoot = makeFixture()
  try {
    const onboardingPage = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.wxml')
    const source = fs.readFileSync(onboardingPage, 'utf8')
    fs.writeFileSync(onboardingPage, source.replaceAll('清除本机数据', ''))

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.missingRequiredCopy, [])
    assert.deepEqual(result.missingLocalClearPages, ['pages/onboarding/onboarding'])
    assert.match(result.errors.join('\n'), /Missing local clear action: pages\/onboarding\/onboarding/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects an onboarding clear label whose tap binding was removed', () => {
  const fixtureRoot = makeFixture()
  try {
    const onboardingPage = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.wxml')
    const source = fs.readFileSync(onboardingPage, 'utf8')
    const mutated = source.replace('bindtap="onClearLocalData"', '')
    assert.match(mutated, /清除本机数据/)
    fs.writeFileSync(onboardingPage, mutated)

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.missingLocalClearPages, ['pages/onboarding/onboarding'])
    assert.match(result.errors.join('\n'), /Missing local clear action: pages\/onboarding\/onboarding/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects onboarding guidance whose visible skip control lost its action', () => {
  const fixtureRoot = makeFixture()
  try {
    const onboardingPage = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.wxml')
    const source = fs.readFileSync(onboardingPage, 'utf8')
    const mutated = source.replace('bindtap="onSkipGuide"', '')
    assert.match(mutated, /跳过引导/)
    fs.writeFileSync(onboardingPage, mutated)

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.equal(result.missingOnboardingGuideAction, true)
    assert.match(result.errors.join('\n'), /Missing actionable onboarding guide skip/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects a profile clear label bound to the wrong tap handler', () => {
  const fixtureRoot = makeFixture()
  try {
    const progressPage = path.join(fixtureRoot, 'miniprogram/pages/profile/profile.wxml')
    const source = fs.readFileSync(progressPage, 'utf8')
    const mutated = source.replace('bindtap="onClearLocalData"', 'bind:tap="onSomethingElse"')
    assert.match(mutated, /清除本机数据/)
    fs.writeFileSync(progressPage, mutated)

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.missingLocalClearPages, ['pages/profile/profile'])
    assert.match(result.errors.join('\n'), /Missing local clear action: pages\/profile\/profile/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner accepts the colon-form tap binding for an actionable clear control', () => {
  const fixtureRoot = makeFixture()
  try {
    const progressPage = path.join(fixtureRoot, 'miniprogram/pages/profile/profile.wxml')
    const source = fs.readFileSync(progressPage, 'utf8')
    fs.writeFileSync(progressPage, source.replace('bindtap="onClearLocalData"', 'bind:tap="onClearLocalData"'))

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.missingLocalClearPages, [])
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner follows nested usingComponents before scanning component controls', () => {
  const fixtureRoot = makeFixture()
  try {
    const onboardingConfigPath = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.json')
    const onboardingConfig = JSON.parse(fs.readFileSync(onboardingConfigPath, 'utf8'))
    delete onboardingConfig.usingComponents['privacy-card']
    fs.writeFileSync(onboardingConfigPath, JSON.stringify(onboardingConfig))
    const stagePathConfig = path.join(fixtureRoot, 'miniprogram/components/stage-path/stage-path.json')
    fs.writeFileSync(stagePathConfig, JSON.stringify({
      component: true,
      usingComponents: { 'privacy-card': '../privacy-card/privacy-card' }
    }))
    fs.appendFileSync(path.join(fixtureRoot, 'miniprogram/components/privacy-card/privacy-card.wxml'), '\n<view catch:tap="openChat">私聊</view>\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.equal(result.registeredComponents.includes('privacy-card'), true)
    assert.equal(result.registeredComponents.includes('pet-speech-bubble'), true)
    assert.deepEqual(result.forbiddenCopy, ['私聊'])
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects symlinks in mini-program packages and prototype trees', (t) => {
  const packageFixture = makeFixture()
  const prototypeFixture = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-prototype-link-'))
  const target = path.join(os.tmpdir(), `canoe-link-target-${process.pid}`)
  try {
    fs.writeFileSync(target, 'outside')
    try {
      fs.symlinkSync(target, path.join(packageFixture, 'miniprogram', 'outside-link'))
      fs.mkdirSync(path.join(prototypeFixture, 'prototypes/mvp/mobile'), { recursive: true })
      fs.symlinkSync(target, path.join(prototypeFixture, 'prototypes/mvp/mobile/outside.png'))
    } catch (error) {
      t.skip(`symlink fixture unsupported on this platform: ${error.code || error.message}`)
      return
    }

    const packageResult = scanMiniProgram(packageFixture, { prototypeManifest: {} })
    const prototypeResult = scanMiniProgram(prototypeFixture, { inspectMiniProgram: false, prototypeManifest: {} })
    const expectedLinkResult = scanMiniProgram(prototypeFixture, {
      inspectMiniProgram: false,
      prototypeManifest: { 'prototypes/mvp/mobile/outside.png': 'a'.repeat(64) }
    })

    assert.match(packageResult.errors.join('\n'), /Symlink not allowed in mini-program package/)
    assert.match(prototypeResult.errors.join('\n'), /Symlink not allowed in prototype assets/)
    assert.match(expectedLinkResult.errors.join('\n'), /Symlink not allowed in prototype assets/)
    assert.doesNotMatch(expectedLinkResult.errors.join('\n'), /Prototype SHA-256 mismatch/)
  } finally {
    removeFixture(packageFixture)
    removeFixture(prototypeFixture)
    fs.rmSync(target, { force: true })
  }
})

test('scanner rejects unsafe and duplicate injected prototype manifest paths', () => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-prototype-manifest-'))
  try {
    const result = scanMiniProgram(fixtureRoot, {
      inspectMiniProgram: false,
      prototypeManifest: [
        ['prototypes/mvp/mobile/reference.png', 'a'.repeat(64)],
        ['prototypes/mvp/mobile/reference.png', 'a'.repeat(64)],
        ['prototypes/mvp/../escape.png', 'b'.repeat(64)],
        ['/tmp/absolute.png', 'c'.repeat(64)]
      ]
    })

    assert.match(result.errors.join('\n'), /Duplicate prototype manifest path/)
    assert.match(result.errors.join('\n'), /Invalid prototype manifest path/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner does not read a symlinked registered component configuration', (t) => {
  const fixtureRoot = makeFixture()
  const target = path.join(os.tmpdir(), `canoe-component-json-${process.pid}`)
  try {
    fs.writeFileSync(target, '{ malformed external JSON')
    const componentJson = path.join(fixtureRoot, 'miniprogram/components/stage-path/stage-path.json')
    fs.rmSync(componentJson)
    try {
      fs.symlinkSync(target, componentJson)
    } catch (error) {
      t.skip(`symlink fixture unsupported on this platform: ${error.code || error.message}`)
      return
    }

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Symlink not allowed/)
    assert.doesNotMatch(result.errors.join('\n'), /Invalid or missing JSON/)
  } finally {
    removeFixture(fixtureRoot)
    fs.rmSync(target, { force: true })
  }
})

test('scanner rejects a component inventory that is not registered by the release pages', () => {
  const fixtureRoot = makeFixture()
  try {
    const pageConfig = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.json')
    const config = JSON.parse(fs.readFileSync(pageConfig, 'utf8'))
    delete config.usingComponents['privacy-card']
    fs.writeFileSync(pageConfig, JSON.stringify(config))

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Registered components must match expected release component membership/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner detects prototype PNG tampering against an injected immutable manifest', () => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-prototype-'))
  try {
    const relativeFile = 'prototypes/mvp/mobile/reference.png'
    const target = path.join(fixtureRoot, relativeFile)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, 'changed-by-fixture')
    const expectedHash = crypto.createHash('sha256').update('accepted-at-779aad8').digest('hex')

    const result = scanMiniProgram(fixtureRoot, {
      inspectMiniProgram: false,
      prototypeManifest: { [relativeFile]: expectedHash }
    })

    assert.match(result.errors.join('\n'), /Prototype SHA-256 mismatch: prototypes\/mvp\/mobile\/reference\.png/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('verifier CLI prints deterministic handoff counts and pass result', () => {
  const run = spawnSync(process.execPath, [verifierPath], {
    cwd: projectRoot,
    encoding: 'utf8'
  })

  assert.equal(run.status, 0, run.stderr)
  const assetCounts = [...run.stdout.matchAll(/^assets=(\d+)$/gm)]
  assert.match(run.stdout, /^pages=\d+$/m)
  assert.match(run.stdout, /^pages=35$/m)
  assert.match(run.stdout, /^components=\d+$/m)
  assert.equal(assetCounts.length, 1, 'expected exactly one deterministic assets handoff count')
  assert.equal(Number(assetCounts[0][1]), verifyVisualAssets(projectRoot).assets.length)
  assert.match(run.stdout, /^package_bytes=\d+$/m)
  assert.match(run.stdout, /^main_package_bytes=\d+$/m)
  assert.match(run.stdout, /^total_package_bytes=\d+$/m)
  assert.match(run.stdout, /^science_stages=8$/m)
  assert.match(run.stdout, /^science_articles=61$/m)
  assert.match(run.stdout, /^science_sources=30$/m)
  assert.match(run.stdout, /^science_articles_existing=77$/m)
  assert.match(run.stdout, /^science_articles_new=13$/m)
  assert.match(run.stdout, /^science_search_documents=90$/m)
  assert.match(run.stdout, /^science_search_sections=190$/m)
  assert.match(run.stdout, /^prototype_assets=17$/m)
  assert.match(run.stdout, /^RESULT=PASS$/m)
})

test('package verifier measures main and subpackages independently', () => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-packages-'))
  try {
    const miniprogramRoot = path.join(fixtureRoot, 'miniprogram')
    const subpackageRoot = path.join(miniprogramRoot, 'subpackages/science')
    fs.mkdirSync(subpackageRoot, { recursive: true })
    fs.writeFileSync(path.join(miniprogramRoot, 'app.json'), JSON.stringify({
      pages: ['pages/home/home'],
      subPackages: [{ root: 'subpackages/science', pages: ['pages/article/article'] }]
    }))
    fs.writeFileSync(path.join(miniprogramRoot, 'main.bin'), Buffer.alloc(1024 * 1024))
    fs.writeFileSync(path.join(subpackageRoot, 'science.bin'), Buffer.alloc(1024 * 1024))

    const result = verifyPackageSize(fixtureRoot)

    assert.deepEqual(result.errors, [])
    assert.ok(result.totalBytes > 1.8 * 1024 * 1024)
    assert.ok(result.packageBytes.main < 2 * 1024 * 1024)
    assert.ok(result.packageBytes['subpackages/science'] < 2 * 1024 * 1024)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('package verifier reserves 8 KiB below 1.8 MiB for main and keeps the full subpackage limit', () => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-package-headroom-'))
  const maxSinglePackageBytes = Math.floor(1.8 * 1024 * 1024)
  const maxMainPackageBytes = maxSinglePackageBytes - (8 * 1024)
  try {
    const miniprogramRoot = path.join(fixtureRoot, 'miniprogram')
    const subpackageRoot = path.join(miniprogramRoot, 'subpackages/wellness')
    fs.mkdirSync(subpackageRoot, { recursive: true })
    const appPath = path.join(miniprogramRoot, 'app.json')
    fs.writeFileSync(appPath, JSON.stringify({
      pages: ['pages/home/home'],
      subPackages: [{ root: 'subpackages/wellness', pages: ['pages/record/record'] }]
    }))
    const appBytes = fs.statSync(appPath).size
    const mainFile = path.join(miniprogramRoot, 'main.bin')
    const subpackageFile = path.join(subpackageRoot, 'wellness.bin')
    fs.writeFileSync(mainFile, Buffer.alloc(maxMainPackageBytes - appBytes))
    fs.writeFileSync(subpackageFile, Buffer.alloc(maxSinglePackageBytes))

    const atLimits = verifyPackageSize(fixtureRoot)
    assert.deepEqual(atLimits.errors, [])
    assert.equal(atLimits.packageBytes.main, maxMainPackageBytes)
    assert.equal(atLimits.packageBytes['subpackages/wellness'], maxSinglePackageBytes)

    fs.appendFileSync(mainFile, Buffer.from([0]))
    fs.appendFileSync(subpackageFile, Buffer.from([0]))
    const overLimits = verifyPackageSize(fixtureRoot)
    assert.match(overLimits.errors.join('\n'), /Main package exceeds .*8 KiB.*1879245 bytes/)
    assert.match(overLimits.errors.join('\n'), /Subpackage subpackages\/wellness exceeds 1\.8 MiB safety budget: 1887437 bytes/)
  } finally {
    removeFixture(fixtureRoot)
  }
})
