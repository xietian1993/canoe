const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const crypto = require('node:crypto')

const APP_ID = 'wxb5e471c1eba2d869'
const PAGE_EXTENSIONS = ['.js', '.json', '.wxml', '.wxss']
const COMPONENT_EXTENSIONS = ['.js', '.json', '.wxml', '.wxss']
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const MAX_ASSET_BYTES = 300 * 1024
const MAX_PNG_WIDTH = 640
const MAX_PNG_HEIGHT = 512
const MAX_SINGLE_PACKAGE_BYTES = Math.floor(1.8 * 1024 * 1024)
const MIN_MAIN_PACKAGE_HEADROOM_BYTES = 8 * 1024
const MAX_MAIN_PACKAGE_BYTES = MAX_SINGLE_PACKAGE_BYTES - MIN_MAIN_PACKAGE_HEADROOM_BYTES
const MAX_TOTAL_PACKAGE_BYTES = 20 * 1024 * 1024
const EXPECTED_NEW_SCIENCE_TOPIC_COUNTS = Object.freeze({
  'life-during-treatment': 2,
  'reaction-management': 4,
  'subtype-pathology': 4,
  'vascular-access': 3
})
const WXML_INTERACTION_ATTRIBUTE = /(?:^|\s)(?:(?:capture-)?(?:bind|catch)(?::?[A-Za-z][\w-]*)?|mut-bind(?::[A-Za-z][\w-]*))(?=\s*=|\s|$)/i
const WXML_INTERACTIVE_TAGS = new Set(['button', 'navigator', 'input', 'textarea', 'switch', 'form', 'checkbox', 'radio', 'picker', 'slider'])
const PET_LAYER_BINDING_KEYS = new Set([
  'body', 'head', 'earLeft', 'earRight', 'armLeft', 'armRight',
  'eyesOpen', 'eyesClosed', 'mouthNeutral', 'mouthSmile',
  'mouthConcerned', 'cheeks', 'scarf'
])
const EXPECTED_PAGES = [
  'pages/onboarding/onboarding',
  'pages/breast-awareness/breast-awareness',
  'pages/journey/journey',
  'pages/stage-detail/stage-detail',
  'pages/progress/progress',
  'pages/companion/companion',
  'pages/pet-profile/pet-profile',
  'pages/profile/profile',
  'pages/privacy/privacy',
  'pages/treatment-calendar/treatment-calendar',
  'pages/treatment-record/treatment-record',
  'pages/treatment-record-detail/treatment-record-detail',
  'pages/treatment-reminder/treatment-reminder',
  'pages/treatment-reminder-detail/treatment-reminder-detail',
  'pages/treatment-plan-editor/treatment-plan-editor',
  'pages/treatment-plan-history/treatment-plan-history',
  'pages/treatment-plan-list/treatment-plan-list',
  'pages/science-article/science-article'
]
const EXPECTED_SUBPACKAGES = [
  { root: 'subpackages/science-check-waiting', pages: ['pages/article/article'] },
  { root: 'subpackages/science-diagnosis-understanding', pages: ['pages/article/article'] },
  { root: 'subpackages/science-treatment-planning', pages: ['pages/article/article'] },
  { root: 'subpackages/science-preoperative-treatment', pages: ['pages/article/article'] },
  { root: 'subpackages/science-surgery-recovery', pages: ['pages/article/article'] },
  { root: 'subpackages/science-radio-chemo-adjuvant', pages: ['pages/article/article'] },
  { root: 'subpackages/science-long-term-recovery', pages: ['pages/article/article'] },
  { root: 'subpackages/science-follow-up-life', pages: ['pages/article/article'] },
  { root: 'subpackages/breast-awareness', pages: ['pages/home/home', 'pages/article/article', 'pages/profile/profile'] },
  { root: 'subpackages/science-library', pages: ['pages/search/search', 'pages/article/article'] },
  {
    root: 'subpackages/wellness',
    pages: ['pages/record/record', 'pages/trends/trends', 'pages/reminders/reminders', 'pages/center/center']
  }
]
const EXPECTED_SUBPACKAGE_PAGES = EXPECTED_SUBPACKAGES.flatMap((subpackage) => (
  subpackage.pages.map((page) => path.posix.join(subpackage.root, page))
))
const EXPECTED_RELEASE_PAGES = EXPECTED_PAGES.concat(EXPECTED_SUBPACKAGE_PAGES)
const EXPECTED_COMPONENTS = [
  'state-panel',
  'privacy-card',
  'bottom-nav',
  'pet-avatar',
  'stage-path',
  'science-article-view',
  'science-reader',
  'font-size-control',
  'pet-speech-bubble',
  'pet-room-scene'
]
const LOCAL_CLEAR_PAGES = ['pages/onboarding/onboarding', 'pages/profile/profile']
const REQUIRED_BOUNDARY_COPY = [
  '这里不是诊疗工具',
  '乳腺健康记录',
  '无论你正在筛查、等待结果、接受治疗或进入随访',
  '我现在所处的阶段',
  '先选择你现在所处的阶段',
  '我们不会自动替你同意',
  '健康信息属于敏感个人信息',
  '一般健康科普',
  '这些内容只保存在当前设备',
  '重新加载',
  '平台虚拟陪伴员',
  '当前版本不开放跨用户交流',
  '隐私与数据说明',
  '清除本机数据',
  '退出名单',
  '联系我们',
  '版本信息'
]
const FORBIDDEN_UI_CONTROL_COPY = ['私聊', '添加微信', '上传病历', '医院排名', '医生推荐', '用药推荐', '积分', '连续签到']
const OUTDATED_USER_VISIBLE_COPY = ['旅程']
const ACCEPTED_PROTOTYPE_PNGS = {
  'prototypes/mvp/admin/14-review-dashboard.png': '54dac7f32de76e6f5b461210ab33153eacbe7c9b9a3d4fc22d57a31c6f45fa83',
  'prototypes/mvp/admin/15-review-detail.png': '4667325263c70d9dbf98f0ea1d844f23cd3a7503032532b0d1a8957747cf7890',
  'prototypes/mvp/admin/16-editorial-content.png': 'f488279706bf2bd8f1b75f2b4606604a43be4299d6c8af52b1d730585de415ff',
  'prototypes/mvp/contact-sheet/mvp-prototype-contact-sheet.png': 'db1119f0edb4cd59b1d658be84e14d8fcf2023957dc067d1676500ec8a42b8dd',
  'prototypes/mvp/mobile/01-onboarding-flow.png': '3c99e10ab11f405a8d1e98e7e1ff31a5c302ce861110307c7ac0107b4860cff4',
  'prototypes/mvp/mobile/02-journey-home.png': 'f47ef9d44ab366554d538f1f4cc7b10e38b61b0356b6121ca326a13076f74e40',
  'prototypes/mvp/mobile/03-stage-detail.png': '43344740d458bd377365e19efbb629379de6a8dda0fffccc827b7ec0ba0af7cf',
  'prototypes/mvp/mobile/04-progress-and-mood.png': '60d8c284047f9f869eda72b15930c519ba8196f797c4c5724d8117c48c5850ff',
  'prototypes/mvp/mobile/05-companion-care.png': '374e3d9c03acac62e25b258473ecd28ff50249c0a27f4669158b6980fc648164',
  'prototypes/mvp/mobile/06-public-square.png': '58b20f93c9974d5167f0c1c8d32b8f51dcde36694f916ecfd361c604bedf62f9',
  'prototypes/mvp/mobile/07-post-detail.png': '6d808569adcff329b6335a3fbbfc1bc862970f0b94303cbaf2736110453fed52',
  'prototypes/mvp/mobile/08-create-post.png': '80b07915f19e1ed95d516a787daf648dec1007100bffad6546e7afad0e127f39',
  'prototypes/mvp/mobile/09-stage-group.png': 'a8adc95011ae242865c02b6271b501cc0aaf3a7e10c7e1218b08c0948af29d49',
  'prototypes/mvp/mobile/10-notifications.png': '37c625a295b4098ddda8f54d9140709fcd0857f22a1fe4fbe6cac3c0b5f9b5d5',
  'prototypes/mvp/mobile/11-profile.png': '248d58e47b4e40e7b019a7b2cae78d015c7bdf00a62f4db5994a1ff29c2e52f5',
  'prototypes/mvp/mobile/12-journey-history.png': 'c0e06cca501798242f778ce91de7f0e974d4426dc7f2d1e1549bc890f9d48a23',
  'prototypes/mvp/mobile/13-privacy-settings.png': '9204308ffa294610e374c6698f9cc587959bbae5d838646983c541ed7904ceec'
}

