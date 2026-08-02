const { createStagePack } = require('./create-article')
const a = (articleId, title, sourceRefs, focus, extra = {}) => ({ articleId, title, sourceRefs, focus, ...extra })

module.exports = createStagePack('surgery-recovery', [
  a('preparing-for-surgery', '手术前通常需要准备什么？', ['nci-breast-surgery', 'nhc-breast-cancer-2022'], '术前准备通常包括确认手术目标与范围、核对病理和影像、评估麻醉与整体健康、整理正在使用的药物和补充剂，并了解住院、陪伴和回家后的照护安排'),
  a('preoperative-tests', '手术前可能安排哪些检查？', ['nhc-breast-cancer-2022', 'nhc-oncology-quality-2023'], '术前检查可能围绕病灶范围、区域淋巴结、麻醉安全和其他健康问题展开；并非每个人都需要同样的检查组合，检查多少也不等同于病情轻重'),
  a('surgery-overview', '常见乳腺手术方式概览', ['nci-breast-surgery', 'nhc-breast-cancer-2022'], '乳腺手术可包括保乳手术或乳房切除，并可能结合前哨淋巴结活检、腋窝处理或重建；名称只说明部分范围，实际目标和切口设计需要结合个人情况'),
  a('lumpectomy-vs-mastectomy', '保乳与全切分别意味着什么？', ['nci-choosing-surgery', 'nci-lumpectomy', 'nci-mastectomy'], '保乳切除病灶及周围一定组织，乳房切除移除更多乳腺组织；两者各有适用条件与后续安排，不能脱离肿瘤范围、放疗条件和个人偏好宣称谁普遍更好'),
  a('sentinel-vs-axillary', '前哨淋巴结活检与腋窝清扫', ['nci-breast-surgery', 'who-breast-cancer-2026'], '前哨淋巴结活检寻找最先引流的一组淋巴结，腋窝清扫移除更大范围淋巴结；它们提供分期与局部控制信息，但适用情境和并发症权衡不同'),
  a('breast-reconstruction-basics', '乳房重建的时机和基本类型', ['nci-mastectomy', 'nci-breast-surgery'], '重建可使用植入物或自身组织，可与乳房切除同期或以后进行；肿瘤治疗计划、放疗可能性、身体条件、恢复时间和本人意愿都会进入讨论，不重建同样是有效选择'),
  a('postoperative-recovery', '手术后恢复一般注意什么？', ['nci-lumpectomy', 'nci-mastectomy'], '术后常关注切口、引流、疼痛、上肢活动、睡眠和日常功能；恢复节奏差异很大，换药、洗澡、负重和锻炼等限制应以手术团队给出的个体说明为准'),
  a('lymphedema-risk-management', '淋巴水肿与日常风险管理', ['nci-lymphedema', 'nci-breast-surgery'], '淋巴结手术和区域放疗可能增加上肢或胸壁淋巴水肿风险，但并非一定发生；认识持续肿胀、沉重或紧绷等变化并及早沟通，比追求完全避免日常使用手臂更实际'),
  a('body-image-after-surgery', '术后身体形象与情绪变化', ['nci-breast-survivorship'], '乳房、疤痕、感觉和活动变化可能影响身体认同、亲密关系与情绪；有人很快适应，也有人需要更长时间，两种反应都不表示坚强或脆弱', { next: '可以按自己的节奏了解义乳、内衣、重建、康复和心理支持资源，也可以暂时不做决定；把身体界限和最希望被怎样支持告诉可信任的人' })
])
