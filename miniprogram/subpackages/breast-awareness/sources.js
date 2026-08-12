const { getScienceSource, SHORT_DISCLAIMER } = require('../../content/science/science-sources')

const ACCESSED_AT = '2026-08-12'

const DEFINITIONS = [
  ['who-breast-self-exam', '世界卫生组织', 'Frequently asked questions: Breast self-examination', 2025, 'https://cdn.who.int/media/docs/default-source/ncds/mnd/cancer-programme/gbci_25-faq-breast-self-exam.pdf', 'international-health'],
  ['cdc-breast-symptoms', '美国疾病控制与预防中心', 'Symptoms of Breast Cancer', 2026, 'https://www.cdc.gov/breast-cancer/symptoms/index.html', 'public-health-agency'],
  ['cdc-breast-screening', '美国疾病控制与预防中心', 'Screening for Breast Cancer', 2024, 'https://www.cdc.gov/breast-cancer/screening/index.html', 'public-health-agency'],
  ['nhc-breast-screening-program', '国家卫生健康委员会', '国家卫生健康委办公厅关于印发宫颈癌筛查工作方案和乳腺癌筛查工作方案的通知', 2021, 'https://www.nhc.gov.cn/wjw/c100175/202201/5c3355d1f3c04bd68cbffd81f2f1fc64.shtml', 'government-guidance'],
  ['nhc-breast-ultrasound-training', '国家卫生健康委员会', '卫生部办公厅关于印发《中西部地区乡镇卫生院卫生技术人员乳腺癌防治技术培训方案》的通知', 2010, 'https://www.nhc.gov.cn/zwgk/wtwj/201304/29d94cd0e8c64cd1ac41c3d3a841ca9f.shtml', 'government-standard'],
  ['nhc-breast-cancer-2022', '国家卫生健康委员会', '乳腺癌诊疗指南（2022年版）', 2022, 'https://www.nhc.gov.cn/yzygj/c100068/202204/0c1f7d3aca0545abbeb02030ce255930/files/1732863054702_65919.pdf', 'government-guideline'],
  ['nci-understanding-breast-changes', '美国国家癌症研究所', 'Understanding Breast Changes and Conditions: A Health Guide', 2024, 'https://www.cancer.gov/types/breast/breast-changes/understanding-breast-changes.pdf', 'national-cancer-institute'],
  ['nci-dense-breasts', '美国国家癌症研究所', 'Dense Breasts: Answers to Commonly Asked Questions', 2025, 'https://www.cancer.gov/types/breast/screening/dense-breasts', 'national-cancer-institute'],
  ['nci-breast-diagnosis', '美国国家癌症研究所', 'How Is Breast Cancer Diagnosed?', 2025, 'https://www.cancer.gov/types/breast/diagnosis', 'national-cancer-institute'],
  ['nci-mammograms', '美国国家癌症研究所', 'Mammograms', 2025, 'https://www.cancer.gov/types/breast/screening/mammograms', 'national-cancer-institute'],
  ['nci-breast-prevention', '美国国家癌症研究所', 'Breast Cancer Prevention', 2025, 'https://www.cancer.gov/types/breast/causes-risk-factors/prevention', 'national-cancer-institute'],
  ['nci-physical-activity', '美国国家癌症研究所', 'Physical Activity and Cancer Fact Sheet', 2020, 'https://www.cancer.gov/about-cancer/causes-prevention/risk/obesity/physical-activity-fact-sheet', 'national-cancer-institute'],
  ['nci-dietary-interactions', '美国国家癌症研究所', 'Cancer Therapy Interactions With Foods and Dietary Supplements', 2024, 'https://www.cancer.gov/about-cancer/treatment/cam/patient/dietary-interactions-pdq', 'national-cancer-institute'],
  ['nci-diets-supplements', '美国国家癌症研究所', 'Popular Diets, Supplements, and Cancer', 2024, 'https://www.cancer.gov/about-cancer/treatment/cam/diets-supplements', 'national-cancer-institute'],
  ['nci-brca', '美国国家癌症研究所', 'BRCA Gene Changes: Cancer Risk and Genetic Testing', 2024, 'https://www.cancer.gov/about-cancer/causes-prevention/genetics/brca-fact-sheet', 'national-cancer-institute'],
  ['nci-oral-contraceptives', '美国国家癌症研究所', 'Oral Contraceptives and Cancer Risk', 2018, 'https://www.cancer.gov/about-cancer/causes-prevention/risk/hormones/oral-contraceptives-fact-sheet', 'national-cancer-institute'],
  ['nci-preventive-breast-surgery', '美国国家癌症研究所', 'Surgery to Reduce the Risk of Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/causes-risk-factors/prevention/preventive-breast-surgery', 'national-cancer-institute'],
  ['acs-soy-breast-cancer', '美国癌症协会', 'Can I Lower My Risk of Breast Cancer Returning or Progressing?', 2026, 'https://www.cancer.org/cancer/types/breast-cancer/living-as-a-breast-cancer-survivor/can-i-lower-my-risk-of-breast-cancer-progressing-or-coming-back.html', 'cancer-guidance'],
  ['acs-lower-breast-risk', '美国癌症协会', 'Can I Lower My Risk of Breast Cancer?', 2026, 'https://www.cancer.org/cancer/types/breast-cancer/risk-and-prevention/can-i-lower-my-risk.html', 'cancer-guidance'],
  ['acr-birads-2025', '美国放射学会', 'Breast Imaging Reporting & Data System (BI-RADS)', 2025, 'https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/BI-RADS', 'professional-standard'],
  ['nhs-breast-pain', '英国国家医疗服务体系', 'Breast pain', 2023, 'https://www.nhs.uk/symptoms/breast-pain/', 'public-health-service'],
  ['nhs-nipple-discharge', '英国国家医疗服务体系', 'Nipple discharge', 2024, 'https://www.nhs.uk/symptoms/nipple-discharge/', 'public-health-service']
]

const AWARENESS_SOURCES = Object.freeze(Object.fromEntries(DEFINITIONS.map((definition) => {
  const [sourceId, institution, title, year, url, sourceType] = definition
  return [sourceId, Object.freeze({
    sourceId,
    institution,
    title,
    year,
    url,
    accessedAt: ACCESSED_AT,
    sourceType
  })]
})))

function getAwarenessSource(sourceId) {
  const localSource = typeof sourceId === 'string' ? AWARENESS_SOURCES[sourceId] : null
  return localSource ? { ...localSource } : getScienceSource(sourceId)
}

module.exports = { AWARENESS_SOURCES, SHORT_DISCLAIMER, getAwarenessSource }
