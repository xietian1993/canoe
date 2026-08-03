const checkWaiting = require('./check-waiting')
const diagnosisUnderstanding = require('./diagnosis-understanding')
const treatmentPlanning = require('./treatment-planning')
const preoperativeTreatment = require('./preoperative-treatment')
const surgeryRecovery = require('./surgery-recovery')
const radioChemoAdjuvant = require('./radio-chemo-adjuvant')
const longTermRecovery = require('./long-term-recovery')
const followUpLife = require('./follow-up-life')

const FIXED_ILLUSTRATION_DISCLAIMER = '科普示意图，不用于判断个体病情或替代真实医学影像。'

const STAGE_PACKAGE_ROOT = Object.freeze({
  'check-waiting': '/subpackages/science-check-waiting/pages/article/article',
  'diagnosis-understanding': '/subpackages/science-diagnosis-understanding/pages/article/article',
  'treatment-planning': '/subpackages/science-treatment-planning/pages/article/article',
  'preoperative-treatment': '/subpackages/science-preoperative-treatment/pages/article/article',
  'surgery-recovery': '/subpackages/science-surgery-recovery/pages/article/article',
  'radio-chemo-adjuvant': '/subpackages/science-radio-chemo-adjuvant/pages/article/article',
  'long-term-recovery': '/subpackages/science-long-term-recovery/pages/article/article',
  'follow-up-life': '/subpackages/science-follow-up-life/pages/article/article'
})

const VISUAL_FOCUS = Object.freeze({
  'risk-factors-not-causes': '多个风险因素围绕群体概率，但没有任何一项直接指向个人结果',
  'estrogen-and-breast-cancer': '正常激素、肿瘤受体检测与内分泌治疗分属三个层面',
  'oral-contraceptives-and-risk': '用药时间、人群相对风险和个人绝对风险需要放在一起理解',
  'hereditary-breast-cancer-brca': '家族树、基因片段与遗传咨询共同组成遗传风险评估',
  'fibroadenoma-vs-breast-cancer': '良性纤维腺瘤与恶性病变需通过规范检查区分，不能只凭手感',
  'breast-self-awareness': '一位成年女性熟悉自己平时的身体状态，并记录持续变化',
  'dense-breasts-imaging': '致密乳腺背景下的乳腺 X 线、超声与 MRI 形成互补视角',
  'screening-vs-diagnostic': '无症状筛查与发现变化后的诊断评估沿两条不同路径前进',
  'how-diagnosis-is-confirmed': '体检、影像、取样和病理报告依次汇聚成确诊信息',
  'in-situ-and-invasive-types': '导管边界与组织层次示意原位和浸润的概念差异',
  'pathology-report-first-look': '一份病理报告被拆成标本、类型、分级、边缘和受体等信息块',
  'er-pr-her2-ki67': '四组独立的生物标志信息与后续沟通问题相连',
  'clinical-pathological-tnm-stage': '临床评估、手术病理与 TNM 三组信息在时间轴上汇合',
  'screening-and-diagnostic-tools': '体检、乳腺 X 线、超声、MRI 和活检各自解决不同问题',
  'why-treatment-differs': '不同分期、分型、身体状况与个人意愿汇入多学科决策',
  'major-treatment-types': '手术、放疗、化疗、内分泌和靶向等治疗组成可组合的路径',
  'hr-positive-treatment': '激素受体信号与内分泌治疗路径相连，个体方案由医护团队确认',
  'cdk46-inhibitors': '细胞周期的有序检查点与 CDK4/6 通路概念关联',
  'her2-positive-treatment': 'HER2 信号通路与靶向治疗选择在多学科路径中关联',
  'triple-negative-treatment': '三项受体检测与化疗、特定情境免疫治疗等评估路径关联',
  'immunotherapy-boundaries': '免疫生物标志物、病程情境与安全性评估共同约束适用边界',
  'breast-cancer-during-pregnancy': '产科、肿瘤科和新生儿团队围绕母婴两方安全共同评估',
  'complementary-vs-alternative': '一条路径与标准治疗并行支持，另一条替代标准治疗而被明确警示',
  'preparing-for-multidisciplinary-care': '病理、影像、用药和个人关切被整理成多学科讨论资料',
  'what-neoadjuvant-means': '治疗先于手术开始，评估、用药与后续手术在时间轴上衔接',
  'why-treatment-before-surgery': '术前治疗为观察反应和规划后续手术提供信息',
  'response-assessment': '基线影像、体检和治疗后复评在同一时间轴上对比',
  'pathological-complete-response': '术后标本中的病理评估与影像缩小概念被明确区分',
  'record-and-communicate-during-neoadjuvant': '症状、用药、检查和问题在日历上持续记录并与医护沟通',
  'preparing-for-surgery': '手术前的用药核对、交通陪护、住院物品和问题清单被有序整理',
  'preoperative-tests': '血液、心肺、影像和麻醉评估作为术前准备的不同环节',
  'surgery-overview': '乳房手术、淋巴结评估与重建选择组成可讨论的多条路径',
  'lumpectomy-vs-mastectomy': '保乳与全切两种路径以对等尺度展示各自的后续考量',
  'sentinel-vs-axillary': '前哨淋巴结取样与更大范围腕窝清扫在范围和目的上对比',
  'breast-reconstruction-basics': '即刻与延迟重建的时间轴与植入物、自体组织等类型概览',
  'postoperative-recovery': '休息、伤口观察、逐步活动和复诊联系组成温和恢复节奏',
  'lymphedema-risk-management': '手臂和淋巴回流示意围绕皮肤照护、渐进活动与变化记录',
  'body-image-after-surgery': '一位成年女性在镜前以尊重的姿态重新适应身体，旁边有情感支持',
  'chemotherapy-drug-groups': '不同化疗药物类别通过无商标药瓶与方案路径分组，不呈现剂量',
  'chemotherapy-cycles-and-records': '多个治疗周期与血液检查、反应记录在日历上对齐',
  'nutrition-during-chemotherapy': '多样化食物、补水与分餐围绕一个均衡餐盘，不突出单一神奇食物',
  'chemotherapy-side-effects': '常见反应以可记录的身体信号呈现，并通向医护团队的沟通入口',
  'psychological-support-during-chemotherapy': '成年女性在家人、病友与专业支持之间选择适合自己的情感支撑',
  'radiation-types-and-fractions': '放疗设备、治疗区域与分次日历共同展示治疗计划概念',
  'radiation-side-effects': '放疗期间的皮肤保护、休息和变化观察以温和无伤口的方式展示',
  'psychological-support-during-radiation': '放疗日程、通勤休息和情感支持在一周生活节奏中平衡',
  'long-term-adjuvant-treatment-records': '长期用药、复查、反应与问题在持续日历上有序留存',
  'recovery-is-not-linear': '恢复路径有起伏也仍然向前，不以直线速度要求自己',
  'balanced-diet-and-supplements': '均衡餐盘为中心，补充剂放在与医护核对的独立区域',
  'gradual-activity': '散步、拉伸和力量活动沿着可调整台阶循序渐进',
  'sleep-anxiety-and-support': '睡眠、焦虑与低落是可被记录和支持的三类体验，不贴人格标签',
  'body-image-intimacy-fertility': '身体形象、亲密沟通和生育需求作为三个可与专业团队讨论的方向',
  'returning-to-work-and-family': '工作、家庭照护和自我休息在可调整的日程中重新平衡',
  'long-term-oral-treatment': '长期口服用药与日历、反应、复查和补药记录相连，不显示剂量',
  'purpose-of-follow-up': '复诊前将症状、用药、检查资料和问题整理进随访文件夹',
  'follow-up-tests-not-more-is-better': '随访检查由目的和症状决定，而不是将所有设备无限叠加',
  'organizing-treatment-records': '病理、影像、用药、手术和随访记录按时间整理成可回顾档案',
  'bone-heart-long-term-health': '骨骼、心脏与长期健康三个关注点与复诊和生活习惯相连',
  'when-to-contact-care-team': '持续或明显变化经记录后连向医护团队，而非画面自行判断诊断',
  'work-travel-exercise': '工作桌、旅行箱和温和运动组成回归日常的可调整生活版图',
  'fear-of-recurrence': '对复发的担心被放进可命名、可记录、可求助的支持圈中'
})

