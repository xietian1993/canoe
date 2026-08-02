const GLOBAL_SPEECH_OVERRIDES = Object.freeze([
  Object.freeze({ pattern: /BRCA1\/2/gi, spoken: 'B R C A 一斜杠二' }),
  Object.freeze({ pattern: /CDK4\/6/gi, spoken: 'C D K 四斜杠六' }),
  Object.freeze({ pattern: /Ki-67/gi, spoken: 'K i 六十七' }),
  Object.freeze({ pattern: /HER2/gi, spoken: 'H E R 二' }),
  Object.freeze({ pattern: /BRCA1/gi, spoken: 'B R C A 一' }),
  Object.freeze({ pattern: /BRCA2/gi, spoken: 'B R C A 二' }),
  Object.freeze({ pattern: /MRI/gi, spoken: 'M R I' }),
  Object.freeze({ pattern: /CT/gi, spoken: 'C T' }),
  Object.freeze({ pattern: /ER/gi, spoken: 'E R' }),
  Object.freeze({ pattern: /PR/gi, spoken: 'P R' })
])

const ARTICLE_SPEECH_OVERRIDES = Object.freeze({})

module.exports = { GLOBAL_SPEECH_OVERRIDES, ARTICLE_SPEECH_OVERRIDES }
