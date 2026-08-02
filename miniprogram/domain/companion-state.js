const SUPPORTED_FEELINGS = Object.freeze([
  Object.freeze({
    id: 'afraid',
    label: '害怕',
    pose: 'afraid',
    motionProfile: 'grounding',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果愿意，把注意力放回脚下接触地面的感觉；先陪自己慢慢呼吸。',
    guidanceTitle: '先把这一分钟放慢一点',
    guidanceCopy: '试着让双脚稳稳落地，看看身边三样熟悉的东西。现在不用想很远，只陪自己把这一分钟慢慢走完。',
    supportTitle: '想马上多一份陪伴时',
    supportCopy: '如果这一刻让你觉得难以独自承受，请先去到有人的、让你安心的地方，邀请一位信任的人陪在身边。你也可以联系正在照护你的医护人员、当地急救服务或就近医疗机构；12356 全国统一心理援助热线也愿意倾听。你不必一个人撑着，先让自己被好好陪伴。',
    supportTone: 'tender',
    journeyCopy: '我在这儿，慢慢来'
  }),
  Object.freeze({
    id: 'sad',
    label: '难过',
    pose: 'sad',
    motionProfile: 'grounding',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果舒服，可以抱住靠枕或喝一口温水，再陪自己慢慢呼吸。',
    guidanceTitle: '让难过有一个柔软的位置',
    guidanceCopy: '如果舒服，可以抱住靠枕、喝一口温水，或只是坐一会儿。难过不需要马上被赶走。',
    supportTitle: '想让熟悉的人靠近一点时',
    supportCopy: '可以给一位信任的人发一句“陪我待一会儿好吗”。也可以联系正在照护你的医护人员或 12356 全国统一心理援助热线，让这一刻多一双耳朵认真听你说。',
    supportTone: 'tender',
    journeyCopy: '难过也有人陪'
  }),
  Object.freeze({
    id: 'tired',
    label: '疲惫',
    pose: 'tired',
    motionProfile: 'resting',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果愿意，允许自己先停一停，不必急着完成什么。',
    guidanceTitle: '先把今天调成慢一点',
    guidanceCopy: '试着放松肩膀，喝几口水，把下一件事缩小成一个最轻的动作。休息也是在照顾自己。',
    supportTitle: '想让今天轻一点时',
    supportCopy: '可以请身边的人帮你分担一件小事，或把不着急的安排往后放。若身体的不适让你担心，也可以联系正在照护你的医护人员。',
    supportTone: 'rest',
    journeyCopy: '累了就先歇一歇'
  }),
  Object.freeze({
    id: 'quiet',
    label: '只想安静一下',
    pose: 'quiet',
    motionProfile: 'resting',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果舒服，我们可以先不说话，只安静待一会儿。',
    guidanceTitle: '如果舒服，就安静待一会儿',
    guidanceCopy: '不需要回复，也不用马上做任何决定。此刻先让身体有一个可以停靠的地方。',
    supportTitle: '想让安静更有依靠时',
    supportCopy: '可以把手机调成安静模式，找一个舒服的位置，也可以告诉信任的人：“我想安静一会儿，请陪在附近。”',
    supportTone: 'rest',
    journeyCopy: '安静陪你一会儿'
  }),
  Object.freeze({
    id: 'calm',
    label: '平静',
    pose: 'calm',
    motionProfile: 'steady',
    includesDiagnosis: false,
    copy: '我在这里陪你。如果愿意，就让这份平静多停留一会儿，慢慢感受此刻。',
    guidanceTitle: '把这份平静轻轻留住',
    guidanceCopy: '留意此刻舒服的呼吸、光线或声音。不用刻意延长，只要知道这份平静曾经来过。',
    supportTitle: '想给未来的自己留个记号',
    supportCopy: '可以记下一句“这一刻我很平静”，或做一次轻松的小打卡。以后需要时，再回来看看今天的自己。',
    supportTone: 'steady',
    journeyCopy: '一起留住这份平静'
  }),
  Object.freeze({
    id: 'reassured',
    label: '安心',
    pose: 'reassured',
    motionProfile: 'steady',
    includesDiagnosis: false,
    copy: '我在这里陪你。听见你有一点安心，真好。如果舒服，就让这份踏实陪你走一小段。',
    guidanceTitle: '让安心在身体里多待一会儿',
    guidanceCopy: '如果愿意，轻轻放松肩膀，感受背后被椅子托住。你不需要抓紧什么，只陪这份踏实待一会儿。',
    supportTitle: '想把这份安心分享出去时',
    supportCopy: '可以告诉一位信任的人：“我现在感觉安心一些了。”不必展开解释，一句简单的分享也值得被珍惜。',
    supportTone: 'steady',
    journeyCopy: '安心地慢慢走'
  }),
  Object.freeze({
    id: 'stronger',
    label: '有一点力量',
    pose: 'stronger',
    motionProfile: 'uplifted',
    includesDiagnosis: false,
    copy: '我在这里陪你。这份小小的力量很珍贵。如果愿意，我们一起稳稳向前。',
    guidanceTitle: '跟着这点力量走一小步',
    guidanceCopy: '选一件很小、很确定的事，比如喝水、走到窗边，或整理一句想问医护人员的话。做到一点点就很好。',
    supportTitle: '想把力量变成一个小行动',
    supportCopy: '可以为今天选一个轻轻的目标，并给完成后的自己一句肯定。走得慢，也一样是在向前。',
    supportTone: 'steady',
    journeyCopy: '带着小小力量向前'
  }),
  Object.freeze({
    id: 'okay',
    label: '今天还不错',
    pose: 'okay',
    motionProfile: 'uplifted',
    includesDiagnosis: false,
    copy: '我在这里陪你。听见你今天还不错，我也替你轻轻开心。如果愿意，把这一刻好好收下。',
    guidanceTitle: '允许今天就是还不错',
    guidanceCopy: '不必担心好心情会不会持续。先看看此刻什么让你舒服，把这一小段轻松收进今天。',
    supportTitle: '想把这份轻松保存下来',
    supportCopy: '可以拍一张喜欢的光影、记下一句话，或完成一次健康打卡。以后回看时，会知道自己也有过这样的时刻。',
    supportTone: 'steady',
    journeyCopy: '把今天的好收下'
  })
])

function selectFeeling(feelingId) {
  const feeling = SUPPORTED_FEELINGS.find((item) => item.id === feelingId)
  if (!feeling) {
    return { ok: false, error: { code: 'INVALID_FEELING', message: '请选择一种现在的感受。' } }
  }
  return {
    ok: true,
    data: Object.assign({}, feeling, {
      assetPath: `/assets/companion/companion-${feeling.pose}.png`
    })
  }
}

module.exports = { SUPPORTED_FEELINGS, selectFeeling }
