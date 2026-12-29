import { Box, Chip } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { useReport } from '../../hooks/useReport'
import { inventoryService } from '../../services/inventoryService'
import { reportService } from '../../services/reportService'
import { getVietnamDateInputValue } from '../../utils/dateFormatting'
import { formatMoney, formatNumber, formatPercent } from './reportFormat'
import { ReportSection, ReportTable } from './reportUi'

function countByKey(list, key) {
  const found = (list || []).find((item) => item.key === key)
  return Number(found?.count || 0)
}

function getAuditRows(result) {
  if (Array.isArray(result)) return result
  return result?.items || []
}

/**
 * Tab "Tổng kết kỳ": gom các chỉ số nhập kho, hao hụt/xuất hủy, sự cố, kiểm kê và mượn trả
 * theo đúng khoảng thời gian và phòng Lab đang chọn trên bộ lọc.
 */
export default function PeriodSummaryTab({ filters, canSeeMoney }) {
  const theme = useTheme()
  const { fromDate, toDate, roomId } = filters

  const stockValue = useReport(
    () => (canSeeMoney ? reportService.getStockValue({ roomId }) : Promise.resolve(null)),
    [canSeeMoney, roomId],
  )
  const stockSummary = useReport(
    () => (canSeeMoney ? reportService.getStockSummary({ roomId, status: 'Stocked', page: 1, size: 200 }) : Promise.resolve(null)),
    [canSeeMoney, roomId],
  )
  const receipts = useReport(
    () => (canSeeMoney ? reportService.getReceiptReport({ fromDate, toDate, roomId }) : Promise.resolve(null)),
    [canSeeMoney, fromDate, toDate, roomId],
  )
  const losses = useReport(
    () => (canSeeMoney ? reportService.getLosses({ fromDate, toDate, roomId }) : Promise.resolve(null)),
    [canSeeMoney, fromDate, toDate, roomId],
  )
  const borrowSummary = useReport(
    () => reportService.getBorrowSummary({ fromDate, toDate, roomId }),
    [fromDate, toDate, roomId],
  )
  const overdue = useReport(
    () => reportService.getOverdueBorrows({ roomId, page: 1, size: 1 }),
    [roomId],
  )
  const issues = useReport(
    () => reportService.getIssueSummary({ fromDate, toDate, roomId }),
    [fromDate, toDate, roomId],
  )
  const audits = useReport(
    () => inventoryService.getInventoryAudits({ roomId, page: 1, size: 200 }),
    [roomId],
  )

  const loading =
    borrowSummary.loading ||
    overdue.loading ||
    issues.loading ||
    audits.loading ||
    (canSeeMoney && (stockValue.loading || stockSummary.loading || receipts.loading || losses.loading))

  const error =
    borrowSummary.error ||
    overdue.error ||
    issues.error ||
    audits.error ||
    (canSeeMoney ? stockValue.error || stockSummary.error || receipts.error || losses.error : '')

  const auditRows = getAuditRows(audits.data).filter((audit) => {
    const day = getVietnamDateInputValue(audit.auditDate)
    if (!day) return false
    if (fromDate && day < fromDate) return false
    if (toDate && day > toDate) return false
    return true
  })
  const completedAudits = auditRows.filter((a) => a.status === 'Completed').length
  const pendingAudits = auditRows.filter((a) => a.status === 'InProgress' || a.status === 'Submitted').length

  const openIssues = countByKey(issues.data?.byStatus, 'Open')
  const confirmedIssues = countByKey(issues.data?.byStatus, 'Confirmed')
  const overdueCount = Number(overdue.data?.totalCount || 0)

  const totalStockValue = Number(stockValue.data?.totalValue || 0)
  const totalLossValue = Number(losses.data?.totalValue || 0)
  const lossRatio = totalStockValue > 0 ? (totalLossValue / totalStockValue) * 100 : 0
  const stockItems = stockSummary.data?.items || []
  const totalStockUnits = stockItems.reduce(
    (sum, item) => sum + Number(item.available || 0) + Number(item.borrowed || 0),
    0,
  )
  const totalComponentTypes = Number(stockSummary.data?.totalCount || stockItems.length || 0)

  const checklistRows = [
    {
      key: 'audits',
      criterion: 'Kiểm kê & đối soát sổ kho trong kỳ',
      detail: `${formatNumber(completedAudits)} phiên hoàn tất · ${formatNumber(pendingAudits)} phiên đang kiểm / chờ duyệt`,
      ok: completedAudits > 0 && pendingAudits === 0,
      statusText: pendingAudits > 0
        ? `Còn ${pendingAudits} phiên chưa xong`
        : completedAudits > 0
          ? 'Đã chốt sổ'
          : 'Chưa có kiểm kê',
      color: pendingAudits > 0 ? 'warning' : completedAudits > 0 ? 'success' : 'default',
    },
    {
      key: 'issues',
      criterion: 'Xử lý sự cố hư hỏng / mất',
      detail: `${formatNumber(issues.data?.totalIssues || 0)} sự cố phát sinh · ${formatNumber(openIssues)} đang mở · ${formatNumber(confirmedIssues)} đã xác nhận`,
      ok: openIssues === 0,
      statusText: openIssues === 0 ? 'Đã xử lý hết' : `Còn ${openIssues} sự cố mở`,
      color: openIssues === 0 ? 'success' : 'warning',
    },
    {
      key: 'overdue',
      criterion: 'Thu hồi đơn mượn quá hạn',
      detail: `${formatNumber(borrowSummary.data?.totalRequests || 0)} đơn mượn trong kỳ · ${formatNumber(overdueCount)} đơn đang quá hạn`,
      ok: overdueCount === 0,
      statusText: overdueCount === 0 ? 'Không có đơn trễ' : `Còn ${overdueCount} đơn quá hạn`,
      color: overdueCount === 0 ? 'success' : 'error',
    },
    ...(canSeeMoney
      ? [
          {
            key: 'lossRatio',
            criterion: 'Kiểm soát tỷ lệ hao hụt / giá trị tồn kho',
            detail: `Hao hụt ${formatMoney(totalLossValue)} trên tổng giá trị kho ${formatMoney(totalStockValue)} (${formatPercent(lossRatio)})`,
            ok: lossRatio < 2,
            statusText: lossRatio < 2 ? 'Trong ngưỡng an toàn (< 2%)' : 'Cần rà soát (>= 2%)',
            color: lossRatio < 2 ? 'success' : 'error',
          },
        ]
      : []),
  ]
  const metrics = [
    ...(canSeeMoney
      ? [
          {
            label: 'Tổng nhập trong kỳ',
            value: formatMoney(receipts.data?.totalAmount),
            hint: `${formatNumber(receipts.data?.receiptCount)} phiếu nhập hoàn tất`,
          },
          {
            label: 'Tổng hao hụt & xuất hủy',
            value: formatMoney(totalLossValue),
            valueColor: totalLossValue > 0 ? '#c62828' : undefined,
            hint: `${formatNumber(losses.data?.lostUnits)} mất · ${formatNumber(losses.data?.retiredUnits)} thanh lý · ${formatNumber(losses.data?.adjustedOutQuantity)} kiểm kê giảm`,
          },
          {
            label: 'Tỷ lệ hao hụt / Giá trị kho',
            value: formatPercent(lossRatio),
            valueColor: lossRatio >= 2 ? '#c62828' : '#2e7d32',
            hint: `Giá trị tồn hiện tại: ${formatMoney(totalStockValue)}`,
          },
          {
            label: 'Tồn kho hiện tại',
            value: formatNumber(totalStockUnits),
            hint: `${formatNumber(totalComponentTypes)} loại linh kiện đang quản lý`,
          },
        ]
      : []),
    {
      label: 'Đơn mượn trong kỳ',
      value: formatNumber(borrowSummary.data?.totalRequests),
      hint: `Tỷ lệ từ chối: ${formatPercent(borrowSummary.data?.rejectionRate)}`,
    },
    {
      label: 'Đơn đang quá hạn',
      value: formatNumber(overdueCount),
      valueColor: overdueCount > 0 ? '#c62828' : '#2e7d32',
      hint: 'Tính tại thời điểm hiện tại',
    },
    {
      label: 'Sự cố trong kỳ',
      value: formatNumber(issues.data?.totalIssues),
      valueColor: openIssues > 0 ? '#ef6c00' : undefined,
      hint: `${formatNumber(openIssues)} đang mở · ${formatNumber(confirmedIssues)} đã xác nhận`,
    },
    {
      label: 'Kiểm kê trong kỳ',
      value: `${formatNumber(completedAudits)} hoàn tất`,
      hint: `${formatNumber(pendingAudits)} đang kiểm / chờ duyệt`,
    },
  ]
  const columns = canSeeMoney ? 4 : 2
  const dividerColor = theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.10)' : '#CBD5E1'

  return (
    <>
      <ReportSection
        title="Tổng kết vận hành kho theo kỳ"
        subtitle="Tổng hợp nhập kho, hao hụt/xuất hủy, sự cố, kiểm kê và mượn trả theo khoảng thời gian đang chọn"
        loading={loading}
        error={error}
      >
        <Box
          sx={{
            p: 2,
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: `repeat(${columns}, minmax(0, 1fr))` },
          }}
        >
          {metrics.map((metric, index) => (
            <Box
              key={metric.label}
              sx={{
                minWidth: 0,
                p: 2,
                borderRight: {
                  xs: index % 2 === 0 ? `1px solid ${dividerColor}` : 'none',
                  md: index % columns === columns - 1 ? 'none' : `1px solid ${dividerColor}`,
                },
                borderBottom: {
                  xs: index < metrics.length - 2 ? `1px solid ${dividerColor}` : 'none',
                  md: index < metrics.length - columns ? `1px solid ${dividerColor}` : 'none',
                },
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Box sx={{ color: 'text.secondary', fontSize: 12 }}>{metric.label}</Box>
                <Box sx={{ color: metric.valueColor || 'text.primary', fontWeight: 800, fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>
                  {metric.value}
                </Box>
                {metric.hint && <Box sx={{ color: 'text.secondary', fontSize: 11 }}>{metric.hint}</Box>}
              </Box>
            </Box>
          ))}
        </Box>
      </ReportSection>

      <ReportSection
        title="Đánh giá chuẩn mực quản lý kho trong kỳ"
        subtitle="Tổng hợp nhanh các tiêu chí để báo cáo tình trạng chuẩn chỉnh của kho"
        loading={loading}
        error={error}
      >
        <ReportTable
          rows={checklistRows}
          rowKey={(row) => row.key}
          columns={[
            { key: 'criterion', label: 'Tiêu chí đánh giá', render: (row) => <b>{row.criterion}</b> },
            { key: 'detail', label: 'Số liệu trong kỳ', render: (row) => row.detail },
            {
              key: 'status',
              label: 'Đánh giá',
              align: 'right',
              render: (row) => <Chip size="small" color={row.color} label={row.statusText} />,
            },
          ]}
        />
      </ReportSection>
    </>
  )
}
