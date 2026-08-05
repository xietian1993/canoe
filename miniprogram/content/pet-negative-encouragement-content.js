function encouragement(id, feelingIds, text) {
  return Object.freeze({ id, feelingIds: Object.freeze(feelingIds), text })
}

const PET_NEGATIVE_ENCOURAGEMENTS = Object.freeze([
  encouragement('negative-tender-1', ['afraid', 'sad'], '我在这儿呢，先把尾巴放在你身边陪一会儿。'),
  encouragement('negative-tender-2', ['afraid', 'sad'], '这会儿心里有点重也没关系，小屋的灯还亮着。'),
  encouragement('negative-tender-3', ['afraid', 'sad'], '你不用急着把话说完整，我会认真听你停在哪里。'),
  encouragement('negative-tender-4', ['afraid', 'sad'], '我给这份情绪搬了把椅子，让它先在小屋里坐坐。'),
  encouragement('negative-tender-5', ['afraid', 'sad'], '如果想靠近一点，我就把叶芽和耳朵都朝你转过来。'),
  encouragement('negative-tender-6', ['afraid', 'sad'], '今天有点不好受时，我会在这里陪你把这一阵等过去。'),
  encouragement('negative-quiet-1', ['tired', 'quiet'], '你想静一静，我就把小屋切成安静模式陪着。'),
  encouragement('negative-quiet-2', ['tired', 'quiet'], '这会儿不做任何事也可以，我在靠垫边守着。'),
  encouragement('negative-quiet-3', ['tired', 'quiet'], '我把小灯调柔一点，让眼前这块地方舒服些。'),
  encouragement('negative-quiet-4', ['tired', 'quiet'], '累意来了就坐会儿吧，我抱着尾巴陪你不说话。'),
  encouragement('negative-quiet-5', ['tired', 'quiet'], '你可以只看着我眨眨眼，小舟会一直在这边。'),
  encouragement('negative-quiet-6', ['tired', 'quiet'], '现在先把声音放低一点，我陪你留出一小段空白。')
])

module.exports = { PET_NEGATIVE_ENCOURAGEMENTS }
