import {
  AssignmentTurnedIn as ApprovalIcon,
  RemoveShoppingCart as OutOfStockIcon,
  LocalShipping as IssueIcon,
  Paid as MoneyIcon,
  ReceiptLong as ReceiptIcon,
  SwapHoriz as BorrowIcon,
  WarningAmber as WarningIcon,
  AlarmOn as OverdueIcon,
  FactCheck as AuditIcon,
  ReportProblemOutlined as ProblemIcon,
} from '@mui/icons-material'
import { Alert, Box, Button, Chip, Grid, Typography } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import { useAuth } from '../../context/AuthContext'
import { useReport } from '../../hooks/useReport'
import { borrowService } from '../../services/borrowService'
import { inventoryService } from '../../services/inventoryService'
import { issueReportService } from '../../services/issueReportService'
import { reportService } from '../../services/reportService'
import { projectService } from '../../services/projectService'
import { getVietnamDateInputValue } from '../../utils/dateFormatting'
import { formatDate, formatMoney, formatNumber, formatQuantityUnit, getRows, stockCardPath } from './reportFormat'
import { BarChart, ShareDonut } from './reportCharts'
import { ReportSection, ReportTable, StatTile } from './reportUi'

/** Tháng hiện tại theo giờ Việt Nam, dạng 11/2026. */
function currentMonthLabel() {
  const today = getVietnamDateInputValue()
  return `${today.slice(5, 7)}/${today.slice(0, 4)}`
}

