import { useState } from 'react'
import {
  ArrowForward as ArrowIcon,
  DeleteSweepOutlined as DisposalIcon,
  GroupsOutlined as StaffIcon,
  HowToRegOutlined as PendingUserIcon,
  PersonAddAltOutlined as EmptyClassIcon,
  Schedule as OverdueIcon,
  SchoolOutlined as ClassIcon,
} from '@mui/icons-material'
import { Alert, Box, Button, ButtonBase, Chip, Grid, Paper, Stack, TablePagination, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useReport } from '../../hooks/useReport'
import { academicService } from '../../services/academicService'
import { inventoryService } from '../../services/inventoryService'
import { issueReportService } from '../../services/issueReportService'
import { reportService } from '../../services/reportService'
import { stockDisposalService } from '../../services/stockDisposalService'
import { userService } from '../../services/userService'
import { getVietnamDateInputValue } from '../../utils/dateFormatting'
import { isLabRoomActive, labLabel } from '../../utils/labLabel'
import { formatDate, formatNumber, getRows } from './reportFormat'
import StockMetrics from './StockMetrics'
import { ReportSection } from './reportUi'
import { useMonthlyStock } from './useMonthlyStock'

const PAGE_SIZE = 4
const ROSTER = '/class-setup/admin/roster'
const LAB_ROOMS = '/class-setup/admin/lab-room-management'
const BORROW_ORDERS = '/borrow/lab-orders'
const STOCK_DISPOSALS = '/class-setup/admin/stock-disposals'
const USERS_PATH = '/admin/users'
const REPORTS = [
  { label: 'Tổng kết kỳ', to: '/reports?tab=summary' },
  { label: 'Mượn trả', to: '/reports?tab=borrowing' },
]

function borrowPath(status, requestId) {
  const params = new URLSearchParams({ status })
  if (requestId) params.set('open', requestId)
  return BORROW_ORDERS + '?' + params
}

function metricValue(reading, value, format = formatNumber) {
  if (reading.loading) return '…'
  if (reading.error || value == null) return '—'
  return format(value)
}

function pageOf(rows, page) {
  return rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
}

function MetricRows({ rows }) {
  return (
    <Box component="dl" sx={{ m: 0, px: 2 }}>
      {rows.map(({ label, value, to, color }) => (
        <Stack
          key={label}
          direction="row"
          sx={{
            minHeight: 44, alignItems: 'center', justifyContent: 'space-between', gap: 1,
            py: 0.75, borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 0 },
          }}
        >
          <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
          <Box component="dd" sx={{ m: 0, flexShrink: 0 }}>
            {to && !['…', '—'].includes(value) ? (
              <Button
                component={Link} to={to} size="small" endIcon={<ArrowIcon fontSize="small" />}
                aria-label={label + ', ' + value}
                sx={{ fontWeight: 800, color: color || 'primary.main' }}
              >
                {value}
              </Button>
            ) : (
              <Typography sx={{ fontWeight: 800, color: color || 'text.primary' }}>{value}</Typography>
            )}
          </Box>
        </Stack>
      ))}
    </Box>
  )
}

