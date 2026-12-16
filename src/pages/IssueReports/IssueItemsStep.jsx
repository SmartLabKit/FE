import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material'
import { formatVietnamDate } from '../../utils/dateFormatting'
import { labCode } from '../../utils/labLabel'

const LINE_STATUS = {
  Issued: { label: 'Đang mượn', color: 'primary' },
  Returned: { label: 'Đã trả', color: 'success' },
  Damaged: { label: 'Đã ghi nhận hỏng', color: 'error' },
  Lost: { label: 'Đã ghi nhận mất', color: 'error' },
  Pending: { label: 'Thiết bị thay thế, chờ giao', color: 'info' },
}

const isSelectable = (item) => item.status === 'Issued' && Boolean(item.itemCode)

function lineStatus(item) {
  if (item.status === 'Issued' && !item.itemCode) return { label: 'Vật tư tiêu hao', color: 'default' }
  return LINE_STATUS[item.status] || { label: item.status, color: 'default' }
}

/** Bước 2: xem đơn và chọn món bị hư. Món đã trả, đã ghi nhận và vật tư tiêu hao không chọn được. */
export default function IssueItemsStep({ order, busy, onPick }) {
  const items = [...(order.items || [])].sort((a, b) => Number(isSelectable(b)) - Number(isSelectable(a)))
  const hasSelectable = items.some(isSelectable)

  return (
    <>
      <Paper variant="outlined" sx={{ p: 1.75, bgcolor: 'action.hover', borderColor: 'divider' }}>
        <Typography sx={{ fontWeight: 800 }}>Đơn {order.requestCode}</Typography>
        <Typography variant="body2">
          {[order.requesterName, order.studentCode, order.classCode].filter(Boolean).join(' · ')}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {[order.projectTitle, labCode(order, ''), `hạn trả ${formatVietnamDate(order.dueDate)}`].filter(Boolean).join(' · ')}
        </Typography>
      </Paper>

      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {hasSelectable ? 'Chọn thiết bị gặp sự cố' : 'Đơn không còn thiết bị nào đang mượn'}
        </Typography>
        {hasSelectable && (
          <Typography variant="caption" color="text.secondary">
            Ghi nhận từng thiết bị một (mỗi thiết bị có ảnh/lý do riêng); nếu hư nhiều món, sau khi lưu có thể bấm &ldquo;Ghi tiếp thiết bị khác&rdquo;.
          </Typography>
        )}
      </Box>
      <Stack spacing={1}>
        {items.map((item) => {
          const selectable = isSelectable(item)
          const status = lineStatus(item)
          return (
            <Paper
              key={item.borrowItemId}
              variant="outlined"
              sx={{
                p: 1.25,
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                opacity: selectable ? 1 : 0.6,
                borderColor: 'divider',
              }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.componentName}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {[
                    item.itemCode || item.componentCode,
                    item.serialNumber && `Số sê-ri ${item.serialNumber}`,
                    !item.itemCode && `${item.quantity} ${item.unit || ''}`,
                  ].filter(Boolean).join(' · ')}
                </Typography>
              </Box>
              <Chip size="small" variant="outlined" color={status.color} label={status.label} />
              {selectable && (
                <Button
                  size="small"
                  variant="contained"
                  color="warning"
                  disabled={busy}
                  onClick={() => onPick(item)}
                  sx={{ textTransform: 'none', fontWeight: 700, flexShrink: 0 }}
                >
                  Báo sự cố
                </Button>
              )}
            </Paper>
          )
        })}
      </Stack>
    </>
  )
}