function TileGroup({ title, tiles }) {
  if (tiles.length === 0) return null
  // Tự chia cột đều khi nhóm chỉ có 2 hoặc 3 thẻ để tránh thừa ô trống ở 1280px
  const smCols = tiles.length === 1 ? 12 : 6
  const mdCols = tiles.length === 3 || tiles.length === 6 ? 4 : smCols
  const lgCols = tiles.length === 3 || tiles.length === 6 ? 4 : tiles.length === 2 ? 6 : tiles.length === 1 ? 12 : 3
  return (
    <Box sx={{ mb: 2.5 }}>
      <Typography sx={{ fontSize: 13, fontWeight: 800, color: 'text.secondary', mb: 1, textTransform: 'uppercase', letterSpacing: 0.4 }}>
        {title}
      </Typography>
      <Grid container spacing={2}>
        {tiles.map((tile) => (
          <Grid key={tile.key} size={{ xs: 12, sm: smCols, md: mdCols, lg: lgCols }}>
            <StatTile {...tile} />
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const isLabStaff = hasRole?.('LabStaff')
  const isLecturer = hasRole?.('Lecturer')
  const managesInventory = hasRole?.('InventoryManager')
  const isAdmin = hasRole?.('Admin')
  const onlyWatchesInventory = isAdmin && !managesInventory
  const canViewLowStockReport = managesInventory || onlyWatchesInventory
  // Quản lý kho thuần túy chỉ xem nghiệp vụ kho, không xem các thẻ vận hành mượn/giao của LabStaff/GV
  const showBorrowSection = !managesInventory || isAdmin

  const dashboard = useReport(() => reportService.getDashboard(), [])
  const lowStock = useReport(() => reportService.getLowStock({ page: 1, size: 5 }), [], canViewLowStockReport)
  const overdue = useReport(() => reportService.getOverdueBorrows({ page: 1, size: 5 }), [], showBorrowSection)
  const pendingProjects = useReport(() => projectService.getPendingApprovalProjects({ page: 1, size: 5 }), [], isLecturer)
  const classUsage = useReport(() => reportService.getClassUsage({}), [], isLecturer)
  const readyOrders = useReport(() => borrowService.getLabBorrowRequests({ status: 'Ready', page: 1, size: 5 }), [], isLabStaff)
  const audits = useReport(() => inventoryService.getInventoryAudits({ page: 1, size: 50 }), [], managesInventory)
  const issues = useReport(() => issueReportService.getIssueReports({ page: 1, size: 20 }), [], managesInventory)
  const topBorrowed = useReport(() => reportService.getTopComponents({ limit: 6 }), [], canViewLowStockReport)
  const warrantyExpiring = useReport(() => reportService.getWarrantyExpiring({ days: 30, page: 1, size: 5 }), [], canViewLowStockReport)
  const monthInOut = useReport(() => {
    const today = getVietnamDateInputValue()
    const monthStart = `${today.slice(0, 7)}-01`
    return reportService.getInOutBalance({ fromDate: monthStart, toDate: today, onlyWithActivity: false, page: 1, size: 1 })
  }, [], managesInventory || isAdmin)
  const stockValueReport = useReport(() => reportService.getStockValue({}), [], managesInventory || isAdmin)
  const monthlyReceipts = useReport(() => {
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth() - 5, 1)
    const toYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return reportService.getReceiptReport({ fromDate: toYmd(from), toDate: toYmd(now), groupBy: 'month' })
  }, [], managesInventory || isAdmin)

  const pendingAuditCount = getRows(audits.data).filter(
    (a) => a.status === 'Submitted' || (a.status === 'Completed' && Number(a.unresolvedExtrasCount || 0) > 0),
  ).length
  const openIssueCount = getRows(issues.data).filter((i) => i.status === 'Open').length

  const data = dashboard.data || {}
  const has = (key) => data[key] != null

  let borrowLink = '/reports?tab=borrowing'
  if (isLabStaff) borrowLink = '/borrow/lab-orders'
  let pendingLink = borrowLink
  if (isLecturer) pendingLink = '/borrow/my-requests'
  const receiptLink = managesInventory ? '/class-setup/admin/stock-receipts' : '/reports?tab=receipts'

  const actionTiles = [
    showBorrowSection && has('pendingApprovals') && {
      key: 'pendingApprovals',
      label: 'Đơn chờ GV duyệt',
      value: formatNumber(data.pendingApprovals),
      icon: <ApprovalIcon />,
      onClick: () => navigate(pendingLink),
    },
    showBorrowSection && has('readyToIssue') && {
      key: 'readyToIssue',
      label: 'Sẵn sàng giao',
      value: formatNumber(data.readyToIssue),
      icon: <IssueIcon />,
      onClick: () => navigate(borrowLink),
    },
    showBorrowSection && has('borrowingCount') && {
      key: 'borrowingCount',
      label: 'Đang mượn',
      value: formatNumber(data.borrowingCount),
      icon: <BorrowIcon />,
      onClick: () => navigate(borrowLink),
    },
    showBorrowSection && has('overdueCount') && {
      key: 'overdueCount',
      label: 'Quá hạn',
      value: formatNumber(data.overdueCount),
      icon: <OverdueIcon />,
      color: '#9C3434',
      valueColor: data.overdueCount > 0 ? '#9C3434' : undefined,
      onClick: () => navigate(borrowLink),
    },
    managesInventory && {
      key: 'pendingAudits',
      label: 'Kiểm kê chờ xử lý',
      value: formatNumber(pendingAuditCount),
      hint: 'chờ duyệt / xử lý thừa',
      icon: <AuditIcon />,
      color: '#245B8E',
      valueColor: pendingAuditCount > 0 ? '#245B8E' : undefined,
      onClick: () => navigate('/class-setup/admin/inventory-audits'),
    },
    managesInventory && {
      key: 'openIssues',
      label: 'Sự cố đang mở',
      value: formatNumber(openIssueCount),
      hint: 'hỏng / mất cần theo dõi',
      icon: <ProblemIcon />,
      color: '#8F5212',
      valueColor: openIssueCount > 0 ? '#8F5212' : undefined,
      onClick: () => navigate('/issue-reports'),
    },
  ].filter(Boolean)

  const inventoryLink = canViewLowStockReport ? '/reports?tab=inventory' : '/class-setup/admin/components'
  const outOfStockLink = canViewLowStockReport ? '/reports?tab=inventory&status=OutOfStock' : '/class-setup/admin/components'
  const lowStockLink = canViewLowStockReport ? '/reports?tab=inventory&status=LowStock' : '/class-setup/admin/components'

  const lowStockTotal = (data.outOfStockCount || 0) + (data.belowMinStockCount || 0)
  const useWarehouseKpis = (managesInventory || isAdmin) && has('stockValue')

  const stockTiles = useWarehouseKpis
    ? [
        {
          key: 'totalClosingQty',
          label: 'Tồn kho hiện tại',
          value: monthInOut.loading ? '…' : formatNumber(monthInOut.data?.totalClosingQty ?? 0),
          hint: 'tổng số lượng đang có trong kho',
          icon: <AuditIcon />,
          color: '#0058be',
          onClick: () => navigate('/class-setup/admin/components'),
        },
        {
          key: 'stockValue',
          label: 'Giá trị tồn kho',
          value: formatMoney(data.stockValue),
          icon: <MoneyIcon />,
          color: '#1F5E40',
          onClick: () => navigate(inventoryLink),
        },
        {
          key: 'inThisMonth',
          label: `Nhập tháng ${currentMonthLabel()}`,
          value: monthInOut.loading ? '…' : `+${formatNumber(monthInOut.data?.totalInQty ?? 0)}`,
          hint: has('receiptsThisMonth')
            ? `${formatNumber(data.receiptsThisMonth)} phiếu · ${formatMoney(data.receiptAmountThisMonth)}`
            : formatMoney(data.receiptAmountThisMonth),
          icon: <ReceiptIcon />,
          color: '#2B6E50',
          valueColor: '#2B6E50',
          onClick: () => navigate(receiptLink),
        },
        {
          key: 'outThisMonth',
          label: `Xuất tháng ${currentMonthLabel()}`,
          value: monthInOut.loading ? '…' : `−${formatNumber(monthInOut.data?.totalOutQty ?? 0)}`,
          hint: 'mượn, xuất hủy, mất mát',
          icon: <BorrowIcon />,
          color: '#9C3434',
          valueColor: (monthInOut.data?.totalOutQty || 0) > 0 ? '#9C3434' : undefined,
          onClick: () => navigate('/reports?tab=in-out-balance'),
        },
        has('stockedComponents') && {
          key: 'stockedComponents',
          label: 'Mã hàng còn tồn',
          value: formatNumber(data.stockedComponents),
          hint: has('totalComponents') ? `trên ${formatNumber(data.totalComponents)} mã đang hoạt động` : undefined,
          icon: <ApprovalIcon />,
          color: '#245B8E',
          onClick: () => navigate(inventoryLink),
        },
        {
          key: 'lowStockTotal',
          label: 'Hàng sắp hết',
          value: formatNumber(lowStockTotal),
          hint: `${formatNumber(data.outOfStockCount)} hết hàng · ${formatNumber(data.belowMinStockCount)} dưới tối thiểu`,
          icon: <WarningIcon />,
          color: '#8F5212',
          valueColor: lowStockTotal > 0 ? '#9C3434' : undefined,
          onClick: () => navigate(lowStockTotal === data.outOfStockCount && data.outOfStockCount > 0 ? outOfStockLink : lowStockLink),
        },
      ].filter(Boolean)
    : [
        has('stockedComponents') && {
          key: 'stockedComponents',
          label: 'Mã hàng còn tồn',
          value: formatNumber(data.stockedComponents),
          hint: has('totalComponents') ? `trên ${formatNumber(data.totalComponents)} linh kiện đang hoạt động` : undefined,
          icon: <AuditIcon />,
          color: '#1F5E40',
          onClick: () => navigate(inventoryLink),
        },
        has('outOfStockCount') && {
          key: 'outOfStockCount',
          label: 'Hết hàng',
          value: formatNumber(data.outOfStockCount),
          hint: has('totalComponents') ? `trên ${formatNumber(data.totalComponents)} linh kiện đang hoạt động` : undefined,
          icon: <OutOfStockIcon />,
          color: '#9C3434',
          valueColor: data.outOfStockCount > 0 ? '#9C3434' : undefined,
          onClick: () => navigate(outOfStockLink),
        },
        has('belowMinStockCount') && {
          key: 'belowMinStockCount',
          label: 'Dưới mức tối thiểu',
          value: formatNumber(data.belowMinStockCount),
          hint: 'vẫn còn hàng',
          icon: <WarningIcon />,
          color: '#8F5212',
          valueColor: data.belowMinStockCount > 0 ? '#8F5212' : undefined,
          onClick: () => navigate(lowStockLink),
        },
        !has('outOfStockCount') && has('lowStockCount') && {
          key: 'lowStockCount',
          label: 'Linh kiện sắp hết',
          value: formatNumber(data.lowStockCount),
          icon: <WarningIcon />,
          color: '#8F5212',
          onClick: () => navigate(inventoryLink),
        },
        has('stockValue') && {
          key: 'stockValue',
          label: 'Giá trị tồn kho',
          value: formatMoney(data.stockValue),
          icon: <MoneyIcon />,
          onClick: () => navigate(inventoryLink),
        },
        has('receiptAmountThisMonth') && {
          key: 'receiptAmountThisMonth',
          label: `Nhập kho tháng ${currentMonthLabel()}`,
          value: formatMoney(data.receiptAmountThisMonth),
          hint: has('receiptsThisMonth') ? `${formatNumber(data.receiptsThisMonth)} phiếu nhập` : undefined,
          icon: <ReceiptIcon />,
          onClick: () => navigate(receiptLink),
        },
      ].filter(Boolean)

  const overdueRows = getRows(overdue.data)
  const noOverdue = showBorrowSection && !overdue.loading && !overdue.error && overdueRows.length === 0
  const showOverdueTable = showBorrowSection && !noOverdue

  const lowStockSection = canViewLowStockReport && (
    <ReportSection
      title="Linh kiện thiếu hàng"
      subtitle="Thiếu nhiều nhất trước"
      loading={lowStock.loading}
      error={lowStock.error}
      action={
        <Button size="small" onClick={() => navigate(lowStockLink)} sx={{ textTransform: 'none', fontWeight: 600 }}>
          Xem tất cả
        </Button>
      }
    >
      <ReportTable
        rows={getRows(lowStock.data)}
        rowKey={(row) => row.componentId}
        emptyText="Không có linh kiện nào dưới mức tối thiểu."
        columns={[
          { key: 'componentName', label: 'Linh kiện', render: (row) => <><b>{row.componentName}</b><br /><Box component="span" sx={{ color: '#0058be', fontSize: 12 }}>{row.componentCode}</Box></> },
          {
            key: 'available',
            label: 'Còn',
            align: 'right',
            render: (row) =>
              row.available > 0
                ? formatQuantityUnit(row.available, row.unit)
                : <Chip size="small" color="error" variant="outlined" label="Hết hàng" />,
          },
          ...(isLabStaff ? [{ key: 'systemQuantity', label: 'Tất cả lab', align: 'right', render: (row) => formatNumber(row.systemQuantity) }] : []),
          { key: 'minStock', label: 'Tối thiểu', align: 'right', render: (row) => formatQuantityUnit(row.minStock, row.unit) },
          { key: 'shortage', label: 'Cần mua thêm', align: 'right', render: (row) => <Chip size="small" color="warning" label={formatQuantityUnit(row.shortage, row.unit)} /> },
        ]}
      />
    </ReportSection>
  )

  return (
    <PortalLayout headerTitle="Tổng quan" headerSubtitle="Số liệu nhanh về kho và mượn trả">
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        {dashboard.error && <Alert severity="error" sx={{ mb: 2 }}>{dashboard.error}</Alert>}

        <TileGroup title="Việc cần xử lý" tiles={actionTiles} />
        <TileGroup title="Kho" tiles={stockTiles} />

        {(managesInventory || isAdmin) && (() => {
          const receiptGroups = [...(monthlyReceipts.data?.groups || [])].sort((a, b) =>
            String(a.key || '').localeCompare(String(b.key || '')),
          )
          const categoryParts = (stockValueReport.data?.byCategory || []).map((c) => ({
            name: c.key || c.categoryName || c.name || 'Khác',
            value: Number(c.value || c.totalValue || 0),
          }))
          return (
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
              <Grid size={{ xs: 12, lg: 7 }}>
                <ReportSection
                  title="Xu hướng nhập kho 6 tháng gần nhất"
                  subtitle="Tổng giá trị nhập kho theo tháng"
                  loading={monthlyReceipts.loading}
                  error={monthlyReceipts.error}
                  action={
                    <Button size="small" onClick={() => navigate('/reports?tab=receipts')} sx={{ textTransform: 'none', fontWeight: 600 }}>
                      Chi tiết nhập kho
                    </Button>
                  }
                >
                  {receiptGroups.length === 0 ? (
                    <Typography sx={{ p: 2, color: 'text.secondary', fontSize: 13 }}>
                      Chưa có phiếu nhập hoàn tất trong 6 tháng gần nhất.
                    </Typography>
                  ) : (
                    <BarChart
                      categories={receiptGroups.map((g) => g.label || g.key)}
                      series={[
                        {
                          name: 'Giá trị nhập (₫)',
                          color: '#0058be',
                          values: receiptGroups.map((g) => Number(g.totalAmount || 0)),
                        },
                      ]}
                      formatAxis={(v) => (v >= 1_000_000 ? `${Math.round(v / 1_000_000)}tr` : formatNumber(v))}
                      tooltip={(idx) => {
                        const g = receiptGroups[idx]
                        return `${g?.label || g?.key}: ${formatMoney(g?.totalAmount || 0)} (${formatNumber(g?.receiptCount || 0)} phiếu)`
                      }}
                    />
                  )}
                </ReportSection>
              </Grid>
              <Grid size={{ xs: 12, lg: 5 }}>
                <ReportSection
                  title="Cơ cấu giá trị tồn kho theo danh mục"
                  subtitle="Tỷ trọng giá trị hiện có"
                  loading={stockValueReport.loading}
                  error={stockValueReport.error}
                  action={
                    <Button size="small" onClick={() => navigate('/reports?tab=inventory')} sx={{ textTransform: 'none', fontWeight: 600 }}>
                      Xem báo cáo
                    </Button>
                  }
                >
                  <ShareDonut
                    parts={categoryParts}
                    format={(v) => formatMoney(v)}
                    emptyText="Chưa có dữ liệu giá trị tồn kho theo danh mục."
                  />
                </ReportSection>
              </Grid>
            </Grid>
          )
        })()}

        {isLecturer && (
          <Grid container spacing={2} sx={{ mb: 2 }}>
            <Grid size={{ xs: 12, lg: 6 }}>
              <ReportSection
                title="Tình hình mượn theo lớp phụ trách"
                subtitle="Bấm một lớp để vào theo dõi chi tiết"
                loading={classUsage.loading}
                error={classUsage.error}
                action={
                  <Button size="small" onClick={() => navigate('/borrow/my-requests')} sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Theo dõi mượn
                  </Button>
                }
              >
                <ReportTable
                  rows={getRows(classUsage.data)}
                  rowKey={(row) => row.classId}
                  emptyText="Chưa có dữ liệu mượn của các lớp phụ trách."
                  onRowClick={() => navigate('/borrow/my-requests')}
                  columns={[
                    { key: 'classCode', label: 'Lớp', render: (row) => <b>{row.classCode}</b> },
                    { key: 'teamCount', label: 'Nhóm', align: 'right', render: (row) => formatNumber(row.teamCount) },
                    { key: 'requestCount', label: 'Số đơn', align: 'right', render: (row) => formatNumber(row.requestCount) },
                    { key: 'holdingQuantity', label: 'Đang giữ', align: 'right', render: (row) => formatNumber(row.holdingQuantity) },
                    {
                      key: 'broken',
                      label: 'Hỏng / Mất',
                      align: 'right',
                      render: (row) => {
                        const count = Number(row.damagedUnits || 0) + Number(row.lostUnits || 0)
                        return count > 0 ? <Chip size="small" color="error" label={formatNumber(count)} /> : '0'
                      },
                    },
                  ]}
                />
              </ReportSection>
            </Grid>
            <Grid size={{ xs: 12, lg: 6 }}>
              <ReportSection
                title="Đề tài chờ bạn duyệt"
                subtitle="Gửi sớm nhất trước"
                loading={pendingProjects.loading}
                error={pendingProjects.error}
                action={
                  <Button size="small" onClick={() => navigate('/borrow/my-requests')} sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Xem tất cả
                  </Button>
                }
              >
                <ReportTable
                  rows={getRows(pendingProjects.data)}
                  rowKey={(row) => `${row.projectId}-${row.borrowRequestId || ''}`}
                  emptyText="Không có đề tài nào chờ bạn duyệt."
                  onRowClick={() => navigate('/borrow/my-requests')}
                  columns={[
                    { key: 'title', label: 'Đề tài', render: (row) => <><b>{row.title}</b>{row.isSupplementary && <Chip size="small" label="Mượn bổ sung" sx={{ ml: 1 }} />}</> },
                    { key: 'teamName', label: 'Nhóm / Lớp', render: (row) => [row.teamName, row.classCode].filter(Boolean).join(' · ') || '—' },
                    { key: 'submittedAt', label: 'Ngày gửi', render: (row) => formatDate(row.submittedAt) },
                    { key: 'componentCount', label: 'Số linh kiện', align: 'right', render: (row) => formatNumber(row.componentCount) },
                  ]}
                />
              </ReportSection>
            </Grid>
          </Grid>
        )}

        {isLabStaff && (
          <Box sx={{ mb: 2 }}>
            <ReportSection
              title="Đơn sẵn sàng chờ sinh viên lên nhận"
              subtitle="Bấm để mở màn hình xử lý đơn mượn"
              loading={readyOrders.loading}
              error={readyOrders.error}
              action={
                <Button size="small" onClick={() => navigate('/borrow/lab-orders')} sx={{ textTransform: 'none', fontWeight: 600 }}>
                  Xử lý đơn mượn
                </Button>
              }
            >
              <ReportTable
                rows={getRows(readyOrders.data)}
                rowKey={(row) => row.borrowRequestId}
                emptyText="Không có đơn nào đang chờ giao."
                onRowClick={() => navigate('/borrow/lab-orders')}
                columns={[
                  { key: 'requestCode', label: 'Mã đơn', render: (row) => <Box component="span" sx={{ color: '#0058be', fontWeight: 600 }}>{row.requestCode}</Box> },
                  { key: 'requesterName', label: 'Người mượn / Nhóm', render: (row) => row.teamName ? `${row.requesterName} (${row.teamName})` : row.requesterName },
                  { key: 'borrowDate', label: 'Ngày hẹn nhận', render: (row) => formatDate(row.borrowDate) },
                  { key: 'itemCount', label: 'Số món', align: 'right', render: (row) => formatNumber(row.itemCount) },
                ]}
              />
            </ReportSection>
          </Box>
        )}

        {noOverdue && (
          <Alert severity="success" sx={{ mb: 2 }}>Không có đơn mượn quá hạn.</Alert>
        )}

        <Grid container spacing={2}>
          {lowStockSection && (
            <Grid size={{ xs: 12, lg: showOverdueTable ? 6 : 12 }}>
              {lowStockSection}
            </Grid>
          )}
          {showOverdueTable && (
            <Grid size={{ xs: 12, lg: canViewLowStockReport ? 6 : 12 }}>
              <ReportSection
                title="Đơn mượn quá hạn"
                subtitle="Trễ lâu nhất trước"
                loading={overdue.loading}
                error={overdue.error}
                action={
                  <Button size="small" onClick={() => navigate(borrowLink)} sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Xem tất cả
                  </Button>
                }
              >
                <ReportTable
                  rows={overdueRows}
                  rowKey={(row) => row.borrowRequestId}
                  emptyText="Không có đơn mượn quá hạn."
                  columns={[
                    { key: 'requestCode', label: 'Mã đơn', render: (row) => <Box component="span" sx={{ color: '#0058be', fontWeight: 600 }}>{row.requestCode}</Box> },
                    { key: 'requesterName', label: 'Người mượn' },
                    { key: 'dueDate', label: 'Hạn trả', render: (row) => formatDate(row.dueDate) },
                    { key: 'daysOverdue', label: 'Trễ', align: 'right', render: (row) => <Chip size="small" color="error" label={`${row.daysOverdue} ngày`} /> },
                  ]}
                />
              </ReportSection>
            </Grid>
          )}
        </Grid>

        {canViewLowStockReport && (
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid size={{ xs: 12, lg: 6 }}>
              <ReportSection
                title="Linh kiện mượn nhiều (30 ngày)"
                subtitle="Hỗ trợ lên kế hoạch nhập bổ sung (bấm để xem Thẻ kho)"
                loading={topBorrowed.loading}
                error={topBorrowed.error}
                action={
                  <Button size="small" onClick={() => navigate('/reports?tab=borrowing')} sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Xem báo cáo
                  </Button>
                }
              >
                <ReportTable
                  rows={getRows(topBorrowed.data)}
                  rowKey={(row) => row.componentId}
                  emptyText="Chưa có lượt mượn trong 30 ngày gần nhất."
                  onRowClick={(row) => navigate(stockCardPath(row.componentId))}
                  columns={[
                    {
                      key: 'componentName',
                      label: 'Linh kiện',
                      render: (row) => (
                        <>
                          <b>{row.componentName}</b>
                          <br />
                          <Box component="span" sx={{ color: '#64748b', fontSize: 12 }}>{row.componentCode}</Box>
                        </>
                      ),
                    },
                    { key: 'requestCount', label: 'Số lượt đơn', align: 'right', render: (row) => formatNumber(row.requestCount) },
                    { key: 'totalQuantity', label: 'Tổng SL mượn', align: 'right', render: (row) => <b>{formatNumber(row.totalQuantity)}</b> },
                  ]}
                />
              </ReportSection>
            </Grid>

            <Grid size={{ xs: 12, lg: 6 }}>
              <ReportSection
                title="Thiết bị sắp hết bảo hành (30 ngày)"
                subtitle="Theo dõi hạn bảo hành của thiết bị giá trị cao"
                loading={warrantyExpiring.loading}
                error={warrantyExpiring.error}
                action={
                  <Button size="small" onClick={() => navigate(inventoryLink)} sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Xem tồn kho
                  </Button>
                }
              >
                <ReportTable
                  rows={getRows(warrantyExpiring.data)}
                  rowKey={(row) => row.itemId}
                  emptyText="Không có thiết bị nào sắp hết bảo hành trong 30 ngày tới."
                  columns={[
                    {
                      key: 'componentName',
                      label: 'Thiết bị',
                      render: (row) => (
                        <>
                          <b>{row.componentName}</b>
                          <br />
                          <Box component="span" sx={{ color: '#64748b', fontSize: 12 }}>{row.itemCode}{row.serialNumber ? ` · S/N ${row.serialNumber}` : ''}</Box>
                        </>
                      ),
                    },
                    { key: 'warrantyExpiresAt', label: 'Hết hạn', render: (row) => formatDate(row.warrantyExpiresAt) },
                    {
                      key: 'daysLeft',
                      label: 'Còn lại',
                      align: 'right',
                      render: (row) => (
                        <Chip
                          size="small"
                          color={row.daysLeft <= 7 ? 'error' : 'warning'}
                          label={row.daysLeft <= 0 ? 'Hôm nay' : `${row.daysLeft} ngày`}
                        />
                      ),
                    },
                  ]}
                />
              </ReportSection>
            </Grid>
          </Grid>
        )}
      </Box>
    </PortalLayout>
  )
}
