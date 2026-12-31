import { useEffect, useMemo, useState, useCallback } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material'
import PortalLayout from '../../components/layout/PortalLayout'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import StableColumnTable from '../../components/common/StableColumnTable'
import useStableTableColumns from '../../hooks/useStableTableColumns'
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import { filterComponentsByText, getDisplayCode } from './componentHelpers'
import { TRANSACTION_TYPES, formatDateTime, itemStatusOf, rowsOf } from './inventoryLabels'

const PAGE_SIZE = 20
const headCellSx = { fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }
const EMPTY_FILTERS = { component: null, roomId: '', type: '', fromDate: '', toDate: '' }
const COLUMNS = ['Thời gian', 'Loại', 'Linh kiện', 'Phòng Lab', 'Thay đổi', 'Người làm', 'Lý do / Chứng từ']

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
  const [rooms, setRooms] = useState([])
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [ledger, setLedger] = useState(null)

  useEffect(() => {
    let active = true
    inventoryService.getComponents()
      .then((data) => { if (active) setComponents(rowsOf(data)) })
      .catch(() => { if (active) setComponents([]) })
    inventoryService.getLabRooms()
      .then((items) => {
        if (!active) return
        setRooms(everyLab ? items : items.filter((room) => room.isMine))
      })
      .catch(() => { if (active) setRooms([]) })
    return () => { active = false }
  }, [everyLab])

  const invalidRange = Boolean(filters.fromDate && filters.toDate && filters.fromDate > filters.toDate)
  const componentId = filters.component?.componentId
  const { roomId, type, fromDate, toDate } = filters
  const scope = JSON.stringify([componentId, roomId, type, fromDate, toDate])
  const queryKey = JSON.stringify([scope, page, sortBy, sortOrder])
  const loading = !invalidRange && ledger?.key !== queryKey
  const result = ledger?.key === queryKey ? ledger.result : null
  const summary = ledger?.scope === scope ? ledger.summary : null
  const error = ledger?.key === queryKey ? ledger.error : ''
  const { tableProps, capture } = useStableTableColumns(scope)

  // Dữ liệu đổi ở nơi khác (người khác thao tác) thì tự tải lại, không cần F5
  const [liveKey, setLiveKey] = useState(0)
  const bumpLive = useCallback(() => setLiveKey((key) => key + 1), [])
  useEntityChanged(bumpLive)

  useEffect(() => {
    if (invalidRange) return undefined
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const filterParams = {
          componentId: componentId || undefined,
          roomId: roomId || undefined,
          type: type || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        }
        const [data, summaryData] = await Promise.all([
          inventoryService.getInventoryTransactions({ ...filterParams, page, size: PAGE_SIZE, sortBy, sortOrder }),
          inventoryService.getInventoryTransactionsSummary(filterParams).catch(() => null),
        ])
        if (active) {
          setLedger({ key: queryKey, scope, result: data, summary: summaryData, error: '' })
        }
      } catch (loadError) {
        if (active) setLedger((previous) => ({
          key: queryKey,
          scope,
          result: previous?.key === queryKey ? previous.result : null,
          summary: previous?.scope === scope ? previous.summary : null,
          error: extractErrorMessage(loadError, 'Không thể tải sổ kho.'),
        }))
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [componentId, roomId, type, fromDate, toDate, page, sortBy, sortOrder, invalidRange, liveKey, queryKey, scope])

  const update = (patch) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  const rows = useMemo(() => rowsOf(result), [result])
  const handleSort = (field, defaultDir = 'asc') => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortOrder(defaultDir)
    }
    setPage(1)
  }
  const getLedgerSortProps = (field, defaultDir = 'asc') => ({
    active: sortBy === field,
    direction: sortBy === field ? sortOrder : defaultDir,
    onClick: () => handleSort(field, defaultDir),
  })

  const [directionFilter, setDirectionFilter] = useState('') // '' | 'in' | 'out'
  const changeDirection = (direction) => {
    if (!loading) capture()
    setDirectionFilter((previous) => previous === direction ? '' : direction)
  }
  const visibleRows = useMemo(() => {
    if (directionFilter === 'in') return rows.filter((r) => Number(r.quantityChange || 0) > 0)
    if (directionFilter === 'out') return rows.filter((r) => Number(r.quantityChange || 0) < 0)
    return rows
  }, [rows, directionFilter])

  return (
    <PortalLayout headerTitle="Sổ kho" headerSubtitle="Từng lần nhập, mượn, trả, chuyển tủ, điều chỉnh và thanh lý">
      <>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!everyLab && <Alert severity="info" sx={{ mb: 2 }}>Bạn xem được sổ kho của lab mình phụ trách.</Alert>}

        <SummaryStatCards
          size="medium"
          items={(() => {
            const totalTx = summary?.totalTransactions ?? result?.totalCount ?? rows.length
            const hasFullRows = totalTx <= rows.length
            const totalInc = summary?.totalIncrease ?? (hasFullRows ? rows.filter((r) => Number(r.quantityChange || 0) > 0).reduce((s, r) => s + Number(r.quantityChange || 0), 0) : null)
            const totalDec = summary?.totalDecrease ?? (hasFullRows ? rows.filter((r) => Number(r.quantityChange || 0) < 0).reduce((s, r) => s + Math.abs(Number(r.quantityChange || 0)), 0) : null)
            const net = summary?.netChange ?? (totalInc != null && totalDec != null ? totalInc - totalDec : null)
            const netFormatted = net == null
              ? '—'
              : net > 0
                ? `+${net.toLocaleString('vi-VN')}`
                : net < 0
                  ? `−${Math.abs(net).toLocaleString('vi-VN')}`
                  : '0'
            return [
              {
                label: 'Tổng giao dịch',
                value: totalTx.toLocaleString('vi-VN'),
                active: directionFilter === '',
                onClick: () => changeDirection(''),
              },
              {
                label: 'Tổng tăng kho',
                value: totalInc != null ? `+${totalInc.toLocaleString('vi-VN')}` : '—',
                color: '#1F5E40',
                active: directionFilter === 'in',
                onClick: () => changeDirection('in'),
              },
              {
                label: 'Tổng giảm kho',
                value: totalDec != null ? `−${totalDec.toLocaleString('vi-VN')}` : '—',
                color: '#9C3434',
                active: directionFilter === 'out',
                onClick: () => changeDirection('out'),
              },
              {
                label: 'Biến động ròng',
                value: netFormatted,
                color: net != null && net > 0 ? '#1F5E40' : net != null && net < 0 ? '#9C3434' : undefined,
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
          <TextField select size="small" label="Phòng Lab" value={filters.roomId} onChange={(event) => update({ roomId: event.target.value })} sx={{ minWidth: 200, flex: '1 1 200px' }}>
            <MenuItem value="">Tất cả phòng Lab</MenuItem>
            {rooms.map((room) => <MenuItem key={room.roomId} value={room.roomId}>{room.roomCode} · {room.roomName}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Loại giao dịch" value={filters.type} onChange={(event) => update({ type: event.target.value })} sx={{ minWidth: 180 }}>
            <MenuItem value="">Tất cả loại</MenuItem>
            {Object.entries(TRANSACTION_TYPES).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
          <VietnameseDateField size="small" label="Từ ngày" value={filters.fromDate} onChange={(event) => update({ fromDate: event.target.value })} sx={{ width: 158 }} />
          <VietnameseDateField
            size="small"
            label="Đến ngày"
            value={filters.toDate}
            onChange={(event) => update({ toDate: event.target.value })}
            error={invalidRange}
            helperText={invalidRange ? 'Phải sau hoặc bằng từ ngày' : ''}
            sx={{ width: 158 }}
          />
          <Button onClick={() => update(EMPTY_FILTERS)} sx={{ textTransform: 'none', height: 40 }}>Xóa bộ lọc</Button>
        </Box>
        <Paper variant="outlined" sx={{ borderColor: '#d8dced', borderTop: 0, borderRadius: '0 0 6px 6px' }}>
          {/* Mobile card list cho Sổ kho để tránh tràn ngang 390px */}
          <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25, p: 1.5 }}>
            {loading ? (
              <Box sx={{ py: 5, textAlign: 'center' }}><CircularProgress size={26} /></Box>
            ) : visibleRows.length === 0 ? (
              <Typography align="center" sx={{ py: 4, color: 'text.secondary' }}>Không có dòng nào.</Typography>
            ) : visibleRows.map((row) => (
              <Paper key={row.transactionId} variant="outlined" sx={{ p: 1.5, borderColor: '#e4e6ef', borderRadius: 1.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#1F3A5F' }}>
                    {TRANSACTION_TYPES[row.type] || row.type}
                  </Typography>
                  <Typography sx={{ fontWeight: 800, fontSize: 13, color: row.quantityChange < 0 ? '#c62828' : row.quantityChange > 0 ? '#2e7d32' : '#64748b' }}>
                    {row.quantityChange > 0 ? `+${row.quantityChange}` : row.quantityChange}
                  </Typography>
                </Box>
                <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#131b2e', mb: 0.25 }}>{row.componentName}</Typography>
                <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mb: 0.5 }}>
                  {formatDateTime(row.createdAt)} · {row.roomCode || '—'} · {row.createdByName || '—'}
                </Typography>
                <Typography variant="caption" sx={{ color: '#334155', display: 'block', overflowWrap: 'anywhere' }}>
                  {[readableReason(row.reason), row.receiptCode].filter(Boolean).join(' · ') || '—'}
                </Typography>
              </Paper>
            ))}
          </Box>

          <TableContainer sx={{ display: { xs: 'none', md: 'block' } }}>
            <StableColumnTable {...tableProps} size="small" sx={{ '& th, & td': { px: 1.1, py: 1 } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}><TableSortLabel {...getLedgerSortProps('createdAt', 'desc')}>Thời gian</TableSortLabel></TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}><TableSortLabel {...getLedgerSortProps('type')}>Loại</TableSortLabel></TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}><TableSortLabel {...getLedgerSortProps('componentName')}>Linh kiện</TableSortLabel></TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}><TableSortLabel {...getLedgerSortProps('location')}>Lab</TableSortLabel></TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}><TableSortLabel {...getLedgerSortProps('quantityChange', 'desc')}>Số lượng</TableSortLabel></TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}><TableSortLabel {...getLedgerSortProps('createdByName')}>Người thực hiện</TableSortLabel></TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>Lý do / Phiếu</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={COLUMNS.length} align="center" sx={{ py: 5 }}><CircularProgress size={26} /></TableCell></TableRow>
                ) : visibleRows.map((row) => (
                  <TableRow key={row.transactionId} hover>
                    <TableCell sx={{ fontSize: 12.5 }}>{formatDateTime(row.createdAt)}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{TRANSACTION_TYPES[row.type] || row.type}</TableCell>
                    <TableCell sx={{ fontSize: 13, fontWeight: 600 }}>{row.componentName}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{row.roomCode || '—'}</TableCell>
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
            </StableColumnTable>
          </TableContainer>
          <TablePagination
            component="div"
            count={result?.totalCount || 0}
            page={Math.min(page - 1, Math.max(0, Math.ceil((result?.totalCount || 0) / PAGE_SIZE) - 1))}
            onPageChange={(_, nextPage) => setPage(nextPage + 1)}
            rowsPerPage={PAGE_SIZE}
            rowsPerPageOptions={[PAGE_SIZE]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </Paper>
      </>
    </PortalLayout>
  )
}
