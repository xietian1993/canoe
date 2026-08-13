const ACCESSED_AT = '2026-08-13'

const SOURCE_DEFINITIONS = [
  ['nhc-breast-cancer-2022', '国家卫生健康委员会', '乳腺癌诊疗指南（2022年版）', 2022, 'https://www.nhc.gov.cn/yzygj/c100068/202204/0c1f7d3aca0545abbeb02030ce255930/files/1732863054702_65919.pdf', 'government-guideline'],
  ['nhc-wst-433-2023', '国家卫生健康委员会', '静脉治疗护理技术操作标准（代替WS/T 433—2013）', 2023, 'https://www.nhc.gov.cn/wjw/pjl/202309/d09188781db944f8936728280cba4759.shtml', 'government-standard'],
  ['cdc-clabsi-basics', '美国疾病控制与预防中心', 'Central Line-associated Bloodstream Infection (CLABSI) Basics', 2025, 'https://www.cdc.gov/clabsi/index.html', 'public-health-guidance'],
  ['cdc-outpatient-oncology-infection-control', '美国疾病控制与预防中心', 'Basic Infection Control and Prevention Plan for Outpatient Oncology Settings', 2024, 'https://www.cdc.gov/healthcare-associated-infections/hcp/prevention-healthcare/infection-control-outpatient-oncology.html', 'public-health-guidance'],
  ['nci-biomarker-tests', '美国国家癌症研究所', 'Tests for Breast Cancer Biomarkers', 2025, 'https://www.cancer.gov/types/breast/diagnosis/breast-cancer-biomarker-tests', 'national-cancer-institute'],
  ['nci-hormone-therapy', '美国国家癌症研究所', 'Hormone Therapy for Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/hormone-therapy', 'national-cancer-institute'],
  ['nci-triple-negative', '美国国家癌症研究所', 'Triple-Negative Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/breast-cancer-types/triple-negative', 'national-cancer-institute'],
  ['nci-triple-negative-treatment', '美国国家癌症研究所', 'Treatment of Triple-Negative Breast Cancer', 2025, 'https://www.cancer.gov/types/breast/treatment/triple-negative-breast-cancer', 'national-cancer-institute'],
  ['nci-brca', '美国国家癌症研究所', 'BRCA Gene Changes: Cancer Risk and Genetic Testing', 2025, 'https://www.cancer.gov/about-cancer/causes-prevention/genetics/brca-fact-sheet', 'national-cancer-institute'],
  ['nci-treatment-side-effects', '美国国家癌症研究所', 'Side Effects of Cancer Treatment', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects', 'national-cancer-institute'],
  ['nci-infection-neutropenia', '美国国家癌症研究所', 'Infection and Neutropenia during Cancer Treatment', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/infection', 'national-cancer-institute'],
  ['nci-nausea-vomiting', '美国国家癌症研究所', 'Nausea and Vomiting and Cancer', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/nausea-vomiting', 'national-cancer-institute'],
  ['nci-mouth-throat', '美国国家癌症研究所', 'Mouth and Throat Problems: Cancer Treatment Side Effects', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/mouth-throat', 'national-cancer-institute'],
  ['nci-nutrition', '美国国家癌症研究所', 'Nutrition During Cancer Treatment', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/nutrition', 'national-cancer-institute'],
  ['nci-peripheral-neuropathy', '美国国家癌症研究所', 'Nerve Problems (Peripheral Neuropathy) and Cancer Treatment', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/nerve-problems', 'national-cancer-institute'],
  ['nci-fatigue', '美国国家癌症研究所', 'Cancer Fatigue', 2024, 'https://www.cancer.gov/about-cancer/treatment/side-effects/fatigue', 'national-cancer-institute'],
  ['nci-skin-nail', '美国国家癌症研究所', 'Skin and Nail Changes during Cancer Treatment', 2022, 'https://www.cancer.gov/about-cancer/treatment/side-effects/skin-nail-changes', 'national-cancer-institute'],
  ['nci-hair-loss', '美国国家癌症研究所', 'Hair Loss (Alopecia) and Cancer Treatment', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/hair-loss', 'national-cancer-institute'],
  ['nci-fertility-women', '美国国家癌症研究所', 'Female Fertility and Cancer Treatment', 2025, 'https://www.cancer.gov/about-cancer/treatment/side-effects/fertility-women', 'national-cancer-institute']
]

const SCIENCE_LIBRARY_SOURCES = Object.freeze(Object.fromEntries(SOURCE_DEFINITIONS.map((definition) => {
  const [sourceId, institution, title, year, url, sourceType] = definition
  return [sourceId, Object.freeze({ sourceId, institution, title, year, url, accessedAt: ACCESSED_AT, sourceType })]
})))

function getScienceLibrarySource(sourceId) {
  const source = typeof sourceId === 'string' && Object.prototype.hasOwnProperty.call(SCIENCE_LIBRARY_SOURCES, sourceId)
    ? SCIENCE_LIBRARY_SOURCES[sourceId]
    : null
  return source ? Object.freeze({ ...source }) : null
}

module.exports = { SCIENCE_LIBRARY_SOURCES, getScienceLibrarySource }
