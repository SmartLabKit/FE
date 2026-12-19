import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { exportDisposalDocumentPdf } from '../../utils/officialDocumentPdf'
import {
  Add as AddIcon,
  DeleteOutlined as DeleteIcon,
  Download as DownloadIcon,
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
import SummaryStatCards from '../../components/common/SummaryStatCards'
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { issueReportService } from '../../services/issueReportService'
import { stockDisposalService } from '../../services/stockDisposalService'
import { formatDateTime, rowsOf } from './inventoryLabels'

const STATUS_MAP = {
  Pending: { label: 'Chờ duyệt', color: 'warning' },
  Completed: { label: 'Hoàn tất', color: 'success' },
  Rejected: { label: 'Từ chối', color: 'error' },
  Cancelled: { label: 'Đã hủy', color: 'default' },
}

const PAGE_SIZE = 10
const ISSUE_PAGE_SIZE = 5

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
  const location = useLocation()
  const navigate = useNavigate()
  const canApprove = hasPermission?.('INVENTORY_AUDIT_APPROVE')
  const consumedIssueRef = useRef(false)
  const [openDamagedIssues, setOpenDamagedIssues] = useState([])
  const [issueRoomFilter, setIssueRoomFilter] = useState('')
  const [issueTypeFilter, setIssueTypeFilter] = useState('')
  const [issueCategoryFilter, setIssueCategoryFilter] = useState('')
  const [issuePage, setIssuePage] = useState(1)

  const [disposals, setDisposals] = useState([])
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)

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
  const [allCabinets, setAllCabinets] = useState([])
  const [components, setComponents] = useState([])
  const [roomItems, setRoomItems] = useState([])
  const [loadedCompIds, setLoadedCompIds] = useState({})
  const [quickSearchInput, setQuickSearchInput] = useState('')
  const [quickSearchOptions, setQuickSearchOptions] = useState([])
  const [quickSearchLoading, setQuickSearchLoading] = useState(false)
  const [lines, setLines] = useState([])
  const [submitting, setSubmitting] = useState(false)

  const [detail, setDetail] = useState(null)
  const [reviewNote, setReviewNote] = useState('')
  const [detailError, setDetailError] = useState('')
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

  const loadPendingDamagedIssues = useCallback(async () => {
    try {
      const [issueData, damagedItemsData, lostItemsData] = await Promise.all([
        issueReportService.getIssueReports({ page: 1, size: 100 }),
        inventoryService.getComponentItems({ status: 'Damaged', page: 1, size: 500 }).catch(() => null),
        inventoryService.getComponentItems({ status: 'Lost', page: 1, size: 500 }).catch(() => null),
      ])
      const damagedIds = damagedItemsData
        ? new Set(rowsOf(damagedItemsData).map((it) => it.itemId))
        : new Set()
      const lostIds = lostItemsData
        ? new Set(rowsOf(lostItemsData).map((it) => it.itemId))
        : new Set()
      const pending = rowsOf(issueData).filter((r) => {
        const isValidStatus = r.status === 'Open' || r.status === 'Confirmed'
        if (!isValidStatus) return false
        if (r.issueType === 'Damaged' || r.issueType === 'Burnt') {
          return damagedItemsData && r.componentItemId ? damagedIds.has(r.componentItemId) : true
        }
        if (r.issueType === 'Lost') {
          return lostItemsData && r.componentItemId ? lostIds.has(r.componentItemId) : true
        }
        return false
      })
      setOpenDamagedIssues(pending)
    } catch {
      setOpenDamagedIssues([])
    }
  }, [])

  useEffect(() => {
    inventoryService.getLabRooms().then((data) => setRooms(rowsOf(data))).catch(() => {})
    loadPendingDamagedIssues()
    const loadAllComponents = async () => {
      try {
        const all = await inventoryService.getComponents()
        setComponents(rowsOf(all))
      } catch {
        setComponents([])
      }
    }
    loadAllComponents()
  }, [loadPendingDamagedIssues])

  // Khi mở dialog lập phiếu, tải danh sách tất cả tủ để map nhanh mã con -> phòng lab
  useEffect(() => {
    if (!createOpen) {
      setQuickSearchInput('')
      setQuickSearchOptions([])
      return
    }
    inventoryService.getCabinets({ size: 200 }).then((data) => setAllCabinets(rowsOf(data))).catch(() => {})
  }, [createOpen])

  // Tìm nhanh mã con / serial trên toàn bộ phòng lab
  useEffect(() => {
    const q = quickSearchInput.trim()
    if (!createOpen || q.length < 2) {
      setQuickSearchOptions([])
      setQuickSearchLoading(false)
      return undefined
    }
    let active = true
    setQuickSearchLoading(true)
    const timer = window.setTimeout(async () => {
      try {
        const res = await inventoryService.getComponentItems({ search: q, page: 1, size: 20 })
        if (!active) return
        const usable = rowsOf(res).filter(
          (i) => i.status === 'Available' || i.status === 'Damaged' || i.status === 'Lost',
        )
        setQuickSearchOptions(usable)
      } catch {
        if (active) setQuickSearchOptions([])
      } finally {
        if (active) setQuickSearchLoading(false)
      }
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [createOpen, quickSearchInput])

  const handleQuickPickItem = (picked) => {
    if (!picked) return
    const cab = allCabinets.find((c) => c.cabinetId === picked.cabinetId)
    const matchedRoomId =
      cab?.roomId
      || rooms.find((r) => picked.cabinetCode && picked.cabinetCode.startsWith(`${r.roomCode}-`))?.roomId
      || createRoomId

    if (matchedRoomId && matchedRoomId !== createRoomId) {
      setCreateRoomId(matchedRoomId)
    }
    setRoomItems((prev) => {
      const byId = new Map(prev.map((item) => [item.itemId, item]))
      byId.set(picked.itemId, picked)
      return Array.from(byId.values())
    })
    setLines((prev) => {
      const newLine = {
        componentId: picked.componentId || '',
        cabinetId: picked.cabinetId || '',
        itemId: picked.itemId || '',
        quantity: 1,
        note: '',
      }
      if (prev.some((l) => l.itemId && l.itemId === picked.itemId)) return prev
      const emptyIdx = prev.findIndex((l) => !l.componentId && !l.itemId)
      if (emptyIdx >= 0) {
        return prev.map((l, i) => (i === emptyIdx ? newLine : l))
      }
      return [...prev, newLine]
    })
    setQuickSearchInput('')
    setQuickSearchOptions([])
  }

  // Khi chọn phòng trong dialog lập phiếu, tải danh sách tủ của phòng đó
  useEffect(() => {
    if (!createOpen || !createRoomId) {
      setCabinets([])
      setRoomItems([])
      setLoadedCompIds({})
      return
    }
    setLoadedCompIds({})
    inventoryService.getCabinets({ roomId: createRoomId, size: 100 }).then((data) => setCabinets(rowsOf(data))).catch(() => {})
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
      const pages = first?.totalPages || Math.max(1, Math.ceil((first?.totalCount ?? collected.length) / 100))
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
      const usable = collected
        .filter((i) => i.status === 'Available' || i.status === 'Damaged' || i.status === 'Lost')
        .sort((a, b) => {
          const score = (s) => (s === 'Damaged' ? 2 : s === 'Lost' ? 1 : 0)
          return score(b.status) - score(a.status)
        })
      setRoomItems((prev) => {
        const byId = new Map(prev.map((item) => [item.itemId, item]))
        usable.forEach((item) => byId.set(item.itemId, item))
        return Array.from(byId.values())
      })
      if (!cabinetId) {
        setLoadedCompIds((prev) => ({ ...prev, [componentId]: true }))
        setLines((prev) => prev.map((line) => {
          if (line.componentId !== componentId) return line
          if (usable.length === 0) return { ...line, cabinetId: '', itemId: '' }
          const hasCurrent = line.cabinetId && usable.some((u) => u.cabinetId === line.cabinetId)
          return hasCurrent ? line : { ...line, cabinetId: usable[0].cabinetId || '', itemId: '' }
        }))
      }
    } catch {
      // ignore
    }
  }, [])

  const openCreateFromIssue = useCallback(async (rawIssue) => {
    if (!rawIssue) return
    let issue = rawIssue
    if ((!issue.cabinetId || !issue.componentId) && issue.issueReportId) {
      try {
        const detailData = await issueReportService.getIssueReport(issue.issueReportId)
        issue = {
          ...issue,
          roomId: issue.roomId || detailData?.item?.roomId || '',
          componentId: issue.componentId || detailData?.item?.componentId || detailData?.componentId || '',
          cabinetId: issue.cabinetId || detailData?.item?.cabinetId || '',
          itemId: issue.itemId || issue.componentItemId || detailData?.componentItemId || detailData?.item?.itemId || '',
          itemCode: issue.itemCode || detailData?.itemCode || detailData?.item?.itemCode || '',
          serialNumber: issue.serialNumber || detailData?.item?.serialNumber || '',
          status: detailData?.item?.status || 'Damaged',
        }
      } catch {
        // fallback to rawIssue
      }
    }

    const typeLabel = issue.issueType === 'Lost' ? 'Mất' : 'Hư hỏng'
    const targetRoomId = issue.roomId || rooms[0]?.roomId || ''
    const targetCompId = issue.componentId || ''
    const targetCabId = issue.cabinetId || ''
    const itemId = issue.itemId || issue.componentItemId || ''

    setCreateRoomId(targetRoomId)
    setCreateReason(
      issue.issueType === 'Lost'
        ? `Xuất mất mát tài sản: ${issue.description || ''}`.trim()
        : `Xuất hủy theo sự cố (${typeLabel}): ${issue.description || ''}`.trim(),
    )
    setCreateNote('')
    setLines([{
      componentId: targetCompId,
      cabinetId: targetCabId,
      itemId,
      quantity: 1,
      note: '',
    }])
    if (itemId && issue.itemCode) {
      setRoomItems([{
        itemId,
        itemCode: issue.itemCode,
        serialNumber: issue.serialNumber || '',
        componentId: targetCompId,
        cabinetId: targetCabId,
        status: issue.status || 'Damaged',
      }])
    } else {
      setRoomItems([])
    }
    setCreateOpen(true)
    if (targetRoomId && targetCompId) {
      loadComponentItemsForLine(targetRoomId, targetCompId, targetCabId)
    }
  }, [rooms, loadComponentItemsForLine])

  useEffect(() => {
    const fromIssue = location.state?.fromIssue
    const fromAudit = location.state?.fromAuditDiscrepancy
    if (consumedIssueRef.current || rooms.length === 0) return

    if (fromIssue) {
      consumedIssueRef.current = true
      openCreateFromIssue(fromIssue)
      navigate(location.pathname, { replace: true, state: null })
      return
    }

    if (fromAudit) {
      consumedIssueRef.current = true
      const targetRoomId = fromAudit.roomId || rooms[0]?.roomId || ''
      const missing = Array.isArray(fromAudit.missingItems) ? fromAudit.missingItems : []
      setCreateRoomId(targetRoomId)
      setCreateReason(`Xuất thiếu hụt kiểm kê (${fromAudit.roomCode || 'Lab'})`)
      setCreateNote('')
      if (missing.length > 0) {
        setLines(missing.map((m) => ({
          componentId: m.componentId || '',
          cabinetId: m.cabinetId || '',
          itemId: m.itemId || '',
          quantity: 1,
          note: 'Thiếu hụt kiểm kê',
        })))
        setRoomItems(missing.map((m) => ({
          itemId: m.itemId,
          itemCode: m.itemCode || '',
          serialNumber: m.serialNumber || '',
          componentId: m.componentId || '',
          cabinetId: m.cabinetId || '',
          status: 'Lost',
        })))
        const uniquePairs = new Set()
        missing.forEach((m) => {
          const key = `${m.componentId}|${m.cabinetId || ''}`
          if (m.componentId && !uniquePairs.has(key)) {
            uniquePairs.add(key)
            loadComponentItemsForLine(targetRoomId, m.componentId, m.cabinetId || '')
          }
        })
      } else {
        setLines([{ componentId: '', cabinetId: '', itemId: '', quantity: 1, note: '' }])
        setRoomItems([])
      }
      setCreateOpen(true)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.state, location.pathname, navigate, rooms, openCreateFromIssue, loadComponentItemsForLine])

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
      loadPendingDamagedIssues()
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
      setDetailError('')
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
      setDetailError('Vui lòng nhập lý do hủy phiếu xuất hủy')
      return
    }
    setReviewing(true)
    setDetailError('')
    try {
      const updated = await stockDisposalService.cancelDisposal(detail.disposalId, reviewNote)
      setDetail(updated)
      setNotice(`Đã hủy phiếu xuất hủy ${updated.disposalCode} và hoàn lại tồn kho`)
      loadDisposals()
      loadPendingDamagedIssues()
    } catch (err) {
      setDetailError(err.message || 'Không thể hủy phiếu xuất hủy')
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

  const printDisposal = async () => {
    if (!detail || pdfBusy) return
    setPdfBusy(true)
    setError('')
    try {
      await exportDisposalDocumentPdf(detail)
    } catch (e) {
      setError(e?.message || 'Không thể xuất file PDF.')
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <PortalLayout headerTitle="Phiếu xuất hủy / Thanh lý" headerSubtitle="Lập biên bản và duyệt xuất hủy hàng hư hỏng hoặc hết hạn">
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
        {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

        <SummaryStatCards
          items={[
            { label: 'Tổng phiếu xuất hủy', value: displayedDisposals.length.toLocaleString('vi-VN') },
            {
              label: 'Hoàn tất',
              value: displayedDisposals.filter((d) => d.status === 'Completed').length.toLocaleString('vi-VN'),
              color: '#1F5E40',
            },
            {
              label: 'Đã hủy',
              value: displayedDisposals.filter((d) => d.status === 'Cancelled').length.toLocaleString('vi-VN'),
              color: '#64748B',
            },
            {
              label: 'Tổng dòng hàng hủy',
              value: displayedDisposals
                .filter((d) => d.status === 'Completed')
                .reduce((sum, d) => sum + Number(d.itemCount || 0), 0)
                .toLocaleString('vi-VN'),
              color: '#245B8E',
            },
          ]}
        />

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} flexWrap="wrap" useFlexGap justifyContent="space-between" alignItems={{ md: 'center' }} sx={{ mb: 2, width: '100%' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} flexWrap="wrap" useFlexGap sx={{ flex: 1, minWidth: 0 }}>
            <TextField
              select
              size="small"
              label="Phòng lab"
              value={roomFilter}
              onChange={(e) => { setRoomFilter(e.target.value); setPage(1) }}
              slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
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
              slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
              sx={{ minWidth: 145 }}
            >
              <MenuItem value="">Tất cả</MenuItem>
              <MenuItem value="Completed">Hoàn tất</MenuItem>
              <MenuItem value="Cancelled">Đã hủy</MenuItem>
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
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog} sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0, ml: { md: 'auto' }, bgcolor: '#16a34a', '&:hover': { bgcolor: '#15803d' } }}>
            Lập phiếu xuất hủy
          </Button>
        </Stack>

        <Card variant="outlined" sx={{ borderColor: 'divider', boxShadow: 'none' }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ fontWeight: 700, color: 'text.secondary', width: 44 }}>#</TableCell>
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
                  <TableSkeletonRows columns={9} rows={6} withIconColumn={1} />
                ) : displayedDisposals.length === 0 ? (
                  <TableRow><TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>Chưa có phiếu xuất hủy nào.</TableCell></TableRow>
                ) : displayedDisposals.map((row, rowIndex) => {
                  const iconColor = row.status === 'Completed' ? '#16a34a' : row.status === 'Rejected' ? '#b91c1c' : '#d97706'
                  return (
                    <TableRow key={row.disposalId} hover onClick={() => openDetail(row.disposalId)} sx={{ cursor: 'pointer' }}>
                      <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{(page - 1) * PAGE_SIZE + rowIndex + 1}</TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                          <Box
                            sx={{
                              width: 30,
                              height: 30,
                              borderRadius: 1.5,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              bgcolor: `${iconColor}18`,
                              color: iconColor,
                              flexShrink: 0,
                            }}
                          >
                            <DeleteIcon sx={{ fontSize: 16 }} />
                          </Box>
                          <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                            {row.disposalCode}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>{row.roomCode}</TableCell>
                      <TableCell>{row.reason}</TableCell>
                      <TableCell align="right">
                        <Chip size="small" color="info" label={`${row.itemCount} dòng`} sx={{ fontSize: 11 }} />
                      </TableCell>
                      <TableCell>{row.createdByName}</TableCell>
                      <TableCell>{formatDateTime(row.createdAt)}</TableCell>
                      <TableCell>{statusChip(row.status)}</TableCell>
                      <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                      <IconButton size="small" onClick={() => openDetail(row.disposalId)} title="Xem chi tiết">
                        <ViewIcon fontSize="small" />
                      </IconButton>
                      <IconButton size="small" onClick={() => stockDisposalService.exportDisposal(row.disposalId, row.disposalCode)} title="Xuất Excel">
                        <DownloadIcon fontSize="small" />
                      </IconButton>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>
          {totalPages > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
              <Pagination count={totalPages} page={page} onChange={(_, v) => setPage(v)} color="primary" />
            </Box>
          )}
        </Card>

        {openDamagedIssues.length > 0 && (() => {
          const categoryByCompId = new Map(components.map((c) => [c.componentId, c.categoryName || '']))
          const issueCategoryOptions = Array.from(new Set(
            openDamagedIssues.map((i) => categoryByCompId.get(i.componentId)).filter(Boolean),
          )).sort((a, b) => a.localeCompare(b, 'vi'))
          const issueLabOptions = Array.from(new Set(
            openDamagedIssues.map((i) => i.roomCode).filter(Boolean),
          )).sort((a, b) => a.localeCompare(b, 'vi'))

          const filteredIssues = openDamagedIssues.filter((issue) => {
            if (issueRoomFilter && issue.roomCode !== issueRoomFilter) return false
            if (issueTypeFilter) {
              const normalizedType = issue.issueType === 'Burnt' ? 'Damaged' : issue.issueType
              if (normalizedType !== issueTypeFilter) return false
            }
            if (issueCategoryFilter && categoryByCompId.get(issue.componentId) !== issueCategoryFilter) return false
            return true
          })
          const issueTotalPages = Math.max(1, Math.ceil(filteredIssues.length / ISSUE_PAGE_SIZE))
          const safeIssuePage = Math.min(issuePage, issueTotalPages)
          const pagedIssues = filteredIssues.slice((safeIssuePage - 1) * ISSUE_PAGE_SIZE, safeIssuePage * ISSUE_PAGE_SIZE)

          return (
            <Card variant="outlined" sx={{ mt: 2.5, borderColor: '#f59e0b', bgcolor: 'action.hover' }}>
              <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap', borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="subtitle2" fontWeight={700} color="warning.main">
                  Sự cố hư hỏng / mất chờ lập phiếu xuất kho ({filteredIssues.length}/{openDamagedIssues.length})
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
                  <TextField
                    select
                    size="small"
                    label="Phòng lab"
                    value={issueRoomFilter}
                    onChange={(e) => { setIssueRoomFilter(e.target.value); setIssuePage(1) }}
                    slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                    sx={{ minWidth: 130 }}
                  >
                    <MenuItem value="">Tất cả lab</MenuItem>
                    {issueLabOptions.map((rc) => <MenuItem key={rc} value={rc}>{rc}</MenuItem>)}
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Loại"
                    value={issueTypeFilter}
                    onChange={(e) => { setIssueTypeFilter(e.target.value); setIssuePage(1) }}
                    slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                    sx={{ minWidth: 130 }}
                  >
                    <MenuItem value="">Tất cả loại</MenuItem>
                    <MenuItem value="Damaged">Hư hỏng</MenuItem>
                    <MenuItem value="Lost">Mất</MenuItem>
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Danh mục"
                    value={issueCategoryFilter}
                    onChange={(e) => { setIssueCategoryFilter(e.target.value); setIssuePage(1) }}
                    slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                    sx={{ minWidth: 170 }}
                  >
                    <MenuItem value="">Tất cả danh mục</MenuItem>
                    {issueCategoryOptions.map((cat) => <MenuItem key={cat} value={cat}>{cat}</MenuItem>)}
                  </TextField>
                  <Button size="small" onClick={() => navigate('/issue-reports')} sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Xem tất cả sự cố
                  </Button>
                </Stack>
              </Box>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Mã con</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Linh kiện</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Người lập</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Lab</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Loại</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Mô tả</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">Thao tác</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pagedIssues.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                          Không có sự cố phù hợp với bộ lọc.
                        </TableCell>
                      </TableRow>
                    ) : pagedIssues.map((issue) => (
                      <TableRow key={issue.issueReportId} hover>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{issue.itemCode || '—'}</TableCell>
                        <TableCell>{issue.componentName || '—'}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{issue.reportedBy?.fullName || '—'}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{issue.roomCode || '—'}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Chip
                            size="small"
                            color={issue.issueType === 'Lost' ? 'error' : 'warning'}
                            label={issue.issueType === 'Lost' ? 'Mất' : 'Hư hỏng'}
                          />
                        </TableCell>
                        <TableCell sx={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {issue.description || '—'}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Button
                            size="small"
                            variant="outlined"
                            color={issue.issueType === 'Lost' ? 'error' : 'warning'}
                            onClick={() => openCreateFromIssue(issue)}
                            sx={{ textTransform: 'none', fontWeight: 700 }}
                          >
                            Lập phiếu xuất kho
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {issueTotalPages > 1 && (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                  <Pagination count={issueTotalPages} page={safeIssuePage} onChange={(_, v) => setIssuePage(v)} color="primary" size="small" />
                </Box>
              )}
            </Card>
          )
        })()}
      </Box>

      {/* Dialog lập phiếu xuất hủy */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Lập phiếu xuất hủy / thanh lý</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
              <TextField
                select
                label="Phòng lab"
                size="small"
                value={createRoomId}
                onChange={(e) => { setCreateRoomId(e.target.value); setRoomItems([]) }}
                sx={{ minWidth: { xs: '100%', sm: 210 }, maxWidth: { sm: 240 } }}
              >
                {rooms.map((r) => <MenuItem key={r.roomId} value={r.roomId}>{r.roomCode} - {r.roomName}</MenuItem>)}
              </TextField>
              <Autocomplete
                size="small"
                sx={{ flex: 1, minWidth: 0 }}
                options={quickSearchOptions}
                loading={quickSearchLoading}
                inputValue={quickSearchInput}
                onInputChange={(_, val, reason) => {
                  if (reason !== 'reset') setQuickSearchInput(val)
                }}
                value={null}
                onChange={(_, picked) => handleQuickPickItem(picked)}
                filterOptions={(x) => x}
                getOptionLabel={(it) =>
                  it ? `${it.itemCode}${it.serialNumber ? ` · ${it.serialNumber}` : ''} — ${it.componentName} (${it.cabinetCode || '—'} · ${it.status})` : ''
                }
                noOptionsText={quickSearchInput.trim().length < 2 ? 'Gõ ít nhất 2 ký tự mã con hoặc serial...' : 'Không tìm thấy linh kiện phù hợp'}
                loadingText="Đang tìm trên tất cả phòng lab..."
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Tìm nhanh theo mã con / serial (mọi phòng lab)"
                    placeholder="VD: LK-0010-0046 hoặc số sê-ri..."
                  />
                )}
              />
            </Stack>

            <Typography sx={{ fontWeight: 700, fontSize: 14 }}>Danh sách hàng xuất hủy</Typography>
            {lines.map((line, idx) => {
              const comp = components.find((c) => c.componentId === line.componentId) || null
              const isConsumable = comp?.trackingType === 'CONSUMABLE'
              const hasCabinetStock = (cab, trackingType) => {
                if (trackingType === 'CONSUMABLE') return Number(cab.consumableQuantity || 0) > 0
                if (trackingType === 'REUSABLE' || trackingType === 'HIGH_VALUE') return Number(cab.unitCount || 0) > 0
                return Number(cab.consumableQuantity || 0) > 0 || Number(cab.unitCount || 0) > 0
              }
              const compRoomItems = roomItems.filter((i) => i.componentId === line.componentId)
              const compCabinetIds = new Set(compRoomItems.map((i) => i.cabinetId).filter(Boolean))
              const compItemsLoaded = Boolean(line.componentId && loadedCompIds[line.componentId])
              const matchingCabinets = cabinets.filter((cab) => {
                if (cab.cabinetId === line.cabinetId) return true
                const typeMatch = !comp?.trackingType || !cab.trackingType || cab.trackingType === comp.trackingType
                if (!typeMatch) return false
                if (!isConsumable && comp) {
                  if (compItemsLoaded || compCabinetIds.size > 0) {
                    return compCabinetIds.has(cab.cabinetId)
                  }
                  return false
                }
                return hasCabinetStock(cab, comp?.trackingType)
              })
              const matchingItems = compRoomItems.filter((i) => !line.cabinetId || i.cabinetId === line.cabinetId)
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
                      const nextType = nextComp?.trackingType
                      const nextCab = nextType === 'CONSUMABLE'
                        ? cabinets.find((cab) => (!cab.trackingType || cab.trackingType === nextType) && hasCabinetStock(cab, nextType))
                        : null
                      const nextCabId = nextCab?.cabinetId || ''
                      updateLine(idx, {
                        componentId: nextComp?.componentId || '',
                        cabinetId: nextCabId,
                        itemId: '',
                        quantity: 1,
                      })
                      if (nextComp && nextComp.trackingType !== 'CONSUMABLE') {
                        loadComponentItemsForLine(createRoomId, nextComp.componentId)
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
                    {matchingCabinets.length === 0 ? (
                      <MenuItem value="" disabled>Không có tủ còn hàng</MenuItem>
                    ) : (
                      matchingCabinets.map((cab) => <MenuItem key={cab.cabinetId} value={cab.cabinetId}>{cab.cabinetCode}</MenuItem>)
                    )}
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

            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {[
                'Xuất hủy hàng hỏng / thanh lý',
                'Xuất mất mát tài sản',
                'Xuất thiếu hụt kiểm kê',
              ].map((preset) => (
                <Chip
                  key={preset}
                  size="small"
                  label={preset}
                  variant={createReason === preset ? 'filled' : 'outlined'}
                  color={createReason === preset ? 'primary' : 'default'}
                  onClick={() => setCreateReason(preset)}
                  sx={{ cursor: 'pointer' }}
                />
              ))}
            </Stack>
            <TextField label="Lý do xuất hủy / xuất giảm kho *" size="small" value={createReason} onChange={(e) => setCreateReason(e.target.value)} fullWidth />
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
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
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
                  onChange={(e) => {
                    setReviewNote(e.target.value)
                    if (detailError) setDetailError('')
                  }}
                  error={Boolean(detailError && detail.status === 'Completed' && !reviewNote.trim())}
                  helperText={
                    detailError && detail.status === 'Completed' && !reviewNote.trim()
                      ? detailError
                      : ''
                  }
                  fullWidth
                />
              )}
              {detailError && (reviewNote.trim() || detail.status !== 'Completed') && (
                <Alert severity="error" onClose={() => setDetailError('')}>{detailError}</Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {detail && (
            <>
              <Button startIcon={<DownloadIcon />} onClick={printDisposal} disabled={pdfBusy} sx={{ textTransform: 'none', fontWeight: 600 }}>
                {pdfBusy ? 'Đang xuất PDF...' : 'Xuất PDF'}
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
