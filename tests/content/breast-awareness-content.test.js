const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { AWARENESS_ARTICLES, getAwarenessArticles } = require('../../miniprogram/subpackages/breast-awareness/content')
const projectRoot = path.resolve(__dirname, '../..')

const ARTICLE_IDS = [
  'daily-changes',
  'self-awareness-boundaries',
  'screening-and-symptoms',
  'lumps-and-fibroadenoma',
  'dense-breasts-and-imaging',
  'when-to-make-an-appointment',
  'prepare-for-consultation',
  'modifiable-risk',
  'risk-and-genetics'
]
const ILLUSTRATION_CAPTION = '医学科普示意图，仅帮助理解；不能替代医生诊断和检查解读。'

test('daily breast awareness library publishes the nine approved non-diagnostic topics with public sources', () => {
  assert.equal(AWARENESS_ARTICLES.length, 9)
  assert.deepEqual(AWARENESS_ARTICLES.map((article) => article.id), [
    'daily-changes',
    'self-awareness-boundaries',
    'screening-and-symptoms',
    'lumps-and-fibroadenoma',
    'dense-breasts-and-imaging',
    'when-to-make-an-appointment',
    'prepare-for-consultation',
    'modifiable-risk',
    'risk-and-genetics'
  ])
  assert.equal(AWARENESS_ARTICLES.every((article) => (
    article.title && article.summary && article.body && article.sources.length > 0 &&
    Array.isArray(article.keyPoints) && article.keyPoints.length >= 3 &&
    Array.isArray(article.sections) && article.sections.length >= 2 &&
    article.sections.every((section) => section.title && Array.isArray(section.paragraphs) && Array.isArray(section.bullets)) &&
    Array.isArray(article.actions) && article.actions.length >= 2 &&
    Array.isArray(article.doctorQuestions) && article.doctorQuestions.length >= 2
  )), true)
})

test('daily breast awareness copy is medically bounded and does not make diagnosis, risk, or frequency claims', () => {
  const copy = AWARENESS_ARTICLES.map((article) => `${article.summary} ${article.body}`).join('\n')
  assert.equal(/你是癌症|一定是癌|良性结论|高风险|低风险|每年一次|每\d+个月/.test(copy), false)
  assert.equal(copy.includes('不能替代医生'), true)
  assert.equal(copy.includes('自我观察不能替代'), true)
})

test('expanded awareness copy covers the requested decisions without food or screening misinformation', () => {
  const copy = JSON.stringify(AWARENESS_ARTICLES)
  assert.match(copy, /自我观察不是筛查/)
  assert.match(copy, /手指指腹/)
  assert.match(copy, /亚洲人群/)
  assert.match(copy, /操作者|扫查/)
  assert.match(copy, /豆浆/)
  assert.match(copy, /蜂王浆/)
  assert.match(copy, /BRCA/)
  assert.match(copy, /不可逆/)
  assert.match(copy, /口服避孕药/)
  assert.equal(/应(该|当).{0,6}(少吃|避免).{0,8}含雌激素食物|食物(可以|能够).{0,6}抑制.{0,6}雌激素|豆浆(不能喝|会致癌)|熬夜(导致|造成)乳腺癌/.test(copy), false)
  assert.equal(/可以保证不会患病|能够保证预防|统一(每年|筛查频率)/.test(copy), false)
})

test('every expanded article resolves its source identifiers and returns complete source metadata', () => {
  const articles = getAwarenessArticles()
  assert.equal(articles.length, 9)
  for (const article of articles) {
    assert.equal(article.sources.length, AWARENESS_ARTICLES.find((item) => item.id === article.id).sources.length)
    for (const source of article.sources) {
      assert.ok(source.institution)
      assert.ok(source.title)
      assert.ok(Number.isInteger(source.year))
      assert.match(source.url, /^https:\/\//)
    }
  }
})

test('awareness article reads are defensive copies', () => {
  const articles = getAwarenessArticles()
  articles[0].title = 'changed'
  assert.notEqual(getAwarenessArticles()[0].title, 'changed')
})

test('awareness discovery keywords are unique and point to existing article sections', () => {
  const keywords = AWARENESS_ARTICLES.flatMap((article) => (
    article.discoverKeywords.map((keyword) => ({ article, keyword }))
  ))
  assert.equal(keywords.length, 21)
  assert.equal(new Set(keywords.map(({ keyword }) => keyword.id)).size, 21)
  for (const { article, keyword } of keywords) {
    assert.match(keyword.id, /^[a-z0-9-]+$/)
    assert.equal(typeof keyword.label, 'string')
    assert.equal(keyword.label.trim().length > 0, true)
    assert.equal(keyword.sectionIndex === null || Boolean(article.sections[keyword.sectionIndex]), true)
  }
})

test('awareness discovery keywords keep the reviewed three-batch order and labels', () => {
  const keywords = AWARENESS_ARTICLES.flatMap((article) => article.discoverKeywords)
  assert.deepEqual(keywords.map(({ id, label }) => `${id}|${label}`), [
    'daily-changes|我发现了乳腺变化',
    'skin-and-nipple-changes|皮肤与乳头变化',
    'self-observation|正确自我观察',
    'self-observation-boundaries|自查有哪些边界',
    'screening-or-symptoms|筛查还是因症就医',
    'asian-dense-breasts|亚洲致密乳腺',
    'lumps-and-fibroadenoma|结节与纤维腺瘤',
    'breast-density|乳腺密度怎么看',
    'ultrasound-limitations|超声检查受哪些影响',
    'when-to-appointment|什么时候适合预约',
    'prepare-for-consultation|我准备去医院咨询',
    'ask-about-report|报告该怎么问',
    'alcohol-and-risk|饮酒与乳腺癌风险',
    'exercise-and-weight|运动与体重',
    'soy-milk|豆浆能不能喝',
    'supplements-and-estrogen|补品与雌激素',
    'late-nights-and-shift-work|熬夜与夜班',
    'family-history-and-risk|家族史与风险',
    'brca-and-genetic-testing|BRCA 与遗传检测',
    'preventive-surgery|预防性手术的利弊',
    'oral-contraceptives|避孕药如何权衡'
  ])
})

test('every awareness article provides one local, accessible, non-diagnostic illustration', () => {
  assert.deepEqual(AWARENESS_ARTICLES.map(({ id }) => id), ARTICLE_IDS)
  for (const article of AWARENESS_ARTICLES) {
    assert.match(article.illustration.src, /^\/subpackages\/breast-awareness\/assets\/illustrations\/[a-z-]+\.jpg$/)
    assert.equal(article.illustration.caption, ILLUSTRATION_CAPTION)
    assert.equal(article.illustration.alt.length > 12, true)
    assert.equal(/癌症|恶性|高风险|低风险|每年|每\d+个月/.test(article.illustration.alt), false)
  }
})

test('article illustration reads remain defensive copies', () => {
  const articles = getAwarenessArticles()
  articles[0].illustration.alt = 'changed'
  assert.notEqual(getAwarenessArticles()[0].illustration.alt, 'changed')
})

test('awareness illustration assets exist inside the awareness subpackage', () => {
  for (const article of AWARENESS_ARTICLES) {
    const asset = path.join(projectRoot, 'miniprogram', article.illustration.src)
    assert.equal(fs.existsSync(asset), true, asset)
    assert.equal(fs.statSync(asset).size > 0, true, asset)
  }
})
