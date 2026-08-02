const { createStagePack } = require('./create-article')
const a = (articleId, title, sourceRefs, focus, extra = {}) => ({ articleId, title, sourceRefs, focus, ...extra })

module.exports = createStagePack('diagnosis-understanding', [
  a('how-diagnosis-is-confirmed', '乳腺癌通常怎样确诊？', ['nhc-breast-cancer-2022', 'nci-breast-diagnosis'], '影像可以发现并描述可疑区域，组织取样提供细胞或组织材料，病理检查用于确认病变性质；这些步骤解决的问题不同，通常需要相互衔接'),
  a('in-situ-and-invasive-types', '原位癌、浸润性癌和常见病理类型', ['who-breast-cancer-2026', 'nci-breast-diagnosis'], '原位表示异常细胞尚局限在导管或小叶范围，浸润性表示细胞已经进入周围乳腺组织；这两个概念描述生长范围，不等同于仅凭名称判断个人结局'),
  a('pathology-report-first-look', '病理报告先看哪些栏目？', ['nhc-breast-cancer-2022', 'nci-biomarker-tests'], '病理报告常包含标本类型、病理诊断、组织学类型和分级、切缘、淋巴结以及生物标志物等栏目；不同取材阶段的报告信息量可能不同'),
  a('er-pr-her2-ki67', 'ER、PR、HER2、Ki-67 表示什么？', ['nhc-breast-cancer-2022', 'nci-biomarker-tests'], 'ER 和 PR 描述激素受体，HER2 描述相关蛋白表达或基因状态，Ki-67 与细胞增殖有关；检测方法、阈值和整体病理背景会影响临床解释', { limits: '不能只凭一个百分比、加号或网络阈值为自己划分风险或选择治疗，尤其 Ki-67 的评估可能受实验室方法、取材和病理语境影响' }),
  a('clinical-pathological-tnm-stage', '临床分期、病理分期和 TNM', ['nhc-breast-cancer-2022', 'nhc-oncology-quality-2023'], 'TNM 分别描述原发肿瘤、区域淋巴结和远处转移信息；临床分期多基于治疗前资料，病理分期会加入手术标本信息，两者出现差异并不必然代表谁“做错了”'),
  a('screening-and-diagnostic-tools', '常见筛查与诊断手段及其限制', ['nhc-breast-cancer-2022', 'nci-breast-diagnosis', 'nci-mammograms'], '乳腺 X 线、超声、MRI、临床查体与组织取样观察的角度不同；筛查面向无明显症状人群，诊断性检查围绕具体异常展开，没有一种手段覆盖所有问题'),
  a('why-treatment-differs', '为什么同样叫乳腺癌，方案可能不同？', ['who-breast-cancer-2026', 'nci-biomarker-tests'], '乳腺癌包含不同病理类型、生物标志物和疾病范围，年龄、绝经状态、整体健康、既往治疗与个人目标也会进入共同决策，因此同名疾病可能形成不同治疗路径')
])