function readJson(filePath, errors) {
  try {
    if (fs.lstatSync(filePath).isSymbolicLink()) {
      errors.push(`Symlink not allowed: ${filePath}`)
      return null
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch (error) {
    errors.push(`Invalid or missing JSON: ${filePath} (${error.message})`)
    return null
  }
}

function verifyProject(rootDir) {
  const errors = []
  const projectConfig = readJson(path.join(rootDir, 'project.config.json'), errors)

  if (!projectConfig) {
    return { ok: false, errors, pages: [], subPackages: [] }
  }

  if (projectConfig.miniprogramRoot !== 'miniprogram/') {
    errors.push('project.config.json miniprogramRoot must be "miniprogram/"')
  }
  if (projectConfig.appid !== APP_ID) {
    errors.push(`project.config.json appid must be "${APP_ID}"`)
  }

  const miniprogramDir = path.join(rootDir, projectConfig.miniprogramRoot || '')
  const appConfig = readJson(path.join(miniprogramDir, 'app.json'), errors)
  const pages = appConfig && Array.isArray(appConfig.pages) ? appConfig.pages : []
  const subPackages = appConfig && Array.isArray(appConfig.subPackages) ? appConfig.subPackages : []

  if (appConfig && !Array.isArray(appConfig.pages)) {
    errors.push('miniprogram/app.json pages must be an array')
  }
  if (appConfig && !Array.isArray(appConfig.subPackages)) {
    errors.push('miniprogram/app.json subPackages must be an array')
  } else if (appConfig && JSON.stringify(subPackages) !== JSON.stringify(EXPECTED_SUBPACKAGES)) {
    errors.push('miniprogram/app.json must match the expected subpackage membership and order')
  }
  if (appConfig && Object.hasOwn(appConfig, 'permission')) {
    errors.push('quick-release app.json must not request runtime permissions')
  }
  if (appConfig && Object.hasOwn(appConfig, 'requiredPrivateInfos')) {
    errors.push('quick-release app.json must not declare private APIs')
  }

  try {
    const appSource = fs.readFileSync(path.join(miniprogramDir, 'app.js'), 'utf8')
    if (/wx\.cloud|cloud\.init|supportGroupCloudEnabled/.test(appSource)) {
      errors.push('quick-release app.js must not initialize or reference a cloud environment')
    }
  } catch (error) {
    errors.push(`Unable to inspect quick-release app.js: ${error.message}`)
  }

  if (projectConfig.setting && projectConfig.setting.ignoreUploadUnusedFiles !== true) {
    errors.push('project.config.json must exclude unused future-version files from uploads')
  }

  for (const page of pages) {
    if (typeof page !== 'string' || page.length === 0) {
      errors.push('miniprogram/app.json pages must contain non-empty strings')
      continue
    }
    for (const extension of PAGE_EXTENSIONS) {
      const pageFile = path.join(miniprogramDir, `${page}${extension}`)
      if (!fs.existsSync(pageFile)) {
        errors.push(`Missing page file: ${pageFile}`)
      }
    }
  }

  return { ok: errors.length === 0, errors, pages, subPackages }
}

function verifyComponents(rootDir, componentNames) {
  const errors = []
  const componentsDir = path.join(rootDir, 'miniprogram', 'components')

  for (const componentName of componentNames) {
    const componentDir = path.join(componentsDir, componentName)
    if (!fs.existsSync(componentDir)) {
      errors.push(`Missing component directory: ${componentDir}`)
      continue
    }
    for (const extension of COMPONENT_EXTENSIONS) {
      const componentFile = path.join(componentDir, `${componentName}${extension}`)
      if (!fs.existsSync(componentFile)) {
        errors.push(`Missing component file: ${componentFile}`)
      }
    }
    const componentConfig = readJson(path.join(componentDir, `${componentName}.json`), errors)
    if (componentConfig && componentConfig.component !== true) {
      errors.push(`Component config must set component: true: ${componentName}`)
    }
  }

  return { ok: errors.length === 0, errors }
}

function listFiles(rootDir, errors = [], scope = 'files') {
  const files = []
  function visit(directory) {
    let entries
    try {
      const stat = fs.lstatSync(directory)
      if (stat.isSymbolicLink()) {
        errors.push(`Symlink not allowed in ${scope}: ${directory}`)
        return
      }
      entries = fs.readdirSync(directory, { withFileTypes: true })
    } catch (error) {
      errors.push(`Unable to inspect ${scope}: ${directory} (${error.message})`)
      return
    }
    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name)
      if (entry.isSymbolicLink()) {
        errors.push(`Symlink not allowed in ${scope}: ${entryPath}`)
      } else if (entry.isDirectory()) visit(entryPath)
      else if (entry.isFile()) files.push(entryPath)
    }
  }
  visit(rootDir)
  return files.sort()
}

function readSource(filePath, errors) {
  try {
    if (fs.lstatSync(filePath).isSymbolicLink()) {
      errors.push(`Symlink not allowed: ${filePath}`)
      return ''
    }
    return fs.readFileSync(filePath, 'utf8')
  } catch (error) {
    errors.push(`Unable to inspect source: ${filePath} (${error.message})`)
    return ''
  }
}

function findWxmlTagEnd(source, startIndex) {
  let quote = ''
  let expressionDepth = 0
  for (let index = startIndex + 1; index < source.length; index += 1) {
    const character = source[index]
    if (quote) {
      if (character === quote && source[index - 1] !== '\\') quote = ''
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
    } else if (source[index] === '{' && source[index + 1] === '{') {
      expressionDepth += 1
      index += 1
    } else if (expressionDepth > 0 && source[index] === '}' && source[index + 1] === '}') {
      expressionDepth -= 1
      index += 1
    } else if (character === '>' && expressionDepth === 0) {
      return index
    }
  }
  return -1
}

function parseWxmlAttributes(source) {
  const attributes = {}
  let cursor = 0
  while (cursor < source.length) {
    while (/\s/.test(source[cursor] || '')) cursor += 1
    if (cursor >= source.length) break
    const nameStart = cursor
    while (cursor < source.length && !/[\s=]/.test(source[cursor])) cursor += 1
    const name = source.slice(nameStart, cursor).toLowerCase()
    while (/\s/.test(source[cursor] || '')) cursor += 1
    let value = ''
    if (source[cursor] === '=') {
      cursor += 1
      while (/\s/.test(source[cursor] || '')) cursor += 1
      const quote = source[cursor]
      if (quote === '"' || quote === "'") {
        cursor += 1
        const valueStart = cursor
        while (cursor < source.length && source[cursor] !== quote) cursor += 1
        value = source.slice(valueStart, cursor)
        if (source[cursor] === quote) cursor += 1
      } else {
        const valueStart = cursor
        while (cursor < source.length && !/\s/.test(source[cursor])) cursor += 1
        value = source.slice(valueStart, cursor)
      }
    }
    if (name) attributes[name] = value
  }
  return attributes
}

function tokenizeWxmlElements(wxmlSource) {
  const source = wxmlSource.replace(/<!--[\s\S]*?-->/g, '')
  const nodes = []
  const stack = []
  let cursor = 0

  function appendText(text) {
    if (!text) return
    for (const node of stack) node.descendantText += text
  }

  while (cursor < source.length) {
    const tagStart = source.indexOf('<', cursor)
    if (tagStart === -1) {
      appendText(source.slice(cursor))
      break
    }
    appendText(source.slice(cursor, tagStart))
    const tagEnd = findWxmlTagEnd(source, tagStart)
    if (tagEnd === -1) {
      appendText(source.slice(tagStart))
      break
    }
    const token = source.slice(tagStart + 1, tagEnd).trim()
    cursor = tagEnd + 1
    if (!token || token.startsWith('!') || token.startsWith('?')) continue

    if (token.startsWith('/')) {
      const closeMatch = token.slice(1).trim().match(/^([A-Za-z][\w-]*)/)
      if (!closeMatch) continue
      const closeName = closeMatch[1].toLowerCase()
      let matchIndex = -1
      for (let index = stack.length - 1; index >= 0; index -= 1) {
        if (stack[index].tagName === closeName) {
          matchIndex = index
          break
        }
      }
      if (matchIndex !== -1) stack.splice(matchIndex)
      continue
    }

    const selfClosing = /\/\s*$/.test(token)
    const openToken = selfClosing ? token.replace(/\/\s*$/, '').trim() : token
    const openMatch = openToken.match(/^([A-Za-z][\w-]*)([\s\S]*)$/)
    if (!openMatch) continue
    const tagName = openMatch[1].toLowerCase()
    const node = {
      tagName,
      attributes: openMatch[2] || '',
      attributeMap: parseWxmlAttributes(openMatch[2] || ''),
      descendantText: '',
      hasInteraction: WXML_INTERACTIVE_TAGS.has(tagName) || WXML_INTERACTION_ATTRIBUTE.test(openMatch[2] || ''),
      hasInteractiveAncestor: stack.some((ancestor) => ancestor.hasInteraction || ancestor.hasInteractiveAncestor)
    }
    nodes.push(node)
    if (!selfClosing) stack.push(node)
  }

  return nodes
}

