const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../..')
const miniprogramRoot = path.join(root, 'miniprogram')
const app = JSON.parse(fs.readFileSync(path.join(miniprogramRoot, 'app.json'), 'utf8'))

function registeredPages() {
  const main = app.pages.map((route) => ({
    route,
    filename: path.join(miniprogramRoot, `${route}.js`),
    kind: route === 'pages/science-article/science-article' ? 'public-science' : 'generic'
  }))
  const packs = app.subPackages.flatMap((pack) => pack.pages.map((page) => ({
    route: `${pack.root}/${page}`,
    filename: path.join(miniprogramRoot, pack.root, `${page}.js`),
    kind: /^subpackages\/science-/.test(pack.root) && page === 'pages/article/article'
      ? 'public-science'
      : 'generic'
  })))
  return main.concat(packs)
}

test('all registered pages receive universal friend and timeline sharing', () => {
  const pages = registeredPages()
  assert.equal(pages.length, 35)
  assert.deepEqual(pages.slice(-6).map((page) => page.route), [
    'subpackages/science-library/pages/search/search',
    'subpackages/science-library/pages/article/article',
    'subpackages/wellness/pages/record/record',
    'subpackages/wellness/pages/trends/trends',
    'subpackages/wellness/pages/reminders/reminders',
    'subpackages/wellness/pages/center/center'
  ])
  for (const page of pages) {
    assert.equal(fs.existsSync(page.filename), true, page.route)
    const source = fs.readFileSync(page.filename, 'utf8')
    assert.match(source, /withFontSizePreference\(/, page.route)
  }
  const wrapperSource = fs.readFileSync(path.join(miniprogramRoot, 'services/with-font-size-preference.js'), 'utf8')
  const sharingSource = fs.readFileSync(path.join(miniprogramRoot, 'services/page-sharing.js'), 'utf8')
  assert.match(wrapperSource, /withSafePageSharing\(/)
  assert.match(sharingSource, /onShareAppMessage/)
  assert.match(sharingSource, /onShareTimeline/)
  assert.match(sharingSource, /shareAppMessage.{0,80}shareTimeline/)
})

test('article-aware timeline payloads remain limited to the ten public science registrations', () => {
  const pages = registeredPages()
  const publicRoutes = pages.filter((page) => page.kind === 'public-science').map((page) => page.route)
  assert.deepEqual(publicRoutes, [
    'pages/science-article/science-article',
    'subpackages/science-check-waiting/pages/article/article',
    'subpackages/science-diagnosis-understanding/pages/article/article',
    'subpackages/science-treatment-planning/pages/article/article',
    'subpackages/science-preoperative-treatment/pages/article/article',
    'subpackages/science-surgery-recovery/pages/article/article',
    'subpackages/science-radio-chemo-adjuvant/pages/article/article',
    'subpackages/science-long-term-recovery/pages/article/article',
    'subpackages/science-follow-up-life/pages/article/article',
    'subpackages/science-library/pages/article/article'
  ])
  assert.equal(publicRoutes.includes('subpackages/breast-awareness/pages/home/home'), false)

  const mainArticleSource = fs.readFileSync(path.join(miniprogramRoot, 'pages/science-article/science-article.js'), 'utf8')
  const packFactorySource = fs.readFileSync(path.join(miniprogramRoot, 'content/science/create-pack-page.js'), 'utf8')
  const sharingSource = fs.readFileSync(path.join(miniprogramRoot, 'services/page-sharing.js'), 'utf8')
  assert.match(mainArticleSource, /sharePublicScience:\s*true/)
  assert.match(packFactorySource, /sharePublicScience:\s*true/)
  assert.match(sharingSource, /onShareTimeline/)

  for (const page of pages.filter((item) => item.kind === 'generic')) {
    const source = fs.readFileSync(page.filename, 'utf8')
    assert.doesNotMatch(source, /sharePublicScience:\s*true/, page.route)
  }
})

test('sharing stays local and uses the fixed safe onboarding assets', () => {
  const source = fs.readFileSync(path.join(miniprogramRoot, 'services/page-sharing.js'), 'utf8')
  assert.doesNotMatch(source, /generateUrlLink|wx\.request|wx\.cloud|cloud\.init/)
  assert.match(source, /\/pages\/onboarding\/onboarding/)
  assert.match(source, /\/assets\/companion\/companion-neutral\.png/)
})
