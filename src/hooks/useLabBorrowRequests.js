import { useCallback, useEffect, useState } from 'react'
import { borrowService } from '../services/borrowService'
import { createNotificationsHubConnection, startSignalRConnection } from '../utils/signalrConnection'

function getRows(result) {
  if (Array.isArray(result)) return result
  if (Array.isArray(result?.items)) return result.items
  if (Array.isArray(result?.data?.items)) return result.data.items
  return []
}

function getRowId(row) {
  return row?.borrowRequestId || row?.id
}

function mergeOverdueFirst(overdueRows, mainRows) {
  if (!overdueRows.length) return mainRows
  const seenIds = new Set()
  const normalizedOverdue = []

  for (const row of overdueRows) {
    const id = getRowId(row)
    if (id) {
      if (seenIds.has(id)) continue
      seenIds.add(id)
    }
    normalizedOverdue.push(
      row?.isOverdue || row?.status === 'Overdue' ? row : { ...row, isOverdue: true },
    )
  }

  const remainingMain = mainRows.filter((row) => {
    const id = getRowId(row)
    return !id || !seenIds.has(id)
  })

  return [...normalizedOverdue, ...remainingMain]
}

export function useLabBorrowRequests({ status, overdue, search, page, size = 20 }) {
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
      const shouldPrependOverdue = !status && !overdue && page === 1
      const [requestsResponse, overdueResponse] = await Promise.all([
        borrowService.getLabBorrowRequests({
          status: status || undefined,
          overdue: overdue ? true : undefined,
          search: search || undefined,
          page,
          size,
        }),
        shouldPrependOverdue
          ? borrowService
            .getLabBorrowRequests({
              overdue: true,
              search: search || undefined,
              page: 1,
              size,
            })
            .catch(() => null)
          : Promise.resolve(null),
      ])

      const mainRows = getRows(requestsResponse)
      const overdueRows = overdueResponse ? getRows(overdueResponse) : []
      setRequestResult(requestsResponse)
      setRequests(shouldPrependOverdue ? mergeOverdueFirst(overdueRows, mainRows) : mainRows)
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải dữ liệu đơn mượn Lab.')
    } finally {
      setLoading(false)
    }
  }, [overdue, page, search, size, status])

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
