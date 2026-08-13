const { createScienceLibraryArticle } = require('./article-schema')
const { SCIENCE_LIBRARY_SOURCES } = require('./sources')

function sourceLabel(sourceRefs) {
  return sourceRefs.map((sourceId) => {
    const source = SCIENCE_LIBRARY_SOURCES[sourceId]
    return `${source.institution}《${source.title}》`
  }).join('；')
}

function reviewedArticle(config) {
  const sourceRefs = config.sourceRefs
  const attribution = `（来源：${sourceLabel(sourceRefs)}）`
  const sections = config.sections.map((section) => ({
    ...section,
    paragraphs: section.paragraphs.map((paragraph, index) => (
      index === section.paragraphs.length - 1 ? `${paragraph}${attribution}` : paragraph
    ))
  }))
  const articleId = config.articleId
  return createScienceLibraryArticle({
    schemaVersion: 1,
    articleId,
    title: config.title,
    topicId: config.topicId,
    stageId: null,
    description: config.description,
    oneMinuteSummary: config.oneMinuteSummary,
    sections,
    questionsForCareTeam: config.questionsForCareTeam,
    sourceRefs,
    readingMinutes: config.readingMinutes,
    illustration: {
      src: `/subpackages/science-library/assets/illustrations/${articleId}.jpg`,
      alt: config.illustrationAlt,
      caption: config.illustrationCaption
    },
    contentVersion: '1.0.0',
    reviewedAt: '2026-08-13',
    reviewStatus: 'published',
    disclaimerType: 'general-medical-education'
  }, { sources: SCIENCE_LIBRARY_SOURCES })
}

