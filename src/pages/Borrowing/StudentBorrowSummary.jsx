import { useMemo } from 'react'
import { Alert, Box, Button, Grid, Paper, Typography } from '@mui/material'

function daysUntilDue(dueDate) {
  if (!dueDate) return null
  const due = new Date(dueDate)
  if (Number.isNaN(due.getTime())) return null
  const vietnamOffsetMs = 7 * 60 * 60 * 1000
  const todayVn = new Date(Date.now() + vietnamOffsetMs)
  const dueVn = new Date(due.getTime() + vietnamOffsetMs)
  const todayUtc = Date.UTC(todayVn.getUTCFullYear(), todayVn.getUTCMonth(), todayVn.getUTCDate())
  const dueUtc = Date.UTC(dueVn.getUTCFullYear(), dueVn.getUTCMonth(), dueVn.getUTCDate())
  return Math.floor((dueUtc - todayUtc) / 86400000)
}

/**
 * Thẻ tóm tắt vòng đời mượn - trả của sinh viên và nhóm:
 * đang giữ bao nhiêu món, sắp đến hạn, quá hạn (bị khóa mượn mới) và đã hoàn tất.
 */
export default function StudentBorrowSummary({ borrowRequests, isOverdueFn, onSelectFilter }) {
  const stats = useMemo(() => {
    let holdingRequests = 0
    let holdingItems = 0
    let dueSoonRequests = 0
    let overdueRequests = 0
    let readyRequests = 0
    let returnedRequests = 0
    let returnedOnTime = 0

    borrowRequests.forEach((req) => {
      const overdue = isOverdueFn(req)
      if (req.status === 'Ready') readyRequests += 1

      if (req.status === 'Borrowing' || req.status === 'Overdue' || overdue) {
        holdingRequests += 1
        holdingItems += Number(req.itemCount || 0)
        if (overdue) {
          overdueRequests += 1
        } else {
          const left = daysUntilDue(req.dueDate)
          if (left !== null && left >= 0 && left <= 3) dueSoonRequests += 1
        }
      }

      if (req.status === 'Returned') {
        returnedRequests += 1
        if (req.returnedAt && req.dueDate) {
          const returnedTime = new Date(req.returnedAt).getTime()
          const dueEnd = new Date(req.dueDate).getTime() + 86400000
          if (!Number.isNaN(returnedTime) && !Number.isNaN(dueEnd) && returnedTime <= dueEnd) {
            returnedOnTime += 1
          }
        }
      }
    })

    const rateDenominator = returnedRequests + overdueRequests
    const onTimeRate = rateDenominator > 0 ? Math.round((returnedOnTime / rateDenominator) * 100) : null
    return {
      holdingRequests,
      holdingItems,
      dueSoonRequests,
      overdueRequests,
      readyRequests,
      returnedRequests,
      onTimeRate,
    }
  }, [borrowRequests, isOverdueFn])

  const tiles = [
    {
      key: 'holding',
      label: 'Đang giữ thiết bị',
      value: `${stats.holdingRequests} đơn`,
      hint: `${stats.holdingItems} loại linh kiện đang mượn`,
      color: '#1F3A5F',
      bg: '#eff6ff',
      border: '#bfdbfe',
      onClick: () => onSelectFilter('active'),
    },
    {
      key: 'dueSoon',
      label: 'Sắp đến hạn (≤ 3 ngày)',
      value: `${stats.dueSoonRequests} đơn`,
      hint: stats.dueSoonRequests > 0 ? 'Cần tạo phiếu trả sớm' : 'Không có đơn sắp hết hạn',
      color: stats.dueSoonRequests > 0 ? '#b45309' : '#334155',
      bg: stats.dueSoonRequests > 0 ? '#fffbeb' : '#f8fafc',
      border: stats.dueSoonRequests > 0 ? '#fde68a' : '#e2e8f0',
      onClick: () => onSelectFilter('active'),
    },
    {
      key: 'overdue',
      label: 'Đang quá hạn',
      value: `${stats.overdueRequests} đơn`,
      hint: stats.overdueRequests > 0 ? 'Tạm khóa mượn mới cho tới khi trả xong' : 'Không có đơn quá hạn',
      color: stats.overdueRequests > 0 ? '#dc2626' : '#15803d',
      bg: stats.overdueRequests > 0 ? '#fef2f2' : '#f0fdf4',
      border: stats.overdueRequests > 0 ? '#fecaca' : '#bbf7d0',
      onClick: () => onSelectFilter('overdue'),
    },
    {
      key: 'returned',
      label: 'Đã hoàn tất',
      value: `${stats.returnedRequests} đơn`,
      hint: stats.overdueRequests > 0
        ? `Còn ${stats.overdueRequests} đơn quá hạn chưa trả`
        : stats.onTimeRate !== null
          ? `Trả đúng hạn ${stats.onTimeRate}%`
          : 'Chưa có đơn hoàn tất',
      color: '#15803d',
      bg: '#f8fafc',
      border: '#e2e8f0',
      onClick: () => onSelectFilter('history'),
    },
  ]

  return (
    <Box sx={{ mb: 2.5 }}>
      <Grid container spacing={1.5} sx={{ mb: stats.overdueRequests > 0 || stats.readyRequests > 0 ? 1.5 : 0 }}>
        {tiles.map((tile) => (
          <Grid key={tile.key} size={{ xs: 6, md: 3 }}>
            <Paper
              elevation={0}
              onClick={tile.onClick}
              sx={{
                p: 1.75,
                borderRadius: 2,
                bgcolor: tile.bg,
                border: `1px solid ${tile.border}`,
                cursor: 'pointer',
                height: '100%',
                transition: 'transform 0.12s ease',
                '&:hover': { transform: 'translateY(-1px)' },
              }}
            >
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
                {tile.label}
              </Typography>
              <Typography sx={{ fontSize: 22, fontWeight: 800, color: tile.color, my: 0.25 }}>
                {tile.value}
              </Typography>
              <Typography sx={{ fontSize: 11, color: '#64748b' }}>
                {tile.hint}
              </Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      {stats.overdueRequests > 0 && (
        <Alert
          severity="error"
          sx={{ mb: stats.readyRequests > 0 ? 1 : 0, borderRadius: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => onSelectFilter('overdue')}
              sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              Xem đơn quá hạn
            </Button>
          }
        >
          Bạn hoặc nhóm đang có <strong>{stats.overdueRequests} đơn quá hạn</strong> chưa trả. Hệ thống tạm khóa gửi đơn mượn mới và mượn bổ sung cho tới khi hoàn tất trả hoặc xử lý đơn quá hạn.
        </Alert>
      )}

      {stats.readyRequests > 0 && (
        <Alert severity="info" sx={{ borderRadius: 2 }}>
          Bạn có <strong>{stats.readyRequests} đơn đã sẵn sàng</strong> tại phòng lab. Nhớ mang <strong>thẻ sinh viên</strong> khi đến nhận linh kiện.
        </Alert>
      )}
    </Box>
  )
}
