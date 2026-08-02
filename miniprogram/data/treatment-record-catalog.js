const CATALOG_VERSION = 'breast-cancer-cn-v1'
const GUIDE_SOURCE_ID = 'nhc-breast-cancer-2022'
const QUALITY_SOURCE_ID = 'nhc-oncology-quality-2023'

const CATALOG_SOURCES = Object.freeze([
  Object.freeze({
    sourceId: GUIDE_SOURCE_ID,
    title: '乳腺癌诊疗指南（2022年版）',
    publisher: '国家卫生健康委员会办公厅',
    publishedDate: '2022-04-03',
    url: 'https://www.nhc.gov.cn/yzygj/c100068/202204/0c1f7d3aca0545abbeb02030ce255930.shtml'
  }),
  Object.freeze({
    sourceId: QUALITY_SOURCE_ID,
    title: '肿瘤专业医疗质量控制指标（2023年版）',
    publisher: '国家卫生健康委员会办公厅',
    publishedDate: '2023-03-13',
    url: 'https://www.nhc.gov.cn/wjw/c100378/202303/5ddc2178423d421a9b9f4333151018f6.shtml'
  })
])

function item(itemId, type, group, label, aliases, stageIds, sourceIds = [GUIDE_SOURCE_ID]) {
  return Object.freeze({
    catalogVersion: CATALOG_VERSION,
    itemId,
    type,
    group,
    label,
    aliases: Object.freeze(aliases),
    stageIds: Object.freeze(stageIds),
    sourceIds: Object.freeze(sourceIds)
  })
}

