function keyedFragments(scope, prefixes, endings) {
  const fragments = []
  for (const [contextId, prefix] of Object.entries(prefixes)) {
    endings.forEach((ending, index) => {
      fragments.push(Object.freeze({
        id: `${scope}-${contextId}-${index + 1}`,
        scope,
        contextId,
        text: `${prefix}${ending}`
      }))
    })
  }
  return fragments
}

const intentFragments = keyedFragments('intent', {
  'today-plan': '看今天的安排时，',
  'record-event': '记下刚刚发生的事时，',
  'share-feeling': '说说现在的感受时，',
  quiet: '只想安静一会儿时，'
}, [
  '可以先选一件最近的小事。',
  '不用一次想完，慢慢来。',
  '把步子放小一点也很好。',
  '先照顾眼前这一分钟就好。',
  '我会陪你把这一步放稳。',
  '你可以按自己舒服的速度来。',
  '现在不需要给所有事找答案。'
])

const stageFragments = keyedFragments('stage', {
  'check-waiting': '在检查与等待这段时间，',
  'diagnosis-understanding': '在确诊与了解这段时间，',
  'treatment-planning': '在制定治疗方案这段时间，',
  'preoperative-treatment': '在术前治疗这段时间，',
  'surgery-recovery': '在手术与恢复这段时间，',
  'radio-chemo-adjuvant': '在放化疗与辅助治疗这段时间，',
  'long-term-recovery': '在长期恢复这段时间，',
  'follow-up-life': '在随访生活这段时间，'
}, [
  '把想了解的问题留下来就好。',
  '可以只关注今天能确认的事。',
  '给自己留一点消化信息的时间。',
  '累的时候，先停一停也可以。',
  '整理已有资料就是一个小进展。',
  '记住一件对自己有帮助的小事。',
  '每个人都可以有自己的节奏。'
])

const eventFragments = keyedFragments('event', {
  medication: '记下一次用药后，',
  examination: '记下一次检查后，',
  treatment: '记下一次治疗后，',
  surgery: '记下一次手术相关经历后，',
  emotion: '记下一次心情后，'
}, [
  '这份记录已经安稳地收好了。',
  '今天的这一页已经被留下。',
  '不用再反复回想才算完整。',
  '之后需要时，可以回来看看。',
  '先让这件事安静地待在记录里。',
  '你已经为未来的自己留了线索。',
  '可以把注意力放回现在了。'
])

const taskFragments = keyedFragments('task', {
  overdue: '有项安排过了原定时间，',
  today: '今天有一项安排，',
  future: '接下来有一项安排，'
}, [
  '可以先确认时间和地点。',
  '可以把已有的资料放在一起。',
  '有疑问时，先记下想问的话。',
  '现在只需要准备最近的一步。',
  '暂时不方便时，可以先收起这条提醒。',
  '先看看自己需要带什么就好。',
  '准备好后，其他的可以先放一放。'
])

const feelingFragments = keyedFragments('feeling', {
  afraid: '害怕的时候，',
  sad: '难过的时候，',
  tired: '疲惫的时候，',
  quiet: '想安静的时候，',
  calm: '感到平静的时候，',
  reassured: '感到安心的时候，',
  stronger: '有一点力量的时候，',
  okay: '今天还不错的时候，'
}, [
  '我在这里陪你待一会儿。',
  '不用急着改变这份感受。',
  '可以让呼吸和肩膀慢一点。',
  '你可以选择说一点，也可以不说。'
])

const timeFragments = keyedFragments('time', {
  morning: '早上的光慢慢亮起来时，',
  evening: '晚上慢慢安静下来时，'
}, [
  '先给自己一点缓冲的时间。',
  '做一件让身体舒服的小事。',
  '今天的节奏可以由你自己来定。',
  '我会安静地陪你看看当下。'
])

const genericTexts = Object.freeze([
  '我在这里，我们可以慢慢来。',
  '现在只看眼前这一小步就好。',
  '今天的节奏不需要和别人一样。',
  '累了就停一停，等舒服些再说。',
  '不确定的事，可以先记下来。',
  '此刻不用把每件事都想清楚。',
  '给自己留一点安静的空白也很好。',
  '有需要时，可以请信任的人陪一会儿。',
  '只要对当下有帮助，小事也值得做。',
  '先把需要确认的事情记下来，再看下一步。',
  '把肩膀放松一点，给呼吸留点位置。',
  '你可以自己决定现在要不要继续。',
  '已经做好的部分，可以让它先待在那里。',
  '今天可以只安排一件对自己重要的事。',
  '想说时我会听，想安静时我也在。',
  '把需要询问的事留给专业医疗团队确认。',
  '我们不赶时间，先把这一会儿放稳。',
  '很多事可以分开处理，不用挤在现在。',
  '当下的感受值得被看见，却不必被评分。',
  '你已经来到这里，先陪自己待一会儿。'
])

const genericFragments = genericTexts.map((text, index) => Object.freeze({
  id: `generic-${index + 1}`,
  scope: 'generic',
  contextId: null,
  text
}))

const PET_REPLY_FRAGMENTS = Object.freeze([
  ...intentFragments,
  ...stageFragments,
  ...eventFragments,
  ...taskFragments,
  ...feelingFragments,
  ...timeFragments,
  ...genericFragments
])

module.exports = { PET_REPLY_FRAGMENTS }
