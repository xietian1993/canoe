const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  FONT_SIZE_LEVELS,
  fontSizeClassFor
} = require('../../miniprogram/services/font-size-preference')
const {
  buildAwarenessCompanionSummary
} = require('../../miniprogram/domain/awareness-experience-summary')
const {
  normalizeAwarenessSummary: normalizeProfileAwarenessSummary
} = require('../../miniprogram/pages/profile/profile')

const PROJECT_ROOT = path.resolve(__dirname, '../..')
const MINIPROGRAM_ROOT = path.join(PROJECT_ROOT, 'miniprogram')
const APP_STYLES = fs.readFileSync(path.join(MINIPROGRAM_ROOT, 'app.wxss'), 'utf8')
const ACTION_STYLES = fs.readFileSync(path.join(MINIPROGRAM_ROOT, 'styles/action-button.wxss'), 'utf8')
const APP_CONFIG = JSON.parse(fs.readFileSync(path.join(MINIPROGRAM_ROOT, 'app.json'), 'utf8'))
const REGISTERED_ROUTES = new Set(APP_CONFIG.pages.concat(
  (APP_CONFIG.subPackages || []).flatMap((subpackage) => (
    subpackage.pages.map((page) => `${subpackage.root}/${page}`)
  ))
))

const SURFACES = [
  {
    name: 'awareness home',
    base: 'subpackages/breast-awareness/pages/home/home',
    rootClass: 'awareness',
    fixedNavigation: true,
    wrapChecks(styles) {
      assert.match(styles, /\.awareness__topic-grid\s*\{[^}]*flex-wrap\s*:\s*wrap/s)
      assert.match(styles, /\.awareness__article-meta\s*\{[^}]*flex-wrap\s*:\s*wrap/s)
    }
  },
  {
    name: 'awareness article',
    base: 'subpackages/breast-awareness/pages/article/article',
    rootClass: 'awareness-article',
    wrapChecks(styles) {
      assert.match(styles, /\.awareness-article__source-url\s*\{[^}]*(?:word-break\s*:\s*break-all|overflow-wrap\s*:\s*anywhere)/s)
    }
  },
  {
    name: 'awareness record center',
    base: 'subpackages/wellness/pages/center/center',
    rootClass: 'record-center',
    fixedNavigation: true,
    wrapChecks(styles, viewport) {
      assert.match(styles, /\.record-center__quick-actions[^\{]*\{[^}]*flex-wrap\s*:\s*wrap/s)
      assert.match(styles, /\.record-center__item-main\s*\{[^}]*flex-wrap\s*:\s*wrap/s)
      if (viewport === 'narrow') assert.match(styles, /@media\s*\(max-width\s*:\s*500px\)/s)
    }
  },
  {
    name: 'companion',
    base: 'pages/companion/companion',
    rootClass: 'companion',
    fixedNavigation: true,
    wrapChecks(styles, viewport) {
      assert.match(styles, /\.companion__pet-control\s*\{[^}]*white-space\s*:\s*normal/s)
      assert.match(styles, /\.companion__awareness-actions\s*\{[^}]*grid-template-columns\s*:\s*repeat\(2,\s*1fr\)/s)
      if (viewport === 'narrow') {
        assert.match(styles, /@media\s*\(max-width\s*:\s*340px\)[\s\S]*\.companion__awareness-actions[^\{]*\{[^}]*grid-template-columns\s*:\s*1fr/s)
      }
    }
  },
  {
    name: 'profile',
    base: 'pages/profile/profile',
    rootClass: 'profile',
    fixedNavigation: true,
    wrapChecks(styles, viewport) {
      assert.match(styles, /\.profile__actions\s*\{[^}]*flex-wrap\s*:\s*wrap/s)
      assert.match(styles, /\.profile__row\s*\{[^}]*min-height\s*:\s*var\(--touch-target\)/s)
      assert.match(styles, /\.profile__row\s*\{[^}]*white-space\s*:\s*normal/s)
      if (viewport === 'narrow') {
        assert.match(styles, /@media\s*\(max-width\s*:\s*340px\)[\s\S]*\.profile__summary-grid\s*\{[^}]*grid-template-columns\s*:\s*1fr/s)
      }
    }
  },
  {
    name: 'bottom navigation',
    base: 'components/bottom-nav/bottom-nav',
    component: true,
    wrapChecks(styles) {
      assert.match(styles, /\.bottom-nav__item\s*\{[^}]*min-width\s*:\s*0/s)
      assert.match(styles, /\.bottom-nav__label\s*\{[^}]*white-space\s*:\s*normal/s)
      assert.match(styles, /\.bottom-nav__label\s*\{[^}]*overflow-wrap\s*:\s*anywhere/s)
    }
  }
]

function readSurface(surface, extension) {
  return fs.readFileSync(path.join(MINIPROGRAM_ROOT, `${surface.base}.${extension}`), 'utf8')
}

function assertNoHorizontalScroll(surface, markup, styles) {
  assert.doesNotMatch(markup, /\bscroll-x\s*=\s*["']\{\{?true\}?\}["']/i, surface.name)
  assert.doesNotMatch(styles, /overflow-x\s*:\s*(?:auto|scroll)\b/i, surface.name)
  assert.doesNotMatch(styles, /white-space\s*:\s*nowrap\b/i, surface.name)
}

function assertFixedNavigationClearance(surface, markup, styles) {
  if (!surface.fixedNavigation) return
  assert.match(markup, /<bottom-nav\b[^>]*mode="\{\{experienceMode\}\}"/s, surface.name)
  assert.match(
    styles,
    new RegExp(`\\.${surface.rootClass}\\s*>\\s*bottom-nav\\s*\\{[^}]*position\\s*:\\s*fixed`, 's'),
    surface.name
  )
  assert.match(
    styles,
    new RegExp(`\\.${surface.rootClass}\\s*\\{[^}]*padding(?:-bottom)?\\s*:[^;}]*env\\(safe-area-inset-bottom\\)`, 's'),
    `${surface.name} must reserve content space above the fixed safe-area navigation`
  )
}

function assertFontAndViewportContract(surface, fontLevel, viewport) {
  const markup = readSurface(surface, 'wxml')
  const styles = readSurface(surface, 'wxss')

  if (surface.component) {
    assert.match(styles, /font-size\s*:\s*var\(--font-/s, surface.name)
    assert.match(styles, /\.bottom-nav__item\s*\{[^}]*min-height\s*:\s*88rpx/s, surface.name)
    assert.match(styles, /safe-area-inset-bottom/s, surface.name)
    assert.equal((markup.match(/wx:for="\{\{items\}\}"/g) || []).length, 1, surface.name)
  } else {
    const script = readSurface(surface, 'js')
    assert.equal(REGISTERED_ROUTES.has(surface.base), true, `${surface.name} must be registered`)
    assert.match(script, /withFontSizePreference/, `${surface.name} must consume the global preference`)
    assert.match(
      markup,
      new RegExp(`<view\\s+class="${surface.rootClass}\\s+\\{\\{fontSizeClass\\}\\}[^\"]*"`),
      `${surface.name} must apply the global root class`
    )
  }

  const fontClass = fontSizeClassFor(fontLevel)
  if (fontLevel !== 'standard') {
    assert.match(APP_STYLES, new RegExp(`\\.${fontClass}\\s*\\{`), `${surface.name} ${fontLevel}`)
  }
  assert.match(ACTION_STYLES, /min-height\s*:\s*var\(--touch-target\)/s)
  assert.match(APP_STYLES, /--touch-target\s*:\s*88rpx/s)
  assertNoHorizontalScroll(surface, markup, styles)
  assertFixedNavigationClearance(surface, markup, styles)
  surface.wrapChecks(styles, viewport)
}

function directRequires(source) {
  return Array.from(source.matchAll(/require\(["']([^"']+)["']\)/g), (match) => match[1])
}

function awarenessWindows(source) {
  const lines = source.split(/\r?\n/)
  return lines.flatMap((line, index) => (
    /awarenessSummary|AwarenessSummary/.test(line)
      ? lines.slice(Math.max(0, index - 8), Math.min(lines.length, index + 9))
      : []
  )).join('\n')
}

test('awareness summary consumers and navigation keep raw health details outside serialization boundaries', () => {
  const consumers = [
    path.join(PROJECT_ROOT, 'sources/miniprogram/pages/companion/companion.js'),
    path.join(MINIPROGRAM_ROOT, 'pages/profile/profile.js')
  ]
  const navigation = [
    path.join(MINIPROGRAM_ROOT, 'domain/primary-navigation.js'),
    path.join(MINIPROGRAM_ROOT, 'components/bottom-nav/bottom-nav.js')
  ]
  const rawField = /\b(?:note|valueKg|sleepAt|wakeAt|familyHistory|knownPathogenicVariant|concernType|specificChange|changeDetails|imagingResult|examinationResult)\b/

  for (const file of consumers) {
    const source = fs.readFileSync(file, 'utf8')
    const requires = directRequires(source)
    assert.equal(requires.some((request) => /local-pet-repository|local-wellness-repository|wellness\/repositories/.test(request)), false, file)
    assert.match(source, /getAwarenessSummary/, file)
    assert.doesNotMatch(source, rawField, file)
    assert.doesNotMatch(awarenessWindows(source), /JSON\.stringify|setStorage(?:Sync)?|recordReply\([^)]*awarenessSummary/s, file)
  }
  for (const file of navigation) {
    const source = fs.readFileSync(file, 'utf8')
    assert.doesNotMatch(source, rawField, file)
    assert.doesNotMatch(source, /JSON\.stringify|setStorage(?:Sync)?/s, file)
  }

  const wakeAt = Date.UTC(2026, 7, 12, 8)
  const measuredAt = Date.UTC(2026, 7, 12, 12)
  const summary = buildAwarenessCompanionSummary({
    observations: [{
      id: 'obs_12345678', observedAt: '2026-08-12', concernType: 'pain',
      note: 'PRIVATE_OBSERVATION_CHANGE', nextStep: 'prepare-appointment',
      createdAt: 100, updatedAt: 100
    }],
    sleepSessions: [{
      schemaVersion: 1, sessionId: 'slp_20260812_private',
      sleepAt: wakeAt - (8 * 60 * 60 * 1000), wakeAt, wakeDate: '2026-08-12',
      createdAt: wakeAt, updatedAt: wakeAt
    }],
    weightRecords: [{
      schemaVersion: 1, recordId: 'wgt_20260812', localDate: '2026-08-12',
      measuredAt, valueKg: 61.7, inputUnit: 'kg', createdAt: measuredAt, updatedAt: measuredAt
    }],
    today: '2026-08-13',
    familyHistory: 'PRIVATE_FAMILY_HISTORY',
    knownPathogenicVariant: 'PRIVATE_VARIANT',
    imagingResult: 'PRIVATE_IMAGING_RESULT'
  })
  assert.deepEqual(Object.keys(summary).sort(), [
    'hasPrepareConsultation', 'hasRecentSleep', 'hasRecentWeight',
    'latestObservationDate', 'observationCount'
  ])
  const serialized = JSON.stringify(summary)
  assert.doesNotMatch(serialized, /PRIVATE_|note|valueKg|sleepAt|wakeAt|familyHistory|knownPathogenicVariant|imagingResult/)
  assert.equal(normalizeProfileAwarenessSummary({ ...summary, note: 'PRIVATE_NOTE' }), null)
})

test('integrated awareness copy keeps diagnosis, risk, screening and food-treatment boundaries', () => {
  const copy = SURFACES.map((surface) => readSurface(surface, 'wxml')).join('\n')
  const prohibited = [
    /你(?:是|属于|已被判定为).{0,8}(?:乳腺癌|高风险|低风险)/,
    /(?:一定|肯定|就是).{0,4}(?:乳腺癌|良性|恶性)/,
    /(?:建议|必须|应该).{0,8}每(?:年|两年|\d+个月).{0,8}(?:筛查|乳腺X线|乳腺 X 线|超声|复查)/,
    /(?:食物|菌菇).{0,10}抑制.{0,6}雌激素/,
    /(?:补品|保健品).{0,8}(?:预防|治疗|治愈).{0,8}(?:癌症|乳腺癌)/
  ]
  for (const expression of prohibited) assert.doesNotMatch(copy, expression)
})

for (const surface of SURFACES) {
  for (const fontLevel of FONT_SIZE_LEVELS) {
    for (const viewport of ['regular', 'narrow']) {
      test(`${surface.name} supports ${fontLevel} text on a ${viewport} viewport (static contract)`, () => {
        assertFontAndViewportContract(surface, fontLevel, viewport)
      })
    }
  }
}
