import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Checkbox, FormControlLabel, Grid, TextField, Tooltip } from '@mui/material'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { isLabRoomActive, labLabel } from '../../utils/labLabel'
import { formatMoney, formatNumber, stockCardPath } from './reportFormat'
import { ReportBar, ReportSection, ReportTable, StatTile } from './reportUi'

const PAGE_SIZE = 15

function calcTurnover(outQty, openingQty, closingQty) {
  const avg = (Number(openingQty || 0) + Number(closingQty || 0)) / 2
  if (avg <= 0) return null
  return Number(outQty || 0) / avg
}

function formatTurnover(value) {
  if (value == null) return '—'
  return `${value.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} vòng`
}

/**
 * Tab "Xuất – Nhập – Tồn": báo cáo tồn đầu kỳ, nhập trong kỳ, xuất/hủy trong kỳ, tồn cuối kỳ và hệ số quay vòng kho.
 */
export default function InOutBalanceTab({ filters, canSeeMoney, labRooms = [] }) {
  const { fromDate, toDate, roomId } = filters
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [onlyWithActivity, setOnlyWithActivity] = useState(true)
  const [page, setPage] = useState(1)

  const query = useReport(
    () =>
      reportService.getInOutBalance({
        fromDate,
        toDate,
        roomId,
        search: search.trim() || undefined,
        onlyWithActivity,
        page: 1,
        size: 500,
      }),
    [fromDate, toDate, roomId, search, onlyWithActivity],
  )

  const activeLabs = useMemo(
    () => labRooms.filter((r) => isLabRoomActive(r)),
    [labRooms],
  )
  const labIdsKey = activeLabs.map((r) => r.roomId).join(',')
  const showByLab = !roomId && activeLabs.length > 1

  const labTurnovers = useReport(
    async () => {
      const results = await Promise.all(
        activeLabs.map(async (room) => {
          const res = await reportService.getInOutBalance({
            fromDate,
            toDate,
            roomId: room.roomId,
            onlyWithActivity: false,
            page: 1,
            size: 1,
          })
          const openingQty = Number(res?.totalOpeningQty || 0)
          const inQty = Number(res?.totalInQty || 0)
          const outQty = Number(res?.totalOutQty || 0)
          const closingQty = Number(res?.totalClosingQty || 0)
          const avgStock = (openingQty + closingQty) / 2
          const turnover = calcTurnover(outQty, openingQty, closingQty)
          return {
            roomId: room.roomId,
            label: labLabel(room),
            openingQty,
            inQty,
            outQty,
            closingQty,
            avgStock,
            turnover,
          }
        }),
      )
      return results.sort((a, b) => (b.turnover ?? -1) - (a.turnover ?? -1))
    },
    [fromDate, toDate, labIdsKey],
    showByLab,
  )

  const data = query.data
  const paged = data?.items
  const rows = paged?.items || []
  const overallTurnover = data
    ? calcTurnover(data.totalOutQty, data.totalOpeningQty, data.totalClosingQty)
    : null

  const columns = [
    {
      key: 'component',
      label: 'Linh kiện',
      sortValue: (row) => row.componentName || '',
      render: (row) => (
        <Box>
          <b>{row.componentName}</b>
          <br />
          <Box component="span" sx={{ color: '#64748b', fontSize: 12 }}>{row.componentCode}</Box>
        </Box>
      ),
    },
    { key: 'unit', label: 'ĐVT', render: (row) => row.unit || '—' },
    { key: 'openingQty', label: 'Tồn đầu kỳ', align: 'right', render: (row) => formatNumber(row.openingQty) },
    {
      key: 'inQty',
      label: 'Nhập trong kỳ',
      align: 'right',
      render: (row) => (
        <Box component="span" sx={{ color: row.inQty > 0 ? '#2B6E50' : undefined, fontWeight: row.inQty > 0 ? 600 : 400 }}>
          {row.inQty > 0 ? `+${formatNumber(row.inQty)}` : '0'}
        </Box>
      ),
    },
    {
      key: 'outQty',
      label: 'Xuất trong kỳ',
      align: 'right',
      render: (row) => (
        <Box component="span" sx={{ color: row.outQty > 0 ? '#A63A3A' : undefined, fontWeight: row.outQty > 0 ? 600 : 400 }}>
          {row.outQty > 0 ? `−${formatNumber(row.outQty)}` : '0'}
        </Box>
      ),
    },
    { key: 'closingQty', label: 'Tồn cuối kỳ', align: 'right', render: (row) => <b>{formatNumber(row.closingQty)}</b> },
    {
      key: 'turnover',
      label: 'Vòng quay',
      align: 'right',
      sortType: 'number',
      sortValue: (row) => calcTurnover(row.outQty, row.openingQty, row.closingQty) ?? -1,
      render: (row) => {
        const ratio = calcTurnover(row.outQty, row.openingQty, row.closingQty)
        const avg = (Number(row.openingQty || 0) + Number(row.closingQty || 0)) / 2
        return (
          <Tooltip
            title={
              ratio != null
                ? `Xuất ${formatNumber(row.outQty)} ÷ Tồn bình quân ${avg.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}`
                : 'Tồn bình quân bằng 0'
            }
            arrow
          >
            <Box
              component="span"
              sx={{
                fontWeight: ratio >= 1 ? 700 : 500,
                color: ratio == null || ratio === 0 ? 'text.secondary' : ratio >= 1 ? '#2B6E50' : '#1F3A5F',
              }}
            >
              {formatTurnover(ratio)}
            </Box>
          </Tooltip>
        )
      },
    },
    ...(canSeeMoney
      ? [
          {
            key: 'closingValue',
            label: 'Giá trị cuối kỳ',
            align: 'right',
            render: (row) => (row.closingValue != null ? formatMoney(row.closingValue) : '—'),
          },
        ]
      : []),
  ]

  const labTurnoverBarItems = (labTurnovers.data || []).map((item) => ({
    key: item.roomId,
    label: item.label,
    value: item.turnover ?? 0,
    display: formatTurnover(item.turnover),
    caption: `Xuất: ${formatNumber(item.outQty)} · Tồn bình quân: ${item.avgStock.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} · Tồn cuối: ${formatNumber(item.closingQty)}`,
  }))

  return (
    <>
      <ReportSection
        title="Báo cáo Xuất – Nhập – Tồn"
        subtitle="Tồn cuối kỳ = Tồn đầu kỳ + Nhập trong kỳ − Xuất trong kỳ · Hệ số quay vòng = Xuất ÷ Tồn bình quân (bấm một dòng để xem Thẻ kho)"
        loading={query.loading}
        error={query.error}
        action={
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="Tìm mã hoặc tên linh kiện..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              sx={{ minWidth: 220 }}
            />
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={onlyWithActivity}
                  onChange={(e) => {
                    setOnlyWithActivity(e.target.checked)
                    setPage(1)
                  }}
                />
              }
              label="Chỉ hiện có phát sinh/tồn"
              sx={{ mr: 0, '& .MuiFormControlLabel-label': { fontSize: 13 } }}
            />
          </Box>
        }
      >
        {data && (
          <Grid container spacing={2} sx={{ p: 2 }}>
            <Grid size={{ xs: 6, sm: 4, md: canSeeMoney ? 2 : 2.4 }}>
              <StatTile label="Tổng tồn đầu kỳ" value={formatNumber(data.totalOpeningQty)} />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, md: canSeeMoney ? 2 : 2.4 }}>
              <StatTile label="Tổng nhập trong kỳ" value={`+${formatNumber(data.totalInQty)}`} valueColor="#2e7d32" />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, md: canSeeMoney ? 2 : 2.4 }}>
              <StatTile label="Tổng xuất trong kỳ" value={`−${formatNumber(data.totalOutQty)}`} valueColor="#c62828" />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, md: canSeeMoney ? 2 : 2.4 }}>
              <StatTile label="Tổng tồn cuối kỳ" value={formatNumber(data.totalClosingQty)} />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, md: canSeeMoney ? 2 : 2.4 }}>
              <StatTile
                label="Hệ số quay vòng"
                value={formatTurnover(overallTurnover)}
                hint="Xuất ÷ Tồn bình quân"
                valueColor={overallTurnover != null && overallTurnover >= 1 ? '#2e7d32' : '#1F3A5F'}
              />
            </Grid>
            {canSeeMoney && (
              <Grid size={{ xs: 6, sm: 4, md: 2 }}>
                <StatTile label="Giá trị tồn cuối kỳ" value={formatMoney(data.totalClosingValue || 0)} />
              </Grid>
            )}
          </Grid>
        )}
        <ReportTable
          rows={rows}
          rowKey={(row) => row.componentId}
          columns={columns}
          emptyText="Không có dữ liệu xuất nhập tồn trong kỳ."
          onRowClick={(row) => navigate(stockCardPath(row.componentId))}
          clientPagination={{ page, size: PAGE_SIZE, onPageChange: setPage }}
        />
      </ReportSection>

      {showByLab && (
        <ReportSection
          title="Hệ số quay vòng theo phòng Lab"
          subtitle="So sánh mức độ khai thác kho giữa các phòng lab đang hoạt động trong kỳ (xếp hạng từ cao xuống thấp)"
          loading={labTurnovers.loading}
          error={labTurnovers.error}
        >
          <ReportBar
            ranked
            items={labTurnoverBarItems}
            emptyText="Không có dữ liệu quay vòng theo phòng lab trong kỳ."
          />
        </ReportSection>
      )}
    </>
  )
}
