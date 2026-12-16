import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Button, Checkbox, FormControlLabel, Grid, TextField } from '@mui/material'
import { Download as DownloadIcon } from '@mui/icons-material'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { formatMoney, formatNumber, stockCardPath } from './reportFormat'
import { ReportSection, ReportTable, StatTile } from './reportUi'

const PAGE_SIZE = 15

/**
 * Tab "Xuất – Nhập – Tồn": báo cáo tồn đầu kỳ, nhập trong kỳ, xuất/hủy trong kỳ và tồn cuối kỳ theo từng linh kiện.
 */
export default function InOutBalanceTab({ filters, canSeeMoney }) {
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
        page,
        size: PAGE_SIZE,
      }),
    [fromDate, toDate, roomId, search, onlyWithActivity, page],
  )

  const data = query.data
  const paged = data?.items
  const rows = paged?.items || []

  const columns = [
    {
      key: 'component',
      label: 'Linh kiện',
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

  return (
    <ReportSection
      title="Báo cáo Xuất – Nhập – Tồn"
      subtitle="Tồn cuối kỳ = Tồn đầu kỳ + Nhập trong kỳ − Xuất trong kỳ (bấm một dòng để xem Thẻ kho)"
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
          <Button
            variant="outlined"
            size="small"
            startIcon={<DownloadIcon />}
            onClick={() =>
              reportService.exportInOutBalance({
                fromDate,
                toDate,
                roomId,
                search: search.trim() || undefined,
                onlyWithActivity,
              })
            }
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Xuất Excel
          </Button>
        </Box>
      }
    >
      {data && (
        <Grid container spacing={2} sx={{ p: 2 }}>
          <Grid size={{ xs: 6, md: canSeeMoney ? 2.4 : 3 }}>
            <StatTile label="Tổng tồn đầu kỳ" value={formatNumber(data.totalOpeningQty)} />
          </Grid>
          <Grid size={{ xs: 6, md: canSeeMoney ? 2.4 : 3 }}>
            <StatTile label="Tổng nhập trong kỳ" value={`+${formatNumber(data.totalInQty)}`} valueColor="#2e7d32" />
          </Grid>
          <Grid size={{ xs: 6, md: canSeeMoney ? 2.4 : 3 }}>
            <StatTile label="Tổng xuất trong kỳ" value={`−${formatNumber(data.totalOutQty)}`} valueColor="#c62828" />
          </Grid>
          <Grid size={{ xs: 6, md: canSeeMoney ? 2.4 : 3 }}>
            <StatTile label="Tổng tồn cuối kỳ" value={formatNumber(data.totalClosingQty)} />
          </Grid>
          {canSeeMoney && (
            <Grid size={{ xs: 12, md: 2.4 }}>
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
        page={paged ? { pageNumber: paged.pageNumber, pageSize: paged.pageSize, totalCount: paged.totalCount } : null}
        onPageChange={setPage}
      />
    </ReportSection>
  )
}
