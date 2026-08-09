const { getScienceSource, SHORT_DISCLAIMER } = require('../../content/science/science-sources')

const ACCESSED_AT = '2026-08-09'
const DEFINITIONS = [
  ['who-breast-self-exam', '世界卫生组织', 'Frequently asked questions: Breast self-examination', 2025, 'https://cdn.who.int/media/docs/default-source/ncds/mnd/cancer-programme/gbci_25-faq-breast-self-exam.pdf', 'international-health'],
  ['cdc-breast-symptoms', '美国疾病控制与预防中心', 'Signs and Symptoms of Breast Cancer', 2026, 'https://www.cdc.gov/breast-cancer/symptoms/index.html', 'public-health-agency'],
  ['cdc-breast-screening', '美国疾病控制与预防中心', 'Screening for Breast Cancer', 2026, 'https://www.cdc.gov/breast-cancer/screening/index.html', 'public-health-agency'],
  ['nci-breast-prevention', '美国国家癌症研究所', 'Breast Cancer Prevention', 2025, 'https://www.cancer.gov/types/breast/causes-risk-factors/prevention', 'national-cancer-institute'],
  ['nci-physical-activity', '美国国家癌症研究所', 'Physical Activity and Cancer Fact Sheet', 2025, 'https://www.cancer.gov/about-cancer/causes-prevention/risk/obesity/physical-activity-fact-sheet', 'national-cancer-institute'],
  ['wcrf-soy-breast-cancer', '世界癌症研究基金会', 'Should I avoid soy if I have breast cancer?', 2025, 'https://www.wcrf.org/living-well/living-with-cancer/your-questions-answered/should-i-avoid-soy-if-i-have-breast-cancer/', 'cancer-prevention-research'],
  ['nhc-breast-screening-context', '国家卫生健康委员会', '关于乳腺癌筛查方式与我国妇女乳腺特点的答复', 2021, 'https://www.nhc.gov.cn/wjw/jiany/202112/b048564ed9334dc6baa753cef74b1779.shtml', 'government-guidance'],
  ['nhc-breast-ultrasound-training', '国家卫生健康委员会', '乳腺超声检查专业技术人员培训项目相关通知', 2013, 'https://www.nhc.gov.cn/zwgk/wtwj/201304/29d94cd0e8c64cd1ac41c3d3a841ca9f.shtml', 'government-standard']
]

const AWARENESS_SOURCES = Object.freeze(Object.fromEntries(DEFINITIONS.map((definition) => {
  const [sourceId, institution, title, year, url, sourceType] = definition
  return [sourceId, Object.freeze({ sourceId, institution, title, year, url, accessedAt: ACCESSED_AT, sourceType })]
})))

function getAwarenessSource(sourceId) {
  const localSource = typeof sourceId === 'string' ? AWARENESS_SOURCES[sourceId] : null
  return localSource ? { ...localSource } : getScienceSource(sourceId)
}

module.exports = { AWARENESS_SOURCES, SHORT_DISCLAIMER, getAwarenessSource }
