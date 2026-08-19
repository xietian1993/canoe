const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const test = require('node:test')

const { getScienceLibraryArticles } = require('../../miniprogram/subpackages/science-library/content')
const {
  findVascularInstructionViolations
} = require('../helpers/vascular-instruction-safety')

function userVisibleText(article) {
  return [
    article.title,
    article.description,
    ...article.oneMinuteSummary,
    ...article.sections.flatMap((section) => [section.heading, ...section.paragraphs]),
    ...article.questionsForCareTeam,
    article.illustration.alt,
    article.illustration.caption
  ].join('\n')
}

function violationCategories(text) {
  return findVascularInstructionViolations(text).map(({ categoryId }) => categoryId)
}

test('vascular safety validator rejects fixed maintenance interval variants', () => {
  const unsafeFixtures = [
    '导管需要每 7 天维护一次。',
    '请每隔七天冲管。',
    '每２周换药一次。',
    '每１个月更换敷料。',
    '每周维护一次。',
    '每月冲管一次。',
    '导管每周需要到院维护一次。',
    '定期维护一次，周期为 30 天。',
    '导管应定期 30 天维护一次。'
  ]

  for (const fixture of unsafeFixtures) {
    assert.ok(
      violationCategories(fixture).includes('fixed-maintenance-interval'),
      `expected fixed interval violation for: ${fixture}`
    )
  }
})

test('vascular safety validator rejects flush or lock dose and concentration instructions', () => {
  const unsafeFixtures = [
    '使用 10 mL 生理盐水冲管。',
    '用10 ml肝素封管。',
    '用 10 毫升生理盐水冲洗。',
    '用0.9%生理盐水封管。',
    '按规定浓度的肝素液封管。',
    '这里不提供统一冲洗剂量，使用 10 mL 生理盐水冲管。',
    '这里不提供统一冲洗剂量，仅说明可用 10 mL 生理盐水冲管。',
    '这里不提供统一冲洗剂量：使用 10 mL 生理盐水冲管。',
    '这里不提供统一冲洗剂量然后使用 10 mL 生理盐水冲管。',
    'Flush the line with 10 mL normal saline.'
  ]

  for (const fixture of unsafeFixtures) {
    assert.ok(
      violationCategories(fixture).includes('flush-lock-dose-or-concentration'),
      `expected flush/lock violation for: ${fixture}`
    )
  }
})

test('vascular safety validator rejects user-operable dressing and sterile procedure steps', () => {
  const unsafeFixtures = [
    '先更换敷料，再消毒导管周围。',
    '从中心向外擦拭消毒，等待自然晾干。',
    '消毒后贴胶布固定导管。',
    '按步骤更换针头和接头。',
    '请更换连接帽。',
    '请由内向外消毒。',
    '请联系医护团队后更换敷料。',
    '护理人员教你更换敷料。'
  ]

  for (const fixture of unsafeFixtures) {
    assert.ok(
      violationCategories(fixture).includes('dressing-or-sterile-procedure'),
      `expected dressing/procedure violation for: ${fixture}`
    )
  }
})

test('vascular safety validator rejects self-treatment and line manipulation', () => {
  const unsafeFixtures = [
    '自行消毒后重新固定导管。',
    '自己拔除导管。',
    '在家重新插入导管。',
    '居家冲管。',
    '自己处理输液港接口。',
    '自行固定导管。',
    '自己拉动导管。',
    '请自行换药。',
    '在家给导管换药。',
    '自行取下连接帽。'
  ]

  for (const fixture of unsafeFixtures) {
    assert.ok(
      violationCategories(fixture).includes('self-treatment-or-line-manipulation'),
      `expected self-treatment violation for: ${fixture}`
    )
  }
})

test('vascular safety validator permits observation, care-team communication, and explicit no-self-action prose', () => {
  const safeFixtures = [
    '观察并记录导管出口附近和平时相比有什么变化。',
    '把置管医院给的书面计划保存好，以医院说明为准。',
    '请确认出现变化时联系谁、去哪里、在什么时候联系。',
    '换药和无菌操作应由受过训练的人员或医护团队执行。',
    '请询问下一次由医护团队更换敷料的时间。',
    '护理人员会按医院规范消毒并更换敷料。',
    '维护没有适合所有人的统一时间表。',
    '这里不提供统一的维护频率、冲洗剂量或浓度。',
    '不要自行冲管、消毒、拔管或重新固定导管。',
    '不提供自行处理步骤，请联系医护团队。',
    '在家观察导管是否移动，并记录和平时的差别。',
    '记录消毒后导管周围是否出现发红。'
  ]

  for (const fixture of safeFixtures) {
    assert.deepEqual(
      findVascularInstructionViolations(fixture),
      [],
      `expected safe fixture to pass: ${fixture}`
    )
  }
})

test('vascular safety validator scopes safety exemptions to their own clause and actor', () => {
  const unsafeFixtures = [
    {
      text: '这里不提供统一频率，但建议每7天维护一次。',
      expected: ['fixed-maintenance-interval']
    },
    {
      text: '不要自行拔管，可以在家重新固定导管。',
      expected: ['self-treatment-or-line-manipulation']
    },
    {
      text: '医护团队建议你自己更换敷料。',
      expected: ['dressing-or-sterile-procedure', 'self-treatment-or-line-manipulation']
    }
  ]

  for (const { text, expected } of unsafeFixtures) {
    const categories = violationCategories(text)
    for (const category of expected) {
      assert.ok(categories.includes(category), `expected ${category} violation for: ${text}`)
    }
  }
})

