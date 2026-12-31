import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { borrowService } from '../services/borrowService'
import { createNotificationsHubConnection, startSignalRConnection } from '../utils/signalrConnection'

function getRows(result) {
  if (Array.isArray(result)) return result
  if (Array.isArray(result?.items)) return result.items
  if (Array.isArray(result?.data?.items)) return result.data.items
  return []
}

export function useLabBorrowRequests({ status, overdue, semesterId, search, page, size = 20, oldestFirst = true }) {
  const [list, setList] = useState(null)
  const latestRequest = useRef(0)
  const key = JSON.stringify([status, overdue, semesterId, search, page, size, oldestFirst])
  const activeKey = useRef(key)
  const loading = list?.key !== key
  const requestResult = loading ? null : list.result
  const requests = useMemo(() => getRows(requestResult), [requestResult])
  const error = loading ? '' : list.error
  const [realtimeUnavailable, setRealtimeUnavailable] = useState(
    () => !localStorage.getItem('smartlabkit_token'),
  )

  useLayoutEffect(() => {
    activeKey.current = key
    return () => { activeKey.current = null }
  }, [key])

  const refresh = useCallback(async () => {
    if (activeKey.current !== key) return
    const request = ++latestRequest.current
    try {
      const requestsResponse = await borrowService.getLabBorrowRequests({
        status: status || undefined,
        overdue: overdue ? true : undefined,
        semesterId: semesterId || undefined,
        search: search || undefined,
        oldestFirst: oldestFirst ? true : undefined,
        page,
        size,
      })

      if (activeKey.current === key && latestRequest.current === request) setList({ key, result: requestsResponse, error: '' })
    } catch (loadError) {
      if (activeKey.current === key && latestRequest.current === request) setList((previous) => ({
        key,
        result: previous?.key === key ? previous.result : null,
        error: loadError.message || 'Không thể tải dữ liệu đơn mượn Lab.',
      }))
    }
  }, [key, oldestFirst, overdue, page, search, semesterId, size, status])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      if (active) refresh()
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
      latestRequest.current += 1
    }
  }, [refresh])

  useEffect(() => {
    let active = true
    const token = localStorage.getItem('smartlabkit_token')
    if (!token) return undefined

    const connection = createNotificationsHubConnection()

    connection.on('entityChanged', () => {
      if (active) refresh()
    })
    connection.onclose(() => {
      if (active) setRealtimeUnavailable(true)
    })
    connection.onreconnected(() => {
      if (active) setRealtimeUnavailable(false)
    })

    return startSignalRConnection(connection, {
      onStarted: () => {
        if (active) setRealtimeUnavailable(false)
      },
      onError: (startError) => {
        console.error('Không thể kết nối SignalR notifications:', startError)
        if (active) setRealtimeUnavailable(true)
      },
      onDispose: () => {
        active = false
      },
    })
  }, [refresh])

  return {
    requests,
    requestResult,
    loading,
    error,
    realtimeUnavailable,
    refresh,
  }
}
