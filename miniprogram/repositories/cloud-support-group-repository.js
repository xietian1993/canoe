function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function isResultEnvelope(value) {
  return Boolean(value)
    && typeof value === 'object'
    && (value.ok === true || value.ok === false)
}

function createCloudSupportGroupRepository(options) {
  const wxApi = options && options.wxApi
  const functionName = options && options.functionName

  function call(action, payload) {
    return new Promise((resolve) => {
      if (!wxApi || !wxApi.cloud || typeof wxApi.cloud.callFunction !== 'function' || !functionName) {
        resolve(failure('CLOUD_UNAVAILABLE', '云端安心小组暂时不可用，请稍后再试。'))
        return
      }
      let settled = false
      const finish = (value) => {
        if (settled) return
        settled = true
        resolve(value)
      }
      try {
        const maybePromise = wxApi.cloud.callFunction({
          name: functionName,
          data: Object.assign({ action }, payload || {}),
          success: (response) => {
            const result = response && response.result
            finish(isResultEnvelope(result)
              ? result
              : failure('CLOUD_RESPONSE_INVALID', '云端返回的数据不完整，请稍后再试。'))
          },
          fail: () => finish(failure('CLOUD_REQUEST_FAILED', '暂时没有连接到云端名单，请稍后再试。'))
        })
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then((response) => {
            const result = response && response.result
            finish(isResultEnvelope(result)
              ? result
              : failure('CLOUD_RESPONSE_INVALID', '云端返回的数据不完整，请稍后再试。'))
          }).catch(() => finish(failure('CLOUD_REQUEST_FAILED', '暂时没有连接到云端名单，请稍后再试。')))
        }
      } catch (error) {
        finish(failure('CLOUD_REQUEST_FAILED', '暂时没有连接到云端名单，请稍后再试。'))
      }
    })
  }

  return {
    supportGroupMode: 'cloud',
    getSupportGroupMembership() {
      return call('getSelf')
    },
    listSupportGroupMembers() {
      return call('list')
    },
    saveSupportGroupMembership(input) {
      return call('save', { membership: input })
    },
    leaveSupportGroupMembership() {
      return call('leave')
    }
  }
}

module.exports = { createCloudSupportGroupRepository }
