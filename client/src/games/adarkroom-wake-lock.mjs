function releaseSentinel(sentinel) {
  if (!sentinel) return
  try {
    void Promise.resolve(sentinel.release()).catch(() => {})
  } catch {
    // The wake lock is optional and may already have been released by the browser.
  }
}

export function startAdarkRoomWakeLock({ active, documentTarget, navigatorObject }) {
  if (!active || !documentTarget || typeof documentTarget.addEventListener !== 'function') {
    return () => {}
  }

  let wakeLock
  try {
    wakeLock = navigatorObject?.wakeLock
  } catch {
    return () => {}
  }
  if (typeof wakeLock?.request !== 'function') return () => {}

  let sentinel = null
  let requestInFlight = false
  let retryAfterRequest = false
  let disposed = false

  function releaseCurrentLock() {
    const current = sentinel
    sentinel = null
    releaseSentinel(current)
  }

  async function requestLock() {
    if (disposed || sentinel || documentTarget.visibilityState !== 'visible') return
    if (requestInFlight) {
      retryAfterRequest = true
      return
    }

    requestInFlight = true
    try {
      const nextSentinel = await wakeLock.request('screen')
      if (disposed || documentTarget.visibilityState !== 'visible') {
        releaseSentinel(nextSentinel)
      } else {
        sentinel = nextSentinel
      }
    } catch {
      // A denied or unavailable wake lock must not interrupt gameplay.
    } finally {
      requestInFlight = false
      if (retryAfterRequest && !disposed && !sentinel && documentTarget.visibilityState === 'visible') {
        retryAfterRequest = false
        void requestLock()
      } else {
        retryAfterRequest = false
      }
    }
  }

  function onVisibilityChange() {
    if (documentTarget.visibilityState === 'visible') {
      void requestLock()
    } else {
      releaseCurrentLock()
    }
  }

  documentTarget.addEventListener('visibilitychange', onVisibilityChange)
  void requestLock()

  return () => {
    disposed = true
    documentTarget.removeEventListener?.('visibilitychange', onVisibilityChange)
    releaseCurrentLock()
  }
}
