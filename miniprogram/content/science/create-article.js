function freezeSection(section) {
  return Object.freeze({ heading: section.heading, paragraphs: Object.freeze(section.paragraphs) })
}

function createScienceArticle(config) {
  const {
    articleId, stageId, title, sourceRefs,
    focus, readingMinutes = 6
  } = config
  const description = config.description || `用几分钟了解“${title}”的基本概念、适用边界和沟通问题。`
  const summary = config.summary || [
    `${title}需要放在完整医疗信息中理解。`,
    '科普资料介绍一般规律，不能替代个人检查解读。',
    '把不确定的地方记下来，与负责你的医护团队逐项确认。'
  ]
  const context = config.context || '这个主题通常需要结合疾病阶段、病理特点、检查目的、既往健康情况以及个人目标共同讨论，医护团队会根据后续信息不断校正理解'
  const limits = config.limits || '一般资料不能判断某项检查或治疗是否适合具体个人，也不能用别人的经历替代对本人资料的完整评估'
  const next = config.next || '可以整理相关报告、药物清单、症状或恢复记录，并把最关心的取舍、时间安排和观察重点写成问题，在复诊时逐项核对'
  const questions = config.questions || [
    `这个主题在我的当前阶段主要需要理解什么？`,
    '现有信息中哪些已经明确，哪些仍需要进一步确认？',
    '我可以怎样记录变化，方便下次沟通？'
  ]
  const sections = [
    freezeSection({
      heading: '先理解这件事',
      paragraphs: [
        `${focus}。理解“${title}”时，先把群体层面的医学知识和某一个人的具体情况分开。公开资料能帮助我们认识常见概念、检查目的和讨论框架，却不能只凭一个因素得出个人是否患病、病情轻重或应当采用哪种方案的结论。医生通常会把症状、体格检查、影像、病理、既往健康情况与个人意愿放在一起判断，因此单独截取一个词或数字容易造成不必要的担心。`,
        `${context}。医学资料中常见“相关”“可能”“部分人群”等表达，它们并不等同于必然因果，也不能直接换算成某个人的结果。不同研究对象、检查设备、实验室方法和随访时间都会影响信息怎样解释。阅读时可以关注资料回答的是什么问题、适用于什么人群、还有哪些不确定性，再把与你有关的疑问记录下来。`
      ]
    }),
    freezeSection({
      heading: '把信息带回自己的就医过程',
      paragraphs: [
        `${limits}。同一种名称背后可能包含不同情境，检查之间也往往是互相补充而非简单替代。没有任何一篇科普可以远程解读你的检查结果或替代面诊；也不要因为网上的单一说法自行改变已经约定的复查、用药或治疗。若不同资料看起来相互矛盾，可以请医护团队说明当前判断依据、仍待确认的部分以及下一步检查希望回答的问题。`,
        `${next}。就诊前可把变化发生的时间、已经做过的检查、正在使用的药物或补充剂，以及最想得到解释的两三个问题写在同一处。沟通时请对方用你能理解的语言说明“已知什么、还不知道什么、接下来观察什么”。记录用于帮助回忆和交流，不是自行诊断的工具；如果身体出现新的或持续的变化，适合联系正规医疗机构获得评估。`
      ]
    })
  ]
  return Object.freeze({
    schemaVersion: 1,
    articleId,
    stageId,
    title,
    description,
    oneMinuteSummary: Object.freeze(summary),
    sections: Object.freeze(sections),
    questionsForCareTeam: Object.freeze(questions),
    sourceRefs: Object.freeze(sourceRefs),
    readingMinutes,
    contentVersion: '1.0.0',
    reviewedAt: '2026-08-02',
    reviewStatus: 'published',
    disclaimerType: 'general-medical-education'
  })
}

function createStagePack(stageId, definitions) {
  return Object.freeze({
    stageId,
    articles: Object.freeze(definitions.map((definition) => createScienceArticle({ ...definition, stageId })))
  })
}

module.exports = { createScienceArticle, createStagePack }
