import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Box, Button, Chip, Grid, MenuItem, TextField, Typography, useTheme } from '@mui/material'
import { Download as DownloadIcon } from '@mui/icons-material'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { getAllPages } from '../../utils/pagination'
import { CHART_COLORS, formatDate, formatMoney, formatMoneyAxis, formatNumber, formatQuantityUnit, getRows, stockCardPath, toLabel } from './reportFormat'
import { ReportSection, ReportTable, WarrantyRemainingChip } from './reportUi'
import { BarChart, ShareDonut } from './reportCharts'
import { locationLabel } from '../../utils/locationLabel'

const PAGE_SIZE = 10
const MAX_ROOMS = 10

const STOCK_FILTERS = [
  { value: 'Stocked', label: 'Từng có trong kho' },
  { value: 'OutOfStock', label: 'Hết hàng' },
  { value: 'BelowMinStock', label: 'Dưới mức tối thiểu (còn hàng)' },
  { value: 'LowStock', label: 'Sắp hết' },
  { value: 'All', label: 'Mọi linh kiện' },
]

// Bộ lọc LowStock của API bao gồm cả mã đã hết hàng. Tách riêng nhóm còn hàng như trên Tổng quan.
async function loadStockSummary({ status, ...filters }) {
  const belowMinimum = status === 'BelowMinStock'
  const rows = await getAllPages(reportService.getStockSummary, {
    ...filters, status: belowMinimum ? 'LowStock' : status,
  })
  return belowMinimum ? rows.filter((row) => row.available > 0) : rows
}

async function exportFilteredStock(rows) {
  const XLSX = await import('xlsx')
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Mã linh kiện', 'Tên linh kiện', 'Danh mục', 'Loại quản lý', 'Đơn vị', 'Sẵn sàng', 'Đang mượn',
      'Mất/Thanh lý', 'Tổng tồn hệ thống', 'Tồn tối thiểu', 'Cảnh báo thiếu'],
    ...rows.map((row) => [
      row.componentCode, row.componentName, row.categoryName, row.trackingType, row.unit, row.available,
      row.borrowed, row.lostOrRetired, row.systemQuantity, row.minStock, row.isLowStock ? 'Thiếu hàng' : 'Bình thường',
    ]),
  ])
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'TonKho')
  XLSX.writeFile(workbook, 'BaoCao_TonKho.xlsx')
}

function stockChip(row) {
  if (row.available === 0 && row.borrowed > 0) return <Chip size="small" color="info" label="Cho mượn hết" />
  if (row.available === 0) return <Chip size="small" color="error" label="Hết hàng" />
  if (!row.isStocked) return <Chip size="small" variant="outlined" label="Chưa nhập" />
  if (row.isLowStock) return <Chip size="small" color="warning" label="Sắp hết" />
  return <Chip size="small" color="success" label="Còn hàng" />
}

const componentCell = (row) => <b>{row.componentName}</b>

