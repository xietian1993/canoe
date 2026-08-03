const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { isStoredTreatmentReminder } = require('../../domain/treatment-reminder')
const { STAGES } = require('../../domain/stages')
const { TYPE_LABELS } = require('../../domain/treatment-calendar')
const { getTreatmentReminderRepository } = require('../../repositories/treatment-reminder-repository')
const {
  addReminderToPhoneCalendar,
  reminderFingerprint
} = require('../../services/phone-calendar-reminder')

const EDIT_ROUTE = '/pages/treatment-reminder/treatment-reminder'
const RECORD_ROUTE = '/pages/treatment-record/treatment-record'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'

const ALARM_LABELS = Object.freeze({
  0: '到时间提醒',
  1800: '提前 30 分钟',
  7200: '提前 2 小时',
  86400: '提前 1 天'
})

function safeResult(result, fallbackMessage) {
  if (result && result.ok === true) return result
  if (result && result.error && typeof result.error.message === 'string') return result
  return { ok: false, error: { code: 'REQUEST_FAILED', message: fallbackMessage } }
}

function nonemptyField(label, value) {
  return typeof value === 'string' && value.trim() ? { label, value } : null
}

function buildDisplayFields(reminder) {
  const fields = []
  if (reminder.eventType === 'medication') {
    const dose = [reminder.details.doseValue, reminder.details.doseUnit].filter(Boolean).join(' ')
    fields.push(nonemptyField('计划用量', dose), nonemptyField('使用方式', reminder.details.route))
  } else if (reminder.eventType === 'examination') {
    fields.push(nonemptyField('检查地点或医院', reminder.details.hospital))
  } else if (reminder.eventType === 'treatment') {
    fields.push(nonemptyField('次数或疗程标记', reminder.details.sessionLabel), nonemptyField('治疗地点或医院', reminder.details.hospital))
  } else if (reminder.eventType === 'surgery') {
    fields.push(nonemptyField('手术地点或医院', reminder.details.hospital))
  }
  return fields.filter(Boolean)
}

function presentReminder(reminder, now = Date.now()) {
  const stage = STAGES.find((item) => item.id === reminder.stageId)
  return {
    title: reminder.labelSnapshot,
    typeLabel: TYPE_LABELS[reminder.eventType],
    statusLabel: reminder.scheduledAt <= now ? '时间已到 · 待确认' : '未来安排',
    dateTimeLabel: `${reminder.localDate} · ${reminder.localTime}`,
    stageLabel: stage ? stage.label : '',
    fields: buildDisplayFields(reminder),
    note: reminder.note,
    alarmLabel: ALARM_LABELS[reminder.alarmOffsetSeconds] || ''
  }
}

function calendarRecoveryFor(deviceMeta) {
  if (!deviceMeta || typeof deviceMeta.calendarState !== 'string') return null
  const states = {
    added: {
      kind: 'added',
      title: '已经交给手机日历',
      message: '请到手机日历中确认这项安排。之后修改或取消本机安排，不会自动修改手机日历中的事项。',
      primaryAction: 'none',
      secondaryHint: '如果没有收到提醒，可以检查 iPhone“设置 → 通知 → 日历”是否允许通知。'
    },
    denied: {
      kind: 'permission',
      title: '还差一步日历权限',
      message: '这项安排仍已保存在轻舟陪伴。需要时可先打开小程序设置；也可以前往 iPhone“设置 → 隐私与安全性 → 日历 → 微信”允许访问。',
      primaryAction: 'settings',
      secondaryHint: '开启后回到这里，再点一次“加入手机日历并提醒”。'
    },
    unsupported: {
      kind: 'unsupported',
      title: '当前版本暂时无法加入日历',
      message: '本机安排已经保留，可以更新微信后再试，也可以先在轻舟陪伴的记录日历中查看。',
      primaryAction: 'none',
      secondaryHint: ''
    },
    failed: {
      kind: 'failed',
      title: '这次还没有加入手机日历',
      message: '本机安排和填写内容都已保留，可以检查系统日历权限后重新尝试。',
      primaryAction: 'retry',
      secondaryHint: '如果反复失败，可先更新微信，并确认 iPhone 已允许微信访问日历。'
    }
  }
  return states[deviceMeta.calendarState] || null
}

