import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'

function getNotificationsHubUrl() {
  return import.meta.env.DEV
    ? `${window.location.origin}/hubs/notifications`
    : `${(import.meta.env.VITE_API_URL || 'https://smartlab-production-ea45.up.railway.app').replace(/\/$/, '')}/hubs/notifications`
}

/** Tạo kết nối SignalR tới /hubs/notifications kèm JWT token hiện tại. */
export function createNotificationsHubConnection() {
  return new HubConnectionBuilder()
    .withUrl(getNotificationsHubUrl(), { accessTokenFactory: () => localStorage.getItem('smartlabkit_token') || '' })
    .withAutomaticReconnect()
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
