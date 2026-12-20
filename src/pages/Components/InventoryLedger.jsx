import { useEffect, useState, useCallback } from 'react'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import PortalLayout from '../../components/layout/PortalLayout'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import { filterComponentsByText, getDisplayCode } from './componentHelpers'
import { TRANSACTION_TYPES, cabinetLabel, formatDateTime, itemStatusOf, rowsOf } from './inventoryLabels'

const PAGE_SIZE = 20
const headCellSx = { fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }
const EMPTY_FILTERS = { component: null, cabinetId: '', type: '', fromDate: '', toDate: '' }
const COLUMNS = ['Thời gian', 'Loại', 'Linh kiện', 'Tủ', 'Thay đổi', 'Người làm', 'Lý do / Chứng từ']

/** Lý do BE ghi kèm trạng thái tiếng Anh và mã nội bộ: đổi sang chữ dễ đọc. */
const readableReason = (reason) =>
  String(reason || '')
    .replace(/\s*[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, '')
    .replace(/\b(Available|Borrowed|Lost|Retired)\b/g, (status) => itemStatusOf(status).label)
    .replace(/\s*->\s*/g, ' → ')
    .trim()

/**
 * Sổ kho: từng dòng nhập, mượn, trả, chuyển tủ, điều chỉnh, thanh lý (mới nhất trước).
 * Quản lý kho xem mọi lab; nhân viên lab chỉ xem lab mình phụ trách (BE lọc).
 */
export default function InventoryLedger() {
  const { hasPermission } = useAuth()
  const everyLab = hasPermission('INVENTORY_AUDIT_APPROVE')
  const [components, setComponents] = useState([])
  const [cabinets, setCabinets] = useState([])
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    inventoryService.getComponents()
      .then((data) => { if (active) setComponents(rowsOf(data)) })
      .catch(() => { if (active) setComponents([]) })
    Promise.all([inventoryService.getCabinets(), everyLab ? [] : inventoryService.getLabRooms()])
      .then(([items, rooms]) => {
        if (!active) return
        const myRoomIds = new Set(rooms.filter((room) => room.isMine).map((room) => room.roomId))
        setCabinets(everyLab ? items : items.filter((item) => myRoomIds.has(item.roomId)))
      })
      .catch(() => { if (active) setCabinets([]) })
    return () => { active = false }
  }, [everyLab])

  const invalidRange = Boolean(filters.fromDate && filters.toDate && filters.fromDate > filters.toDate)
  const componentId = filters.component?.componentId
  const { cabinetId, type, fromDate, toDate } = filters

  // Dữ liệu đổi ở nơi khác (người khác thao tác) thì tự tải lại, không cần F5
  const [liveKey, setLiveKey] = useState(0)
  const bumpLive = useCallback(() => setLiveKey((key) => key + 1), [])
  useEntityChanged(bumpLive)

  useEffect(() => {
    if (invalidRange) return undefined
    let active = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const filterParams = {
          componentId: componentId || undefined,
          cabinetId: cabinetId || undefined,
          type: type || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        }
        const [data, summaryData] = await Promise.all([
          inventoryService.getInventoryTransactions({ ...filterParams, page, size: PAGE_SIZE }),
          inventoryService.getInventoryTransactionsSummary(filterParams).catch(() => null),
        ])
        if (active) {
          setResult(data)
          setSummary(summaryData)
        }
      } catch (loadError) {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải sổ kho.'))
      } finally {
        if (active) setLoading(false)
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [componentId, cabinetId, type, fromDate, toDate, page, invalidRange, liveKey])

  const update = (patch) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  const rows = rowsOf(result)

  return (
    <PortalLayout headerTitle="Sổ kho" headerSubtitle="Từng lần nhập, mượn, trả, chuyển tủ, điều chỉnh và thanh lý">
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!everyLab && <Alert severity="info" sx={{ mb: 2 }}>Bạn xem được sổ kho của lab mình phụ trách.</Alert>}

        <SummaryStatCards
          items={(() => {
            const totalTx = summary?.totalTransactions ?? result?.totalCount ?? rows.length
            const totalInc = summary?.totalIncrease ?? rows.filter((r) => Number(r.quantityChange || 0) > 0).reduce((s, r) => s + Number(r.quantityChange || 0), 0)
            const totalDec = summary?.totalDecrease ?? rows.filter((r) => Number(r.quantityChange || 0) < 0).reduce((s, r) => s + Math.abs(Number(r.quantityChange || 0)), 0)
            const net = summary?.netChange ?? (totalInc - totalDec)
            const netFormatted = net > 0
              ? `+${net.toLocaleString('vi-VN')}`
              : net < 0
                ? `−${Math.abs(net).toLocaleString('vi-VN')}`
                : '0'
            return [
              { label: 'Tổng giao dịch', value: totalTx.toLocaleString('vi-VN') },
              { label: 'Tổng tăng kho', value: `+${totalInc.toLocaleString('vi-VN')}`, color: '#1F5E40' },
              { label: 'Tổng giảm kho', value: `−${totalDec.toLocaleString('vi-VN')}`, color: '#9C3434' },
              {
                label: 'Biến động ròng',
                value: netFormatted,
                color: net > 0 ? '#1F5E40' : net < 0 ? '#9C3434' : undefined,
              },
            ]
          })()}
        />
        <Box
          sx={{
            p: 2,
            display: 'flex',
            gap: 1.5,
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            bgcolor: 'background.paper',
            border: '1px solid #d8dced',
            borderRadius: '6px 6px 0 0',
          }}
        >
          <Autocomplete
            size="small"
            sx={{ minWidth: 240, flex: '1 1 240px' }}
            options={components}
            value={filters.component}
            onChange={(_, value) => update({ component: value })}
            filterOptions={filterComponentsByText}
            getOptionLabel={(option) => `${getDisplayCode(option)} · ${option.componentName}`}
            isOptionEqualToValue={(option, value) => option.componentId === value.componentId}
            renderInput={(params) => <TextField {...params} label="Linh kiện" />}
          />
          <TextField select size="small" label="Tủ" value={filters.cabinetId} onChange={(event) => update({ cabinetId: event.target.value })} sx={{ minWidth: 200, flex: '1 1 200px' }}>
            <MenuItem value="">Tất cả tủ</MenuItem>
            {cabinets.map((cabinet) => <MenuItem key={cabinet.cabinetId} value={cabinet.cabinetId}>{cabinetLabel(cabinet)}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Loại giao dịch" value={filters.type} onChange={(event) => update({ type: event.target.value })} sx={{ minWidth: 180 }}>
            <MenuItem value="">Tất cả loại</MenuItem>
            {Object.entries(TRANSACTION_TYPES).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
          <TextField type="date" size="small" label="Từ ngày" value={filters.fromDate} onChange={(event) => update({ fromDate: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField
            type="date"
            size="small"
            label="Đến ngày"
            value={filters.toDate}
            onChange={(event) => update({ toDate: event.target.value })}
            error={invalidRange}
            helperText={invalidRange ? 'Phải sau hoặc bằng từ ngày' : ''}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <Button onClick={() => update(EMPTY_FILTERS)} sx={{ textTransform: 'none', height: 40 }}>Xóa bộ lọc</Button>
        </Box>
        <Paper variant="outlined" sx={{ borderColor: '#d8dced', borderTop: 0, borderRadius: '0 0 6px 6px' }}>
          {/* Mobile card list cho Sổ kho để tránh tràn ngang 390px */}
          <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25, p: 1.5 }}>
            {loading ? (
              <Box sx={{ py: 5, textAlign: 'center' }}><CircularProgress size={26} /></Box>
            ) : rows.length === 0 ? (
              <Typography align="center" sx={{ py: 4, color: 'text.secondary' }}>Không có dòng nào.</Typography>
            ) : rows.map((row) => (
              <Paper key={row.transactionId} variant="outlined" sx={{ p: 1.5, borderColor: '#e4e6ef', borderRadius: 1.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#0058be' }}>
                    {TRANSACTION_TYPES[row.type] || row.type}
                  </Typography>
                  <Typography sx={{ fontWeight: 800, fontSize: 13, color: row.quantityChange < 0 ? '#c62828' : row.quantityChange > 0 ? '#2e7d32' : '#64748b' }}>
                    {row.quantityChange > 0 ? `+${row.quantityChange}` : row.quantityChange}
                  </Typography>
                </Box>
                <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#131b2e', mb: 0.25 }}>{row.componentName}</Typography>
                <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mb: 0.5 }}>
                  {formatDateTime(row.createdAt)} · Tủ {row.cabinetCode || '—'} · {row.createdByName || '—'}
                </Typography>
                <Typography variant="caption" sx={{ color: '#334155', display: 'block', overflowWrap: 'anywhere' }}>
                  {[readableReason(row.reason), row.receiptCode].filter(Boolean).join(' · ') || '—'}
                </Typography>
              </Paper>
            ))}
          </Box>

          <TableContainer sx={{ display: { xs: 'none', md: 'block' } }}>
            <Table size="small" sx={{ '& th, & td': { px: 1.1, py: 1 } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  {COLUMNS.map((head) => <TableCell key={head} sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>{head}</TableCell>)}
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={COLUMNS.length} align="center" sx={{ py: 5 }}><CircularProgress size={26} /></TableCell></TableRow>
                ) : rows.map((row) => (
                  <TableRow key={row.transactionId} hover>
                    <TableCell sx={{ fontSize: 12.5 }}>{formatDateTime(row.createdAt)}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{TRANSACTION_TYPES[row.type] || row.type}</TableCell>
                    <TableCell sx={{ fontSize: 13, fontWeight: 600 }}>{row.componentName}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{row.cabinetCode || '—'}</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: row.quantityChange < 0 ? '#c62828' : row.quantityChange > 0 ? '#2e7d32' : '#64748b' }}>
                      {row.quantityChange > 0 ? `+${row.quantityChange}` : row.quantityChange}
                    </TableCell>
                    <TableCell sx={{ fontSize: 12.5 }}>{row.createdByName}</TableCell>
                    <TableCell sx={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>{[readableReason(row.reason), row.receiptCode].filter(Boolean).join(' · ') || '—'}</TableCell>
                  </TableRow>
                ))}
                {!loading && rows.length === 0 && (
                  <TableRow><TableCell colSpan={COLUMNS.length} align="center" sx={{ py: 4, color: 'text.secondary' }}>Không có dòng nào.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={result?.totalCount || 0}
            page={page - 1}
            onPageChange={(_, nextPage) => setPage(nextPage + 1)}
            rowsPerPage={PAGE_SIZE}
            rowsPerPageOptions={[PAGE_SIZE]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </Paper>
      </Box>
    </PortalLayout>
  )
}
