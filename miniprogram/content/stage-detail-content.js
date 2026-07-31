const { STAGES } = require('../domain/stages')

const CONTENT = Object.freeze({
  'check-waiting': {
    explanation: '等待里有很多不确定。这里把能准备的事项和想说的话放在一起，陪你慢慢整理。',
    concerns: ['把问题写下来', '给等待留一点空白', '找一位可信任的人陪伴'],
    demos: [
      { title: '整理提醒的呈现示例', body: '原型会在这里展示如何把自己想问的事，留成一张可回看的小卡片。' },
      { title: '陪伴入口的呈现示例', body: '原型会在这里说明怎样把当下的心情，安静地留给自己。' }
    ]
  },
  'diagnosis-understanding': {
    explanation: '信息一下子很多时，可以只先理解眼前最需要的一部分，其余的留到准备好再看。',
    concerns: ['按自己的节奏了解', '记录想确认的词语', '安排一个喘息时刻'],
    demos: [
      { title: '问题清单的呈现示例', body: '原型会在这里展示把零散疑问归拢成自己的清单的方式。' },
      { title: '心情停靠的呈现示例', body: '原型会在这里说明如何保存一段只给自己看的感受。' }
    ]
  },
  'treatment-planning': {
    explanation: '面对安排时，不必一次弄清所有事。把需要沟通的事项逐条写下，也是一种照顾自己。',
    concerns: ['准备沟通事项', '确认日程与陪同', '给自己留出缓冲'],
    demos: [
      { title: '事项整理的呈现示例', body: '原型会在这里展示如何把时间、陪同和问题分开记下。' },
      { title: '小步记录的呈现示例', body: '原型会在这里说明怎样记录今天完成的一件小事。' }
    ]
  },
  'preoperative-treatment': {
    explanation: '这是可跳过的支路。是否经过这里因人而异，你可以按自己的实际情况标记旅程。',
    concerns: ['确认自己的阶段标记', '安排日常支持', '留意心情变化'],
    demos: [
      { title: '支路说明的呈现示例', body: '原型会在这里展示可选择支路在旅程中如何被清楚标注。' },
      { title: '生活安排的呈现示例', body: '原型会在这里说明怎样记录需要别人协助的一件日常小事。' }
    ]
  },
  'surgery-recovery': {
    explanation: '恢复有自己的速度。把注意力放回休息、日常安排和可以获得的支持上，就已经足够。',
    concerns: ['给休息留时间', '安排日常协助', '记录想沟通的事'],
    demos: [
      { title: '日常支持的呈现示例', body: '原型会在这里展示如何记录今天需要的一点帮助。' },
      { title: '恢复心情的呈现示例', body: '原型会在这里说明怎样留下一个不必解释的心情标签。' }
    ]
  },
  'radio-chemo-adjuvant': {
    explanation: '这段日子里的感受会有起伏。把生活的节奏放慢一点，允许自己在需要时寻求支持。',
    concerns: ['安排好当天节奏', '准备陪伴与交通', '给疲惫留一点空间'],
    demos: [
      { title: '当天安排的呈现示例', body: '原型会在这里展示如何把出门、休息和陪伴分成简单提醒。' },
      { title: '情绪记录的呈现示例', body: '原型会在这里说明怎样为当天留下一句自己的话。' }
    ]
  },
  'long-term-recovery': {
    explanation: '长期恢复不是比赛。可以从重新建立属于自己的日常开始，把每一次小小的稳定都算作向前。',
    concerns: ['慢慢找回日常', '保留自己的节奏', '记录值得庆祝的小事'],
    demos: [
      { title: '日常回归的呈现示例', body: '原型会在这里展示把一件想做的小事记下来的方式。' },
      { title: '自我鼓励的呈现示例', body: '原型会在这里说明怎样留下一句给未来自己的话。' }
    ]
  },
  'follow-up-life': {
    explanation: '生活会继续展开。用自己舒服的方式安排随访和日常，让关照自己成为长期的习惯。',
    concerns: ['整理日程提醒', '保持生活节奏', '保留支持联系'],
    demos: [
      { title: '日程留白的呈现示例', body: '原型会在这里展示怎样把重要日期留在自己的清单里。' },
      { title: '生活感受的呈现示例', body: '原型会在这里说明如何记录一个让自己安心的瞬间。' }
    ]
  }
})

function getStageDetailContent(stageId) {
  if (!STAGES.some((stage) => stage.id === stageId)) return null
  return CONTENT[stageId] || null
}

module.exports = { getStageDetailContent }
