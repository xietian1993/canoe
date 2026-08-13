function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value
  Object.values(value).forEach(deepFreeze)
  return Object.freeze(value)
}

const SEARCH_CONCEPTS = deepFreeze([
  {
    conceptId: 'hormone-receptors',
    terms: ['ER', 'PR', 'HR', '激素受体', '雌激素受体', '孕激素受体'],
    targets: [
      { articleId: 'breast-subtype-combinations', sectionId: 'four-combinations' },
      { articleId: 'er-pr-positive-basics', sectionId: 'receptor-meaning' },
      { articleId: 'er-pr-her2-ki67', sectionId: 'overview' }
    ]
  },
  {
    conceptId: 'her2-testing',
    terms: ['HER2', 'Her-2', 'HER2 2+', 'HER-2 2+ 是什么意思', 'IHC', 'ISH', 'FISH', '人表皮生长因子受体 2'],
    targets: [{ articleId: 'her2-ihc-ish-results', sectionId: 'testing-path' }]
  },
  {
    conceptId: 'triple-negative-definition',
    terms: ['三阴', '三阴性', 'ER 阴性 PR 阴性 HER2 阴性'],
    targets: [{ articleId: 'triple-negative-common-questions', sectionId: 'what-triple-negative-means' }]
  },
  {
    conceptId: 'triple-negative-options',
    terms: ['三阴是不是没有药了', '三阴是不是没有药', '三阴是不是没药了', '三阴是不是没药', '三阴没有药了吗', '没有治疗选择'],
    targets: [{ articleId: 'triple-negative-common-questions', sectionId: 'available-conversations' }]
  },
  {
    conceptId: 'vascular-port',
    terms: ['输液港', 'port', '胸口的港', '胸前的港'],
    targets: [{ articleId: 'port-picc-cvc-comparison', sectionId: 'placement-and-use' }]
  },
  {
    conceptId: 'picc-cvc',
    terms: ['PICC', 'CVC', '手臂上的管', '臂上的管', '中心静脉导管'],
    targets: [{ articleId: 'port-picc-cvc-comparison', sectionId: 'placement-and-use' }]
  },
  {
    conceptId: 'vascular-access-comparison',
    terms: ['胸口的港和手臂上的管', '胸口的港和手臂上的管怎么选', '港和手臂上的管怎么选', '胸口的港怎么选', '手臂上的管怎么选', '输液港和 PICC 怎么选'],
    targets: [{ articleId: 'port-picc-cvc-comparison', sectionId: 'daily-life-comparison' }]
  },
  {
    conceptId: 'blood-counts',
    terms: ['血常规', '白细胞', '中性粒细胞', '血小板'],
    targets: [{ articleId: 'pre-treatment-blood-tests', sectionId: 'why-these-tests' }]
  },
  {
    conceptId: 'liver-kidney-tests',
    terms: ['肝功能', '肾功能', '肝肾功能', '治疗前为什么查肝功能', '为什么查肝肾功能'],
    targets: [{ articleId: 'pre-treatment-blood-tests', sectionId: 'why-these-tests' }]
  },
  {
    conceptId: 'fever-neutropenia',
    terms: ['发热', '感染', '中性粒细胞减少', '发烧了怎么办'],
    targets: [{ articleId: 'fever-infection-neutropenia', sectionId: 'record-before-calling' }]
  },
  {
    conceptId: 'fever-treatment-conversation',
    terms: ['发烧', '发烧了能不能继续化疗', '发烧了能不能继续治疗', '能不能继续化疗'],
    targets: [{ articleId: 'fever-infection-neutropenia', sectionId: 'follow-hospital-thresholds' }]
  },
  {
    conceptId: 'nausea-mouth-hydration',
    terms: ['恶心', '呕吐', '口腔不适', '口腔溃疡', '补水', '吃不下喝不下'],
    targets: [{ articleId: 'nausea-mouth-hydration', sectionId: 'eating-and-drinking' }]
  },
  {
    conceptId: 'neuropathy-daily-safety',
    terms: ['手麻脚麻', '手麻脚麻怎么办', '手脚麻木怎么办', '麻木刺痛', '周围神经不适'],
    targets: [{ articleId: 'peripheral-neuropathy-safety', sectionId: 'daily-safety' }]
  },
  {
    conceptId: 'fatigue-pattern',
    terms: ['疲劳', '乏力', '没力气怎么办'],
    targets: [{ articleId: 'fatigue-sleep-activity', sectionId: 'fatigue-is-different' }]
  },
  {
    conceptId: 'sleep-paced-activity',
    terms: ['睡不好', '睡眠', '循序活动'],
    targets: [{ articleId: 'fatigue-sleep-activity', sectionId: 'pace-and-record' }]
  },
  {
    conceptId: 'hair-skin-nails',
    terms: ['脱发', '掉头发', '皮肤变化', '指甲变化', '皮肤和指甲'],
    targets: [{ articleId: 'hair-skin-nail-changes', sectionId: 'common-changes' }]
  }
])

module.exports = { SEARCH_CONCEPTS }
