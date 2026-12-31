import { useState } from 'react'
import {
  AccessTime, ArrowForward, AssignmentReturnOutlined, EventNoteOutlined, FactCheckOutlined,
  MoveToInboxOutlined, NorthEast, OutboxOutlined, ReportProblemOutlined,
} from '@mui/icons-material'
import { Alert, Box, Button, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { Link, useSearchParams } from 'react-router-dom'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useReport } from '../../hooks/useReport'
import { borrowService } from '../../services/borrowService'
import { inventoryService } from '../../services/inventoryService'
import { issueReportService } from '../../services/issueReportService'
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

function daysUntilVietnamDay(dueDate, todayYmd) {
  if (!dueDate || !todayYmd) return null
  const dueYmd = getVietnamDateInputValue(dueDate)
  if (!dueYmd) return null
  const [y1, m1, d1] = todayYmd.split('-').map(Number)
  const [y2, m2, d2] = dueYmd.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000)
}

function OperationalPulseCard({ title, count, loading, subtitle, actionLabel, to, icon: Icon, tone }) {
  const active = !loading && count > 0
  return (
    <Box
      component={Link}
      to={to}
      sx={(theme) => {
        const accent = theme.palette[tone]?.main || theme.palette.primary.main
        return {
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          p: 1.75,
          height: '100%',
          borderRadius: 2.5,
          textDecoration: 'none',
          color: 'inherit',
          position: 'relative',
          overflow: 'hidden',
          border: '1px solid',
          borderColor: active ? alpha(accent, 0.35) : 'divider',
          bgcolor: active ? alpha(accent, theme.palette.mode === 'dark' ? 0.12 : 0.05) : 'background.paper',
          transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
          '&::before': active ? {
            content: '""',
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: 3.5,
            bgcolor: accent,
          } : undefined,
          '&:hover': {
            transform: 'translateY(-2px)',
            borderColor: alpha(accent, 0.55),
            boxShadow: theme.palette.mode === 'dark'
              ? '0 8px 20px rgba(0, 0, 0, 0.32)'
              : '0 8px 20px rgba(15, 23, 42, 0.07)',
            '& .pulse-arrow': { transform: 'translateX(3px)' },
          },
        }
      }}
    >
      <Box
        sx={(theme) => {
          const accent = theme.palette[tone]?.main || theme.palette.primary.main
          return {
            width: 42,
            height: 42,
            borderRadius: 2,
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
            color: active ? accent : theme.palette.text.secondary,
            bgcolor: active ? alpha(accent, 0.14) : theme.palette.action.hover,
          }
        }}
      >
        <Icon fontSize="small" />
      </Box>

      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }} noWrap>
            {title}
          </Typography>
          {active && (
            <Box
              sx={(theme) => ({
                width: 7,
                height: 7,
                borderRadius: '50%',
                flexShrink: 0,
                bgcolor: theme.palette[tone]?.main || theme.palette.primary.main,
                boxShadow: `0 0 0 3px ${alpha(theme.palette[tone]?.main || theme.palette.primary.main, 0.22)}`,
              })}
            />
          )}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }} noWrap>
          {subtitle}
        </Typography>
      </Box>

      <Stack sx={{ alignItems: 'flex-end', flexShrink: 0 }}>
        <Typography
          sx={(theme) => ({
            fontSize: 22,
            fontWeight: 800,
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
            color: active ? (theme.palette[tone]?.main || 'text.primary') : 'text.secondary',
          })}
        >
          {loading ? '…' : formatNumber(count)}
        </Typography>
        <Stack
          direction="row"
          spacing={0.25}
          sx={(theme) => ({
            alignItems: 'center',
            mt: 0.35,
            fontSize: 11.5,
            fontWeight: 700,
            color: active ? (theme.palette[tone]?.main || 'primary.main') : 'text.secondary',
          })}
        >
          <span>{actionLabel}</span>
          <ArrowForward className="pulse-arrow" sx={{ fontSize: 13, transition: 'transform 0.18s ease' }} />
        </Stack>
      </Stack>
    </Box>
  )
}

