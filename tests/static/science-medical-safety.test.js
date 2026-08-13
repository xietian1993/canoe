const assert = require('node:assert/strict')
const test = require('node:test')

const { getScienceLibraryArticles } = require('../../miniprogram/subpackages/science-library/content')

function userVisibleText(article) {
  return [
    article.title,
    article.description,
    ...article.oneMinuteSummary,
    ...article.sections.flatMap((section) => [section.heading, ...section.paragraphs]),
    ...article.questionsForCareTeam,
    article.illustration.alt,
    article.illustration.caption
  ].join('\n')
}

test('vascular-access articles contain no universal line-care or self-treatment instructions', () => {
  const vascularText = getScienceLibraryArticles()
    .filter(({ topicId }) => topicId === 'vascular-access')
    .map(userVisibleText)
    .join('\n')

  for (const forbidden of ['flush', 'heparin', 'mL', '每周', '每月维护', '自行拔管']) {
    assert.equal(vascularText.includes(forbidden), false, `vascular text contains ${forbidden}`)
  }
})

test('library prose does not diagnose, grade risk, promise cure, or guarantee treatment', () => {
  const text = getScienceLibraryArticles().map(userVisibleText).join('\n')
  const prohibitedClaims = [
    /已经确诊|可以确诊|这就是感染|已经感染|确诊血栓/,
    /低风险|中风险|高风险|风险等级/,
    /治愈|根治|保证不复发/,
    /保证有效|一定有效|肯定有效|必然有效|确保疗效/
  ]
  for (const pattern of prohibitedClaims) assert.doesNotMatch(text, pattern)
})
