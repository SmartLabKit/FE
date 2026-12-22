import { useState } from 'react'
import { Apartment, FactCheckOutlined, Inventory2Outlined, NorthEast, PostAddOutlined, WarningAmber } from '@mui/icons-material'
import { Alert, Box, Button, Chip, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { Link } from 'react-router-dom'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useReport } from '../../hooks/useReport'
import { inventoryService } from '../../services/inventoryService'
import { issueReportService } from '../../services/issueReportService'
import { reportService } from '../../services/reportService'
import { PENDING_DISPOSAL_ISSUE, stockDisposalService } from '../../services/stockDisposalService'
import { getAllPages } from '../../utils/pagination'
import { issueTypeLabel } from '../IssueReports/issueReportLabels'
import { DashboardFrame, DashboardReportLinks, DashboardWork } from './OperationsDashboardUi'
import LabStockSection from './LabStockSection'
import { reportValue } from './operationsDashboardData'
import { BarChart } from './reportCharts'
import { defaultPeriod, formatDate, formatMoney, formatNumber, formatQuantityUnit, getRows, lowStockReportPath, stockCardPath } from './reportFormat'
import { ReportSection, ReportTable, StatTile, WarrantyRemainingChip } from './reportUi'
import { useMonthlyStock } from './useMonthlyStock'

const inventoryTo = '/reports?tab=inventory'
const auditsTo = '/class-setup/admin/inventory-audits'
const disposalsTo = '/class-setup/admin/stock-disposals'
const PREVIEW_SIZE = 5
const reports = [
  ['summary', 'Tổng kết kỳ'], ['annual-audit', 'Kiểm kê năm'], ['inventory', 'Tồn kho'],
  ['receipts', 'Nhập kho & hao hụt'], ['borrowing', 'Mượn trả'],
]
const componentColumn = {
  key: 'componentName',
  label: 'Linh kiện',
  render: (row) => (
    <Stack sx={{ alignItems: 'flex-start' }}>
      <Button component={Link} to={stockCardPath(row.componentId)} size="small" sx={{ p: 0, textAlign: 'left', textTransform: 'none' }}>
        {row.componentName}
      </Button>
      <Typography variant="caption" color="text.secondary">{row.componentCode}</Typography>
    </Stack>
  ),
}
const stockColumns = [
  componentColumn,
  { key: 'available', label: 'Còn', align: 'right', render: (row) => formatQuantityUnit(row.available, row.unit) },
  { key: 'minStock', label: 'Tối thiểu', align: 'right', render: (row) => formatNumber(row.minStock) },
  { key: 'shortage', label: 'Cần thêm', align: 'right', render: (row) => <Chip size="small" color="warning" label={formatNumber(row.shortage)} /> },
]
const borrowedColumns = [
  componentColumn,
  { key: 'timesBorrowed', label: 'Số lượt đơn', align: 'right', render: (row) => formatNumber(row.timesBorrowed) },
  { key: 'totalQuantity', label: 'Tổng SL mượn', align: 'right', render: (row) => <b>{formatNumber(row.totalQuantity)}</b> },
]
const warrantyColumns = [
  {
    key: 'componentName',
    label: 'Thiết bị',
    render: (row) => (
      <Stack>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.componentName}</Typography>
        <Typography variant="caption" color="text.secondary">
          {[row.itemCode, row.serialNumber && 'S/N ' + row.serialNumber].filter(Boolean).join(' · ')}
        </Typography>
      </Stack>
    ),
  },
  { key: 'warrantyExpiresAt', label: 'Hết hạn', render: (row) => formatDate(row.warrantyExpiresAt) },
  { key: 'daysLeft', label: 'Còn lại', align: 'right', render: (row) => <WarrantyRemainingChip daysLeft={row.daysLeft} /> },
]

async function loadStockAlerts() {
  const [outOfStock, lowStock] = await Promise.all([
    getAllPages(reportService.getStockSummary, { status: 'OutOfStock' }),
    getAllPages(reportService.getLowStock),
  ])
  return [
    ...outOfStock.map((row) => ({
      ...row,
      shortage: row.minStock == null ? null : Math.max(0, row.minStock - row.systemQuantity),
    })),
    ...lowStock.filter((row) => row.available > 0),
  ].sort((a, b) => (b.shortage ?? 0) - (a.shortage ?? 0) || a.componentCode.localeCompare(b.componentCode))
}

