import { useRef, useState } from 'react'
import InboxOutlined from '@mui/icons-material/InboxOutlined'
import SearchOffOutlined from '@mui/icons-material/SearchOffOutlined'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import { Box, Button, InputAdornment, MenuItem, tableBodyClasses, tableCellClasses, TextField, Typography } from '@mui/material'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { normalizeSearchText } from '../Components/componentHelpers'
import { formatNumber, formatQuantityUnit, getRows } from './reportFormat'
import { ReportBar, ReportSection, ReportTable } from './reportUi'

const PAGE_SIZE = 8
const CHART_SIZE = 10
const METRICS = {
  totalQuantity: 'Số lượng mượn',
  timesBorrowed: 'Số đơn mượn',
}
const COLUMNS = [
  {
    key: 'componentName', label: 'Linh kiện', sortable: false,
    render: (row) => (
      <>
        <Typography sx={{ fontSize: 13, fontWeight: 700, overflowWrap: 'anywhere' }}>
          {row.componentName || row.componentCode}
        </Typography>
        {row.componentName && row.componentCode && (
          <Typography sx={{ fontSize: 11, color: 'text.secondary', overflowWrap: 'anywhere' }}>
            {row.componentCode}
          </Typography>
        )}
      </>
    ),
  },
  {
    key: 'totalQuantity', label: METRICS.totalQuantity, align: 'right', sortable: false,
    render: (row) => <strong>{formatQuantityUnit(row.totalQuantity, row.unit)}</strong>,
  },
  {
    key: 'timesBorrowed', label: METRICS.timesBorrowed, align: 'right', sortable: false,
    render: (row) => formatNumber(row.timesBorrowed),
  },
]

export default function BorrowedComponentsReport({ fromDate, toDate, roomId }) {
  const searchInputRef = useRef(null)
  const [search, setSearch] = useState('')
  const [metric, setMetric] = useState('totalQuantity')
  const [page, setPage] = useState(1)
  const { data, loading, error } = useReport(
    () => reportService.getBorrowedComponents({ fromDate, toDate, roomId }),
    [fromDate, toDate, roomId],
  )

  const components = getRows(data)
  const terms = normalizeSearchText(search).split(/\s+/).filter(Boolean)
  const secondaryMetric = metric === 'totalQuantity' ? 'timesBorrowed' : 'totalQuantity'
  const rows = components.filter((row) => {
    const searchable = normalizeSearchText(`${row.componentName || ''} ${row.componentCode || ''}`)
    return terms.every((term) => searchable.includes(term))
  }).sort((a, b) => b[metric] - a[metric] || b[secondaryMetric] - a[secondaryMetric] ||
    (a.componentName || a.componentCode || '').localeCompare(b.componentName || b.componentCode || '', 'vi'))

  const chartItems = rows.slice(0, CHART_SIZE).map((row) => {
    const label = row.componentName || row.componentCode
    return {
      key: row.componentId,
      label: <span title={label}>{label}</span>,
      value: row[metric],
      display: metric === 'totalQuantity' ? formatQuantityUnit(row.totalQuantity, row.unit) : `${formatNumber(row.timesBorrowed)} đơn`,
    }
  })
  const searchHasNoMatch = components.length > 0 && terms.length > 0 && rows.length === 0
  const EmptyIcon = searchHasNoMatch ? SearchOffOutlined : InboxOutlined
  const resultCount = terms.length > 0
    ? `${formatNumber(rows.length)} trên ${formatNumber(components.length)} mã`
    : `${formatNumber(components.length)} mã linh kiện`

  return (
    <ReportSection
      title="Thống kê linh kiện mượn"
      subtitle="Tính theo ngày bàn giao, trong thời gian và phòng lab đang chọn"
      loading={loading}
      error={error}
    >
      <Box sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 3fr) minmax(0, 2fr)' },
        alignItems: 'start',
        columnGap: 2.5,
        rowGap: 1.5,
        pt: 2.25,
      }}>
        <Box sx={{
          gridColumn: '1',
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { sm: 'center' },
          flexWrap: { sm: 'wrap' },
          gap: 1.5,
          pl: 2.5,
          pr: { xs: 2.5, lg: 3 },
        }}>
          <TextField
            inputRef={searchInputRef}
            label="Tìm linh kiện"
            placeholder="Nhập tên hoặc mã"
            value={search}
            size="small"
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchOutlined fontSize="small" /></InputAdornment> } }}
            sx={{ flex: { sm: '1 1 160px' }, maxWidth: { sm: 300 } }}
          />
          <TextField
            select
            label="Xếp theo"
            value={metric}
            size="small"
            onChange={(event) => {
              setMetric(event.target.value)
              setPage(1)
            }}
            sx={{ minWidth: { sm: 168 } }}
          >
            {Object.entries(METRICS).map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
          </TextField>
          <Typography role="status" sx={{ ml: { sm: 'auto' }, color: 'text.secondary', fontSize: 12, whiteSpace: 'nowrap' }}>
            {resultCount}
          </Typography>
        </Box>
        {data?.limit && (
          <Typography sx={{ gridColumn: '1 / -1', px: 2.5, color: 'text.secondary', fontSize: 12 }}>
            Phạm vi này chạm giới hạn {data.limit} mã của máy chủ. Hãy chọn khoảng ngày ngắn hơn hoặc lọc theo phòng lab.
          </Typography>
        )}
        {rows.length > 0 ? (
          <>
            <Box sx={{ gridColumn: '1', minWidth: 0, [`& .${tableBodyClasses.root} .${tableCellClasses.root}`]: { py: 0.875 } }}>
              <ReportTable
                columns={COLUMNS}
                rows={rows}
                rowKey={(row) => row.componentId}
                clientPagination={rows.length > PAGE_SIZE ? { page, size: PAGE_SIZE, onPageChange: setPage } : undefined}
                comfortableEdges
              />
            </Box>
            <Box sx={{ ml: { xs: 2.5, lg: 0 }, mr: 2.5, mb: 2.5, border: '1px solid', borderColor: 'divider', borderRadius: '10px', backgroundColor: 'action.hover', minWidth: 0 }}>
              <ReportBar title={`Top ${chartItems.length} theo ${METRICS[metric].toLowerCase()}`} items={chartItems} ranked />
            </Box>
          </>
        ) : (
          <Box sx={{
            gridColumn: '1 / -1',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 0.75,
            px: 2.5,
            py: 3,
            borderTop: '1px solid',
            borderColor: 'divider',
          }}>
            <EmptyIcon sx={{ fontSize: 28, color: 'text.secondary' }} />
            <Typography sx={{ fontWeight: 700, fontSize: 14 }}>
              {searchHasNoMatch ? 'Không tìm thấy linh kiện phù hợp' : 'Chưa có linh kiện được bàn giao trong kỳ'}
            </Typography>
            <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>
              {searchHasNoMatch ? 'Thử tìm theo tên hoặc mã khác.' : 'Thử chọn khoảng thời gian hoặc phòng lab khác.'}
            </Typography>
            {searchHasNoMatch && (
              <Button
                size="small"
                variant="outlined"
                sx={{ mt: 0.5, textTransform: 'none' }}
                onClick={() => {
                  setSearch('')
                  setPage(1)
                  searchInputRef.current?.focus()
                }}
              >
                Xóa tìm kiếm
              </Button>
            )}
          </Box>
        )}
      </Box>
    </ReportSection>
  )
}
