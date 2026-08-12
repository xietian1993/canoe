const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getWellnessRepository } = require('../../repositories/wellness-repository')
const { createWellnessConsentGuard } = require('../../services/wellness-consent-guard')
const {
  REMINDER_COPY,
  addDailyWellnessReminder,
  reminderFingerprint,
  reminderFingerprintMatches
} = require('../../services/wellness-phone-calendar')

const REMINDER_KINDS = new Set(['sleep', 'weight'])
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const OLD_REMINDER_GUIDANCE = '请先在手机系统日历删除旧提醒，再重新添加新的时间。'
const DISABLED_CALENDAR_GUIDANCE = '本机提醒已关闭；手机日历中的事项不会自动删除，请检查手机系统日历。'
const METADATA_UNCERTAIN_GUIDANCE = '手机日历中可能已添加，但本机状态没有保存成功。请先检查系统日历，也可仅重试保存状态。'

function success(data) { return { ok: true, data } }

function failure(code, message) { return { ok: false, error: { code, message } } }

function clone(value) { return JSON.parse(JSON.stringify(value)) }

function invoke(repository, method, args, fallback) {
  try {
    if (!repository || typeof repository[method] !== 'function') throw new Error('Repository unavailable')
    return Promise.resolve(repository[method](...args)).then((result) => (
      result && typeof result.ok === 'boolean' ? result : failure('REQUEST_FAILED', fallback)
    )).catch(() => failure('REQUEST_FAILED', fallback))
  } catch {
    return Promise.resolve(failure('REQUEST_FAILED', fallback))
  }
}

function reminderKey(kind) { return `${kind}Reminder` }

function preferencesInput(preferences) {
  return {
    preferredWeightUnit: preferences.preferredWeightUnit === 'jin' ? 'jin' : 'kg',
    sleepReminder: clone(preferences.sleepReminder),
    weightReminder: clone(preferences.weightReminder)
  }
}

function savedReminderDraft(kind, draft, stored) {
  const enabled = Boolean(draft.enabled)
  const time = TIME_PATTERN.test(draft.time) ? draft.time : stored.time
  const fingerprint = reminderFingerprint(kind, time)
  const existingFingerprint = stored.phoneCalendarFingerprint
  const existingState = stored.phoneCalendarState
  const calendarBecameUncertain = existingState === 'unknown'
    || (existingState === 'added' && (!enabled || !reminderFingerprintMatches(kind, time, existingFingerprint)))
  if (calendarBecameUncertain) {
    return {
      enabled,
      time,
      phoneCalendarFingerprint: existingFingerprint,
      phoneCalendarState: 'unknown'
    }
  }
  return {
    enabled,
    time,
    phoneCalendarFingerprint: existingFingerprint,
    phoneCalendarState: existingState
  }
}

function confirmationDetails(kind, reminder) {
  const label = kind === 'sleep' ? '记录睡眠' : '记录体重'
  const needsOldRemoval = reminder.phoneCalendarState === 'unknown'
  const prefix = needsOldRemoval ? `${OLD_REMINDER_GUIDANCE}\n\n` : ''
  return {
    kind,
    title: REMINDER_COPY[kind].title,
    time: reminder.time,
    repeatRule: '每天',
    needsOldRemoval,
    content: `${prefix}将“${label}”设为每天 ${reminder.time} 的手机日历提醒。确认后才会请求日历权限。`
  }
}

function requestPhoneCalendarConfirmation(details, wxApi) {
  return new Promise((resolve) => {
    if (!wxApi || typeof wxApi.showModal !== 'function') return resolve(false)
    try {
      wxApi.showModal({
        title: details.needsOldRemoval ? '确认已处理旧提醒？' : '添加到手机日历？',
        content: details.content,
        confirmText: '添加',
        cancelText: '暂不添加',
        success(result) { resolve(Boolean(result && result.confirm)) },
        fail() { resolve(false) }
      })
    } catch { resolve(false) }
  })
}

function deviceMessage(state) {
  if (state === 'denied') return '没有获得日历权限，本机设置已保留，可以开启权限后重试。'
  if (state === 'unsupported') return '当前设备暂不支持添加每日重复日历，本机设置已保留。'
  if (state === 'failed') return '这次没有添加成功，本机设置已保留，可以重试。'
  if (state === 'unknown') return OLD_REMINDER_GUIDANCE
  return ''
}