export default function LabStaffDashboard() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selected, setSelected] = useState('')
  const [revision, setRevision] = useState(0)
  useEntityChanged(() => setRevision((value) => value + 1))
  const today = getVietnamDateInputValue()
  const refreshOptions = { revision, retainData: 'scope' }
  const labs = useReport(() => inventoryService.getLabRooms(), [], true, refreshOptions)
  const assigned = (labs.data ?? []).filter(({ isMine }) => isMine)
  const requestedRoom = searchParams.get('roomId')
  const room = assigned.find(({ roomId }) => roomId === requestedRoom) ?? (assigned.length === 1 ? assigned[0] : undefined)
  const shownLabs = room ? [room] : assigned
  const activeRoomIds = new Set(shownLabs.map(({ roomId }) => roomId))
  const hasLabs = assigned.length > 0

  const borrows = useReport(() => Promise.all(borrowStatuses.map((status) => (
    getAllPages(borrowService.getLabBorrowRequests, { status })
  ))), [], hasLabs, refreshOptions)
  const slips = useReport(() => Promise.all(['Pending', 'Approved'].map((status) => returnSlipService.getAll({ status }))), [], hasLabs, refreshOptions)
  const openIssuesReport = useReport(() => getAllPages(issueReportService.getIssueReports, { status: 'Open' }), [], hasLabs, refreshOptions)
  const openAuditsReport = useReport(() => getAllPages(inventoryService.getInventoryAudits, { status: 'InProgress' }), [], hasLabs, refreshOptions)
  const [approved = [], ready = [], borrowing = [], overdue = []] = borrows.data ?? []
  const [pendingSlips = [], approvedSlips = []] = slips.data ?? []
  const inScope = (row) => activeRoomIds.has(row.roomId)
  const activeById = new Map([...borrowing, ...overdue].filter(inScope).map((row) => [row.borrowRequestId, row]))
  const active = [...activeById.values()]
  const overdueOrders = active.filter((row) => row.isOverdue).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
  const dueSoonOrders = active.filter((row) => {
    if (row.isOverdue) return false
    const left = daysUntilVietnamDay(row.dueDate, today)
    return left !== null && left >= 0 && left <= 3
  })
  const openIssues = (openIssuesReport.data ?? []).filter((row) => !row.roomId || activeRoomIds.has(row.roomId))
  const openAudits = (openAuditsReport.data ?? []).filter((row) => !row.roomId || activeRoomIds.has(row.roomId))

  const pickupSchedule = ready.filter(inScope).flatMap((order) => {
    const day = getVietnamDateInputValue(order.borrowDate ?? '')
    return day ? [{
      ...borrowTask(order, 'Ready', day < today ? 'Trễ hẹn bàn giao' : 'Bàn giao', 'Hẹn nhận ' + formatDate(day), OutboxOutlined, day < today ? 'error' : 'secondary'),
      day,
    }] : []
  }).sort((a, b) => a.day.localeCompare(b.day))
  const returnSchedule = approvedSlips.filter(inScope).flatMap((slip) => {
    const day = getVietnamDateInputValue(slip.appointmentDate ?? '')
    if (!day) return []
    const [label, tone] = day < today ? ['Trễ hẹn nhận trả', 'error']
      : day === today ? ['Nhận trả', 'success'] : ['Sắp tới', 'info']
    return [{ ...returnTask(slip, label, 'Hẹn trả ' + formatDate(day), tone), day }]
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
      key: 'ready', label: 'Đến lịch bàn giao', hint: 'Hôm nay hoặc trễ hẹn', icon: OutboxOutlined, tone: 'secondary', report: borrows,
      rows: pickupSchedule.filter(({ day }) => day <= today),
    },
    {
      key: 'returns', label: 'Phiếu trả cần xử lý', hint: 'Chờ duyệt hoặc đã hẹn nhận trả', icon: AssignmentReturnOutlined, tone: 'success', report: slips,
      rows: [
        ...returnSchedule.filter(({ day }) => day <= today),
        ...pendingSlips.filter(inScope).map((slip) => returnTask(slip, 'Chờ duyệt', slip.createdAt && 'Gửi ' + formatDate(slip.createdAt), 'warning')),
        ...returnSchedule.filter(({ day }) => day > today),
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
      {hasLabs && (
        <Grid container spacing={2} sx={{ mb: 2.5 }}>
          <Grid size={{ xs: 12, md: 4 }}>
            <OperationalPulseCard
              title="Sự cố chờ xác nhận"
              count={openIssues.length}
              loading={labs.loading || openIssuesReport.loading}
              subtitle={
                openIssues.length > 0
                  ? `${openIssues[0].componentName || openIssues[0].itemCode || 'Báo cáo sự cố'} đang chờ xử lý`
                  : 'Không có sự cố tồn đọng'
              }
              actionLabel={openIssues.length > 0 ? 'Xử lý ngay' : 'Xem sự cố'}
              to="/issue-reports"
              icon={ReportProblemOutlined}
              tone="error"
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <OperationalPulseCard
              title="Đợt kiểm kê cần đếm"
              count={openAudits.length}
              loading={labs.loading || openAuditsReport.loading}
              subtitle={
                openAudits.length > 0
                  ? `${openAudits[0].auditCode}${openAudits[0].roomCode ? ` · ${openAudits[0].roomCode}` : ''} đang chờ đếm`
                  : 'Chưa có đợt kiểm kê mở'
              }
              actionLabel={openAudits.length > 0 ? 'Vào đếm ngay' : 'Xem kiểm kê'}
              to={
                openAudits.length === 1 && openAudits[0].auditId
                  ? `/class-setup/admin/inventory-audits/${openAudits[0].auditId}`
                  : '/class-setup/admin/inventory-audits'
              }
              icon={FactCheckOutlined}
              tone="warning"
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <OperationalPulseCard
              title="Sắp đến hạn trả (≤ 3 ngày)"
              count={dueSoonOrders.length}
              loading={labs.loading || borrows.loading}
              subtitle={
                dueSoonOrders.length > 0
                  ? `Chuẩn bị quầy nhận trả cho ${formatNumber(dueSoonOrders.length)} đơn sắp hạn`
                  : 'Không có đơn sắp đến hạn'
              }
              actionLabel="Xem đơn mượn"
              to="/borrow/lab-orders?status=Borrowing"
              icon={EventNoteOutlined}
              tone="info"
            />
          </Grid>
        </Grid>
      )}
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
