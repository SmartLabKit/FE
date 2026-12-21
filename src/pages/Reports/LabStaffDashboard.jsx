import { useState } from 'react'
import {
  AccessTime, AssignmentReturnOutlined, LocalShippingOutlined, MoveToInboxOutlined, NorthEast,
} from '@mui/icons-material'
import { Alert, Box, Button, Grid, MenuItem, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import { Link, useSearchParams } from 'react-router-dom'
import DotStatus from '../../components/common/DotStatus'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useReport } from '../../hooks/useReport'
import { borrowService } from '../../services/borrowService'
import { inventoryService } from '../../services/inventoryService'
import { returnSlipService } from '../../services/returnSlipService'
import { formatVietnamDateTime, getVietnamDateInputValue } from '../../utils/dateFormatting'
import { DashboardFrame, DashboardReportLinks, DashboardWork, DashboardWorkRow } from './OperationsDashboardUi'
import { getAllPages } from '../../utils/pagination'
import LabStockSection from './LabStockSection'
import { reportValue } from './operationsDashboardData'
import { formatDate, formatNumber } from './reportFormat'
import { ReportSection } from './reportUi'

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

function SchedulePanel({ schedule, today }) {
  const [bucketKey, setBucketKey] = useState('today')
  const [limit, setLimit] = useState(4)

  const counts = {
    today: schedule.filter(({ day }) => day === today).length,
    late: schedule.filter(({ day }) => day < today).length,
    future: schedule.filter(({ day }) => day > today).length,
  }

  const tabs = [
    { key: 'today', label: 'Hôm nay', count: counts.today, accent: '#2563eb' },
    { key: 'late', label: 'Trễ hẹn', count: counts.late, accent: '#dc2626' },
    { key: 'future', label: 'Sắp tới', count: counts.future, accent: '#16a34a' },
  ]

  const activeBucket = scheduleBuckets.find((b) => b.key === bucketKey) || scheduleBuckets[1]
  const rows = schedule.filter(({ day }) => activeBucket.includes(day, today))

  return (
    <Box>
      <Box sx={{ px: 2, pt: 1.5, pb: 1.25 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 0.5,
            p: 0.5,
            borderRadius: 2,
            bgcolor: 'action.hover',
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          {tabs.map((t) => {
            const active = bucketKey === t.key
            return (
              <Box
                key={t.key}
                component="button"
                type="button"
                onClick={() => {
                  setBucketKey(t.key)
                  setLimit(4)
                }}
                sx={{
                  border: 0,
                  cursor: 'pointer',
                  py: 0.75,
                  px: 1,
                  borderRadius: 1.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 0.75,
                  whiteSpace: 'nowrap',
                  fontFamily: 'inherit',
                  fontSize: 12.5,
                  fontWeight: active ? 700 : 600,
                  color: active ? 'text.primary' : 'text.secondary',
                  bgcolor: active ? 'background.paper' : 'transparent',
                  boxShadow: active ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                  transition: 'all 0.15s ease',
                  '&:hover': { color: 'text.primary' },
                }}
              >
                <span>{t.label}</span>
                <Box
                  component="span"
                  sx={{
                    minWidth: 20,
                    height: 18,
                    px: 0.6,
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    fontWeight: 700,
                    bgcolor: t.count > 0 ? `${t.accent}18` : 'action.selected',
                    color: t.count > 0 ? t.accent : 'text.secondary',
                  }}
                >
                  {formatNumber(t.count)}
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>

      {rows.length === 0 ? (
        <Box sx={{ px: 2, py: 3.5, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Không có lịch {activeBucket.label.toLowerCase()}.
          </Typography>
        </Box>
      ) : (
        <>
          <Stack divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />} sx={{ px: 2 }}>
            {rows.slice(0, limit).map(({ key, ...row }) => <DashboardWorkRow key={key} {...row} />)}
          </Stack>
          {rows.length > limit && (
            <Box sx={{ px: 2, py: 1, bgcolor: 'action.hover', textAlign: 'right' }}>
              <Button size="small" onClick={() => setLimit((value) => value + 6)} sx={{ textTransform: 'none' }}>
                Xem thêm ({rows.length - limit})
              </Button>
            </Box>
          )}
        </>
      )}
    </Box>
  )
}

async function loadAssignedStock(roomId) {
  const [assignments, components, availableItems] = await Promise.all([
    inventoryService.getLabRoomComponents(roomId),
    getAllPages(inventoryService.getComponentPage, { roomId, isActive: true }),
    getAllPages(inventoryService.getComponentItems, { roomId, status: 'Available' }),
  ])
  const minimumById = new Map(components.map(({ componentId, minStock }) => [componentId, minStock]))
  const availableById = new Map()
  for (const { componentId } of availableItems) {
    availableById.set(componentId, (availableById.get(componentId) ?? 0) + 1)
  }
  // quantityInLab gồm cả thiết bị đang mượn, nên chỉ dùng trực tiếp cho vật tư tiêu hao.
  return assignments.filter(({ isActive }) => isActive !== false).map((component) => ({
    componentId: component.componentId,
    componentName: component.componentName,
    componentCode: component.shortCode || component.componentCode || component.componentId,
    unit: component.unit,
    available: component.trackingType === 'CONSUMABLE' ? component.quantityInLab : availableById.get(component.componentId) ?? 0,
    minStock: minimumById.get(component.componentId),
  }))
}

export default function LabStaffDashboard() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selected, setSelected] = useState('')
  const [revision, setRevision] = useState(0)
  useEntityChanged(() => setRevision((value) => value + 1))
  const today = getVietnamDateInputValue()
  const labs = useReport(() => inventoryService.getLabRooms(), [revision])
  const assigned = (labs.data ?? []).filter(({ isMine }) => isMine)
  const requestedRoom = searchParams.get('roomId')
  const room = assigned.find(({ roomId }) => roomId === requestedRoom) ?? (assigned.length === 1 ? assigned[0] : undefined)
  const shownLabs = room ? [room] : assigned
  const activeRoomIds = new Set(shownLabs.map(({ roomId }) => roomId))
  const hasLabs = assigned.length > 0

  const borrows = useReport(() => Promise.all(borrowStatuses.map((status) => (
    getAllPages(borrowService.getLabBorrowRequests, { status })
  ))), [revision], hasLabs)
  const slips = useReport(() => Promise.all(['Pending', 'Approved'].map((status) => returnSlipService.getAll({ status }))), [revision], hasLabs)
  const [approved = [], ready = [], borrowing = [], overdue = []] = borrows.data ?? []
  const [pendingSlips = [], approvedSlips = []] = slips.data ?? []
  const inScope = (row) => activeRoomIds.has(row.roomId)
  const activeById = new Map([...borrowing, ...overdue].filter(inScope).map((row) => [row.borrowRequestId, row]))
  const active = [...activeById.values()]
  const overdueOrders = active.filter((row) => row.isOverdue).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))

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
      key: 'overdue',
      label: 'Đơn mượn quá hạn',
      hint: `Trong ${formatNumber(active.length)} đơn đang mượn`,
      icon: AccessTime,
      tone: 'error',
      report: borrows,
      rows: overdueOrders.map((order) => (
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
        assigned.length === 1 ? (
          <Typography sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary' }}>
            {assigned[0].roomCode} · {assigned[0].roomName}
          </Typography>
        ) : (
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
        )
      }
      tiles={tiles}
    >
      {labs.error && <Alert severity="error" sx={{ mb: 2 }}>{labs.error}</Alert>}
      {!labs.loading && !labs.error && !hasLabs && <Alert severity="info" sx={{ mb: 2 }}>Bạn chưa được phân công phòng lab.</Alert>}
      <Grid container spacing={2.5} alignItems="stretch">
        <Grid size={{ xs: 12, lg: 7 }}>
          <DashboardWork
            key={(room?.roomId ?? '') + ':' + selected}
            groups={groups}
            selected={selected}
            clear={() => setSelected('')}
          />
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <ReportSection
            title="Lịch giao và nhận trả"
            subtitle={'Theo ngày hẹn · Hôm nay ' + formatDate(today)}
            loading={labs.loading || borrows.loading || slips.loading}
            error={labs.error || borrows.error || slips.error}
          >
            <SchedulePanel key={room?.roomId ?? 'all'} schedule={schedule} today={today} />
          </ReportSection>
        </Grid>
        <Grid size={12}>
          <LabStockSection
            title="Tồn kho tại lab phụ trách"
            labs={shownLabs}
            loadRoomStock={loadAssignedStock}
            revision={revision}
            roomsLoading={labs.loading}
            roomsError={labs.error}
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
          />
        </Grid>
        <Grid size={12}>
          <DashboardReportLinks reports={reports} roomId={room?.roomId} columns={3} />
        </Grid>
      </Grid>
    </DashboardFrame>
  )
}