const PACKS = Object.freeze([
  checkWaiting,
  diagnosisUnderstanding,
  treatmentPlanning,
  preoperativeTreatment,
  surgeryRecovery,
  radioChemoAdjuvant,
  longTermRecovery,
  followUpLife
])

const APPROVED_ARTICLE_IDS = new Set([
  'risk-factors-not-causes',
  'estrogen-and-breast-cancer',
  'oral-contraceptives-and-risk',
  'hereditary-breast-cancer-brca',
  'fibroadenoma-vs-breast-cancer',
  'breast-self-awareness',
  'dense-breasts-imaging',
  'screening-vs-diagnostic',
  'how-diagnosis-is-confirmed',
  'in-situ-and-invasive-types',
  'pathology-report-first-look',
  'er-pr-her2-ki67',
  'clinical-pathological-tnm-stage',
  'screening-and-diagnostic-tools',
  'why-treatment-differs',
  'major-treatment-types',
  'hr-positive-treatment',
  'cdk46-inhibitors',
  'her2-positive-treatment',
  'triple-negative-treatment',
  'immunotherapy-boundaries',
  'breast-cancer-during-pregnancy',
  'complementary-vs-alternative',
  'preparing-for-multidisciplinary-care',
  'what-neoadjuvant-means',
  'why-treatment-before-surgery',
  'response-assessment',
  'pathological-complete-response',
  'record-and-communicate-during-neoadjuvant',
  'preparing-for-surgery',
  'preoperative-tests',
  'surgery-overview',
  'lumpectomy-vs-mastectomy',
  'sentinel-vs-axillary',
  'breast-reconstruction-basics',
  'postoperative-recovery',
  'lymphedema-risk-management',
  'body-image-after-surgery',
  'chemotherapy-drug-groups',
  'chemotherapy-cycles-and-records',
  'nutrition-during-chemotherapy',
  'chemotherapy-side-effects',
  'psychological-support-during-chemotherapy',
  'radiation-types-and-fractions',
  'radiation-side-effects',
  'psychological-support-during-radiation',
  'long-term-adjuvant-treatment-records',
  'recovery-is-not-linear',
  'balanced-diet-and-supplements',
  'gradual-activity',
  'sleep-anxiety-and-support',
  'body-image-intimacy-fertility',
  'returning-to-work-and-family',
  'long-term-oral-treatment',
  'purpose-of-follow-up',
  'follow-up-tests-not-more-is-better',
  'organizing-treatment-records',
  'bone-heart-long-term-health',
  'when-to-contact-care-team',
  'work-travel-exercise',
  'fear-of-recurrence'
])

