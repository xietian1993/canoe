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
    topicId: 'vascular-access',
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

const VASCULAR_ACCESS_ARTICLES = Object.freeze([
  reviewedArticle({
    articleId: 'port-picc-cvc-comparison',
    title: '输液港、PICC 与 CVC 有什么不同？',
    description: '三种通路的放置位置、体外部分和日常感受不同，选择需要由团队结合治疗与生活条件讨论。',
    oneMinuteSummary: [
      '输液港的港体在皮下，PICC 常从上臂置入，CVC 常由颈部或胸部等部位进入中心静脉。',
      '可见部分、使用时间、治疗节奏和日常活动感受可能不同。',
      '科普只能帮你比较问题，不能替你选择通路。'
    ],
    sections: [
      {
        sectionId: 'placement-and-use',
        heading: '放置位置与使用方式有什么区别',
        paragraphs: [
          '“中心静脉通路”说的是导管尖端到达中心静脉区域，不只是从皮肤哪里进入。输液港通常把港体放在皮下，使用时由专业人员通过港体建立通路；PICC 通常由上臂的静脉进入，有一段导管与连接部件留在体外。',
          'CVC 是中心静脉导管的一类常用称呼，可由颈部、胸部或其他适合位置建立，体外通常可见连接部分。实际器材、腔数、放置方式和能使用多久会因治疗需要与个人情况而变，不能只根据名称推断。'
        ]
      },
      {
        sectionId: 'daily-life-comparison',
        heading: '比较日常生活时可以看哪些维度',
        paragraphs: [
          '皮下是否有港体、体外是否有导管与固定部分，会影响穿衣、洗浴、睡姿、工作动作和返院安排的感受。有人更在意体外部分，有人更在意建立通路的过程，这些都可以明确告诉团队。',
          '医护团队还会结合治疗药物与疗程、血管条件、既往置管经历、感染相关考量、日常支持和医疗可及性来做个体化讨论。请对方分别说明三种通路对你意味着什么，会比用“更高级”或“更方便”这类笼统词更容易参与决策。'
        ]
      }
    ],
    questionsForCareTeam: [
      '这三种通路在我当前治疗中分别有哪些优势与局限？',
      '穿衣、洗浴、睡眠、工作和出行会有哪些需要提前考虑的变化？',
      '置入后的返院安排和联系方式分别是什么？'
    ],
    sourceRefs: ['nhc-wst-433-2023', 'cdc-clabsi-basics'],
    readingMinutes: 7,
    illustrationAlt: '中性人体轮廓和手臂上标出输液港、PICC 与 CVC 的不同位置',
    illustrationCaption: '先比较位置、用途和生活感受，再与团队讨论。'
  }),
  reviewedArticle({
    articleId: 'central-line-daily-life',
    title: '输液港和 PICC 的日常维护与活动',
    description: '置管医院的书面说明和联系流程最优先，日常安排应围绕器材、皮肤状态和治疗节奏来确认。',
    oneMinuteSummary: [
      '把置管医院给的书面说明、返院安排和联系方式放在一起。',
      '洗浴、穿衣和活动的安排与通路类型、置入部位和当前情况有关。',
      '遇到保护材料异常、皮肤变化或器材位置变化时，先联系医院确认。'
    ],
    sections: [
      {
        sectionId: 'hospital-plan-first',
        heading: '先把置管医院的计划当作主线',
        paragraphs: [
          '输液港和 PICC 的器材、放置情况、是否正在使用以及医院流程都可能不同。因此，日常维护不适合从网络上拿一张通用时间表照搬。优先保留置管医院的书面说明，确认下次返院时间、地点、联系电话和节假日备用方式。',
          '医疗机构的感染预防规则要由受过训练的人员执行，并结合现场环境与器材要求。对用户更重要的是知道谁负责、去哪里、什么变化需要联系。如果书面说明与口头记忆不一致，请原团队再确认，不要用他人的经验替换。'
        ]
      },
      {
        sectionId: 'washing-clothing-activity',
        heading: '洗浴、穿衣和活动可以怎样沟通',
        paragraphs: [
          '准备洗浴时，可以先询问当前通路和皮肤状态下哪些区域需要保持完好，保护材料如果潮湿、松动或卷边应怎样联系。穿衣时可以留意领口、袖口、背包带和安全带是否牵拉或持续压迫局部，再请团队给出与器材相符的建议。',
          '活动并不是一律停止，但大幅度上肢动作、重复牵拉、与器材位置相关的负重以及可能碰撞的活动，适合先拿着具体场景询问团队。每次复诊可带上目前遇到的穿衣、工作或运动动作，让建议落到真实生活，而不是使用一条适用所有人的限制。'
        ]
      }
    ],
    questionsForCareTeam: [
      '我应保留哪份书面说明，下次返院怎样安排？',
      '洗浴、穿衣、睡姿和工作动作有哪些需要结合我的器材确认？',
      '保护材料或局部状态变化时，应联系哪个团队？'
    ],
    sourceRefs: ['nhc-wst-433-2023', 'cdc-outpatient-oncology-infection-control'],
    readingMinutes: 7,
    illustrationAlt: '衣物、洗浴用品、活动图标和复诊包围绕一张医院说明',
    illustrationCaption: '日常安排以置管医院的书面说明为主线。'
  }),
  reviewedArticle({
    articleId: 'central-line-warning-signs',
    title: '静脉通路出现哪些变化适合联系医院？',
    description: '学会描述皮肤、渗液、疼痛、体温与器材位置的变化，把判断留给熟悉你情况的医护团队。',
    oneMinuteSummary: [
      '观察局部红、肿、热、痛、渗液以及保护材料状态有没有变化。',
      '同时留意体温与全身感受、同侧手臂或颈胸部肿胀、器材外露部分的位置变化。',
      '这些现象只是联系线索，不能用来自己判断原因。'
    ],
    sections: [
      {
        sectionId: 'what-to-observe',
        heading: '联系前可以观察并记下什么',
        paragraphs: [
          '从“和平时相比变了什么”开始。可以记录导管出口或港体附近是否新出现红、肿、发热感、疼痛或渗液，保护材料是否潮湿、松动或有污渍。也可说清疼痛从什么时候开始，是持续存在还是活动时更明显。',
          '除了局部，还要说明是否有发热感、寒战或其他全身不适，同侧手臂、肩颈或胸部是否出现新的肿胀、紧绷或颜色变化。如果体外可见的导管或连接部分外观、长度、位置与原来不同，也应告诉团队。单一表现不能区分感染、机械问题或其他原因。'
        ]
      },
      {
        sectionId: 'how-to-contact',
        heading: '怎样把信息完整地告诉医院',
        paragraphs: [
          '联系时可按照“通路类型和置入时间—变化开始时间—现在的局部与全身表现—最近一次使用或复诊”来说明。有温度记录时，带上测量时间和方式；有外观变化时，按医院接收方式提供清晰描述。',
          '不同治疗阶段的联系紧迫程度可能不同，以医院为你提供的联系条件、急诊去向和器材说明为准。如果不确定是否等到下次门诊，可先按书面流程联系，说明你无法判断的地方。科普不提供远程诊断，也不应用网络图片比对代替专业评估。'
        ]
      }
    ],
    questionsForCareTeam: [
      '哪些局部或全身变化需要在当天联系你们？',
      '工作时间之外应联系哪里，需要提供哪些信息？',
      '怎样记录通路外观与位置的平时状态，便于发现变化？'
    ],
    sourceRefs: ['cdc-clabsi-basics', 'nhc-wst-433-2023'],
    readingMinutes: 7,
    illustrationAlt: '观察卡上有红肿、渗液、肿胀和体温符号，旁边放着医院联系卡',
    illustrationCaption: '先记录变化，再按医院给出的流程联系。'
  })
])

module.exports = { VASCULAR_ACCESS_ARTICLES }