const CATALOG_ITEMS = Object.freeze([
  item('med-chemo-doxorubicin', 'medication', '化疗相关', '多柔比星', ['阿霉素'], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('med-chemo-epirubicin', 'medication', '化疗相关', '表柔比星', ['表阿霉素'], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('med-chemo-cyclophosphamide', 'medication', '化疗相关', '环磷酰胺', [], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('med-chemo-paclitaxel', 'medication', '化疗相关', '紫杉醇', [], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('med-chemo-docetaxel', 'medication', '化疗相关', '多西他赛', [], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('med-chemo-capecitabine', 'medication', '化疗相关', '卡培他滨', [], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('med-endocrine-tamoxifen', 'medication', '内分泌治疗相关', '他莫昔芬', [], ['radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']),
  item('med-endocrine-toremifene', 'medication', '内分泌治疗相关', '托瑞米芬', [], ['radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']),
  item('med-endocrine-letrozole', 'medication', '内分泌治疗相关', '来曲唑', [], ['radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']),
  item('med-endocrine-anastrozole', 'medication', '内分泌治疗相关', '阿那曲唑', [], ['radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']),
  item('med-endocrine-exemestane', 'medication', '内分泌治疗相关', '依西美坦', [], ['radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']),
  item('med-endocrine-fulvestrant', 'medication', '内分泌治疗相关', '氟维司群', [], ['radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']),
  item('med-endocrine-goserelin', 'medication', '内分泌治疗相关', '戈舍瑞林', [], ['radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']),
  item('med-targeted-trastuzumab', 'medication', '靶向治疗相关', '曲妥珠单抗', ['赫赛汀'], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('med-targeted-pertuzumab', 'medication', '靶向治疗相关', '帕妥珠单抗', [], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('med-targeted-tdm1', 'medication', '靶向治疗相关', '恩美曲妥珠单抗', ['T-DM1'], ['radio-chemo-adjuvant']),
  item('med-targeted-pyrotinib', 'medication', '靶向治疗相关', '吡咯替尼', [], ['radio-chemo-adjuvant', 'long-term-recovery']),

  item('exam-breast-ultrasound', 'examination', '影像检查', '乳腺超声', ['乳腺彩超'], ['check-waiting', 'diagnosis-understanding', 'follow-up-life'], [GUIDE_SOURCE_ID, QUALITY_SOURCE_ID]),
  item('exam-mammography', 'examination', '影像检查', '乳腺X线检查', ['乳腺钼靶', '乳腺X线摄影'], ['check-waiting', 'diagnosis-understanding', 'follow-up-life'], [GUIDE_SOURCE_ID, QUALITY_SOURCE_ID]),
  item('exam-breast-mri', 'examination', '影像检查', '乳腺MRI', ['乳腺磁共振'], ['check-waiting', 'diagnosis-understanding', 'treatment-planning'], [GUIDE_SOURCE_ID, QUALITY_SOURCE_ID]),
  item('exam-core-needle-biopsy', 'examination', '病理相关', '粗针穿刺活检', ['粗针活检'], ['check-waiting', 'diagnosis-understanding'], [GUIDE_SOURCE_ID, QUALITY_SOURCE_ID]),
  item('exam-pathology', 'examination', '病理相关', '病理检查', ['组织病理'], ['diagnosis-understanding', 'treatment-planning', 'surgery-recovery'], [GUIDE_SOURCE_ID, QUALITY_SOURCE_ID]),
  item('exam-immunohistochemistry', 'examination', '病理相关', '免疫组化', ['IHC'], ['diagnosis-understanding', 'treatment-planning'], [GUIDE_SOURCE_ID, QUALITY_SOURCE_ID]),
  item('exam-her2-fish', 'examination', '病理相关', 'HER2 FISH检测', ['HER2', 'FISH'], ['diagnosis-understanding', 'treatment-planning'], [GUIDE_SOURCE_ID, QUALITY_SOURCE_ID]),
  item('exam-blood-routine', 'examination', '实验室检查', '血常规', ['血细胞分析'], ['preoperative-treatment', 'surgery-recovery', 'radio-chemo-adjuvant']),
  item('exam-liver-function', 'examination', '实验室检查', '肝功能', [], ['preoperative-treatment', 'radio-chemo-adjuvant', 'follow-up-life']),
  item('exam-kidney-function', 'examination', '实验室检查', '肾功能', [], ['preoperative-treatment', 'radio-chemo-adjuvant', 'follow-up-life']),
  item('exam-chest-ct', 'examination', '影像检查', '胸部CT', ['胸部计算机断层扫描'], ['diagnosis-understanding', 'treatment-planning', 'follow-up-life']),
  item('exam-abdominal-ultrasound', 'examination', '影像检查', '腹部超声', ['腹部彩超'], ['diagnosis-understanding', 'treatment-planning', 'follow-up-life']),
  item('exam-electrocardiogram', 'examination', '心脏相关', '心电图', ['ECG'], ['preoperative-treatment', 'surgery-recovery', 'radio-chemo-adjuvant']),
  item('exam-echocardiography', 'examination', '心脏相关', '心脏超声', ['超声心动图'], ['preoperative-treatment', 'radio-chemo-adjuvant']),

  item('treatment-chemotherapy', 'treatment', '系统治疗', '化疗', ['化学治疗'], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('treatment-radiotherapy', 'treatment', '局部治疗', '放疗', ['放射治疗'], ['radio-chemo-adjuvant']),
  item('treatment-endocrine', 'treatment', '系统治疗', '内分泌治疗', [], ['radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life']),
  item('treatment-targeted', 'treatment', '系统治疗', '靶向治疗', [], ['preoperative-treatment', 'radio-chemo-adjuvant', 'long-term-recovery']),
  item('treatment-immunotherapy', 'treatment', '系统治疗', '免疫治疗', [], ['preoperative-treatment', 'radio-chemo-adjuvant']),
  item('treatment-rehabilitation', 'treatment', '康复支持', '康复治疗', ['康复训练'], ['surgery-recovery', 'long-term-recovery', 'follow-up-life']),

  item('surgery-breast-conserving', 'surgery', '乳房手术', '保乳手术', ['乳房保留手术'], ['surgery-recovery']),
  item('surgery-mastectomy', 'surgery', '乳房手术', '乳房切除术', ['全乳切除'], ['surgery-recovery']),
  item('surgery-sentinel-node-biopsy', 'surgery', '淋巴结手术', '前哨淋巴结活检', ['SLNB'], ['surgery-recovery']),
  item('surgery-axillary-dissection', 'surgery', '淋巴结手术', '腋窝淋巴结清扫', ['ALND'], ['surgery-recovery']),
  item('surgery-breast-reconstruction', 'surgery', '重建手术', '乳房重建', ['乳房再造'], ['surgery-recovery', 'long-term-recovery'])
])

module.exports = {
  CATALOG_ITEMS,
  CATALOG_SOURCES,
  CATALOG_VERSION
}
