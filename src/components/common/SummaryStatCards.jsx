import { useEffect, useRef, useState } from 'react'
import { Box, Card, CardContent, Grid, Paper, Typography, useTheme } from '@mui/material'

const DARK_COLOR_MAP = {
  '#0B4F96': '#60A5FA',
  '#0b4f96': '#60A5FA',
  '#083A70': '#93C5FD',
  '#245B8E': '#60A5FA',
  '#1F3A5F': '#60A5FA',
  '#1f3a5f': '#60A5FA',
  '#0058be': '#60A5FA',
  '#8F5212': '#FBBF24',
  '#B45309': '#FBBF24',
  '#d97706': '#FBBF24',
  '#1F5E40': '#4ADE80',
  '#15803d': '#4ADE80',
  '#9C3434': '#F87171',
  '#dc2626': '#F87171',
}

function parseAnimatableValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { target: value, prefix: '', suffix: '', isFormatted: false }
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    // Khớp số nguyên có dấu phân cách hàng nghìn (vd: "1.250", "350.000 ₫", "42 cái", "85%")
    const match = trimmed.match(/^([+-]?)(\d{1,3}(?:\.\d{3})+|\d+)(\s*[^\d.,/\s][^\d/]*|\s*%)?$/)
    if (match) {
      const sign = match[1] || ''
      const rawDigits = match[2]
      const suffix = match[3] || ''
      const numeric = Number(`${sign}${rawDigits.replace(/\./g, '')}`)
      if (Number.isFinite(numeric)) {
        return {
          target: numeric,
          prefix: '',
          suffix,
          isFormatted: rawDigits.includes('.') || numeric >= 1000,
        }
      }
    }
  }
  return null
}

function AnimatedStatValue({ value }) {
  const parsed = parseAnimatableValue(value)
  const [displayNumber, setDisplayNumber] = useState(parsed ? parsed.target : null)
  const prevTargetRef = useRef(parsed ? 0 : null)

  useEffect(() => {
    if (!parsed) return undefined

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (reducedMotion) {
      setDisplayNumber(parsed.target)
      prevTargetRef.current = parsed.target
      return undefined
    }

    const from = prevTargetRef.current ?? 0
    const to = parsed.target
    if (from === to) {
      setDisplayNumber(to)
      return undefined
    }

    const duration = 320
    let startTime = null
    let frameId = null

    const step = (timestamp) => {
      if (startTime === null) startTime = timestamp
      const elapsed = timestamp - startTime
      const progress = Math.min(1, elapsed / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      const current = Math.round(from + (to - from) * eased)
      setDisplayNumber(current)
      if (progress < 1) {
        frameId = requestAnimationFrame(step)
      } else {
        prevTargetRef.current = to
      }
    }

    frameId = requestAnimationFrame(step)
    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId)
    }
  }, [parsed?.target])

  if (!parsed || displayNumber === null) {
    return value
  }

  const formatted = parsed.isFormatted
    ? displayNumber.toLocaleString('vi-VN')
    : String(displayNumber)
  return `${parsed.prefix}${formatted}${parsed.suffix}`
}

/**
 * Hàng thẻ thống kê tổng quan ở đầu mỗi trang/tab nghiệp vụ (màu dịu, gọn gàng,
 * có hiệu ứng đếm số mượt + spotlight theo con trỏ chuột).
 * items: [{ label, value, color?, hint? }]
 */
