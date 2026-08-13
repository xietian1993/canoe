const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { verifyProject } = require('../../scripts/verify-miniprogram')

test('native shell declares onboarding and valid miniprogramRoot', () => {
  const result = verifyProject(path.resolve(__dirname, '../..'))
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.pages.includes('pages/onboarding/onboarding'), true)
  assert.equal(result.pages.includes('pages/treatment-plan-editor/treatment-plan-editor'), true)
  assert.equal(result.pages.includes('pages/treatment-plan-history/treatment-plan-history'), true)
  assert.equal(result.pages.includes('pages/treatment-plan-list/treatment-plan-list'), true)
  assert.equal(result.pages.includes('pages/treatment-reminder/treatment-reminder'), true)
  assert.equal(result.pages.includes('pages/treatment-reminder-detail/treatment-reminder-detail'), true)
  assert.equal(result.pages.at(-1), 'pages/science-article/science-article')
})

test('science, awareness, and wellness subpackages keep their exact release order', () => {
  const app = JSON.parse(fs.readFileSync(path.join(__dirname, '../../miniprogram/app.json'), 'utf8'))
  assert.deepEqual(app.subPackages.map((pack) => pack.root), [
    'subpackages/science-check-waiting',
    'subpackages/science-diagnosis-understanding',
    'subpackages/science-treatment-planning',
    'subpackages/science-preoperative-treatment',
    'subpackages/science-surgery-recovery',
    'subpackages/science-radio-chemo-adjuvant',
    'subpackages/science-long-term-recovery',
    'subpackages/science-follow-up-life',
    'subpackages/breast-awareness',
    'subpackages/science-library',
    'subpackages/wellness'
  ])
  for (const pack of app.subPackages.slice(0, 8)) {
    assert.deepEqual(pack.pages, ['pages/article/article'])
    assert.equal(Object.hasOwn(pack, 'independent'), false)
  }
  assert.deepEqual(app.subPackages[8], {
    root: 'subpackages/breast-awareness',
    pages: ['pages/home/home', 'pages/article/article', 'pages/profile/profile']
  })
  assert.deepEqual(app.subPackages[9], {
    root: 'subpackages/science-library',
    pages: ['pages/search/search', 'pages/article/article']
  })
  assert.deepEqual(app.subPackages[10], {
    root: 'subpackages/wellness',
    pages: ['pages/record/record', 'pages/trends/trends', 'pages/reminders/reminders', 'pages/center/center']
  })
})

test('science listening does not block launch before WechatSI is authorized', () => {
  const app = JSON.parse(fs.readFileSync(path.join(__dirname, '../../miniprogram/app.json'), 'utf8'))
  assert.equal(Object.hasOwn(app, 'plugins'), false)
})

test('science library remains static, local and permission free', () => {
  const source = fs.readdirSync(path.join(__dirname, '../../miniprogram/content/science'))
    .filter((name) => name.endsWith('.js'))
    .map((name) => fs.readFileSync(path.join(__dirname, '../../miniprogram/content/science', name), 'utf8'))
    .join('\n')
  assert.doesNotMatch(source, /wx\.request|wx\.cloud|web-view|requiredPrivateInfos|setStorage|setStorageSync/)
})

test('page modules only require paths that resolve to JavaScript files in the WeChat runtime', () => {
  const pagesRoot = path.join(__dirname, '../../miniprogram/pages')
  const pageScripts = fs.readdirSync(pagesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(pagesRoot, entry.name, `${entry.name}.js`))
    .filter((filename) => fs.existsSync(filename))

  const unresolvedImports = []
  for (const filename of pageScripts) {
    const source = fs.readFileSync(filename, 'utf8')
    for (const match of source.matchAll(/require\((['"])(\.{1,2}\/[^'"]+)\1\)/g)) {
      const importPath = path.resolve(path.dirname(filename), match[2])
      const resolvesToFile = [importPath, `${importPath}.js`]
        .some((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile())
      if (!resolvesToFile) unresolvedImports.push(`${path.relative(pagesRoot, filename)}: ${match[2]}`)
    }
  }

  assert.deepEqual(unresolvedImports, [])
})
