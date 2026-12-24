import { useCallback, useEffect, useState } from 'react'
import { borrowService } from '../services/borrowService'
import { createNotificationsHubConnection, startSignalRConnection } from '../utils/signalrConnection'

function getRows(result) {
  if (Array.isArray(result)) return result
  if (Array.isArray(result?.items)) return result.items
  if (Array.isArray(result?.data?.items)) return result.data.items
  return []
}

export function useLabBorrowRequests({ status, overdue, search, page, size = 20, oldestFirst = true }) {
  const [requests, setRequests] = useState([])
  const [requestResult, setRequestResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [realtimeUnavailable, setRealtimeUnavailable] = useState(
    () => !localStorage.getItem('smartlabkit_token'),
  )

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const requestsResponse = await borrowService.getLabBorrowRequests({
        status: status || undefined,
        overdue: overdue ? true : undefined,
        search: search || undefined,
        oldestFirst: oldestFirst ? true : undefined,
        page,
        size,
      })

      setRequestResult(requestsResponse)
      setRequests(getRows(requestsResponse))
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải dữ liệu đơn mượn Lab.')
    } finally {
      setLoading(false)
    }
  }, [oldestFirst, overdue, page, search, size, status])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      if (active) refresh()
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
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