export default function SummaryStatCards({
  items = [],
  variant = 'cards',
  size = 'small',
  columns = 4,
  showActiveIndicator = true,
  flushValueSize = 'clamp(20px, 1.8vw, 26px)',
  wrapLabels = false,
}) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  if (!items.length) return null

  const resolveColor = (color) => {
    if (!color) return 'text.primary'
    if (isDark && DARK_COLOR_MAP[color]) {
      return DARK_COLOR_MAP[color]
    }
    return color
  }

  if (variant === 'flush') {
    const dividerColor = isDark ? 'rgba(255,255,255,0.10)' : '#E2E8F0'
    const activeBackground = isDark ? 'rgba(59,130,246,0.08)' : '#EFF6FF'
    const hoverBackground = isDark ? 'rgba(255,255,255,0.04)' : '#F8FAFC'

    return (
      <Paper
        elevation={0}
        sx={{
          mb: 2,
          width: '100%',
          overflow: 'hidden',
          borderRadius: '12px',
          border: `1px solid ${dividerColor}`,
          bgcolor: isDark ? '#18181B' : '#FFFFFF',
          boxShadow: 'none',
        }}
      >
        <Box sx={{ display: 'grid', width: '100%', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: `repeat(${columns}, minmax(0, 1fr))` } }}>
          {items.map((item, index) => {
            const displayColor = resolveColor(item.color)
            const lastTwoColumnRow = items.length - (items.length % 2 || 2)

            return (
              <Box
                key={item.label}
                component={item.onClick ? 'button' : 'div'}
                type={item.onClick ? 'button' : undefined}
                onClick={item.onClick}
                aria-pressed={item.onClick ? Boolean(item.active) : undefined}
                sx={{
                  boxSizing: 'border-box',
                  minWidth: 0,
                  p: '18px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  textAlign: 'center',
                  font: 'inherit',
                  border: 'none',
                  borderRight: {
                    xs: index % 2 === 0 && index < items.length - 1 ? `1px solid ${dividerColor}` : 'none',
                    md: index % columns < columns - 1 ? `1px solid ${dividerColor}` : 'none',
                  },
                  borderBottom: {
                    xs: index < lastTwoColumnRow ? `1px solid ${dividerColor}` : 'none',
                    md: 'none',
                  },
                  bgcolor: item.active ? activeBackground : 'transparent',
                  boxShadow: item.active && showActiveIndicator ? 'inset 0 -2px 0 #0B4F96' : 'none',
                  color: 'inherit',
                  cursor: item.onClick ? 'pointer' : 'default',
                  userSelect: item.onClick ? 'none' : 'auto',
                  transition: 'background-color 160ms ease, box-shadow 160ms ease',
                  ...(item.onClick && {
                    '&:hover': {
                      bgcolor: item.active ? activeBackground : hoverBackground,
                    },
                    '&:focus-visible': {
                      outline: '2px solid rgba(11, 79, 150, 0.45)',
                      outlineOffset: '-2px',
                    },
                  }),
                }}
              >
                <Typography
                  sx={{
                    color: isDark ? '#A1A1AA' : '#475569',
                    fontSize: 13,
                    fontWeight: 500,
                    lineHeight: 1.35,
                    whiteSpace: wrapLabels ? 'normal' : 'nowrap',
                  }}
                >
                  {item.label}
                </Typography>
                <Typography
                  noWrap
                  title={typeof item.value === 'string' ? item.value : undefined}
                  sx={{
                    maxWidth: '100%',
                    fontSize: flushValueSize,
                    fontWeight: 700,
                    lineHeight: 1.3,
                    color: displayColor,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <AnimatedStatValue value={item.value} />
                </Typography>
                {item.hint && (
                  <Typography
                    sx={{
                      maxWidth: '100%',
                      fontSize: 12,
                      lineHeight: 1.35,
                      color: isDark ? '#71717A' : '#64748B',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.hint}
                  </Typography>
                )}
              </Box>
            )
          })}
        </Box>
      </Paper>
    )
  }

  const medium = size === 'medium'
  const paddingY = medium ? 1.75 : 1.5

  return (
    <Grid container columns={{ xs: 2, md: Math.min(items.length, columns) }} spacing={1.5} sx={{ mb: 2 }}>
      {items.map((item) => {
        const displayColor = resolveColor(item.color)
        return (
          <Grid key={item.label} size={1}>
            <Card
              component={item.onClick ? 'button' : 'div'}
              type={item.onClick ? 'button' : undefined}
              aria-pressed={item.onClick ? Boolean(item.active) : undefined}
              variant="outlined"
              onClick={item.onClick}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`)
                e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`)
              }}
              sx={{
                position: 'relative',
                overflow: 'hidden',
                borderColor: item.active ? (item.color ? displayColor : 'primary.main') : 'divider',
                borderWidth: item.active ? 1.5 : 1,
                bgcolor: item.active ? 'action.hover' : 'background.paper',
                display: 'flex',
                width: '100%',
                height: '100%',
                p: 0,
                textAlign: 'left',
                cursor: item.onClick ? 'pointer' : 'default',
                userSelect: item.onClick ? 'none' : 'auto',
                transition: 'border-color 180ms ease, background-color 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease',
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  opacity: 0,
                  transition: 'opacity 220ms ease',
                  background: isDark
                    ? 'radial-gradient(220px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(59, 130, 246, 0.12), transparent 72%)'
                    : 'radial-gradient(220px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(11, 79, 150, 0.08), transparent 72%)',
                },
                '&:hover': {
                  transform: 'translateY(-2px)',
                  boxShadow: isDark
                    ? '0 6px 18px rgba(0, 0, 0, 0.36)'
                    : '0 6px 18px rgba(15, 23, 42, 0.07)',
                  borderColor: item.onClick
                    ? (item.color ? displayColor : 'primary.main')
                    : (isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(11, 79, 150, 0.28)'),
                  '&::after': { opacity: 1 },
                },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.main',
                  outlineOffset: 2,
                },
              }}
            >
              <CardContent
                component="span"
                sx={{ flex: 1, minWidth: 0, position: 'relative', zIndex: 1, py: paddingY, px: 2, '&:last-child': { pb: paddingY } }}
              >
                <Typography component="span" sx={{ display: 'block', fontSize: medium ? 13 : 12, color: 'text.secondary', fontWeight: 500 }}>
                  {item.label}
                </Typography>
                <Typography
                  component="span"
                  noWrap
                  title={typeof item.value === 'string' ? item.value : undefined}
                  sx={{
                    display: 'block',
                    fontSize: medium ? 22 : 20,
                    fontWeight: 700,
                    color: displayColor,
                    mt: 0.25,
                    lineHeight: 1.3,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  <AnimatedStatValue value={item.value} />
                </Typography>
                {item.hint && (
                  <Typography component="span" sx={{ display: 'block', fontSize: medium ? 12 : 11, color: 'text.secondary', mt: 0.25 }}>
                    {item.hint}
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>
        )
      })}
    </Grid>
  )
}
