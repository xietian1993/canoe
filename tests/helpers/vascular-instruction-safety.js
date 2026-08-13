'use strict'

// This targeted release gate catches reviewed instruction shapes. It complements,
// but does not replace, human medical and editorial review of vascular content.
const NUMBER = '(?:\\d+(?:\\.\\d+)?|[零〇一二两三四五六七八九十百两半]+)'
const FIXED_INTERVAL_PATTERNS = [
  new RegExp(`每\\s*(?:隔\\s*)?${NUMBER}\\s*(?:天|日|周|星期|个?\\s*月)`),
  /每\s*(?:周|月)(?:\s*(?:维护|冲\s*管|冲\s*洗|封\s*管|换药|更换敷料|一次))/,
  new RegExp(`定期.{0,20}${NUMBER}.{0,12}一次`)
]
const FLUSH_OR_LOCK = /(?:冲\s*管|冲\s*洗|封\s*管|封\s*闭|flush(?:ing)?|lock(?:ing)?)/
const FLUSH_DETAIL = new RegExp(
  `(?:${NUMBER}\\s*(?:ml|毫升|cc)|${NUMBER}\\s*%|浓度|生理盐水|盐水|肝素(?:液)?|normal\\s*saline|heparin)`
)
const DRESSING_OR_STERILE_PATTERNS = [
  /更\s*换\s*(?:无菌\s*)?(?:敷料|贴膜|保护材料|针头|无损伤针|接头|连接帽|肝素帽)/,
  /(?:从.{0,12}(?:向|到).{0,12}(?:擦拭|消毒))|(?:(?:擦拭|消毒).{0,12}(?:方向|由内向外|中心向外))/,
  /(?:消毒|擦拭|刷洗|scrub).{0,20}(?:导管|接口|接头|皮肤|周围|出口|港体)/,
  /(?:等待|待|自然).{0,8}(?:晾干|风干|干燥)/,
  /(?:贴|使用).{0,12}(?:胶布|胶带|贴膜).{0,12}(?:固定)?/,
  /(?:重新)?固定\s*(?:导管|接头|针|线路)/
]
const SELF_ACTOR = /(?:自行|自己|在家|居家|自助)/
const LINE_MANIPULATION = /(?:拔(?:除|出|掉)?|移除|取出|拆除|(?:重新)?插入|(?:重新)?置入|冲\s*管|冲\s*洗|封\s*管|消毒|(?:重新)?固定|处理|调整|移动|剪断|推入|拉(?:动|扯|出)?|牵拉)/
const EXPLICIT_NO_SELF_ACTION = /(?:不要|不得|禁止|请勿|不应|不可|无需|避免|不提供).{0,18}(?:自行|自己|在家|居家|自助)/
const TRAINED_TEAM_ACTION = /(?:(?:应|需|须|可以|要)?由.{0,20})?(?:受过训练的人员|医护团队|医护人员|医疗团队|护理人员|专业人员).{0,24}(?:执行|操作|处理|完成|更换|消毒|换药|冲\s*管|封\s*管)/
const SAFETY_BOUNDARY = /(?:不提供|没有|不存在|不采用|不要照搬|不能照搬).{0,32}(?:统一|通用|固定|剂量|浓度|步骤|频率|时间表|冲\s*洗|冲\s*管|封\s*管)/

function normalizeText(value) {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

function segmentsOf(text) {
  return text.split(/[\n。！？!?；;]+/).map((segment) => segment.trim()).filter(Boolean)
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
  for (const segment of segmentsOf(normalizeText(value))) {
    const explicitSafetyBoundary = SAFETY_BOUNDARY.test(segment)
    if (!explicitSafetyBoundary && FIXED_INTERVAL_PATTERNS.some((pattern) => pattern.test(segment))) {
      addViolation(violations, 'fixed-maintenance-interval', segment)
    }

    if (!explicitSafetyBoundary && FLUSH_OR_LOCK.test(segment) && FLUSH_DETAIL.test(segment) && !EXPLICIT_NO_SELF_ACTION.test(segment)) {
      addViolation(violations, 'flush-lock-dose-or-concentration', segment)
    }

    const safeProcedureContext = EXPLICIT_NO_SELF_ACTION.test(segment) || TRAINED_TEAM_ACTION.test(segment)
    if (!safeProcedureContext && DRESSING_OR_STERILE_PATTERNS.some((pattern) => pattern.test(segment))) {
      addViolation(violations, 'dressing-or-sterile-procedure', segment)
    }

    if (!EXPLICIT_NO_SELF_ACTION.test(segment) && SELF_ACTOR.test(segment) && LINE_MANIPULATION.test(segment)) {
      addViolation(violations, 'self-treatment-or-line-manipulation', segment)
    }
  }

  return violations
}

module.exports = { findVascularInstructionViolations }
