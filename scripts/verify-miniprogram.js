const fs = require('node:fs')
const path = require('node:path')

const APP_ID = 'wx1aae55cd7207f6fe'
const PAGE_EXTENSIONS = ['.js', '.json', '.wxml', '.wxss']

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

if (require.main === module) {
  const result = verifyProject(path.resolve(__dirname, '..'))
  console.log(`pages=${result.pages.length}`)
  for (const error of result.errors) console.error(`ERROR=${error}`)
  console.log(`RESULT=${result.ok ? 'PASS' : 'FAIL'}`)
  if (!result.ok) process.exitCode = 1
}

module.exports = { verifyProject }