async function loadRoomStock(roomId) {
  const [assignments, stockRows] = await Promise.all([
    inventoryService.getLabRoomComponents(roomId),
    getAllPages(reportService.getStockSummary, { roomId }),
  ])
  const stockById = new Map(stockRows.map((row) => [row.componentId, row]))
  return assignments.filter(({ isActive }) => isActive !== false).map((assignment) => {
    const row = stockById.get(assignment.componentId)
    if (!row && assignment.quantityInLab !== 0) throw new Error('Thiếu số liệu tồn của linh kiện được phân công.')
    return {
      componentId: assignment.componentId,
      componentCode: assignment.shortCode || assignment.componentCode || assignment.componentId,
      componentName: assignment.componentName,
      unit: assignment.unit,
      available: row?.available ?? 0,
      minStock: row?.minStock,
    }
  })
}

function auditTask(audit) {
  return {
    key: audit.auditId,
    title: audit.cabinetCode ? 'Kiểm kê tủ ' + audit.cabinetCode : 'Kiểm kê ' + audit.roomCode,
    status: 'Chờ duyệt',
    details: [audit.roomCode, audit.submittedAt && 'Gửi ' + formatDate(audit.submittedAt)].filter(Boolean).join(' · '),
    tone: 'primary',
    icon: FactCheckOutlined,
    to: auditsTo + '/' + audit.auditId,
  }
}

function MonthlyStockChart({ balance, balanceTo, monthLabel }) {
  const { palette } = useTheme()
  const series = [
    { name: 'Nhập kho', color: palette.primary.main, values: [balance.data?.totalInQty ?? 0] },
    { name: 'Xuất kho', color: palette.success.main, values: [balance.data?.totalOutQty ?? 0] },
  ]
  return (
    <ReportSection
      title="Nhập – xuất kho"
      subtitle="Từ đầu tháng đến hôm nay"
      action={<TextLink to={balanceTo}>Xem chi tiết</TextLink>}
      loading={balance.loading}
      error={balance.error}
      sx={{ flexGrow: 1 }}
    >
      {balance.data && (
        <BarChart
          categories={['Tháng ' + monthLabel]}
          series={series}
          height={200}
          legend
          showValues
          formatAxis={formatNumber}
          tooltip={(_, index) => series[index].name + ' · ' + formatNumber(series[index].values[0])}
        />
      )}
    </ReportSection>
  )
}

function TextLink({ to, children }) {
  return <Button component={Link} to={to} size="small" endIcon={<NorthEast fontSize="small" />} sx={{ textTransform: 'none' }}>{children}</Button>
}

