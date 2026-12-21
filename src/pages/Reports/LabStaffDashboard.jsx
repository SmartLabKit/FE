import { useState } from 'react'
import { AccessTime, AssignmentReturnOutlined, LocalShippingOutlined, NorthEast, MoveToInboxOutlined } from '@mui/icons-material'
import { Alert, Box, Button, Chip, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { Link, useSearchParams } from 'react-router-dom'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useReport } from '../../hooks/useReport'
import { borrowService } from '../../services/borrowService'
import { inventoryService } from '../../services/inventoryService'
import { reportService } from '../../services/reportService'
import { returnSlipService } from '../../services/returnSlipService'
import { formatVietnamDateTime, getVietnamDateInputValue } from '../../utils/dateFormatting'
import { DashboardFrame, DashboardReportLinks, DashboardWork, DashboardWorkRow } from './OperationsDashboardUi'
import { getAllPages } from '../../utils/pagination'
import { reportValue } from './operationsDashboardData'
import { formatDate, formatNumber } from './reportFormat'
import { ReportSection, ReportTable } from './reportUi'

const reports = [['summary', 'Tổng kết kỳ'], ['borrowing', 'Mượn trả'], ['issues', 'Sự cố']]
const borrowStatuses = ['Approved', 'Ready', 'Borrowing', 'Overdue']
const scheduleBuckets = [
  { key: 'late', label: 'Trễ hẹn', color: 'error', includes: (day, today) => day < today },
  { key: 'today', label: 'Hôm nay', color: 'primary', includes: (day, today) => day === today },
  { key: 'future', label: 'Sắp tới', color: 'success', includes: (day, today) => day > today },
]

function borrowTask(order, status, message, details, icon, tone) {
  return {
    key: order.borrowRequestId,
    title: [order.requestCode, order.teamName || order.projectTitle].filter(Boolean).join(' · '),
    details: [order.roomCode, details, order.itemCount != null && formatNumber(order.itemCount) + ' món'].filter(Boolean).join(' · '),
    to: '/borrow/lab-orders?' + new URLSearchParams({ status, open: order.borrowRequestId }),
    status: message, icon, tone,
  }
}

function returnTask(slip, message, detail, tone = 'success') {
  return {
    key: slip.returnSlipId,
    title: [slip.slipCode, slip.projectTitle || slip.requesterName].filter(Boolean).join(' · '),
    details: [slip.roomCode, detail, slip.itemCount != null && formatNumber(slip.itemCount) + ' món'].filter(Boolean).join(' · '),
    to: '/borrow/return-slips/' + slip.returnSlipId,
    status: message, icon: AssignmentReturnOutlined, tone,
  }
}

