const {
  GLOBAL_SPEECH_OVERRIDES,
  ARTICLE_SPEECH_OVERRIDES
} = require('../content/science/science-speech-overrides')

const MAX_SEGMENT_CHARACTERS = 50
const PUNCTUATION_ONLY = /^[\s，。！？；、：,.!?;:\-—（）()“”'"《》【】]+$/u

function applySpeechOverrides(text, articleId = '') {
  let spoken = typeof text === 'string' ? text : ''
  const articleOverrides = ARTICLE_SPEECH_OVERRIDES[articleId] || []
  for (const override of [...GLOBAL_SPEECH_OVERRIDES, ...articleOverrides]) {
    spoken = spoken.replace(override.pattern, override.spoken)
  }
  return spoken
}

function normalizeSpeechText(value) {
  return typeof value === 'string' ? value.replace(/https?:\/\/\S+/giu, '').replace(/\s+/gu, ' ').trim() : ''
}

function takeSemanticChunks(text, separatorPattern) {
  const chunks = []
  let cursor = 0
  for (const match of text.matchAll(separatorPattern)) {
    const end = match.index + match[0].length
    chunks.push(text.slice(cursor, end))
    cursor = end
  }
  if (cursor < text.length) chunks.push(text.slice(cursor))
  return chunks.filter(Boolean)
}

function splitHardLimit(text, maxCharacters) {
  const characters = Array.from(text)
  const chunks = []
  for (let index = 0; index < characters.length; index += maxCharacters) {
    chunks.push(characters.slice(index, index + maxCharacters).join(''))
  }
  return chunks
}

function splitSpeechText(value, options = {}) {
  const maxCharacters = options.maxCharacters || MAX_SEGMENT_CHARACTERS
  const normalized = normalizeSpeechText(value)
  if (!normalized || PUNCTUATION_ONLY.test(normalized)) return []
  const primary = takeSemanticChunks(normalized, /[。！？；]+/gu)
  const result = []
  for (const sentence of primary) {
    if (Array.from(sentence).length <= maxCharacters) {
      result.push(sentence.trim())
      continue
    }
    const secondary = takeSemanticChunks(sentence, /[，、：]+/gu)
    for (const clause of secondary) {
      const trimmed = clause.trim()
      if (!trimmed || PUNCTUATION_ONLY.test(trimmed)) continue
      if (Array.from(trimmed).length <= maxCharacters) result.push(trimmed)
      else result.push(...splitHardLimit(trimmed, maxCharacters))
    }
  }
  return result.map((item) => item.trim()).filter((item) => item && !PUNCTUATION_ONLY.test(item))
}

function stableTextHash(value) {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

function collectArticleSpeechBlocks(article, disclaimer) {
  const blocks = [
    { kind: 'title', text: article.title },
    { kind: 'description', text: article.description }
  ]
  for (const text of article.oneMinuteSummary || []) blocks.push({ kind: 'summary', text })
  for (const section of article.sections || []) {
    blocks.push({ kind: 'heading', text: section.heading })
    for (const text of section.paragraphs || []) blocks.push({ kind: 'paragraph', text })
  }
  if ((article.questionsForCareTeam || []).length) blocks.push({ kind: 'heading', text: '可以向医护团队询问什么' })
  for (const text of article.questionsForCareTeam || []) blocks.push({ kind: 'question', text })
  if (disclaimer) blocks.push({ kind: 'disclaimer', text: disclaimer })
  return blocks
}

function buildScienceReadingPlan(article, options = {}) {
  const articleId = article && typeof article.articleId === 'string' ? article.articleId : ''
  if (!article || article.reviewStatus !== 'published') return { articleId, segments: [] }
  const segments = []
  for (const block of collectArticleSpeechBlocks(article, options.disclaimer)) {
    const spoken = applySpeechOverrides(block.text, articleId)
    for (const text of splitSpeechText(spoken)) {
      const index = segments.length
      segments.push(Object.freeze({
        segmentId: `speech_${articleId}_${index}_${stableTextHash(`${block.kind}:${text}`)}`,
        text,
        kind: block.kind
      }))
    }
  }
  return Object.freeze({ articleId, segments: Object.freeze(segments) })
}

module.exports = {
  MAX_SEGMENT_CHARACTERS,
  applySpeechOverrides,
  buildScienceReadingPlan,
  splitSpeechText,
  stableTextHash
}
