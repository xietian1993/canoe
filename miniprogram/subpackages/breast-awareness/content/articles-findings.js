const { article, illustration, section } = require('./article-schema')

module.exports = [
  article({
    id: 'lumps-and-fibroadenoma',
    title: '乳腺结节与纤维腺瘤是什么',
    category: '常见发现',
    summary: '“结节”是对局部发现的描述；名称、触感或疼痛都不能单独决定性质。',
    readMinutes: 6,
    oneMinute: [
      '“结节”可能指触诊或影像发现，并不是一个自动等同于某种疾病的诊断。',
      '纤维腺瘤是常见的良性乳腺病变，但是否需要观察或进一步处理仍看完整评估。',
      '大小、影像特征、与旧片相比是否变化以及必要时的病理信息，比网上对号入座更重要。'
    ],
    sections: [
      section('lump-meaning', '为什么“结节”不等于一种病', [
        '触摸到的局部增厚、超声看到的实性或液性结构，都可能被日常语言称为结节。医生会结合检查方式、影像描述、症状和变化趋势决定是否需要观察、补充检查或取样。'
      ], ['手感不能区分不同组织改变', '影像评估不是单独的病理诊断', '新旧影像比较可帮助了解趋势']),
      section('fibroadenoma-context', '怎样理解纤维腺瘤这个词', [
        '纤维腺瘤常见于较年轻人群，通常属于良性病变。即使报告提到这个名称，也应问清它是影像考虑、既往已由病理确认，还是正在进行评估，并遵循针对本次情况的建议。'
      ], ['确认这个词来自触诊、影像还是病理', '询问大小和外观是否与旧片稳定', '变化增长或症状改变时把新情况告诉医生'])
    ],
    observeAndRecord: ['保存报告原文、影像与检查日期。', '记录侧别、位置和医生给出的下一步。', '不自行按摩、挤压或使用声称能“消结节”的产品。'],
    careGuidance: {
      appointment: ['新发现肿块或局部增厚、既往发现出现变化，或报告建议进一步评估时，可预约就医。'],
      urgent: ['肿块同时伴快速红肿热痛、发热或明显不适时，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['报告中的描述和评估分别意味着什么？', '需要旧片比较、补充检查、观察还是取样？'],
    discoverKeywords: [
      { id: 'lump-wording', label: '结节为什么只是描述', sectionId: 'lump-meaning' }
    ],
    illustration: illustration('lumps-and-fibroadenoma', '影像报告、问题清单和医生沟通相连的水彩示意图'),
    sources: ['nci-understanding-breast-changes', 'nci-breast-diagnosis']
  }),
  article({
    id: 'cysts-and-common-wording',
    title: '乳腺囊肿与报告常见用词',
    category: '常见发现',
    summary: '囊肿是含液体的结构；读报告时要区分描述、评估和后续建议。',
    readMinutes: 6,
    oneMinute: [
      '乳腺囊肿是含液体的结构，可能随月经周期变化；超声常用于了解局部是液性还是实性。',
      '“囊性”“实性”“边界”“回声”等是影像描述，不能把单个词直接变成诊断。',
      '报告中的完整发现、影像评估、与旧片比较和后续建议需要一起读。'
    ],
    sections: [
      section('cyst-basics', '囊肿是什么', [
        '乳腺囊肿可单发或多发，有时会疼痛或在周期中变化。很多囊肿属于良性改变，但页面无法凭症状或一个词确认你的具体发现。'
      ], ['液性与实性是影像需要回答的问题之一', '疼痛和可推动性不能独立判断性质', '新的或变化中的肿块仍应接受专业评估']),
      section('report-layers', '报告里的词分三层看', [
        '先看“看到了什么”的描述，再看影像专业人员给出的整体评估，最后看建议做什么。不要从“低回声”“边界清楚”或“血流”等孤立词语自行得出结论。'
      ], ['描述：位置、大小、形态和影像表现', '评估：结合本次全部图像后的标准化判断', '建议：比较旧片、补充检查、随访或取样等动作']),
      section('sampling-context', '穿刺或取样是在回答具体问题', [
        '有时医生会根据症状和影像决定是否抽取囊液或做组织取样。是否需要、为何需要以及结果如何衔接，应由专业团队说明；不要把“需要取样”理解为已经确诊。'
      ], ['问清操作目的是缓解症状还是进一步判断', '确认结果预计由谁、以什么方式告知', '保存操作记录和后续安排'])
    ],
    observeAndRecord: ['记录肿块或疼痛的侧别、位置与时间变化。', '把报告中的描述、评估和建议分别圈出。', '保留旧片，记录是否已安排比较或进一步检查。'],
    careGuidance: {
      appointment: ['新出现或持续的肿块、疼痛，或报告用词让你不清楚下一步时，可预约评估。'],
      urgent: ['局部快速红肿热痛并伴发热、明显不适时，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['报告里的发现是液性、实性还是仍需补充评估？', '整体评估与下一步建议是什么？', '如果建议穿刺或取样，它要回答什么问题？'],
    discoverKeywords: [
      { id: 'cyst-basics', label: '囊肿是什么', sectionId: 'cyst-basics' }
    ],
    illustration: illustration('cysts-and-common-wording', '透明圆形、空白报告和问答卡组成的抽象水彩示意图'),
    sources: ['nci-understanding-breast-changes', 'nci-breast-diagnosis', 'nhc-breast-cancer-2022']
  })
]
