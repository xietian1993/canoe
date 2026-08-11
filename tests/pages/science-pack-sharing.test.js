const test = require('node:test')
const assert = require('node:assert/strict')
const { withFontSizePreference } = require('../../miniprogram/services/with-font-size-preference')
const {
  createPackPageDefinition,
  resolvePackArticle
} = require('../../miniprogram/content/science/create-pack-page')

test('stage pack shares its validated current article to friends and timeline', () => {
  const definition = withFontSizePreference(createPackPageDefinition('check-waiting'))
  const page = { data: resolvePackArticle('check-waiting', { articleId: 'dense-breasts-imaging' }) }
  assert.deepEqual(definition.onShareAppMessage.call(page), {
    title: page.data.article.title,
    path: '/subpackages/science-check-waiting/pages/article/article?articleId=dense-breasts-imaging',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.deepEqual(definition.onShareTimeline.call(page), {
    title: page.data.article.title,
    query: 'articleId=dense-breasts-imaging',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})

test('stage pack rejects an article belonging to a different stage', () => {
  const definition = withFontSizePreference(createPackPageDefinition('check-waiting'))
  const page = { data: resolvePackArticle('check-waiting', { articleId: 'how-diagnosis-is-confirmed' }) }
  assert.deepEqual(definition.onShareAppMessage.call(page), {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    path: '/pages/onboarding/onboarding',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.deepEqual(definition.onShareTimeline.call(page), {
    title: '轻舟陪伴｜乳腺健康科普',
    query: '',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})
