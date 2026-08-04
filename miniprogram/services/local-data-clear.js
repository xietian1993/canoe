const CLEAR_LOCAL_ERROR = '未能确认全部本机数据已清除；部分数据可能已经移除，你可以再试一次。'
const CLEAR_CONFIRM_CONTENT = '这会删除当前设备上的治疗阶段、隐私同意、治疗方案和周期日历、完成反馈状态、治疗日历记录、未来安排、电子宠物的名字、成长和陪伴记录、自定义感受标签、最近一次陪伴感受和全部私密记录，也会清理迁移和同步状态、操作引导状态、宠物互动提示状态、常用选项及旧版本留下的本机名单。删除后无法恢复；已经由你加入手机系统日历中的事项不会自动删除，需要在手机日历中自行调整。当前版本不上传跨用户数据，电子宠物资料也只保存在本机。'
const CLEAR_NAVIGATION_NOTICE = '本机数据已清除，请重新打开小程序返回欢迎页。'
const CLEAR_SUCCESS_NOTICE = '本机数据已清除，你可以从欢迎页重新开始。'
const PET_INTERACTION_HINT_KEY = 'canoe:v1:pet-interaction-hint-seen'

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function requestClearConfirmation(showModal) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (confirmed) => {
      if (settled) return
      settled = true
      resolve(confirmed)
    }
    if (typeof showModal !== 'function') {
      finish(false)
      return
    }
    try {
      const invocation = showModal({
        title: '清除本机数据？',
        content: CLEAR_CONFIRM_CONTENT,
        confirmText: '确认清除',
        confirmColor: '#B45D50',
        cancelText: '先保留',
        success: (result) => finish(Boolean(result && result.confirm === true)),
        fail: () => finish(false)
      })
      if (invocation === false) finish(false)
      else if (invocation && typeof invocation.then === 'function') {
        invocation.then(
          (result) => finish(Boolean(result && result.confirm === true)),
          () => finish(false)
        )
      }
    } catch (error) {
      finish(false)
    }
  })
}

function createLocalDataClearController(options) {
  const repository = options && options.repository
  const confirm = options && typeof options.confirm === 'function'
    ? options.confirm
    : async () => false
  const getWxApi = options && typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)

  function clearPetInteractionHint() {
    try {
      const wxApi = getWxApi()
      if (!wxApi || typeof wxApi.getStorageSync !== 'function' || typeof wxApi.removeStorageSync !== 'function') {
        return true
      }
      wxApi.removeStorageSync(PET_INTERACTION_HINT_KEY)
      const remaining = wxApi.getStorageSync(PET_INTERACTION_HINT_KEY)
      return remaining === undefined || remaining === null || remaining === ''
    } catch (error) {
      return false
    }
  }

  return {
    async run() {
      let confirmed = false
      try {
        confirmed = await confirm()
      } catch (error) {
        confirmed = false
      }
      if (!confirmed) return { ok: true, data: { cancelled: true } }
      try {
        if (!repository || typeof repository.clearLocalDemoData !== 'function') {
          return failure('STORAGE_WRITE_FAILED', CLEAR_LOCAL_ERROR)
        }
        const result = await repository.clearLocalDemoData()
        if (result && result.ok === true && clearPetInteractionHint()) return result
        return failure('STORAGE_WRITE_FAILED', CLEAR_LOCAL_ERROR)
      } catch (error) {
        return failure('STORAGE_WRITE_FAILED', CLEAR_LOCAL_ERROR)
      }
    }
  }
}

function requestReLaunch(reLaunch, url) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (succeeded) => {
      if (settled) return
      settled = true
      resolve(succeeded)
    }
    if (typeof reLaunch !== 'function') {
      finish(false)
      return
    }
    try {
      const invocation = reLaunch({
        url,
        success: () => finish(true),
        fail: () => finish(false)
      })
      if (invocation === false) finish(false)
      else if (invocation === true) finish(true)
      else if (invocation && typeof invocation.then === 'function') {
        invocation.then((result) => finish(result !== false), () => finish(false))
      }
    } catch (error) {
      finish(false)
    }
  })
}

module.exports = {
  CLEAR_CONFIRM_CONTENT,
  CLEAR_LOCAL_ERROR,
  CLEAR_NAVIGATION_NOTICE,
  CLEAR_SUCCESS_NOTICE,
  PET_INTERACTION_HINT_KEY,
  createLocalDataClearController,
  requestClearConfirmation,
  requestReLaunch
}
