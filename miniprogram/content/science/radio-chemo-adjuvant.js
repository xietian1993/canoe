const { createStagePack } = require('./create-article')
const a = (articleId, title, sourceRefs, focus, extra = {}) => ({ articleId, title, sourceRefs, focus, ...extra })

module.exports = createStagePack('radio-chemo-adjuvant', [
  a('chemotherapy-drug-groups', '化疗药物类别和方案名称怎样读？', ['nhc-breast-cancer-2022', 'nci-chemotherapy'], '乳腺癌化疗方案名称常由多个药物的英文首字母组成，药物可按作用机制分为不同类别；识别名称用于核对记录，不代表可以据此比较强弱、推算剂量或选择方案'),
  a('chemotherapy-cycles-and-records', '化疗周期和检查记录', ['nci-chemotherapy', 'nhc-breast-cancer-2022'], '化疗常按周期安排，让治疗与身体恢复交替进行；每次前后的血液检查、身体感受和计划可能不同，记录实际日期与医嘱有助于沟通但不用于自行决定是否继续'),
  a('nutrition-during-chemotherapy', '化疗期间怎样理解饮食？', ['nci-dietary-interactions', 'nci-cam'], '化疗期间饮食重点通常是维持能量、蛋白质和液体摄入，并根据恶心、口腔不适或味觉变化做可承受的调整；没有单一“抗癌食物”，极端忌口可能增加营养压力'),
  a('chemotherapy-side-effects', '化疗常见反应与沟通时机', ['nci-chemotherapy', 'nci-cancer-treatment'], '疲倦、恶心、食欲变化、脱发、口腔不适和血细胞变化等可能出现，但种类和程度与药物及个人情况有关；医护团队会提供特定方案的观察重点和联系方式', { next: '记录症状出现时间、持续多久、对进食睡眠和活动的影响，以及已经采取的措施。什么时候适合联系医护团队，应优先遵循医院针对当前方案给出的书面说明' }),
  a('psychological-support-during-chemotherapy', '化疗期间的心理支持', ['nci-breast-survivorship', 'nci-new-normal'], '治疗期间可能同时出现紧张、疲惫、烦躁、麻木或片刻安稳，不需要强迫自己保持积极；可把任务缩小到今天能完成的一件事，并允许可信任的人提供具体帮助'),
  a('radiation-types-and-fractions', '放疗方式、分次和疗程怎样理解？', ['nci-radiation', 'nhc-breast-cancer-2022'], '放疗利用高能射线在规划区域内治疗，可能根据手术方式、疾病范围和器官保护需求设计靶区；总疗程被分成若干次是治疗计划的一部分，次数不能单独代表轻重'),
  a('radiation-side-effects', '放疗期间常见反应与一般照护', ['nci-radiation', 'nci-lymphedema'], '照射区域皮肤变化、疲倦、局部不适等可能逐渐出现，具体表现与范围和个体情况有关；皮肤用品、清洁方式和活动安排应遵循放疗团队针对设备与部位给出的说明'),
  a('psychological-support-during-radiation', '放疗期间的心理支持和生活安排', ['nci-breast-survivorship', 'nci-new-normal'], '频繁往返治疗可能打乱工作、照护责任和休息节奏，即使单次治疗时间不长也会累；提前规划交通、陪伴和可减少的任务，能够为身体与情绪留出空间'),
  a('long-term-adjuvant-treatment-records', '长期辅助治疗记录什么？', ['nci-hormone-therapy', 'nci-targeted-therapy'], '长期辅助治疗可能持续较长时间，记录药物名称快照、实际服用时间、复查和身体变化可支持复诊交流；记录不是疗效评分，也不能成为自行增减或停用药物的依据')
])
