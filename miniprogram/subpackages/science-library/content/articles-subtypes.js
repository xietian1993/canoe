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
    topicId: 'subtype-pathology',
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

const SUBTYPE_ARTICLES = Object.freeze([
  reviewedArticle({
    articleId: 'breast-subtype-combinations',
    title: '常见乳腺癌受体组合怎样看？',
    description: '把 ER、PR 和 HER2 先当作三项病理信息，再理解常见组合的名称与边界。',
    oneMinuteSummary: [
      'ER 和 PR 常合称激素受体，HER2 是另一项生物标志物。',
      '常见的四种写法是受体结果的组合描述，不是四套固定方案。',
      '组合名称不能单独说明病期、个人结局或具体治疗。'
    ],
    sections: [
      {
        sectionId: 'four-combinations',
        heading: '四种常见组合是怎样写出来的',
        paragraphs: [
          '病理报告会分别记录雌激素受体（ER）、孕激素受体（PR）和 HER2。ER 或 PR 符合报告采用的阳性标准时，临床沟通中常用“激素受体阳性”概括；HER2 则依据相应检测路径报告。它们观察的对象不同，应当先逐项核对。',
          '在常见的受体组合描述里，可以看到 HR 阳性/HER2 阴性、HR 阳性/HER2 阳性、HR 阴性/HER2 阳性，以及 HR 阴性/HER2 阴性。这些写法帮助团队整理生物标志物信息，但病理报告仍要保留具体检测方法、取材时点和结果详情。'
        ]
      },
      {
        sectionId: 'what-it-does-not-decide',
        heading: '一个组合名称不能决定什么',
        paragraphs: [
          '受体组合可以为内分泌、HER2 相关治疗以及其他治疗的讨论提供线索，却不代表某个人必然适合某一种药，也不能代替病理类型、疾病范围、身体情况和治疗目标。同一种组合的人，安排也可能不同。',
          '报告前后不一致时，先核对是否来自不同标本、不同时点或不同检测方法，不要自己选一份当作“最终答案”。请团队说明当前采用哪份结果、还需要确认什么，会比用组合名称推测个人情况更可靠。'
        ]
      }
    ],
    questionsForCareTeam: [
      '这三项结果分别来自哪份标本，当前如何组合描述？',
      '这个组合在当前治疗沟通中提供了哪些线索？',
      '除了受体组合，还有哪些信息要一起看？'
    ],
    sourceRefs: ['nhc-breast-cancer-2022', 'nci-biomarker-tests'],
    readingMinutes: 6,
    illustrationAlt: '四条受体结果路径通向一本沟通笔记',
    illustrationCaption: '组合名称是沟通起点，不是个人结论。'
  }),
  reviewedArticle({
    articleId: 'er-pr-positive-basics',
    title: 'ER、PR 阳性与内分泌治疗有什么关系？',
    description: '理解激素受体检测回答什么，以及它为什么会进入内分泌治疗讨论。',
    oneMinuteSummary: [
      'ER、PR 检测看的是肿瘤组织中的受体，不是血液激素高低。',
      '受体阳性使内分泌治疗成为可讨论的方向，不等于已选定具体方案。',
      '其他病理信息、疾病范围、绝经状态和个人情况仍需一起讨论。'
    ],
    sections: [
      {
        sectionId: 'receptor-meaning',
        heading: 'ER、PR 检测结果在说什么',
        paragraphs: [
          'ER 是雌激素受体，PR 是孕激素受体。病理科在肿瘤组织上检查这些受体，用来描述肿瘤细胞是否可能利用相关激素信号。因此，“ER 阳性”不是在说体内雌激素过高，也不是单独的血液检查结论。',
          '不同报告会写出阳性细胞比例、强度或实验室采用的判定方式。阅读时要同时核对标本来源和完整病理诊断。ER、PR 可以一起阳性，也可能只有其中一项符合阳性标准，具体怎样称呼应请医生结合报告解释。'
        ]
      },
      {
        sectionId: 'treatment-conversation',
        heading: '与内分泌治疗的关系要怎样问',
        paragraphs: [
          '内分泌治疗通过影响激素产生或受体信号来减少相关刺激。激素受体阳性会让这类治疗进入讨论，但具体药物、时间和与其他治疗的顺序，仍要结合绝经状态、疾病范围、既往治疗和身体情况。',
          '受体结果不能单独保证某种治疗的反应，也不能据此排除手术、放疗、化疗或其他全身治疗的讨论。更实用的问法是：这项检测在当前计划里承担什么作用，还有哪些信息需要一起考虑。'
        ]
      }
    ],
    questionsForCareTeam: [
      '我的 ER、PR 结果是怎样检测和判读的？',
      '激素受体结果在当前计划里提供了哪些治疗线索？',
      '除了受体结果，还有哪些信息会影响讨论？'
    ],
    sourceRefs: ['nci-biomarker-tests', 'nci-hormone-therapy'],
    readingMinutes: 6,
    illustrationAlt: 'ER 和 PR 受体符号旁放着一张医患沟通卡',
    illustrationCaption: '受体结果开启一段治疗沟通，不是单项决定。'
  }),
  reviewedArticle({
    articleId: 'her2-ihc-ish-results',
    title: 'HER2 的 IHC、ISH/FISH 结果怎样理解？',
    description: '先分清蛋白表达与基因状态的检测路径，再核对报告是否需要补充确认。',
    oneMinuteSummary: [
      'IHC 主要观察 HER2 蛋白表达，ISH 主要观察相关基因信号。',
      'FISH 是 ISH 的一种方法，两类结果应按病理实验室的完整报告衔接。',
      '不要只看一个加号就自己判断治疗，存疑时应询问是否需要确认检测。'
    ],
    sections: [
      {
        sectionId: 'testing-path',
        heading: 'IHC 和 ISH/FISH 在检测路径里怎样衔接',
        paragraphs: [
          'HER2 是与细胞生长相关的蛋白。免疫组化（IHC）主要看肿瘤组织中 HER2 蛋白的表达情况；原位杂交（ISH）主要看 HER2 相关基因信号，FISH 属于 ISH 的一种技术。它们并非两份互不相干的结论，而是可能按规范前后衔接的检测。',
          '报告里可能同时出现评分、阳性或阴性判读、是否完成补充检测等信息。当 IHC 结果处于需进一步澄清的情形时，病理团队可能根据规范与标本情况讨论 ISH 等确认方式。用户需要核对的是“当前检测路径是否完整”，不是自己用网络阈值重新判读。'
        ]
      },
      {
        sectionId: 'questions-to-confirm',
        heading: '拿着报告适合确认哪些问题',
        paragraphs: [
          '先看标本来自穿刺还是手术，再看采用了 IHC、ISH 中的哪些方法，以及报告是否已给出综合判读。如果不同时点或不同标本的 HER2 结果不一致，可请病理和临床团队解释哪份信息用于当前讨论。',
          '检测结果会帮助团队讨论 HER2 相关治疗，但它不能单独决定具体药物、联合方式或治疗时序。疾病范围、其他受体结果、既往治疗和身体情况都要一起看。如果报告只有一个评分而缺少后续说明，把它带给团队确认会比自行得出方案更安全。'
        ]
      }
    ],
    questionsForCareTeam: [
      '这份 HER2 报告使用了哪种检测，综合判读是什么？',
      '当前结果是否还需要补充检测、复核或对照另一份标本？',
      '这项结果在整体治疗讨论中扮演什么角色？'
    ],
    sourceRefs: ['nhc-breast-cancer-2022', 'nci-biomarker-tests'],
    readingMinutes: 7,
    illustrationAlt: 'IHC 和 ISH 两张报告卡通过确认箭头相连',
    illustrationCaption: '先看检测路径是否完整，再进入治疗沟通。'
  }),
  reviewedArticle({
    articleId: 'triple-negative-common-questions',
    title: '三阴性乳腺癌常见问题',
    description: '“三阴”是三项受体结果的组合描述，不等于没有治疗可谈。',
    oneMinuteSummary: [
      '三阴性指 ER、PR 和 HER2 都不符合相应阳性标准。',
      '它不代表“三种药都无效”，手术、放疗和多类全身治疗仍可能进入讨论。',
      'BRCA 等遗传相关问题是否需要深入了解，要结合个人与家族背景沟通。'
    ],
    sections: [
      {
        sectionId: 'what-triple-negative-means',
        heading: '“三阴性”这个名称到底指什么',
        paragraphs: [
          '三阴性乳腺癌是一个基于生物标志物的描述：肿瘤组织中 ER、PR 和 HER2 都不符合实验室采用的相应阳性标准。它不是通过症状、疼痛或影像外观判断的，也不能由某一项检查的简写自行推出。',
          '“三阴”并不是“没有任何治疗选择”的同义词。它只说明内分泌受体与 HER2 这两类特定线索的检测组合。病理类型、疾病范围、治疗时点和其他检测仍会影响后续讨论，不宜用三个“阴性”推测个人结局。'
        ]
      },
      {
        sectionId: 'available-conversations',
        heading: '还有哪些治疗与遗传问题可以讨论',
        paragraphs: [
          '三阴性乳腺癌的治疗会围绕疾病阶段和当前目标安排。化疗是重要的全身治疗类别，手术、放疗以及部分情形下的免疫或其他药物也可能被讨论。这些是“可以向团队问的类别”，不是由科普内容替个人挑选的方案。',
          'BRCA1、BRCA2 等遗传相关信息有时会进入沟通，但并非看到“三阴”就能直接得出遗传结论。年龄、家族肿瘤史、既往结果和检测可能带来的影响，都需要在检测前后解释。如果对家人或生育有顾虑，可主动询问是否需要遗传咨询。'
        ]
      }
    ],
    questionsForCareTeam: [
      '我的三项受体结果是否已完整核对？',
      '在当前疾病阶段，团队正在讨论哪些治疗类别和目标？',
      '我的个人与家族背景是否值得进一步讨论遗传咨询？'
    ],
    sourceRefs: ['nci-triple-negative', 'nci-triple-negative-treatment', 'nci-brca'],
    readingMinutes: 7,
    illustrationAlt: '三个受体符号通向多条治疗沟通路径',
    illustrationCaption: '三阴性是受体组合的名称，不是“没有路”。'
  })
])

module.exports = { SUBTYPE_ARTICLES }