export default function AdminDashboard() {
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  useEntityChanged(() => setRevision((current) => current + 1))

  const today = getVietnamDateInputValue()
  const overduePage = filter === 'overdue' ? page : 1
  const semesters = useReport(() => academicService.getSemesters(), [revision])
  const classes = useReport(() => academicService.getClasses(), [revision])
  const rooms = useReport(() => inventoryService.getLabRooms(), [revision])
  const users = useReport(() => userService.getUsers({ page: 1, size: 500 }), [revision])
  const pendingDisposals = useReport(() => stockDisposalService.getDisposals({ status: 'Pending' }), [revision])
  const dashboard = useReport(() => reportService.getDashboard(), [revision])
  const { balance: inventory, balanceTo, tiles: monthlyStockTiles, receiptsTo } = useMonthlyStock(dashboard.data, { revision })
  const incidents = useReport(() => issueReportService.getIssueReports({
    status: 'Open', page: 1, size: 1,
  }), [revision])
  const overdue = useReport(() => reportService.getOverdueBorrows({
    page: overduePage, size: PAGE_SIZE,
  }), [overduePage, revision])

  const openSemesters = getRows(semesters.data).filter((semester) =>
    semester.isActive && getVietnamDateInputValue(semester.endDate) >= today,
  )
  const openSemesterIds = new Set(openSemesters.map((semester) => semester.semesterId))
  const openClasses = getRows(classes.data).filter((row) => openSemesterIds.has(row.semesterId))
  const unassigned = openClasses.filter((row) => !row.instructorId)
  const emptyClasses = openClasses.filter((row) => Number(row.currentStudents ?? 0) === 0)
  const activeRooms = getRows(rooms.data).filter(isLabRoomActive)
  const unstaffed = activeRooms.filter((row) => row.staffCount === 0)
  const pendingDisposalRows = getRows(pendingDisposals.data)
  const pendingUsers = getRows(users.data).filter((u) => !u.isActive && u.activationPending)
  const classReading = { loading: semesters.loading || classes.loading, error: semesters.error || classes.error }

  const groups = [
    {
      key: 'classes', label: 'Lớp chưa có giảng viên', icon: ClassIcon, tone: 'warning',
      ...classReading, count: unassigned.length,
      rows: pageOf(unassigned, filter === 'classes' ? page : 1)
        .map((row) => ({
          id: row.classId, title: row.classCode,
          meta: [row.courseName, row.semesterCode].filter(Boolean).join(' · '),
          status: 'Chưa phân công',
          to: ROSTER + '?' + new URLSearchParams({ classId: row.classId, semester: row.semesterCode }),
        })),
    },
    {
      key: 'staff', label: 'Lab chưa có nhân viên',icon: StaffIcon, tone: 'secondary',
      ...rooms, count: unstaffed.length,
      rows: pageOf(unstaffed, filter === 'staff' ? page : 1)
        .map((row) => ({
          id: row.roomId, title: labLabel(row), meta: 'Phòng đang hoạt động', status: 'Chưa phân công',
          to: LAB_ROOMS + '?' + new URLSearchParams({ roomId: row.roomId }),
        })),
    },
    {
      key: 'overdue', label: 'Đơn mượn quá hạn', icon: OverdueIcon, tone: 'error',
      ...overdue, count: overdue.data?.totalCount ?? getRows(overdue.data).length,
      rows: getRows(overdue.data).map((row) => ({
        id: row.borrowRequestId, title: [row.requestCode, row.projectTitle].filter(Boolean).join(' · '),
        meta: [row.requesterName, row.roomCode, row.dueDate && 'Hạn trả ' + formatDate(row.dueDate)].filter(Boolean).join(' · '),
        status: row.daysOverdue > 0 ? 'Quá hạn ' + formatNumber(row.daysOverdue) + ' ngày' : 'Quá hạn',
        to: borrowPath('Overdue', row.borrowRequestId),
      })),
    },
    {
      key: 'disposals', label: 'Phiếu xuất hủy chờ duyệt', hint: 'Chờ duyệt trừ tồn kho', icon: DisposalIcon, tone: 'warning',
      ...pendingDisposals, count: pendingDisposals.data?.totalCount ?? pendingDisposalRows.length,
      rows: pageOf(pendingDisposalRows, filter === 'disposals' ? page : 1)
        .map((row) => ({
          id: row.disposalId,
          title: [row.disposalCode, row.componentSummary].filter(Boolean).join(' · '),
          meta: [row.roomCode, row.createdByName, row.createdAt && formatDate(row.createdAt)].filter(Boolean).join(' · '),
          status: 'Chờ duyệt',
          to: STOCK_DISPOSALS + '?' + new URLSearchParams({ open: row.disposalId }),
        })),
    },
    {
      key: 'activation', label: 'Tài khoản chờ kích hoạt', hint: 'Chưa đổi mật khẩu lần đầu', icon: PendingUserIcon, tone: 'info',
      ...users, count: pendingUsers.length,
      rows: pageOf(pendingUsers, filter === 'activation' ? page : 1)
        .map((u) => ({
          id: u.userId,
          title: u.fullName || u.username || u.email,
          meta: [u.email, u.studentCode || (Array.isArray(u.roles) ? u.roles.join(', ') : '')].filter(Boolean).join(' · '),
          status: 'Chờ kích hoạt',
          to: USERS_PATH,
        })),
    },
    {
      key: 'empty-classes', label: 'Lớp chưa có sinh viên', hint: 'Chưa import danh sách lớp', icon: EmptyClassIcon, tone: 'primary',
      ...classReading, count: emptyClasses.length,
      rows: pageOf(emptyClasses, filter === 'empty-classes' ? page : 1)
        .map((row) => ({
          id: row.classId, title: row.classCode,
          meta: [row.courseName, row.semesterCode].filter(Boolean).join(' · '),
          status: '0 sinh viên',
          to: ROSTER + '?' + new URLSearchParams({ classId: row.classId, semester: row.semesterCode }),
        })),
    },
  ]

  const selected = groups.find((group) => group.key === filter)
  if (selected && !selected.loading && !selected.error && page > 1) {
    const lastPage = Math.max(1, Math.ceil(selected.count / PAGE_SIZE))
    if (page > lastPage) setPage(lastPage)
  }
  const shownGroups = selected ? [selected] : groups
  const readyGroups = shownGroups.filter((group) => !group.loading && !group.error)
  const rowStart = (page - 1) * PAGE_SIZE
  const tasks = [
    ...readyGroups.flatMap((group) => group.rows.slice(0, 1).map((row) => ({ row, group }))),
    ...readyGroups.flatMap((group) => group.rows.slice(1).map((row) => ({ row, group }))),
  ].slice(0, PAGE_SIZE)
  const taskTotal = readyGroups.reduce((sum, group) => sum + group.count, 0)
  const taskErrors = [...new Set(shownGroups.map((group) => group.error).filter(Boolean))]
  const loadingTasks = shownGroups.some((group) => group.loading)
  const chooseFilter = (next) => {
    setFilter(next)
    setPage(1)
  }

  const current = dashboard.data
  const activeCount = current?.borrowingCount
  const overdueCount = !overdue.error && overdue.data?.totalCount != null ? overdue.data.totalCount : current?.overdueCount
  const withinDueDate = activeCount != null && overdueCount != null && activeCount >= overdueCount
    ? activeCount - overdueCount : null
  const loanStats = [
    { label: 'Chờ giảng viên duyệt', value: metricValue(dashboard, current?.pendingApprovals), to: borrowPath('Pending') },
    { label: 'Sẵn sàng giao', value: metricValue(dashboard, current?.readyToIssue), to: borrowPath('Ready') },
    { label: 'Đang mượn', value: metricValue(dashboard, activeCount), to: borrowPath('Borrowing') },
    { label: 'Trong đó đã quá hạn', value: metricValue(dashboard, overdueCount), to: borrowPath('Overdue'), color: 'error.main' },
  ]

  return (
    <PortalLayout>
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        <Stack direction="row" sx={{ mb: 2.5, justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, flexWrap: 'wrap' }}>
          
        </Stack>

        <Paper
          elevation={0}
          sx={(theme) => ({
            mb: 2,
            overflow: 'hidden',
            bgcolor: theme.palette.mode === 'dark' ? '#18181B' : '#FFFFFF',
            border: `1px solid ${theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.12)' : '#CBD5E1'}`,
            borderRadius: '14px',
            boxShadow: theme.palette.mode === 'dark' ? 'none' : '0 2px 8px rgba(15,23,42,0.04)',
          })}
        >
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' } }}>
            {groups.map((group, index) => {
              const Icon = group.icon
              const selected = filter === group.key
              const value = metricValue(group, group.count)
              const overdueIsPositive = group.key === 'overdue' && !group.loading && !group.error && group.count > 0
              return (
                <ButtonBase
                  key={group.key}
                  onClick={() => chooseFilter(selected ? '' : group.key)}
                  aria-pressed={selected}
                  sx={(theme) => {
                    const dividerColor = theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.12)' : '#CBD5E1'
                    const total = groups.length
                    const smLastRowStart = total - (total % 2 === 0 ? 2 : total % 2)
                    const mdLastRowStart = total - (total % 3 === 0 ? 3 : total % 3)
                    return {
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      justifyContent: 'space-between',
                      minWidth: 0,
                      gap: 1,
                      px: { xs: 2, sm: 2.5 },
                      py: { xs: 1.75, sm: 2 },
                      textAlign: 'left',
                      borderRight: {
                        xs: 'none',
                        sm: (index + 1) % 2 !== 0 ? `1px solid ${dividerColor}` : 'none',
                        md: (index + 1) % 3 !== 0 ? `1px solid ${dividerColor}` : 'none',
                      },
                      borderBottom: {
                        xs: index < total - 1 ? `1px solid ${dividerColor}` : 'none',
                        sm: index < smLastRowStart ? `1px solid ${dividerColor}` : 'none',
                        md: index < mdLastRowStart ? `1px solid ${dividerColor}` : 'none',
                      },
                      bgcolor: selected ? 'action.selected' : 'transparent',
                      boxShadow: selected ? `inset 0 -2px 0 ${theme.palette[group.tone].main}` : 'none',
                      transition: 'background-color 150ms ease, box-shadow 150ms ease',
                      '&:hover': { bgcolor: selected ? 'action.selected' : 'action.hover' },
                    }
                  }}
                >
                  <Stack direction="row" sx={{ width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500, fontSize: 12.5, lineHeight: 1.35 }}>
                      {group.label}
                    </Typography>
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', color: group.tone + '.main', flexShrink: 0 }}>
                      <Icon sx={{ fontSize: 19 }} />
                    </Box>
                  </Stack>
                  <Box sx={{ width: '100%' }}>
                    <Typography
                      component="div"
                      sx={{
                        fontWeight: 750,
                        fontSize: { xs: 24, sm: 26 },
                        lineHeight: 1.2,
                        fontVariantNumeric: 'tabular-nums',
                        color: overdueIsPositive ? 'error.main' : (theme) => theme.palette.mode === 'dark' ? '#FAFAFA' : '#0F172A',
                      }}
                    >
                      {value}
                    </Typography>
                    <Typography sx={{ mt: 0.35, color: (theme) => theme.palette.mode === 'dark' ? '#A1A1AA' : '#475569', fontSize: 12 }}>
                      {group.hint}
                    </Typography>
                  </Box>
                </ButtonBase>
              )
            })}
          </Box>
        </Paper>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 7 }}>
            <ReportSection
              title="Việc cần xử lý"
              subtitle={selected?.label || 'Các việc nổi bật trên toàn hệ thống'}
              action={filter && <Button size="small" onClick={() => chooseFilter('')}>Bỏ lọc</Button>}
            >
              <Box aria-live="polite">
                {taskErrors.map((error) => <Alert key={error} severity="error" sx={{ m: 1.5 }}>{error}</Alert>)}
                {tasks.length > 0 && (
                  <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                    {tasks.map(({ row, group }) => (
                      <Stack
                        key={group.key + ':' + row.id} component="li" direction="row"
                        sx={{
                          px: 2, py: 1.25, gap: 1, alignItems: 'center',
                          borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 0 },
                        }}
                      >
                        <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                          <Typography variant="body2" sx={{ fontWeight: 750 }}>{row.title}</Typography>
                          <Stack direction="row" sx={{ mt: 0.5, gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                            <Chip size="small" color={group.tone} variant="outlined" label={row.status} />
                            <Typography variant="caption" color="text.secondary">{row.meta}</Typography>
                          </Stack>
                        </Box>
                        <Button component={Link} to={row.to} size="small" endIcon={<ArrowIcon />} aria-label={'Xem ' + row.title}>
                          Xem
                        </Button>
                      </Stack>
                    ))}
                  </Box>
                )}
                {loadingTasks && <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Đang tải công việc…</Typography>}
                {!loadingTasks && !taskErrors.length && !tasks.length && (
                  <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Không có việc cần xử lý.</Typography>
                )}
              </Box>
              {selected && !loadingTasks && !taskErrors.length && taskTotal > PAGE_SIZE ? (
                <TablePagination
                  component="div" count={taskTotal} page={page - 1}
                  rowsPerPage={PAGE_SIZE} rowsPerPageOptions={[PAGE_SIZE]}
                  onPageChange={(_, nextPage) => setPage(nextPage + 1)}
                  labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count} việc`}
                />
              ) : tasks.length > 0 && !loadingTasks && !taskErrors.length && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, py: 1.25, bgcolor: 'action.hover' }}>
                  Hiển thị {formatNumber(Math.min(rowStart + tasks.length, taskTotal))} / {formatNumber(taskTotal)} việc
                </Typography>
              )}
            </ReportSection>
          </Grid>

          <Grid size={{ xs: 12, lg: 5 }}>
            <ReportSection title="Mượn trả toàn hệ thống" loading={dashboard.loading} error={dashboard.error}>
              <MetricRows rows={loanStats} />
              {withinDueDate != null && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, py: 1.25, bgcolor: 'action.hover' }}>
                  {formatNumber(withinDueDate)} đơn đang mượn còn trong hạn trả.
                </Typography>
              )}
            </ReportSection>
          </Grid>
          <Grid size={12}>
            <ReportSection
              title="Nhập – xuất kho trong tháng"
              action={<Button component={Link} to={receiptsTo} size="small" endIcon={<ArrowIcon />}>Nhập kho & hao hụt</Button>}
            >
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, px: 2 }}>
                {monthlyStockTiles.map(({ key, ...tile }, index) => (
                  <ButtonBase
                    key={key}
                    component={Link}
                    to={tile.to}
                    sx={(theme) => ({
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      gap: 1,
                      minWidth: 0,
                      px: { xs: 0, sm: 2 },
                      py: 2,
                      textAlign: 'left',
                      borderRight: { xs: 'none', sm: index === 0 ? `1px solid ${theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.12)' : '#CBD5E1'}` : 'none' },
                      borderBottom: { xs: index === monthlyStockTiles.length - 1 ? 'none' : `1px solid ${theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.12)' : '#CBD5E1'}`, sm: 'none' },
                      '&:hover': { bgcolor: 'action.hover' },
                    })}
                  >
                    <Stack direction="row" sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2" color="text.secondary">{tile.label}</Typography>
                      <Box sx={{ display: 'inline-flex', color: tile.color, '& svg': { fontSize: 19 } }}>{tile.icon}</Box>
                    </Stack>
                    <Typography sx={{ fontWeight: 800, fontSize: 22, color: tile.valueColor || 'text.primary', fontVariantNumeric: 'tabular-nums' }}>
                      {tile.value}
                    </Typography>
                    {tile.hint && <Typography sx={{ color: 'text.secondary', fontSize: 12 }}>{tile.hint}</Typography>}
                  </ButtonBase>
                ))}
              </Box>
            </ReportSection>
          </Grid>
          <Grid size={{ xs: 12, lg: 7 }}>
            <ReportSection title="Quy mô vận hành" >
              {[...new Set([classReading.error, rooms.error, dashboard.error].filter(Boolean))].map((error) => (
                <Alert key={error} severity="error" sx={{ m: 1.5 }}>{error}</Alert>
              ))}
              <MetricRows rows={[
                { label: 'Lớp đang mở', value: metricValue(classReading, openClasses.length), to: '/class-setup/admin/semesters' },
                { label: 'Phòng lab đang hoạt động', value: metricValue(rooms, activeRooms.length), to: LAB_ROOMS },
                { label: 'Mã linh kiện đang hoạt động', value: metricValue(dashboard, current?.totalComponents), to: '/reports?tab=inventory&status=All' },
              ]} />
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ px: 2, py: 1.5, borderTop: '1px solid', borderColor: 'divider' }}
              >
                {REPORTS.map(({ to, label }) => (
                  <Button
                    key={to} component={Link} to={to} size="small" endIcon={<ArrowIcon />}
                    sx={{ justifyContent: 'space-between' }}
                  >
                    {label}
                  </Button>
                ))}
              </Stack>
            </ReportSection>
          </Grid>
          <Grid size={{ xs: 12, lg: 5 }}>
            <ReportSection title="Tồn kho và sự cố" >
              {[...new Set([dashboard.error, inventory.error, incidents.error].filter(Boolean))].map((error) => (
                <Alert key={error} severity="error" sx={{ m: 1.5 }}>{error}</Alert>
              ))}
              <StockMetrics
                counts={dashboard} balance={inventory} balanceTo={balanceTo}
                issue={{
                  label: 'Sự cố đang mở', value: metricValue(incidents, incidents.data?.totalCount),
                  to: '/reports?tab=issues',
                  color: !incidents.loading && !incidents.error && (incidents.data?.totalCount ?? 0) > 0
                    ? 'warning.main' : 'text.primary',
                }}
                internalLinkArrow
              />
            </ReportSection>
          </Grid>
        </Grid>
      </Box>
    </PortalLayout>
  )
}
