import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Box, Chip, Grid, MenuItem, TextField, Typography } from '@mui/material'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { getAllPages } from '../../utils/pagination'
import { STOCK_FILTERS, loadInventoryStock } from './reportData'
import { CHART_COLORS, formatDate, formatMoney, formatMoneyAxis, formatNumber, formatQuantityUnit, getRows, stockCardPath, toLabel } from './reportFormat'
import { FlatMetricGrid, ReportSection, ReportTable, WarrantyRemainingChip } from './reportUi'
import { BarChart, ShareDonut } from './reportCharts'
import { locationLabel } from '../../utils/locationLabel'

const PAGE_SIZE = 10
const MAX_ROOMS = 10

function stockChip(row) {
  if (row.available === 0 && row.borrowed > 0) return <Chip size="small" color="info" label="Cho mượn hết" />
  if (row.available === 0) return <Chip size="small" color="error" label="Hết hàng" />
  if (!row.isStocked) return <Chip size="small" variant="outlined" label="Chưa nhập" />
  if (row.isLowStock) return <Chip size="small" color="warning" label="Sắp hết" />
  return <Chip size="small" color="success" label="Còn hàng" />
}

const SELECT_MENU_PROPS = {
  disableScrollLock: true,
  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
  transformOrigin: { vertical: 'top', horizontal: 'left' },
  PaperProps: { sx: { mt: 0.5, maxHeight: 280 } },
}

const componentCell = (row) => <b>{row.componentName}</b>

/** Tab "Tồn kho": tồn theo linh kiện, sắp hết, sắp hết bảo hành, giá trị kho (chỉ role xem được tiền). */
export default function InventoryReportsTab({ filters, canSeeMoney, viewOptions, onViewOptionsChange }) {
  const { roomId } = filters
  const { status, search = '', lowSearch = '', warrantyDays = 30 } = viewOptions
  const navigate = useNavigate()
  const openStockCard = (row) => navigate(stockCardPath(row.componentId))

  const [, setSearchParams] = useSearchParams()
  const [summaryPage, setSummaryPage] = useState(1)
  const summary = useReport(
    () => loadInventoryStock({ roomId, search: search.trim() || undefined, status }),
    [roomId, search, status],
  )
  const [lowPage, setLowPage] = useState(1)
  const lowStock = useReport(
    () => getAllPages(reportService.getLowStock, { roomId, search: lowSearch.trim() || undefined }),
    [roomId, lowSearch],
  )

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
        <ReportSection title="Giá trị tồn kho" loading={stockValue.loading} error={stockValue.error} metricBand>
          {stockValue.data && (
            <>
              <FlatMetricGrid
                columns={{ xs: 1, sm: 2, md: 3 }}
                items={[
                  { label: 'Tổng giá trị', value: formatMoney(stockValue.data.totalValue) },
                  { label: 'Thiết bị (trong kho và đang mượn)', value: formatMoney(stockValue.data.unitValue) },
                  {
                    label: 'Vật tư tiêu hao',
                    value: formatMoney(stockValue.data.consumableValue),
                    hint: stockValue.data.unpricedComponents > 0 ? `${stockValue.data.unpricedComponents} vật tư chưa có giá nhập, chưa tính` : undefined,
                  },
                ]}
              />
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
                const status = event.target.value
                onViewOptionsChange({ status })
                setSearchParams((params) => {
                  const next = new URLSearchParams(params)
                  next.set('status', status)
                  return next
                }, { replace: true })
                setSummaryPage(1)
              }}
              slotProps={{ select: { MenuProps: SELECT_MENU_PROPS } }}
              sx={{ minWidth: 180 }}
            >
              {STOCK_FILTERS.map((item) => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
            </TextField>
            <TextField
              size="small"
              placeholder="Tìm tên, mã linh kiện..."
              value={search}
              onChange={(event) => {
                onViewOptionsChange({ search: event.target.value })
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
        loading={lowStock.loading}
        error={lowStock.error}
        action={
          <TextField
            size="small"
            placeholder="Tìm tên, mã linh kiện..."
            value={lowSearch}
            onChange={(event) => {
              onViewOptionsChange({ lowSearch: event.target.value })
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
            { key: 'systemQuantity', label: roomId ? 'Lab đã chọn (cả đang mượn)' : 'Mọi lab (cả đang mượn)', align: 'right', render: (row) => formatNumber(row.systemQuantity) },
            { key: 'minStock', label: 'Tối thiểu', align: 'right', render: (row) => formatNumber(row.minStock) },
            { key: 'shortage', label: 'Cần mua thêm', align: 'right', render: (row) => <Chip size="small" color="warning" label={formatNumber(row.shortage)} /> },
            ...(canSeeMoney ? [{ key: 'lastUnitPrice', label: 'Giá nhập gần nhất', align: 'right', render: (row) => (row.lastUnitPrice == null ? '—' : formatMoney(row.lastUnitPrice)) }] : []),
          ]}
          clientPagination={{ page: lowPage, size: PAGE_SIZE, onPageChange: setLowPage }}
        />
      </ReportSection>

      <ReportSection
        title="Sắp hết bảo hành"
        loading={warranty.loading}
        error={warranty.error}
        action={
          <TextField
            select
            size="small"
            label="Trong vòng"
            value={warrantyDays}
            onChange={(event) => {
              onViewOptionsChange({ warrantyDays: Number(event.target.value) })
              setWarrantyPage(1)
            }}
            slotProps={{ select: { MenuProps: SELECT_MENU_PROPS } }}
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
