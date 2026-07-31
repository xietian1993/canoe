const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')

const APP_ID = 'wx1aae55cd7207f6fe'
const PAGE_EXTENSIONS = ['.js', '.json', '.wxml', '.wxss']
const COMPONENT_EXTENSIONS = ['.js', '.json', '.wxml', '.wxss']
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

function readJson(filePath, errors) {
  try {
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
    return { ok: false, errors, pages: [] }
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

  if (appConfig && !Array.isArray(appConfig.pages)) {
    errors.push('miniprogram/app.json pages must be an array')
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

  return { ok: errors.length === 0, errors, pages }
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
  }

  return { ok: errors.length === 0, errors }
}

function parsePng(filePath) {
  const file = fs.readFileSync(filePath)
  if (!file.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('not a PNG file')
  }

  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  let interlace = 0
  const idat = []

  while (offset + 12 <= file.length) {
    const length = file.readUInt32BE(offset)
    const type = file.subarray(offset + 4, offset + 8).toString('ascii')
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > file.length) throw new Error('truncated PNG chunk')
    const data = file.subarray(dataStart, dataEnd)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
      interlace = data[12]
    }
    if (type === 'IDAT') idat.push(data)
    if (type === 'IEND') break
    offset = dataEnd + 4
  }

  if (!width || !height || !idat.length) throw new Error('missing PNG image data')
  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error('expected non-interlaced 8-bit RGBA PNG')
  }
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = width * 4
  if (raw.length !== height * (stride + 1)) throw new Error('unexpected PNG scanline length')

  let previous = Buffer.alloc(stride)
  const corners = []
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
    previous = row
    inputOffset += stride
  }

  return { width, height, colorType, corners }
}

function verifyVisualAssets(rootDir) {
  const expectations = [
    { file: 'miniprogram/assets/companion/companion-neutral.png', maxWidth: 512, maxHeight: 512 },
    { file: 'miniprogram/assets/companion/companion-breathe.png', maxWidth: 512, maxHeight: 512 },
    { file: 'miniprogram/assets/botanicals/corner-sage.png', maxWidth: 640, maxHeight: 360 }
  ]
  const errors = []
  const assets = []
  let totalBytes = 0
  for (const expectation of expectations) {
    const filePath = path.join(rootDir, expectation.file)
    if (!fs.existsSync(filePath)) {
      errors.push(`Missing visual asset: ${filePath}`)
      continue
    }
    const bytes = fs.statSync(filePath).size
    totalBytes += bytes
    try {
      const png = parsePng(filePath)
      assets.push({ file: expectation.file, bytes, width: png.width, height: png.height })
      if (png.width > expectation.maxWidth || png.height > expectation.maxHeight) {
        errors.push(`Oversized dimensions: ${expectation.file} is ${png.width}x${png.height}`)
      }
      if (png.corners.some((alpha) => alpha !== 0)) {
        errors.push(`Asset must have transparent corners: ${expectation.file}`)
      }
    } catch (error) {
      errors.push(`Invalid visual asset: ${expectation.file} (${error.message})`)
    }
    if (bytes >= 300 * 1024) errors.push(`Asset exceeds 300 KiB: ${expectation.file}`)
  }
  if (totalBytes >= 900 * 1024) errors.push(`Visual asset total exceeds 900 KiB: ${totalBytes}`)
  return { ok: errors.length === 0, errors, assets, totalBytes }
}

if (require.main === module) {
  const rootDir = path.resolve(__dirname, '..')
  const projectResult = verifyProject(rootDir)
  const componentResult = verifyComponents(rootDir, ['state-panel', 'privacy-card', 'bottom-nav', 'companion-card', 'stage-path'])
  const assetResult = verifyVisualAssets(rootDir)
  const errors = [...projectResult.errors, ...componentResult.errors, ...assetResult.errors]
  console.log(`pages=${projectResult.pages.length}`)
  for (const asset of assetResult.assets) {
    console.log(`asset=${asset.file} bytes=${asset.bytes} dimensions=${asset.width}x${asset.height}`)
  }
  for (const error of errors) console.error(`ERROR=${error}`)
  console.log(`RESULT=${errors.length === 0 ? 'PASS' : 'FAIL'}`)
  if (errors.length > 0) process.exitCode = 1
}

module.exports = { verifyComponents, verifyProject, verifyVisualAssets }
