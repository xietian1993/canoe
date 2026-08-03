const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { startNetworkStatusMonitor } = require('../../services/network-status')

function createPrivacyPageDefinition(options) {
  const getWxApi = options && typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)

  return {
    data: {
      networkNotice: '',
      contractNotice: ''
    },

    onLoad() {
      this._stopNetworkMonitor = startNetworkStatusMonitor(getWxApi(), (networkNotice) => {
        this.setData({ networkNotice })
      })
    },

    onUnload() {
      if (typeof this._stopNetworkMonitor === 'function') this._stopNetworkMonitor()
    },

    onOpenOfficialContract() {
      const wxApi = getWxApi()
      if (!wxApi || typeof wxApi.openPrivacyContract !== 'function') {
        this.setData({ contractNotice: '当前微信版本暂时不能打开平台隐私指引，请更新微信后重试；本页的数据说明仍然有效。' })
        return
      }
      try {
        wxApi.openPrivacyContract({
          success: () => this.setData({ contractNotice: '' }),
          fail: () => this.setData({ contractNotice: '平台隐私指引暂时没有打开，请检查网络后重试；你仍可阅读本页说明。' })
        })
      } catch (error) {
        this.setData({ contractNotice: '平台隐私指引暂时没有打开，请稍后重试；你仍可阅读本页说明。' })
      }
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createPrivacyPageDefinition()))

module.exports = { createPrivacyPageDefinition }
