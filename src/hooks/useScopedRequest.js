import { useCallback, useLayoutEffect, useRef } from 'react'

export function useScopedRequest(scope) {
  const activeScope = useRef(null)

  // Vô hiệu hóa lượt tải cũ ngay khi React áp dụng phạm vi mới.
  useLayoutEffect(() => {
    activeScope.current = { scope, requestId: 0 }
    return () => {
      activeScope.current = null
    }
  }, [scope])

  return useCallback((requestedScope) => {
    const active = activeScope.current
    if (!active || active.scope !== requestedScope) return null

    const requestId = ++active.requestId
    return () => activeScope.current === active && active.requestId === requestId
  }, [])
}