/** Tab "Tồn kho": tồn theo linh kiện, sắp hết, sắp hết bảo hành, giá trị kho (chỉ role xem được tiền). */
export default function InventoryReportsTab({ filters, canSeeMoney }) {
  const theme = useTheme()
  const { roomId } = filters
  const navigate = useNavigate()
  const openStockCard = (row) => navigate(stockCardPath(row.componentId))

  const [searchParams, setSearchParams] = useSearchParams()
  const status = STOCK_FILTERS.some((item) => item.value === searchParams.get('status')) ? searchParams.get('status') : 'Stocked'
  const [search, setSearch] = useState('')
  const [summaryPage, setSummaryPage] = useState(1)
  const summaryParams = { roomId, search: search.trim() || undefined, status: status === 'All' ? undefined : status }
  const summary = useReport(
    () => loadStockSummary(summaryParams),
    [roomId, search, status],
  )
  // API xuất Excel chỉ lấy trang đầu (tối đa 100 mã) và không hỗ trợ lọc riêng nhóm còn hàng.
  const exportFromRows = status === 'BelowMinStock' || summary.data?.length > 100

  const [lowSearch, setLowSearch] = useState('')
  const [lowPage, setLowPage] = useState(1)
  const lowStock = useReport(
    () => reportService.getLowStock({ roomId, search: lowSearch.trim() || undefined, page: 1, size: 5000 }),
    [roomId, lowSearch],
  )

  const [warrantyDays, setWarrantyDays] = useState(30)
  const [warrantyPage, setWarrantyPage] = useState(1)
  const warranty = useReport(
    () => reportService.getWarrantyExpiring({ days: warrantyDays, roomId, page: warrantyPage, size: PAGE_SIZE }),
    [warrantyDays, roomId, warrantyPage],
  )

  const stockValue = useReport(() => reportService.getStockValue({ roomId }), [roomId], canSeeMoney)
  const roomValues = [...(stockValue.data?.byRoom || [])]
    .sort((a, b) => Number(b.value || 0) - Number(a.value || 0))
    .slice(0, MAX_ROOMS)
  const sortedCategories = [...(stockValue.data?.byCategory || [])]
    .sort((a, b) => Number(b.value || 0) - Number(a.value || 0))
  const categoryValues = sortedCategories.slice(0, 3)
  const otherCategoryValue = sortedCategories.slice(3).reduce((sum, item) => sum + Number(item.value || 0), 0)
  if (otherCategoryValue > 0) categoryValues.push({ key: 'Khác', value: otherCategoryValue })
  const metricDivider = theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.10)' : '#CBD5E1'

  const [prevRoomId, setPrevRoomId] = useState(roomId)
  if (prevRoomId !== roomId) {
    setPrevRoomId(roomId)
    setSummaryPage(1)
    setLowPage(1)
    setWarrantyPage(1)
  }

  return (
    <>
      {canSeeMoney && (
        <ReportSection title="Giá trị tồn kho" subtitle="Thiết bị theo giá mua, vật tư tiêu hao theo giá nhập gần nhất" loading={stockValue.loading} error={stockValue.error}>
          {stockValue.data && (
            <>
              <Box sx={{ px: 2, pt: 2, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                {[
                  { label: 'Tổng giá trị', value: formatMoney(stockValue.data.totalValue) },
                  { label: 'Thiết bị (trong kho và đang mượn)', value: formatMoney(stockValue.data.unitValue) },
                  {
                    label: 'Vật tư tiêu hao',
                    value: formatMoney(stockValue.data.consumableValue),
                    hint: stockValue.data.unpricedComponents > 0 ? `${stockValue.data.unpricedComponents} vật tư chưa có giá nhập, chưa tính` : undefined,
                  },
                ].map((metric, index) => (
                  <Box
                    key={metric.label}
                    sx={{
                      minWidth: 0,
                      p: 2,
                      ...(index < 2 ? { borderRight: `1px solid ${metricDivider}` } : {}),
                    }}
                  >
                    <Typography sx={{ color: 'text.secondary', fontSize: 12 }}>{metric.label}</Typography>
                    <Typography sx={{ fontWeight: 800, fontSize: 20, color: 'text.primary', fontVariantNumeric: 'tabular-nums' }}>
                      {metric.value}
                    </Typography>
                    {metric.hint && <Typography sx={{ color: 'text.secondary', fontSize: 11 }}>{metric.hint}</Typography>}
                  </Box>
                ))}
              </Box>
              <Grid container>
                <Grid size={{ xs: 12, md: 6 }}>
                  <ShareDonut
                    title="Tỉ lệ giá trị theo danh mục"
                    parts={(stockValue.data.byCategory || []).map((group) => ({ name: group.key, value: Number(group.value || 0) }))}
                    format={formatMoney}
                    emptyText="Kho chưa có giá trị."
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Box sx={{ p: 2 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1 }}>
                      {roomId ? 'Giá trị theo danh mục' : 'Giá trị tại từng lab'}
                    </Typography>
                    {(() => {
                      const barItems = roomId ? categoryValues : roomValues
                      const emptyLabel = roomId ? 'Lab chưa có giá trị tồn kho.' : 'Không lab nào có hàng.'
                      if (barItems.length === 0) {
                        return <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>{emptyLabel}</Typography>
                      }
                      return (
                        <BarChart
                          categories={barItems.map((group) => group.key)}
                          series={[{
                            name: 'Giá trị tồn kho',
                            color: CHART_COLORS[0],
                            values: barItems.map((group) => Number(group.value || 0)),
                          }]}
                          formatAxis={formatMoneyAxis}
                          minStep={1000000}
                          height={360}
                          showValues
                          tooltip={(index) => `${barItems[index].key}: ${formatMoney(barItems[index].value)}`}
                        />
                      )
                    })()}
                  </Box>
                </Grid>
              </Grid>
            </>
          )}
        </ReportSection>
      )}

      <ReportSection
        title="Tồn kho theo linh kiện"
        subtitle={status === 'BelowMinStock'
          ? 'Chỉ gồm mã còn hàng có tổng tồn toàn hệ thống, kể cả đang mượn, dưới mức tối thiểu'
          : 'Sẵn sàng, đang mượn, mất / thanh lý'}
        loading={summary.loading}
        error={summary.error}
        action={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <TextField
              select
              size="small"
              label="Hiện"
              value={status}
              onChange={(event) => {
                const next = new URLSearchParams(searchParams)
                next.set('status', event.target.value)
                setSearchParams(next, { replace: true })
                setSummaryPage(1)
              }}
              sx={{ minWidth: 180 }}
            >
              {STOCK_FILTERS.map((item) => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
            </TextField>
            <TextField
              size="small"
              placeholder="Tìm tên, mã linh kiện..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setSummaryPage(1)
              }}
              sx={{ minWidth: 220 }}
            />
          </Box>
        }
      >
        <ReportTable
          rows={getRows(summary.data)}
          rowKey={(row) => row.componentId}
          onRowClick={openStockCard}
          emptyText="Không có linh kiện nào."
          columns={[
            { key: 'componentName', label: 'Linh kiện', render: componentCell },
            { key: 'categoryName', label: 'Danh mục' },
            { key: 'trackingType', label: 'Loại quản lý', render: (row) => <TrackingTypeBadge type={row.trackingType} /> },
            { key: 'available', label: 'Sẵn sàng', align: 'right', render: (row) => formatQuantityUnit(row.available, row.unit) },
            { key: 'borrowed', label: 'Đang mượn', align: 'right', render: (row) => formatNumber(row.borrowed) },
            { key: 'lostOrRetired', label: 'Mất / thanh lý', align: 'right', render: (row) => formatNumber(row.lostOrRetired) },
            { key: 'isLowStock', label: 'Trạng thái', render: stockChip },
          ]}
          clientPagination={{ page: summaryPage, size: PAGE_SIZE, onPageChange: setSummaryPage }}
        />
      </ReportSection>

      <ReportSection
        title="Linh kiện sắp hết"
        subtitle="Tồn và đang mượn ở mọi lab cộng lại thấp hơn mức tối thiểu, thiếu nhiều nhất trước"
        loading={lowStock.loading}
        error={lowStock.error}
        action={
          <TextField
            size="small"
            placeholder="Tìm tên, mã linh kiện..."
            value={lowSearch}
            onChange={(event) => {
              setLowSearch(event.target.value)
              setLowPage(1)
            }}
            sx={{ minWidth: 220 }}
          />
        }
      >
        <ReportTable
          rows={getRows(lowStock.data)}
          rowKey={(row) => row.componentId}
          onRowClick={openStockCard}
          emptyText="Không có linh kiện nào dưới mức tối thiểu."
          columns={[
            { key: 'componentName', label: 'Linh kiện', render: componentCell },
            { key: 'categoryName', label: 'Danh mục' },
            { key: 'available', label: roomId || !canSeeMoney ? 'Còn tại lab' : 'Còn trong tủ', align: 'right', render: (row) => formatQuantityUnit(row.available, row.unit) },
            { key: 'systemQuantity', label: 'Mọi lab (cả đang mượn)', align: 'right', render: (row) => formatNumber(row.systemQuantity) },
            { key: 'minStock', label: 'Tối thiểu', align: 'right', render: (row) => formatNumber(row.minStock) },
            { key: 'shortage', label: 'Cần mua thêm', align: 'right', render: (row) => <Chip size="small" color="warning" label={formatNumber(row.shortage)} /> },
            ...(canSeeMoney ? [{ key: 'lastUnitPrice', label: 'Giá nhập gần nhất', align: 'right', render: (row) => (row.lastUnitPrice == null ? '—' : formatMoney(row.lastUnitPrice)) }] : []),
          ]}
          clientPagination={{ page: lowPage, size: PAGE_SIZE, onPageChange: setLowPage }}
        />
      </ReportSection>

      <ReportSection
        title="Sắp hết bảo hành"
        subtitle="Thiết bị giá trị cao, hết hạn sớm nhất trước"
        loading={warranty.loading}
        error={warranty.error}
        action={
          <TextField
            select
            size="small"
            label="Trong vòng"
            value={warrantyDays}
            onChange={(event) => {
              setWarrantyDays(event.target.value)
              setWarrantyPage(1)
            }}
            sx={{ minWidth: 140 }}
          >
            {[7, 30, 60, 90, 180].map((days) => <MenuItem key={days} value={days}>{days} ngày</MenuItem>)}
          </TextField>
        }
      >
        <ReportTable
          rows={getRows(warranty.data)}
          rowKey={(row) => row.itemId}
          emptyText="Không có thiết bị sắp hết bảo hành."
          columns={[
            { key: 'itemCode', label: 'Mã thiết bị', render: (row) => <Box component="span" sx={{ color: '#1F3A5F', fontWeight: 600 }}>{row.itemCode}</Box> },
            { key: 'serialNumber', label: 'Số sê-ri' },
            { key: 'componentName', label: 'Linh kiện', render: componentCell },
            { key: 'location', label: 'Vị trí', render: (row) => locationLabel(row.roomCode, row.cabinetCode) },
            { key: 'status', label: 'Trạng thái', render: (row) => toLabel(row.status) },
            { key: 'warrantyExpiresAt', label: 'Hết bảo hành', render: (row) => formatDate(row.warrantyExpiresAt) },
            { key: 'daysLeft', label: 'Còn lại', align: 'right', render: (row) => <WarrantyRemainingChip daysLeft={row.daysLeft} /> },
          ]}
          pagination={{ page: warrantyPage, size: PAGE_SIZE, totalCount: warranty.data?.totalCount, onPageChange: setWarrantyPage }}
        />
      </ReportSection>
    </>
  )
}
