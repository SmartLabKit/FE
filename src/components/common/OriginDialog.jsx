import { useEffect, useRef, useState } from 'react'
import { Box, Modal } from '@mui/material'

let lastPointerOrigin = null
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (typeof e.clientX === 'number' && typeof e.clientY === 'number') {
        lastPointerOrigin = { x: e.clientX, y: e.clientY }
      }
    },
    { capture: true, passive: true },
  )
}

const MAX_WIDTH_MAP = {
  xs: 444,
  sm: 600,
  md: 860,
  lg: 1080,
  xl: 1240,
}

/**
 * Helper lấy tọa độ tâm phần tử (hoặc điểm click) để truyền vào prop `origin` của OriginDialog.
 */
export function getClickOrigin(event) {
  if (!event) return null
  const rect = event.currentTarget?.getBoundingClientRect?.()
  if (rect && rect.width > 0 && rect.height > 0) {
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    }
  }
  if (typeof event.clientX === 'number' && typeof event.clientY === 'number') {
    return { x: event.clientX, y: event.clientY }
  }
  return null
}

/**
 * Popup căn giữa hiện đại lấy cảm hứng từ macOS Genie Effect:
 * Bung mượt từ đúng dòng/nút vừa click ra giữa màn hình và thu gọn hút ngược về đúng vị trí đó khi đóng.
 */
export default function OriginDialog({ open, onClose, origin, maxWidth = 740, children }) {
  const [mounted, setMounted] = useState(open)
  const [visible, setVisible] = useState(false)
  const lastOriginRef = useRef(origin || lastPointerOrigin)

  useEffect(() => {
    if (open) {
      lastOriginRef.current = origin || lastPointerOrigin
    }
  }, [open, origin])

  useEffect(() => {
    let raf1
    let raf2
    let timer

    if (open) {
      setMounted(true)
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setVisible(true)
        })
      })
    } else if (mounted) {
      setVisible(false)
      timer = window.setTimeout(() => {
        setMounted(false)
      }, 430)
    }

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
      if (timer) window.clearTimeout(timer)
    }
  }, [open, mounted])

  if (!mounted) return null

  const activeOrigin = origin || lastOriginRef.current
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const dx = activeOrigin ? activeOrigin.x - vw / 2 : 0
  const dy = activeOrigin ? activeOrigin.y - vh / 2 : 24
  const resolvedMaxWidth = typeof maxWidth === 'string' ? (MAX_WIDTH_MAP[maxWidth] || 740) : maxWidth

  const collapsedTransform = activeOrigin
    ? `translate3d(${dx}px, ${dy}px, 0) scale(0.14, 0.05)`
    : 'translate3d(0, 24px, 0) scale(0.9)'

  return (
    <Modal
      open={mounted}
      onClose={onClose}
      closeAfterTransition
      slotProps={{
        backdrop: {
          sx: {
            bgcolor: 'rgba(15, 23, 42, 0.36)',
            backdropFilter: 'blur(6px)',
            opacity: visible ? 1 : 0,
            transition: visible
              ? 'opacity 420ms ease-out'
              : 'opacity 340ms ease-in',
          },
        },
      }}
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: { xs: 1.5, sm: 2.5 },
      }}
    >
      <Box
        sx={{
          width: '100%',
          maxWidth: resolvedMaxWidth,
          maxHeight: '88vh',
          bgcolor: 'background.paper',
          borderRadius: '18px',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: '0 25px 60px -12px rgba(15, 23, 42, 0.28), 0 0 0 1px rgba(15, 23, 42, 0.06)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          outline: 'none',
          willChange: 'transform, opacity',
          transform: visible ? 'translate3d(0, 0, 0) scale(1, 1)' : collapsedTransform,
          opacity: visible ? 1 : 0,
          transition: visible
            ? 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1), opacity 340ms ease-out'
            : 'transform 420ms cubic-bezier(0.4, 0, 0.2, 1), opacity 320ms ease-in',
          '@media (prefers-reduced-motion: reduce)': {
            transition: 'opacity 150ms ease',
            transform: 'none',
          },
        }}
      >
        {children}
      </Box>
    </Modal>
  )
}