function createTreatmentReminderDetailController(options = {}) {
  const repository = options.repository
  const now = typeof options.now === 'function' ? options.now : Date.now

  return {
    async load(reminderId) {
      try {
        if (!repository || typeof repository.getReminder !== 'function') throw new Error('Repository unavailable')
        const result = safeResult(await repository.getReminder(reminderId), '暂时没能读取这项安排，请重新打开。')
        if (!result.ok) return result
        if (!isStoredTreatmentReminder(result.data) || result.data.deletedAt !== null) {
          return { ok: false, error: { code: 'REMINDER_UNAVAILABLE', message: '这项安排现在无法显示。' } }
        }
        let deviceMeta = null
        if (typeof repository.getDeviceMeta === 'function') {
          const metaResult = safeResult(await repository.getDeviceMeta(reminderId), '暂时没能读取手机日历状态。')
          if (metaResult.ok) deviceMeta = metaResult.data
          else if (metaResult.error.code !== 'NOT_FOUND') return metaResult
        }
        return {
          ok: true,
          data: {
            reminder: result.data,
            display: presentReminder(result.data, now()),
            deviceMeta
          }
        }
      } catch (error) {
        return { ok: false, error: { code: 'REQUEST_FAILED', message: '暂时没能读取这项安排，请重新打开。' } }
      }
    }
  }
}

function callWx(method, options) {
  try {
    if (typeof wx !== 'undefined' && typeof wx[method] === 'function') {
      wx[method](options)
      return true
    }
  } catch (error) {
    return false
  }
  return false
}

function modalConfirmation(options) {
  return new Promise((resolve) => {
    if (typeof wx === 'undefined' || typeof wx.showModal !== 'function') {
      resolve(false)
      return
    }
    wx.showModal({
      ...options,
      success: (result) => resolve(Boolean(result?.confirm)),
      fail: () => resolve(false)
    })
  })
}

function openMiniProgramSettings() {
  return new Promise((resolve) => {
    if (typeof wx === 'undefined' || typeof wx.openSetting !== 'function') {
      resolve(false)
      return
    }
    try {
      wx.openSetting({ success: () => resolve(true), fail: () => resolve(false) })
    } catch (error) {
      resolve(false)
    }
  })
}

