function freezeSection(sectionId, section) {
  return Object.freeze({ sectionId, heading: section.heading, paragraphs: Object.freeze(section.paragraphs) })
}

const { SCIENCE_SOURCES } = require('./science-sources')
const { getScienceEditorialCopy } = require('./article-editorial-copy')

function withInlineSources(text, sourceRefs) {
  const sourceNames = sourceRefs.map((sourceId) => {
    const source = SCIENCE_SOURCES[sourceId]
    if (!source) throw new Error(`Unknown science source: ${sourceId}`)
    return `${source.institution}《${source.title}》`
  })
  return `${text}（来源：${sourceNames.join('；')}）`
}

function createScienceArticle(config) {
  const {
    articleId, stageId, title, sourceRefs,
    focus, readingMinutes = 6
  } = config
  const editorial = getScienceEditorialCopy(articleId)
  if (!editorial) throw new Error(`Missing editorial copy for science article: ${articleId}`)
  const { description, summary, context, next } = editorial
  const questions = config.questions || [
    `“${title}”和我当前的安排有什么关系？`,
    '我还需要带上哪些报告、药物信息或记录？',
    '下一次复诊前，需要观察或准备什么？'
  ]
  const sections = [
    freezeSection('overview', {
      heading: '先把这件事说清楚',
      paragraphs: [
        withInlineSources(`${focus}。${context}`, sourceRefs),
        withInlineSources(summary.join(''), sourceRefs)
      ]
    }),
    freezeSection('care-team', {
      heading: '带着这些信息去沟通',
      paragraphs: [
        withInlineSources(next, sourceRefs),
        withInlineSources(`下一次沟通时，可以先问：${questions.join('；')}`, sourceRefs)
      ]
    })
  ]
  return Object.freeze({
    schemaVersion: 1,
    articleId,
    stageId,
    title,
    description,
    oneMinuteSummary: Object.freeze(summary),
    sections: Object.freeze(sections),
    questionsForCareTeam: Object.freeze(questions),
    sourceRefs: Object.freeze(sourceRefs),
    readingMinutes,
    contentVersion: '1.1.0',
    reviewedAt: '2026-08-05',
    reviewStatus: 'published',
    disclaimerType: 'general-medical-education'
  })
}

function createStagePack(stageId, definitions) {
  return Object.freeze({
    stageId,
    articles: Object.freeze(definitions.map((definition) => createScienceArticle({ ...definition, stageId })))
  })
}

module.exports = { createScienceArticle, createStagePack }
