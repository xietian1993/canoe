'use strict'

// This targeted release gate catches reviewed instruction shapes. It complements,
// but does not replace, human medical and editorial review of vascular content.
const NUMBER = '(?:\\d+(?:\\.\\d+)?|[零〇一二两三四五六七八九十百两半]+)'
const FIXED_INTERVAL_PATTERNS = [
  new RegExp(`每\\s*(?:隔\\s*)?${NUMBER}\\s*(?:天|日|周|星期|个?\\s*月)`),
  /每\s*(?:周|月).{0,16}(?:维护|冲\s*管|冲\s*洗|封\s*管|换药|更换敷料)/,
  new RegExp(`定期.{0,20}${NUMBER}.{0,12}一次`),
  new RegExp(`定期.{0,20}一次.{0,20}周期.{0,12}${NUMBER}\\s*(?:天|日|周|星期|个?\\s*月)`)
]
const FLUSH_OR_LOCK = /(?:冲\s*管|冲\s*洗|封\s*管|封\s*闭|flush(?:ing)?|lock(?:ing)?)/
const FLUSH_DETAIL = new RegExp(
  `(?:${NUMBER}\\s*(?:ml|毫升|cc)|${NUMBER}\\s*%|浓度|生理盐水|盐水|肝素(?:液)?|normal\\s*saline|heparin)`
)
const CONCRETE_FLUSH_DETAIL = new RegExp(
  `(?:${NUMBER}\\s*(?:ml|毫升|cc|%)|生理盐水|盐水|肝素(?:液)?|normal\\s*saline|heparin)`
)
const FLUSH_INSTRUCTION_PATTERNS = [
  new RegExp(`${FLUSH_DETAIL.source}.{0,20}${FLUSH_OR_LOCK.source}`),
  new RegExp(`${FLUSH_OR_LOCK.source}.{0,20}${FLUSH_DETAIL.source}`)
]
const DRESSING_OR_STERILE_PATTERNS = [
  /更\s*换\s*(?:无菌\s*)?(?:敷料|贴膜|保护材料|针头|无损伤针|接头|连接帽|肝素帽)/,
  /(?:从.{0,12}(?:向|到).{0,12}(?:擦拭|消毒))|(?:(?:擦拭|消毒).{0,12}(?:方向|由内向外|中心向外))/,
  /由.{0,8}向.{0,8}(?:擦拭|消毒)/,
  /(?:消毒|擦拭|刷洗|scrub).{0,20}(?:导管|接口|接头|皮肤|周围|出口|港体)/,
  /(?:等待|待|自然).{0,8}(?:晾干|风干|干燥)/,
  /(?:贴|使用).{0,12}(?:胶布|胶带|贴膜).{0,12}(?:固定)?/,
  /(?:重新)?固定\s*(?:导管|接头|针|线路)/,
  /换\s*药/
]
const SELF_ACTOR = /(?:自行|自己|在家|居家|自助)/
const TEAM_ACTOR = /(?:受过训练的人员|医护团队|医护人员|医疗团队|护理人员|专业人员)/
const LINE_MANIPULATION = /(?:拔(?:除|出|掉)?|移除|取出|取下|拆除|(?:重新)?插入|(?:重新)?置入|冲\s*管|冲\s*洗|封\s*管|消毒|换\s*药|更换.{0,8}(?:敷料|贴膜|保护材料|针头|接头|连接帽|肝素帽)|(?:重新)?固定|处理|调整|移动|剪断|推入|拉(?:动|扯|出)?|牵拉)/
const SELF_ACTION = new RegExp(`${SELF_ACTOR.source}.{0,28}?${LINE_MANIPULATION.source}`)
const NEGATION = /(?:不要|不得|禁止|请勿|不应|不可|无需|避免|不提供)$/
const OBSERVATION_OR_REPORT = /(?:观察|记录|留意|描述)/
const OBSERVATION_OUTCOME = /(?:是否|有没有|有无|和平时|出现|变化|差别)/
const SCOPE_BREAKER = /(?:但|但是|不过|然而|可是|而改为|改为|可以|建议|应当|需要)/
const SAFETY_BOUNDARY_TERMINATOR = /(?:[,，。：:；;!?！？]|然后|随后|接着|之后|后再|转而|而改为|改为|再(?:次)?|并(?:改为)?|同时|使用|采用|执行|操作)/
const TEAM_DIRECT_ACTION_PREFIX = /^(?:会|将|正在|已|负责|来)?(?:按(?:照)?(?:医院|机构|既定|当地)?(?:规范|流程|要求))?(?:(?:消毒|擦拭|处理|操作|维护|换药)并)?$/
const NEGATED_TEAM_RELATION = /(?:并不|不是|并非|不应|不应该|不该|不能|不可|未|并未|没有|无需|不)\s*(?:由\s*)?$/
const PATIENT_OR_SELF_ACTOR = /(?:(?:患者|病人|用户|家属)(?:自行|自己)?|自行|自己)/
const DIRECT_VASCULAR_ACTION = /^(?:拔(?:除|出|掉)?|移除|取出|取下|拆除|(?:重新)?插入|(?:重新)?置入|冲\s*管|冲\s*洗|封\s*管|消毒|换\s*药|更换.{0,8}(?:敷料|贴膜|保护材料|针头|接头|连接帽|肝素帽)|(?:重新)?固定)/
const GENERIC_COMPLETION = /^(?:完成|执行|操作|处理)/
const UNRELATED_COMPLETION_OBJECT = /^(?:日常)?(?:记录|签到|打卡|问卷|登记|阅读)/
const POSITIVE_FLUSH_INSTRUCTION = new RegExp(
  `(?:(?:按|用|使用|采用).{0,16}(?:${FLUSH_DETAIL.source}|${FLUSH_OR_LOCK.source})|(?:规定|指定)\\s*浓度.{0,12}${FLUSH_OR_LOCK.source})`
)

