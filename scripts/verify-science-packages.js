const fs = require('node:fs')
const path = require('node:path')

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const MAX_ASSET_BYTES = 300 * 1024
const MAX_PACKAGE_BYTES = 2 * 1024 * 1024
const WARN_PACKAGE_BYTES = Math.floor(1.8 * 1024 * 1024)

function toPosix(filePath) {
  return filePath.split(path.sep).join('/')
}

function listFiles(directory, errors, scope) {
  const files = []
  function visit(current) {
    let entries
    try {
      const stat = fs.lstatSync(current)
      if (stat.isSymbolicLink()) {
        errors.push(`Symlink not allowed in ${scope}: ${current}`)
        return
      }
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch (error) {
      errors.push(`Unable to inspect ${scope}: ${current} (${error.message})`)
      return
    }
    for (const entry of entries) {
      const entryPath = path.join(current, entry.name)
      if (entry.isSymbolicLink()) errors.push(`Symlink not allowed in ${scope}: ${entryPath}`)
      else if (entry.isDirectory()) visit(entryPath)
      else if (entry.isFile()) files.push(entryPath)
    }
  }
  visit(directory)
  return files.sort()
}

function inspectSciencePng(filePath) {
  const bytes = fs.statSync(filePath).size
  if (bytes >= MAX_ASSET_BYTES) throw new Error('asset exceeds 300 KiB')
  const file = fs.readFileSync(filePath)
  if (file.length < 33 || !file.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('not a PNG file')
  if (file.readUInt32BE(8) !== 13 || file.subarray(12, 16).toString('ascii') !== 'IHDR') throw new Error('invalid IHDR chunk')
  const width = file.readUInt32BE(16)
  const height = file.readUInt32BE(20)
  const bitDepth = file[24]
  const colorType = file[25]
  const interlace = file[28]
  if (width !== 640 || height !== 480) throw new Error(`expected 640x480, got ${width}x${height}`)
  if (bitDepth !== 8 || ![3, 6].includes(colorType) || interlace !== 0) throw new Error('expected non-interlaced 8-bit indexed or RGBA PNG')
  return { bytes, width, height, colorType }
}

function verifySciencePackages(rootDir) {
  const errors = []
  const warnings = []
  const miniprogramDir = path.join(rootDir, 'miniprogram')
  let manifest
  let packageRoots
  try {
    const scienceManifest = require(path.join(miniprogramDir, 'content/science/science-illustrations'))
    manifest = Object.values(scienceManifest.SCIENCE_ILLUSTRATIONS)
    packageRoots = Object.keys(scienceManifest.STAGE_PACKAGE_ROOT).map((stageId) => `subpackages/science-${stageId}`)
  } catch (error) {
    return { ok: false, errors: [`Unable to load science illustration manifest: ${error.message}`], warnings, stageCount: 0, assetCount: 0, packages: [], mainPackageScienceAssets: [] }
  }

  let appConfig = null
  try {
    appConfig = JSON.parse(fs.readFileSync(path.join(miniprogramDir, 'app.json'), 'utf8'))
  } catch (error) {
    errors.push(`Unable to read app.json: ${error.message}`)
  }
  const configuredRoots = appConfig && Array.isArray(appConfig.subPackages)
    ? appConfig.subPackages.map((entry) => entry && entry.root).filter(Boolean)
    : []
  const configuredScienceRoots = configuredRoots.filter((root) => /^subpackages\/science-/.test(root))
  if (configuredScienceRoots.length !== 8 || new Set(configuredScienceRoots).size !== 8) {
    errors.push(`app.json must register exactly eight unique science subpackages: ${configuredScienceRoots.length}`)
  }
  for (const root of packageRoots) {
    if (configuredScienceRoots.filter((item) => item === root).length !== 1) errors.push(`Science subpackage must be registered exactly once: ${root}`)
  }

  if (manifest.length !== 61) errors.push(`Science illustration manifest must contain exactly 61 entries: ${manifest.length}`)
  const expectedFiles = new Set()
  const basenameSet = new Set()
  const packageAssetCounts = new Map(packageRoots.map((root) => [root, 0]))
  for (const item of manifest) {
    const expectedSrc = `/subpackages/science-${item.stageId}/assets/${item.articleId}.png`
    if (item.reviewStatus !== 'approved') errors.push(`Science illustration is not approved: ${item.articleId}`)
    if (item.src !== expectedSrc) errors.push(`Science illustration is outside its stage package: ${item.articleId}`)
    const relative = item.src.replace(/^\//, '')
    expectedFiles.add(relative)
    basenameSet.add(`${item.articleId}.png`)
    const packageRoot = `subpackages/science-${item.stageId}`
    packageAssetCounts.set(packageRoot, (packageAssetCounts.get(packageRoot) || 0) + 1)
    const filePath = path.join(miniprogramDir, relative)
    try {
      inspectSciencePng(filePath)
    } catch (error) {
      errors.push(`Invalid science illustration ${relative}: ${error.message}`)
    }
  }

  const actualScienceAssets = []
  for (const packageRoot of packageRoots) {
    const assetDir = path.join(miniprogramDir, packageRoot, 'assets')
    for (const filePath of listFiles(assetDir, errors, 'science assets')) {
      if (path.extname(filePath).toLowerCase() === '.png') actualScienceAssets.push(toPosix(path.relative(miniprogramDir, filePath)))
      else errors.push(`Unexpected non-PNG science asset: ${toPosix(path.relative(miniprogramDir, filePath))}`)
    }
  }
  const actualSet = new Set(actualScienceAssets)
  for (const expected of expectedFiles) if (!actualSet.has(expected)) errors.push(`Missing science illustration: ${expected}`)
  for (const actual of actualSet) if (!expectedFiles.has(actual)) errors.push(`Unreferenced science illustration: ${actual}`)
  if (actualSet.size !== 61) errors.push(`Science package assets must contain exactly 61 PNG files: ${actualSet.size}`)

  const allPngs = listFiles(miniprogramDir, errors, 'mini-program PNG inventory')
    .filter((filePath) => path.extname(filePath).toLowerCase() === '.png')
  const mainPackageScienceAssets = allPngs
    .map((filePath) => toPosix(path.relative(miniprogramDir, filePath)))
    .filter((relative) => !relative.startsWith('subpackages/'))
    .filter((relative) => /(^|\/)science(?:-|\/)/.test(relative) || basenameSet.has(path.posix.basename(relative)))
    .sort()
  for (const relative of mainPackageScienceAssets) errors.push(`Science illustration must not be stored in the main package: ${relative}`)

  const packages = packageRoots.map((root) => {
    const files = listFiles(path.join(miniprogramDir, root), errors, 'science subpackage')
    const bytes = files.reduce((total, filePath) => total + fs.statSync(filePath).size, 0)
    if (bytes >= MAX_PACKAGE_BYTES) errors.push(`Science subpackage exceeds 2 MiB: ${root} (${bytes} bytes)`)
    else if (bytes >= WARN_PACKAGE_BYTES) warnings.push(`Science subpackage is above 1.8 MiB warning threshold: ${root} (${bytes} bytes)`)
    return { root, bytes, assetCount: packageAssetCounts.get(root) || 0 }
  })

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stageCount: packageRoots.length,
    assetCount: actualSet.size,
    packages,
    mainPackageScienceAssets
  }
}

if (require.main === module) {
  const result = verifySciencePackages(path.resolve(__dirname, '..'))
  console.log(`science_stages=${result.stageCount}`)
  console.log(`science_assets=${result.assetCount}`)
  for (const item of result.packages) console.log(`science_package=${item.root} bytes=${item.bytes} assets=${item.assetCount}`)
  for (const warning of result.warnings) console.warn(`WARN=${warning}`)
  for (const error of result.errors) console.error(`ERROR=${error}`)
  console.log(`RESULT=${result.ok ? 'PASS' : 'FAIL'}`)
  if (!result.ok) process.exitCode = 1
}

module.exports = {
  MAX_PACKAGE_BYTES,
  WARN_PACKAGE_BYTES,
  inspectSciencePng,
  verifySciencePackages
}
