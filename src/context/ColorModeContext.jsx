import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { CssBaseline, ThemeProvider } from '@mui/material'
import { createSmartLabTheme } from '../theme/index.js'

const STORAGE_KEY = 'smartlab-color-mode'
const PUBLIC_LIGHT_ROUTES = new Set(['/', '/homepage', '/login', '/forgot-password', '/reset-password'])

export function isPublicLightRoute(pathname = '/') {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return PUBLIC_LIGHT_ROUTES.has(normalized)
}

function readSavedMode() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

const ColorModeContext = createContext({
  mode: 'light',
  toggleColorMode: () => {},
})

export function ColorModeProvider({ children, forceLight = false }) {
  const [savedMode, setSavedMode] = useState(readSavedMode)

  const activeMode = forceLight ? 'light' : savedMode

  const lightTheme = useMemo(() => createSmartLabTheme('light'), [])
  const darkTheme = useMemo(() => createSmartLabTheme('dark'), [])
  const theme = activeMode === 'dark' ? darkTheme : lightTheme

  // Chỉ cập nhật attribute trên DOM, không ghi đè preference đã lưu trong localStorage
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', activeMode)
  }, [activeMode])

  const toggleColorMode = useCallback((event) => {
    const nextMode = savedMode === 'light' ? 'dark' : 'light'
    const persistMode = () => {
      try {
        localStorage.setItem(STORAGE_KEY, nextMode)
      } catch {
        // ignore storage errors
      }
      setSavedMode(nextMode)
    }

    if (forceLight) {
      persistMode()
      return
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (
      reducedMotion ||
      typeof document === 'undefined' ||
      typeof document.startViewTransition !== 'function'
    ) {
      persistMode()
      return
    }

    let x = window.innerWidth - 96
    let y = 32
    if (event?.currentTarget?.getBoundingClientRect) {
      const rect = event.currentTarget.getBoundingClientRect()
      x = rect.left + rect.width / 2
      y = rect.top + rect.height / 2
    } else if (typeof event?.clientX === 'number' && typeof event?.clientY === 'number') {
      x = event.clientX
      y = event.clientY
    }

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )

    document.documentElement.dataset.themeReveal = 'true'
    const transition = document.startViewTransition(() => {
      document.documentElement.setAttribute('data-theme', nextMode)
      flushSync(() => {
        persistMode()
      })
    })

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 830,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        )
      })
      .catch(() => {})

    transition.finished.finally(() => {
      delete document.documentElement.dataset.themeReveal
    })
  }, [forceLight, savedMode])

  const value = useMemo(
    () => ({ mode: activeMode, toggleColorMode }),
    [activeMode, toggleColorMode]
  )

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  )
}

export function useColorMode() {
  return useContext(ColorModeContext)
}