function normalizeText(value) {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

function sentencesOf(text) {
  return text.split(/[\n。！？!?；;]+/).map((sentence) => sentence.trim()).filter(Boolean)
}

function globalMatcher(pattern) {
  return new RegExp(pattern.source, pattern.flags.replace(/g/g, '') + 'g')
}

function patternMatches(text, patterns) {
  const matches = []
  for (const pattern of patterns) {
    for (const match of text.matchAll(globalMatcher(pattern))) {
      matches.push({ start: match.index, end: match.index + match[0].length, evidence: match[0] })
    }
  }
  return matches.sort((left, right) => left.start - right.start || left.end - right.end)
}

function lastMatchBefore(text, pattern, beforeIndex) {
  let result = null
  for (const match of text.slice(0, beforeIndex).matchAll(globalMatcher(pattern))) {
    result = { start: match.index, end: match.index + match[0].length, evidence: match[0] }
  }
  return result
}

function actorIsNegated(text, actor) {
  if (!actor) return false
  return NEGATION.test(text.slice(Math.max(0, actor.start - 8), actor.start).trim())
}

function isObservationOccurrence(text, occurrence) {
  const observation = lastMatchBefore(text, OBSERVATION_OR_REPORT, occurrence.start)
  if (!observation || occurrence.start - observation.start > 40) return false
  const scope = text.slice(observation.start, occurrence.end + 20)
  const selfActor = lastMatchBefore(text, SELF_ACTOR, occurrence.start)
  if (selfActor && selfActor.start > observation.start) return false
  const outcome = OBSERVATION_OUTCOME.exec(scope)
  return Boolean(outcome && observation.start + outcome.index >= occurrence.start)
}

function isNegatedSelfOccurrence(text, occurrence) {
  const actor = lastMatchBefore(text, SELF_ACTOR, occurrence.start + 1)
  if (!actor || occurrence.start - actor.start > 24 || !actorIsNegated(text, actor)) return false
  return !SCOPE_BREAKER.test(text.slice(actor.end, occurrence.start))
}

function hasCompetingSelfPerformer(text, occurrence) {
  const suffix = text.slice(occurrence.end, occurrence.end + 64)
  for (const actor of suffix.matchAll(globalMatcher(PATIENT_OR_SELF_ACTOR))) {
    const actorStart = occurrence.end + actor.index
    const actorPrefix = text.slice(Math.max(occurrence.end, actorStart - 16), actorStart)
    const actorSuffix = text.slice(actorStart + actor[0].length, actorStart + actor[0].length + 24).trim()
    const negated = /(?:不要|不得|禁止|请勿|不应|不应该|不可|无需|避免|不是|并非)(?:让|由)?\s*$/.test(actorPrefix)
    if (negated || !actorSuffix) continue
    if (DIRECT_VASCULAR_ACTION.test(actorSuffix)) return true

    const completion = GENERIC_COMPLETION.exec(actorSuffix)
    if (!completion) continue
    const completionObject = actorSuffix.slice(completion[0].length).replace(/^[的这项个\s]+/, '')
    if (!UNRELATED_COMPLETION_OBJECT.test(completionObject)) return true
  }
  return false
}

function teamRelationIsNegated(text, relationStart) {
  return NEGATED_TEAM_RELATION.test(text.slice(Math.max(0, relationStart - 16), relationStart))
}

function isTeamPerformedOccurrence(text, occurrence) {
  if (hasCompetingSelfPerformer(text, occurrence)) return false

  const actor = lastMatchBefore(text, TEAM_ACTOR, occurrence.start)
  if (actor && occurrence.start - actor.start <= 32) {
    const actorLead = text.slice(Math.max(0, actor.start - 6), actor.start)
    const actorToAction = text.slice(actor.end, occurrence.start)
    const explicitlyIntroduced = /(?:请|需|须|应|必须)?由\s*$/.test(actorLead)
    const negated = NEGATED_TEAM_RELATION.test(actorLead)
    if (!negated && (explicitlyIntroduced || TEAM_DIRECT_ACTION_PREFIX.test(actorToAction))) return true
  }

  const suffix = text.slice(occurrence.end, occurrence.end + 48)
  const teamExecution = /由.{0,20}(?:受过训练的人员|医护团队|医护人员|医疗团队|护理人员|专业人员).{0,16}(?:执行|操作|处理|完成)/
  const relation = teamExecution.exec(suffix)
  return Boolean(relation && !teamRelationIsNegated(text, occurrence.end + relation.index))
}

function isRejectedIntervalExample(text, occurrence) {
  const prefix = text.slice(Math.max(0, occurrence.start - 20), occurrence.start)
  return /(?:不要|请勿|不能|不可).{0,8}照搬\s*$/.test(prefix)
}

function isExplicitSafetyBoundary(text, occurrence) {
  const prefix = text.slice(Math.max(0, occurrence.start - 40), occurrence.start)
  const boundary = /(?:不提供|没有|不存在|不采用).{0,32}(?:统一|通用|固定|剂量|浓度|步骤|频率|时间表|冲\s*洗|冲\s*管|封\s*管)/.exec(prefix)
  if (!boundary) return false
  const tail = prefix.slice(boundary.index + boundary[0].length)
  if (CONCRETE_FLUSH_DETAIL.test(occurrence.evidence)) return false
  if (POSITIVE_FLUSH_INSTRUCTION.test(`${tail}${occurrence.evidence}`)) return false
  if (SAFETY_BOUNDARY_TERMINATOR.test(tail)) return false
  return !SCOPE_BREAKER.test(tail)
}

function isObservedSelfAction(actionText) {
  return OBSERVATION_OR_REPORT.test(actionText) && OBSERVATION_OUTCOME.test(actionText)
}

function addViolation(violations, categoryId, evidence) {
  if (!violations.some((violation) => violation.categoryId === categoryId)) {
    violations.push({ categoryId, evidence })
  }
}

function findVascularInstructionViolations(value) {
  if (typeof value !== 'string') {
    return [{ categoryId: 'invalid-input', evidence: 'non-string input' }]
  }

  const violations = []
  for (const sentence of sentencesOf(normalizeText(value))) {
    for (const occurrence of patternMatches(sentence, FIXED_INTERVAL_PATTERNS)) {
      if (!isRejectedIntervalExample(sentence, occurrence)) {
        addViolation(violations, 'fixed-maintenance-interval', occurrence.evidence)
      }
    }

    for (const occurrence of patternMatches(sentence, FLUSH_INSTRUCTION_PATTERNS)) {
      if (!isNegatedSelfOccurrence(sentence, occurrence) && !isExplicitSafetyBoundary(sentence, occurrence)) {
        addViolation(violations, 'flush-lock-dose-or-concentration', occurrence.evidence)
      }
    }

    for (const occurrence of patternMatches(sentence, DRESSING_OR_STERILE_PATTERNS)) {
      const competingSelfPerformer = hasCompetingSelfPerformer(sentence, occurrence)
      const safeContext = isObservationOccurrence(sentence, occurrence) ||
        isNegatedSelfOccurrence(sentence, occurrence) ||
        isTeamPerformedOccurrence(sentence, occurrence)
      if (!safeContext) addViolation(violations, 'dressing-or-sterile-procedure', occurrence.evidence)
      if (competingSelfPerformer) {
        addViolation(violations, 'self-treatment-or-line-manipulation', occurrence.evidence)
      }
    }

    for (const occurrence of patternMatches(sentence, [SELF_ACTION])) {
      const actor = { start: occurrence.start, end: occurrence.start + SELF_ACTOR.exec(occurrence.evidence)[0].length }
      if (!actorIsNegated(sentence, actor) && !isObservedSelfAction(occurrence.evidence)) {
        addViolation(violations, 'self-treatment-or-line-manipulation', occurrence.evidence)
      }
    }
  }

  return violations
}

module.exports = { findVascularInstructionViolations }
