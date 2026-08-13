const { article, illustration, section } = require('./article-schema')

module.exports = [
  article({
    id: 'screening-and-symptoms',
    title: '筛查与因症就医有什么不同',
    category: '筛查与影像',
    summary: '没有明显症状时的筛查，与出现新变化后的诊断性评估，回答的问题不同。',
    readMinutes: 6,
    oneMinute: [
      '筛查面向没有明显症状的人，希望在症状出现前发现异常；出现新变化后，需要的是针对症状的评估。',
      '检查异常不等于确诊，近期筛查未见异常也不应被用来忽略新的持续变化。',
      '检查选择需结合症状、年龄、既往影像、家族史和本次需要回答的问题。'
    ],
    sections: [
      section('screening-or-symptoms', '先分清入口', [
        '无明显症状时，筛查方案通常依据当地指南和个人背景共同讨论。已经发现肿块、分泌物或其他新变化时，医生可能安排诊断性乳腺 X 线、超声或其他检查，重点是解释具体问题。'
      ], ['无症状咨询筛查与因症评估的目标不同', '新症状应单独说明，不用等待下一次常规筛查', '转到专科或补充检查不代表已经确诊']),
      section('local-screening-context', '把检查放回本地和个人语境', [
        '我国公共筛查项目会根据目标人群、资源和流程组合临床检查、超声或乳腺 X 线。项目路径不能直接复制给每一个人，也不表示一种检查可以普遍替代另一种。'
      ], ['先了解本地正规项目的适用人群和流程', '带上旧影像、症状时间线与家族史', '不照搬网络年龄表或族群标签自行安排全部检查'])
    ],
    observeAndRecord: ['先写清目前有没有新症状。', '保存报告原文和影像资料。', '记录医生说明的检查目的与下一步。'],
    careGuidance: {
      appointment: ['出现新的持续变化时，应按症状预约评估，不用等待常规筛查安排。'],
      urgent: ['快速加重的红肿热痛伴发热、明显不适或其他紧急情况时，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['我现在需要的是筛查，还是针对症状的评估？', '这项检查想回答什么问题，还有哪些局限？'],
    discoverKeywords: [
      { id: 'screening-or-symptoms', label: '筛查还是因症就医', sectionId: 'screening-or-symptoms' }
    ],
    illustration: illustration('screening-and-symptoms', '筛查与因症咨询两条入口并列的水彩示意图'),
    sources: ['cdc-breast-screening', 'nci-mammograms', 'nci-breast-diagnosis', 'nhc-breast-screening-program']
  }),
  article({
    id: 'dense-breasts-and-imaging',
    title: '乳腺密度与常见影像检查',
    category: '筛查与影像',
    summary: '乳腺密度是乳腺 X 线上的描述；不同影像方式各有用途和局限。',
    readMinutes: 7,
    oneMinute: [
      '乳腺密度依据乳腺 X 线影像判断，摸不出来，也不是疾病诊断。',
      '致密组织可能让乳腺 X 线上的异常更难看清；是否补充检查还需结合其他信息。',
      '乳腺 X 线、超声和 MRI 观察组织的方式不同，不是检查越多越好。'
    ],
    sections: [
      section('breast-density', '密度意味着什么', [
        '乳房由脂肪、纤维和腺体组织组成。报告中的密度描述的是这些组织在乳腺 X 线上的相对表现。密度可能随年龄、绝经状态和激素因素变化，应以自己的影像报告为准。'
      ], ['密度不是手感“很硬”', '密度会影响乳腺 X 线观察难度', '密度是共同决策的一项信息，不是个人结论']),
      section('imaging-questions', '三种检查各自回答问题', [
        '乳腺 X 线可观察整体结构和某些钙化；超声可针对局部问题、帮助区分液性和实性结构；MRI 敏感度较高但并非人人需要。补充检查可能带来更多需要核实的发现。'
      ], ['先明确本次检查要回答的问题', '同一方式在筛查与因症评估中用途可能不同', '比较时尽量带旧影像而不只是报告文字']),
      section('ultrasound-standards', '为什么超声依赖规范操作', [
        '乳腺超声由操作者移动探头完成扫查，再结合图像解读。设备设置、覆盖范围、探头角度与压力、操作者经验都会影响信息质量，这说明标准化检查和专业经验很重要。'
      ], ['选择具备规范乳腺影像能力的医疗机构', '主动指出症状的具体位置', '结果与症状不一致时询问是否需复核或补充检查'])
    ],
    observeAndRecord: ['在乳腺 X 线报告中寻找密度描述。', '带上旧片和旧报告供专业人员比较。', '记录每项检查要回答的问题和后续建议。'],
    careGuidance: {
      appointment: ['不理解密度或检查建议，或影像结果与持续症状不一致时，可预约影像科或乳腺相关门诊咨询。'],
      urgent: ['影像等待期间若出现快速加重的红肿热痛、发热或明显不适，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['报告怎样描述我的乳腺密度，它会怎样影响本次检查？', '为什么建议或不建议补充超声、乳腺 X 线或 MRI？', '旧影像是否可用于比较？'],
    discoverKeywords: [
      { id: 'breast-density', label: '乳腺密度怎么看', sectionId: 'breast-density' },
      { id: 'ultrasound-limitations', label: '超声受哪些因素影响', sectionId: 'ultrasound-standards' }
    ],
    illustration: illustration('dense-breasts-and-imaging', '三种影像检查用途并列在报告卡上的水彩示意图'),
    sources: ['nci-dense-breasts', 'nci-mammograms', 'nci-breast-diagnosis', 'nhc-breast-ultrasound-training']
  }),
  article({
    id: 'birads-boundaries',
    title: 'BI-RADS 报告能说明什么',
    category: '筛查与影像',
    summary: 'BI-RADS 是标准化影像报告体系，需与检查方式、发现、对比和建议一起阅读。',
    readMinutes: 7,
    oneMinute: [
      'BI-RADS 帮助影像专业人员统一描述、评估和管理建议，不是病理诊断，也不是个人风险评分。',
      '同一份报告中的检查方式、乳腺密度、具体发现、是否与旧片比较和后续建议都很重要。',
      '页面不会根据类别替个人自动解读；应由出具报告的机构或负责医生结合完整信息说明。'
    ],
    sections: [
      section('birads-language', '一套报告语言，不是一句结论', [
        '美国放射学会建立 BI-RADS，用于乳腺 X 线、超声和 MRI 的标准术语、报告结构与评估。评估类别帮助沟通下一步，但不能脱离完整报告、症状和既往资料使用。'
      ], ['先确认本次检查方式和检查目的', '阅读具体发现与旧片比较情况', '区分影像评估、乳腺密度和病理结果']),
      section('report-questions', '怎样安全地问清报告', [
        '不同序号用于不同影像沟通场景，包括尚需补充评估、未见明确异常、良性表述、按建议复查或进一步取样等。这里只说明体系边界，不把某个类别自动映射为你的诊断或固定安排。'
      ], ['请医生用完整句说明本次评估', '确认建议动作、原因和负责机构', '若报告与口头说明不同，及时向出具报告的机构核对']),
      section('report-next-steps', '报告之后还可能需要什么', [
        '影像可能建议补充视图、超声、MRI 或与旧片比较。当影像仍需确认或排除乳腺癌时，医生可能建议活检；是否需要取样应结合完整影像和临床评估决定。被建议进一步评估并不等于已经得到诊断。'
      ], ['问清下一步是补充评估、随访还是取样', '确认旧片是否已经调取比较', '保留报告、影像和沟通记录'])
    ],
    observeAndRecord: ['保存完整报告而不只截取类别。', '圈出检查方式、具体发现、比较情况和建议。', '记录由谁解释、下一步在哪里完成以及如何取得结果。'],
    careGuidance: {
      appointment: ['收到不理解的 BI-RADS 报告或后续建议时，可联系出具报告的机构或负责医生说明。'],
      urgent: ['若同时有快速加重的红肿热痛、发热或明显不适，不要只等待报告解释，请及时就医。']
    },
    doctorQuestions: ['这份报告的完整评估和建议是什么，依据哪些影像发现？', '是否已经和旧片比较，下一步由哪个机构负责？', '如果建议进一步检查，它要回答什么问题？'],
    discoverKeywords: [
      { id: 'birads-purpose', label: 'BI-RADS 的用途与边界', sectionId: 'birads-language' }
    ],
    illustration: illustration('birads-boundaries', '空白报告标签、抽象影像框和问答气泡组成的水彩示意图'),
    sources: ['acr-birads-2025', 'nci-breast-diagnosis', 'nhc-breast-cancer-2022']
  })
]
