const { createStagePack } = require('./create-article')
const a = (articleId, title, sourceRefs, focus, extra = {}) => ({ articleId, title, sourceRefs, focus, ...extra })

module.exports = createStagePack('treatment-planning', [
  a('major-treatment-types', '乳腺癌有哪些主要疗法？', ['who-breast-cancer-2026', 'nci-cancer-treatment'], '常见治疗包括手术、放疗、化疗、内分泌治疗、靶向治疗和部分情境下的免疫治疗；有些治疗作用于局部，有些作用于全身，安排顺序取决于治疗目标和疾病特点'),
  a('hr-positive-treatment', '激素受体阳性乳腺癌的治疗逻辑', ['nci-hormone-therapy', 'nci-targeted-therapy'], '激素受体阳性提示肿瘤细胞可能受相关信号影响，内分泌治疗通过影响激素产生或受体作用来降低这种刺激；部分情境还会讨论其他全身或局部治疗'),
  a('cdk46-inhibitors', 'CDK4/6 抑制剂是什么？', ['nci-targeted-therapy', 'nci-hormone-therapy'], 'CDK4/6 是参与细胞周期调控的蛋白，相关抑制剂会在部分激素受体阳性乳腺癌情境中与内分泌治疗共同讨论；具体使用场景与监测要求由医疗团队判断', { limits: '药名属于机制科普，不代表个人适用性，更不能据此比较方案优劣、推算剂量或自行组合药物' }),
  a('her2-positive-treatment', 'HER2 阳性乳腺癌的治疗逻辑', ['nci-targeted-therapy', 'nci-biomarker-tests'], 'HER2 阳性表示肿瘤细胞存在相应蛋白过度表达或基因扩增，针对 HER2 的治疗可在适合情境中成为方案组成部分；病期、既往治疗和心脏等整体情况都会影响安排'),
  a('triple-negative-treatment', '三阴性乳腺癌的治疗逻辑', ['nci-triple-negative', 'nci-triple-negative-treatment'], '三阴性指 ER、PR 和 HER2 三项均不符合相应阳性标准，它不是“什么都不能治”；化疗是重要治疗方式，手术、放疗及部分情境下的免疫或其他治疗会按疾病阶段讨论'),
  a('immunotherapy-boundaries', '乳腺癌免疫治疗为什么不是人人适用？', ['nci-immunotherapy', 'nci-triple-negative-treatment'], '免疫治疗通过影响免疫系统识别和应对肿瘤的过程发挥作用，目前会在部分乳腺癌情境中讨论，是否适用与亚型、疾病阶段、生物标志物、既往治疗和安全性评估有关', { limits: '“增强免疫力”的产品不等同于规范免疫治疗，免疫治疗也不是越早或越多越好；科普不能判断个人资格或预测疗效' }),
  a('breast-cancer-during-pregnancy', '妊娠期或哺乳期确诊怎么办？', ['nci-breast-cancer-pregnancy', 'nhc-breast-cancer-2022'], '妊娠或哺乳期的检查和治疗需要乳腺肿瘤、产科、影像、病理、麻醉等团队协同，综合孕周、疾病情况、本人意愿和不同措施的时间窗口制定计划', { limits: '不能仅凭网络信息决定终止妊娠、推迟治疗或使用药物；影像与治疗并非一概不能进行，但每一步都需要专科共同评估' }),
  a('complementary-vs-alternative', '补充疗法与替代疗法有什么区别？', ['nci-cam', 'nci-dietary-interactions'], '补充疗法是在规范治疗之外用于缓解症状或提升舒适度，替代疗法则试图取代标准治疗；没有可靠证据的方法不能替代规范诊疗，天然产品和补充剂也可能与药物相互作用', { limits: '“天然”“排毒”或个案有效不等于安全有效，不应因使用替代方法错过诊断和规范治疗；所有补充剂都适合主动告知医疗团队' }),
  a('preparing-for-multidisciplinary-care', '怎样为多学科讨论准备问题和资料？', ['who-breast-cancer-2026', 'nhc-breast-cancer-2022'], '多学科讨论把影像、病理、外科、内科、放疗及支持照护等视角汇集起来；准备完整报告、既往病史、药物清单和个人关注，有助于团队围绕同一组信息沟通')
])
