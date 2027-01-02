import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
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
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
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
import { useEntityChanged } from '../../hooks/useEntityChanged'
import DotStatus from '../../components/common/DotStatus'
import OriginDialog from '../../components/common/OriginDialog'
import { inventoryService } from '../../services/inventoryService'
import { issueReportService } from '../../services/issueReportService'
import { PENDING_DISPOSAL_ISSUE, stockDisposalService } from '../../services/stockDisposalService'
import { getAllPages } from '../../utils/pagination'
import { formatDateTime, rowsOf } from './inventoryLabels'

const STATUS_MAP = {
  Pending: { label: 'Chờ duyệt', color: 'warning' },
  Completed: { label: 'Hoàn tất', color: 'success' },
  Rejected: { label: 'Từ chối', color: 'error' },
  Cancelled: { label: 'Đã hủy', color: 'default' },
}

const PAGE_SIZE = 10
const EMPTY_ROWS = []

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
  const navigationType = useNavigationType()
  const [searchParams, setSearchParams] = useSearchParams()
  const linkedDisposalId = searchParams.get('open')
  const canApprove = hasPermission?.('INVENTORY_AUDIT_APPROVE')
  const consumedIssueRef = useRef(false)
  const returnPathRef = useRef(null)
  const pendingRequestRef = useRef(null)
  const tableRef = useRef(null)

  const [lists, setLists] = useState({ snapshot: null, pending: null, disposals: null })
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(PAGE_SIZE)
  const [disposalReloadKey, setDisposalReloadKey] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)

  const [rooms, setRooms] = useState([])
  const [lostWaitDays, setLostWaitDays] = useState(7)
  const [currentTime, setCurrentTime] = useState(Date.now)
  const [roomFilter, setRoomFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState(() => {
    const status = searchParams.get('status')
    return status === PENDING_DISPOSAL_ISSUE || status === 'Pending' ? status : ''
  })
  const [savedTableLayout, setSavedTableLayout] = useState(null)
  const [search, setSearch] = useState(() => searchParams.get('search') || '')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortDir, setSortDir] = useState('desc')

  const [createOpen, setCreateOpen] = useState(false)
  const [createSource, setCreateSource] = useState(null)
  const [createRoomId, setCreateRoomId] = useState('')
  const [createCategoryFilter, setCreateCategoryFilter] = useState('')
  const [createReason, setCreateReason] = useState('')
  const [createNote, setCreateNote] = useState('')
  const [cabinets, setCabinets] = useState([])
  const [allCabinets, setAllCabinets] = useState([])
  const [components, setComponents] = useState([])
  const [roomItems, setRoomItems] = useState([])
  const [loadedCompIds, setLoadedCompIds] = useState({})
  const [roomStockedCompIds, setRoomStockedCompIds] = useState(null)
  const [roomConsumableCabIds, setRoomConsumableCabIds] = useState({})
  const [quickSearchInput, setQuickSearchInput] = useState('')
  const [quickSearchOptions, setQuickSearchOptions] = useState([])
  const [quickSearchLoading, setQuickSearchLoading] = useState(false)
  const [lines, setLines] = useState([])
  const [createError, setCreateError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [detail, setDetail] = useState(null)
  const [reviewNote, setReviewNote] = useState('')
  const [detailError, setDetailError] = useState('')
  const [reviewing, setReviewing] = useState(false)

  const searchQuery = search.trim()
  const scope = JSON.stringify([roomFilter, searchQuery])
  const reloadDisposals = useCallback(() => setDisposalReloadKey((key) => key + 1), [])
  useEntityChanged(reloadDisposals)

  useLayoutEffect(() => {
    if (navigationType === 'PUSH') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [navigationType])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      // The pending items are filtered locally. Only a refresh needs to fetch them again.
      if (pendingRequestRef.current?.key !== disposalReloadKey) {
        const promise = stockDisposalService.getPendingItems().then(
          (rows) => ({ rows, error: '' }),
          () => ({ rows: null, error: 'Không thể tải danh sách linh kiện chờ lập phiếu xuất hủy.' }),
        )
        pendingRequestRef.current = { key: disposalReloadKey, promise }
      }
      const pendingRequest = pendingRequestRef.current.promise
      const disposalRequest = getAllPages(stockDisposalService.getDisposals, {
        roomId: roomFilter || undefined,
        search: searchQuery || undefined,
      }).then(
        (rows) => ({ scope, rows, error: '' }),
        (err) => ({ scope, rows: null, error: err.message }),
      )

      pendingRequest.then((pending) => {
        if (active) setLists((previous) => previous.pending === pending ? previous : { ...previous, pending })
      })
      disposalRequest.then((disposals) => {
        if (active) setLists((previous) => ({ ...previous, disposals }))
      })

      // Publish both lists together so an item moving between them is only shown once.
      Promise.all([pendingRequest, disposalRequest]).then(([pending, disposals]) => {
        if (!active) return
        setLists((previous) => {
          const last = previous.snapshot
          const refreshFailed = Boolean(pending.error || disposals.error)
          const keepPreviousRows = refreshFailed && last?.scope === scope && last.pending.rows != null && last.disposals.rows != null
          return {
            ...previous,
            snapshot: {
              scope,
              pending: { ...pending, rows: keepPreviousRows ? last.pending.rows : pending.rows },
              disposals: { ...disposals, rows: keepPreviousRows ? last.disposals.rows : disposals.rows },
            },
          }
        })
      })
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [roomFilter, searchQuery, scope, disposalReloadKey])

  const currentSnapshot = lists.snapshot?.scope === scope ? lists.snapshot : null
  const disposalList = currentSnapshot?.disposals ?? (lists.disposals?.scope === scope ? lists.disposals : null)
  const pendingList = lists.snapshot?.pending ?? lists.pending
  const disposals = disposalList?.rows ?? EMPTY_ROWS
  const pendingRows = pendingList?.rows ?? EMPTY_ROWS

  useEffect(() => {
    inventoryService.getLabRooms().then((data) => setRooms(rowsOf(data))).catch(() => {})
    stockDisposalService.getLostWaitDays().then(setLostWaitDays).catch(() => {})
    const loadAllComponents = async () => {
      try {
        const all = await inventoryService.getComponents()
        setComponents(rowsOf(all))
      } catch {
        setComponents([])
      }
    }
    loadAllComponents()
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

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

  // Khi chọn phòng trong dialog lập phiếu, tải danh sách tủ và toàn bộ tồn kho khả dụng để chỉ hiện linh kiện có hàng
  useEffect(() => {
    if (!createOpen || !createRoomId) {
      setCabinets([])
      setRoomItems([])
      setLoadedCompIds({})
      setRoomStockedCompIds(null)
      setRoomConsumableCabIds({})
      return undefined
    }
    let active = true
    setLoadedCompIds({})
    setRoomStockedCompIds(null)
    setRoomConsumableCabIds({})

    const loadAllPages = async (fetcher, baseParams, pageSize = 100) => {
      const first = await fetcher({ ...baseParams, page: 1, size: pageSize })
      const collected = [...rowsOf(first)]
      const pages = first?.totalPages || Math.max(1, Math.ceil((first?.totalCount ?? collected.length) / pageSize))
      for (let p = 2; p <= pages; p += 1) {
        const next = await fetcher({ ...baseParams, page: p, size: pageSize })
        collected.push(...rowsOf(next))
      }
      return collected
    }

    inventoryService.getCabinets({ roomId: createRoomId, size: 100 })
      .then((data) => { if (active) setCabinets(rowsOf(data)) })
      .catch(() => { if (active) setCabinets([]) })

    Promise.all([
      loadAllPages(inventoryService.getComponentItems, { roomId: createRoomId }, 100).catch(() => []),
      loadAllPages(inventoryService.getConsumableStocks, { roomId: createRoomId }, 200).catch(() => []),
    ]).then(([allItems, allConsumables]) => {
      if (!active) return
      const usableItems = allItems
        .filter((i) => i.status === 'Available' || i.status === 'Damaged' || i.status === 'Lost')
        .sort((a, b) => {
          const score = (s) => (s === 'Damaged' ? 2 : s === 'Lost' ? 1 : 0)
          return score(b.status) - score(a.status)
        })
      const stockedIds = new Set()
      const loadedMap = {}
      usableItems.forEach((it) => {
        if (it.componentId) {
          stockedIds.add(it.componentId)
          loadedMap[it.componentId] = true
        }
      })
      const consCabs = {}
      allConsumables.forEach((stock) => {
        if (Number(stock.quantity || 0) > 0 && stock.componentId) {
          stockedIds.add(stock.componentId)
          if (stock.cabinetId) {
            if (!consCabs[stock.componentId]) consCabs[stock.componentId] = new Set()
            consCabs[stock.componentId].add(stock.cabinetId)
          }
        }
      })
      setRoomItems((prev) => {
        const byId = new Map(prev.map((item) => [item.itemId, item]))
        usableItems.forEach((item) => byId.set(item.itemId, item))
        return Array.from(byId.values())
      })
      setLoadedCompIds((prev) => ({ ...prev, ...loadedMap }))
      setRoomStockedCompIds(stockedIds)
      setRoomConsumableCabIds(consCabs)
    })

    return () => {
      active = false
    }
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

  const openCreateForItem = useCallback(async (rawIssue) => {
    if (!rawIssue) return
    let issue = rawIssue
    if ((!issue.cabinetId || !issue.componentId || !issue.roomId) && issue.issueReportId) {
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
          itemStatus: detailData?.item?.status || issue.itemStatus,
        }
      } catch {
        // fallback to rawIssue
      }
    }

    const targetRoomId = issue.roomId || ''
    const targetCompId = issue.componentId || ''
    const targetCabId = issue.cabinetId || ''
    const itemId = issue.itemId || issue.componentItemId || ''

    setCreateRoomId(targetRoomId)
    if (issue.auditId) {
      setCreateReason(`Xuất thiếu hụt kiểm kê (${issue.roomCode || 'Lab'})`)
    } else {
      const reason = issue.issueType === 'Lost' ? 'Xuất mất mát tài sản' : 'Xuất hủy thiết bị hư hỏng'
      setCreateReason(`${reason}: ${issue.description || issue.itemCode || ''}`.trim())
    }
    setCreateNote('')
    setLines([{
      componentId: targetCompId,
      cabinetId: targetCabId,
      itemId,
      quantity: 1,
      note: issue.auditId ? 'Thiếu hụt kiểm kê' : '',
    }])
    if (itemId && issue.itemCode) {
      setRoomItems([{
        itemId,
        itemCode: issue.itemCode,
        serialNumber: issue.serialNumber || '',
        componentId: targetCompId,
        cabinetId: targetCabId,
        status: issue.itemStatus || (issue.issueType === 'Lost' ? 'Lost' : 'Damaged'),
      }])
    } else {
      setRoomItems([])
    }
    setCreateSource(
      targetRoomId && targetCompId && itemId
        ? (issue.auditId ? 'audit' : 'issue')
        : null
    )
    setCreateError('')
    setCreateOpen(true)
    if (targetRoomId && targetCompId) {
      loadComponentItemsForLine(targetRoomId, targetCompId, targetCabId)
    }
  }, [loadComponentItemsForLine])

  useEffect(() => {
    const fromIssue = location.state?.fromIssue
    const fromAudit = location.state?.fromAuditDiscrepancy
    if (consumedIssueRef.current || rooms.length === 0) return

    if (fromIssue) {
      consumedIssueRef.current = true
      returnPathRef.current = location.state?.returnPath || null
      openCreateForItem(fromIssue)
      navigate(location.pathname, { replace: true, state: null })
      return
    }

    if (fromAudit) {
      consumedIssueRef.current = true
      returnPathRef.current = location.state?.returnPath || null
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
      setCreateSource(missing.length > 0 ? 'audit' : null)
      setCreateError('')
      setCreateOpen(true)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.state, location.pathname, navigate, rooms, openCreateForItem, loadComponentItemsForLine])

  const openCreateDialog = () => {
    setCreateSource(null)
    setCreateRoomId(rooms[0]?.roomId || '')
    setCreateCategoryFilter('')
    setCreateReason('')
    setCreateNote('')
    setLines([{ componentId: '', cabinetId: '', itemId: '', quantity: 1, note: '' }])
    setCreateError('')
    setCreateOpen(true)
  }

  const closeCreateDialog = (stayOnPage = false) => {
    setCreateOpen(false)
    setCreateSource(null)
    setCreateError('')
    const backTarget = returnPathRef.current
    returnPathRef.current = null
    if (stayOnPage !== true && backTarget) {
      navigate(backTarget)
    }
  }

  const updateLine = (index, patch) => {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  const handleCreateSubmit = async () => {
    setCreateError('')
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
      closeCreateDialog(true)
      setNotice('Đã lập phiếu xuất hủy và cập nhật tồn kho thành công.')
      reloadDisposals()
    } catch (err) {
      setCreateError(err.message || 'Không thể lập phiếu xuất hủy')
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
    setDetailError('')
    try {
      const updated = await stockDisposalService.approveDisposal(detail.disposalId, reviewNote)
      setDetail(updated)
      setNotice(`Đã duyệt phiếu xuất hủy ${updated.disposalCode}`)
      reloadDisposals()
    } catch (err) {
      setDetailError(err.message || 'Không thể duyệt phiếu xuất hủy')
    } finally {
      setReviewing(false)
    }
  }

  const handleReject = async () => {
    if (!detail) return
    setReviewing(true)
    setDetailError('')
    try {
      const updated = await stockDisposalService.rejectDisposal(detail.disposalId, reviewNote)
      setDetail(updated)
      setNotice(`Đã từ chối phiếu xuất hủy ${updated.disposalCode}`)
      reloadDisposals()
    } catch (err) {
      setDetailError(err.message || 'Không thể từ chối phiếu xuất hủy')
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
      reloadDisposals()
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

  const filteredPendingItems = useMemo(() => {
    const q = searchQuery.toLowerCase()
    const toVnYmd = (value) => {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date)
    }
    return pendingRows.filter((item) => {
      if (roomFilter && item.roomId !== roomFilter) return false
      if (q) {
        const searchable = [item.itemCode, item.componentName, item.description, item.reportedBy?.fullName].join(' ').toLowerCase()
        if (!searchable.includes(q)) return false
      }
      if (fromDate || toDate) {
        const ymd = toVnYmd(item.recordedAt)
        if (fromDate && ymd < fromDate) return false
        if (toDate && ymd > toDate) return false
      }
      return true
    })
  }, [pendingRows, roomFilter, searchQuery, fromDate, toDate])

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
    setDetailError('')
    try {
      await exportDisposalDocumentPdf(detail)
    } catch (e) {
      setDetailError(e?.message || 'Không thể xuất file PDF.')
    } finally {
      setPdfBusy(false)
    }
  }

  const pendingItemsError = pendingList?.error
  const pendingItemCount = pendingList?.rows ? filteredPendingItems.length.toLocaleString('vi-VN') : pendingItemsError ? '—' : '…'
  const totalEntryCount = !currentSnapshot ? '…' : currentSnapshot.disposals.rows && currentSnapshot.pending.rows
    ? (displayedDisposals.length + filteredPendingItems.length).toLocaleString('vi-VN') : '—'
  const entriesLoading = statusFilter === PENDING_DISPOSAL_ISSUE ? !pendingList : statusFilter ? !disposalList : !currentSnapshot
  const tableLayoutKey = JSON.stringify([scope, fromDate, toDate, rowsPerPage])
  const statusTableLayout = savedTableLayout?.key === tableLayoutKey ? savedTableLayout : null

  useLayoutEffect(() => {
    const container = tableRef.current?.parentElement
    if (!statusTableLayout || !container || typeof ResizeObserver === 'undefined') return undefined

    const observer = new ResizeObserver(() => {
      if (Math.round(container.getBoundingClientRect().width) !== statusTableLayout.containerWidth) {
        setSavedTableLayout((previous) => previous === statusTableLayout ? null : previous)
      }
    })
    observer.observe(container, { box: 'border-box' })
    return () => observer.disconnect()
  }, [statusTableLayout])

  const changeStatusFilter = (nextStatus) => {
    const table = tableRef.current
    const heading = table?.tHead?.rows[0]
    if (nextStatus !== statusFilter && !entriesLoading && table?.offsetWidth && heading) {
      const bounds = table.getBoundingClientRect()
      const containerBounds = table.parentElement.getBoundingClientRect()
      setSavedTableLayout({
        key: tableLayoutKey,
        containerWidth: Math.round(containerBounds.width),
        tableWidth: bounds.width,
        columnWidths: Array.from(heading.cells, (cell) => cell.getBoundingClientRect().width),
      })
    }
    setStatusFilter(nextStatus)
    setPage(1)
  }

  const combinedEntries = useMemo(() => {
    const showPending = statusFilter === PENDING_DISPOSAL_ISSUE || statusFilter === ''
    const showDisposals = statusFilter !== PENDING_DISPOSAL_ISSUE
    const matchingDisposals = showDisposals
      ? displayedDisposals.filter((row) => !statusFilter || row.status === statusFilter)
      : []
    return [
      ...(showPending ? filteredPendingItems.map((item) => ({ kind: 'pending', data: item })) : []),
      ...matchingDisposals.map((row) => ({ kind: 'disposal', data: row })),
    ].sort((a, b) => {
      const codeOf = (e) => (e.kind === 'pending' ? e.data.itemCode || '' : e.data.disposalCode || '')
      const qtyOf = (e) => (e.kind === 'pending' ? 1 : Number(e.data.totalQuantity ?? e.data.itemCount ?? 0))
      const valOf = (e) => {
        const raw = e.kind === 'pending' ? e.data.purchasePrice : e.data.totalValue
        return raw != null ? Number(raw) : null
      }
      const timeOf = (e) => new Date((e.kind === 'pending' ? e.data.recordedAt : e.data.createdAt) || 0).getTime()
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
  }, [statusFilter, filteredPendingItems, displayedDisposals, sortBy, sortDir])

  const safeCombinedPage = Math.min(page, Math.max(1, Math.ceil(combinedEntries.length / rowsPerPage)))
  const pagedCombinedEntries = useMemo(() => {
    const startIdx = (safeCombinedPage - 1) * rowsPerPage
    return combinedEntries.slice(startIdx, startIdx + rowsPerPage)
  }, [combinedEntries, safeCombinedPage, rowsPerPage])

  const renderPendingAction = (item) => {
    const isLost = item.itemStatus === 'Lost'
    const dayMs = 86_400_000
    const remainingDays = isLost && item.lostAt && lostWaitDays > 0
      ? Math.max(0, Math.ceil((Date.parse(item.lostAt) + lostWaitDays * dayMs - currentTime) / dayMs))
      : 0
    return (
      <Button
        size="small"
        variant="outlined"
        color={isLost ? 'error' : 'warning'}
        disabled={remainingDays > 0}
        title={remainingDays > 0 ? `Đang chờ tìm lại, còn ${remainingDays} ngày` : 'Lập phiếu xuất hủy'}
        onClick={() => openCreateForItem(item)}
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
  }

  return (
    <PortalLayout headerTitle="Phiếu xuất hủy / Thanh lý" headerSubtitle="Lập biên bản và duyệt xuất hủy hàng hư hỏng hoặc hết hạn">
      <>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
        {disposalList?.error && <Alert severity="error" sx={{ mb: 2 }}>{disposalList.error}</Alert>}
        {pendingItemsError && <Alert severity="error" sx={{ mb: 2 }}>{pendingItemsError}</Alert>}
        {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

        <SummaryStatCards
          size="medium"
          items={[
            {
              label: 'Tổng danh sách',
              value: totalEntryCount,
              active: statusFilter === '',
              onClick: () => changeStatusFilter(''),
            },
            {
              label: 'Chờ lập phiếu',
              value: pendingItemCount,
              color: '#B45309',
              active: statusFilter === PENDING_DISPOSAL_ISSUE,
              onClick: () => changeStatusFilter(statusFilter === PENDING_DISPOSAL_ISSUE ? '' : PENDING_DISPOSAL_ISSUE),
            },
            {
              label: 'Hoàn tất',
              value: displayedDisposals.filter((d) => d.status === 'Completed').length.toLocaleString('vi-VN'),
              color: '#1F5E40',
              active: statusFilter === 'Completed',
              onClick: () => changeStatusFilter(statusFilter === 'Completed' ? '' : 'Completed'),
            },
            {
              label: 'Đã hủy',
              value: displayedDisposals.filter((d) => d.status === 'Cancelled').length.toLocaleString('vi-VN'),
              color: '#64748B',
              active: statusFilter === 'Cancelled',
              onClick: () => changeStatusFilter(statusFilter === 'Cancelled' ? '' : 'Cancelled'),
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
              onChange={(e) => changeStatusFilter(e.target.value)}
              slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
              sx={{ width: { xs: '100%', sm: 190 } }}
            >
              <MenuItem value="">Tất cả</MenuItem>
              <MenuItem value={PENDING_DISPOSAL_ISSUE}>Chờ lập phiếu ({pendingItemCount})</MenuItem>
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

        <Card variant="outlined" sx={{ borderColor: 'divider', boxShadow: 'none', overflowAnchor: 'none' }}>
          {/* Dạng thẻ gọn cho mobile */}
          <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25, p: 1.5 }}>
            {entriesLoading ? (
              Array.from({ length: rowsPerPage }, (_, index) => (
                <Paper key={index} variant="outlined" aria-hidden="true" sx={{ p: 1.5, borderRadius: 2, minHeight: statusFilter === PENDING_DISPOSAL_ISSUE ? 126 : 91 }}>
                  <Skeleton width="50%" />
                  <Skeleton width="75%" />
                  <Skeleton width="65%" />
                </Paper>
              ))
            ) : pagedCombinedEntries.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                {statusFilter === PENDING_DISPOSAL_ISSUE
                  ? pendingItemsError || 'Không có linh kiện nào chờ lập phiếu xuất hủy.'
                  : 'Chưa có phiếu xuất hủy nào.'}
              </Typography>
            ) : (
              pagedCombinedEntries.map((entry) => {
                if (entry.kind === 'pending') {
                  const item = entry.data
                  return (
                    <Paper key={`m-pending-${item.itemId}`} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: 'text.primary' }}>
                          {item.itemCode || '—'}
                        </Typography>
                        <DotStatus color="warning" label="Chờ lập phiếu" />
                      </Box>
                      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                        {item.componentName || '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                        {[item.roomCode, item.auditId ? 'Kiểm kê' : item.reportedBy?.fullName, formatDateTime(item.recordedAt)].filter(Boolean).join(' · ')}
                      </Typography>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                          {item.purchasePrice != null ? `${Number(item.purchasePrice).toLocaleString('vi-VN')} ₫` : '—'}
                        </Typography>
                        {renderPendingAction(item)}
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
          <TableContainer sx={{
            display: { xs: 'none', md: 'block' },
            ...(entriesLoading && { overflowY: 'hidden' }),
          }}>
            <Table ref={tableRef} size="small" sx={{
              '& th, & td': { px: 1.25 },
              '& .MuiTableBody-root .MuiTableRow-root': { animation: 'none' },
              ...(entriesLoading && { '& tbody td': { height: 52 } }),
              ...(statusTableLayout && { tableLayout: 'fixed', width: statusTableLayout.tableWidth }),
            }}>
              {statusTableLayout && (
                <colgroup>
                  {statusTableLayout.columnWidths.map((width, index) => <col key={index} style={{ width }} />)}
                </colgroup>
              )}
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
                {entriesLoading ? (
                  <TableSkeletonRows columns={8} rows={rowsPerPage} withIconColumn={-1} />
                ) : (() => {
                  const combined = combinedEntries
                  if (combined.length === 0) {
                    return (
                      <TableRow>
                        <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                          {statusFilter === PENDING_DISPOSAL_ISSUE
                            ? pendingItemsError || 'Không có linh kiện nào chờ lập phiếu xuất hủy.'
                            : 'Chưa có phiếu xuất hủy nào.'}
                        </TableCell>
                      </TableRow>
                    )
                  }
                  const startIdx = (safeCombinedPage - 1) * rowsPerPage
                  const pagedRows = pagedCombinedEntries
                  return pagedRows.map((entry, rowIndex) => {
                    if (entry.kind === 'pending') {
                      const item = entry.data
                      return (
                        <TableRow key={`pending-${item.itemId}`} hover>
                          <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{startIdx + rowIndex + 1}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary' }}>
                              {item.itemCode || '—'}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.3 }}>
                              {[item.roomCode, item.auditId && 'Kiểm kê'].filter(Boolean).join(' · ') || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ maxWidth: 280 }}>
                            <Typography
                              variant="body2"
                              title={item.componentName || ''}
                              sx={{
                                fontWeight: 600,
                                color: 'text.primary',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {item.componentName || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Chip size="small" color="info" label="1" sx={{ fontSize: 11 }} />
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: item.purchasePrice != null ? 'text.primary' : 'text.secondary' }}>
                            {item.purchasePrice != null ? `${Number(item.purchasePrice).toLocaleString('vi-VN')} ₫` : '—'}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Typography variant="body2" sx={{ fontSize: 12.5, color: 'text.primary' }}>
                              {formatDateTime(item.recordedAt)}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <DotStatus color="warning" label="Chờ lập phiếu" />
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            {renderPendingAction(item)}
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
          <TablePagination
            component="div"
            count={entriesLoading ? 0 : combinedEntries.length}
            page={entriesLoading ? 0 : safeCombinedPage - 1}
            onPageChange={(_, nextPage) => setPage(nextPage + 1)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => {
              setRowsPerPage(parseInt(e.target.value, 10))
              setPage(1)
            }}
            rowsPerPageOptions={[10, 20, 50]}
            labelRowsPerPage="Số dòng/trang:"
            labelDisplayedRows={({ from, to, count }) => entriesLoading ? 'Đang tải…' : `${from}–${to} / ${count}`}
            sx={{ borderTop: '1px solid', borderColor: 'divider' }}
          />
        </Card>
      </>

      {/* Dialog lập phiếu xuất hủy */}
      <Dialog open={createOpen} onClose={closeCreateDialog} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, pb: 1.5 }}>
          Lập phiếu xuất hủy / thanh lý
          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontWeight: 400, mt: 0.25 }}>
            {createSource === 'audit'
              ? 'Dữ liệu được cố định theo biên bản kiểm kê — kiểm tra thông tin và bổ sung ghi chú nếu cần'
              : createSource === 'issue'
                ? 'Dữ liệu được cố định theo thiết bị báo hỏng / thất lạc — kiểm tra thông tin và bổ sung ghi chú nếu cần'
                : 'Chọn phòng lab, lọc theo danh mục và chọn linh kiện, tủ lưu trữ cần xuất hủy'}
          </Typography>
        </DialogTitle>
        <DialogContent dividers sx={{ bgcolor: 'background.default', p: { xs: 2, sm: 2.5 } }}>
          {(() => {
            const isSourceLocked = createSource === 'audit' || createSource === 'issue'
            const isLoadingRoomStock = Boolean(createRoomId && roomStockedCompIds === null)
            const roomComponents = roomStockedCompIds
              ? components.filter((c) => roomStockedCompIds.has(c.componentId))
              : (createRoomId ? [] : components)
            const createCategoryOptions = Array.from(
              new Set(roomComponents.map((c) => c.categoryName).filter(Boolean))
            ).sort((a, b) => a.localeCompare(b, 'vi'))
            const effectiveCategoryFilter = createCategoryOptions.includes(createCategoryFilter) ? createCategoryFilter : ''
            const filteredComponents = roomComponents
              .filter((c) => !effectiveCategoryFilter || c.categoryName === effectiveCategoryFilter)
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
                {isSourceLocked ? '1. Phòng lab' : '1. Chọn phòng lab & lọc danh mục'}
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                <TextField
                  select
                  label="Phòng lab"
                  size="small"
                  value={createRoomId}
                  disabled={isSourceLocked}
                  onChange={(e) => {
                    setCreateRoomId(e.target.value)
                    setCreateCategoryFilter('')
                    setRoomItems([])
                    if (!isSourceLocked) {
                      setLines([{ componentId: '', cabinetId: '', itemId: '', quantity: 1, note: '' }])
                    }
                  }}
                  sx={{ flex: 1, minWidth: { xs: '100%', sm: 220 } }}
                >
                  {rooms.map((r) => <MenuItem key={r.roomId} value={r.roomId}>{r.roomCode} - {r.roomName}</MenuItem>)}
                </TextField>
                {!isSourceLocked && (
                  <TextField
                    select
                    size="small"
                    label="Danh mục linh kiện"
                    value={effectiveCategoryFilter}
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
                )}
              </Stack>
            </Box>

            {/* Khối 2: Danh sách hàng xuất hủy */}
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: 'text.primary' }}>
                  2. Danh sách hàng xuất hủy ({lines.length})
                </Typography>
                {!isSourceLocked && (
                  <Button
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={() => setLines((prev) => [...prev, { componentId: '', cabinetId: '', itemId: '', quantity: 1, note: '' }])}
                    sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap' }}
                  >
                    Thêm dòng
                  </Button>
                )}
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
                    if (isConsumable && comp && roomConsumableCabIds[comp.componentId]) {
                      return roomConsumableCabIds[comp.componentId].has(cab.cabinetId)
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
                        disabled={isSourceLocked}
                        loading={isLoadingRoomStock}
                        loadingText="Đang tải tồn kho phòng lab..."
                        options={lineComponents}
                        groupBy={(option) => option.categoryName || 'Khác'}
                        value={comp}
                        getOptionLabel={(option) => option ? `${option.componentName}${option.componentCode ? ` (${option.componentCode})` : ''}` : ''}
                        isOptionEqualToValue={(option, value) => option.componentId === value?.componentId}
                        onChange={(_, nextComp) => {
                          const nextType = nextComp?.trackingType
                          let nextCabId = ''
                          if (nextComp && nextType === 'CONSUMABLE') {
                            const consSet = roomConsumableCabIds[nextComp.componentId]
                            const nextCab = cabinets.find((cab) => (
                              (!cab.trackingType || cab.trackingType === nextType)
                              && (consSet ? consSet.has(cab.cabinetId) : hasCabinetStock(cab, nextType))
                            ))
                            nextCabId = nextCab?.cabinetId || ''
                          } else if (nextComp) {
                            const existingItem = roomItems.find((it) => it.componentId === nextComp.componentId)
                            nextCabId = existingItem?.cabinetId || ''
                          }
                          updateLine(idx, {
                            componentId: nextComp?.componentId || '',
                            cabinetId: nextCabId,
                            itemId: '',
                            quantity: 1,
                          })
                          if (nextComp && nextComp.trackingType !== 'CONSUMABLE' && !loadedCompIds[nextComp.componentId]) {
                            loadComponentItemsForLine(createRoomId, nextComp.componentId)
                          }
                        }}
                        noOptionsText={isLoadingRoomStock ? 'Đang tải tồn kho phòng lab...' : 'Không có linh kiện còn hàng trong phòng này'}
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
                        disabled={isSourceLocked}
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
                          disabled={isSourceLocked}
                          onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                          sx={{ width: { xs: '100%', sm: 100 }, bgcolor: 'background.paper', borderRadius: 1 }}
                          slotProps={{ htmlInput: { min: 1 } }}
                        />
                      ) : (
                        <Autocomplete
                          size="small"
                          disabled={isSourceLocked}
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
                      {!isSourceLocked && (
                        <IconButton size="small" color="error" disabled={lines.length === 1} onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      )}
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
                {!isSourceLocked && (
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
                )}
                <TextField
                  label="Lý do xuất hủy / xuất giảm kho *"
                  size="small"
                  value={createReason}
                  disabled={isSourceLocked}
                  onChange={(e) => setCreateReason(e.target.value)}
                  fullWidth
                />
                <TextField label="Ghi chú" size="small" value={createNote} onChange={(e) => setCreateNote(e.target.value)} fullWidth multiline minRows={2} />
              </Stack>
            </Box>

            {createError && (
              <Alert severity="error" onClose={() => setCreateError('')}>
                {createError}
              </Alert>
            )}
          </Stack>
            )
          })()}
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button onClick={closeCreateDialog} disabled={submitting}>Hủy</Button>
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
                  error={Boolean(detailError && detail.status === 'Completed' && !reviewNote.trim() && detailError === 'Vui lòng nhập lý do hủy phiếu xuất hủy')}
                  helperText={
                    detailError && detail.status === 'Completed' && !reviewNote.trim() && detailError === 'Vui lòng nhập lý do hủy phiếu xuất hủy'
                      ? detailError
                      : ''
                  }
                  fullWidth
                />
              )}
              {detailError && !(detail.status === 'Completed' && !reviewNote.trim() && detailError === 'Vui lòng nhập lý do hủy phiếu xuất hủy') && (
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