const ILLUSTRATION_KEYS = Object.freeze([
  'articleId', 'assetKey', 'stageId', 'src', 'alt', 'caption', 'disclaimer', 'reviewStatus', 'version'
])

function isNonEmptyText(value, maxLength) {
  return typeof value === 'string' && value.trim().length >= 8 && value.length <= maxLength
}

function validateScienceIllustrationManifest(entries) {
  if (!Array.isArray(entries)) return { ok: false, error: 'invalid-manifest' }
  const articleIds = new Set()
  const assetKeys = new Set()
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return { ok: false, error: 'invalid-entry' }
    const keys = Object.keys(entry).sort()
    if (keys.length !== ILLUSTRATION_KEYS.length || ILLUSTRATION_KEYS.some((key) => !keys.includes(key))) return { ok: false, error: 'invalid-fields' }
    if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(entry.articleId || '') || !/^[a-z0-9][a-z0-9-]{2,159}$/.test(entry.assetKey || '')) return { ok: false, error: 'invalid-identity' }
    if (!STAGE_PACKAGE_ROOT[entry.stageId]) return { ok: false, error: 'invalid-stage' }
    const expected = `/subpackages/science-${entry.stageId}/assets/${entry.articleId}.png`
    if (entry.src !== expected) return { ok: false, error: 'unsafe-path' }
    if (!isNonEmptyText(entry.alt, 220) || !isNonEmptyText(entry.caption, 220)) return { ok: false, error: 'invalid-copy' }
    if (entry.disclaimer !== FIXED_ILLUSTRATION_DISCLAIMER) return { ok: false, error: 'invalid-disclaimer' }
    if (!['planned', 'approved'].includes(entry.reviewStatus) || entry.version !== 1) return { ok: false, error: 'invalid-review' }
    if (articleIds.has(entry.articleId) || assetKeys.has(entry.assetKey)) return { ok: false, error: 'duplicate-entry' }
    articleIds.add(entry.articleId)
    assetKeys.add(entry.assetKey)
  }
  return { ok: true }
}

const manifestEntries = PACKS.flatMap((pack) => pack.articles.map((article) => {
  const focus = VISUAL_FOCUS[article.articleId]
  if (!focus) throw new Error(`missing-science-illustration-focus:${article.articleId}`)
  return Object.freeze({
    articleId: article.articleId,
    assetKey: `${article.stageId}-${article.articleId}-v1`,
    stageId: article.stageId,
    src: `/subpackages/science-${article.stageId}/assets/${article.articleId}.png`,
    alt: `一幅温和的二维科普信息图，以${focus}。`,
    caption: article.oneMinuteSummary[0],
    disclaimer: FIXED_ILLUSTRATION_DISCLAIMER,
    reviewStatus: APPROVED_ARTICLE_IDS.has(article.articleId) ? 'approved' : 'planned',
    version: 1
  })
}))

const validation = validateScienceIllustrationManifest(manifestEntries)
if (!validation.ok || manifestEntries.length !== 61) throw new Error(`invalid-science-illustration-manifest:${validation.error || 'coverage'}`)

const SCIENCE_ILLUSTRATIONS = Object.freeze(Object.fromEntries(manifestEntries.map((entry) => [entry.articleId, entry])))

function getScienceIllustrationMetadata(articleId) {
  if (typeof articleId !== 'string') return null
  return SCIENCE_ILLUSTRATIONS[articleId] || null
}

function getScienceIllustration(articleId) {
  const entry = getScienceIllustrationMetadata(articleId)
  return entry && entry.reviewStatus === 'approved' ? entry : null
}

function getScienceArticleRoute(articleId) {
  const entry = getScienceIllustrationMetadata(articleId)
  if (!entry) return null
  return `${STAGE_PACKAGE_ROOT[entry.stageId]}?articleId=${encodeURIComponent(articleId)}`
}

module.exports = {
  FIXED_ILLUSTRATION_DISCLAIMER,
  SCIENCE_ILLUSTRATIONS,
  STAGE_PACKAGE_ROOT,
  VISUAL_FOCUS,
  validateScienceIllustrationManifest,
  getScienceIllustrationMetadata,
  getScienceIllustration,
  getScienceArticleRoute
}
