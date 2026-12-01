import { useEffect, useRef } from 'react'
import { subscribeNotificationsHub } from '../utils/signalrConnection'

const DEBOUNCE_MS = 400

/**
 * Gọi onChanged khi BE báo dữ liệu đổi (SignalR "entityChanged"), khi kết nối lại sau mất mạng
 * hoặc khi người dùng quay lại tab. Nhiều sự kiện liền nhau chỉ gọi một lần.
 */
export function useEntityChanged(onChanged) {
  const onChangedRef = useRef(onChanged)

  useEffect(() => {
    onChangedRef.current = onChanged
  }, [onChanged])

  useEffect(() => {
    if (!localStorage.getItem('smartlabkit_token')) return undefined
    let timer = 0
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        onChangedRef.current?.()
      }, DEBOUNCE_MS)
    }

    const unsubscribe = subscribeNotificationsHub({
      onEntityChanged: schedule,
      onReconnected: schedule,
    })

    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [])
}