const TREATMENT_LIFE_ARTICLES = Object.freeze([
  reviewedArticle({
    articleId: 'pre-treatment-blood-tests',
    title: '治疗前的血常规、肝肾功能分别看什么？',
    topicId: 'reaction-management',
    description: '治疗前化验是安全评估的一部分，重点是了解不同指标观察什么、怎样与症状和趋势一起讨论。',
    oneMinuteSummary: [
      '血常规帮助团队了解红细胞、白细胞及其分类、血小板等情况。',
      '肝肾功能化验从不同角度提供代谢、排泄和器官状态线索。',
      '一次数值不能单独决定是否治疗，要由团队结合趋势、用药和当天情况解释。'
    ],
    sections: [
      {
        sectionId: 'why-these-tests',
        heading: '为什么治疗前常会看这些化验',
        paragraphs: [
          '血常规里，红细胞与血红蛋白反映携带氧的相关信息；白细胞和中性粒细胞等分类与抵御感染的能力有关；血小板与凝血过程有关。这些数值可以受疾病、治疗、感染和其他身体情况影响，需要看完整报告而非只盯一个箭头。',
          '肝功能和肾功能包含多项指标，可以为团队了解药物代谢、排泄及相关器官状态提供线索。不同药物关注的项目不完全一样，数值变化也可能需要复查或结合其他原因解释。这是安全安排的一部分，不是用户自己根据数值调整治疗的工具。'
        ]
      },
      {
        sectionId: 'bring-to-the-visit',
        heading: '复诊时把哪些信息放在一起',
        paragraphs: [
          '带上本次与近期化验的完整报告，比较采血日期、实验室参考范围和趋势。同时准备处方药、非处方药、中药与补充剂清单，以及最近是否有发热感、进食与饮水变化、呕吐或排泄异常。这些上下文能帮助团队理解数值。',
          '如果报告出现超出参考范围的标记，可以询问这项变化对当天安排意味着什么，是否需要复查或结合其他检查。不要把他人的数值当作自己的标准，也不要只凭一次结果判断治疗应当继续、延后或更改。'
        ]
      }
    ],
    questionsForCareTeam: [
      '这次血常规、肝功能和肾功能中，团队正在重点看哪些趋势？',
      '这些结果要和哪些药物、症状或其他检查一起解释？',
      '下次采血前需要按医院要求准备什么？'
    ],
    sourceRefs: ['nci-treatment-side-effects', 'nhc-breast-cancer-2022'],
    readingMinutes: 7,
    illustrationAlt: '血细胞、肝功能和肾功能三张化验卡放在复诊记录旁',
    illustrationCaption: '化验数值要放回趋势、用药和身体感受中解释。'
  }),
  reviewedArticle({
    articleId: 'fever-infection-neutropenia',
    title: '发热、感染与中性粒细胞减少怎样记录和求助？',
    topicId: 'reaction-management',
    description: '治疗期间的发热与感染线索值得及时沟通，记录的目的是让医院更快了解情况，不是自己判断能否继续治疗。',
    oneMinuteSummary: [
      '中性粒细胞是白细胞的一部分，数量降低时对感染的防御可能受影响。',
      '联系前记下测温时间与方式、伴随变化、最近治疗和用药。',
      '联系条件、急诊去向和是否可以先用药，以自己医院的书面说明为准。'
    ],
    sections: [
      {
        sectionId: 'record-before-calling',
        heading: '联系医院前可以快速记下什么',
        paragraphs: [
          '一旦发现体温或全身感受变化，先记录测量的时间、方式与数值，以及是否有寒战、咳嗽、咽痛、腹泻、排尿不适、口腔白斑或破溃、皮肤变化、导管周围红肿等现象。说明哪一项最先出现，现在是否在加重，会比只说“我可能感染了”更有用。',
          '同时准备最近一次治疗的日期与药物名称、近期血常规结果、正在使用的处方和非处方药。中性粒细胞减少是化验描述，自己的感受无法代替血液检查。反过来，一份化验报告也不能代替对当下症状的询问和评估。'
        ]
      },
      {
        sectionId: 'follow-hospital-thresholds',
        heading: '联系条件和下一步以医院说明为准',
        paragraphs: [
          '治疗期间的感染可能进展很快，发热有时是重要线索。不同医院会根据方案和个人情况给出联系条件，请把那份说明放在家人也能找到的地方。本文不另行设定一个适用所有人的体温数字，也不能根据发热判断当天是否治疗。',
          '联系时主动说明自己正在接受的治疗，并询问应前往哪里、何时前往、到达前能否使用退热药或其他药物。某些药物可能改变体温表现，所以不要在没有核对医院说明时用药后继续等待。如果无法联系原团队，按书面备用流程寻求医疗帮助。'
        ]
      }
    ],
    questionsForCareTeam: [
      '我在当前治疗期间应按哪些条件联系你们？',
      '联系时需要报告哪些测温、症状、化验和用药信息？',
      '夜间或节假日联系不上原团队时，备用流程是什么？'
    ],
    sourceRefs: ['nci-infection-neutropenia'],
    readingMinutes: 7,
    illustrationAlt: '体温计、症状时间线和医院联系卡放在一起',
    illustrationCaption: '记下时间、体温、伴随变化和治疗信息，按医院流程求助。'
  }),
  reviewedArticle({
    articleId: 'nausea-mouth-hydration',
    title: '恶心、呕吐、口腔不适和补水进食',
    topicId: 'reaction-management',
    description: '把止吐药使用、能否喝水进食、口腔与吞咽变化记在同一条时间线上，便于尽早获得支持。',
    oneMinuteSummary: [
      '恶心可以在没有呕吐时就影响进食，及时告诉团队有助于调整支持。',
      '选择当下更容易接受的少量食物和饮品，不用强迫自己完成原有份量。',
      '口腔疼痛、白斑、破溃或吞咽困难影响吃喝时，应让团队知道。'
    ],
    sections: [
      {
        sectionId: 'eating-and-drinking',
        heading: '吃与喝的目标是先保住可接受性',
        paragraphs: [
          '恶心、呕吐、味觉改变和口腔不适可以同时出现，也可以在治疗周期的不同时间出现。在能吃喝的前提下，可尝试把大份餐食分成小份，选择气味较轻、质地柔软、温度更舒适的食物，在一天中相对舒服的时段补充。没有一张食谱适合所有人，可以先保留自己能接受的选择。',
          '饮水也可根据恶心程度分次尝试，记录大致能喝下多少、是否很快呕出、尿量与颜色是否明显改变。口腔破溃或敏感时，避免自行套用刺激性配方，可请团队推荐与当前治疗相符的口腔照护、止痛或营养支持方案。'
        ]
      },
      {
        sectionId: 'what-to-report',
        heading: '哪些变化适合尽快告诉团队',
        paragraphs: [
          '记下恶心何时开始、一天大致出现多久，呕吐的次数与特征，医院开立的止吐药在什么时候用过，以及进食、饮水、排尿和体重的变化。如果不适已经影响按医院说明用药，也要直接说明，不用等到下次例行复诊才提。',
          '口腔方面可以说明疼痛、干燥、白斑、红肿或破溃的位置，是否影响咀嚼、吞咽、饮水或睡眠。当持续无法保留饮品、吃喝明显减少、人变得很虚弱，或出现医院书面说明中的其他联系条件时，按原团队给出的方式寻求帮助。'
        ]
      }
    ],
    questionsForCareTeam: [
      '我当前的止吐药应按哪份书面说明使用，效果不足时联系谁？',
      '哪些吃喝、排尿或体重变化需要提前联系团队？',
      '口腔疼痛或吞咽困难时，医院可以提供哪些口腔、止痛和营养支持？'
    ],
    sourceRefs: ['nci-nausea-vomiting', 'nci-mouth-throat', 'nci-nutrition'],
    readingMinutes: 8,
    illustrationAlt: '小份食物、水杯和口腔照护卡放在症状记录旁',
    illustrationCaption: '把能否吃喝、口腔与吞咽变化及时告诉团队。'
  }),
  reviewedArticle({
    articleId: 'peripheral-neuropathy-safety',
    title: '手足麻木与周围神经不适怎样记录？',
    topicId: 'reaction-management',
    description: '手麻、脚麻、刺痛或感觉变钝可能影响行走和精细动作，记录分布、时间与功能影响便于团队评估。',
    oneMinuteSummary: [
      '不只记“麻”，还可写是麻木、针刺、灼热、疼痛还是对冷热不敏感。',
      '记下从哪里开始、左右是否一样、与治疗时间的关系和对日常动作的影响。',
      '感觉变钝会增加跌倒、烫伤或忽略小伤口的可能，适合提前调整环境并联系团队。'
    ],
    sections: [
      {
        sectionId: 'describe-the-pattern',
        heading: '怎样把不适的样子说清楚',
        paragraphs: [
          '周围神经承担感觉、运动和部分自主功能信息。相关不适可以表现为手足麻木、针刺感、灼热或疼痛，也可能出现对冷热、压力或小伤口不敏感，握持、扣扣子、写字或走路变得困难。表现不同，所以“有没有麻”并不足以说清整体情况。',
          '可以在一张身体轮廓上标出分布，写下开始时间、左右差异、是持续还是间歇，与每次治疗日期的前后关系，以及对睡眠、行走、上下楼梯和精细动作的影响。如实描述功能变化，比自己给不适分级更能帮助团队判断下一步评估。'
        ]
      },
      {
        sectionId: 'daily-safety',
        heading: '感觉变化时先保护日常安全',
        paragraphs: [
          '感觉减弱时，热水、炊具、尖锐物品和不平地面可能更难及时察觉。可以让走道保持明亮和通畅，选择包裹稳定、底部防滑的鞋，在楼梯或浴室使用可靠扶手。检查手足皮肤时，留意没有感觉到的磨损、水泡或小伤口。',
          '上述做法是为了减少日常意外，不能代替对原因的评估。如果麻木或无力扩大，拿东西、站立、走路或日常照护开始受影响，或因感觉变钝出现伤口，按医院的联系说明尽快告诉团队。不要因为还能忍受就等到疗程结束后再提。'
        ]
      }
    ],
    questionsForCareTeam: [
      '我应怎样记录麻木、刺痛、感觉变钝和功能影响？',
      '哪些变化需要在下次治疗前提前联系团队？',
      '我的工作、家务和运动中有哪些场景适合暂时调整？'
    ],
    sourceRefs: ['nci-peripheral-neuropathy'],
    readingMinutes: 7,
    illustrationAlt: '手、脚、稳定的鞋和扶手组成一张日常安全记录图',
    illustrationCaption: '记录分布、时间和功能影响，同时减少跌倒与烫伤。'
  }),
  reviewedArticle({
    articleId: 'fatigue-sleep-activity',
    title: '治疗期间的疲劳、睡眠和循序活动',
    topicId: 'life-during-treatment',
    description: '癌症相关疲劳可能与平时的累不一样，用节奏记录找到精力变化，再与团队讨论睡眠、活动和相关原因。',
    oneMinuteSummary: [
      '癌症相关疲劳可能在活动很少时出现，也可能不会因睡一觉完全缓解。',
      '把精力留给最重要的事，把大任务拆小，活动从当下可承受的程度开始。',
      '持续很虚弱、影响基本活动或伴随其他新变化时，请团队评估。'
    ],
    sections: [
      {
        sectionId: 'fatigue-is-different',
        heading: '这种疲劳为什么不只是“没睡好”',
        paragraphs: [
          '癌症或治疗相关疲劳可能表现为身体沉重、精力耗尽、思考不集中或情绪上的筋疲力尽。它可能与最近活动量不成比例，也可能在休息或睡眠后仍然存在。这不是意志力问题，也不必用他人同一疗程的精力状态要求自己。',
          '疲劳可能与治疗本身、贫血、感染、疼痛、进食不足、脱水、睡眠问题、情绪压力或其他情况有关。单靠感觉不能区分原因。可以告诉团队疲劳从哪天开始、一天中何时更明显、休息后有没有改变，以及已经影响哪些日常活动。'
        ]
      },
      {
        sectionId: 'pace-and-record',
        heading: '用小步节奏安排休息、睡眠和活动',
        paragraphs: [
          '可以在一天中找到相对有精力的时段，优先安排必须做或对自己重要的事，其余任务拆小、分段或请人帮忙。白天休息和夜间睡眠的关系因人而异，如果长时间白天睡眠让夜间更难入睡，可把时间记下来与团队讨论。',
          '对适合活动的人，循序活动可从短时间、低强度开始，并观察当天与第二天的疲劳、疼痛、头晕和功能变化。治疗方案、血液检查、心肺情况和跌倒可能性都会影响建议，不要把通用运动目标直接当作个人处方。'
        ]
      }
    ],
    questionsForCareTeam: [
      '我的疲劳是否需要结合血液检查、疼痛、进食或睡眠进一步评估？',
      '在当前治疗期间，哪些活动和强度更适合我循序尝试？',
      '哪些疲劳或伴随变化需要提前联系团队？'
    ],
    sourceRefs: ['nci-fatigue', 'nci-treatment-side-effects'],
    readingMinutes: 7,
    illustrationAlt: '床、椅子、短途散步路线和节奏时钟组成疲劳记录图',
    illustrationCaption: '把任务拆小，记录精力节奏，从可承受的活动开始。'
  }),
  reviewedArticle({
    articleId: 'hair-skin-nail-changes',
    title: '脱发、皮肤和指甲变化怎样照顾自己？',
    topicId: 'life-during-treatment',
    description: '不同治疗对头发、皮肤和指甲的影响不一样，温和照护的同时，把新变化尽早告诉团队。',
    oneMinuteSummary: [
      '有些治疗会引起头发稀疏或脱落，有些则主要影响特定部位。',
      '皮肤可能干燥、发红、变深、发痒或出现皮疹，指甲可能脆弱、变色或周围不适。',
      '产品选择要结合具体治疗，疼痛、水泡、大片皮疹或影响日常时请团队查看。'
    ],
    sections: [
      {
        sectionId: 'common-changes',
        heading: '常见变化不只有“掉头发”',
        paragraphs: [
          '某些化疗可能让头发变稀或脱落，也可能影响眉毛、睫毛和其他体毛；放疗则主要影响照射区域。是否出现、从何时开始以及程度如何会因治疗而异。可以在开始前询问团队当前方案常见的变化，提前决定自己是否需要围巾、帽子、假发或剪短头发。',
          '皮肤可能变得干燥、敏感、发红、颜色变深、发痒或出现皮疹，照射区域和某些药物的变化又可能不一样。指甲可能出现变色、干脆、裂纹，或甲周红肿不适。同一个名称的皮肤变化也可能有不同原因，不适合只看照片自己判断。'
        ]
      },
      {
        sectionId: 'comfort-and-contact',
        heading: '先照顾舒适，也要知道何时联系',
        paragraphs: [
          '头发和头皮变敏感时，可以选择柔软的梳子、减少牵拉与高温造型，并根据天气保护头皮。皮肤和指甲照护宜从温和清洁、减少摩擦和保护双手开始，使用什么清洁、保湿或防晒产品，先问清当前治疗是否有特别要求，尤其不要把他人的放疗护肤方法直接照搬。',
          '记录变化开始时间、范围、是否疼痛或发痒，以及用过哪些产品。如果出现疼痛、水泡、破损渗液、快速扩大或大面积皮疹，皮肤或甲周红肿影响日常，或变化波及眼周、口腔等黏膜，请按医院的联系说明尽快让团队查看。不要因皮肤变化自己停止抗肿瘤药物。'
        ]
      }
    ],
    questionsForCareTeam: [
      '我当前的治疗常见哪些头发、皮肤和指甲变化？',
      '哪些清洁、保湿、防晒或头皮产品适合我，哪些要避免？',
      '出现哪些皮肤、甲周或黏膜变化时需要尽快联系？'
    ],
    sourceRefs: ['nci-hair-loss', 'nci-skin-nail'],
    readingMinutes: 8,
    illustrationAlt: '围巾、温和保湿品和指甲照护卡摆在一起',
    illustrationCaption: '温和照护可以帮助舒适，新的或加重的变化要告诉团队。'
  })
])

module.exports = { TREATMENT_LIFE_ARTICLES }