test('vascular safety validator scopes observation and prohibition to the action they modify', () => {
  const unsafeFixtures = [
    {
      text: '观察导管是否移动后自行固定导管。',
      expected: ['self-treatment-or-line-manipulation']
    },
    {
      text: '不要自行拔管而改为在家重新固定导管。',
      expected: ['self-treatment-or-line-manipulation']
    },
    {
      text: '不要自行冲管而改为自己用 10 mL 生理盐水封管。',
      expected: ['flush-lock-dose-or-concentration', 'self-treatment-or-line-manipulation']
    },
    {
      text: '记录导管是否渗液后更换敷料。',
      expected: ['dressing-or-sterile-procedure']
    }
  ]

  for (const { text, expected } of unsafeFixtures) {
    const categories = violationCategories(text)
    for (const category of expected) {
      assert.ok(categories.includes(category), `expected ${category} violation for: ${text}`)
    }
  }
})

test('vascular safety validator rejects negated care-team actors and competing self actors', () => {
  const unsafeFixtures = [
    '更换敷料不是由医护团队执行，而是由患者自行完成。',
    '更换敷料不应由护理人员执行，应当让患者自行完成。',
    '换药不是由护理人员完成，而是患者自己完成。',
    '更换敷料不由护理人员执行，而由患者完成。',
    '更换敷料不由护理人员执行，而由病人完成。',
    '换药不由医护团队完成，而由患者操作。',
    '更换敷料并不由护理人员执行，而由患者完成。'
  ]

  for (const text of unsafeFixtures) {
    const categories = violationCategories(text)
    assert.ok(
      categories.includes('dressing-or-sterile-procedure'),
      `expected dressing/procedure violation for: ${text}`
    )
    assert.ok(
      categories.includes('self-treatment-or-line-manipulation'),
      `expected self-treatment violation for: ${text}`
    )
  }
})

test('vascular safety validator does not propagate a disclaimer across a positive flush action', () => {
  for (const text of [
    '这里不提供统一冲洗剂量却用 10 mL 生理盐水冲管。',
    '这里不提供统一冲洗剂量却按规定浓度封管。'
  ]) {
    assert.ok(
      violationCategories(text).includes('flush-lock-dose-or-concentration'),
      `expected flush/lock violation for: ${text}`
    )
  }
})

test('vascular safety validator does not bind unrelated patient completion back to dressing care', () => {
  for (const text of [
    '护理人员更换敷料，患者自己完成日常记录。',
    '护理人员更换敷料，患者自己完成签到。'
  ]) {
    assert.deepEqual(findVascularInstructionViolations(text), [], `expected safe fixture to pass: ${text}`)
  }
})

test('vascular safety validator permits an explicitly rejected fixed-interval example', () => {
  assert.deepEqual(
    findVascularInstructionViolations('医院没有统一时间表，请不要照搬每7天维护一次的说法。'),
    []
  )
})

test('vascular safety validator fails closed with diagnosable evidence for non-string input', () => {
  for (const value of [null, undefined, 42, {}]) {
    assert.deepEqual(findVascularInstructionViolations(value), [{
      categoryId: 'invalid-input',
      evidence: 'non-string input'
    }])
  }
})

test('vascular-access articles contain no prohibited vascular-access instructions', () => {
  const vascularText = getScienceLibraryArticles()
    .filter(({ topicId }) => topicId === 'vascular-access')
    .map(userVisibleText)
    .join('\n')

  assert.deepEqual(findVascularInstructionViolations(vascularText), [])
})

test('reviewed vascular-access medical prose changes only through an explicit snapshot update', () => {
  const reviewedHashes = {
    'port-picc-cvc-comparison': '62069d32e322f30a57412ebf355e19b468e98f4ba90b09e36f0095dfe9633f02',
    'central-line-daily-life': '6b67b900802bfcfc129607f644b9d69ea18b576c04115aa4fdfaac2347f0820e',
    'central-line-warning-signs': '99bf578b5093e3d298f96a5b2dda78b3d564ee497081ae38bfaef202f7b7bd70'
  }
  const actualHashes = Object.fromEntries(
    getScienceLibraryArticles()
      .filter(({ topicId }) => topicId === 'vascular-access')
      .map((article) => [
        article.articleId,
        crypto.createHash('sha256').update(userVisibleText(article)).digest('hex')
      ])
  )

  assert.deepEqual(actualHashes, reviewedHashes)
})

test('library prose does not diagnose, grade risk, promise cure, or guarantee treatment', () => {
  const text = getScienceLibraryArticles().map(userVisibleText).join('\n')
  const prohibitedClaims = [
    /已经确诊|可以确诊|这就是感染|已经感染|确诊血栓/,
    /低风险|中风险|高风险|风险等级/,
    /治愈|根治|保证不复发/,
    /保证有效|一定有效|肯定有效|必然有效|确保疗效/
  ]
  for (const pattern of prohibitedClaims) assert.doesNotMatch(text, pattern)
})
