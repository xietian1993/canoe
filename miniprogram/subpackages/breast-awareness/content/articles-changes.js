const { article, illustration, section } = require('./article-schema')

module.exports = [
  article({
    id: 'daily-changes',
    title: '认识乳腺的日常变化',
    category: '认识变化',
    summary: '先熟悉自己的平常状态，再把新出现或持续的变化说清楚。',
    readMinutes: 5,
    oneMinute: [
      '乳房会随月经周期、妊娠哺乳、绝经前后、体重和年龄而变化，两侧也可能原本就不完全对称。',
      '关注点不是寻找“标准手感”，而是和平时相比新出现、持续或逐渐改变的情况。',
      '疼痛、肿块或分泌物有很多可能原因，单靠外观或手感不能判断性质。'
    ],
    sections: [
      section('body-stage-changes', '哪些变化可能和身体阶段有关', [
        '月经前后可能出现胀痛或触感改变；妊娠、哺乳、绝经前后以及体重变化，也会影响乳房大小和质地。了解日常波动，是为了更准确地描述“和平时不一样”的地方。'
      ], ['是否只在某个周期或阶段出现', '两侧是否同时变化', '月经结束、停止哺乳或过一段时间后是否仍存在']),
      section('record-new-changes', '值得记录的新变化', [
        '新出现的肿块或局部增厚、皮肤凹陷或持续红肿、乳头新近内陷、非哺乳期自行流出的分泌物，以及乳房或腋下持续变化，都适合记录并交由专业人员评估。'
      ], ['发现的大致日期和位置', '是否持续、扩大或反复出现', '是否伴随疼痛、皮肤或乳头变化'])
    ],
    observeAndRecord: ['写下发现日期、左右侧和大致位置。', '记录变化是持续、反复还是逐渐明显，不必反复按压。', '保留旧报告和影像，咨询时方便比较。'],
    careGuidance: {
      appointment: ['新变化持续存在、逐渐明显或让你不安时，可预约正规医疗机构评估。'],
      urgent: ['若乳房快速出现明显红、热、肿、痛并伴发热或全身不适，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['这个变化需要哪些检查来了解原因？', '我的旧报告或影像能否用于比较？'],
    discoverKeywords: [
      { id: 'daily-changes', label: '我发现了乳腺变化', sectionId: 'record-new-changes' }
    ],
    illustration: illustration('daily-changes', '时间、位置和感受被写入三张观察卡的水彩示意图'),
    sources: ['nci-understanding-breast-changes', 'cdc-breast-symptoms']
  }),
  article({
    id: 'self-awareness-boundaries',
    title: '自我观察能做什么，不能做什么',
    category: '认识变化',
    summary: '自我观察帮助熟悉身体、发现变化和准备就医信息，不负责诊断。',
    readMinutes: 6,
    oneMinute: [
      '自我观察不是筛查，也不能替代医生查体或影像检查。',
      '看外观、轻柔触摸整体并记录变化，比反复寻找某一种“正确手感”更有帮助。',
      '摸不到不能排除问题，摸到变化也不能说明性质。'
    ],
    sections: [
      section('gentle-observation', '温和地看和摸', [
        '可在光线充足、身体放松时观察轮廓、皮肤和乳头，再用指腹按固定顺序轻柔覆盖乳房与腋下附近。重点始终是与自己的平常状态比较。'
      ], ['观察新的轮廓、皮肤或乳头变化', '用指腹而不是指尖或掐捏', '覆盖相同区域，但不必追求固定日期']),
      section('observation-boundaries', '边界比手法更重要', [
        '自我观察不能给肿块定性，也不能代替筛查。发现变化后记录一次即可，不需要靠频繁触摸监测它是否“变坏”。'
      ], ['不给变化贴良性或恶性标签', '不因自我观察无异常而跳过正规筛查', '不因一次摸到变化就自行推断结论'])
    ],
    observeAndRecord: ['按同一顺序完成一次温和观察。', '用日期、侧别、位置和变化类型描述发现。', '停止反复触摸，把记录带给医生。'],
    careGuidance: {
      appointment: ['发现新的持续变化，或不确定如何理解时，可预约咨询。'],
      urgent: ['快速加重的红肿热痛伴发热或明显不适时，请及时联系医疗机构。']
    },
    doctorQuestions: ['我描述的变化需要医生查体还是影像检查？', '自我观察应怎样与正规筛查配合？'],
    discoverKeywords: [
      { id: 'self-awareness-purpose', label: '自我观察的作用', sectionId: 'gentle-observation' },
      { id: 'self-awareness-limits', label: '自我观察的边界', sectionId: 'observation-boundaries' }
    ],
    illustration: illustration('self-awareness-boundaries', '观察、记录和咨询三步相连的水彩示意图'),
    sources: ['who-breast-self-exam', 'cdc-breast-screening', 'nci-understanding-breast-changes']
  }),
  article({
    id: 'breast-pain-cycles',
    title: '乳房疼痛与周期变化',
    category: '认识变化',
    summary: '疼痛很常见；记录时间、部位和伴随变化，比仅凭疼痛猜原因更有用。',
    readMinutes: 5,
    oneMinute: [
      '乳房疼痛可能与月经周期有关，也可能来自乳房外的肌肉、关节、药物或感染等因素。',
      '与周期相关的疼痛常在月经前更明显，也可能同时影响两侧，但每个人的体验不同。',
      '疼痛本身不能用来判断性质；持续、局限或伴随其他新变化时适合就医。'
    ],
    sections: [
      section('pain-pattern', '先看疼痛的模式', [
        '记录疼痛何时开始、位于一侧还是两侧、是否随周期起伏，以及活动或按压是否会改变感受。这样的时间线能帮助医生区分可能来源。'
      ], ['开始和结束的日期', '具体部位、范围与是否放射', '月经、运动、外伤、药物变化等同期信息']),
      section('comfort-and-evaluation', '舒适照护不能替代评估', [
        '合适支撑、避免反复按压和按医生或药师建议使用止痛措施，可能帮助缓解不适。若疼痛持续、局限在一点、影响生活，或同时出现肿块、分泌物、皮肤改变，应预约评估。'
      ], ['选择合身且舒适的内衣', '不要反复揉按疼痛处来判断性质', '记录尝试过的缓解方式及效果'])
    ],
    observeAndRecord: ['连续记录几次疼痛出现和缓解的时间。', '标明侧别、位置、强度变化和是否影响活动或睡眠。', '写下同期月经、运动、外伤和用药变化。'],
    careGuidance: {
      appointment: ['疼痛持续、局限、反复影响生活，或伴有新肿块、皮肤或乳头变化时，可预约就医。'],
      urgent: ['乳房突然红、热、肿、痛并伴发热或全身不适时，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['这种疼痛需要查体或影像检查吗？', '我可以安全尝试哪些缓解方式，哪些变化需要提前复诊？'],
    discoverKeywords: [
      { id: 'breast-pain-pattern', label: '疼痛与周期怎样记录', sectionId: 'pain-pattern' }
    ],
    illustration: illustration('breast-pain-cycles', '周期弧线、波形和观察本相连的抽象水彩示意图'),
    sources: ['nhs-breast-pain', 'nci-understanding-breast-changes']
  }),
  article({
    id: 'nipple-changes',
    title: '乳头变化与分泌物怎样记录',
    category: '认识变化',
    summary: '侧别、是否自行流出、颜色和伴随变化，是就医沟通的重要信息。',
    readMinutes: 5,
    oneMinute: [
      '乳头外观和分泌物可能与妊娠、哺乳、药物、感染或乳管变化等多种情况有关。',
      '不要反复挤压确认；挤压本身可能让分泌物持续，也不利于观察是否会自行流出。',
      '新近内陷、只来自一侧的自行分泌、带血分泌或伴随肿块和皮肤改变时，应就医评估。'
    ],
    sections: [
      section('describe-discharge', '把“发生了什么”说具体', [
        '医生通常会询问分泌物来自一侧还是两侧、一个还是多个开口、是自行流出还是挤压后出现，以及颜色、持续时间和是否处于妊娠或哺乳期。'
      ], ['侧别和大致开始日期', '是否自行流出、颜色和量的变化', '是否伴随疼痛、肿块、发热或皮肤改变']),
      section('appearance-timeline', '外观变化也要放回时间线', [
        '有人原本就有内陷或不对称乳头；更需要说明的是新近出现、持续存在或逐渐加重的改变。不要仅凭分泌物颜色或网络图片判断原因。'
      ], ['与自己原来的外观比较', '记录妊娠、哺乳、外伤、手术和用药背景', '就诊前避免为取样而自行挤压'])
    ],
    observeAndRecord: ['记下侧别、开始时间和是否自行流出。', '描述颜色、量和伴随症状，不反复挤压。', '列出妊娠哺乳状态、近期用药和既往手术。'],
    careGuidance: {
      appointment: ['新出现的非哺乳期分泌物、新近内陷或持续外观改变，都适合预约评估。'],
      urgent: ['若同时出现明显红肿热痛、发热或快速加重的不适，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['我的描述中哪些信息会影响检查选择？', '是否需要查体、影像或其他检查来了解原因？'],
    discoverKeywords: [
      { id: 'nipple-change-details', label: '分泌物怎样记录', sectionId: 'describe-discharge' }
    ],
    illustration: illustration('nipple-changes', '水滴、方向箭头和记录本组成的抽象水彩示意图'),
    sources: ['nhs-nipple-discharge', 'cdc-breast-symptoms', 'nci-understanding-breast-changes']
  }),
  article({
    id: 'skin-appearance-changes',
    title: '乳房皮肤与外观变化',
    category: '认识变化',
    summary: '与自己的平常外观比较，记录新出现、持续或进展的变化。',
    readMinutes: 4,
    oneMinute: [
      '乳房或乳头附近的皮肤变化可能有多种原因，外观照片或单一描述不能给出诊断。',
      '持续凹陷、橘皮样改变、红肿、增厚、脱屑或破溃等新变化，适合由专业人员评估。',
      '记录侧别、范围、开始时间和发展速度，不需要反复抓挠或涂抹多种产品试验。'
    ],
    sections: [
      section('observation-signals', '观察时看什么', [
        '在相近光线和放松姿势下，与自己的平常外观比较。自然不对称很常见，关注的是新出现、持续或逐渐改变的局部表现。'
      ], ['轮廓是否有新的局部牵拉或凹陷', '颜色、厚度或纹理是否持续变化', '乳头周围是否有持续脱屑、破溃或渗出']),
      section('photos-not-diagnosis', '不要让照片代替检查', [
        '照片可辅助说明变化过程，但不同光线和角度会造成差异，也涉及隐私。网络识图不能判断原因；如果变化持续或进展，应由正规医疗机构评估。'
      ], ['先用文字记录日期、位置和范围', '如拍照，仅安全保存在自己的设备中', '记录是否伴发热、疼痛、肿块或分泌物'])
    ],
    observeAndRecord: ['写下外观变化的侧别、位置、范围和开始日期。', '记录是稳定、反复还是快速扩大。', '列出同时出现的疼痛、发热、肿块或分泌物。'],
    careGuidance: {
      appointment: ['新出现且持续的凹陷、橘皮样改变、红肿、脱屑、破溃或轮廓变化，适合预约评估。'],
      urgent: ['皮肤迅速红肿发热、疼痛明显并伴发热或全身不适时，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['这种外观变化需要哪些检查来了解原因？', '我应怎样记录变化，哪些情况需要提前复诊？'],
    discoverKeywords: [
      { id: 'skin-observation', label: '皮肤外观怎样观察', sectionId: 'observation-signals' }
    ],
    illustration: illustration('skin-appearance-changes', '放大镜、纹理卡和观察本组成的抽象水彩示意图'),
    sources: ['cdc-breast-symptoms', 'nci-understanding-breast-changes']
  }),
  article({
    id: 'life-stage-changes',
    title: '不同生命阶段的乳房变化',
    category: '认识变化',
    summary: '月经、妊娠哺乳和绝经前后都可能改变乳房状态，新变化仍需结合阶段评估。',
    readMinutes: 6,
    oneMinute: [
      '激素和组织会随月经周期、妊娠、哺乳以及绝经前后变化，触感、大小和敏感度也可能改变。',
      '处于某个生命阶段可以解释部分背景，但不能自动解释所有新症状。',
      '把阶段、时间线、用药和变化一起告诉医生，比只说“可能是激素”更有帮助。'
    ],
    sections: [
      section('cycle-pregnancy-lactation', '月经、妊娠与哺乳', [
        '月经前的胀痛或结节感、妊娠期增大和敏感、哺乳期充盈或乳汁相关变化都可能出现。若有局限且持续的肿块、明显感染表现或其他新变化，不要只归因于阶段。'
      ], ['记录与月经或哺乳的时间关系', '说明是否在断奶后仍持续', '出现发热和快速红肿热痛时及时就医']),
      section('menopause-and-hormones', '绝经前后与激素用药', [
        '绝经前后组织比例和敏感度可变化；激素相关药物也可能影响乳房感受。是否需要调整药物应和开药医生讨论，不要因一次变化自行停药。'
      ], ['记录最后一次月经和周期变化', '列出避孕药、绝经激素治疗及其他用药', '持续新变化仍按症状单独评估'])
    ],
    observeAndRecord: ['把变化放进月经、妊娠、哺乳或绝经时间线。', '记录近期激素相关药物的名称和使用目的。', '区分阶段性波动与持续、局限或进展变化。'],
    careGuidance: {
      appointment: ['任何生命阶段出现持续、局限或逐渐明显的新变化，都可预约评估。'],
      urgent: ['妊娠或哺乳期出现快速红肿热痛、发热或明显不适时，请及时寻求医疗帮助。']
    },
    doctorQuestions: ['这个生命阶段可能怎样影响我的症状或检查？', '我正在使用的药物是否需要继续，应该由谁来评估？'],
    discoverKeywords: [
      { id: 'life-stage-context', label: '生命阶段与常见变化', sectionId: 'cycle-pregnancy-lactation' }
    ],
    illustration: illustration('life-stage-changes', '周期、种子、水滴和叶片相连的生命阶段水彩示意图'),
    sources: ['nci-understanding-breast-changes', 'nhs-breast-pain', 'nhs-nipple-discharge']
  })
]
