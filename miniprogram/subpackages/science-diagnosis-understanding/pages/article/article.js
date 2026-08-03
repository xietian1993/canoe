const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { resolvePackArticle: resolveForStage, createPackPageDefinition } = require('../../../../content/science/create-pack-page')

const PACK_STAGE_ID = 'diagnosis-understanding'

function resolvePackArticle(options) {
  return resolveForStage(PACK_STAGE_ID, options)
}

if (typeof Page === 'function') Page(withFontSizePreference(createPackPageDefinition(PACK_STAGE_ID)))

module.exports = { PACK_STAGE_ID, resolvePackArticle }