function createTreatmentReminderDetailPageDefinition(options = {}) {
  const getRepository = typeof options.getTreatmentReminderRepository === 'function'
    ? options.getTreatmentReminderRepository
    : getTreatmentReminderRepository
  const addToPhoneCalendar = typeof options.addToPhoneCalendar === 'function'
    ? options.addToPhoneCalendar
    : addReminderToPhoneCalendar
  const confirmCancel = typeof options.confirmCancel === 'function'
    ? options.confirmCancel
    : (hasPhoneEvent) => modalConfirmation({
        title: '取消这项本机安排？',
        content: hasPhoneEvent
          ? '取消后会从轻舟陪伴的日历中移除。已经加入手机系统日历的事项不会自动删除，请按需到手机日历中调整。'
          : '取消后会从轻舟陪伴的未来安排中移除。',
        confirmText: '确认取消',
        confirmColor: '#A65C52',
        cancelText: '先保留'
      })
  const confirmReAdd = typeof options.confirmReAdd === 'function'
    ? options.confirmReAdd
    : () => modalConfirmation({
        title: '再次添加到手机日历？',
        content: '手机日历中可能已经有这项安排，再次添加可能产生重复事项。',
        confirmText: '仍然添加',
        cancelText: '先不添加'
      })
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (value) => callWx('navigateTo', value)
  const redirectTo = typeof options.redirectTo === 'function' ? options.redirectTo : (value) => callWx('redirectTo', value)
  const openSetting = typeof options.openSetting === 'function' ? options.openSetting : openMiniProgramSettings

  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      actionError: '',
      actionMessage: '',
      isAddingCalendar: false,
      isCancelling: false,
      reminder: null,
      display: null,
      deviceMeta: null,
      calendarRecovery: null,
      notificationHelpVisible: false
    },

    onLoad(query = {}) {
      this._reminderId = typeof query.reminderId === 'string' ? query.reminderId : ''
    },

    onShow() {
      if (this._reminderId) this.loadDetail()
      else this.setData({ viewState: 'error', errorMessage: '没有找到要查看的未来安排。' })
    },

    onHide() { this._loadToken = (this._loadToken || 0) + 1 },
    onUnload() { this._loadToken = (this._loadToken || 0) + 1 },

    async loadDetail() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', errorMessage: '', actionError: '' })
      const result = await createTreatmentReminderDetailController({ repository: getRepository() }).load(this._reminderId)
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      this.setData({
        viewState: 'ready',
        ...result.data,
        calendarRecovery: calendarRecoveryFor(result.data.deviceMeta),
        notificationHelpVisible: false
      })
    },

    onRetry() { this.loadDetail() },

    onEdit() {
      if (this.data.reminder?.status !== 'active') return
      navigateTo({ url: `${EDIT_ROUTE}?reminderId=${encodeURIComponent(this.data.reminder.reminderId)}` })
    },

    onConvertToRecord() {
      if (!this.data.reminder?.reminderId) return
      navigateTo({ url: `${RECORD_ROUTE}?reminderId=${encodeURIComponent(this.data.reminder.reminderId)}` })
    },

    async onAddToPhoneCalendar() {
      if (this.data.isAddingCalendar || !this.data.reminder) return
      const fingerprint = reminderFingerprint(this.data.reminder)
      if (this.data.deviceMeta?.calendarState === 'added' && this.data.deviceMeta.addedFingerprint === fingerprint) {
        const confirmed = await confirmReAdd()
        if (!confirmed) return
      }
      this.setData({ isAddingCalendar: true, actionError: '', actionMessage: '' })
      const nativeResult = await addToPhoneCalendar(this.data.reminder)
      if (!nativeResult.ok) {
        this.setData({ isAddingCalendar: false, actionError: nativeResult.error.message })
        return nativeResult
      }
      const saved = safeResult(
        await getRepository().saveDeviceMeta(this.data.reminder.reminderId, nativeResult.data),
        '手机日历状态暂时没有保存，请再试一次。'
      )
      if (!saved.ok) {
        this.setData({ isAddingCalendar: false, actionError: saved.error.message })
        return saved
      }
      const messages = {
        added: '已经交给手机系统日历，请到手机日历中确认提醒。',
        denied: '尚未获得手机日历权限。你仍可在轻舟陪伴中查看这项安排。',
        unsupported: '当前微信或设备暂不支持写入手机日历，本机安排已经保留。',
        failed: '这次没有加入手机日历，本机安排仍然保留。'
      }
      this.setData({
        isAddingCalendar: false,
        deviceMeta: saved.data,
        calendarRecovery: calendarRecoveryFor(saved.data),
        notificationHelpVisible: false,
        actionMessage: messages[saved.data.calendarState] || ''
      })
      return saved
    },

    async onOpenMiniProgramSettings() {
      const opened = await openSetting()
      this.setData({
        actionMessage: opened
          ? '已经打开微信设置页。设置完成后回到这里，再试一次加入手机日历。'
          : '暂时没能直接打开设置页，可以按上面的 iPhone 设置路径手动开启。'
      })
      return opened
    },

    onShowNotificationHelp() {
      this.setData({ notificationHelpVisible: true })
    },

    onRetryPhoneCalendar() {
      if (typeof this.onAddToPhoneCalendar === 'function') return this.onAddToPhoneCalendar()
      return undefined
    },

    async onCancel() {
      if (this.data.isCancelling || !this.data.reminder) return
      const hasPhoneEvent = this.data.deviceMeta?.calendarState === 'added'
      if (!await confirmCancel(hasPhoneEvent)) return
      this.setData({ isCancelling: true, actionError: '' })
      const result = safeResult(
        await getRepository().cancelReminder(this.data.reminder.reminderId, this.data.reminder.revision),
        '没有取消成功，请再试一次。'
      )
      if (!result.ok) {
        this.setData({ isCancelling: false, actionError: result.error.message })
        return result
      }
      redirectTo({ url: `${CALENDAR_ROUTE}?date=${encodeURIComponent(this.data.reminder.localDate)}` })
      return result
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createTreatmentReminderDetailPageDefinition()))

module.exports = {
  ALARM_LABELS,
  CALENDAR_ROUTE,
  EDIT_ROUTE,
  RECORD_ROUTE,
  buildDisplayFields,
  calendarRecoveryFor,
  createTreatmentReminderDetailController,
  createTreatmentReminderDetailPageDefinition,
  presentReminder
}
