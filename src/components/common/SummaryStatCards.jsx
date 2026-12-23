import { Box, Card, CardContent, Grid, Typography, useTheme } from '@mui/material'

const DARK_COLOR_MAP = {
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

/**
 * Hàng thẻ thống kê tổng quan ở đầu mỗi trang/tab nghiệp vụ (màu dịu, gọn gàng).
 * items: [{ label, value, color?, hint? }]
 */
export default function SummaryStatCards({ items = [] }) {
  const theme = useTheme()
  if (!items.length) return null

  const resolveColor = (color) => {
    if (!color) return 'text.primary'
    if (theme.palette.mode === 'dark' && DARK_COLOR_MAP[color]) {
      return DARK_COLOR_MAP[color]
    }
    return color
  }

  return (
    <Grid container spacing={1.5} sx={{ mb: 2 }}>
      {items.map((item) => {
        const displayColor = resolveColor(item.color)
        return (
        <Grid key={item.label} size={{ xs: 6, md: 12 / Math.min(items.length, 4) }}>
          <Card
            variant="outlined"
            onClick={item.onClick}
            sx={{
              borderColor: item.active ? (item.color ? displayColor : 'primary.main') : 'divider',
              borderWidth: item.active ? 1.5 : 1,
              bgcolor: item.active ? 'action.hover' : 'background.paper',
              height: '100%',
              cursor: item.onClick ? 'pointer' : 'default',
              transition: 'border-color 0.15s ease, background-color 0.15s ease',
              ...(item.onClick ? { '&:hover': { borderColor: item.color ? displayColor : 'primary.main' } } : {}),
            }}
          >
            <CardContent sx={{ py: 1.5, px: 2, '&:last-child': { pb: 1.5 } }}>
              <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 500 }}>
                {item.label}
              </Typography>
              <Typography
                noWrap
                title={typeof item.value === 'string' ? item.value : undefined}
                sx={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: displayColor,
                  mt: 0.25,
                  lineHeight: 1.3,
                }}
              >
                {item.value}
              </Typography>
              {item.hint && (
                <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.25 }}>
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
