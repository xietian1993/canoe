/**
 * Produces the small synchronous storage boundary consumed by the repository.
 * It deliberately receives wx rather than reading it during module evaluation.
 * @param {{getStorageSync: Function, setStorageSync: Function, removeStorageSync: Function}} wxApi
 */
function createWxStorage(wxApi) {
  if (!wxApi || typeof wxApi.getStorageSync !== 'function' || typeof wxApi.setStorageSync !== 'function' || typeof wxApi.removeStorageSync !== 'function') {
    return null
  }

  return {
    get(key) {
      return wxApi.getStorageSync(key)
    },
    set(key, value) {
      wxApi.setStorageSync(key, value)
    },
    remove(key) {
      wxApi.removeStorageSync(key)
    }
  }
}

module.exports = { createWxStorage }
