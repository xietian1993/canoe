function encouragement(id, feelingIds, text) {
  return Object.freeze({ id, feelingIds: Object.freeze(feelingIds), text })
}

const PET_NEGATIVE_ENCOURAGEMENTS = Object.freeze([
  encouragement('negative-tender-1', ['afraid', 'sad'], '我在这里，陪你慢慢来。'),
  encouragement('negative-tender-2', ['afraid', 'sad'], '这份感受还在也没关系，我陪你待一会儿。'),
  encouragement('negative-tender-3', ['afraid', 'sad'], '不用马上变开心，我想轻轻回应你一下。'),
  encouragement('negative-tender-4', ['afraid', 'sad'], '现在先照顾好这一小会儿就可以。'),
  encouragement('negative-quiet-1', ['tired', 'quiet'], '我们把这一刻放慢一点，我陪你安静待着。'),
  encouragement('negative-quiet-2', ['tired', 'quiet'], '不用多做什么，我在旁边陪着。'),
  encouragement('negative-quiet-3', ['tired', 'quiet'], '想停一停也可以，我们慢慢呼吸。'),
  encouragement('negative-quiet-4', ['tired', 'quiet'], '这一会儿不赶路，我陪你歇一歇。')
])

module.exports = { PET_NEGATIVE_ENCOURAGEMENTS }
