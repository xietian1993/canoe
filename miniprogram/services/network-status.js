const OFFLINE_NOTICE = '当前网络不可用；旅程、记录和陪伴仍可在本机使用，隐私协议与反馈请联网后再试。'
const UNKNOWN_NOTICE = '暂时无法确认网络状态；本机功能仍可使用，需要联网的操作请稍后重试。'

function startNetworkStatusMonitor(wxApi, onNotice) {
  if (!wxApi || typeof onNotice !== 'function') return () => {}
  const update = (connected) => onNotice(connected === false ? OFFLINE_NOTICE : '')
  const listener = (result) => update(Boolean(result && result.isConnected))

  try {
    if (typeof wxApi.getNetworkType === 'function') {
      wxApi.getNetworkType({
        success: (result) => update(Boolean(result && result.networkType && result.networkType !== 'none')),
        fail: () => onNotice(UNKNOWN_NOTICE)
      })
    }
    if (typeof wxApi.onNetworkStatusChange === 'function') wxApi.onNetworkStatusChange(listener)
  } catch (error) {
    onNotice(UNKNOWN_NOTICE)
  }

  return () => {
    try {
      if (typeof wxApi.offNetworkStatusChange === 'function') wxApi.offNetworkStatusChange(listener)
    } catch (error) {
      // Listener cleanup remains best-effort when the native runtime is closing.
    }
  }
}

module.exports = { OFFLINE_NOTICE, UNKNOWN_NOTICE, startNetworkStatusMonitor }
