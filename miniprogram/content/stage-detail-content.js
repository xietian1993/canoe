const { STAGES } = require('../domain/stages')

const CONTENT = Object.freeze({
  'check-waiting': Object.freeze({ explanation: '等待里有很多不确定。这里把能准备的事项和想说的话放在一起，陪你慢慢整理。', concerns: Object.freeze(['把问题写下来', '给等待留一点空白', '找一位可信任的人陪伴']) }),
  'diagnosis-understanding': Object.freeze({ explanation: '信息一下子很多时，可以只先理解眼前最需要的一部分，其余的留到准备好再看。', concerns: Object.freeze(['按自己的节奏了解', '记录想确认的词语', '安排一个喘息时刻']) }),
  'treatment-planning': Object.freeze({ explanation: '面对安排时，不必一次弄清所有事。把需要沟通的事项逐条写下，也是一种照顾自己。', concerns: Object.freeze(['准备沟通事项', '确认日程与陪同', '给自己留出缓冲']) }),
  'preoperative-treatment': Object.freeze({ explanation: '这是可跳过的支路。是否经过这里因人而异，你可以按自己的实际情况标记当前阶段。', concerns: Object.freeze(['确认自己的阶段标记', '安排日常支持', '留意心情变化']) }),
  'surgery-recovery': Object.freeze({ explanation: '恢复有自己的速度。把注意力放回休息、日常安排和可以获得的支持上，就已经足够。', concerns: Object.freeze(['给休息留时间', '安排日常协助', '记录想沟通的事']) }),
  'radio-chemo-adjuvant': Object.freeze({ explanation: '这段日子里的感受会有起伏。把生活的节奏放慢一点，允许自己在需要时寻求支持。', concerns: Object.freeze(['安排好当天节奏', '准备陪伴与交通', '给疲惫留一点空间']) }),
  'long-term-recovery': Object.freeze({ explanation: '长期恢复不是比赛。可以从重新建立属于自己的日常开始，把每一次小小的稳定都算作向前。', concerns: Object.freeze(['慢慢找回日常', '保留自己的节奏', '记录值得庆祝的小事']) }),
  'follow-up-life': Object.freeze({ explanation: '生活会继续展开。用自己舒服的方式安排随访和日常，让关照自己成为长期的习惯。', concerns: Object.freeze(['整理日程提醒', '保持生活节奏', '保留支持联系']) })
})

function getStageDetailContent(stageId) {
  if (!STAGES.some((stage) => stage.id === stageId)) return null
  return CONTENT[stageId] || null
}

module.exports = { getStageDetailContent }
