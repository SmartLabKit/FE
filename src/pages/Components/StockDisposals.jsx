import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Add as AddIcon,
  DeleteOutlined as DeleteIcon,
  Download as DownloadIcon,
  PrintOutlined as PrintIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Pagination,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material'
import PortalLayout from '../../components/layout/PortalLayout'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { stockDisposalService } from '../../services/stockDisposalService'
import { formatDateTime, rowsOf } from './inventoryLabels'

const STATUS_MAP = {
  Pending: { label: 'Chờ duyệt', color: 'warning' },
  Completed: { label: 'Hoàn tất', color: 'success' },
  Rejected: { label: 'Từ chối', color: 'error' },
  Cancelled: { label: 'Đã hủy', color: 'default' },
}

const PAGE_SIZE = 10

function statusChip(status) {
  const info = STATUS_MAP[status] || { label: status, color: 'default' }
  return <Chip size="small" color={info.color} label={info.label} />
}

/**
 * Trang quản lý Phiếu xuất hủy / Thanh lý hàng hư hỏng, hết hạn sử dụng.
 * LabStaff / InventoryManager lập phiếu (Pending); InventoryManager / Admin duyệt để trừ tồn kho.
 */
export default function StockDisposals() {
  const { hasPermission } = useAuth()
  const canApprove = hasPermission?.('INVENTORY_AUDIT_APPROVE')

  const [disposals, setDisposals] = useState([])
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [rooms, setRooms] = useState([])
  const [roomFilter, setRoomFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortDir, setSortDir] = useState('desc')

  const [createOpen, setCreateOpen] = useState(false)
  const [createRoomId, setCreateRoomId] = useState('')
  const [createReason, setCreateReason] = useState('')
  const [createNote, setCreateNote] = useState('')
  const [cabinets, setCabinets] = useState([])
  const [components, setComponents] = useState([])
  const [roomItems, setRoomItems] = useState([])
  const [lines, setLines] = useState([])
  const [submitting, setSubmitting] = useState(false)

  const [detail, setDetail] = useState(null)
  const [reviewNote, setReviewNote] = useState('')
  const [reviewing, setReviewing] = useState(false)

  const loadDisposals = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await stockDisposalService.getDisposals({
        roomId: roomFilter || undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        page,
        size: PAGE_SIZE,
      })
      setDisposals(rowsOf(data))
      setTotalPages(Math.max(1, data?.totalPages || 1))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [roomFilter, statusFilter, search, page])

  useEffect(() => {
    loadDisposals()
  }, [loadDisposals])

  useEffect(() => {
    inventoryService.getLabRooms().then((data) => setRooms(rowsOf(data))).catch(() => {})
    const loadAllComponents = async () => {
      try {
        const first = await inventoryService.getComponents({ page: 1, size: 100 })
        const all = [...rowsOf(first)]
        const pages = first?.totalPages || 1
        for (let p = 2; p <= pages; p += 1) {
          const next = await inventoryService.getComponents({ page: p, size: 100 })
          all.push(...rowsOf(next))
        }
        setComponents(all)
      } catch {
        setComponents([])
      }
    }
    loadAllComponents()
  }, [])

  // Khi chọn phòng trong dialog lập phiếu, tải danh sách tủ của phòng đó
  useEffect(() => {
    if (!createOpen || !createRoomId) {
      setCabinets([])
      setRoomItems([])
      return
    }
    inventoryService.getCabinets({ roomId: createRoomId, size: 100 }).then((data) => setCabinets(rowsOf(data))).catch(() => {})
    setRoomItems([])
  }, [createOpen, createRoomId])

  const loadComponentItemsForLine = useCallback(async (roomId, componentId, cabinetId) => {
    if (!roomId || !componentId) return
    try {
      const first = await inventoryService.getComponentItems({
        roomId,
        componentId,
        cabinetId: cabinetId || undefined,
        page: 1,
        size: 100,
      })
      const collected = [...rowsOf(first)]
      const pages = first?.totalPages || 1
      for (let p = 2; p <= pages; p += 1) {
        const next = await inventoryService.getComponentItems({
          roomId,
          componentId,
          cabinetId: cabinetId || undefined,
          page: p,
          size: 100,
        })
        collected.push(...rowsOf(next))
      }
      const usable = collected.filter((i) => i.status === 'Available' || i.status === 'Damaged')
      setRoomItems((prev) => {
        const byId = new Map(prev.map((item) => [item.itemId, item]))
        usable.forEach((item) => byId.set(item.itemId, item))
        return Array.from(byId.values())
      })
    } catch {
      // ignore
    }
  }, [])

  const openCreateDialog = () => {
    setCreateRoomId(rooms[0]?.roomId || '')
    setCreateReason('')
    setCreateNote('')
    setLines([{ componentId: '', cabinetId: '', itemId: '', quantity: 1, note: '' }])
    setCreateOpen(true)
  }

  const updateLine = (index, patch) => {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  const handleCreateSubmit = async () => {
    setError('')
    setSubmitting(true)
    try {
      const payload = {
        roomId: createRoomId,
        reason: createReason.trim(),
        note: createNote.trim() || null,
        items: lines.map((l) => ({
          componentId: l.componentId,
          cabinetId: l.cabinetId,
          itemId: l.itemId || null,
          quantity: Number(l.quantity) || 1,
          note: l.note?.trim() || null,
        })),
      }
      await stockDisposalService.createDisposal(payload)
      setCreateOpen(false)
      setNotice('Đã lập phiếu xuất hủy và cập nhật tồn kho thành công.')
      loadDisposals()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const openDetail = async (id) => {
    setError('')
    try {
      const data = await stockDisposalService.getDisposal(id)
      setDetail(data)
      setReviewNote('')
    } catch (err) {
      setError(err.message)
    }
  }

  const handleApprove = async () => {
    if (!detail) return
    setReviewing(true)
    setError('')
    try {
      const updated = await stockDisposalService.approveDisposal(detail.disposalId, reviewNote)
      setDetail(updated)
      setNotice(`Đã duyệt phiếu xuất hủy ${updated.disposalCode}`)
      loadDisposals()
    } catch (err) {
      setError(err.message)
    } finally {
      setReviewing(false)
    }
  }

  const handleReject = async () => {
    if (!detail) return
    setReviewing(true)
    setError('')
    try {
      const updated = await stockDisposalService.rejectDisposal(detail.disposalId, reviewNote)
      setDetail(updated)
      setNotice(`Đã từ chối phiếu xuất hủy ${updated.disposalCode}`)
      loadDisposals()
    } catch (err) {
      setError(err.message)
    } finally {
      setReviewing(false)
    }
  }

  const handleCancelDisposal = async () => {
    if (!detail) return
    if (!reviewNote.trim()) {
      setError('Vui lòng nhập lý do hủy phiếu xuất hủy')
      return
    }
    setReviewing(true)
    setError('')
    try {
      const updated = await stockDisposalService.cancelDisposal(detail.disposalId, reviewNote)
      setDetail(updated)
      setNotice(`Đã hủy phiếu xuất hủy ${updated.disposalCode} và hoàn lại tồn kho`)
      loadDisposals()
    } catch (err) {
      setError(err.message)
    } finally {
      setReviewing(false)
    }
  }

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortDir(field === 'createdAt' ? 'desc' : 'asc')
    }
  }

  const displayedDisposals = useMemo(() => {
    const toVnYmd = (value) => {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date)
    }

    const filtered = disposals.filter((row) => {
      if (fromDate || toDate) {
        const ymd = toVnYmd(row.createdAt)
        if (fromDate && ymd < fromDate) return false
        if (toDate && ymd > toDate) return false
      }
      return true
    })

    return [...filtered].sort((a, b) => {
      let cmp = 0
      if (sortBy === 'disposalCode') {
        cmp = String(a.disposalCode || '').localeCompare(String(b.disposalCode || ''))
      } else if (sortBy === 'itemCount') {
        cmp = Number(a.itemCount || 0) - Number(b.itemCount || 0)
      } else {
        cmp = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [disposals, fromDate, toDate, sortBy, sortDir])

  const printDisposal = () => {
    const sheet = document.getElementById('disposal-print-sheet')
    if (!sheet || !detail) return
    const win = window.open('', '_blank', 'width=1000,height=800')
    if (!win) {
      window.print()
      return
    }
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((node) => node.outerHTML)
      .join('\n')
    win.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Biên bản xuất hủy ${detail.disposalCode}</title>
    ${styles}
    <style>
      @page { size: A4; margin: 12mm; }
      body { background: #fff !important; margin: 0; padding: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    </style>
  </head>
  <body>
    <div style="text-align:center;margin-bottom:16px;">
      <div style="font-weight:800;font-size:20px;">BIÊN BẢN XUẤT HỦY / THANH LÝ</div>
      <div style="font-size:14px;margin-top:4px;">Số: <strong>${detail.disposalCode}</strong></div>
    </div>
    ${sheet.outerHTML}
  </body>
</html>`)
    win.document.close()
    win.focus()
    window.setTimeout(() => win.print(), 300)
  }

  return (
    <PortalLayout headerTitle="Phiếu xuất hủy / Thanh lý" headerSubtitle="Lập biên bản và duyệt xuất hủy hàng hư hỏng hoặc hết hạn">
      <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
        {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} justifyContent="space-between" alignItems={{ md: 'center' }} sx={{ mb: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} flexWrap="wrap" useFlexGap>
            <TextField
              select
              size="small"
              label="Phòng lab"
              value={roomFilter}
              onChange={(e) => { setRoomFilter(e.target.value); setPage(1) }}
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="">Tất cả phòng</MenuItem>
              {rooms.map((r) => <MenuItem key={r.roomId} value={r.roomId}>{r.roomCode} - {r.roomName}</MenuItem>)}
            </TextField>
            <TextField
              select
              size="small"
              label="Trạng thái"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
              sx={{ minWidth: 145 }}
            >
              <MenuItem value="">Tất cả</MenuItem>
              <MenuItem value="Completed">Hoàn tất</MenuItem>
              <MenuItem value="Cancelled">Đã hủy</MenuItem>
              <MenuItem value="Pending">Chờ duyệt</MenuItem>
              <MenuItem value="Rejected">Từ chối</MenuItem>
            </TextField>
            <TextField
              type="date"
              size="small"
              label="Từ ngày"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 150 }}
            />
            <TextField
              type="date"
              size="small"
              label="Đến ngày"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 150 }}
            />
            <TextField
              size="small"
              placeholder="Tìm mã phiếu, lý do..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              sx={{ minWidth: 200 }}
            />
          </Stack>
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog} sx={{ bgcolor: '#0058be', textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}>
            Lập phiếu xuất hủy
          </Button>
        </Stack>

        <Card variant="outlined" sx={{ borderColor: '#d8dced', boxShadow: 'none' }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#f8fafc' }}>
                  <TableCell sx={{ fontWeight: 700 }}>
                    <TableSortLabel
                      active={sortBy === 'disposalCode'}
                      direction={sortBy === 'disposalCode' ? sortDir : 'asc'}
                      onClick={() => toggleSort('disposalCode')}
                    >
                      Mã phiếu
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Phòng lab</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Lý do</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">
                    <TableSortLabel
                      active={sortBy === 'itemCount'}
                      direction={sortBy === 'itemCount' ? sortDir : 'asc'}
                      onClick={() => toggleSort('itemCount')}
                    >
                      Số dòng
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Người lập</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>
                    <TableSortLabel
                      active={sortBy === 'createdAt'}
                      direction={sortBy === 'createdAt' ? sortDir : 'desc'}
                      onClick={() => toggleSort('createdAt')}
                    >
                      Ngày lập
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Trạng thái</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Thao tác</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4 }}><CircularProgress size={24} /></TableCell></TableRow>
                ) : displayedDisposals.length === 0 ? (
                  <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4, color: '#64748b' }}>Chưa có phiếu xuất hủy nào.</TableCell></TableRow>
                ) : displayedDisposals.map((row) => (
                  <TableRow key={row.disposalId} hover>
                    <TableCell sx={{ fontWeight: 600, color: '#0058be' }}>{row.disposalCode}</TableCell>
                    <TableCell>{row.roomCode}</TableCell>
                    <TableCell>{row.reason}</TableCell>
                    <TableCell align="right">{row.itemCount}</TableCell>
                    <TableCell>{row.createdByName}</TableCell>
                    <TableCell>{formatDateTime(row.createdAt)}</TableCell>
                    <TableCell>{statusChip(row.status)}</TableCell>
                    <TableCell align="right">
                      <IconButton size="small" onClick={() => openDetail(row.disposalId)} title="Xem chi tiết">
                        <ViewIcon fontSize="small" />
                      </IconButton>
                      <IconButton size="small" onClick={() => stockDisposalService.exportDisposal(row.disposalId, row.disposalCode)} title="Xuất Excel">
                        <DownloadIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {totalPages > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
              <Pagination count={totalPages} page={page} onChange={(_, v) => setPage(v)} color="primary" />
            </Box>
          )}
        </Card>
      </Box>

      {/* Dialog lập phiếu xuất hủy */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Lập phiếu xuất hủy / thanh lý</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField select label="Phòng lab" size="small" value={createRoomId} onChange={(e) => setCreateRoomId(e.target.value)} fullWidth>
              {rooms.map((r) => <MenuItem key={r.roomId} value={r.roomId}>{r.roomCode} - {r.roomName}</MenuItem>)}
            </TextField>

            <Typography sx={{ fontWeight: 700, fontSize: 14 }}>Danh sách hàng xuất hủy</Typography>
            {lines.map((line, idx) => {
              const comp = components.find((c) => c.componentId === line.componentId) || null
              const isConsumable = comp?.trackingType === 'CONSUMABLE'
              const matchingCabinets = comp?.trackingType
                ? cabinets.filter((cab) => !cab.trackingType || cab.trackingType === comp.trackingType)
                : cabinets
              const matchingItems = roomItems.filter((i) => i.componentId === line.componentId && (!line.cabinetId || i.cabinetId === line.cabinetId))
              const selectedItem = matchingItems.find((it) => it.itemId === line.itemId) || null

              return (
                <Stack key={idx} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems="center">
                  <Autocomplete
                    size="small"
                    options={components}
                    value={comp}
                    getOptionLabel={(option) => option ? `${option.componentName}${option.componentCode ? ` (${option.componentCode})` : ''}` : ''}
                    isOptionEqualToValue={(option, value) => option.componentId === value?.componentId}
                    onChange={(_, nextComp) => {
                      const nextCab = nextComp?.trackingType
                        ? cabinets.find((cab) => cab.trackingType === nextComp.trackingType)
                        : cabinets[0]
                      const nextCabId = nextCab?.cabinetId || ''
                      updateLine(idx, {
                        componentId: nextComp?.componentId || '',
                        cabinetId: nextCabId,
                        itemId: '',
                        quantity: 1,
                      })
                      if (nextComp && nextComp.trackingType !== 'CONSUMABLE') {
                        loadComponentItemsForLine(createRoomId, nextComp.componentId, nextCabId)
                      }
                    }}
                    noOptionsText="Không tìm thấy linh kiện"
                    renderInput={(params) => <TextField {...params} label="Linh kiện" placeholder="Gõ tên hoặc mã..." />}
                    sx={{ minWidth: 230, flex: 1 }}
                  />
                  <TextField
                    select
                    size="small"
                    label="Tủ"
                    value={line.cabinetId}
                    onChange={(e) => {
                      const nextCabId = e.target.value
                      updateLine(idx, { cabinetId: nextCabId, itemId: '' })
                      if (comp && comp.trackingType !== 'CONSUMABLE') {
                        loadComponentItemsForLine(createRoomId, line.componentId, nextCabId)
                      }
                    }}
                    sx={{ minWidth: 140 }}
                  >
                    {matchingCabinets.map((cab) => <MenuItem key={cab.cabinetId} value={cab.cabinetId}>{cab.cabinetCode}</MenuItem>)}
                  </TextField>
                  {isConsumable ? (
                    <TextField
                      type="number"
                      size="small"
                      label="Số lượng"
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                      sx={{ width: 100 }}
                      slotProps={{ htmlInput: { min: 1 } }}
                    />
                  ) : (
                    <Autocomplete
                      size="small"
                      options={matchingItems}
                      value={selectedItem}
                      getOptionLabel={(it) => (it ? `${it.itemCode}${it.serialNumber ? ` · ${it.serialNumber}` : ''} (${it.status})` : '')}
                      isOptionEqualToValue={(option, value) => option.itemId === value?.itemId}
                      onChange={(_, nextItem) => updateLine(idx, { itemId: nextItem?.itemId || '', quantity: 1 })}
                      noOptionsText="Không có mã phù hợp"
                      renderInput={(params) => <TextField {...params} label="Mã con" placeholder="Gõ mã con..." />}
                      sx={{ minWidth: 190 }}
                    />
                  )}
                  <IconButton color="error" disabled={lines.length === 1} onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Stack>
              )
            })}
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() => setLines((prev) => [...prev, { componentId: '', cabinetId: '', itemId: '', quantity: 1, note: '' }])}
              sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
            >
              Thêm dòng
            </Button>

            <TextField label="Lý do xuất hủy *" size="small" value={createReason} onChange={(e) => setCreateReason(e.target.value)} fullWidth />
            <TextField label="Ghi chú" size="small" value={createNote} onChange={(e) => setCreateNote(e.target.value)} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)} disabled={submitting}>Hủy</Button>
          <Button variant="contained" onClick={handleCreateSubmit} disabled={submitting || !createRoomId || !createReason.trim()} sx={{ bgcolor: '#0058be' }}>
            {submitting ? 'Đang lưu...' : 'Tạo phiếu'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog chi tiết & duyệt phiếu xuất hủy */}
      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>
          Chi tiết phiếu xuất hủy {detail?.disposalCode} {detail && statusChip(detail.status)}
        </DialogTitle>
        <DialogContent dividers>
          {detail && (
            <Stack spacing={2}>
              <Box id="disposal-print-sheet">
                <Stack spacing={1.5} sx={{ mb: 2 }}>
                  <Typography variant="body2">
                    <b>Phòng lab:</b> {detail.roomCode} - {detail.roomName} · <b>Người lập:</b> {detail.createdByName} ({formatDateTime(detail.createdAt)})
                  </Typography>
                  <Typography variant="body2"><b>Lý do:</b> {detail.reason}</Typography>
                  {detail.reviewedByName && (
                    <Typography variant="body2">
                      <b>Người duyệt:</b> {detail.reviewedByName} ({formatDateTime(detail.reviewedAt)}) · <b>Ghi chú duyệt:</b> {detail.reviewNote || '—'}
                    </Typography>
                  )}
                </Stack>
                <TableContainer>
                  <Table size="small" sx={{ border: '1px solid #cbd5e1', borderCollapse: 'collapse' }}>
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#f8fafc' }}>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #cbd5e1' }}>Linh kiện</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #cbd5e1' }}>Loại</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #cbd5e1' }}>Tủ</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #cbd5e1' }}>Mã con / Serial</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #cbd5e1' }} align="right">SL</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {detail.items.map((item) => (
                        <TableRow key={item.disposalItemId}>
                          <TableCell sx={{ border: '1px solid #cbd5e1' }}><b>{item.componentName}</b><br /><Box component="span" sx={{ fontSize: 12, color: '#0058be' }}>{item.componentCode}</Box></TableCell>
                          <TableCell sx={{ border: '1px solid #cbd5e1' }}><TrackingTypeBadge type={item.trackingType} /></TableCell>
                          <TableCell sx={{ border: '1px solid #cbd5e1' }}>{item.cabinetCode}</TableCell>
                          <TableCell sx={{ border: '1px solid #cbd5e1' }}>{item.itemCode ? `${item.itemCode}${item.serialNumber ? ` (${item.serialNumber})` : ''}` : '—'}</TableCell>
                          <TableCell sx={{ border: '1px solid #cbd5e1' }} align="right">{item.quantity}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
              {(detail.status === 'Pending' || detail.status === 'Completed') && canApprove && (
                <TextField
                  label={detail.status === 'Completed' ? 'Lý do hủy phiếu *' : 'Ghi chú duyệt / lý do từ chối'}
                  size="small"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  fullWidth
                />
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {detail && (
            <>
              <Button startIcon={<PrintIcon />} onClick={printDisposal} sx={{ textTransform: 'none', fontWeight: 600 }}>
                In / Xuất PDF
              </Button>
              <Button startIcon={<DownloadIcon />} onClick={() => stockDisposalService.exportDisposal(detail.disposalId, detail.disposalCode)} sx={{ textTransform: 'none', fontWeight: 600 }}>
                Xuất Excel
              </Button>
            </>
          )}
          <Box sx={{ flex: 1 }} />
          {detail?.status === 'Completed' && canApprove && (
            <Button color="error" variant="outlined" onClick={handleCancelDisposal} disabled={reviewing}>
              Hủy phiếu
            </Button>
          )}
          {detail?.status === 'Pending' && canApprove && (
            <>
              <Button color="error" onClick={handleReject} disabled={reviewing}>Từ chối</Button>
              <Button variant="contained" color="success" onClick={handleApprove} disabled={reviewing}>Duyệt xuất hủy</Button>
            </>
          )}
          <Button onClick={() => setDetail(null)}>Đóng</Button>
        </DialogActions>
      </Dialog>
    </PortalLayout>
  )
}
