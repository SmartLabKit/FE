import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'

export const AUTH_TOKEN_CHANGED_EVENT = 'smartlab:auth-token-changed'

const RECONNECT_DELAYS_MS = [0, 2000, 5000, 10000, 15000, 30000]
const RETRY_AFTER_CLOSE_MS = 5000
const FOCUS_SYNC_COOLDOWN_MS = 1000

function getNotificationsHubUrl() {
  return import.meta.env.DEV
    ? `${window.location.origin}/hubs/notifications`
    : `${(import.meta.env.VITE_API_URL || 'https://smartlab-production-ea45.up.railway.app').replace(/\/$/, '')}/hubs/notifications`
}

function getStoredToken() {
  try {
    return localStorage.getItem('smartlabkit_token') || ''
  } catch {
    return ''
  }
}

export function notifyAuthTokenChanged() {
  window.dispatchEvent(new Event(AUTH_TOKEN_CHANGED_EVENT))
}

/** Tạo kết nối SignalR tới /hubs/notifications kèm JWT token hiện tại. */
export function createNotificationsHubConnection() {
  return new HubConnectionBuilder()
    .withUrl(getNotificationsHubUrl(), { accessTokenFactory: () => getStoredToken() })
    .withAutomaticReconnect(RECONNECT_DELAYS_MS)
    .configureLogging(LogLevel.Warning)
    .build()
}

/**
 * Khởi động HubConnection và trả về hàm cleanup an toàn cho useEffect.
 * Không gọi stop() khi đang ở trạng thái Connecting để tránh lỗi
 * "Failed to start the HttpConnection before stop() was called" khi chuyển trang nhanh.
 */
export function startSignalRConnection(connection, { onStarted, onError, onDispose } = {}) {
  let disposed = false

  connection
    .start()
    .then(() => {
      if (disposed) {
        return connection.stop().catch(() => {})
      }
      onStarted?.()
      return undefined
    })
    .catch((err) => {
      if (!disposed) {
        onError?.(err)
      }
    })

  return () => {
    disposed = true
    onDispose?.()
    if (connection.state !== HubConnectionState.Connecting) {
      connection.stop().catch(() => {})
    }
  }
}

const subscribers = new Set()
let sharedConnection = null
let activeToken = ''
let retryTimer = 0
let cancelCurrentStart = null
let globalListenersAttached = false
let lastFocusSyncAt = 0

function clearRetryTimer() {
  if (retryTimer) {
    window.clearTimeout(retryTimer)
    retryTimer = 0
  }
}

function notifyReconnected() {
  subscribers.forEach((sub) => {
    try {
      sub.onReconnected?.()
    } catch {
      // ignore subscriber callback error
    }
  })
}

function stopSharedConnection() {
  clearRetryTimer()
  cancelCurrentStart?.()
  cancelCurrentStart = null
  const conn = sharedConnection
  sharedConnection = null
  activeToken = ''
  if (!conn) return
  if (conn.state !== HubConnectionState.Connecting) {
    conn.stop().catch(() => {})
  }
}

function scheduleEnsureConnection(delayMs = RETRY_AFTER_CLOSE_MS) {
  clearRetryTimer()
  if (subscribers.size === 0 || !getStoredToken()) return
  retryTimer = window.setTimeout(() => {
    retryTimer = 0
    ensureSharedConnection()
  }, delayMs)
}

function ensureSharedConnection({ forceRestart = false } = {}) {
  const token = getStoredToken()
  if (subscribers.size === 0 || !token) {
    stopSharedConnection()
    return
  }

  if (sharedConnection && !forceRestart && activeToken === token) {
    if (sharedConnection.state === HubConnectionState.Disconnected) {
      scheduleEnsureConnection(200)
    }
    return
  }

  stopSharedConnection()
  clearRetryTimer()

  const conn = createNotificationsHubConnection()
  let cancelled = false
  cancelCurrentStart = () => {
    cancelled = true
  }
  sharedConnection = conn
  activeToken = token

  conn.on('entityChanged', (change) => {
    if (sharedConnection !== conn) return
    subscribers.forEach((sub) => {
      try {
        sub.onEntityChanged?.(change)
      } catch {
        // ignore subscriber callback error
      }
    })
  })

  conn.on('notificationReceived', (notification) => {
    if (sharedConnection !== conn) return
    subscribers.forEach((sub) => {
      try {
        sub.onNotificationReceived?.(notification)
      } catch {
        // ignore subscriber callback error
      }
    })
  })

  conn.onreconnected(() => {
    if (sharedConnection === conn) {
      notifyReconnected()
    }
  })

  conn.onclose(() => {
    if (sharedConnection === conn) {
      sharedConnection = null
      activeToken = ''
      scheduleEnsureConnection(RETRY_AFTER_CLOSE_MS)
    }
  })

  conn
    .start()
    .then(() => {
      if (cancelled || sharedConnection !== conn) {
        return conn.stop().catch(() => {})
      }
      if (getStoredToken() !== token) {
        ensureSharedConnection({ forceRestart: true })
        return undefined
      }
      return undefined
    })
    .catch(() => {
      if (!cancelled && sharedConnection === conn) {
        sharedConnection = null
        activeToken = ''
        scheduleEnsureConnection(RETRY_AFTER_CLOSE_MS)
      }
    })
}

function handleTokenChange() {
  const token = getStoredToken()
  if (!token) {
    stopSharedConnection()
    return
  }
  if (token !== activeToken || !sharedConnection) {
    ensureSharedConnection({ forceRestart: true })
    notifyReconnected()
  }
}

function handleStorage(event) {
  if (!event.key || event.key === 'smartlabkit_token') {
    handleTokenChange()
  }
}

function handleTabActive() {
  if (document.visibilityState === 'hidden') return
  const now = Date.now()
  if (now - lastFocusSyncAt < FOCUS_SYNC_COOLDOWN_MS) return
  lastFocusSyncAt = now
  ensureSharedConnection()
  if (getStoredToken()) {
    notifyReconnected()
  }
}

function attachGlobalListeners() {
  if (globalListenersAttached) return
  globalListenersAttached = true
  window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, handleTokenChange)
  window.addEventListener('storage', handleStorage)
  window.addEventListener('focus', handleTabActive)
  document.addEventListener('visibilitychange', handleTabActive)
}

function detachGlobalListenersIfIdle() {
  if (!globalListenersAttached || subscribers.size > 0) return
  globalListenersAttached = false
  window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, handleTokenChange)
  window.removeEventListener('storage', handleStorage)
  window.removeEventListener('focus', handleTabActive)
  document.removeEventListener('visibilitychange', handleTabActive)
}

/**
 * Đăng ký dùng chung một kết nối SignalR cho toàn bộ app.
 * Tự khởi động lại khi đổi JWT (sau đăng nhập / đổi mật khẩu lần đầu), khi rớt mạng dài
 * và tự đồng bộ lại khi người dùng quay lại tab.
 */
export function subscribeNotificationsHub(handlers) {
  attachGlobalListeners()
  subscribers.add(handlers)
  ensureSharedConnection()

  return () => {
    subscribers.delete(handlers)
    if (subscribers.size === 0) {
      stopSharedConnection()
      detachGlobalListenersIfIdle()
    }
  }
}
