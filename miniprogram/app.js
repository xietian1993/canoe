const cloudConfig = require('./config/cloud')

App({
  onLaunch() {
    if (!cloudConfig.supportGroupCloudEnabled || typeof wx === 'undefined' || !wx.cloud) return
    const options = { traceUser: true }
    if (cloudConfig.envId) options.env = cloudConfig.envId
    try {
      wx.cloud.init(options)
    } catch (error) {
      // The support-group repository will surface a calm retry message.
    }
  }
})
