const { createStagePack } = require('./create-article')
const a = (articleId, title, sourceRefs, focus, extra = {}) => ({ articleId, title, sourceRefs, focus, ...extra })

module.exports = createStagePack('preoperative-treatment', [
  a('what-neoadjuvant-means', '新辅助治疗是什么？', ['nhc-breast-cancer-2022', 'nci-chemotherapy'], '新辅助治疗是把部分全身治疗安排在手术之前，可能包括化疗、靶向或内分泌等不同形式；具体选择取决于亚型、疾病范围和治疗目标，并非每个人都需要经历'),
  a('why-treatment-before-surgery', '为什么可能先治疗再手术？', ['nhc-breast-cancer-2022', 'nci-chemotherapy'], '术前治疗可能用于观察肿瘤对治疗的反应、改善局部手术条件，或尽早开展全身治疗；它通常是完整路径的一部分，不意味着自动取消手术或已经确定最终手术范围'),
  a('response-assessment', '术前治疗期间怎样评估反应？', ['nhc-breast-cancer-2022', 'nhc-oncology-quality-2023'], '反应评估可能结合查体、影像、症状和实验室信息，手术后的病理还会提供另一层信息；不同工具测量角度不同，单次尺寸变化不能概括全部治疗效果'),
  a('pathological-complete-response', '病理完全缓解是什么意思？', ['nhc-breast-cancer-2022'], '病理完全缓解是对术后标本中是否仍见特定浸润性肿瘤成分的专业描述，定义会依研究或临床语境而定；它能提供重要信息，但不是对个人未来的保证'),
  a('record-and-communicate-during-neoadjuvant', '术前治疗期间怎样记录和沟通？', ['who-breast-cancer-2026', 'nci-cancer-treatment'], '按日期记录治疗名称、检查、身体感受和想问的问题，可以帮助回忆变化并支持沟通；记录应如实描述，不自行给反应分级，也不能据此调整治疗')
])
