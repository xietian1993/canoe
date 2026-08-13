const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { getStageScienceCards } = require('../../miniprogram/content/science')
const { getScienceIllustrationMetadata } = require('../../miniprogram/content/science/science-illustrations')
const { resolvePackArticle, createPackPageDefinition } = require('../../miniprogram/content/science/create-pack-page')

const STAGE_IDS = [
  'check-waiting',
  'diagnosis-understanding',
  'treatment-planning',
  'preoperative-treatment',
  'surgery-recovery',
  'radio-chemo-adjuvant',
  'long-term-recovery',
  'follow-up-life'
]

test('each science subpackage resolves only articles from its own stage', () => {
  for (const [index, stageId] of STAGE_IDS.entries()) {
    const pageRoot = path.join(__dirname, `../../miniprogram/subpackages/science-${stageId}/pages/article`)
    for (const extension of ['js', 'json', 'wxml', 'wxss']) {
      assert.equal(fs.existsSync(path.join(pageRoot, `article.${extension}`)), true, `${stageId} missing ${extension}`)
    }
    const wrapper = require(path.join(pageRoot, 'article.js'))
    const first = getStageScienceCards(stageId)[0]
    const otherStage = STAGE_IDS[(index + 1) % STAGE_IDS.length]
    const foreign = getStageScienceCards(otherStage)[0]
    const ready = wrapper.resolvePackArticle({ articleId: first.articleId })
    assert.equal(ready.viewState, 'ready')
    assert.equal(ready.article.stageId, stageId)
    const visual = getScienceIllustrationMetadata(first.articleId)
    assert.equal(ready.illustration, visual.reviewStatus === 'approved' ? visual : null)
    assert.equal(wrapper.resolvePackArticle({ articleId: foreign.articleId }).viewState, 'not-found')
    assert.equal(wrapper.resolvePackArticle({ articleId: '../private' }).viewState, 'not-found')

    const config = JSON.parse(fs.readFileSync(path.join(pageRoot, 'article.json'), 'utf8'))
    assert.equal(config.usingComponents['science-article-view'], '/components/science-article-view/science-article-view')
    const wxml = fs.readFileSync(path.join(pageRoot, 'article.wxml'), 'utf8')
    assert.match(wxml, /viewState === 'loading'/)
    assert.match(wxml, /science-article-view/)
    assert.match(wxml, /重新返回选择/)
  }
})

test('pack page requests one safe section and invalid ids stay at the article top', () => {
  assert.equal(resolvePackArticle('treatment-planning', {
    articleId: 'her2-positive-treatment', sectionId: 'care-team'
  }).targetSectionId, 'care-team')
  assert.equal(resolvePackArticle('treatment-planning', {
    articleId: 'her2-positive-treatment', sectionId: '../private'
  }).targetSectionId, '')
})

test('all stage article templates pass their reduced-motion state to the shared reader', () => {
  for (const stageId of STAGE_IDS) {
    const filename = path.join(__dirname, `../../miniprogram/subpackages/science-${stageId}/pages/article/article.wxml`)
    const wxml = fs.readFileSync(filename, 'utf8')
    assert.match(wxml, /<science-article-view[^>]*reduced-motion="\{\{reducedMotion\}\}"/)
  }
})

test('pack page reads reduced motion from the saved pet profile before anchor scroll', async () => {
  const definition = createPackPageDefinition('treatment-planning', {
    getPetRepository: () => ({ getProfile: async () => ({ ok: true, data: { reducedMotion: true } }) })
  })
  const scrolls = []
  const page = {
    data: structuredClone(definition.data),
    setData(patch, done) { Object.assign(this.data, patch); if (done) done() },
    selectComponent() { return { scrollToSection(sectionId) { scrolls.push(sectionId) } } }
  }

  definition.onLoad.call(page, { articleId: 'her2-positive-treatment', sectionId: 'care-team' })
  await definition.onReady.call(page)

  assert.equal(page.data.reducedMotion, true)
  assert.deepEqual(scrolls, ['care-team'])
})
