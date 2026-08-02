function freezeSection(section) {
  return Object.freeze({ heading: section.heading, paragraphs: Object.freeze(section.paragraphs) })
}

function createScienceArticle(config) {
  const {
    articleId, stageId, title, description, summary, sourceRefs,
    focus, context, limits, next, questions, readingMinutes = 6
  } = config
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
