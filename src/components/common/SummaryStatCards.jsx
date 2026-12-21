import { Box, Card, CardContent, Grid, Typography } from '@mui/material'

/**
 * Hàng thẻ thống kê tổng quan ở đầu mỗi trang/tab nghiệp vụ (màu dịu, gọn gàng).
 * items: [{ label, value, color?, hint? }]
 */
export default function SummaryStatCards({ items = [] }) {
  if (!items.length) return null

  return (
    <Grid container spacing={1.5} sx={{ mb: 2 }}>
      {items.map((item) => (
        <Grid key={item.label} size={{ xs: 6, md: 12 / Math.min(items.length, 4) }}>
          <Card
            variant="outlined"
            onClick={item.onClick}
            sx={{
              borderColor: item.active ? (item.color || 'primary.main') : 'divider',
              borderWidth: item.active ? 1.5 : 1,
              bgcolor: item.active ? 'action.hover' : 'background.paper',
              height: '100%',
              cursor: item.onClick ? 'pointer' : 'default',
              transition: 'border-color 0.15s ease, background-color 0.15s ease',
              ...(item.onClick ? { '&:hover': { borderColor: item.color || 'primary.main' } } : {}),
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
                  color: item.color || 'text.primary',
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
      ))}
    </Grid>
  )
}
