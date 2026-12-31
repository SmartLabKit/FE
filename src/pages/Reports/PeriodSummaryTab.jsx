import { Chip } from '@mui/material'
import { useReport } from '../../hooks/useReport'
import { inventoryService } from '../../services/inventoryService'
import { reportService } from '../../services/reportService'
import { getAllPages } from '../../utils/pagination'
import { loadPeriodActivity, loadPeriodStock, summarizePeriodReport } from './reportData'
import { formatMoney, formatNumber, formatPercent } from './reportFormat'
import { FlatMetricGrid, ReportSection, ReportTable } from './reportUi'

/**
 * Tab "Tổng kết kỳ": gom các chỉ số nhập kho, hao hụt/xuất hủy, sự cố, kiểm kê và mượn trả
 * theo đúng khoảng thời gian và phòng Lab đang chọn trên bộ lọc.
 */
export default function PeriodSummaryTab({ filters, canSeeMoney }) {
  const { fromDate, toDate, roomId } = filters

  const stock = useReport(() => loadPeriodStock(roomId), [roomId], canSeeMoney)
  const activity = useReport(
    () => loadPeriodActivity(filters, canSeeMoney),
    [fromDate, toDate, roomId, canSeeMoney],
  )
  const overdue = useReport(
    () => reportService.getOverdueBorrows({ roomId, page: 1, size: 1 }),
    [roomId],
  )
  const audits = useReport(
    () => getAllPages(inventoryService.getInventoryAudits, { roomId }),
    [roomId],
  )

  const loading = activity.loading || overdue.loading || audits.loading || (canSeeMoney && stock.loading)
  const error = activity.error || overdue.error || audits.error || (canSeeMoney ? stock.error : '')
  const totals = summarizePeriodReport({
    ...activity.data,
    ...stock.data,
    overdueCount: overdue.data?.totalCount,
    audits: audits.data ?? [],
  }, filters)

  const { completed: completedAudits, pending: pendingAudits, unresolved: unresolvedAudits } = totals.audits
  const unfinishedAudits = pendingAudits + unresolvedAudits
  const auditHint = `${formatNumber(pendingAudits)} đang kiểm / chờ duyệt · ${formatNumber(unresolvedAudits)} chờ xử lý thừa`
  const { openIssues, confirmedIssues, issueTotal, overdueCount, totalStockValue, totalLossValue, lossRatio } = totals
  const needsLossReview = lossRatio !== null && lossRatio >= 2

  const checklistRows = [
    {
      key: 'audits',
      criterion: 'Kiểm kê & đối soát sổ kho trong kỳ',
      detail: `${formatNumber(completedAudits)} phiên hoàn tất · ${auditHint}`,
      statusText: unfinishedAudits > 0
        ? `Còn ${unfinishedAudits} phiên chưa xong`
        : completedAudits > 0
          ? 'Đã chốt sổ'
          : 'Chưa có kiểm kê',
      color: unfinishedAudits > 0 ? 'warning' : completedAudits > 0 ? 'success' : 'default',
    },
    {
      key: 'issues',
      criterion: 'Xử lý sự cố hư hỏng / mất',
      detail: `${formatNumber(issueTotal)} sự cố phát sinh · ${formatNumber(openIssues)} đang mở · ${formatNumber(confirmedIssues)} đã xác nhận`,
      statusText: openIssues > 0
        ? `Còn ${openIssues} sự cố mở`
        : issueTotal > 0 ? 'Đã xác nhận hết' : 'Không có sự cố',
      color: openIssues > 0 ? 'warning' : issueTotal === 0 ? 'default' : 'success',
    },
    {
      key: 'overdue',
      criterion: 'Thu hồi đơn mượn quá hạn',
      detail: `${formatNumber(totals.totalRequests)} đơn mượn trong kỳ · ${formatNumber(overdueCount)} đơn đang quá hạn`,
      statusText: overdueCount === 0 ? 'Không có đơn trễ' : `Còn ${overdueCount} đơn quá hạn`,
      color: overdueCount === 0 ? 'success' : 'error',
    },
    ...(canSeeMoney
      ? [
          {
            key: 'lossRatio',
            criterion: 'Kiểm soát tỷ lệ hao hụt / giá trị tồn kho',
            detail: `Hao hụt ${formatMoney(totalLossValue)} · Giá trị tồn hiện tại ${formatMoney(totalStockValue)}`,
            statusText: lossRatio === null
              ? 'Không đủ dữ liệu để tính'
              : needsLossReview ? 'Cần rà soát (≥ 2%)' : 'Dưới ngưỡng rà soát (< 2%)',
            color: lossRatio === null ? 'default' : needsLossReview ? 'error' : 'success',
          },
        ]
      : []),
  ]
  const metrics = [
    ...(canSeeMoney
      ? [
          {
            label: 'Tổng nhập trong kỳ',
            value: formatMoney(totals.receiptAmount),
            hint: `${formatNumber(totals.receiptCount)} phiếu nhập hoàn tất`,
          },
          {
            label: 'Tổng hao hụt & xuất hủy',
            value: formatMoney(totalLossValue),
            valueColor: totalLossValue > 0 ? '#c62828' : undefined,
            hint: `${formatNumber(totals.lostUnits)} mất · ${formatNumber(totals.retiredUnits)} thanh lý · ${formatNumber(totals.adjustedOutQuantity)} điều chỉnh giảm`,
          },
          {
            label: 'Tỷ lệ hao hụt / Giá trị kho',
            value: formatPercent(lossRatio),
            valueColor: lossRatio === null ? undefined : needsLossReview ? '#c62828' : '#2e7d32',
            hint: `Giá trị tồn hiện tại: ${formatMoney(totalStockValue)}`,
          },
          {
            label: 'Tồn kho hiện tại',
            value: formatNumber(totals.totalStockUnits),
            hint: `${formatNumber(totals.totalComponentTypes)} mã từng có trong kho`,
          },
        ]
      : []),
    {
      label: 'Đơn mượn trong kỳ',
      value: formatNumber(totals.totalRequests),
      hint: `Tỷ lệ từ chối: ${formatPercent(totals.rejectionRate)}`,
    },
    {
      label: 'Đơn đang quá hạn',
      value: formatNumber(overdueCount),
      valueColor: overdueCount > 0 ? '#c62828' : '#2e7d32',
      hint: 'Tính tại thời điểm xem',
    },
    {
      label: 'Sự cố trong kỳ',
      value: formatNumber(issueTotal),
      valueColor: openIssues > 0 ? '#ef6c00' : undefined,
      hint: `${formatNumber(openIssues)} đang mở · ${formatNumber(confirmedIssues)} đã xác nhận`,
    },
    {
      label: 'Kiểm kê trong kỳ',
      value: `${formatNumber(completedAudits)} hoàn tất`,
      hint: auditHint,
    },
  ]
  const columns = canSeeMoney ? 4 : 2

  return (
    <>
      <ReportSection
        title="Tổng kết vận hành kho theo kỳ"
        loading={loading}
        error={error}
        metricBand
      >
        <FlatMetricGrid
          columns={{ xs: 1, sm: 2, md: columns }}
          items={metrics}
        />
      </ReportSection>

      <ReportSection
        title="Đánh giá chuẩn mực quản lý kho trong kỳ"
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
