const { article, illustration, section } = require('./article-schema')

module.exports = [
  article({
    id: 'when-to-make-an-appointment',
    title: '什么时候适合预约咨询',
    category: '就医与决策',
    summary: '先把变化和疑问整理好，不需要在家判断清楚性质才去就医。',
    readMinutes: 5,
    oneMinute: [
      '新的持续肿块、乳头或皮肤变化、非哺乳期自行分泌物，或报告建议进一步处理，都适合预约正规医疗机构。',
      '“值得咨询”不表示已经得到严重结论，而是让专业评估接手。',
      '近期检查未见异常，也不能替代对后来出现的新症状进行单独评估。'
    ],
    sections: [
      section('appointment-signs', '哪些情况适合预约', [
        '新肿块或局部增厚、乳房或腋下持续变化、皮肤凹陷或红肿、乳头新近内陷、非哺乳期分泌物，以及报告建议进一步检查但尚未弄清的情况，都可以预约咨询。'
      ], ['变化持续或逐渐明显', '分泌物自行流出、带血或只来自一侧', '皮肤、乳头或轮廓出现新变化']),
      section('urgent-help', '什么情况下及时求助', [
        '快速加重的红肿热痛、伴随发热或明显全身不适，需要及时联系医疗机构。网络图片和经验分享不能替代当面评估。'
      ], ['记录症状开始时间和发展速度', '说明是否处于哺乳期以及近期外伤或手术', '告诉医生正在使用的药物和补充剂'])
    ],
    observeAndRecord: ['用三句话写下位置、开始时间和变化趋势。', '准备旧报告、影像和用药清单。', '预约乳腺外科、普外科或正规机构的乳腺相关门诊。'],
    careGuidance: {
      appointment: ['新变化持续、逐渐明显或让你不安时，可预约正规医疗机构评估。'],
      urgent: ['快速加重的红肿热痛、发热或明显全身不适时，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['这个变化最需要通过哪些检查了解原因？', '检查后出现哪些情况需要提前复诊？'],
    discoverKeywords: [
      { id: 'appointment-signs', label: '哪些变化适合预约', sectionId: 'appointment-signs' }
    ],
    illustration: illustration('when-to-make-an-appointment', '持续变化和报告疑问被整理成预约提示的水彩示意图'),
    sources: ['nci-understanding-breast-changes', 'nci-breast-diagnosis', 'cdc-breast-symptoms', 'nhs-breast-pain']
  }),
  article({
    id: 'prepare-for-consultation',
    title: '就诊前可以准备什么',
    category: '就医与决策',
    summary: '带上时间线、影像、用药和家族史，让有限的就诊时间更聚焦。',
    readMinutes: 5,
    oneMinute: [
      '旧影像或电子影像通常比只有报告文字更方便比较。',
      '变化时间线、月经或哺乳背景、药物和补充剂清单，能帮助医生理解症状。',
      '家族史用于提供背景，不应在页面里被换算成个人结论。'
    ],
    sections: [
      section('consultation-timeline', '准备一页时间线', [
        '从最早发现开始，按日期写下变化、是否持续或加重、做过哪些检查以及结果如何告知。保持事实描述，不需要先替医生判断原因。'
      ], ['日期、侧别和具体位置', '月经、妊娠、哺乳、外伤或手术背景', '疼痛、皮肤、乳头或腋下伴随变化']),
      section('records-and-medications', '把资料与用药放在一起', [
        '整理旧报告、影像介质或调阅方式，并列出所有处方药、非处方药、避孕或激素药物和补充剂。若资料找不到，也可记录检查机构和大致日期。'
      ], ['影像原片、电子影像和报告', '药名、剂量、用途和开始时间', '过敏史、既往乳腺操作或手术']),
      section('family-history-details', '家族史写到什么程度', [
        '父系与母系的乳腺癌、卵巢癌、男性乳腺癌、胰腺癌和部分前列腺癌等情况都可告诉医生。尽量记录亲属关系、癌症类型和大致发病年龄；不知道就写“不清楚”。'
      ], ['父系和母系都记录', '不把传闻当作已确认诊断', '将最想问的问题排在清单前面'])
    ],
    observeAndRecord: ['制作一页症状时间线。', '整理旧影像、报告和完整用药清单。', '记录父系与母系相关癌症家族史及不确定信息。'],
    careGuidance: {
      appointment: ['资料尚未齐全也不必推迟对持续新变化的预约，可先带已有信息就诊。'],
      urgent: ['若症状快速加重并伴发热或明显不适，不要为了整理资料而延误及时就医。']
    },
    doctorQuestions: ['我带来的哪些旧影像最适合比较？', '今天最需要解决的问题和下一步分别是什么？', '结果会由谁、通过什么方式告知？'],
    discoverKeywords: [
      { id: 'consultation-timeline', label: '怎样整理变化时间线', sectionId: 'consultation-timeline' }
    ],
    illustration: illustration('prepare-for-consultation', '时间线、影像资料和问题清单整齐放置的水彩示意图'),
    sources: ['nci-understanding-breast-changes', 'nci-breast-diagnosis', 'nci-brca']
  }),
  article({
    id: 'modifiable-risk',
    title: '哪些生活方式因素可以改变',
    category: '就医与决策',
    summary: '少酒、规律活动和整体均衡饮食有益健康，但没有单一行为能保证结果。',
    readMinutes: 8,
    oneMinute: [
      '饮酒、绝经后体重和身体活动与人群层面的乳腺癌风险相关；可把少酒和规律活动作为整体健康方向。',
      '没有单一食物、补品或生活习惯能够保证不患病，也不应把疾病归咎于个人意志。',
      '普通豆制品可作为食物看待；浓缩补充剂和治疗期间的饮食相互作用需要另行咨询。'
    ],
    sections: [
      section('alcohol-activity-weight', '饮酒、活动与体重', [
        '酒精与乳腺癌风险存在关联，不饮酒的人无需为了所谓保健作用开始饮酒。规律活动和维持适合自己的健康体重可作为长期目标，但不能用来解释某一个人为何患病。'
      ], ['选择能长期坚持的走路、骑车、游泳或力量活动', '久坐时增加短暂起身和日常步行', '体重管理以安全、稳定和整体健康为目标']),
      section('food-and-soy', '均衡饮食与豆制品', [
        '蔬菜、水果、全谷物、豆类和适量优质蛋白可组成均衡饮食。大豆异黄酮属于植物成分，不等同于人体雌激素；现有权威资料不支持一般人因为乳腺癌担忧而常规回避普通食物形态的豆浆、豆腐或豆类。'
      ], ['普通食物与高剂量提取物或浓缩胶囊不同', '不能把任何食物当作调节体内激素的药物', '饮食重点放在多样、适量和减少酒精']),
      section('supplement-interactions', '补充剂要看成分与相互作用', [
        '草本和营养补充剂的成分、剂量和质量可能差异很大，相关证据也有限。正在治疗、准备手术、长期用药或有激素相关健康问题时，把产品和配料表带给医生或药师。'
      ], ['“天然”不表示对所有人都安全', '不要让补充剂替代正规检查、饮食或治疗', '记录品牌、配料、剂量和开始时间']),
      section('sleep-and-stress', '睡眠和压力放回整体健康', [
        '不能把偶尔熬夜写成乳腺癌的单一原因。规律睡眠、减少长期睡眠不足和照顾情绪，更适合作为整体健康目标；遇到持续失眠、疲劳或情绪困扰时可寻求专业支持。'
      ], ['建立可执行的睡眠与放松步骤', '不因一次晚睡责怪自己', '长期夜班相关疑问可结合职业与个人情况咨询'])
    ],
    observeAndRecord: ['从少饮酒、增加活动或准备均衡一餐中选择一件可持续的小事。', '把普通豆制品当作食物，不因传言盲目忌口。', '记录正在使用的补充剂，治疗或手术前主动说明。'],
    careGuidance: {
      appointment: ['需要结合慢性病、用药、妊娠或治疗情况调整饮食和运动时，可咨询医生、药师或注册营养专业人员。'],
      urgent: ['使用补充剂后出现呼吸困难、意识异常或快速加重的不适时，请立即寻求医疗帮助。']
    },
    doctorQuestions: ['我的用药或治疗与正在吃的补充剂有无相互作用？', '我适合怎样安全增加活动或管理体重？'],
    discoverKeywords: [
      { id: 'alcohol-activity-weight', label: '少酒、活动与体重', sectionId: 'alcohol-activity-weight' },
      { id: 'soy-food-context', label: '豆浆和豆制品怎样看', sectionId: 'food-and-soy' }
    ],
    illustration: illustration('modifiable-risk', '步行、均衡餐盘、少酒和休息组成的水彩示意图'),
    sources: ['nci-breast-prevention', 'nci-physical-activity', 'acs-lower-breast-risk', 'acs-soy-breast-cancer', 'nci-dietary-interactions', 'nci-diets-supplements']
  }),
  article({
    id: 'risk-and-genetics',
    title: '乳腺癌风险因素与遗传',
    category: '就医与决策',
    summary: '风险因素用于专业讨论，不是对个人命运的判定；遗传检测前后都需要解释。',
    readMinutes: 9,
    oneMinute: [
      '年龄、乳腺密度、激素相关因素、生活方式、家族史和部分遗传变异等会共同影响人群风险。',
      '拥有某个因素不表示一定患病，没有明显因素也不能保证不会发生。',
      'BRCA1、BRCA2 等致病变异可明显增加部分癌症风险，是否检测及如何使用结果适合通过遗传咨询决定。'
    ],
    sections: [
      section('personal-risk-context', '单个因素不能解释个人结果', [
        '风险研究比较人群中的概率差异，不能把一个因素换算为页面上的个人结论。年龄、激素暴露、致密乳腺、饮酒、绝经后体重和活动等信息，作用大小和证据强度也不相同。'
      ], ['不能改变的因素不应转化为内疚', '乳腺密度以影像报告为准', '可改变因素是健康方向，不是结果保证']),
      section('family-history-clues', '家族史要看组合线索', [
        '一级亲属的乳腺癌，以及较年轻发病、多人患病、双侧乳腺癌，或家族中卵巢癌、男性乳腺癌、胰腺癌和部分前列腺癌等信息，都值得告诉医生。父系和母系同样重要。'
      ], ['记录亲属关系、癌症类型和大致发病年龄', '信息不清楚时如实标注', '家族有人患病不等于已经发现遗传变异']),
      section('genetic-testing-context', '遗传检测需要检测前后咨询', [
        '遗传咨询可帮助判断是否适合检测、选择什么检测、结果可能怎样影响本人和家人，以及不确定意义变异为何不能被当作致病结论。消费级报告也不宜单独用于决定医疗安排。'
      ], ['检测前了解可能结果和隐私影响', '阳性、阴性和不确定结果都结合家族史解释', '重要医疗决定交由有资质的团队共同讨论']),
      section('risk-reducing-surgery', '不可逆的风险降低手术需共同决策', [
        '对少数有明确遗传致病变异或很强家族聚集线索的人，专业团队可能讨论加强监测、药物或风险降低手术。手术不可逆，仍有残余风险，并涉及并发症、感觉、重建、身体形象与心理影响。'
      ], ['先确认考虑这项选择的具体依据', '同时了解非手术选项、获益和局限', '给遗传、乳腺专科和重建等多学科讨论留时间']),
      section('contraception-context', '口服避孕药要同时看需求与健康背景', [
        '观察性研究显示，当前或近期使用口服避孕药与乳腺癌风险的小幅变化相关，停用后关联会随时间减弱；它同时能避孕并可能改善部分月经问题。具体选择还要结合血栓、偏头痛、吸烟、家族史和用药目标。'
      ], ['不要因看到一条风险信息自行突然停药', '讨论避孕目标、其他获益和禁忌', '带药名与处方信息咨询开药医生'])
    ],
    observeAndRecord: ['整理父系和母系亲属的癌症类型与大致发病年龄。', '记录检测报告的完整版本，不只保留一个基因名称。', '把避孕药、激素药物和补充剂列入就诊清单，不自行停药。'],
    careGuidance: {
      appointment: ['家族出现多个相关癌症、较年轻发病、男性乳腺癌或已知致病变异时，可咨询遗传门诊或相关专科。'],
      urgent: ['风险或遗传信息通常不构成急诊；若出现快速加重的身体症状，请按症状及时寻求医疗帮助。']
    },
    doctorQuestions: ['我的家族史是否提示需要遗传咨询？', '如果考虑检测，可能结果会怎样影响后续决策？', '不同风险管理选项的获益、局限和不可逆影响分别是什么？', '我的避孕需求与健康背景应怎样一起权衡？'],
    discoverKeywords: [
      { id: 'family-history-clues', label: '家族史怎样整理', sectionId: 'family-history-clues' },
      { id: 'genetic-testing-context', label: '遗传检测怎样决策', sectionId: 'genetic-testing-context' }
    ],
    illustration: illustration('risk-and-genetics', '家族树、遗传咨询和共同决策相连的水彩示意图'),
    sources: ['nci-breast-prevention', 'nci-brca', 'nci-dense-breasts', 'nci-oral-contraceptives', 'nci-preventive-breast-surgery']
  }),
  article({
    id: 'follow-up-wording',
    title: '检查后的随访用词怎样看',
    category: '就医与决策',
    summary: '“复查”“补充评估”“结合临床”等是行动提示，不等于诊断。',
    readMinutes: 6,
    oneMinute: [
      '报告里的“建议随访”“短期复查”“补充评估”“结合临床”或“对比旧片”，提示下一步要完成的动作。',
      '这些词不能独立说明性质；要和检查方式、具体发现、整体评估及个人症状一起解释。',
      '问清时间窗口、负责机构、预约方式和结果如何告知，能减少随访中断。'
    ],
    sections: [
      section('follow-up-terms', '常见用词在提示什么动作', [
        '“对比旧片”是寻找稳定性或变化；“补充评估”可能需要额外视图或另一种检查；“结合临床”提示影像要与症状和查体对应；“建议随访”需要由医生给出与你情况一致的具体安排。'
      ], ['不把行动用词翻译成自我诊断', '确认本次建议来自哪项发现', '问清是否要带旧影像或原始检查资料']),
      section('follow-up-plan', '把模糊建议变成可执行计划', [
        '离开前或收到线上报告后，可联系出具报告的机构确认：下一步做什么、在什么时间窗口完成、在哪里预约、由谁解释结果，以及未收到通知时联系谁。不要依赖页面给出统一复查频率。'
      ], ['记录具体日期或可接受的时间窗口', '保存预约凭证与联系人', '设置自己的提醒并确认结果已闭环']),
      section('new-symptoms-while-waiting', '等待期间怎样处理新症状', [
        '随访计划针对已有影像发现，不替代对新症状的评估。如果等待期间出现新肿块、皮肤或乳头变化，或原有症状快速加重，应联系医疗机构说明。'
      ], ['记录新症状的开始时间和位置', '联系负责团队询问是否需提前评估', '紧急表现按症状及时就医'])
    ],
    observeAndRecord: ['逐字保存报告中的建议和相关发现。', '写下下一步、时间窗口、负责机构和预约方式。', '设置提醒，并记录结果由谁解释以及是否已完成。'],
    careGuidance: {
      appointment: ['报告建议复查、补充评估、旧片比较或取样而你尚未明确安排时，应联系出具报告的机构或负责医生。'],
      urgent: ['等待期间若出现快速红肿热痛、发热或明显不适，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['这条建议对应报告中的哪项发现？', '下一步做什么、何时完成、由哪个机构负责？', '结果会怎样通知我，未收到消息时联系谁？'],
    discoverKeywords: [
      { id: 'follow-up-terms', label: '常见随访用词', sectionId: 'follow-up-terms' },
      { id: 'follow-up-plan', label: '怎样变成行动计划', sectionId: 'follow-up-plan' }
    ],
    illustration: illustration('follow-up-wording', '空白报告、日历、提醒和医生问答组成的水彩流程示意图'),
    sources: ['nci-understanding-breast-changes', 'nci-breast-diagnosis', 'acr-birads-2025']
  })
]