export default function InventoryManagerDashboard() {
  const [selected, setSelected] = useState('')
  const [stockRoomId, setStockRoomId] = useState('')
  const [revision, setRevision] = useState(0)
  useEntityChanged(() => setRevision((value) => value + 1))
  const { fromDate, toDate } = defaultPeriod(30)
  const borrowingReportTo = '/reports?' + new URLSearchParams({ tab: 'borrowing', fromDate, toDate })
  const counts = useReport(() => reportService.getDashboard(), [revision])
  const submittedAudits = useReport(() => getAllPages(inventoryService.getInventoryAudits, { status: 'Submitted' }), [revision])
  const pendingDisposalIssues = useReport(() => stockDisposalService.getPendingIssues(), [revision])
  const disposals = useReport(() => getAllPages(stockDisposalService.getDisposals, { status: 'Pending' }), [revision])
  const stockAlerts = useReport(loadStockAlerts, [revision])
  const issues = useReport(() => issueReportService.getIssueReports({ status: 'Open', page: 1, size: 1 }), [revision])
  const monthly = useMonthlyStock(counts.data, { revision })
  const labs = useReport(() => inventoryService.getLabRooms(), [revision])
  const allLabs = labs.data ?? []
  const stockRoom = allLabs.find(({ roomId }) => roomId === stockRoomId)
  const topBorrowed = useReport(
    () => reportService.getTopComponents({ fromDate, toDate, top: PREVIEW_SIZE }),
    [fromDate, toDate, revision],
  )
  const warranty = useReport(
    () => reportService.getWarrantyExpiring({ days: 30, page: 1, size: PREVIEW_SIZE }),
    [toDate, revision],
  )
  const { totalComponents, outOfStockCount: out, belowMinStockCount: below } = counts.data ?? {}
  const availableCount = totalComponents != null && out != null && totalComponents >= out ? totalComponents - out : null
  const replenishmentCount = out != null && below != null ? out + below : null

  const groups = [
    {
      key: 'pendingDisposalIssues', label: 'Chờ lập phiếu', hint: 'Linh kiện chờ lập phiếu xuất hủy', tone: 'warning', icon: PostAddOutlined,
      report: pendingDisposalIssues,
      rows: (pendingDisposalIssues.data ?? []).map((issue) => ({
        key: issue.issueReportId,
        title: issue.componentName || issue.itemCode || 'Linh kiện chờ xuất hủy',
        status: 'Chờ lập phiếu',
        tone: 'warning',
        icon: PostAddOutlined,
        details: [issue.itemCode, issue.roomCode, issueTypeLabel(issue.issueType)].filter(Boolean).join(' · '),
        to: disposalsTo + '?' + new URLSearchParams({
          status: PENDING_DISPOSAL_ISSUE,
          ...(issue.itemCode ? { search: issue.itemCode } : {}),
        }),
      })),
    },
    {
      key: 'audits', label: 'Phiếu kiểm kê chờ duyệt', hint: 'Đã gửi từ phòng lab', tone: 'primary', icon: FactCheckOutlined,
      report: submittedAudits,
      rows: (submittedAudits.data ?? []).filter((audit) => audit.status === 'Submitted').map(auditTask),
    },
    {
      key: 'disposals', label: 'Phiếu xuất hủy chờ duyệt', hint: 'Chờ phê duyệt', tone: 'secondary', icon: Inventory2Outlined,
      report: disposals,
      rows: (disposals.data ?? []).filter((row) => row.status === 'Pending').map((row) => ({
        key: row.disposalId, title: row.disposalCode, status: 'Chờ duyệt', tone: 'secondary', icon: Inventory2Outlined,
        details: [row.roomCode, row.reason].filter(Boolean).join(' · '),
        to: disposalsTo + '?' + new URLSearchParams({ status: 'Pending', open: row.disposalId }),
      })),
    },
    {
      key: 'stock', label: 'Mã hàng cần bổ sung', tone: 'warning', icon: WarningAmber,
      hint: out != null && below != null ? formatNumber(out) + ' hết hàng · ' + formatNumber(below) + ' dưới tối thiểu' : undefined,
      report: stockAlerts,
      count: replenishmentCount,
      rows: (stockAlerts.data ?? []).map((row) => {
        const [status, tone] = row.available > 0
          ? ['Dưới mức tối thiểu', 'warning']
          : row.borrowed > 0 ? ['Cho mượn hết', 'info'] : ['Hết hàng', 'error']
        return {
          key: row.componentId, title: row.componentName, status, tone, icon: WarningAmber,
          details: [
            row.componentCode, 'Còn ' + formatQuantityUnit(row.available, row.unit),
            row.minStock != null && 'Tối thiểu ' + formatQuantityUnit(row.minStock, row.unit),
          ].filter(Boolean).join(' · '),
          to: stockCardPath(row.componentId),
        }
      }),
    },
  ]
  const tiles = groups.map(({ key, label, hint, rows, count, report, icon: Icon, tone }) => ({
    key, label, hint, color: tone + '.main', icon: <Icon fontSize="small" />,
    value: key === 'stock' ? reportValue(counts, count) : reportValue(report, rows.length),
    selected: selected === key,
    onClick: () => setSelected((current) => current === key ? '' : key),
  }))
  const metrics = [
    {
      label: 'Mã linh kiện còn hàng',
      value: reportValue(counts, availableCount, (count) => `${formatNumber(count)} / ${formatNumber(totalComponents)}`),
      to: inventoryTo + '&status=All',
    },
    { label: 'Hàng sắp hết', value: reportValue(counts, replenishmentCount), to: lowStockReportPath, color: replenishmentCount > 0 ? 'warning.main' : undefined },
    { label: 'Tổng tồn (linh kiện)', value: reportValue(monthly.balance, monthly.balance.data?.totalClosingQty), to: monthly.balanceTo },
    { label: 'Giá trị tồn kho', value: reportValue(counts, counts.data?.stockValue, formatMoney), to: inventoryTo, color: 'success.main' },
    {
      label: 'Sự cố chờ xuất hủy',
      value: reportValue(pendingDisposalIssues, (pendingDisposalIssues.data ?? []).length),
      to: '/issue-reports?status=Confirmed',
      color: (pendingDisposalIssues.data ?? []).length > 0 ? 'warning.main' : undefined,
    },
  ]
  const topShortages = (stockAlerts.data ?? []).filter(({ shortage }) => shortage > 0).slice(0, 5)

  return (
    <DashboardFrame
      title="Tổng quan kho"
      subtitle="Kiểm kê, xuất hủy và mức tồn linh kiện"
      action={<Chip icon={<Apartment />} label="Tất cả phòng lab" variant="outlined" sx={{ alignSelf: 'flex-start', bgcolor: 'background.paper' }} />}
      tiles={tiles}
    >
      <Grid container columnSpacing={2}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <DashboardWork key={selected} groups={groups} selected={selected} clear={() => setSelected('')} />
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <ReportSection title="Tồn kho và sự cố" subtitle="Số liệu hiện tại · Tất cả phòng lab">
            {(counts.error || monthly.balance.error || issues.error) && (
              <Alert severity="warning" sx={{ m: 2 }}>Một số số liệu kho và sự cố chưa tải được.</Alert>
            )}
            <Stack divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />} sx={{ px: 2 }}>
              {metrics.map(({ label, value, to, color }) => (
                <Button key={label} component={Link} to={to} sx={{ px: 0, py: 1.2, width: '100%', gap: 1, textAlign: 'left', justifyContent: 'space-between', textTransform: 'none' }}>
                  <Typography variant="body2" color="text.secondary">{label}</Typography>
                  <Stack direction="row" spacing={1} sx={{ color: color ?? 'primary.main', alignItems: 'center', flexShrink: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 800 }}>{value}</Typography>
                    <NorthEast fontSize="inherit" />
                  </Stack>
                </Button>
              ))}
            </Stack>
          </ReportSection>
        </Grid>
        <Grid size={{ xs: 12, lg: 7 }} sx={{ display: 'flex', flexDirection: 'column' }}>
          <ReportSection
            title="Linh kiện cần bổ sung"
            subtitle="Thiếu nhiều nhất so với mức tối thiểu"
            action={<TextLink to={inventoryTo}>Xem tồn kho</TextLink>}
            loading={stockAlerts.loading}
            error={stockAlerts.error}
            sx={{
              display: 'flex', flexDirection: 'column', flexGrow: 1, mb: { xs: 2, lg: 0 },
              '& .MuiTableContainer-root': { flexGrow: 1, display: 'grid' },
            }}
          >
            <ReportTable columns={stockColumns} rows={topShortages} rowKey={(row) => row.componentId} emptyText="Không có linh kiện thiếu so với mức tối thiểu." />
          </ReportSection>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }} sx={{ display: 'flex', flexDirection: 'column' }}>
          <MonthlyStockChart balance={monthly.balance} balanceTo={monthly.balanceTo} monthLabel={monthly.monthLabel} />
          <Grid container spacing={1.5}>
            {monthly.tiles.map(({ key, ...tile }) => (
              <Grid size={{ xs: 12, sm: 6 }} key={key}><StatTile {...tile} /></Grid>
            ))}
          </Grid>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }} sx={{ mt: 2 }}>
          <ReportSection
            title="Linh kiện mượn nhiều (30 ngày)"
            subtitle="Hỗ trợ lên kế hoạch nhập bổ sung (bấm để xem Thẻ kho)"
            action={<TextLink to={borrowingReportTo}>Xem báo cáo</TextLink>}
            loading={topBorrowed.loading}
            error={topBorrowed.error}
            sx={{ mb: { xs: 2, lg: 0 } }}
          >
            <ReportTable
              columns={borrowedColumns}
              rows={getRows(topBorrowed.data)}
              rowKey={(row) => row.componentId}
              emptyText="Chưa có lượt mượn trong 30 ngày gần nhất."
            />
          </ReportSection>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }} sx={{ mt: { lg: 2 } }}>
          <ReportSection
            title="Thiết bị sắp hết bảo hành (30 ngày)"
            subtitle="Theo dõi hạn bảo hành của thiết bị giá trị cao"
            action={<TextLink to={inventoryTo}>Xem tồn kho</TextLink>}
            loading={warranty.loading}
            error={warranty.error}
            sx={{ mb: 0 }}
          >
            <ReportTable
              columns={warrantyColumns}
              rows={getRows(warranty.data)}
              rowKey={(row) => row.itemId}
              emptyText="Không có thiết bị nào sắp hết bảo hành trong 30 ngày tới."
            />
          </ReportSection>
        </Grid>
        <Grid size={12} sx={{ mt: 2 }}>
          <LabStockSection
            title="Tồn kho theo phòng lab"
            labs={stockRoom ? [stockRoom] : allLabs}
            loadRoomStock={loadRoomStock}
            revision={revision}
            roomsLoading={labs.loading}
            roomsError={labs.error}
            showLabColumn
            action={
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                <TextField
                  select size="small" label="Phòng lab" value={stockRoom?.roomId ?? ''}
                  disabled={labs.loading || allLabs.length === 0}
                  onChange={(event) => setStockRoomId(event.target.value)}
                  slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                  sx={{ minWidth: { sm: 240 }, maxWidth: '100%' }}
                >
                  <MenuItem value="">Tất cả phòng lab</MenuItem>
                  {allLabs.map(({ roomId, roomCode, roomName }) => (
                    <MenuItem key={roomId} value={roomId}>{roomCode} · {roomName}</MenuItem>
                  ))}
                </TextField>
                <TextLink to={stockRoom ? inventoryTo + '&' + new URLSearchParams({ roomId: stockRoom.roomId }) : inventoryTo}>
                  Xem tồn kho
                </TextLink>
              </Stack>
            }
          />
        </Grid>
        <Grid size={12}>
          <DashboardReportLinks reports={reports} columns={5} />
        </Grid>
      </Grid>
    </DashboardFrame>
  )
}
