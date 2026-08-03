const { COMMON_SPEECH_OVERRIDES } = require('../content/science/science-speech-overrides')

const MAX_SPEECH_LENGTH = 50
const CONCISE_DISCLAIMER = '内容用于健康科普，不能替代医生结合个人情况作出的判断和建议。'

function stableTextHash(value) {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

function applySpeechOverrides(text) {
  let result = String(text || '')
  for (const [source, spoken] of Object.entries(COMMON_SPEECH_OVERRIDES).sort((a, b) => b[0].length - a[0].length)) {
    result = result.split(source).join(spoken)
  }
  return result
}

function splitAtBoundary(text, limit, pattern) {
  const pieces = []
  let remaining = text
  while (Array.from(remaining).length > limit) {
    const chars = Array.from(remaining)
    const window = chars.slice(0, limit).join('')
    let cut = -1
    for (let index = window.length - 1; index >= 0; index -= 1) {
      if (pattern.test(window[index])) { cut = index + 1; break }
    }
    if (cut <= 0) cut = chars.slice(0, limit).join('').length
    pieces.push(remaining.slice(0, cut).trim())
    remaining = remaining.slice(cut).trim()
  }
  if (remaining) pieces.push(remaining)
  return pieces
}

function splitSpeechText(value, limit = MAX_SPEECH_LENGTH) {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (!text || !/[\p{L}\p{N}]/u.test(text)) return []
  if (Array.from(text).length <= limit) return [text]
  let pieces = splitAtBoundary(text, limit, /[。！？；]/)
  pieces = pieces.flatMap((piece) => Array.from(piece).length <= limit ? [piece] : splitAtBoundary(piece, limit, /[，、：]/))
  return pieces.filter((piece) => piece && /[\p{L}\p{N}]/u.test(piece))
}

function buildScienceReadingPlan(article) {
  if (!article || typeof article.articleId !== 'string') return { articleId: '', segments: [] }
  const source = [
    ['title', article.title],
    ['description', article.description],
    ...(Array.isArray(article.oneMinuteSummary) ? article.oneMinuteSummary.map((text) => ['summary', text]) : []),
    ...(Array.isArray(article.sections) ? article.sections.flatMap((section) => [
      ['heading', section.heading],
      ...(Array.isArray(section.paragraphs) ? section.paragraphs.map((text) => ['paragraph', text]) : [])
    ]) : []),
    ...(Array.isArray(article.questionsForCareTeam) ? article.questionsForCareTeam.map((text) => ['question', text]) : []),
    ['disclaimer', CONCISE_DISCLAIMER]
  ]
  const segments = []
  for (const [kind, value] of source) {
    for (const text of splitSpeechText(applySpeechOverrides(value))) {
      const index = segments.length
      segments.push({ segmentId: `speech_${article.articleId}_${index}_${stableTextHash(text)}`, text, kind })
    }
  }
  return { articleId: article.articleId, segments }
}

module.exports = { MAX_SPEECH_LENGTH, applySpeechOverrides, buildScienceReadingPlan, splitSpeechText, stableTextHash }
