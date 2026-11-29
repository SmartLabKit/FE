import { useEffect } from 'react'
import { createNotificationsHubConnection, startSignalRConnection } from '../utils/signalrConnection'

const DEBOUNCE_MS = 400

/**
 * Gọi onChanged khi BE báo dữ liệu đổi (SignalR "entityChanged") hoặc khi kết nối lại sau mất mạng.
 * Nhiều sự kiện liền nhau chỉ gọi một lần. onChanged cần ổn định (useCallback).
 */
export function useEntityChanged(onChanged) {
  useEffect(() => {
    if (!localStorage.getItem('smartlabkit_token')) return undefined
    let timer = 0
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(onChanged, DEBOUNCE_MS)
    }

    const connection = createNotificationsHubConnection()
    connection.on('entityChanged', schedule)
    connection.onreconnected(schedule)

    return startSignalRConnection(connection, {
      onDispose: () => {
        window.clearTimeout(timer)
        connection.off('entityChanged', schedule)
      },
    })
  }, [onChanged])
}