function ScheduleBucket({ label, color, rows }) {
  const [limit, setLimit] = useState(2)
  return (
    <Box sx={{ px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" sx={{ fontWeight: 750 }}>{label}</Typography>
        <Chip size="small" color={color} variant="outlined" label={formatNumber(rows.length) + ' lịch'} />
      </Stack>
      {rows.length === 0 && <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>Không có lịch.</Typography>}
      {rows.slice(0, limit).map(({ key, ...row }) => <DashboardWorkRow key={key} {...row} />)}
      {rows.length > limit && (
        <Button size="small" onClick={() => setLimit((value) => value + 6)} sx={{ textTransform: 'none' }}>Xem thêm lịch</Button>
      )}
    </Box>
  )
}

const labColumns = [
  {
    key: 'room',
    label: 'Lab',
    render: ({ roomCode, roomName }) => (
      <Stack>
        <b>{roomCode}</b>
        <Typography variant="caption" color="text.secondary">{roomName}</Typography>
      </Stack>
    ),
  },
  { key: 'available', label: 'SL có thể mượn', align: 'right' },
  { key: 'out', label: 'Mã hết hàng', align: 'right', render: (row) => (
    <Typography variant="body2" color={row.hasOut ? 'error.main' : 'text.primary'} sx={{ fontWeight: row.hasOut ? 700 : 400 }}>
      {row.out}
    </Typography>
  ) },
  { key: 'below', label: 'Mã dưới mức', align: 'right' },
  { key: 'borrowing', label: 'Đơn đang mượn', align: 'right' },
]

export default function LabStaffDashboard() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selected, setSelected] = useState('')
  const [revision, setRevision] = useState(0)
  useEntityChanged(() => setRevision((value) => value + 1))
  const today = getVietnamDateInputValue()
  const labs = useReport(() => inventoryService.getLabRooms(), [revision])
  const assigned = (labs.data ?? []).filter(({ isMine }) => isMine)
  const requestedRoom = searchParams.get('roomId')
  const room = assigned.find(({ roomId }) => roomId === requestedRoom)
  const shownLabs = room ? [room] : assigned
  const activeRoomIds = new Set(shownLabs.map(({ roomId }) => roomId))
  const hasLabs = assigned.length > 0

  const borrows = useReport(() => Promise.all(borrowStatuses.map((status) => (
    getAllPages(borrowService.getLabBorrowRequests, { status })
  ))), [revision], hasLabs)
  const slips = useReport(() => Promise.all(['Pending', 'Approved'].map((status) => returnSlipService.getAll({ status }))), [revision], hasLabs)
  const stock = useReport(() => Promise.all(assigned.map(async ({ roomId }) => {
    try {
      const rows = await getAllPages(reportService.getStockSummary, { roomId })
      const totals = { available: 0, out: 0, below: 0 }
      for (const row of rows) {
        totals.available += row.available
        if (row.available === 0) totals.out += 1
        if (row.available > 0 && row.minStock != null && row.available < row.minStock) totals.below += 1
      }
      return [roomId, totals]
    } catch {
      return [roomId, null]
    }
  })).then((result) => new Map(result)), [revision, assigned.map(({ roomId }) => roomId)], hasLabs)

  const [approved = [], ready = [], borrowing = [], overdue = []] = borrows.data ?? []
  const [pendingSlips = [], approvedSlips = []] = slips.data ?? []
  const inScope = (row) => activeRoomIds.has(row.roomId)
  const activeById = new Map([...borrowing, ...overdue].filter(inScope).map((row) => [row.borrowRequestId, row]))
  const active = [...activeById.values()]

  const pickupSchedule = ready.filter(inScope).flatMap((order) => {
    const day = getVietnamDateInputValue(order.borrowDate ?? '')
    return day ? [{
      ...borrowTask(order, 'Ready', day < today ? 'Trễ hẹn bàn giao' : 'Bàn giao', 'Hẹn nhận ' + formatDate(day), LocalShippingOutlined, day < today ? 'error' : 'secondary'),
      day,
    }] : []
  }).sort((a, b) => a.day.localeCompare(b.day))
  const returnSchedule = approvedSlips.filter(inScope).flatMap((slip) => {
    const day = getVietnamDateInputValue(slip.appointmentDate ?? '')
    return day ? [{ ...returnTask(slip, day < today ? 'Trễ hẹn nhận trả' : 'Nhận trả', 'Hẹn trả ' + formatDate(day), day < today ? 'error' : 'success'), day }] : []
  }).sort((a, b) => a.day.localeCompare(b.day))
  const schedule = [...pickupSchedule, ...returnSchedule].sort((a, b) => a.day.localeCompare(b.day))

  const groups = [
    {
      key: 'approved', label: 'Đơn chờ tiếp nhận', hint: 'Giảng viên đã duyệt', icon: MoveToInboxOutlined, tone: 'primary', report: borrows,
      rows: approved.filter(inScope).map((order) => borrowTask(
        order, 'Approved', 'Chờ tiếp nhận', order.approvedAt && 'Duyệt ' + formatVietnamDateTime(order.approvedAt), MoveToInboxOutlined, 'primary',
      )),
    },
    {
      key: 'ready', label: 'Đến lịch bàn giao', hint: 'Hôm nay hoặc trễ hẹn', icon: LocalShippingOutlined, tone: 'secondary', report: borrows,
      rows: pickupSchedule.filter(({ day }) => day <= today),
    },
    {
      key: 'returns', label: 'Phiếu trả cần xử lý', hint: 'Chờ duyệt hoặc đã đến ngày hẹn', icon: AssignmentReturnOutlined, tone: 'success', report: slips,
      rows: [
        ...returnSchedule.filter(({ day }) => day <= today),
        ...pendingSlips.filter(inScope).map((slip) => returnTask(slip, 'Chờ duyệt', slip.createdAt && 'Gửi ' + formatDate(slip.createdAt), 'warning')),
      ],
    },
    {
      key: 'overdue', label: 'Đơn mượn quá hạn', hint: 'Chưa trả sau hạn', icon: AccessTime, tone: 'error', report: borrows,
      rows: active.filter((row) => row.isOverdue).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))).map((order) => (
        borrowTask(order, 'Overdue', 'Quá hạn', 'Hạn trả ' + formatDate(order.dueDate), AccessTime, 'error')
      )),
    },
  ]
  const tiles = groups.map(({ key, label, hint, rows, report, icon: Icon, tone }) => ({
    key, label, hint, icon: <Icon fontSize="small" />, color: tone + '.main',
    value: reportValue({ loading: labs.loading || report.loading, error: labs.error || report.error }, rows.length),
    selected: selected === key,
    onClick: () => setSelected((current) => current === key ? '' : key),
  }))

  const stockRows = shownLabs.map((lab) => {
    const totals = stock.data?.get(lab.roomId)
    return {
      ...lab,
      available: reportValue(stock, totals?.available),
      out: reportValue(stock, totals?.out),
      hasOut: !stock.loading && totals?.out > 0,
      below: reportValue(stock, totals?.below),
      borrowing: reportValue(borrows, active.filter(({ roomId }) => roomId === lab.roomId).length),
    }
  })

  const updateRoom = (id) => {
    const params = new URLSearchParams(searchParams)
    if (id) params.set('roomId', id)
    else params.delete('roomId')
    setSearchParams(params, { replace: true })
    setSelected('')
  }

  return (
    <DashboardFrame
      title="Tổng quan phòng lab"
      subtitle="Đơn mượn, bàn giao và nhận trả tại các lab phụ trách"
      action={
        <TextField
          select
          size="small"
          label="Phòng lab"
          value={room?.roomId ?? ''}
          disabled={!hasLabs}
          onChange={(event) => updateRoom(event.target.value)}
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          sx={{ minWidth: { sm: 240 }, maxWidth: '100%', bgcolor: 'background.paper' }}
        >
          <MenuItem value="">Các lab phụ trách</MenuItem>
          {assigned.map((lab) => <MenuItem key={lab.roomId} value={lab.roomId}>{lab.roomCode} · {lab.roomName}</MenuItem>)}
        </TextField>
      }
      tiles={tiles}
    >
      {labs.error && <Alert severity="error" sx={{ mb: 2 }}>{labs.error}</Alert>}
      {!labs.loading && !labs.error && !hasLabs && <Alert severity="info" sx={{ mb: 2 }}>Bạn chưa được phân công phòng lab.</Alert>}
      <Grid container columnSpacing={2}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <DashboardWork key={(room?.roomId ?? '') + ':' + selected} groups={groups} selected={selected} clear={() => setSelected('')} />
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <ReportSection
            title="Lịch giao và nhận trả"
            subtitle={'Theo ngày hẹn · Hôm nay ' + formatDate(today)}
            loading={labs.loading || borrows.loading || slips.loading}
            error={labs.error || borrows.error || slips.error}
          >
            {scheduleBuckets.map(({ key, label, color, includes }) => (
              <ScheduleBucket key={(room?.roomId ?? '') + key} label={label} color={color} rows={schedule.filter(({ day }) => includes(day, today))} />
            ))}
          </ReportSection>
        </Grid>
        <Grid size={{ xs: 12, lg: 7 }}>
          <ReportSection
            title="Tồn và mượn tại lab phụ trách"
            subtitle="So sánh số lượng sẵn sàng tại từng lab với mức tối thiểu của linh kiện"
            action={
              <Button
                component={Link}
                to={'/class-setup/admin/components' + (room ? '?' + new URLSearchParams({ room: room.roomCode }) : '')}
                size="small"
                endIcon={<NorthEast />}
                sx={{ textTransform: 'none' }}
              >
                Xem linh kiện
              </Button>
            }
            loading={labs.loading}
            error={labs.error}
          >
            {(shownLabs.some(({ roomId }) => stock.data?.get(roomId) === null) || borrows.error) && (
              <Alert severity="warning" sx={{ m: 2 }}>Một số số liệu tồn hoặc mượn chưa tải được.</Alert>
            )}
            <ReportTable columns={labColumns} rows={stockRows} rowKey={(row) => row.roomId} emptyText="Chưa có lab được phân công." />
          </ReportSection>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <DashboardReportLinks reports={reports} roomId={room?.roomId} />
        </Grid>
      </Grid>
    </DashboardFrame>
  )
}
