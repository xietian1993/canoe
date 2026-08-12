const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { getJourneyRepository } = require('../../repositories/journey-repository')
const { resolvePrimaryNavigation } = require('../../domain/primary-navigation')

const HOME_ROUTE = '/subpackages/breast-awareness/pages/home/home'

async function readMode(repository) {
  try {
    if (!repository || typeof repository.getExperienceMode !== 'function') throw new Error('Repository unavailable')
    const result = await repository.getExperienceMode()
    if (result && typeof result.ok === 'boolean') return result
  } catch (error) {}
  return { ok: false, error: { code: 'MODE_READ_FAILED', message: '暂时没能读取使用方向，请重新加载。' } }
}

function createBreastAwarenessRouteDefinition(options = {}) {
  const getRepository = typeof options.getRepository === 'function' ? options.getRepository : getJourneyRepository
  const redirectTo = typeof options.redirectTo === 'function'
    ? options.redirectTo
    : (navigation) => wx.redirectTo(navigation)
  return {
    data: { viewState: 'loading', errorMessage: '' },
    onLoad() { return this.loadAwarenessRoute() },
    async loadAwarenessRoute() {
      this.setData({ viewState: 'loading', errorMessage: '' })
      const modeResult = await readMode(getRepository())
      if (!modeResult.ok) {
        this.setData({ viewState: 'error', errorMessage: modeResult.error.message })
        return modeResult
      }
      const navigation = resolvePrimaryNavigation(modeResult.data)
      if (!navigation.ok) {
        this.setData({ viewState: 'error', errorMessage: navigation.error.message })
        return navigation
      }
      const query = navigation.data.mode === 'care-journey' ? '?preview=1' : ''
      redirectTo({ url: `${HOME_ROUTE}${query}` })
      return navigation
    },
    onRetry() { return this.loadAwarenessRoute() }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createBreastAwarenessRouteDefinition()))

module.exports = { HOME_ROUTE, createBreastAwarenessRouteDefinition }