function calendarOperationMatches(kind, reminder, operation) {
  return Boolean(
    operation
      && operation.kind === kind
      && operation.enabled === true
      && reminder
      && reminder.enabled === true
      && reminder.time === operation.time
      && reminder.phoneCalendarState === 'unknown'
      && reminder.phoneCalendarFingerprint === operation.fingerprint
      && reminderFingerprint(kind, reminder.time) === operation.fingerprint
  )
}

function staleCalendarOperation(latest) {
  return {
    ...failure('CALENDAR_OPERATION_STALE', OLD_REMINDER_GUIDANCE),
    latest: clone(latest)
  }
}

function createWellnessRemindersPageDefinition(options = {}) {
  const getWellness = typeof options.getWellnessRepository === 'function' ? options.getWellnessRepository : getWellnessRepository
  const addReminder = typeof options.addDailyWellnessReminder === 'function' ? options.addDailyWellnessReminder : addDailyWellnessReminder
  const now = typeof options.now === 'function' ? options.now : Date.now
  const getWxApi = typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx === 'undefined' ? null : wx)
  const confirm = typeof options.confirmPhoneCalendar === 'function'
    ? options.confirmPhoneCalendar
    : (details) => requestPhoneCalendarConfirmation(details, getWxApi())
  const requireConsent = createWellnessConsentGuard(options)

  function queuePreferenceMutation(page, mutate, fallback) {
    const previous = page._preferenceWriteQueue || Promise.resolve()
    const operation = previous.then(async () => {
      const latest = await invoke(getWellness(), 'getPreferences', [], '暂时没能读取最新提醒设置。')
      if (!latest.ok) return latest
      const input = mutate(clone(latest.data))
      if (input && input.ok === false) return input
      return invoke(getWellness(), 'savePreferences', [input], fallback)
    })
    page._preferenceWriteQueue = operation.then(() => undefined, () => undefined)
    return operation
  }

  const definition = {
    data: {
      viewState: 'loading',
      sleepReminder: {
        enabled: false, time: '22:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added'
      },
      weightReminder: {
        enabled: false, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added'
      },
      hasUnsavedChanges: false,
      isSaving: false,
      saveMessage: '',
      inlineError: '',
      calendarStates: { sleep: 'not-added', weight: 'not-added' },
      calendarMessages: { sleep: '', weight: '' },
      calendarRetryable: { sleep: false, weight: false },
      calendarMetadataPending: { sleep: false, weight: false },
      calendarSyncing: { sleep: false, weight: false }
    },

    onLoad() { return definition.loadPreferences.call(this) },

    async loadPreferences() {
      this.setData({ viewState: 'loading', inlineError: '', saveMessage: '' })
      const consent = await requireConsent()
      if (!consent.ok) {
        this.setData({ viewState: 'redirecting', inlineError: '' })
        return consent
      }
      const result = await invoke(getWellness(), 'getPreferences', [], '暂时没能读取提醒设置，请重新加载。')
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return result
      }
      this._savedPreferences = clone(result.data)
      this._pendingCalendarMetadata = {}
      this._calendarPromises = {}
      this._preferenceWriteQueue = this._preferenceWriteQueue || Promise.resolve()
      this._dirtyReminderKinds = new Set()
      const sleep = clone(result.data.sleepReminder)
      const weight = clone(result.data.weightReminder)
      this.setData({
        viewState: 'ready',
        sleepReminder: sleep,
        weightReminder: weight,
        hasUnsavedChanges: false,
        calendarStates: { sleep: sleep.phoneCalendarState, weight: weight.phoneCalendarState },
        calendarMessages: {
          sleep: sleep.phoneCalendarState === 'unknown' ? OLD_REMINDER_GUIDANCE : '',
          weight: weight.phoneCalendarState === 'unknown' ? OLD_REMINDER_GUIDANCE : ''
        },
        calendarRetryable: {
          sleep: sleep.phoneCalendarState === 'unknown',
          weight: weight.phoneCalendarState === 'unknown'
        },
        calendarMetadataPending: { sleep: false, weight: false }
      })
      return result
    },

    onRetry() { return definition.loadPreferences.call(this) },

    onToggleChange(event) {
      const kind = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.kind
      if (!REMINDER_KINDS.has(kind)) return
      const key = reminderKey(kind)
      if (!this._dirtyReminderKinds) this._dirtyReminderKinds = new Set()
      this._dirtyReminderKinds.add(kind)
      this.setData({
        [key]: { ...this.data[key], enabled: Boolean(event.detail && event.detail.value) },
        hasUnsavedChanges: true,
        saveMessage: '',
        inlineError: ''
      })
    },

    onTimeChange(event) {
      const kind = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.kind
      const time = event && event.detail && event.detail.value
      if (!REMINDER_KINDS.has(kind) || !TIME_PATTERN.test(time)) return
      const key = reminderKey(kind)
      if (!this._dirtyReminderKinds) this._dirtyReminderKinds = new Set()
      this._dirtyReminderKinds.add(kind)
      this.setData({
        [key]: { ...this.data[key], time },
        hasUnsavedChanges: true,
        saveMessage: '',
        inlineError: ''
      })
    },

    async onSavePreferences() {
      if (this.data.isSaving) return failure('SAVE_IN_PROGRESS', '正在保存提醒设置。')
      if (!this._savedPreferences) return failure('PREFERENCES_UNAVAILABLE', '请先重新加载提醒设置。')
      const consent = await requireConsent()
      if (!consent.ok) return consent
      const drafts = { sleep: clone(this.data.sleepReminder), weight: clone(this.data.weightReminder) }
      const dirtyKinds = new Set(this._dirtyReminderKinds || [])
      this.setData({ isSaving: true, inlineError: '', saveMessage: '' })
      const result = await queuePreferenceMutation(this, (latest) => ({
        preferredWeightUnit: latest.preferredWeightUnit === 'jin' ? 'jin' : 'kg',
        sleepReminder: dirtyKinds.has('sleep')
          ? savedReminderDraft('sleep', drafts.sleep, latest.sleepReminder)
          : clone(latest.sleepReminder),
        weightReminder: dirtyKinds.has('weight')
          ? savedReminderDraft('weight', drafts.weight, latest.weightReminder)
          : clone(latest.weightReminder)
      }), '本机提醒设置没有保存成功，请再试一次。')
      if (!result.ok) {
        this.setData({ isSaving: false, inlineError: result.error.message })
        return result
      }
      this._savedPreferences = clone(result.data)
      this._dirtyReminderKinds = new Set()
      const sleep = clone(result.data.sleepReminder)
      const weight = clone(result.data.weightReminder)
      const messages = { ...this.data.calendarMessages }
      for (const kind of REMINDER_KINDS) {
        const reminder = kind === 'sleep' ? sleep : weight
        if (reminder.phoneCalendarState === 'unknown') {
          messages[kind] = reminder.enabled ? OLD_REMINDER_GUIDANCE : DISABLED_CALENDAR_GUIDANCE
        }
      }
      this.setData({
        isSaving: false,
        hasUnsavedChanges: false,
        saveMessage: '本机提醒设置已保存。如果需要，请再单独添加到手机日历。',
        sleepReminder: sleep,
        weightReminder: weight,
        calendarStates: { sleep: sleep.phoneCalendarState, weight: weight.phoneCalendarState },
        calendarMessages: messages,
        calendarRetryable: {
          sleep: sleep.phoneCalendarState === 'unknown',
          weight: weight.phoneCalendarState === 'unknown'
        }
      })
      return result
    },

    async onAddPhoneCalendar(event) {
      const kind = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.kind
      if (!REMINDER_KINDS.has(kind)) return failure('INVALID_REMINDER', '这项提醒无效。')
      const consent = await requireConsent()
      if (!consent.ok) return consent
      if (this.data.hasUnsavedChanges) {
        const message = '请先保存本机提醒设置，再单独添加到手机日历。'
        this.setData({ calendarMessages: { ...this.data.calendarMessages, [kind]: message } })
        return failure('UNSAVED_PREFERENCES', message)
      }
      const stored = this._savedPreferences
      const key = reminderKey(kind)
      const reminder = stored && stored[key]
      if (!reminder || !reminder.enabled) {
        const message = '请先开启并保存这项本机提醒。'
        this.setData({ calendarMessages: { ...this.data.calendarMessages, [kind]: message } })
        return failure('REMINDER_DISABLED', message)
      }
      const fingerprint = reminderFingerprint(kind, reminder.time)
      const calendarOperation = { kind, enabled: reminder.enabled, time: reminder.time, fingerprint }
      if (this._pendingCalendarMetadata && this._pendingCalendarMetadata[kind]) {
        this.setData({ calendarMessages: { ...this.data.calendarMessages, [kind]: METADATA_UNCERTAIN_GUIDANCE } })
        return failure('CALENDAR_METADATA_PENDING', METADATA_UNCERTAIN_GUIDANCE)
      }
      if (reminder.phoneCalendarState === 'added'
        && reminderFingerprintMatches(kind, reminder.time, reminder.phoneCalendarFingerprint)) {
        const message = '这项提醒已标记为添加到手机日历，本次不会重复添加。'
        this.setData({ calendarMessages: { ...this.data.calendarMessages, [kind]: message } })
        return success({ kind, calendarState: 'already-added' })
      }
      if (this._calendarPromises && this._calendarPromises[kind]) return this._calendarPromises[kind]
      const pending = (async () => {
        const details = confirmationDetails(kind, reminder)
        let accepted = false
        try { accepted = await confirm(details) } catch {}
        if (!accepted) return failure('CANCELLED', '已取消添加到手机日历。')
        this.setData({ calendarSyncing: { ...this.data.calendarSyncing, [kind]: true } })
        const prepared = await queuePreferenceMutation(this, (latest) => {
          const input = preferencesInput(latest)
          input[key] = {
            ...input[key],
            phoneCalendarFingerprint: fingerprint,
            phoneCalendarState: 'unknown'
          }
          return input
        }, '未能保存手机日历待同步状态。')
        if (!prepared.ok) {
          const message = '未能保存安全的待同步状态，尚未请求手机日历，请重试。'
          this.setData({
            calendarSyncing: { ...this.data.calendarSyncing, [kind]: false },
            calendarStates: { ...this.data.calendarStates, [kind]: 'failed' },
            calendarMessages: { ...this.data.calendarMessages, [kind]: message },
            calendarRetryable: { ...this.data.calendarRetryable, [kind]: true }
          })
          return failure('CALENDAR_PENDING_SAVE_FAILED', message)
        }
        this._savedPreferences = clone(prepared.data)
        const clearPreparedState = async () => {
          const cleared = await queuePreferenceMutation(this, (latest) => {
            const input = preferencesInput(latest)
            const target = input[key]
            if (target.phoneCalendarState === 'unknown' && target.phoneCalendarFingerprint === fingerprint) {
              input[key] = {
                ...target,
                phoneCalendarFingerprint: null,
                phoneCalendarState: 'not-added'
              }
            }
            return input
          }, '手机日历待同步状态没有清理成功。')
          if (cleared.ok) this._savedPreferences = clone(cleared.data)
          return cleared
        }
        let result
        try {
          result = await addReminder(kind, reminder.time, { wxApi: getWxApi(), now })
        } catch {
          result = success({ kind, calendarState: 'failed', addedAt: null, addedFingerprint: null, lastErrorCode: 'native-rejected' })
        }
        if (!result || result.ok !== true || !result.data) {
          await clearPreparedState()
          const message = '这次没有添加成功，本机设置已保留，可以重试。'
          this.setData({
            calendarSyncing: { ...this.data.calendarSyncing, [kind]: false },
            calendarStates: { ...this.data.calendarStates, [kind]: 'failed' },
            calendarMessages: { ...this.data.calendarMessages, [kind]: message },
            calendarRetryable: { ...this.data.calendarRetryable, [kind]: true }
          })
          return result || failure('CALENDAR_FAILED', message)
        }
        const state = result.data.calendarState
        if (state !== 'added') {
          await clearPreparedState()
          this.setData({
            calendarSyncing: { ...this.data.calendarSyncing, [kind]: false },
            calendarStates: { ...this.data.calendarStates, [kind]: state },
            calendarMessages: { ...this.data.calendarMessages, [kind]: deviceMessage(state) },
            calendarRetryable: { ...this.data.calendarRetryable, [kind]: true }
          })
          return result
        }

        const addedFingerprint = result.data.addedFingerprint || fingerprint
        const completedOperation = { ...calendarOperation, fingerprint: addedFingerprint }
        const saved = await queuePreferenceMutation(this, (latest) => {
          if (!calendarOperationMatches(kind, latest[key], completedOperation)) {
            return staleCalendarOperation(latest)
          }
          const input = preferencesInput(latest)
          input[key] = {
            ...input[key],
            phoneCalendarFingerprint: addedFingerprint,
            phoneCalendarState: 'added'
          }
          return input
        }, '手机日历状态没有保存成功。')
        if (!saved.ok && saved.error.code === 'CALENDAR_OPERATION_STALE') {
          this._savedPreferences = clone(saved.latest)
          this._pendingCalendarMetadata[kind] = null
          this.setData({
            [key]: clone(saved.latest[key]),
            calendarSyncing: { ...this.data.calendarSyncing, [kind]: false },
            calendarStates: { ...this.data.calendarStates, [kind]: 'unknown' },
            calendarMessages: { ...this.data.calendarMessages, [kind]: OLD_REMINDER_GUIDANCE },
            calendarRetryable: { ...this.data.calendarRetryable, [kind]: true },
            calendarMetadataPending: { ...this.data.calendarMetadataPending, [kind]: false }
          })
          return { ...result, metadataSaved: false, staleOperation: true }
        }
        if (!saved.ok) {
          this._pendingCalendarMetadata[kind] = completedOperation
          this.setData({
            calendarSyncing: { ...this.data.calendarSyncing, [kind]: false },
            calendarStates: { ...this.data.calendarStates, [kind]: 'unknown' },
            calendarMessages: { ...this.data.calendarMessages, [kind]: METADATA_UNCERTAIN_GUIDANCE },
            calendarRetryable: { ...this.data.calendarRetryable, [kind]: true },
            calendarMetadataPending: { ...this.data.calendarMetadataPending, [kind]: true }
          })
          return { ...result, metadataSaved: false }
        }
        this._savedPreferences = clone(saved.data)
        this._pendingCalendarMetadata[kind] = null
        this.setData({
          [key]: clone(saved.data[key]),
          calendarSyncing: { ...this.data.calendarSyncing, [kind]: false },
          calendarStates: { ...this.data.calendarStates, [kind]: 'added' },
          calendarMessages: { ...this.data.calendarMessages, [kind]: '已成功添加到手机日历，每天重复。' },
          calendarRetryable: { ...this.data.calendarRetryable, [kind]: false },
          calendarMetadataPending: { ...this.data.calendarMetadataPending, [kind]: false }
        })
        return { ...result, metadataSaved: true }
      })()
      this._calendarPromises[kind] = pending
      try { return await pending } finally { this._calendarPromises[kind] = null }
    },

    async onRetryCalendarMetadata(event) {
      const kind = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.kind
      const pending = REMINDER_KINDS.has(kind) && this._pendingCalendarMetadata && this._pendingCalendarMetadata[kind]
      if (!pending) return failure('NO_PENDING_METADATA', '没有待重试的手机日历状态。')
      const consent = await requireConsent()
      if (!consent.ok) return consent
      const key = reminderKey(kind)
      const result = await queuePreferenceMutation(this, (latest) => {
        if (!calendarOperationMatches(kind, latest[key], pending)) {
          return staleCalendarOperation(latest)
        }
        const input = preferencesInput(latest)
        input[key] = {
          ...input[key],
          phoneCalendarFingerprint: pending.fingerprint,
          phoneCalendarState: 'added'
        }
        return input
      }, '手机日历状态仍未保存成功，请先检查系统日历。')
      if (!result.ok && result.error.code === 'CALENDAR_OPERATION_STALE') {
        this._savedPreferences = clone(result.latest)
        this._pendingCalendarMetadata[kind] = null
        this.setData({
          [key]: clone(result.latest[key]),
          calendarStates: { ...this.data.calendarStates, [kind]: 'unknown' },
          calendarMessages: { ...this.data.calendarMessages, [kind]: OLD_REMINDER_GUIDANCE },
          calendarRetryable: { ...this.data.calendarRetryable, [kind]: true },
          calendarMetadataPending: { ...this.data.calendarMetadataPending, [kind]: false }
        })
        return result
      }
      if (!result.ok) {
        this.setData({ calendarMessages: { ...this.data.calendarMessages, [kind]: METADATA_UNCERTAIN_GUIDANCE } })
        return result
      }
      this._savedPreferences = clone(result.data)
      this._pendingCalendarMetadata[kind] = null
      this.setData({
        [key]: clone(result.data[key]),
        calendarStates: { ...this.data.calendarStates, [kind]: 'added' },
        calendarMessages: { ...this.data.calendarMessages, [kind]: '手机日历状态已补充保存，本次没有再次添加日历事项。' },
        calendarRetryable: { ...this.data.calendarRetryable, [kind]: false },
        calendarMetadataPending: { ...this.data.calendarMetadataPending, [kind]: false }
      })
      return result
    }
  }

  return withFontSizePreference(definition)
}

if (typeof Page === 'function') Page(createWellnessRemindersPageDefinition())

module.exports = {
  DISABLED_CALENDAR_GUIDANCE,
  METADATA_UNCERTAIN_GUIDANCE,
  OLD_REMINDER_GUIDANCE,
  confirmationDetails,
  createWellnessRemindersPageDefinition,
  savedReminderDraft
}