function hasAction(wxmlSource, label, handler) {
  return tokenizeWxmlElements(wxmlSource).some((element) => {
    if (!element.descendantText.includes(label)) return false
    const tapHandler = element.attributeMap.bindtap || element.attributeMap['bind:tap']
    return tapHandler === handler
  })
}

function hasLocalClearAction(wxmlSource) {
  return hasAction(wxmlSource, '清除本机数据', 'onClearLocalData')
}

function detectForbiddenControlCopy(wxmlSource, jsSource) {
  const matches = new Set()
  for (const element of tokenizeWxmlElements(wxmlSource)) {
    if (!WXML_INTERACTIVE_TAGS.has(element.tagName) && !WXML_INTERACTION_ATTRIBUTE.test(element.attributes)) continue
    const controlSource = `${element.attributes}\n${element.descendantText}`
    for (const copy of FORBIDDEN_UI_CONTROL_COPY) {
      if (controlSource.includes(copy)) matches.add(copy)
    }
  }
  for (const literal of extractJsStringLiterals(jsSource)) {
    for (const copy of FORBIDDEN_UI_CONTROL_COPY) {
      if (literal.includes(copy)) matches.add(copy)
    }
  }
  return [...matches].sort()
}

function decodeEscape(source, slashIndex, limit) {
  const next = source[slashIndex + 1]
  if (next === undefined || slashIndex + 1 >= limit) return { value: '', nextIndex: slashIndex + 1 }
  if (next === '\n') return { value: '', nextIndex: slashIndex + 2 }
  if (next === '\r') return { value: '', nextIndex: source[slashIndex + 2] === '\n' ? slashIndex + 3 : slashIndex + 2 }
  const commonEscapes = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', 0: '\0' }
  if (Object.prototype.hasOwnProperty.call(commonEscapes, next)) return { value: commonEscapes[next], nextIndex: slashIndex + 2 }
  if (next === 'x') {
    const hex = source.slice(slashIndex + 2, slashIndex + 4)
    if (/^[a-fA-F0-9]{2}$/.test(hex)) return { value: String.fromCharCode(parseInt(hex, 16)), nextIndex: slashIndex + 4 }
    return { value: 'x', nextIndex: slashIndex + 2 }
  }
  if (next === 'u') {
    if (source[slashIndex + 2] === '{') {
      const closeIndex = source.indexOf('}', slashIndex + 3)
      const codePoint = closeIndex === -1 ? '' : source.slice(slashIndex + 3, closeIndex)
      if (/^[a-fA-F0-9]{1,6}$/.test(codePoint) && parseInt(codePoint, 16) <= 0x10ffff) {
        return { value: String.fromCodePoint(parseInt(codePoint, 16)), nextIndex: closeIndex + 1 }
      }
      return { value: 'u', nextIndex: slashIndex + 2 }
    }
    const hex = source.slice(slashIndex + 2, slashIndex + 6)
    if (/^[a-fA-F0-9]{4}$/.test(hex)) return { value: String.fromCharCode(parseInt(hex, 16)), nextIndex: slashIndex + 6 }
    return { value: 'u', nextIndex: slashIndex + 2 }
  }
  return { value: next, nextIndex: slashIndex + 2 }
}

function readQuotedLiteral(source, startIndex, limit) {
  const quote = source[startIndex]
  let value = ''
  for (let index = startIndex + 1; index < limit; index += 1) {
    const character = source[index]
    if (character === '\\') {
      const decoded = decodeEscape(source, index, limit)
      value += decoded.value
      index = decoded.nextIndex - 1
    } else if (character === quote) {
      return { value, endIndex: index + 1 }
    } else {
      value += character
    }
  }
  return { value, endIndex: limit }
}

function skipLineComment(source, startIndex, limit) {
  const newline = source.indexOf('\n', startIndex + 2)
  return newline === -1 || newline >= limit ? limit : newline + 1
}

function skipBlockComment(source, startIndex, limit) {
  const end = source.indexOf('*/', startIndex + 2)
  return end === -1 || end >= limit ? limit : end + 2
}

