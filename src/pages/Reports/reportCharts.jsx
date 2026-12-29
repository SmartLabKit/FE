import { Box, Tooltip, Typography, useTheme } from '@mui/material'
import { getChartColors, niceStep, resolveChartColor } from './reportFormat'


/** Chấm màu + nhãn cho chú thích biểu đồ. */
export function LegendDot({ label, color }) {
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: color }} />
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{label}</Typography>
    </Box>
  )
}

/**
 * Donut thể hiện tổng được chia thành các phần, kèm chú thích bên dưới.
 * 5 phần lớn nhất có lát riêng, phần còn lại gộp thành "Khác".
 * parts: [{ name, value }]
 */
export function ShareDonut({ title, parts = [], format, emptyText = 'Không có dữ liệu.', horizontal = false }) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const palette = getChartColors(isDark)
  const sorted = [...parts].sort((a, b) => b.value - a.value)
  const slices = sorted.slice(0, 5)
  const rest = sorted.slice(5).reduce((sum, part) => sum + part.value, 0)
  if (rest > 0) slices.push({ name: 'Khác', value: rest })
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)

  const size = 180
  const thickness = 22
  const radius = (size - thickness) / 2
  const circumference = 2 * Math.PI * radius
  const fractions = slices.map((slice) => (total > 0 ? slice.value / total : 0))
  const arcs = slices.map((slice, index) => {
    const fraction = fractions[index]
    const offset = fractions.slice(0, index).reduce((sum, value) => sum + value, 0)
    return {
      ...slice,
      color: slice.color ? resolveChartColor(slice.color, isDark) : palette[index % palette.length],
      fraction,
      dash: `${fraction * circumference} ${circumference}`,
      dashOffset: -offset * circumference,
    }
  })
  const primaryArc = arcs[0]
  const centerPercent = primaryArc ? `${Math.round(primaryArc.fraction * 100)}%` : '0%'

  return (
    <Box sx={{ p: 2 }}>
      {title && <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1.5 }}>{title}</Typography>}
      {total <= 0 ? (
        <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>{emptyText}</Typography>
      ) : (
        <Box
          sx={horizontal
            ? { display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: 'center', gap: { xs: 2, md: 4 }, py: 1 }
            : { display: 'flex', flexDirection: 'column', alignItems: 'center', py: 1 }}
        >
          <Box
            sx={{
              position: 'relative',
              width: size,
              height: size,
              flexShrink: 0,
              ...(horizontal ? { ml: { md: 2 } } : {}),
            }}
          >
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title || 'Biểu đồ tỉ lệ'}>
              <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
                {arcs.map((arc) => (
                  <Tooltip key={arc.name} title={`${arc.name}: ${format(arc.value)}`} arrow>
                    <circle
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="none"
                      stroke={arc.color}
                      strokeWidth={thickness}
                      strokeDasharray={arc.dash}
                      strokeDashoffset={arc.dashOffset}
                      style={{ cursor: 'pointer' }}
                    />
                  </Tooltip>
                ))}
              </g>
            </svg>
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                textAlign: 'center',
                px: 1,
              }}
            >
              <Typography
                sx={{
                  fontSize: 36,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  letterSpacing: '-0.02em',
                  color: isDark ? '#FAFAFA' : '#0F172A',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {centerPercent}
              </Typography>
              {arcs.length > 1 && primaryArc?.name && (
                <Tooltip title={primaryArc.name} arrow>
                  <Typography
                    sx={{
                      maxWidth: size - thickness * 2 - 20,
                      fontSize: 10,
                      lineHeight: 1.2,
                      color: 'text.secondary',
                      mt: 0.25,
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitBoxOrient: 'vertical',
                      WebkitLineClamp: 2,
                      overflowWrap: 'anywhere',
                      pointerEvents: 'auto',
                    }}
                  >
                    {primaryArc.name}
                  </Typography>
                </Tooltip>
              )}
            </Box>
          </Box>
          <Box sx={horizontal ? { flexGrow: 0, width: '100%', minWidth: 0, maxWidth: 260 } : { mt: 2, width: '100%', maxWidth: 360 }}>
            {arcs.map((arc) => (
              <Box key={arc.name} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5 }}>
                <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: arc.color, flexShrink: 0 }} />
                <Typography sx={{ fontSize: 13, color: 'text.secondary', flexGrow: 1, minWidth: 0 }} noWrap>{arc.name}</Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 600, color: isDark ? '#FAFAFA' : '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                  {format(arc.value)}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}

function niceIntegerStep(raw, minimum = 1) {
  const minStep = Math.max(1, Math.ceil(minimum))
  if (raw <= minStep) return minStep
  let magnitude = 1
  while (magnitude * 10 <= raw) magnitude *= 10
  for (const factor of [1, 2, 4, 5, 10]) {
    const candidate = magnitude * factor
    if (candidate >= raw && Number.isInteger(candidate)) return candidate
  }
  return Math.max(minStep, Math.ceil(raw))
}

/**
 * Biểu đồ cột dọc (1 hoặc nhiều series cạnh nhau trong mỗi nhóm).
 * - categories: nhãn trục X, ví dụ ['T1', 'T2'] hoặc mã lớp
 * - series: [{ name, color, values: number[] }] (values cùng độ dài với categories)
 * - formatAxis: định dạng nhãn trục Y; tooltip(categoryIndex, seriesIndex) trả về nội dung khi rê chuột vào cột
 */
export function BarChart({
  categories,
  series,
  formatAxis = (value) => String(Math.round(value)),
  minStep = 1,
  allowDecimals = false,
  tooltip,
  legend = false,
  showValues = false,
  height = 220,
  centerSingleBars = false,
}) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const resolvedSeries = series.map((item) => ({ ...item, color: resolveChartColor(item.color, isDark) }))
  const valueFill = theme.palette.text.primary
  const axisFill = theme.palette.text.secondary
  const gridLines = allowDecimals ? 4 : 5
  const highest = Math.max(0, ...resolvedSeries.flatMap((item) => item.values))
  const step = allowDecimals
    ? niceStep(highest / gridLines, minStep)
    : niceIntegerStep(highest / gridLines, minStep)
  const maxY = step * gridLines

  const rotateLabels = categories.length > 7 || (categories.length > 4 && categories.some((c) => String(c || '').length > 14))
  const left = rotateLabels ? 64 : 48
  const right = 16
  const top = showValues ? 22 : 12
  const bottom = rotateLabels ? 74 : 32
  const width = Math.max(560, categories.length * 56 + left + right)
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const groupWidth = plotWidth / Math.max(categories.length, 1)
  const barWidth = Math.min(categories.length > 8 ? 14 : 32, (groupWidth * 0.7) / series.length)
  const barsSpace = 4
  const y = (value) => top + plotHeight - (value / maxY) * plotHeight

  return (
    <Box sx={{ px: 2, pt: 2, pb: 1 }}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" style={{ display: 'block', maxHeight: Math.max(260, height + 40) }}>
        {Array.from({ length: gridLines + 1 }, (_, index) => {
          const value = step * index
          return (
            <g key={value}>
              <line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke={theme.palette.divider} strokeWidth={1} />
              <text x={left - 6} y={y(value)} textAnchor="end" dominantBaseline="central" fontSize={11} fill={axisFill}>
                {formatAxis(value)}
              </text>
            </g>
          )
        })}
        {categories.map((category, categoryIndex) => {
          const groupBarsWidth = resolvedSeries.length * barWidth + (resolvedSeries.length - 1) * barsSpace
          const startX = left + categoryIndex * groupWidth + (groupWidth - groupBarsWidth) / 2
          const visibleSeries = resolvedSeries
            .map((item, index) => (Number(item.values[categoryIndex] || 0) > 0 ? index : -1))
            .filter((index) => index >= 0)
          return (
            <g key={`${category}-${categoryIndex}`}>
              {resolvedSeries.map((item, seriesIndex) => {
                const value = item.values[categoryIndex] || 0
                const barHeight = value > 0 ? Math.max(3, y(0) - y(value)) : 0
                const barX = centerSingleBars && visibleSeries.length === 1
                  ? left + categoryIndex * groupWidth + (groupWidth - barWidth) / 2
                  : startX + seriesIndex * (barWidth + barsSpace)
                const barY = y(0) - barHeight
                return (
                  <g key={item.name}>
                    <Tooltip title={tooltip ? tooltip(categoryIndex, seriesIndex) : ''} arrow>
                      <rect
                        x={barX}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx={3}
                        fill={item.color}
                        style={{ cursor: 'pointer' }}
                      />
                    </Tooltip>
                    {showValues && value > 0 && (
                      <text
                        x={barX + barWidth / 2}
                        y={barY - 5}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={600}
                        fill={valueFill}
                        pointerEvents="none"
                      >
                        {formatAxis(value)}
                      </text>
                    )}
                  </g>
                )
              })}
              {(() => {
                const labelX = left + categoryIndex * groupWidth + groupWidth / 2
                const labelY = height - bottom + 16
                const text = !rotateLabels && String(category || '').length <= 20
                  ? category
                  : category.length > 14 ? `${category.slice(0, 13)}…` : category
                return (
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor={rotateLabels ? 'end' : 'middle'}
                    transform={rotateLabels ? `rotate(-35 ${labelX} ${labelY})` : undefined}
                    fontSize={11}
                    fill={axisFill}
                  >
                    {text}
                  </text>
                )
              })()}
            </g>
          )
        })}
      </svg>
      {legend && (
        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, mt: 1, flexWrap: 'wrap' }}>
          {resolvedSeries.map((item) => <LegendDot key={item.name} label={item.name} color={item.color} />)}
        </Box>
      )}
    </Box>
  )
}
