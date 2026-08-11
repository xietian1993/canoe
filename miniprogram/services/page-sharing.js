const GENERIC_SHARE_TITLE = '轻舟陪伴｜乳腺健康记录与温和科普'
const PUBLIC_SCIENCE_TITLE = '轻舟陪伴｜乳腺健康科普'
const GENERIC_SHARE_PATH = '/pages/onboarding/onboarding'
const SAFE_SHARE_IMAGE = '/assets/companion/companion-neutral.png'

function buildGenericFriendShare() {
  return {
    title: GENERIC_SHARE_TITLE,
    path: GENERIC_SHARE_PATH,
    imageUrl: SAFE_SHARE_IMAGE
  }
}

function isValidArticle(article) {
  return Boolean(article) &&
    typeof article.articleId === 'string' &&
    /^[a-z0-9][a-z0-9-]{2,79}$/.test(article.articleId) &&
    typeof article.title === 'string' &&
    article.title.trim().length > 0 &&
    article.title.trim().length <= 80
}

function isCanonicalArticleRoute(route, articleId) {
  if (typeof route !== 'string') return false
  const encodedId = encodeURIComponent(articleId)
  const mainRoute = `/pages/science-article/science-article?articleId=${encodedId}`
  if (route === mainRoute) return true
  return new RegExp(`^/subpackages/science-[a-z0-9-]+/pages/article/article\\?articleId=${encodedId}$`).test(route)
}

function buildArticleFriendShare(article, route) {
  if (!isValidArticle(article) || !isCanonicalArticleRoute(route, article.articleId)) {
    return buildGenericFriendShare()
  }
  return {
    title: article.title.trim(),
    path: route,
    imageUrl: SAFE_SHARE_IMAGE
  }
}

function buildArticleTimelineShare(article) {
  if (!isValidArticle(article)) {
    return {
      title: PUBLIC_SCIENCE_TITLE,
      query: '',
      imageUrl: SAFE_SHARE_IMAGE
    }
  }
  return {
    title: article.title.trim(),
    query: `articleId=${encodeURIComponent(article.articleId)}`,
    imageUrl: SAFE_SHARE_IMAGE
  }
}

function withSafePageSharing(definition = {}, dependencies = {}) {
  const getWxApi = typeof dependencies.getWxApi === 'function'
    ? dependencies.getWxApi
    : () => (typeof wx === 'undefined' ? null : wx)
  const originalOnShow = definition.onShow
  const friendHandler = typeof definition.onShareAppMessage === 'function'
    ? definition.onShareAppMessage
    : buildGenericFriendShare
  const hasTimeline = typeof definition.onShareTimeline === 'function'

  return {
    ...definition,
    onShow(...args) {
      try {
        const wxApi = getWxApi()
        if (wxApi && typeof wxApi.showShareMenu === 'function') {
          wxApi.showShareMenu({
            menus: hasTimeline
              ? ['shareAppMessage', 'shareTimeline']
              : ['shareAppMessage']
          })
        }
      } catch (error) {}
      if (typeof originalOnShow === 'function') return originalOnShow.apply(this, args)
    },
    onShareAppMessage: friendHandler
  }
}

module.exports = {
  GENERIC_SHARE_PATH,
  GENERIC_SHARE_TITLE,
  PUBLIC_SCIENCE_TITLE,
  SAFE_SHARE_IMAGE,
  buildArticleFriendShare,
  buildArticleTimelineShare,
  buildGenericFriendShare,
  isCanonicalArticleRoute,
  isValidArticle,
  withSafePageSharing
}