function findTemplateExpressionEnd(source, startIndex, limit) {
  let depth = 1
  for (let index = startIndex; index < limit; index += 1) {
    const character = source[index]
    if (character === '/' && source[index + 1] === '/') {
      index = skipLineComment(source, index, limit) - 1
    } else if (character === '/' && source[index + 1] === '*') {
      index = skipBlockComment(source, index, limit) - 1
    } else if (character === '\'' || character === '"') {
      index = readQuotedLiteral(source, index, limit).endIndex - 1
    } else if (character === '`') {
      index = skipTemplateLiteral(source, index, limit) - 1
    } else if (character === '{') {
      depth += 1
    } else if (character === '}') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

function skipTemplateLiteral(source, startIndex, limit) {
  for (let index = startIndex + 1; index < limit; index += 1) {
    if (source[index] === '\\') {
      index = decodeEscape(source, index, limit).nextIndex - 1
    } else if (source[index] === '`') {
      return index + 1
    } else if (source[index] === '$' && source[index + 1] === '{') {
      const end = findTemplateExpressionEnd(source, index + 2, limit)
      if (end === -1) return limit
      index = end
    }
  }
  return limit
}

function collectJsLiteralFragments(source, startIndex = 0, limit = source.length, fragments = []) {
  for (let index = startIndex; index < limit; index += 1) {
    const character = source[index]
    if (character === '/' && source[index + 1] === '/') {
      index = skipLineComment(source, index, limit) - 1
    } else if (character === '/' && source[index + 1] === '*') {
      index = skipBlockComment(source, index, limit) - 1
    } else if (character === '\'' || character === '"') {
      const literal = readQuotedLiteral(source, index, limit)
      fragments.push({ value: literal.value, startIndex: index, endIndex: literal.endIndex })
      index = literal.endIndex - 1
    } else if (character === '`') {
      index = collectTemplateLiteralFragments(source, index, limit, fragments) - 1
    }
  }
  return fragments
}

function collectTemplateLiteralFragments(source, startIndex, limit, fragments) {
  let value = ''
  let fragmentStart = startIndex + 1
  for (let index = startIndex + 1; index < limit; index += 1) {
    const character = source[index]
    if (character === '\\') {
      const decoded = decodeEscape(source, index, limit)
      value += decoded.value
      index = decoded.nextIndex - 1
    } else if (character === '`') {
      if (value) fragments.push({ value, startIndex: fragmentStart, endIndex: index })
      return index + 1
    } else if (character === '$' && source[index + 1] === '{') {
      if (value) fragments.push({ value, startIndex: fragmentStart, endIndex: index })
      const expressionEnd = findTemplateExpressionEnd(source, index + 2, limit)
      if (expressionEnd === -1) return limit
      collectJsLiteralFragments(source, index + 2, expressionEnd, fragments)
      index = expressionEnd
      fragmentStart = index + 1
      value = ''
    } else {
      value += character
    }
  }
  return limit
}

function extractJsStringLiterals(source) {
  const fragments = collectJsLiteralFragments(source).sort((left, right) => left.startIndex - right.startIndex)
  const literals = fragments.map((fragment) => fragment.value)
  for (let index = 1; index < fragments.length; index += 1) {
    const previous = fragments[index - 1]
    const current = fragments[index]
    if (/^\s*\+\s*$/.test(source.slice(previous.endIndex, current.startIndex))) {
      literals.push(previous.value + current.value)
    }
  }
  return literals
}

function isWithinDirectory(candidatePath, parentPath) {
  const relative = path.relative(parentPath, candidatePath)
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
}

function resolveComponentPath(miniprogramDir, ownerJsonPath, componentPath, errors) {
  if (typeof componentPath !== 'string' || componentPath.length === 0 || componentPath.includes('\0')) {
    errors.push(`Component path must be a non-empty string: ${ownerJsonPath}`)
    return null
  }
  const basePath = componentPath.startsWith('/')
    ? path.resolve(miniprogramDir, `.${componentPath}`)
    : path.resolve(path.dirname(ownerJsonPath), componentPath)
  if (!isWithinDirectory(basePath, miniprogramDir)) {
    errors.push(`Component path escapes miniprogram root: ${componentPath}`)
    return null
  }
  const relative = path.relative(miniprogramDir, basePath).split(path.sep).join('/')
  const match = relative.match(/^components\/([^/]+)\/\1$/)
  if (!match) {
    errors.push(`Component path must point to its local component bundle: ${componentPath}`)
    return null
  }
  return { basePath, name: match[1] }
}

function verifyComponentBundle(component, errors) {
  for (const extension of COMPONENT_EXTENSIONS) {
    const filePath = `${component.basePath}${extension}`
    try {
      const stat = fs.lstatSync(filePath)
      if (stat.isSymbolicLink()) errors.push(`Symlink not allowed in mini-program package: ${filePath}`)
    } catch (error) {
      errors.push(`Missing component file: ${filePath}`)
    }
  }
}

function collectRegisteredPagePaths(rootDir, mainPages, errors) {
  const miniprogramDir = path.join(rootDir, 'miniprogram')
  const appConfigPath = path.join(miniprogramDir, 'app.json')
  const appConfig = readJson(appConfigPath, errors)
  const registeredPages = [...mainPages]
  const seen = new Set(registeredPages)
  const subpackages = appConfig && Array.isArray(appConfig.subPackages) ? appConfig.subPackages : []

  for (const subpackage of subpackages) {
    const root = subpackage && subpackage.root
    const pages = subpackage && subpackage.pages
    const validRoot = typeof root === 'string'
      && root.length > 0
      && root === path.posix.normalize(root)
      && !path.posix.isAbsolute(root)
      && !root.startsWith('../')
    if (!validRoot || !Array.isArray(pages)) {
      errors.push(`Invalid subpackage registration: ${appConfigPath}`)
      continue
    }
    for (const page of pages) {
      const validPage = typeof page === 'string'
        && page.length > 0
        && page === path.posix.normalize(page)
        && !path.posix.isAbsolute(page)
        && !page.startsWith('../')
      if (!validPage) {
        errors.push(`Invalid subpackage page registration: ${String(page)}`)
        continue
      }
      const registeredPage = path.posix.join(root, page)
      const pageBasePath = path.resolve(miniprogramDir, registeredPage)
      if (!isWithinDirectory(pageBasePath, miniprogramDir)) {
        errors.push(`Subpackage page escapes miniprogram root: ${registeredPage}`)
      } else if (!seen.has(registeredPage)) {
        seen.add(registeredPage)
        registeredPages.push(registeredPage)
      }
    }
  }
  return registeredPages
}

function collectRegisteredComponentClosure(rootDir, registeredPages, errors) {
  const miniprogramDir = path.join(rootDir, 'miniprogram')
  const components = new Map()
  const pending = []

  function enqueueComponent(componentPath, ownerJsonPath) {
    const component = resolveComponentPath(miniprogramDir, ownerJsonPath, componentPath, errors)
    if (!component || components.has(component.basePath)) return
    components.set(component.basePath, component)
    pending.push(component)
  }

  function enqueueDependencies(config, ownerJsonPath) {
    if (!config || config.usingComponents === undefined) return
    if (!config.usingComponents || typeof config.usingComponents !== 'object' || Array.isArray(config.usingComponents)) {
      errors.push(`usingComponents must be an object: ${ownerJsonPath}`)
      return
    }
    for (const componentPath of Object.values(config.usingComponents)) enqueueComponent(componentPath, ownerJsonPath)
  }

  for (const page of registeredPages) {
    const pageJsonPath = path.join(miniprogramDir, `${page}.json`)
    enqueueDependencies(readJson(pageJsonPath, errors), pageJsonPath)
  }
  for (let cursor = 0; cursor < pending.length; cursor += 1) {
    const component = pending[cursor]
    verifyComponentBundle(component, errors)
    const config = readJson(`${component.basePath}.json`, errors)
    if (config && config.component !== true) errors.push(`Component config must set component: true: ${component.name}`)
    enqueueDependencies(config, `${component.basePath}.json`)
  }
  return [...components.values()].sort((left, right) => left.name.localeCompare(right.name))
}

function collectRegisteredSources(rootDir, registeredPages, registeredComponents, errors) {
  const miniprogramDir = path.join(rootDir, 'miniprogram')
  const files = []
  for (const page of registeredPages) {
    files.push(path.join(miniprogramDir, `${page}.wxml`), path.join(miniprogramDir, `${page}.js`))
  }
  for (const component of registeredComponents) {
    files.push(`${component.basePath}.wxml`, `${component.basePath}.js`)
  }
  return files.map((filePath) => ({ filePath, source: readSource(filePath, errors) }))
}

function classNamesFromWxml(source) {
  return tokenizeWxmlElements(source).flatMap((element) => (
    (element.attributeMap.class || '').match(/[A-Za-z][\w-]*/g) || []
  ))
}

function classNamesFromWxss(source) {
  return [...source.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((match) => match[1])
}

function classTokens(className) {
  return new Set(className.toLowerCase().split(/[^a-z]+/).filter(Boolean))
}

function containsReplacementPetAnatomy(wxmlSource, wxssSource) {
  const classNames = [...new Set([
    ...classNamesFromWxml(wxmlSource),
    ...classNamesFromWxss(wxssSource)
  ])]
  const petSubjects = new Set(['pet', 'companion', 'mascot', 'avatar', 'character', 'animal', 'creature'])
  const bodyParts = new Set([
    'body', 'torso', 'head', 'face', 'shape', 'shell', 'wrapper',
    'container', 'core', 'form', 'silhouette', 'frame', 'figure'
  ])
  const faceParts = new Set(['eye', 'eyes', 'ocular', 'pupil', 'mouth', 'lips', 'smile', 'nose', 'snout', 'cheek', 'cheeks', 'face'])
  const tokenSets = classNames.map(classTokens)
  const hasPetBody = tokenSets.some((tokens) => (
    [...petSubjects].some((token) => tokens.has(token))
      && [...bodyParts].some((token) => tokens.has(token))
  ))
  const hasFacePart = tokenSets.some((tokens) => [...faceParts].some((token) => tokens.has(token)))
  return hasPetBody && hasFacePart
}

function verifySinglePetRenderer(rootDir, context = {}) {
  const errors = []
  const miniprogramDir = path.join(rootDir, 'miniprogram')
  let registeredPages = context.registeredPages
  let registeredComponents = context.registeredComponents
  if (!Array.isArray(registeredPages)) {
    const projectResult = verifyProject(rootDir)
    errors.push(...projectResult.errors)
    registeredPages = collectRegisteredPagePaths(rootDir, projectResult.pages, errors)
  }
  if (!Array.isArray(registeredComponents)) {
    registeredComponents = collectRegisteredComponentClosure(rootDir, registeredPages, errors)
  }
  const surfaces = [
    ...registeredPages.map((page) => ({ basePath: path.join(miniprogramDir, page), relativeBase: page })),
    ...registeredComponents.map((component) => ({
      basePath: component.basePath,
      relativeBase: path.relative(miniprogramDir, component.basePath).split(path.sep).join('/')
    }))
  ]
  const allowedOnboardingAssets = new Set([
    '/assets/companion/companion-neutral.png',
    '/assets/companion/companion-breathe.png'
  ])

  for (const surface of surfaces) {
    const wxml = readSource(`${surface.basePath}.wxml`, errors)
    const js = readSource(`${surface.basePath}.js`, errors)
    const wxss = readSource(`${surface.basePath}.wxss`, errors)
    const isPetAvatar = surface.relativeBase === 'components/pet-avatar/pet-avatar'
    const isOnboarding = surface.relativeBase === 'pages/onboarding/onboarding'

    if (!isPetAvatar && [wxml, js, wxss].some((source) => source.includes('/assets/pet/avatar-v2/'))) {
      errors.push(`Direct pet-avatar asset outside shared renderer: ${surface.relativeBase}`)
    }
    const importsLayerManifest = /(?:pet-avatar-assets|\bPET_LAYER_ASSETS\b)/.test(js)
    const bindsLayerManifest = tokenizeWxmlElements(wxml).some((element) => {
      if (element.tagName !== 'image') return false
      const binding = element.attributeMap.src.match(/^\{\{\s*([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\s*\}\}$/)
      if (!binding) return false
      const objectName = binding[1].toLowerCase()
      const layerName = binding[2]
      return PET_LAYER_BINDING_KEYS.has(layerName)
        || (layerName === 'fallback' && /(?:asset|layer|pet|avatar)/.test(objectName))
    })
    if (!isPetAvatar && (importsLayerManifest || bindsLayerManifest)) {
      errors.push(`Pet layer manifest outside shared renderer: ${surface.relativeBase}`)
    }

    const legacyPattern = /\/assets\/companion\/companion-[^\s'"`]+?\.png/g
    const wxmlLegacyReferences = wxml.match(legacyPattern) || []
    const jsLegacyReferences = js.match(legacyPattern) || []
    const wxssLegacyReferences = wxss.match(legacyPattern) || []
    const legacyReferences = [...wxmlLegacyReferences, ...jsLegacyReferences, ...wxssLegacyReferences]
    if (isOnboarding) {
      const illustrationNodes = tokenizeWxmlElements(wxml).filter((element) => (
        element.tagName === 'image' && allowedOnboardingAssets.has(element.attributeMap.src)
      ))
      const allowedReferences = illustrationNodes.map((element) => element.attributeMap.src)
      if (jsLegacyReferences.length > 0
        || wxssLegacyReferences.length > 0
        || wxmlLegacyReferences.length !== allowedReferences.length
        || wxmlLegacyReferences.some((reference) => !allowedOnboardingAssets.has(reference))) {
        errors.push(`Legacy companion asset outside documented onboarding illustration: ${surface.relativeBase}`)
      }
      if (illustrationNodes.some((element) => element.hasInteraction || element.hasInteractiveAncestor)) {
        errors.push(`Interactive onboarding companion illustration: ${surface.relativeBase}`)
      }
    } else if (legacyReferences.length > 0) {
      errors.push(`Legacy companion asset outside onboarding illustration: ${surface.relativeBase}`)
    }

    if (!isPetAvatar && containsReplacementPetAnatomy(wxml, wxss)) {
      errors.push(`Replacement pet anatomy renderer outside shared component: ${surface.relativeBase}`)
    }
  }

  return { ok: errors.length === 0, errors }
}

function normalizePrototypeManifest(rootDir, prototypeManifest, errors) {
  let entries
  if (Array.isArray(prototypeManifest)) {
    entries = prototypeManifest.map((entry) => (Array.isArray(entry) ? entry : [entry && entry.file, entry && entry.sha256]))
  } else if (prototypeManifest && typeof prototypeManifest === 'object') {
    entries = Object.entries(prototypeManifest)
  } else {
    errors.push('Prototype manifest must be an object or an entry array')
    return new Map()
  }
  const normalized = new Map()
  const rootPath = path.resolve(rootDir)
  const prototypeRoot = path.resolve(rootDir, 'prototypes', 'mvp')
  for (const [file, sha256] of entries) {
    const isNormalized = typeof file === 'string'
      && file === path.posix.normalize(file)
      && !path.posix.isAbsolute(file)
      && !file.includes('\\')
      && file.startsWith('prototypes/mvp/')
      && file.endsWith('.png')
    const resolved = isNormalized ? path.resolve(rootPath, file) : null
    if (!isNormalized || !isWithinDirectory(resolved, rootPath) || !isWithinDirectory(resolved, prototypeRoot)) {
      errors.push(`Invalid prototype manifest path: ${String(file)}`)
      continue
    }
    if (!/^[a-f0-9]{64}$/i.test(sha256 || '')) {
      errors.push(`Invalid prototype SHA-256: ${file}`)
      continue
    }
    if (normalized.has(file)) {
      errors.push(`Duplicate prototype manifest path: ${file}`)
      continue
    }
    normalized.set(file, sha256.toLowerCase())
  }
  return normalized
}

function verifyPrototypeIntegrity(rootDir, prototypeManifest = ACCEPTED_PROTOTYPE_PNGS) {
  const errors = []
  const prototypeRoot = path.join(rootDir, 'prototypes', 'mvp')
  const expectedManifest = normalizePrototypeManifest(rootDir, prototypeManifest, errors)
  const actualFiles = listFiles(prototypeRoot, errors, 'prototype assets')
    .filter((filePath) => path.extname(filePath).toLowerCase() === '.png')
    .map((filePath) => path.relative(rootDir, filePath).split(path.sep).join('/'))
    .sort()
  const expectedFiles = [...expectedManifest.keys()].sort()
  const expectedSet = new Set(expectedFiles)
  const actualSet = new Set(actualFiles)
  for (const file of expectedFiles) {
    if (!actualSet.has(file)) errors.push(`Missing accepted prototype asset: ${file}`)
  }
  for (const file of actualFiles) {
    if (!expectedSet.has(file)) errors.push(`Unexpected prototype asset: ${file}`)
  }
  const assets = []
  for (const file of expectedFiles) {
    const filePath = path.join(rootDir, file)
    try {
      const stat = fs.lstatSync(filePath)
      if (stat.isSymbolicLink()) continue
      const sha256 = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')
      assets.push({ file, sha256 })
      if (sha256 !== expectedManifest.get(file)) errors.push(`Prototype SHA-256 mismatch: ${file}`)
    } catch (error) {
      if (error.code !== 'ENOENT') errors.push(`Unable to hash prototype asset: ${file} (${error.message})`)
    }
  }
  return { ok: errors.length === 0, errors, assets, expectedFiles }
}

function verifyPackageSize(rootDir) {
  const miniprogramDir = path.join(rootDir, 'miniprogram')
  const errors = []
  const appConfig = readJson(path.join(miniprogramDir, 'app.json'), errors)
  let ignoreUploadUnusedFiles = false
  try {
    const projectConfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'project.config.json'), 'utf8'))
    ignoreUploadUnusedFiles = projectConfig && projectConfig.setting && projectConfig.setting.ignoreUploadUnusedFiles === true
  } catch (error) {}
  const registeredMainPageDirectories = new Set(
    (appConfig && Array.isArray(appConfig.pages) ? appConfig.pages : [])
      .filter((page) => typeof page === 'string' && page.startsWith('pages/'))
      .map((page) => path.posix.dirname(page))
  )
  const files = listFiles(miniprogramDir, errors, 'mini-program package').filter((filePath) => {
    if (!ignoreUploadUnusedFiles) return true
    const relative = path.relative(miniprogramDir, filePath).split(path.sep).join('/')
    if (!relative.startsWith('pages/')) return true
    const segments = relative.split('/')
    if (segments.length < 3) return true
    return registeredMainPageDirectories.has(segments.slice(0, 2).join('/'))
  })
  const subpackageRoots = (appConfig && Array.isArray(appConfig.subPackages) ? appConfig.subPackages : [])
    .map((subpackage) => subpackage && subpackage.root)
    .filter((root) => typeof root === 'string' && root.length > 0)
    .map((root) => root.replace(/^\/+|\/+$/g, ''))
    .sort((left, right) => right.length - left.length)
  const packageBytes = { main: 0 }
  for (const root of subpackageRoots) packageBytes[root] = 0
  let totalBytes = 0
  for (const filePath of files) {
    try {
      const bytes = fs.statSync(filePath).size
      const relative = path.relative(miniprogramDir, filePath).split(path.sep).join('/')
      const subpackageRoot = subpackageRoots.find((root) => relative === root || relative.startsWith(`${root}/`))
      packageBytes[subpackageRoot || 'main'] += bytes
      totalBytes += bytes
    } catch (error) {
      errors.push(`Unable to measure package file: ${filePath} (${error.message})`)
    }
  }
  for (const [packageName, bytes] of Object.entries(packageBytes)) {
    const isMain = packageName === 'main'
    const maxBytes = isMain ? MAX_MAIN_PACKAGE_BYTES : MAX_SINGLE_PACKAGE_BYTES
    if (bytes > maxBytes) {
      const label = isMain ? 'Main package' : `Subpackage ${packageName}`
      const budget = isMain ? '1.8 MiB minus 8 KiB headroom budget' : '1.8 MiB safety budget'
      errors.push(`${label} exceeds ${budget}: ${bytes} bytes`)
    }
  }
  if (totalBytes > MAX_TOTAL_PACKAGE_BYTES) {
    errors.push(`Mini-program total package exceeds 20 MiB: ${totalBytes} bytes`)
  }
  return { ok: errors.length === 0, errors, totalBytes, packageBytes, files }
}

function scanMiniProgram(rootDir, options = {}) {
  const errors = []
  const inspectMiniProgram = options.inspectMiniProgram !== false
  const prototypeResult = verifyPrototypeIntegrity(rootDir, options.prototypeManifest || ACCEPTED_PROTOTYPE_PNGS)
  errors.push(...prototypeResult.errors)
  if (!inspectMiniProgram) {
    return {
      ok: errors.length === 0,
      errors,
      registeredPages: [],
      registeredComponents: [],
      missingRequiredCopy: [],
      missingLocalClearPages: [],
      missingOnboardingGuideAction: false,
      forbiddenCopy: [],
      legacyLanguageCopy: [],
      assets: [],
      prototypeAssets: prototypeResult.assets,
      packageBytes: 0,
      mainPackageBytes: 0,
      totalPackageBytes: 0
    }
  }

  const projectResult = verifyProject(rootDir)
  errors.push(...projectResult.errors)
  const registeredPages = projectResult.pages
  if (JSON.stringify(registeredPages) !== JSON.stringify(EXPECTED_PAGES)) {
    errors.push('miniprogram/app.json must match the expected offline page membership and order')
  }
  const componentsDir = path.join(rootDir, 'miniprogram', 'components')
  let actualComponentNames = []
  try {
    actualComponentNames = fs.readdirSync(componentsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
  } catch (error) {
    errors.push(`Unable to inspect components directory: ${componentsDir} (${error.message})`)
  }
  const registeredSurfacePages = collectRegisteredPagePaths(rootDir, registeredPages, errors)
  if (JSON.stringify(registeredSurfacePages) !== JSON.stringify(EXPECTED_RELEASE_PAGES)) {
    errors.push('Registered page inventory must match expected release page membership and order')
  }
  const registeredComponentBundles = collectRegisteredComponentClosure(rootDir, registeredSurfacePages, errors)
  const registeredComponents = registeredComponentBundles.map((component) => component.name)
  const expectedComponents = [...EXPECTED_COMPONENTS].sort()
  if (JSON.stringify(actualComponentNames) !== JSON.stringify(expectedComponents)) {
    errors.push('Component directory inventory must match expected release component membership')
  }
  if (JSON.stringify(registeredComponents) !== JSON.stringify(expectedComponents)) {
    errors.push('Registered components must match expected release component membership')
  }
  const componentResult = verifyComponents(rootDir, expectedComponents)
  errors.push(...componentResult.errors)
  const rendererResult = verifySinglePetRenderer(rootDir, {
    registeredPages: registeredSurfacePages,
    registeredComponents: registeredComponentBundles
  })
  errors.push(...rendererResult.errors)
  const sources = collectRegisteredSources(rootDir, registeredSurfacePages, registeredComponentBundles, errors)
  const renderedWxml = sources
    .filter((entry) => entry.filePath.endsWith('.wxml'))
    .map((entry) => entry.source.replace(/<!--[\s\S]*?-->/g, ''))
    .join('\n')
  const missingRequiredCopy = REQUIRED_BOUNDARY_COPY.filter((copy) => !renderedWxml.includes(copy))
  for (const copy of missingRequiredCopy) errors.push(`Missing required boundary copy: ${copy}`)
  const missingLocalClearPages = LOCAL_CLEAR_PAGES.filter((page) => {
    const suffix = path.join('miniprogram', `${page}.wxml`)
    const source = sources.find((entry) => entry.filePath.endsWith(suffix))
    return !source || !hasLocalClearAction(source.source)
  })
  for (const page of missingLocalClearPages) errors.push(`Missing local clear action: ${page}`)
  const onboardingSuffix = path.join('miniprogram', 'pages/onboarding/onboarding.wxml')
  const onboardingSource = sources.find((entry) => entry.filePath.endsWith(onboardingSuffix))
  const missingOnboardingGuideAction = !onboardingSource
    || !hasAction(onboardingSource.source, '跳过引导', 'onSkipGuide')
  if (missingOnboardingGuideAction) errors.push('Missing actionable onboarding guide skip')
  const forbiddenCopy = [...new Set(sources.flatMap((entry) => {
    const isWxml = entry.filePath.endsWith('.wxml')
    return detectForbiddenControlCopy(isWxml ? entry.source : '', isWxml ? '' : entry.source)
  }))].sort()
  for (const copy of forbiddenCopy) errors.push(`Forbidden available UI control: ${copy}`)
  const legacyLanguageCopy = [...new Set(sources.flatMap((entry) => {
    const visibleStrings = entry.filePath.endsWith('.wxml')
      ? [entry.source.replace(/<!--[\s\S]*?-->/g, '')]
      : extractJsStringLiterals(entry.source)
    return OUTDATED_USER_VISIBLE_COPY.filter((copy) => visibleStrings.some((value) => value.includes(copy)))
  }))].sort()
  for (const copy of legacyLanguageCopy) errors.push(`Outdated user-facing language: ${copy}`)
  const assetResult = verifyVisualAssets(rootDir)
  errors.push(...assetResult.errors)
  const assetFiles = listFiles(path.join(rootDir, 'miniprogram', 'assets'), errors, 'mini-program package')
    .filter((filePath) => path.extname(filePath).toLowerCase() === '.png')
    .map((filePath) => path.relative(rootDir, filePath).split(path.sep).join('/'))
    .sort()
  const expectedAssetFiles = assetResult.assets.map((asset) => asset.file).sort()
  if (JSON.stringify(assetFiles) !== JSON.stringify(expectedAssetFiles)) {
    errors.push('miniprogram/assets must contain exactly the expected generated release PNG assets')
  }
  const packageResult = verifyPackageSize(rootDir)
  errors.push(...packageResult.errors)
  const scienceResult = verifyScienceLibrary(rootDir)
  errors.push(...scienceResult.errors)
  return {
    ok: errors.length === 0,
    errors,
    registeredPages: registeredSurfacePages,
    registeredComponents,
    missingRequiredCopy,
    missingLocalClearPages,
    missingOnboardingGuideAction,
    forbiddenCopy,
    legacyLanguageCopy,
    assets: assetResult.assets,
    prototypeAssets: prototypeResult.assets,
    packageBytes: packageResult.totalBytes,
    packageBreakdown: packageResult.packageBytes,
    mainPackageBytes: packageResult.packageBytes.main,
    totalPackageBytes: packageResult.totalBytes,
    scienceStages: scienceResult.stageCount,
    scienceArticles: scienceResult.articleCount,
    scienceSources: scienceResult.sourceCount,
    scienceArticlesExisting: scienceResult.existingArticleCount,
    scienceArticlesNew: scienceResult.newArticleCount,
    scienceArticleTopicsNew: scienceResult.newArticleTopicCounts,
    scienceSearchDocuments: scienceResult.searchDocumentCount,
    scienceSearchSections: scienceResult.searchSectionCount
  }
}

function verifyScienceLibrary(rootDir) {
  const errors = []
  let stageCount = 0
  let articleCount = 0
  let sourceCount = 0
  let existingArticleCount = 0
  let newArticleCount = 0
  let newArticleTopicCounts = {}
  let searchDocumentCount = 0
  let searchSectionCount = 0
  let sourceSectionCount = 0
  try {
    const indexPath = path.join(rootDir, 'miniprogram/content/science/index.js')
    const sourcesPath = path.join(rootDir, 'miniprogram/content/science/science-sources.js')
    const awarenessPath = path.join(rootDir, 'miniprogram/subpackages/breast-awareness/content.js')
    const libraryPath = path.join(rootDir, 'miniprogram/subpackages/science-library/content/index.js')
    const searchIndexPath = path.join(rootDir, 'miniprogram/subpackages/science-library/generated/search-index.js')
    const library = require(indexPath)
    const { SCIENCE_SOURCES } = require(sourcesPath)
    const { getAwarenessArticles } = require(awarenessPath)
    const { getScienceLibraryArticles } = require(libraryPath)
    const { SEARCH_INDEX } = require(searchIndexPath)
    stageCount = library.STAGE_SCIENCE_PACKS.length
    const articles = library.STAGE_SCIENCE_PACKS.flatMap((pack) => pack.articles)
    const awarenessArticles = getAwarenessArticles()
    const newArticles = getScienceLibraryArticles()
    articleCount = articles.length
    sourceCount = Object.keys(SCIENCE_SOURCES).length
    existingArticleCount = articles.length + awarenessArticles.length
    newArticleCount = newArticles.length
    newArticleTopicCounts = Object.fromEntries(
      [...new Set(newArticles.map((article) => article.topicId))]
        .sort()
        .map((topicId) => [topicId, newArticles.filter((article) => article.topicId === topicId).length])
    )
    searchDocumentCount = Array.isArray(SEARCH_INDEX) ? SEARCH_INDEX.length : 0
    const sourceArticles = [...articles, ...awarenessArticles, ...newArticles]
    sourceSectionCount = sourceArticles.reduce((count, article) => (
      count + (Array.isArray(article && article.sections) ? article.sections.length : 0)
    ), 0)
    searchSectionCount = Array.isArray(SEARCH_INDEX)
      ? SEARCH_INDEX.reduce((count, document) => (
          count + (Array.isArray(document && document.sections) ? document.sections.length : 0)
        ), 0)
      : 0
    if (stageCount !== 8) errors.push(`Science library must contain exactly 8 stage packs: ${stageCount}`)
    if (articleCount !== 61) errors.push(`Science library must contain exactly 61 articles: ${articleCount}`)
    if (new Set(articles.map((article) => article.articleId)).size !== 61) errors.push('Science article IDs must be unique')
    if (sourceCount !== 30) errors.push(`Science source registry must contain exactly 30 sources: ${sourceCount}`)
    if (Object.values(SCIENCE_SOURCES).some((source) => !/^https:\/\//.test(source.url))) errors.push('Science source URLs must all use HTTPS')
    if (articles.some((article) => article.reviewStatus !== 'published')) errors.push('Runtime science packs must expose published articles only')
    if (existingArticleCount !== 77) errors.push(`Existing public science inventory must contain exactly 77 articles: ${existingArticleCount}`)
    if (newArticleCount !== 13) errors.push(`New science library must contain exactly 13 articles: ${newArticleCount}`)
    if (JSON.stringify(newArticleTopicCounts) !== JSON.stringify(EXPECTED_NEW_SCIENCE_TOPIC_COUNTS)) {
      errors.push(`New science library topic counts must match approved inventory: ${JSON.stringify(newArticleTopicCounts)}`)
    }
    if (searchDocumentCount !== 90) errors.push(`Generated science search index must contain exactly 90 documents: ${searchDocumentCount}`)
    if (searchSectionCount !== sourceSectionCount) {
      errors.push(`Generated science search sections must match source authority: ${searchSectionCount} !== ${sourceSectionCount}`)
    }
  } catch (error) {
    errors.push(`Unable to verify science library: ${error.message}`)
  }
  return {
    ok: errors.length === 0,
    errors,
    stageCount,
    articleCount,
    sourceCount,
    existingArticleCount,
    newArticleCount,
    newArticleTopicCounts,
    searchDocumentCount,
    searchSectionCount,
    sourceSectionCount
  }
}

function verifyJourneyPages(rootDir) {
  const projectResult = verifyProject(rootDir)
  const errors = [...projectResult.errors]
  if (JSON.stringify(projectResult.pages) !== JSON.stringify(EXPECTED_PAGES)) {
    errors.push('miniprogram/app.json must match the expected offline page membership and order')
  }
  const registeredPages = collectRegisteredPagePaths(rootDir, projectResult.pages, errors)
  if (JSON.stringify(registeredPages) !== JSON.stringify(EXPECTED_RELEASE_PAGES)) {
    errors.push('Registered page inventory must match expected release page membership and order')
  }

  const journeyFile = path.join(rootDir, 'miniprogram/pages/journey/journey.wxml')
  const journeyLogicFile = path.join(rootDir, 'miniprogram/pages/journey/journey.js')
  const detailFile = path.join(rootDir, 'miniprogram/pages/stage-detail/stage-detail.wxml')
  const progressFile = path.join(rootDir, 'miniprogram/pages/progress/progress.wxml')
  const calendarFile = path.join(rootDir, 'miniprogram/pages/treatment-calendar/treatment-calendar.wxml')
  const recordFile = path.join(rootDir, 'miniprogram/pages/treatment-record/treatment-record.wxml')
  const recordDetailFile = path.join(rootDir, 'miniprogram/pages/treatment-record-detail/treatment-record-detail.wxml')
  const companionFile = path.join(rootDir, 'miniprogram/pages/companion/companion.wxml')
  const scienceFile = path.join(rootDir, 'miniprogram/pages/science-article/science-article.wxml')
  const requiredJourneyCopy = ['慢慢走，也是在向前', '查看这个阶段', '记录今天的一小步', '我想被陪一会儿', '了解这一站']
  const requiredDetailCopy = [
    '平台阶段说明',
    '先了解这一站',
    '可离线阅读',
    'scienceDisclaimer'
  ]
  for (const [filePath, requiredCopy] of [[journeyFile, requiredJourneyCopy], [detailFile, requiredDetailCopy]]) {
    try {
      const source = fs.readFileSync(filePath, 'utf8')
      const inspectableSource = filePath === journeyFile
        ? `${source}\n${fs.readFileSync(journeyLogicFile, 'utf8')}`
        : source
      for (const copy of requiredCopy) {
        if (!inspectableSource.includes(copy)) errors.push(`Missing required journey copy: ${copy}`)
      }
      if (filePath === detailFile && /加入小组|立即进群|医生排名|用药剂量|治疗方案推荐/.test(source)) {
        errors.push('stage detail includes unavailable group or medical recommendation copy')
      }
    } catch (error) {
      errors.push(`Unable to inspect journey page: ${filePath}`)
    }
  }
  try {
    const sharedScienceFile = path.join(rootDir, 'miniprogram/components/science-article-view/science-article-view.wxml')
    const scienceSource = `${fs.readFileSync(scienceFile, 'utf8')}\n${fs.readFileSync(sharedScienceFile, 'utf8')}`
    for (const copy of ['一般健康科普', '先看一分钟', '可以向医护团队询问什么', '公开来源', '资料整理复核', '延伸阅读', '请和自己的医疗团队一起确认']) {
      if (!scienceSource.includes(copy)) errors.push(`Missing science article copy: ${copy}`)
    }
    if (/rich-text|web-view|立即购买|专家审核/.test(scienceSource)) errors.push('Science article page includes prohibited remote, commercial or fake-review UI')
  } catch (error) {
    errors.push(`Unable to inspect science article page: ${error}`)
  }
  try {
    const progressSource = fs.readFileSync(progressFile, 'utf8')
    if (!progressSource.includes('正在打开新的记录页')) errors.push('Legacy progress route must explain its compatibility redirect')
    if (/<(?:input|textarea|form)\b|bindtap="onSave"/.test(progressSource)) errors.push('Legacy progress route must not retain a writable form')
  } catch (error) {
    errors.push(`Unable to inspect progress page: ${error}`)
  }
  try {
    const calendarSource = fs.readFileSync(calendarFile, 'utf8')
    const recordSource = fs.readFileSync(recordFile, 'utf8')
    const detailSource = fs.readFileSync(recordDetailFile, 'utf8')
    for (const copy of ['治疗记录', '回到今天', '新增记录或未来安排', 'active="record"']) {
      if (!calendarSource.includes(copy)) errors.push(`Missing treatment calendar copy: ${copy}`)
    }
    for (const copy of ['这些内容只保存在当前设备', '不代表治疗建议', '保存这条记录']) {
      if (!recordSource.includes(copy)) errors.push(`Missing treatment record boundary: ${copy}`)
    }
    if (!/maxlength="500"/.test(recordSource)) errors.push('Treatment record text must keep its 500-character bound')
    for (const copy of ['只保存在当前设备', '修改这条记录', '删除记录']) {
      if (!detailSource.includes(copy)) errors.push(`Missing treatment record detail copy: ${copy}`)
    }
  } catch (error) {
    errors.push(`Unable to inspect treatment record pages: ${error}`)
  }
  try {
    const companionStateFile = path.join(rootDir, 'miniprogram/domain/companion-state.js')
    const companionSource = `${fs.readFileSync(companionFile, 'utf8')}\n${fs.readFileSync(companionStateFile, 'utf8')}`
    for (const copy of ['我在这里陪你', '先陪自己慢慢呼吸', '12356']) {
      if (!companionSource.includes(copy)) errors.push(`Missing companion safety copy: ${copy}`)
    }
    if (/<(?:input|textarea|form)\b|治疗方案|医生排名|保证/.test(companionSource)) {
      errors.push('companion includes unavailable input or medical promise content')
    }
  } catch (error) {
    errors.push(`Unable to inspect companion page: ${error}`)
  }
  return { ok: errors.length === 0, errors, pages: registeredPages }
}

function parsePng(filePath, limits = {}) {
  const sourceBytes = fs.statSync(filePath).size
  if (sourceBytes >= MAX_ASSET_BYTES) throw new Error('PNG source exceeds 300 KiB budget')
  const file = fs.readFileSync(filePath)
  if (file.length < 33 || !file.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('not a PNG file')
  }

  const maxWidth = limits.maxWidth || MAX_PNG_WIDTH
  const maxHeight = limits.maxHeight || MAX_PNG_HEIGHT
  const ihdrLength = file.readUInt32BE(8)
  const ihdrType = file.subarray(12, 16).toString('ascii')
  if (ihdrLength !== 13 || ihdrType !== 'IHDR') throw new Error('invalid IHDR chunk')
  const width = file.readUInt32BE(16)
  const height = file.readUInt32BE(20)
  const bitDepth = file[24]
  const colorType = file[25]
  const interlace = file[28]
  if (!width || !height || width > maxWidth || height > maxHeight) {
    throw new Error('PNG dimensions exceed safe bounds')
  }
  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error('expected non-interlaced 8-bit RGBA PNG')
  }
  const stride = width * 4
  const expectedRawBytes = height * (stride + 1)

  let offset = 33
  const idat = []
  let hasIend = false

  while (offset + 12 <= file.length) {
    const length = file.readUInt32BE(offset)
    const type = file.subarray(offset + 4, offset + 8).toString('ascii')
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd > file.length - 4) throw new Error('truncated PNG chunk')
    const data = file.subarray(dataStart, dataEnd)
    if (type === 'IDAT') idat.push(data)
    if (type === 'IEND') {
      hasIend = true
      break
    }
    offset = dataEnd + 4
  }

  if (!idat.length || !hasIend) throw new Error('missing PNG image data or IEND chunk')
  let raw
  try {
    raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expectedRawBytes })
  } catch (error) {
    throw new Error(`invalid PNG compressed data or output exceeds scanline limit: ${error.message}`)
  }
  if (raw.length !== expectedRawBytes) throw new Error('unexpected PNG scanline length')

  let previous = Buffer.alloc(stride)
  const corners = []
  let visiblePixels = 0
  for (let rowIndex = 0, inputOffset = 0; rowIndex < height; rowIndex += 1) {
    const filter = raw[inputOffset]
    inputOffset += 1
    const row = Buffer.alloc(stride)
    for (let column = 0; column < stride; column += 1) {
      const value = raw[inputOffset + column]
      const left = column >= 4 ? row[column - 4] : 0
      const up = previous[column]
      const upLeft = column >= 4 ? previous[column - 4] : 0
      if (filter === 0) row[column] = value
      else if (filter === 1) row[column] = (value + left) & 255
      else if (filter === 2) row[column] = (value + up) & 255
      else if (filter === 3) row[column] = (value + Math.floor((left + up) / 2)) & 255
      else if (filter === 4) {
        const estimate = left + up - upLeft
        const leftDistance = Math.abs(estimate - left)
        const upDistance = Math.abs(estimate - up)
        const upLeftDistance = Math.abs(estimate - upLeft)
        const paeth = leftDistance <= upDistance && leftDistance <= upLeftDistance ? left : (upDistance <= upLeftDistance ? up : upLeft)
        row[column] = (value + paeth) & 255
      } else throw new Error(`unsupported PNG filter: ${filter}`)
    }
    if (rowIndex === 0 || rowIndex === height - 1) {
      corners.push(row[3], row[stride - 1])
    }
    for (let alphaOffset = 3; alphaOffset < stride; alphaOffset += 4) {
      if (row[alphaOffset] >= 16) visiblePixels += 1
    }
    previous = row
    inputOffset += stride
  }

  return { width, height, colorType, corners, visibleRatio: visiblePixels / (width * height) }
}

function verifyVisualAssets(rootDir) {
  const expectations = [
    { file: 'miniprogram/assets/companion/companion-neutral.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/companion/companion-breathe.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/leaf-plant.png', maxWidth: 160, maxHeight: 160 },
    { file: 'miniprogram/assets/pet/warm-lamp.png', maxWidth: 160, maxHeight: 160 },
    { file: 'miniprogram/assets/pet/moon-cushion.png', maxWidth: 160, maxHeight: 160 },
    { file: 'miniprogram/assets/pet/scarf-pin.png', maxWidth: 160, maxHeight: 160 },
    { file: 'miniprogram/assets/pet/room/compact-desk-vase-v3.png', maxWidth: 160, maxHeight: 160 },
    { file: 'miniprogram/assets/pet/room/wall-pegboard-v3.png', maxWidth: 160, maxHeight: 160 },
    { file: 'miniprogram/assets/pet/room/open-fridge-v3.png', maxWidth: 160, maxHeight: 160 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-body.png', maxWidth: 320, maxHeight: 320, minVisibleRatio: 0.08 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-head.png', maxWidth: 320, maxHeight: 320, minVisibleRatio: 0.08 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-ear-left.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-ear-right.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-arm-left.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-arm-right.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-eyes-open.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-eyes-closed.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-mouth-neutral.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-mouth-smile.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-mouth-concerned.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-cheeks.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-scarf.png', maxWidth: 320, maxHeight: 320 },
    { file: 'miniprogram/assets/pet/avatar-v2/pet-static-fallback.png', maxWidth: 320, maxHeight: 320, minVisibleRatio: 0.15 },
    { file: 'miniprogram/assets/botanicals/corner-sage.png', maxWidth: 640, maxHeight: 360 }
  ]
  const errors = []
  const assets = []
  let totalBytes = 0
  for (const expectation of expectations) {
    const filePath = path.join(rootDir, expectation.file)
    let stat
    try {
      stat = fs.lstatSync(filePath)
    } catch (error) {
      errors.push(`Missing visual asset: ${filePath}`)
      continue
    }
    if (stat.isSymbolicLink()) {
      errors.push(`Symlink not allowed in mini-program package: ${filePath}`)
      continue
    }
    const bytes = stat.size
    totalBytes += bytes
    if (bytes >= MAX_ASSET_BYTES) {
      errors.push(`Asset exceeds 300 KiB: ${expectation.file}`)
      continue
    }
    try {
      const png = parsePng(filePath, expectation)
      assets.push({ file: expectation.file, bytes, width: png.width, height: png.height, visibleRatio: png.visibleRatio })
      if (png.width > expectation.maxWidth || png.height > expectation.maxHeight) {
        errors.push(`Oversized dimensions: ${expectation.file} is ${png.width}x${png.height}`)
      }
      if (png.corners.some((alpha) => alpha !== 0)) {
        errors.push(`Asset must have transparent corners: ${expectation.file}`)
      }
      if (expectation.minVisibleRatio && png.visibleRatio < expectation.minVisibleRatio) {
        errors.push(`Visible coverage below ${Math.round(expectation.minVisibleRatio * 100)}%: ${expectation.file}`)
      }
    } catch (error) {
      errors.push(`Invalid visual asset: ${expectation.file} (${error.message})`)
    }
  }
  if (totalBytes >= 900 * 1024) errors.push(`Visual asset total exceeds 900 KiB: ${totalBytes}`)
  return { ok: errors.length === 0, errors, assets, totalBytes }
}

if (require.main === module) {
  const rootDir = path.resolve(__dirname, '..')
  const result = scanMiniProgram(rootDir)
  console.log(`pages=${result.registeredPages.length}`)
  console.log(`components=${result.registeredComponents.length}`)
  console.log(`assets=${result.assets.length}`)
  console.log(`package_bytes=${result.packageBytes}`)
  console.log(`main_package_bytes=${result.mainPackageBytes}`)
  console.log(`total_package_bytes=${result.totalPackageBytes}`)
  for (const [packageName, bytes] of Object.entries(result.packageBreakdown || {}).sort(([left], [right]) => left.localeCompare(right))) {
    if (packageName !== 'main') console.log(`subpackage=${packageName} bytes=${bytes}`)
  }
  console.log(`science_stages=${result.scienceStages}`)
  console.log(`science_articles=${result.scienceArticles}`)
  console.log(`science_sources=${result.scienceSources}`)
  console.log(`science_articles_existing=${result.scienceArticlesExisting}`)
  console.log(`science_articles_new=${result.scienceArticlesNew}`)
  console.log(`science_article_topics_new=${Object.entries(result.scienceArticleTopicsNew || {}).map(([topicId, count]) => `${topicId}:${count}`).join(',')}`)
  console.log(`science_search_documents=${result.scienceSearchDocuments}`)
  console.log(`science_search_sections=${result.scienceSearchSections}`)
  console.log(`prototype_assets=${result.prototypeAssets.length}`)
  for (const asset of result.assets) {
    console.log(`asset=${asset.file} bytes=${asset.bytes} dimensions=${asset.width}x${asset.height}`)
  }
  for (const error of result.errors) console.error(`ERROR=${error}`)
  console.log(`RESULT=${result.ok ? 'PASS' : 'FAIL'}`)
  if (!result.ok) process.exitCode = 1
}

module.exports = {
  ACCEPTED_PROTOTYPE_PNGS,
  FORBIDDEN_UI_CONTROL_COPY,
  REQUIRED_BOUNDARY_COPY,
  extractJsStringLiterals,
  tokenizeWxmlElements,
  parsePng,
  scanMiniProgram,
  verifyComponents,
  verifyJourneyPages,
  verifyPackageSize,
  verifyProject,
  verifyScienceLibrary,
  verifySinglePetRenderer,
  verifyPrototypeIntegrity,
  verifyVisualAssets
}
