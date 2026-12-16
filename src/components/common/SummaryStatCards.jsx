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
          <Card variant="outlined" sx={{ borderColor: '#DCE2EA', bgcolor: '#FAFBFD', height: '100%' }}>
            <CardContent sx={{ py: 1.5, px: 2, '&:last-child': { pb: 1.5 } }}>
              <Typography sx={{ fontSize: 12, color: '#64748B', fontWeight: 500 }}>
                {item.label}
              </Typography>
              <Typography
                sx={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: item.color || '#1E293B',
                  mt: 0.25,
                  lineHeight: 1.3,
                }}
              >
                {item.value}
              </Typography>
              {item.hint && (
                <Typography sx={{ fontSize: 11, color: '#64748B', mt: 0.25 }}>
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
