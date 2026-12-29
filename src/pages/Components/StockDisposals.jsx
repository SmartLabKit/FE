import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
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
  Paper,
  Stack,
  Table,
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
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import { useAuth } from '../../context/AuthContext'
import DotStatus from '../../components/common/DotStatus'
import OriginDialog from '../../components/common/OriginDialog'
import { inventoryService } from '../../services/inventoryService'
import { issueReportService } from '../../services/issueReportService'
import { PENDING_DISPOSAL_ISSUE, stockDisposalService } from '../../services/stockDisposalService'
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
  return <DotStatus color={info.color} label={info.label} />
}

/**
 * Trang quản lý Phiếu xuất hủy / Thanh lý hàng hư hỏng, hết hạn sử dụng.
 * LabStaff / InventoryManager lập phiếu (Pending); InventoryManager / Admin duyệt để trừ tồn kho.
 */
export default function StockDisposals() {
  const { hasPermission } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const linkedDisposalId = searchParams.get('open')
  const canApprove = hasPermission?.('INVENTORY_AUDIT_APPROVE')
  const consumedIssueRef = useRef(false)
  const [openDamagedIssues, setOpenDamagedIssues] = useState([])
  const [pendingIssuesLoading, setPendingIssuesLoading] = useState(true)
  const [pendingIssuesError, setPendingIssuesError] = useState('')

  const [disposals, setDisposals] = useState([])
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)

  const [rooms, setRooms] = useState([])
  const [lostWaitDays, setLostWaitDays] = useState(7)
  const [roomFilter, setRoomFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState(() => {
    const status = searchParams.get('status')
    return status === PENDING_DISPOSAL_ISSUE || status === 'Pending' ? status : ''
  })
  const [search, setSearch] = useState(() => searchParams.get('search') || '')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortDir, setSortDir] = useState('desc')

  const [createOpen, setCreateOpen] = useState(false)
  const [createRoomId, setCreateRoomId] = useState('')
  const [createCategoryFilter, setCreateCategoryFilter] = useState('')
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
    if (statusFilter === PENDING_DISPOSAL_ISSUE) {
      setDisposals([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await stockDisposalService.getDisposals({
        roomId: roomFilter || undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        page: 1,
        size: 200,
      })
      setDisposals(rowsOf(data))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [roomFilter, statusFilter, search])

  useEffect(() => {
    loadDisposals()
  }, [loadDisposals])

  const loadPendingDamagedIssues = useCallback(async () => {
    setPendingIssuesLoading(true)
    setPendingIssuesError('')
    try {
      setOpenDamagedIssues(await stockDisposalService.getPendingIssues())
    } catch {
      setOpenDamagedIssues([])
      setPendingIssuesError('Không thể tải danh sách linh kiện chờ lập phiếu xuất hủy.')
    } finally {
      setPendingIssuesLoading(false)
    }
  }, [])

  useEffect(() => {
    inventoryService.getLabRooms().then((data) => setRooms(rowsOf(data))).catch(() => {})
    stockDisposalService.getLostWaitDays().then(setLostWaitDays).catch(() => {})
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
    setCreateCategoryFilter('')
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

  const openDetail = useCallback(async (id) => {
    setError('')
    try {
      const data = await stockDisposalService.getDisposal(id)
      setDetail(data)
      setReviewNote('')
      setDetailError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    if (!linkedDisposalId) return undefined
    const timer = window.setTimeout(() => openDetail(linkedDisposalId), 0)
    return () => window.clearTimeout(timer)
  }, [linkedDisposalId, openDetail])

  const closeDetail = () => {
    setDetail(null)
    if (linkedDisposalId) {
      const params = new URLSearchParams(searchParams)
      params.delete('open')
      setSearchParams(params, { replace: true })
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

  const filteredPendingIssues = useMemo(() => {
    const selectedRoomCode = rooms.find((r) => r.roomId === roomFilter)?.roomCode || ''
    const q = search.trim().toLowerCase()
    const toVnYmd = (value) => {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date)
    }
    return openDamagedIssues.filter((issue) => {
      if (selectedRoomCode && issue.roomCode !== selectedRoomCode) return false
      if (q) {
        const hay = `${issue.itemCode || ''} ${issue.componentName || ''} ${issue.description || ''} ${issue.reportedBy?.fullName || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (fromDate || toDate) {
        const ymd = toVnYmd(issue.reportedAt || issue.createdAt)
        if (fromDate && ymd < fromDate) return false
        if (toDate && ymd > toDate) return false
      }
      return true
    })
  }, [openDamagedIssues, rooms, roomFilter, search, fromDate, toDate])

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
        cmp = Number(a.totalQuantity ?? a.itemCount ?? 0) - Number(b.totalQuantity ?? b.itemCount ?? 0)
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

  const pendingIssueCount = pendingIssuesLoading ? '…' : pendingIssuesError ? '—' : openDamagedIssues.length.toLocaleString('vi-VN')

  const combinedEntries = useMemo(() => {
    const showPending = statusFilter === PENDING_DISPOSAL_ISSUE || statusFilter === ''
    const showDisposals = statusFilter !== PENDING_DISPOSAL_ISSUE
    return [
      ...(showPending ? filteredPendingIssues.map((issue) => ({ kind: 'pending', data: issue })) : []),
      ...(showDisposals ? displayedDisposals.map((row) => ({ kind: 'disposal', data: row })) : []),
    ].sort((a, b) => {
      const codeOf = (e) => (e.kind === 'pending' ? e.data.itemCode || '' : e.data.disposalCode || '')
      const qtyOf = (e) => (e.kind === 'pending' ? 1 : Number(e.data.totalQuantity ?? e.data.itemCount ?? 0))
      const valOf = (e) => {
        const raw = e.kind === 'pending' ? e.data.purchasePrice : e.data.totalValue
        return raw != null ? Number(raw) : null
      }
      const timeOf = (e) => new Date((e.kind === 'pending' ? (e.data.reportedAt || e.data.createdAt) : e.data.createdAt) || 0).getTime()
      let cmp = 0
      if (sortBy === 'disposalCode') cmp = String(codeOf(a)).localeCompare(String(codeOf(b)))
      else if (sortBy === 'itemCount') cmp = qtyOf(a) - qtyOf(b)
      else if (sortBy === 'totalValue') {
        const va = valOf(a)
        const vb = valOf(b)
        if (va == null && vb == null) return 0
        if (va == null) return 1
        if (vb == null) return -1
        cmp = va - vb
      } else cmp = timeOf(a) - timeOf(b)
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [statusFilter, filteredPendingIssues, displayedDisposals, sortBy, sortDir])

  const safeCombinedPage = Math.min(page, Math.max(1, Math.ceil(combinedEntries.length / rowsPerPage)))
  const pagedCombinedEntries = useMemo(() => {
    const startIdx = (safeCombinedPage - 1) * rowsPerPage
    return combinedEntries.slice(startIdx, startIdx + rowsPerPage)
  }, [combinedEntries, safeCombinedPage, rowsPerPage])

  return (
    <PortalLayout headerTitle="Phiếu xuất hủy / Thanh lý" headerSubtitle="Lập biên bản và duyệt xuất hủy hàng hư hỏng hoặc hết hạn">
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
        {pendingIssuesError && <Alert severity="error" sx={{ mb: 2 }}>{pendingIssuesError}</Alert>}
        {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

        <SummaryStatCards
          variant="flush"
          items={[
            {
              label: 'Tổng danh sách',
              value: (
                displayedDisposals.length + (pendingIssuesLoading || pendingIssuesError ? 0 : filteredPendingIssues.length)
              ).toLocaleString('vi-VN'),
              active: statusFilter === '',
              onClick: () => {
                setStatusFilter('')
                setPage(1)
              },
            },
            {
              label: 'Chờ lập phiếu',
              value: pendingIssuesLoading ? '…' : pendingIssuesError ? '—' : filteredPendingIssues.length.toLocaleString('vi-VN'),
              color: '#B45309',
              active: statusFilter === PENDING_DISPOSAL_ISSUE,
              onClick: () => {
                setStatusFilter((prev) => (prev === PENDING_DISPOSAL_ISSUE ? '' : PENDING_DISPOSAL_ISSUE))
                setPage(1)
              },
            },
            {
              label: 'Hoàn tất',
              value: displayedDisposals.filter((d) => d.status === 'Completed').length.toLocaleString('vi-VN'),
              color: '#1F5E40',
              active: statusFilter === 'Completed',
              onClick: () => {
                setStatusFilter((prev) => (prev === 'Completed' ? '' : 'Completed'))
                setPage(1)
              },
            },
            {
              label: 'Đã hủy',
              value: displayedDisposals.filter((d) => d.status === 'Cancelled').length.toLocaleString('vi-VN'),
              color: '#64748B',
              active: statusFilter === 'Cancelled',
              onClick: () => {
                setStatusFilter((prev) => (prev === 'Cancelled' ? '' : 'Cancelled'))
                setPage(1)
              },
            },
          ]}
        />

        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1.5}
          useFlexGap
          sx={{ mb: 2, width: '100%', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: { md: 'center' } }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            useFlexGap
            sx={{ flex: 1, minWidth: 0, flexWrap: 'wrap' }}
          >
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
              <MenuItem value={PENDING_DISPOSAL_ISSUE}>Chờ lập phiếu ({pendingIssueCount})</MenuItem>
              <MenuItem value="Completed">Hoàn tất</MenuItem>
              <MenuItem value="Cancelled">Đã hủy</MenuItem>
            </TextField>
            <VietnameseDateField
              size="small"
              label="Từ ngày"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              sx={{ width: 155 }}
            />
            <VietnameseDateField
              size="small"
              label="Đến ngày"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              sx={{ width: 155 }}
            />
            <TextField
              size="small"
              placeholder="Tìm mã phiếu, lý do..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              sx={{ minWidth: 200 }}
            />
          </Stack>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openCreateDialog}
            sx={(theme) => ({
              textTransform: 'none',
              fontWeight: theme.palette.mode === 'dark' ? 600 : 700,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              ml: { md: 'auto' },
              bgcolor: theme.palette.mode === 'dark' ? '#2563EB' : '#1F3A5F',
              ...(theme.palette.mode === 'dark'
                ? {
                    color: '#FFFFFF',
                    border: 'none',
                    boxShadow: 'none',
                    borderRadius: '8px',
                    '&:hover': { bgcolor: '#1D4ED8', boxShadow: 'none' },
                    '&:active': { bgcolor: '#1E40AF' },
                    '&.Mui-disabled': {
                      bgcolor: 'rgba(255,255,255,0.08)',
                      color: 'rgba(255,255,255,0.38)',
                    },
                  }
                : { '&:hover': { bgcolor: '#004ca6' } }),
            })}
          >
            Lập phiếu xuất hủy
          </Button>
        </Stack>

        <Card variant="outlined" sx={{ borderColor: 'divider', boxShadow: 'none' }}>
          {/* Dạng thẻ gọn cho mobile */}
          <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25, p: 1.5 }}>
            {loading || (pendingIssuesLoading && (!statusFilter || statusFilter === PENDING_DISPOSAL_ISSUE)) ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
            ) : pagedCombinedEntries.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                {statusFilter === PENDING_DISPOSAL_ISSUE
                  ? pendingIssuesError || 'Không có sự cố nào chờ lập phiếu xuất hủy.'
                  : 'Chưa có phiếu xuất hủy nào.'}
              </Typography>
            ) : (
              pagedCombinedEntries.map((entry) => {
                if (entry.kind === 'pending') {
                  const issue = entry.data
                  return (
                    <Paper key={`m-pending-${issue.issueReportId}`} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: 'text.primary' }}>
                          {issue.itemCode || '—'}
                        </Typography>
                        <DotStatus color="warning" label="Chờ lập phiếu" />
                      </Box>
                      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                        {issue.componentName || '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                        {[issue.roomCode, issue.reportedBy?.fullName, formatDateTime(issue.reportedAt || issue.createdAt)].filter(Boolean).join(' · ')}
                      </Typography>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                          {issue.purchasePrice != null ? `${Number(issue.purchasePrice).toLocaleString('vi-VN')} ₫` : '—'}
                        </Typography>
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          onClick={() => openCreateFromIssue(issue)}
                          sx={(theme) => ({
                            textTransform: 'none',
                            fontWeight: 700,
                            ...(theme.palette.mode === 'dark' && {
                              bgcolor: 'rgba(248,113,113,0.10)',
                              border: '1px solid rgba(248,113,113,0.32)',
                              color: '#FCA5A5',
                              '&:hover': {
                                bgcolor: 'rgba(248,113,113,0.18)',
                                borderColor: 'rgba(248,113,113,0.42)',
                              },
                            }),
                          })}
                        >
                          Lập phiếu
                        </Button>
                      </Box>
                    </Paper>
                  )
                }
                const row = entry.data
                return (
                  <Paper
                    key={`m-disposal-${row.disposalId}`}
                    variant="outlined"
                    onClick={() => openDetail(row.disposalId)}
                    sx={{ p: 1.5, borderRadius: 2, cursor: 'pointer' }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: 'primary.main' }}>
                        {row.disposalCode}
                      </Typography>
                      {statusChip(row.status)}
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.25 }}>
                      {row.componentSummary ? (row.itemCount > 1 ? `${row.componentSummary} (+${row.itemCount - 1})` : row.componentSummary) : (row.reason || '—')}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {[row.roomCode, `SL: ${row.totalQuantity ?? row.itemCount ?? 0}`, row.totalValue != null ? `${Number(row.totalValue).toLocaleString('vi-VN')} ₫` : null, formatDateTime(row.createdAt)].filter(Boolean).join(' · ')}
                    </Typography>
                  </Paper>
                )
              })
            )}
          </Box>
          <TableContainer sx={{ display: { xs: 'none', md: 'block' } }}>
            <Table size="small" sx={{ '& th, & td': { px: 1.25 } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ fontWeight: 700, color: 'text.secondary', width: 36 }}>#</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <TableSortLabel
                      active={sortBy === 'disposalCode'}
                      direction={sortBy === 'disposalCode' ? sortDir : 'asc'}
                      onClick={() => toggleSort('disposalCode')}
                    >
                      Mã phiếu
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, minWidth: 200 }}>Linh kiện</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }} align="right">
                    <TableSortLabel
                      active={sortBy === 'itemCount'}
                      direction={sortBy === 'itemCount' ? sortDir : 'asc'}
                      onClick={() => toggleSort('itemCount')}
                    >
                      SL
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }} align="right">
                    <TableSortLabel
                      active={sortBy === 'totalValue'}
                      direction={sortBy === 'totalValue' ? sortDir : 'asc'}
                      onClick={() => toggleSort('totalValue')}
                    >
                      Giá trị
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <TableSortLabel
                      active={sortBy === 'createdAt'}
                      direction={sortBy === 'createdAt' ? sortDir : 'desc'}
                      onClick={() => toggleSort('createdAt')}
                    >
                      Ngày lập
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Trạng thái</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }} align="right">Thao tác</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading || (pendingIssuesLoading && (!statusFilter || statusFilter === PENDING_DISPOSAL_ISSUE)) ? (
                  <TableSkeletonRows columns={8} rows={6} />
                ) : (() => {
                  const combined = combinedEntries
                  if (combined.length === 0) {
                    return (
                      <TableRow>
                        <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                          {statusFilter === PENDING_DISPOSAL_ISSUE
                            ? pendingIssuesError || 'Không có sự cố nào chờ lập phiếu xuất hủy.'
                            : 'Chưa có phiếu xuất hủy nào.'}
                        </TableCell>
                      </TableRow>
                    )
                  }
                  const startIdx = (safeCombinedPage - 1) * rowsPerPage
                  const pagedRows = pagedCombinedEntries
                  return pagedRows.map((entry, rowIndex) => {
                    if (entry.kind === 'pending') {
                      const issue = entry.data
                      return (
                        <TableRow key={`pending-${issue.issueReportId}`} hover>
                          <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{startIdx + rowIndex + 1}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary' }}>
                              {issue.itemCode || '—'}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.3 }}>
                              {issue.roomCode || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ maxWidth: 280 }}>
                            <Typography
                              variant="body2"
                              title={issue.componentName || ''}
                              sx={{
                                fontWeight: 600,
                                color: 'text.primary',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {issue.componentName || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Chip size="small" color="info" label="1" sx={{ fontSize: 11 }} />
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: issue.purchasePrice != null ? 'text.primary' : 'text.secondary' }}>
                            {issue.purchasePrice != null ? `${Number(issue.purchasePrice).toLocaleString('vi-VN')} ₫` : '—'}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Typography variant="body2" sx={{ fontSize: 12.5, color: 'text.primary' }}>
                              {formatDateTime(issue.reportedAt || issue.createdAt)}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <DotStatus color="warning" label="Chờ lập phiếu" />
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            {(() => {
                              const isLost = issue.issueType === 'Lost'
                              const reportedMs = new Date(issue.reportedAt || issue.createdAt || 0).getTime()
                              const eligibleMs = reportedMs + lostWaitDays * 86400000
                              const remainingDays = isLost && lostWaitDays > 0 && reportedMs > 0 && Date.now() < eligibleMs
                                ? Math.max(1, Math.ceil((eligibleMs - Date.now()) / 86400000))
                                : 0
                              return (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color={isLost ? 'error' : 'warning'}
                                  disabled={remainingDays > 0}
                                  title={
                                    remainingDays > 0
                                      ? `Đang chờ tìm lại (${lostWaitDays} ngày từ khi báo thất lạc, còn ${remainingDays} ngày)`
                                      : 'Lập phiếu xuất hủy'
                                  }
                                  onClick={() => openCreateFromIssue(issue)}
                                  sx={(theme) => ({
                                    textTransform: 'none',
                                    fontWeight: 700,
                                    whiteSpace: 'nowrap',
                                    px: 1.25,
                                    ...(theme.palette.mode === 'dark' && {
                                      bgcolor: 'rgba(248,113,113,0.10)',
                                      border: '1px solid rgba(248,113,113,0.32)',
                                      color: '#FCA5A5',
                                      '&:hover': {
                                        bgcolor: 'rgba(248,113,113,0.18)',
                                        borderColor: 'rgba(248,113,113,0.42)',
                                      },
                                    }),
                                  })}
                                >
                                  {remainingDays > 0 ? `Chờ ${remainingDays} ngày` : 'Lập phiếu'}
                                </Button>
                              )
                            })()}
                          </TableCell>
                        </TableRow>
                      )
                    }
                    const row = entry.data
                    const summaryText = row.componentSummary
                      ? row.itemCount > 1
                        ? `${row.componentSummary} (+${row.itemCount - 1})`
                        : row.componentSummary
                      : '—'
                    return (
                      <TableRow key={row.disposalId} hover onClick={() => openDetail(row.disposalId)} sx={{ cursor: 'pointer' }}>
                        <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{startIdx + rowIndex + 1}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary' }}>
                            {row.disposalCode}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.3 }}>
                            {row.roomCode || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ maxWidth: 280 }}>
                          <Typography
                            variant="body2"
                            title={summaryText}
                            sx={{
                              fontWeight: 600,
                              color: 'text.primary',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {summaryText}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Chip size="small" color="info" label={`${row.totalQuantity ?? row.itemCount ?? 0}`} sx={{ fontSize: 11 }} />
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {row.totalValue != null ? `${Number(row.totalValue).toLocaleString('vi-VN')} ₫` : '—'}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontSize: 12.5, color: 'text.primary' }}>
                            {formatDateTime(row.createdAt)}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{statusChip(row.status)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                          <IconButton
                            size="small"
                            onClick={() => openDetail(row.disposalId)}
                            title="Xem chi tiết"
                            sx={(theme) => ({
                              ...(theme.palette.mode === 'dark' && {
                                color: '#A1A1AA',
                                bgcolor: 'transparent',
                                '&:hover': { color: '#FAFAFA', bgcolor: 'rgba(255,255,255,0.08)' },
                              }),
                            })}
                          >
                            <ViewIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => stockDisposalService.exportDisposal(row.disposalId, row.disposalCode)}
                            title="Xuất Excel"
                            sx={(theme) => ({
                              ...(theme.palette.mode === 'dark' && {
                                color: '#A1A1AA',
                                bgcolor: 'transparent',
                                '&:hover': { color: '#FAFAFA', bgcolor: 'rgba(255,255,255,0.08)' },
                              }),
                            })}
                          >
                            <DownloadIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    )
                  })
                })()}
              </TableBody>
            </Table>
          </TableContainer>
          {(() => {
            const totalCount =
              (statusFilter === PENDING_DISPOSAL_ISSUE || statusFilter === '' ? filteredPendingIssues.length : 0) +
              (statusFilter !== PENDING_DISPOSAL_ISSUE ? displayedDisposals.length : 0)
            if (totalCount === 0) return null
            const safePage = Math.min(page, Math.max(1, Math.ceil(totalCount / rowsPerPage)))
            return (
              <TablePagination
                component="div"
                count={totalCount}
                page={safePage - 1}
                onPageChange={(_, nextPage) => setPage(nextPage + 1)}
                rowsPerPage={rowsPerPage}
                onRowsPerPageChange={(e) => {
                  setRowsPerPage(parseInt(e.target.value, 10))
                  setPage(1)
                }}
                rowsPerPageOptions={[10, 20, 50]}
                labelRowsPerPage="Số dòng/trang:"
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
                sx={{ borderTop: '1px solid', borderColor: 'divider' }}
              />
            )
          })()}
        </Card>
      </Box>

      {/* Dialog lập phiếu xuất hủy */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, pb: 1.5 }}>
          Lập phiếu xuất hủy / thanh lý
          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontWeight: 400, mt: 0.25 }}>
            Chọn phòng lab, lọc theo danh mục và chọn linh kiện, tủ lưu trữ cần xuất hủy
          </Typography>
        </DialogTitle>
        <DialogContent dividers sx={{ bgcolor: 'background.default', p: { xs: 2, sm: 2.5 } }}>
          {(() => {
            const createCategoryOptions = Array.from(
              new Set(components.map((c) => c.categoryName).filter(Boolean))
            ).sort((a, b) => a.localeCompare(b, 'vi'))
            const filteredComponents = components
              .filter((c) => !createCategoryFilter || c.categoryName === createCategoryFilter)
              .slice()
              .sort((a, b) => {
                const catCmp = (a.categoryName || 'Khác').localeCompare(b.categoryName || 'Khác', 'vi')
                if (catCmp !== 0) return catCmp
                return (a.componentName || '').localeCompare(b.componentName || '', 'vi')
              })
            return (
          <Stack spacing={2}>
            {/* Khối 1: Phòng lab & Danh mục */}
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <Typography sx={{ fontWeight: 700, fontSize: 13.5, mb: 1.5, color: 'text.primary' }}>
                1. Chọn phòng lab & lọc danh mục
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                <TextField
                  select
                  label="Phòng lab"
                  size="small"
                  value={createRoomId}
                  onChange={(e) => { setCreateRoomId(e.target.value); setRoomItems([]) }}
                  sx={{ flex: 1, minWidth: { xs: '100%', sm: 220 } }}
                >
                  {rooms.map((r) => <MenuItem key={r.roomId} value={r.roomId}>{r.roomCode} - {r.roomName}</MenuItem>)}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Danh mục linh kiện"
                  value={createCategoryFilter}
                  onChange={(e) => setCreateCategoryFilter(e.target.value)}
                  sx={{ flex: 1, minWidth: { xs: '100%', sm: 220 } }}
                  slotProps={{
                    select: {
                      displayEmpty: true,
                      MenuProps: { PaperProps: { sx: { maxHeight: 240 } } },
                    },
                    inputLabel: { shrink: true },
                  }}
                >
                  <MenuItem value="">Tất cả danh mục</MenuItem>
                  {createCategoryOptions.map((cat) => (
                    <MenuItem key={cat} value={cat}>{cat}</MenuItem>
                  ))}
                </TextField>
              </Stack>
            </Box>

            {/* Khối 2: Danh sách hàng xuất hủy */}
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: 'text.primary' }}>
                  2. Danh sách hàng xuất hủy ({lines.length})
                </Typography>
                <Button
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={() => setLines((prev) => [...prev, { componentId: '', cabinetId: '', itemId: '', quantity: 1, note: '' }])}
                  sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap' }}
                >
                  Thêm dòng
                </Button>
              </Box>
              <Stack spacing={1.25}>
                {lines.map((line, idx) => {
                  const comp = components.find((c) => c.componentId === line.componentId) || null
                  const lineComponents = comp && !filteredComponents.some((c) => c.componentId === comp.componentId)
                    ? [comp, ...filteredComponents]
                    : filteredComponents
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
                    <Stack
                      key={idx}
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1}
                      alignItems={{ sm: 'center' }}
                      sx={{ p: 1.25, borderRadius: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', minWidth: 20, display: { xs: 'none', sm: 'block' } }}>
                        #{idx + 1}
                      </Typography>
                      <Autocomplete
                        size="small"
                        options={lineComponents}
                        groupBy={(option) => option.categoryName || 'Khác'}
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
                        slotProps={{
                          listbox: { sx: { maxHeight: 220, py: 0.5, '& .MuiAutocomplete-option': { fontSize: 13, py: 0.75, minHeight: 34 } } },
                          popper: { placement: 'bottom-start' },
                        }}
                        renderInput={(params) => <TextField {...params} label="Linh kiện" placeholder="Gõ tên hoặc mã..." sx={{ bgcolor: 'background.paper', borderRadius: 1 }} />}
                        sx={{ minWidth: 210, flex: 1 }}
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
                        sx={{ minWidth: 135, bgcolor: 'background.paper', borderRadius: 1 }}
                        slotProps={{ select: { MenuProps: { PaperProps: { sx: { maxHeight: 220 } } } } }}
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
                          sx={{ width: { xs: '100%', sm: 100 }, bgcolor: 'background.paper', borderRadius: 1 }}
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
                          slotProps={{
                            listbox: { sx: { maxHeight: 220, py: 0.5, '& .MuiAutocomplete-option': { fontSize: 13, py: 0.75, minHeight: 34 } } },
                            popper: { placement: 'bottom-start' },
                          }}
                          renderInput={(params) => <TextField {...params} label="Mã con" placeholder="Gõ mã con..." sx={{ bgcolor: 'background.paper', borderRadius: 1 }} />}
                          sx={{ minWidth: 185 }}
                        />
                      )}
                      <IconButton size="small" color="error" disabled={lines.length === 1} onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  )
                })}
              </Stack>
            </Box>

            {/* Khối 3: Lý do & Ghi chú */}
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <Typography sx={{ fontWeight: 700, fontSize: 13.5, mb: 1.25, color: 'text.primary' }}>
                3. Lý do xuất hủy & ghi chú
              </Typography>
              <Stack spacing={1.5}>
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
                <TextField label="Ghi chú" size="small" value={createNote} onChange={(e) => setCreateNote(e.target.value)} fullWidth multiline minRows={2} />
              </Stack>
            </Box>
          </Stack>
            )
          })()}
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button onClick={() => setCreateOpen(false)} disabled={submitting}>Hủy</Button>
          <Button
            variant="contained"
            onClick={handleCreateSubmit}
            disabled={submitting || !createRoomId || !createReason.trim()}
            sx={{ bgcolor: '#1F3A5F', '&:hover': { bgcolor: '#004ca6' }, fontWeight: 700 }}
          >
            {submitting ? 'Đang lưu...' : 'Tạo phiếu'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog chi tiết & duyệt phiếu xuất hủy */}
      <OriginDialog open={Boolean(detail)} onClose={closeDetail} maxWidth="md">
        <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <span>Phiếu xuất hủy {detail?.disposalCode}</span>
            {detail && statusChip(detail.status)}
            {detail && (
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                {formatDateTime(detail.createdAt)}
              </Typography>
            )}
          </Box>
          {detail && (
            <Stack direction="row" spacing={1} alignItems="center">
              <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={printDisposal} disabled={pdfBusy} sx={{ textTransform: 'none', fontWeight: 600 }}>
                {pdfBusy ? 'Đang xuất PDF...' : 'Xuất PDF'}
              </Button>
              <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => stockDisposalService.exportDisposal(detail.disposalId, detail.disposalCode)} sx={{ textTransform: 'none', fontWeight: 600 }}>
                Xuất Excel
              </Button>
            </Stack>
          )}
        </DialogTitle>
        <DialogContent dividers sx={{ bgcolor: 'background.default', p: { xs: 2, sm: 2.5 } }}>
          {detail && (
            <Stack spacing={2}>
              {/* Thẻ thông tin chung */}
              <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' }, gap: 1.5 }}>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Phòng lab</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{detail.roomCode} - {detail.roomName}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Người lập phiếu</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{detail.createdByName || '—'}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Tổng dòng hàng / Giá trị</Typography>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.25 }}>
                      <Chip size="small" color="info" label={`${detail.items?.length || 0} dòng`} sx={{ fontSize: 11 }} />
                      {(() => {
                        const totalVal = (detail.items || []).reduce((s, it) => s + (it.lineTotal ?? (it.unitPrice != null ? it.unitPrice * it.quantity : 0)), 0)
                        const hasPrice = (detail.items || []).some((it) => it.unitPrice != null)
                        return hasPrice ? (
                          <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                            {totalVal.toLocaleString('vi-VN')} ₫
                          </Typography>
                        ) : null
                      })()}
                    </Stack>
                  </Box>
                  <Box sx={{ gridColumn: '1 / -1', pt: 0.5, borderTop: '1px dashed', borderColor: 'divider' }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Lý do xuất hủy</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{detail.reason || '—'}</Typography>
                  </Box>
                  {detail.reviewedByName && (
                    <Box sx={{ gridColumn: '1 / -1' }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Duyệt / Xử lý</Typography>
                      <Typography variant="body2">
                        <b>{detail.reviewedByName}</b> ({formatDateTime(detail.reviewedAt)})
                        {detail.reviewNote ? ` · ${detail.reviewNote}` : ''}
                      </Typography>
                    </Box>
                  )}
                </Box>
              </Box>

              {/* Bảng danh sách linh kiện */}
              <Box sx={{ borderRadius: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
                <Box sx={{ px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: 'text.primary' }}>
                    Danh sách linh kiện xuất hủy ({detail.items?.length || 0})
                  </Typography>
                </Box>
                <TableContainer>
                  <Table size="small" sx={{ '& th, & td': { px: 1.5, py: 1 } }}>
                    <TableHead>
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell sx={{ fontWeight: 700, color: 'text.secondary', width: 40 }}>#</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Linh kiện</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Loại</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Tủ</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Mã con / Serial</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="right">SL</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="right">Đơn giá</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="right">Thành tiền</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {detail.items.map((item, idx) => {
                        const lineVal = item.lineTotal ?? (item.unitPrice != null ? item.unitPrice * item.quantity : null)
                        return (
                        <TableRow key={item.disposalItemId} hover>
                          <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{idx + 1}</TableCell>
                          <TableCell>
                            <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary', lineHeight: 1.3 }}>
                              {item.componentName}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 600 }}>
                              {item.componentCode}
                            </Typography>
                          </TableCell>
                          <TableCell><TrackingTypeBadge type={item.trackingType} /></TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{item.cabinetCode}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Box>{item.itemCode ? `${item.itemCode}${item.serialNumber ? ` (${item.serialNumber})` : ''}` : '—'}</Box>
                            {item.borrowRequestCode && (
                              <Typography variant="caption" sx={{ display: 'block', color: 'error.main', fontWeight: 600, mt: 0.25 }}>
                                Đơn {item.borrowRequestCode}{item.borrowerName ? ` · ${item.borrowerName}` : ''}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right">
                            <Chip size="small" color="info" label={item.quantity} sx={{ fontSize: 11.5 }} />
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            {item.unitPrice != null ? `${Number(item.unitPrice).toLocaleString('vi-VN')} ₫` : '—'}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {lineVal != null ? `${Number(lineVal).toLocaleString('vi-VN')} ₫` : '—'}
                          </TableCell>
                        </TableRow>
                        )
                      })}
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
          <Button onClick={closeDetail}>Đóng</Button>
        </DialogActions>
      </OriginDialog>
    </PortalLayout>
  )
}
