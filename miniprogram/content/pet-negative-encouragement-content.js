function encouragement(id, feelingIds, text) {
  return Object.freeze({ id, feelingIds: Object.freeze(feelingIds), text })
}

const PET_NEGATIVE_ENCOURAGEMENTS = Object.freeze([
  encouragement('negative-tender-1', ['afraid', 'sad'], '别怕，这条路上，你从来不是一个人。'),
  encouragement('negative-tender-2', ['afraid', 'sad'], '每一个日出，都是生命给你的温柔拥抱。'),
  encouragement('negative-tender-3', ['afraid', 'sad'], '允许自己偶尔脆弱，但别忘了你拥有一整片星空的力量。'),
  encouragement('negative-tender-4', ['afraid', 'sad'], '抱抱自己，你已经做得非常棒了。'),
  encouragement('negative-tender-5', ['afraid', 'sad'], '你的勇敢，值得被岁月温柔以待。'),
  encouragement('negative-tender-6', ['afraid', 'sad'], '勇敢不是不害怕，而是即便害怕，依然选择向前。'),
  encouragement('negative-quiet-1', ['tired', 'quiet'], '慢慢来，最稳健的脚步往往是不急不躁的。'),
  encouragement('negative-quiet-2', ['tired', 'quiet'], '每一个微小的坚持，都在默默为你积聚恢复的力量。'),
  encouragement('negative-quiet-3', ['tired', 'quiet'], '眼前的辛苦不会遮住生命里的光亮。'),
  encouragement('negative-quiet-4', ['tired', 'quiet'], '爱与勇气，永不下线。'),
  encouragement('negative-quiet-5', ['tired', 'quiet'], '携手同行，温暖相伴。'),
  encouragement('negative-quiet-6', ['tired', 'quiet'], '照顾自己，温暖他人。')
])

module.exports = { PET_NEGATIVE_ENCOURAGEMENTS }
