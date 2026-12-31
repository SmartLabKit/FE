import { useEffect, useRef, useState } from 'react'
import { useScopedRequest } from './useScopedRequest'

/**
 * Tải dữ liệu 1 báo cáo và tự tải lại khi deps thay đổi (bộ lọc, trang...).
 * - fetcher: hàm async trả về dữ liệu, ví dụ () => reportService.getLowStock(params)
 * - enabled = false thì không gọi API (dùng khi role không được xem hoặc thiếu tham số bắt buộc).
 * - revision: tải lại với cùng bộ lọc mà không đổi phạm vi dữ liệu.
 * - retainData: 'scope' giữ kết quả của phạm vi hiện tại, 'previous' giữ cả kết quả của phạm vi trước.
 *   Khi giữ kết quả, fetching báo đang tải và loading dành cho lúc chưa có dữ liệu để hiển thị.
 */
export function useReport(fetcher, deps, enabled = true, { revision = 0, retainData } = {}) {
  const [read, setRead] = useState({ snapshot: null, requestKey: null, loading: enabled, error: '' })
  const fetcherRef = useRef(fetcher)
  const scopeKey = JSON.stringify(deps)
  const requestKey = JSON.stringify([enabled, scopeKey, revision])
  const startRequest = useScopedRequest(requestKey)

  useEffect(() => {
    fetcherRef.current = fetcher
  })

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      const isCurrent = startRequest(requestKey)
      if (!isCurrent) return

      if (!enabled) {
        setRead((previous) => ({ ...previous, loading: false }))
        return
      }
      setRead((previous) => ({ ...previous, requestKey, loading: true, error: '' }))
      try {
        const result = await fetcherRef.current()
        if (isCurrent()) setRead({ snapshot: { data: result, scopeKey }, requestKey, loading: false, error: '' })
      } catch (loadError) {
        if (isCurrent()) setRead((previous) => ({ ...previous, requestKey, loading: false, error: loadError.message }))
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [enabled, scopeKey, requestKey, startRequest])

  if (!retainData) {
    return { data: read.snapshot?.data ?? null, loading: read.loading, error: read.error }
  }

  const fetching = enabled && (read.requestKey !== requestKey || read.loading)
  const snapshot = enabled && (retainData === 'previous' || read.snapshot?.scopeKey === scopeKey) ? read.snapshot : null
  return {
    data: snapshot?.data ?? null,
    dataKey: snapshot?.scopeKey,
    loading: fetching && !snapshot,
    fetching,
    error: enabled && !fetching ? read.error : '',
  }
}
