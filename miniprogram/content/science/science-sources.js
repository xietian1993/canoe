const ACCESSED_AT = '2026-08-02'

const SOURCE_DEFINITIONS = [
  ['nhc-breast-cancer-2022', '国家卫生健康委员会', '乳腺癌诊疗指南（2022年版）', 2022, 'https://www.nhc.gov.cn/yzygj/c100068/202204/0c1f7d3aca0545abbeb02030ce255930/files/1732863054702_65919.pdf', 'government-guideline'],
  ['nhc-oncology-quality-2023', '国家卫生健康委员会', '肿瘤专业医疗质量控制指标（2023年版）相关文件', 2023, 'https://www.nhc.gov.cn/cms-search/downFiles/5f70b46bc36843babaeaf4d384bad161.pdf', 'government-standard'],
  ['who-breast-cancer-2026', '世界卫生组织', 'Breast cancer fact sheet', 2026, 'https://www.who.int/news-room/fact-sheets/detail/breast-cancer', 'international-health'],
  ['nci-oral-contraceptives', '美国国家癌症研究所', 'Oral Contraceptives and Cancer Risk', 2025, 'https://www.cancer.gov/about-cancer/causes-prevention/risk/hormones/oral-contraceptives-fact-sheet', 'national-cancer-institute'],
  ['nci-brca', '美国国家癌症研究所', 'BRCA Gene Changes: Cancer Risk and Genetic Testing', 2025, 'https://www.cancer.gov/about-cancer/causes-prevention/genetics/brca-fact-sheet', 'national-cancer-institute'],
  ['nci-understanding-breast-changes', '美国国家癌症研究所', 'Understanding Breast Changes', 2025, 'https://www.cancer.gov/types/breast/breast-changes/understanding-breast-changes.pdf', 'national-cancer-institute'],
  ['nci-dense-breasts', '美国国家癌症研究所', 'Dense Breasts: Answers to Commonly Asked Questions', 2025, 'https://www.cancer.gov/types/breast/screening/dense-breasts', 'national-cancer-institute'],
  ['nci-breast-diagnosis', '美国国家癌症研究所', 'How Is Breast Cancer Diagnosed?', 2025, 'https://www.cancer.gov/types/breast/diagnosis', 'national-cancer-institute'],
  ['nci-mammograms', '美国国家癌症研究所', 'Mammograms', 2025, 'https://www.cancer.gov/types/breast/screening/mammograms', 'national-cancer-institute'],
  ['nci-biomarker-tests', '美国国家癌症研究所', 'Tests for Breast Cancer Biomarkers', 2025, 'https://www.cancer.gov/types/breast/diagnosis/breast-cancer-biomarker-tests', 'national-cancer-institute'],
  ['nci-hormone-therapy', '美国国家癌症研究所', 'Hormone Therapy for Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/hormone-therapy', 'national-cancer-institute'],
  ['nci-targeted-therapy', '美国国家癌症研究所', 'Targeted Therapy for Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/targeted-therapy', 'national-cancer-institute'],
  ['nci-triple-negative', '美国国家癌症研究所', 'Triple-Negative Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/breast-cancer-types/triple-negative', 'national-cancer-institute'],
  ['nci-triple-negative-treatment', '美国国家癌症研究所', 'Treatment of Triple-Negative Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/triple-negative-breast-cancer', 'national-cancer-institute'],
  ['nci-immunotherapy', '美国国家癌症研究所', 'Immunotherapy for Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/immunotherapy', 'national-cancer-institute'],
  ['nci-breast-cancer-pregnancy', '美国国家癌症研究所', 'Breast Cancer During Pregnancy', 2025, 'https://www.cancer.gov/types/breast/breast-cancer-during-pregnancy', 'national-cancer-institute'],
  ['nci-cam', '美国国家癌症研究所', 'Complementary and Alternative Medicine for Patients', 2025, 'https://www.cancer.gov/about-cancer/treatment/cam/patient', 'national-cancer-institute'],
  ['nci-dietary-interactions', '美国国家癌症研究所', 'Cancer Therapy Interactions With Foods and Dietary Supplements', 2025, 'https://www.cancer.gov/about-cancer/treatment/cam/patient/dietary-interactions-pdq', 'national-cancer-institute'],
  ['nci-cancer-treatment', '美国国家癌症研究所', 'Types of Cancer Treatment', 2025, 'https://www.cancer.gov/about-cancer/treatment', 'national-cancer-institute'],
  ['nci-breast-surgery', '美国国家癌症研究所', 'Surgery to Treat Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/surgery', 'national-cancer-institute'],
  ['nci-lumpectomy', '美国国家癌症研究所', 'Lumpectomy', 2025, 'https://www.cancer.gov/types/breast/treatment/surgery/lumpectomy', 'national-cancer-institute'],
  ['nci-mastectomy', '美国国家癌症研究所', 'Mastectomy', 2025, 'https://www.cancer.gov/types/breast/treatment/surgery/mastectomy', 'national-cancer-institute'],
  ['nci-choosing-surgery', '美国国家癌症研究所', 'Choosing Between Lumpectomy and Mastectomy', 2025, 'https://www.cancer.gov/types/breast/treatment/surgery/choosing-lumpectomy-mastectomy', 'national-cancer-institute'],
  ['nci-lymphedema', '美国国家癌症研究所', 'Lymphedema and Cancer Treatment', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/lymphedema', 'national-cancer-institute'],
  ['nci-chemotherapy', '美国国家癌症研究所', 'Chemotherapy for Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/chemotherapy', 'national-cancer-institute'],
  ['nci-radiation', '美国国家癌症研究所', 'Radiation Therapy for Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/radiation', 'national-cancer-institute'],
  ['nci-breast-survivorship', '美国国家癌症研究所', 'Breast Cancer Survivorship', 2025, 'https://www.cancer.gov/types/breast/breast-cancer-survivorship', 'national-cancer-institute'],
  ['nci-follow-up-care', '美国国家癌症研究所', 'Follow-Up Medical Care', 2025, 'https://www.cancer.gov/about-cancer/coping/survivorship/follow-up-care', 'national-cancer-institute'],
  ['nci-new-normal', '美国国家癌症研究所', 'Facing Forward: Your New Normal', 2025, 'https://www.cancer.gov/about-cancer/coping/survivorship/new-normal', 'national-cancer-institute'],
  ['nci-fertility-women', '美国国家癌症研究所', 'Fertility Issues in Girls and Women with Cancer', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/fertility-women', 'national-cancer-institute']
]

const SCIENCE_SOURCES = Object.freeze(Object.fromEntries(SOURCE_DEFINITIONS.map((definition) => {
  const [sourceId, institution, title, year, url, sourceType] = definition
  return [sourceId, Object.freeze({ sourceId, institution, title, year, url, accessedAt: ACCESSED_AT, sourceType })]
})))

const EXTENDED_READING = Object.freeze([Object.freeze({
  title: '她说：菠萝解密乳腺癌',
  author: '李治中（菠萝）',
  publisher: '清华大学出版社',
  year: 2019,
  usage: '延伸阅读与选题参考；如使用必要短引，会紧邻标注书名与页码'
})])

const SHORT_DISCLAIMER = '本内容用于一般健康科普，不能替代医生结合你的具体情况进行判断。'
const FULL_DISCLAIMER = '本内容仅用于一般健康科普，不能替代执业医师的诊断、检查解读或个体化治疗建议。每个人的病理、分期、既往健康情况和治疗目标不同，请把疑问带给负责你的医护团队。请不要据此自行开始、停止或调整检查、药物或治疗。'

function getScienceSource(sourceId) {
  const source = typeof sourceId === 'string' ? SCIENCE_SOURCES[sourceId] : null
  return source ? { ...source } : null
}

module.exports = {
  SCIENCE_SOURCES,
  EXTENDED_READING,
  SHORT_DISCLAIMER,
  FULL_DISCLAIMER,
  getScienceSource
}
