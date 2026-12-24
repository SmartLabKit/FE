import { useCallback, useState } from 'react'
import { Box, IconButton, Tooltip } from '@mui/material'
import {
  GridView as GridViewIcon,
  TableRows as TableRowsIcon,
} from '@mui/icons-material'
import { flushSync } from 'react-dom'

export function usePersistedViewMode(storageKey, defaultMode = 'table') {
  const [mode, setModeState] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey)
      return saved === 'grid' || saved === 'table' ? saved : defaultMode
    } catch {
      return defaultMode
    }
  })

  const setMode = useCallback(
    (nextMode) => {
      setModeState(nextMode)
      try {
        sessionStorage.setItem(storageKey, nextMode)
      } catch {
        // ignore storage errors
      }
    },
    [storageKey]
  )

  return [mode, setMode]
}

export function toViewTransitionId(prefix, id) {
  return `${prefix}-${String(id ?? '').replace(/[^a-zA-Z0-9_-]/g, '_')}`
}

export function runViewModeTransition(updateFn, kind = 'quick') {
  if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
    document.documentElement.dataset.catalogMorphing = 'true'
    document.documentElement.dataset.viewMorph = kind
    const transition = document.startViewTransition(() => {
      flushSync(() => {
        updateFn()
      })
    })
    transition.finished.finally(() => {
      delete document.documentElement.dataset.catalogMorphing
      delete document.documentElement.dataset.viewMorph
    })
    return
  }
  updateFn()
}

export function runRouteViewTransition(navigateFn, onFinished) {
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  if (
    reducedMotion ||
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function'
  ) {
    navigateFn()
    onFinished?.()
    return
  }

  document.documentElement.dataset.catalogMorphing = 'true'
  const transition = document.startViewTransition(
    () =>
      new Promise((resolve) => {
        navigateFn()
        requestAnimationFrame(() => {
          requestAnimationFrame(resolve)
        })
      })
  )
  transition.finished.finally(() => {
    delete document.documentElement.dataset.catalogMorphing
    onFinished?.()
  })
}

export default function ViewModeToggle({
  value,
  onChange,
  onBeforeChange,
  onAfterChange,
  firstMode = 'grid',
  gridLabel = 'Dạng thẻ',
  tableLabel = 'Dạng bảng',
  ariaLabel = 'Chế độ hiển thị',
  height = 38,
}) {
  const options =
    firstMode === 'table'
      ? [
          { mode: 'table', label: tableLabel, Icon: TableRowsIcon },
          { mode: 'grid', label: gridLabel, Icon: GridViewIcon },
        ]
      : [
          { mode: 'grid', label: gridLabel, Icon: GridViewIcon },
          { mode: 'table', label: tableLabel, Icon: TableRowsIcon },
        ]

  const isSecondActive = value === options[1].mode
  const btnHeight = Math.max(26, height - 10)

  const handleSelect = (nextMode) => {
    if (nextMode === value) return
    onBeforeChange?.(nextMode)
    if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
      document.documentElement.dataset.catalogMorphing = 'true'
      document.documentElement.dataset.viewMorph = 'layout'
      const transition = document.startViewTransition(() => {
        flushSync(() => {
          onChange(nextMode)
        })
      })
      transition.finished.finally(() => {
        delete document.documentElement.dataset.catalogMorphing
        delete document.documentElement.dataset.viewMorph
        onAfterChange?.(nextMode)
      })
      return
    }
    onChange(nextMode)
    onAfterChange?.(nextMode)
  }

  return (
    <Box
      role="group"
      aria-label={ariaLabel}
      sx={{
        position: 'relative',
        display: 'inline-grid',
        gridTemplateColumns: '1fr 1fr',
        alignItems: 'center',
        p: 0.5,
        borderRadius: 999,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        height,
        minWidth: 82,
        flexShrink: 0,
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          top: 4,
          bottom: 4,
          left: 4,
          width: 'calc(50% - 4px)',
          borderRadius: 999,
          bgcolor: 'primary.main',
          transform: isSecondActive ? 'translateX(100%)' : 'translateX(0)',
          transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
      {options.map(({ mode, label, Icon }) => {
        const active = value === mode
        return (
          <Tooltip key={mode} title={label} arrow>
            <IconButton
              size="small"
              aria-label={label}
              aria-pressed={active}
              onClick={() => handleSelect(mode)}
              sx={{
                zIndex: 1,
                width: 36,
                height: btnHeight,
                color: active ? 'primary.contrastText' : 'text.secondary',
                transition: 'color 200ms ease',
                '&:hover': { bgcolor: 'transparent' },
              }}
            >
              <Icon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        )
      })}
    </Box>
  )
}
