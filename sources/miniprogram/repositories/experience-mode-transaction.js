function success(data) {
  return { ok: true, data }
}

function failure(code, message, details = {}) {
  return { ok: false, error: { code, message, ...details } }
}

function isMissing(value) {
  return value === undefined || value === null || value === ''
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function rawSnapshot(storage, key, cloneValue) {
  try {
    if (!storage || typeof storage.get !== 'function') throw new Error('Storage adapter is unavailable')
    const value = storage.get(key)
    return {
      ok: true,
      data: { present: !isMissing(value), value: isMissing(value) ? null : cloneValue(value) }
    }
  } catch {
    return failure('STORAGE_READ_FAILED', '暂时没能读取使用方向，请重新加载。')
  }
}

function restoreSnapshot(storage, key, snapshot, cloneValue) {
  try {
    if (!storage || typeof storage.set !== 'function' || typeof storage.remove !== 'function') {
      throw new Error('Storage adapter is unavailable')
    }
    if (snapshot.present) storage.set(key, cloneValue(snapshot.value))
    else storage.remove(key)
    const restored = storage.get(key)
    if (snapshot.present ? !sameValue(restored, snapshot.value) : !isMissing(restored)) {
      throw new Error('Rollback verification failed')
    }
    return true
  } catch {
    return false
  }
}

function controlledFailure(value, fallbackCode, fallbackMessage) {
  return value && value.ok === false && value.error && typeof value.error.message === 'string'
    ? value
    : failure(fallbackCode, fallbackMessage)
}

async function runExperienceModeTransaction(options) {
  const {
    storage, storageKeys, cloneValue, normalizeMode, isValidStageId,
    isValidStoredMode, readMode, readProfile, write, now, input, finalize
  } = options
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return failure('INVALID_EXPERIENCE_MODE', '请选择有效的使用方向。')
  }
  const expected = normalizeMode(input.expectedMode)
  if (!expected.ok) return expected
  const requested = normalizeMode(input.mode)
  if (!requested.ok) return requested
  if (requested.data === 'care-journey' && !isValidStageId(input.stageId)) {
    return failure('INVALID_STAGE', '请选择有效的当前阶段。')
  }
  if (requested.data === 'awareness' && input.stageId !== undefined) {
    return failure('INVALID_STAGE', '日常关注切换不会修改治疗阶段。')
  }
  const currentMode = readMode()
  if (!currentMode.ok) return currentMode
  if (currentMode.data !== expected.data) {
    return failure('MODE_SWITCH_CONFLICT', '使用方向已经变化，请重新加载后再试。')
  }
  const modeSnapshot = rawSnapshot(storage, storageKeys.experienceMode, cloneValue)
  if (!modeSnapshot.ok) return modeSnapshot
  const profileSnapshot = rawSnapshot(storage, storageKeys.profile, cloneValue)
  if (!profileSnapshot.ok) return profileSnapshot

  let timestamp
  try {
    timestamp = now()
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) throw new Error('Clock returned an invalid timestamp')
  } catch {
    return failure('STORAGE_WRITE_FAILED', '使用方向没有保存成功，请再试一次。')
  }
  let wroteMode = false
  let wroteProfile = false

  async function rollback(cause) {
    let rollbackOk = true
    if (wroteProfile) {
      rollbackOk = restoreSnapshot(storage, storageKeys.profile, profileSnapshot.data, cloneValue) && rollbackOk
    }
    if (wroteMode) {
      rollbackOk = restoreSnapshot(storage, storageKeys.experienceMode, modeSnapshot.data, cloneValue) && rollbackOk
    }
    if (!rollbackOk) {
      return failure(
        'MODE_SWITCH_ROLLBACK_FAILED',
        '切换失败且未能恢复原设置，本机状态可能不一致；请重新加载，资料不会被清除。',
        {
          rollbackFailed: true,
          causeCode: cause && cause.error && cause.error.code ? cause.error.code : 'MODE_SWITCH_FAILED'
        }
      )
    }
    return controlledFailure(cause, 'MODE_SWITCH_FAILED', '暂时没有切换成功，原使用方向已保留。')
  }

  try {
    const storedMode = modeSnapshot.data.present && isValidStoredMode(modeSnapshot.data.value)
      ? modeSnapshot.data.value
      : null
    wroteMode = true
    const modeWrite = write(storageKeys.experienceMode, {
      schemaVersion: 1,
      mode: requested.data,
      createdAt: storedMode ? storedMode.createdAt : timestamp,
      updatedAt: timestamp
    })
    if (!modeWrite.ok) return rollback(modeWrite)

    if (requested.data === 'care-journey') {
      wroteProfile = true
      const stageWrite = write(storageKeys.profile, { stageId: input.stageId })
      if (!stageWrite.ok) return rollback(stageWrite)
    }

    const verifiedMode = readMode()
    if (!verifiedMode.ok) return rollback(verifiedMode)
    if (verifiedMode.data !== requested.data) {
      return rollback(failure('MODE_READ_BACK_MISMATCH', '暂时没能确认使用方向，请重新加载。'))
    }
    const verifiedProfile = readProfile()
    if (!verifiedProfile.ok) return rollback(verifiedProfile)
    const oldStage = profileSnapshot.data.present ? profileSnapshot.data.value.stageId : null
    const expectedStage = requested.data === 'care-journey' ? input.stageId : oldStage
    if (verifiedProfile.data.stageId !== expectedStage) {
      return rollback(failure('STAGE_READ_BACK_MISMATCH', '暂时没能确认当前阶段，请重新加载。'))
    }

    if (typeof finalize === 'function') {
      let finalResult
      try {
        finalResult = await finalize()
      } catch {
        finalResult = failure('MODE_SWITCH_FINALIZE_FAILED', '暂时没有切换成功，原使用方向已保留。')
      }
      if (!finalResult || finalResult.ok !== true) return rollback(finalResult)
    }
    return success({ mode: requested.data, stageId: verifiedProfile.data.stageId })
  } catch {
    return rollback(failure('STORAGE_WRITE_FAILED', '使用方向没有保存成功，请再试一次。'))
  }
}

module.exports = { runExperienceModeTransaction }
