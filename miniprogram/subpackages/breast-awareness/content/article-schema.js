const { SHORT_DISCLAIMER } = require('../sources')

const ILLUSTRATION_CAPTION = '医学科普示意图，仅帮助理解；不能替代医生诊断和检查解读。'

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value
  Object.values(value).forEach(deepFreeze)
  return Object.freeze(value)
}

function illustration(id, alt) {
  return {
    src: `/subpackages/breast-awareness/assets/illustrations/${id}.jpg`,
    alt,
    caption: ILLUSTRATION_CAPTION
  }
}

function section(sectionId, title, paragraphs, bullets) {
  return { sectionId, title, paragraphs, bullets }
}

function article(input) {
  const oneMinute = [...input.oneMinute]
  const observeAndRecord = [...input.observeAndRecord]
  return deepFreeze({
    ...input,
    disclaimer: SHORT_DISCLAIMER,
    // These aliases keep the existing home page compatible until the reading page lands.
    body: input.body || oneMinute.join(''),
    keyPoints: oneMinute,
    actions: observeAndRecord
  })
}

module.exports = {
  ILLUSTRATION_CAPTION,
  article,
  illustration,
  section
}
