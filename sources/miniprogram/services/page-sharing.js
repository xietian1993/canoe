const SHARE_IMAGE = '/assets/companion/companion-neutral.png'
const ONBOARDING_PATH = '/pages/onboarding/onboarding'
const validId = (value) => typeof value === 'string' && /^[a-z\d-]{3,80}$/i.test(value)

function genericShare() {
  return {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    path: ONBOARDING_PATH,
    imageUrl: SHARE_IMAGE
  }
}

function shareArticle(page, timeline) {
  let article = page?.data?.article
  if (!article || !validId(article.articleId) || !validId(article.stageId) || typeof article.title !== 'string' || !article.title.trim()) article = null
  if (timeline) {
    return {
      title: article ? article.title.trim() : '轻舟陪伴｜乳腺健康科普',
      query: article ? `articleId=${article.articleId}` : '',
      imageUrl: SHARE_IMAGE
    }
  }
  return article
    ? {
        title: article.title.trim(),
        path: `/subpackages/science-${article.stageId}/pages/article/article?articleId=${article.articleId}`,
        imageUrl: SHARE_IMAGE
      }
    : genericShare()
}

function withSafePageSharing(definition = {}, dependencies = {}) {
  const getWxApi = dependencies.getWxApi || (() => wx)
  const originalOnShow = definition.onShow
  const publicScience = definition.sharePublicScience === true
  const timelineHandler = publicScience && function onShareTimeline() {
    return shareArticle(this, true)
  }
  return {
    ...definition,
    onShow(...args) {
      try {
        getWxApi().showShareMenu({
          menus: timelineHandler
            ? ['shareAppMessage', 'shareTimeline']
            : ['shareAppMessage']
        })
      } catch (error) {}
      return originalOnShow && originalOnShow.apply(this, args)
    },
    onShareAppMessage: publicScience
      ? function onShareAppMessage() { return shareArticle(this, false) }
      : genericShare,
    ...(timelineHandler ? { onShareTimeline: timelineHandler } : {})
  }
}

module.exports = { withSafePageSharing }
