const { createStagePack } = require('./create-article')
const a = (articleId, title, sourceRefs, focus, extra = {}) => ({ articleId, title, sourceRefs, focus, ...extra })

module.exports = createStagePack('follow-up-life', [
  a('purpose-of-follow-up', '随访的目的和复诊前准备', ['nci-follow-up-care', 'nci-breast-survivorship'], '随访用于回顾恢复、治疗后反应、长期用药和新出现的问题，并根据个人情况安排检查；它既关注肿瘤相关健康，也关注功能、情绪与日常生活'),
  a('follow-up-tests-not-more-is-better', '随访检查不是越多越好', ['nhc-breast-cancer-2022', 'nci-follow-up-care'], '随访检查应围绕能够回答的问题、证据和个人情况安排；更多影像或肿瘤标志物并不自动带来更好结果，也可能产生假阳性、额外检查与焦虑'),
  a('organizing-treatment-records', '怎样整理治疗记录？', ['nci-follow-up-care', 'who-breast-cancer-2026'], '可以按时间保存诊断、手术、病理、放化疗和长期药物的名称与日期，并记录复查和主要变化；重点是事实清晰、来源可追溯，不必自行总结成医学结论'),
  a('bone-heart-long-term-health', '骨骼、心脏和长期健康关注', ['nci-breast-survivorship', 'nci-follow-up-care'], '部分治疗可能使医护团队关注骨骼、心血管或其他长期健康，同时年龄、绝经状态和原有疾病也会影响风险；监测项目需要结合实际治疗暴露安排'),
  a('when-to-contact-care-team', '哪些变化适合联系医护团队？', ['who-breast-cancer-2026', 'nci-follow-up-care'], '新出现、持续、逐渐加重或明显影响日常的变化适合记录并联系医护团队，例如新的局部变化、持续疼痛或功能改变；这不是远程诊断规则，医院提供的个体说明优先'),
  a('work-travel-exercise', '工作、旅行、运动中的常见问题', ['nci-follow-up-care', 'nci-breast-survivorship'], '工作、旅行和运动通常需要把体力、治疗安排、药物储存、复诊、保险与当地医疗可及性一起考虑；科普可提供准备框架，却不能代替医护团队对具体活动的判断'),
  a('fear-of-recurrence', '怎样面对对复发的担心？', ['nci-breast-survivorship', 'nci-new-normal'], '担心复发在随访阶段并不少见，可能在复诊前、听到他人经历或身体不适时变强；出现这种担心不代表复发，也不说明自己不够乐观', { next: '可以给担心一个可记录的时间和位置，区分“我现在感到害怕”与“医学上已经发生了什么”。若它持续影响睡眠、工作或生活，可以向医护团队或心理支持人员寻求陪伴' })
])
