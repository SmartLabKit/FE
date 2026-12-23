import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Box } from '@mui/material'
import { subscribeApiLoading } from '../../services/api'

/**
 * TopProgressBar: Thanh tiến trình siêu mảnh 2.5px trên đỉnh màn hình (kiểu GitHub / YouTube / Linear)
 * Tự động chạy mượt mỗi khi chuyển trang hoặc khi có request API đang xử lý.
 */
export default function TopProgressBar() {
  const location = useLocation()
  const [progress, setProgress] = useState(0)
  const [visible, setVisible] = useState(false)
  const pendingRef = useRef(0)
  const trickleRef = useRef(null)
  const finishTimerRef = useRef(null)
  const hideTimerRef = useRef(null)
  const firstRenderRef = useRef(true)

  const clearTimers = () => {
    if (trickleRef.current) {
      clearInterval(trickleRef.current)
      trickleRef.current = null
    }
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current)
      finishTimerRef.current = null
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
  }

  const startBar = () => {
    clearTimers()
    setVisible(true)
    setProgress((prev) => (prev > 15 && prev < 85 ? prev : 22))
    trickleRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 86) return prev
        const step = prev < 50 ? 10 : prev < 75 ? 4 : 1.5
        return Math.min(86, prev + step)
      })
    }, 180)
  }

  const finishBar = () => {
    if (trickleRef.current) {
      clearInterval(trickleRef.current)
      trickleRef.current = null
    }
    setProgress(100)
    hideTimerRef.current = setTimeout(() => {
      setVisible(false)
      setProgress(0)
    }, 260)
  }

  useEffect(() => {
    const unsubscribe = subscribeApiLoading((count) => {
      pendingRef.current = count
      if (count > 0) {
        startBar()
      } else {
        finishTimerRef.current = setTimeout(() => {
          if (pendingRef.current === 0) finishBar()
        }, 90)
      }
    })
    return () => {
      unsubscribe()
      clearTimers()
    }
  }, [])

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false
      return
    }
    startBar()
    finishTimerRef.current = setTimeout(() => {
      if (pendingRef.current === 0) finishBar()
    }, 240)
  }, [location.pathname, location.search])

  if (!visible && progress === 0) return null

  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: 2.5,
        zIndex: 99999,
        pointerEvents: 'none',
        opacity: visible ? 1 : 0,
        transition: 'opacity 220ms ease',
      }}
    >
      <Box
        sx={{
          height: '100%',
          width: `${progress}%`,
          background: (theme) =>
            theme.palette.mode === 'dark'
              ? 'linear-gradient(90deg, #3B82F6 0%, #60A5FA 65%, #93C5FD 100%)'
              : 'linear-gradient(90deg, #1F3A5F 0%, #2563EB 65%, #60A5FA 100%)',
          boxShadow: '0 0 10px rgba(59, 130, 246, 0.55)',
          borderRadius: '0 2px 2px 0',
          transition: progress === 100
            ? 'width 180ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </Box>
  )
}
