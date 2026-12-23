import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Button, Grid, MenuItem, TextField } from '@mui/material'
import { Download as DownloadIcon } from '@mui/icons-material'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { CHART_COLORS, formatMoney, formatMoneyAxis, formatMonth, formatNumber, stockCardPath } from './reportFormat'
import { ReportSection, ReportTable, StatTile } from './reportUi'
import { BarChart } from './reportCharts'

/**
 * Dựng đủ các tháng trong kỳ [fromDate..toDate] (tháng không có phiếu = 0) từ groups { key: 'yyyy-MM', receiptCount, amount },
 * giống MonthlyReceiptChart bên mobile.
 */
function buildMonthlySeries(groups, fromDate, toDate) {
  const byKey = Object.fromEntries((groups || []).map((group) => [group.key, group]))
  const from = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date()
  const to = toDate ? new Date(`${toDate}T00:00:00`) : new Date()
  const months = []
  for (let month = new Date(from.getFullYear(), from.getMonth(), 1); month <= to; month = new Date(month.getFullYear(), month.getMonth() + 1, 1)) {
    const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
    months.push({
      key,
      label: formatMonth(key),
      amount: Number(byKey[key]?.amount || 0),
      receiptCount: byKey[key]?.receiptCount || 0,
    })
  }
  return months
}

const LOSS_PAGE_SIZE = 10

const GROUP_BY_OPTIONS = [
  { value: 'month', label: 'Theo tháng', column: 'Tháng' },
  { value: 'supplier', label: 'Theo nhà cung cấp', column: 'Nhà cung cấp' },
  { value: 'category', label: 'Theo danh mục', column: 'Danh mục' },
]

/** Tab "Nhập kho & hao hụt" (chỉ Admin / InventoryManager vì có số tiền). */
export default function ReceiptLossReportsTab({ filters }) {
  const { fromDate, toDate, roomId } = filters
  const navigate = useNavigate()

  const [groupBy, setGroupBy] = useState('month')
  const receipts = useReport(
    () => reportService.getReceiptReport({ fromDate, toDate, roomId, groupBy }),
    [fromDate, toDate, roomId, groupBy],
  )
  const losses = useReport(() => reportService.getLosses({ fromDate, toDate, roomId }), [fromDate, toDate, roomId])

  const [lossPage, setLossPage] = useState(1)
  const groupLabel = GROUP_BY_OPTIONS.find((option) => option.value === groupBy)?.column
  const allLosses = [...(losses.data?.items || [])]
    .sort((a, b) => Number(b.value || 0) - Number(a.value || 0))
  const pagedLosses = allLosses.slice((lossPage - 1) * LOSS_PAGE_SIZE, lossPage * LOSS_PAGE_SIZE)
  const months = groupBy === 'month' && receipts.data ? buildMonthlySeries(receipts.data.groups, fromDate, toDate) : []

  return (
    <>
      <ReportSection
        title="Nhập kho trong kỳ"
        subtitle="Chỉ tính phiếu nhập đã hoàn tất, theo ngày nhận hàng"
        loading={receipts.loading}
        error={receipts.error}
        action={
          <TextField select size="small" label="Gom nhóm" value={groupBy} onChange={(event) => setGroupBy(event.target.value)} sx={{ minWidth: 190 }}>
            {GROUP_BY_OPTIONS.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
          </TextField>
        }
      >
        {receipts.data && (
          <>
            <Grid container spacing={2} sx={{ p: 2 }}>
              <Grid size={{ xs: 12, sm: 6 }}><StatTile label="Số phiếu nhập" value={formatNumber(receipts.data.receiptCount)} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><StatTile label="Tổng tiền nhập" value={formatMoney(receipts.data.totalAmount)} /></Grid>
            </Grid>
            {months.length > 0 && (
              <BarChart
                categories={months.map((month) => month.label)}
                series={[{ name: 'Tiền nhập', color: CHART_COLORS[0], values: months.map((month) => month.amount) }]}
                formatAxis={formatMoneyAxis}
                minStep={1000000}
                tooltip={(index) => `Tháng ${months[index].label}: ${formatMoney(months[index].amount)} · ${months[index].receiptCount} phiếu`}
              />
            )}
            <ReportTable
              rows={receipts.data.groups || []}
              rowKey={(row) => row.key}
              emptyText="Không có phiếu nhập trong kỳ."
              columns={[
                { key: 'key', label: groupLabel, render: (row) => formatMonth(row.key) },
                { key: 'receiptCount', label: 'Số phiếu', align: 'right', render: (row) => formatNumber(row.receiptCount) },
                { key: 'amount', label: 'Thành tiền', align: 'right', render: (row) => formatMoney(row.amount) },
              ]}
            />
          </>
        )}
      </ReportSection>

      <ReportSection
        title="Hao hụt trong kỳ"
        subtitle="Thiết bị mất / thanh lý (không tính cái đã tìm lại được) và vật tư bị điều chỉnh giảm · sắp xếp theo giá trị giảm dần"
        loading={losses.loading}
        error={losses.error}
        action={
          <Button
            variant="outlined"
            size="small"
            startIcon={<DownloadIcon />}
            onClick={() => reportService.exportLosses({ fromDate, toDate, roomId })}
          >
            Xuất Excel
          </Button>
        }
      >
        {losses.data && (
          <>
            <Grid container spacing={2} sx={{ p: 2 }}>
              <Grid size={{ xs: 6, md: 3 }}><StatTile label="Thiết bị mất" value={formatNumber(losses.data.lostUnits)} valueColor={losses.data.lostUnits > 0 ? '#c62828' : undefined} /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatTile label="Thiết bị thanh lý" value={formatNumber(losses.data.retiredUnits)} /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatTile label="Vật tư điều chỉnh giảm" value={formatNumber(losses.data.adjustedOutQuantity)} /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatTile label="Tổng giá trị hao hụt" value={formatMoney(losses.data.totalValue)} valueColor={losses.data.totalValue > 0 ? '#c62828' : undefined} /></Grid>
            </Grid>
            <ReportTable
              rows={pagedLosses}
              rowKey={(row) => row.componentId}
              onRowClick={(row) => navigate(stockCardPath(row.componentId))}
              emptyText="Không có hao hụt trong kỳ."
              pagination={{ page: lossPage, size: LOSS_PAGE_SIZE, totalCount: allLosses.length, onPageChange: setLossPage }}
              columns={[
                { key: 'componentName', label: 'Linh kiện', render: (row) => <><b>{row.componentName}</b><br /><Box component="span" sx={{ color: '#1F3A5F', fontSize: 12 }}>{row.componentCode}</Box></> },
                { key: 'trackingType', label: 'Loại quản lý', render: (row) => <TrackingTypeBadge type={row.trackingType} /> },
                { key: 'lostUnits', label: 'Mất', align: 'right', render: (row) => formatNumber(row.lostUnits) },
                { key: 'retiredUnits', label: 'Thanh lý', align: 'right', render: (row) => formatNumber(row.retiredUnits) },
                { key: 'adjustedOutQuantity', label: 'Điều chỉnh giảm', align: 'right', render: (row) => formatNumber(row.adjustedOutQuantity) },
                { key: 'value', label: 'Giá trị', align: 'right', render: (row) => formatMoney(row.value) },
              ]}
            />
          </>
        )}
      </ReportSection>
    </>
  )
}
