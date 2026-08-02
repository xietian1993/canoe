const { createStagePack } = require('./create-article')
const a = (articleId, title, sourceRefs, focus, extra = {}) => ({ articleId, title, sourceRefs, focus, ...extra })

module.exports = createStagePack('long-term-recovery', [
  a('recovery-is-not-linear', '恢复不是一条直线', ['nci-breast-survivorship', 'nci-new-normal'], '治疗结束或节奏变慢后，体力、注意力、睡眠和情绪可能时好时坏；恢复受治疗类型、生活负担和支持条件影响，不存在必须在某个日期“恢复正常”的统一时间表'),
  a('balanced-diet-and-supplements', '均衡饮食与补充剂边界', ['nci-dietary-interactions', 'nci-cam'], '长期恢复中的饮食更适合关注多样、可持续和满足整体营养，而非寻找能够防复发的单一食物；维生素、草药和保健品也可能与长期药物相互作用'),
  a('gradual-activity', '怎样循序渐进地恢复活动？', ['nci-follow-up-care', 'nci-breast-survivorship'], '活动恢复可以从当前能够承受的时间和强度开始，观察第二天的疲劳、疼痛和功能，再逐步调整；手术范围、淋巴水肿风险和心肺情况会影响个体安排'),
  a('sleep-anxiety-and-support', '睡眠、焦虑、低落与支持', ['nci-new-normal', 'nci-breast-survivorship'], '复诊临近、身体变化或生活重新启动都可能带来担心和睡眠波动；这些感受值得被听见，不需要用“想开一点”压下去，也不能仅凭科普给自己贴诊断标签'),
  a('body-image-intimacy-fertility', '身体形象、亲密关系与生育需求', ['nci-breast-survivorship', 'nci-fertility-women'], '治疗可能影响外观、感觉、性健康、月经和生育计划；需求会随时间变化，适合在安全关系中表达边界，并尽早与肿瘤、妇科或生殖团队讨论可选路径', { limits: '年龄或一次月经变化不能直接估计个人生育力，科普也无法预测恢复；是否保存生育力及其时机需要结合肿瘤治疗安全性共同评估' }),
  a('returning-to-work-and-family', '返回工作和照顾家庭', ['nci-breast-survivorship', 'nci-new-normal'], '重返工作或家庭责任可以分阶段进行，体力恢复、复诊安排、经济压力和照护资源都会影响节奏；需要帮助不代表能力不足，暂时调整任务也不是退步'),
  a('long-term-oral-treatment', '长期口服治疗怎样记录？', ['nci-hormone-therapy', 'nci-targeted-therapy'], '记录长期口服治疗的实际名称、时间、漏服情况、复查与身体变化，有助于团队理解日常体验；记录用于沟通，不能依据某几天感受自行改变治疗')
])
