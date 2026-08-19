const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {
  FONT_SIZE_LEVELS,
  fontSizeClassFor
} = require('../../miniprogram/services/font-size-preference')

const MINIPROGRAM_ROOT = path.resolve(__dirname, '../../miniprogram')
const RECORD_WXML = path.join(MINIPROGRAM_ROOT, 'subpackages/wellness/pages/record/record.wxml')
const RECORD_WXSS = path.join(MINIPROGRAM_ROOT, 'subpackages/wellness/pages/record/record.wxss')
const SCIENCE_LIBRARY_PAGE_ROUTES = [
  'subpackages/science-library/pages/search/search',
  'subpackages/science-library/pages/article/article'
]

function registeredPageRoutes(appConfig) {
  return appConfig.pages.concat(
    (appConfig.subPackages || []).flatMap((subpackage) => (
      subpackage.pages.map((page) => `${subpackage.root}/${page}`)
    ))
  )
}

function fontCoverageFailures(miniprogramRoot, routes) {
  const failures = []
  for (const route of routes) {
    const scriptPath = path.join(miniprogramRoot, `${route}.js`)
    const templatePath = path.join(miniprogramRoot, `${route}.wxml`)
    const script = fs.readFileSync(scriptPath, 'utf8')
    const template = fs.readFileSync(templatePath, 'utf8')
    if (!/withFontSizePreference/.test(script)) failures.push(`${scriptPath} must wrap its page definition`)
    if (!/<view[^>]*class="[^"]*\{\{fontSizeClass\}\}/.test(template)) failures.push(`${templatePath} must apply the root font-size class`)
  }
  return failures
}

test('every registered page receives the global font-size preference and root class', () => {
  const appConfig = JSON.parse(fs.readFileSync(path.join(MINIPROGRAM_ROOT, 'app.json'), 'utf8'))
  const registeredPages = registeredPageRoutes(appConfig)

  assert.equal(registeredPages.length, 35)
  assert.deepEqual(registeredPages.slice(-9, -6), [
    'subpackages/breast-awareness/pages/home/home',
    'subpackages/breast-awareness/pages/article/article',
    'subpackages/breast-awareness/pages/profile/profile'
  ])
  assert.deepEqual(registeredPages.slice(-6, -4), SCIENCE_LIBRARY_PAGE_ROUTES)
  assert.deepEqual(registeredPages.slice(-4), [
    'subpackages/wellness/pages/record/record',
    'subpackages/wellness/pages/trends/trends',
    'subpackages/wellness/pages/reminders/reminders',
    'subpackages/wellness/pages/center/center'
  ])
  for (const treatmentPlanPage of [
    'pages/treatment-plan-editor/treatment-plan-editor',
    'pages/treatment-plan-list/treatment-plan-list',
    'pages/treatment-plan-history/treatment-plan-history'
  ]) assert.equal(registeredPages.includes(treatmentPlanPage), true, treatmentPlanPage)
  assert.deepEqual(fontCoverageFailures(MINIPROGRAM_ROOT, registeredPages), [])
})

test('font coverage audit rejects a registered page that omits the wrapper or root class', () => {
  const fixtureRoot = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'canoe-font-coverage-'))
  try {
    const route = 'subpackages/wellness/pages/record/record'
    const base = path.join(fixtureRoot, route)
    fs.mkdirSync(path.dirname(base), { recursive: true })
    fs.writeFileSync(`${base}.js`, 'Page({})\n')
    fs.writeFileSync(`${base}.wxml`, '<view class="wellness-record"></view>\n')

    assert.deepEqual(fontCoverageFailures(fixtureRoot, [route]), [
      `${base}.js must wrap its page definition`,
      `${base}.wxml must apply the root font-size class`
    ])
  } finally {
    fs.rmSync(fixtureRoot, { recursive: true, force: true })
  }
})

test('integrated awareness pages share the exact three global root font classes', () => {
  assert.deepEqual(FONT_SIZE_LEVELS, ['standard', 'large', 'extra-large'])
  assert.deepEqual(FONT_SIZE_LEVELS.map(fontSizeClassFor), [
    'font-size--standard', 'font-size--large', 'font-size--extra-large'
  ])
  assert.deepEqual(fontCoverageFailures(MINIPROGRAM_ROOT, [
    'subpackages/breast-awareness/pages/home/home',
    'subpackages/breast-awareness/pages/article/article',
    'subpackages/wellness/pages/center/center',
    'pages/companion/companion',
    'pages/profile/profile'
  ]), [])
})

test('the exact two pending science library pages inherit all global font sizes before registration', () => {
  assert.deepEqual(SCIENCE_LIBRARY_PAGE_ROUTES, [
    'subpackages/science-library/pages/search/search',
    'subpackages/science-library/pages/article/article'
  ])
  assert.deepEqual(fontCoverageFailures(MINIPROGRAM_ROOT, SCIENCE_LIBRARY_PAGE_ROUTES), [])
})

test('inline weight trend keeps the actual 3×2 font and width layout contract', () => {
  const wxml = fs.readFileSync(RECORD_WXML, 'utf8')
  const wxss = fs.readFileSync(RECORD_WXSS, 'utf8')

  for (const font of ['font-size-standard', 'font-size-large', 'font-size-extra-large']) {
    assert.match(wxml, /wellness-record \{\{fontSizeClass\}\}/, font)
    for (const width of [390, 320]) {
      assert.doesNotMatch(wxss, /wellness-record__trend-(?:card|details|row)[^{]*\{[^}]*(?:position:fixed|position:absolute)/s, `${font}:${width}`)
      if (width === 320) assert.match(wxss, /@media\(max-width:500px\)[\s\S]*wellness-record__trend-canvas/)
    }
  }

  assert.match(wxss, /\.wellness-record__trend-canvas\{[^}]*box-sizing:border-box[^}]*max-width:100%/s)
})
