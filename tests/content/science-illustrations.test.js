const test = require('node:test')
const assert = require('node:assert/strict')
const { getAllScienceArticles } = require('../../miniprogram/content/science')
const {
  FIXED_ILLUSTRATION_DISCLAIMER,
  getScienceIllustrationMetadata,
  getScienceIllustration,
  getScienceArticleRoute,
  validateScienceIllustrationManifest
} = require('../../miniprogram/content/science/science-illustrations')

test('every published science article has one immutable planned visual contract', () => {
  const articles = getAllScienceArticles()
  assert.equal(articles.length, 61)
  const assetKeys = new Set()

  for (const article of articles) {
    const visual = getScienceIllustrationMetadata(article.articleId)
    assert.ok(visual)
    assert.equal(visual.stageId, article.stageId)
    assert.equal(visual.reviewStatus, 'planned')
    assert.match(visual.src, new RegExp(`^/subpackages/science-${article.stageId}/assets/`))
    assert.match(visual.src, new RegExp(`/${article.articleId}\\.png$`))
    assert.equal(visual.disclaimer, FIXED_ILLUSTRATION_DISCLAIMER)
    assert.match(visual.alt, /\S{8,}/)
    assert.match(visual.caption, /\S{8,}/)
    assert.equal(visual.version, 1)
    assert.equal(Object.isFrozen(visual), true)
    assert.equal(getScienceIllustration(article.articleId), null)
    assert.match(getScienceArticleRoute(article.articleId), new RegExp(`^/subpackages/science-${article.stageId}/pages/article/article\\?articleId=`))
    assetKeys.add(visual.assetKey)
  }

  assert.equal(assetKeys.size, 61)
})

test('manifest validation rejects unsafe paths, unknown fields and duplicate keys', () => {
  const valid = {
    articleId: 'dense-breasts-imaging',
    assetKey: 'check-waiting-dense-breasts-imaging-v1',
    stageId: 'check-waiting',
    src: '/subpackages/science-check-waiting/assets/dense-breasts-imaging.png',
    alt: '一位成年女性与医护人员一起对比超声、乳腺 X 线和 MRI 检查。',
    caption: '不同影像检查解决的问题不同，需要结合个人情况选择。',
    disclaimer: FIXED_ILLUSTRATION_DISCLAIMER,
    reviewStatus: 'planned',
    version: 1
  }

  assert.deepEqual(validateScienceIllustrationManifest([valid]), { ok: true })
  assert.equal(validateScienceIllustrationManifest([{ ...valid, src: '../../secret.png' }]).ok, false)
  assert.equal(validateScienceIllustrationManifest([{ ...valid, extra: true }]).ok, false)
  assert.equal(validateScienceIllustrationManifest([{ ...valid, alt: '' }]).ok, false)
  assert.equal(validateScienceIllustrationManifest([valid, { ...valid, articleId: 'another-article' }]).ok, false)
  assert.equal(getScienceIllustrationMetadata('unknown'), null)
  assert.equal(getScienceArticleRoute('unknown'), null)
})

