// Growth levels are derived from the irreversible record count and cached so
// future releases can add same-level rewards without asking users to replay data.
const PET_LEVEL_THRESHOLDS = Object.freeze([
  0, 1, 3, 5, 8, 10, 12, 18, 22, 28,
  36, 45, 56, 70, 85, 102, 120, 142, 168, 200
])

function normalizeRecordCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0
}

function isValidPetLevel(value) {
  return Number.isSafeInteger(value) && value >= 1 && value <= 10000
}

function normalizePetLevel(value) {
  return isValidPetLevel(value) ? value : 1
}

function derivePetLevel(recordCount) {
  const count = normalizeRecordCount(recordCount)
  let level = 1
  PET_LEVEL_THRESHOLDS.forEach((threshold, index) => {
    if (count >= threshold) level = index + 1
  })
  return level
}

function effectivePetLevel(recordCount, cachedLevel) {
  return Math.max(derivePetLevel(recordCount), normalizePetLevel(cachedLevel))
}

module.exports = {
  PET_LEVEL_THRESHOLDS,
  normalizeRecordCount,
  isValidPetLevel,
  normalizePetLevel,
  derivePetLevel,
  effectivePetLevel
}
