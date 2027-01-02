import { useEffect, useLayoutEffect, useMemo, useState, useCallback } from 'react'
import {
  Add as AddIcon,
  Inventory as InventoryIcon,
  TableChart as ExcelIcon,
} from '@mui/icons-material'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  MenuItem,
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
  Tooltip,
  Typography,
} from '@mui/material'
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import { useTableSort } from '../../hooks/useTableSort'
import PortalLayout from '../../components/layout/PortalLayout'
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import DotStatus from '../../components/common/DotStatus'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import ViewModeToggle, { runViewModeTransition, toViewTransitionId, usePersistedViewMode } from '../../components/common/ViewModeToggle'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import {
  getComponentImage,
  getComponentShortCode,
  getComponentStockSummary,
  getDisplayCode,
  normalizeSearchText,
} from './componentHelpers'
import ComponentReceiptCell from './ComponentReceiptCell'
import {
  applyReceivedFilter,
  JUST_CREATED_OPTION,
  receiptByComponent,
  receivedAmount,
  receivedQuantity,
  RECEIVED_OPTIONS,
} from './receivedFilter'
import { formatVietnamDateTime } from '../../utils/dateFormatting'
import { useEntityChanged } from '../../hooks/useEntityChanged'

const TRACKING_TYPE_OPTIONS = [
  { value: '', label: 'Tất cả loại quản lý' },
  { value: 'HIGH_VALUE', label: 'Giá trị cao', short: 'Giá trị cao' },
  { value: 'CONSUMABLE', label: 'Tiêu hao', short: 'Tiêu hao' },
  { value: 'REUSABLE', label: 'Tái sử dụng', short: 'Tái sử dụng' },
]
const EMPTY_COMPONENTS = []
const COMPONENT_CARD_SIZE = { xs: 12, sm: 6, md: 4, lg: 3 }

export default function Components() {
  const { user, hasRole } = useAuth()
  const canManage =
    user?.roleLabel === 'ADMIN' ||
    user?.roleLabel === 'INVENTORYMANAGER' ||
    hasRole?.('Admin') ||
    hasRole?.('InventoryManager')
  const isLabStaff = !canManage && (user?.roleLabel === 'LABSTAFF' || hasRole?.('LabStaff'))

  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const roomFilter = searchParams.get('room') || ''
  const [receipts, setReceipts] = useState([])
  const [receiptDetail, setReceiptDetail] = useState(null)
  const [inventory, setInventory] = useState(null)
  const [categories, setCategories] = useState([])
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [viewMode, setViewMode] = usePersistedViewMode('sk_view_components', 'table')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(
    location.state?.createdComponentName
      ? `Đã lưu "${location.state.createdComponentName}". Tồn kho chưa thay đổi.`
      : ''
  )

  useLayoutEffect(() => {
    if (navigationType === 'PUSH') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [navigationType])

  // Dữ liệu đổi ở nơi khác (người khác thao tác) thì tự tải lại, không cần F5
  const [liveKey, setLiveKey] = useState(0)
  const bumpLive = useCallback(() => setLiveKey((key) => key + 1), [])
  useEntityChanged(bumpLive)

  const [allLabRooms, setAllLabRooms] = useState(null)
  const myRooms = useMemo(() => (allLabRooms || []).filter((room) => room.isMine), [allLabRooms])

  useEffect(() => {
    let active = true
    inventoryService.getCategories()
      .then((items) => {
        if (active) setCategories(items)
      })
      .catch(() => {})
    inventoryService.getLabRooms()
      .then((rooms) => {
        if (active) setAllLabRooms(rooms)
      })
      .catch(() => {
        if (active) setAllLabRooms((rooms) => rooms ?? [])
      })
    return () => {
      active = false
    }
  }, [liveKey])

  const activeRoomId = useMemo(() => {
    if (isLabStaff && myRooms.length === 1) {
      return myRooms[0].roomId
    }
    if (roomFilter && roomFilter !== 'unassigned') {
      const matched = allLabRooms?.find((r) => r.roomCode === roomFilter)
      return matched?.roomId || ''
    }
    return ''
  }, [isLabStaff, myRooms, roomFilter, allLabRooms])

  const waitingForRooms = allLabRooms === null && (isLabStaff || Boolean(roomFilter && roomFilter !== 'unassigned'))
  const hasNoAssignedLabs = isLabStaff && allLabRooms !== null && myRooms.length === 0
  const hasInventoryForRoom = inventory?.roomId === activeRoomId
  const components = !waitingForRooms && hasInventoryForRoom ? inventory.items : EMPTY_COMPONENTS
  const inventoryError = !waitingForRooms && hasInventoryForRoom ? inventory.error : ''
  const inventoryLoading = waitingForRooms || (!hasNoAssignedLabs && !hasInventoryForRoom)

  useEffect(() => {
    if (waitingForRooms || hasNoAssignedLabs) return undefined
    let active = true
    const params = activeRoomId
      ? { page: 1, size: 1000, roomId: activeRoomId }
      : { page: 1, size: 1000 }
    inventoryService
      .getComponents(params)
      .then((items) => {
        if (active) setInventory({ roomId: activeRoomId, items, error: '' })
      })
      .catch((loadError) => {
        if (!active) return
        setInventory((previous) => ({
          roomId: activeRoomId,
          items: previous?.roomId === activeRoomId ? previous.items : EMPTY_COMPONENTS,
          error: extractErrorMessage(loadError, 'Không thể tải danh sách linh kiện.'),
        }))
      })
    return () => {
      active = false
    }
  }, [liveKey, waitingForRooms, hasNoAssignedLabs, activeRoomId])

  // Ô lọc "Mới nhập" nằm trên đường dẫn để bấm từ phiếu nhập sang và tải lại trang vẫn giữ
  const createdIds = useMemo(() => location.state?.createdIds || [], [location.state])
  const receivedOptions = createdIds.length > 0 ? [...RECEIVED_OPTIONS, JUST_CREATED_OPTION] : RECEIVED_OPTIONS
  const receivedParam = searchParams.get('received') || ''
  const receivedFilter = canManage && receivedOptions.some((o) => o.value === receivedParam) ? receivedParam : ''
  const receiptId = receivedFilter === 'receipt' ? searchParams.get('receipt') || '' : ''
  const showsReceipt = ['today', '7', '30', 'receipt'].includes(receivedFilter)
  const showsCreatedAt = ['none', 'created'].includes(receivedFilter)
  const loading = inventoryLoading || Boolean(receiptId && receiptDetail?.requestedId !== receiptId)

  const setReceivedFilter = (received, receipt = '') => {
    const next = new URLSearchParams(searchParams)
    next.delete('received')
    next.delete('receipt')
    if (received) next.set('received', received)
    if (receipt) next.set('receipt', receipt)
    setSearchParams(next, { replace: true, state: location.state })
    setPage(0)
  }

  useEffect(() => {
    if (receivedFilter !== 'receipt') return undefined
    let active = true
    inventoryService
      .getStockReceipts()
      .then((items) => {
        const usable = items.filter((r) => r.status === 'Completed')
        usable.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        if (active) setReceipts(usable)
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải danh sách phiếu nhập.'))
      })
    return () => {
      active = false
    }
  }, [receivedFilter])

  useEffect(() => {
    if (!receiptId) return undefined
    let active = true
    inventoryService
      .getStockReceipt(receiptId)
      .then((data) => {
        if (active) setReceiptDetail({ requestedId: receiptId, data })
      })
      .catch((loadError) => {
        if (!active) return
        setReceiptDetail({ requestedId: receiptId, data: null })
        setError(extractErrorMessage(loadError, 'Không thể tải phiếu nhập.'))
      })
    return () => {
      active = false
    }
  }, [receiptId])

  // Danh sách danh mục duy nhất cho bộ lọc phân loại linh kiện
  const categoryOptions = useMemo(() => {
    const map = new Map()
    categories.forEach((c) => {
      const id = c.categoryId || c.id
      const name = c.categoryName || c.name
      if (id && name) map.set(id, name)
    })
    components.forEach((c) => {
      const id = c.categoryId || c.CategoryId
      const name = c.categoryName
      if (id && name && !map.has(id)) map.set(id, name)
    })
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [categories, components])

  const assignedRoomCodes = useMemo(
    () => myRooms.map((r) => r.roomCode).filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi')),
    [myRooms]
  )
  const showRoomColumn = !isLabStaff || assignedRoomCodes.length > 1
  const columnCount = 12 + Number(showRoomColumn) + Number(canManage) + Number(showsReceipt) + Number(showsCreatedAt)

  const scopedComponents = useMemo(() => {
    if (!isLabStaff) return components
    if (assignedRoomCodes.length === 0) return []
    return components.filter((c) => (c.roomCodes || []).some((code) => assignedRoomCodes.includes(code)))
  }, [components, isLabStaff, assignedRoomCodes])

  const roomOptions = useMemo(() => {
    if (isLabStaff) return assignedRoomCodes
    const codes = new Set()
    if (roomFilter) codes.add(roomFilter)
    components.forEach((c) => {
      ;(c.roomCodes || []).forEach((code) => {
        if (code) codes.add(code)
      })
    })
    return Array.from(codes).sort((a, b) => a.localeCompare(b, 'vi'))
  }, [components, roomFilter, isLabStaff, assignedRoomCodes])

  const handleQueryChange = (event) => {
    setQuery(event.target.value)
    setPage(0)
  }

  const handleCategoryFilterChange = (value) => {
    runViewModeTransition(() => {
      setCategoryFilter(value)
      setPage(0)
    })
  }

  const handleTypeFilterChange = (value) => {
    runViewModeTransition(() => {
      setTypeFilter(value)
      setPage(0)
    })
  }

  const handleRoomFilterChange = (value) => {
    runViewModeTransition(() => {
      const next = new URLSearchParams(searchParams)
      if (value) next.set('room', value)
      else next.delete('room')
      setSearchParams(next, { replace: true, state: location.state })
      setPage(0)
    })
  }

  const handleChangePage = (_event, newPage) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10))
    setPage(0)
  }

  const [stockCardFilter, setStockCardFilter] = useState('') // '' | 'borrowable' | 'reserved' | 'borrowed' | 'damagedOrLost'
  const filtered = useMemo(() => {
    const normQuery = normalizeSearchText(query)
    const receiptLines = receiptByComponent(receiptDetail?.requestedId === receiptId ? receiptDetail.data : null)
    return applyReceivedFilter(scopedComponents, receivedFilter, { receiptLines, createdIds }).filter((component) => {
      if (stockCardFilter) {
        const showDamagedOrLost = stockCardFilter === 'damagedOrLost'
        if (component.trackingType === 'CONSUMABLE' && (stockCardFilter === 'borrowed' || showDamagedOrLost)) return false
        const stock = getComponentStockSummary(component)
        const quantity = showDamagedOrLost ? stock.damaged + stock.lost : stock[stockCardFilter]
        if (quantity <= 0) return false
      }
      // 1. Lọc theo Danh mục linh kiện
      if (categoryFilter) {
        const compCatId = component.categoryId || component.CategoryId || ''
        if (compCatId !== categoryFilter && component.categoryName !== categoryFilter) {
          return false
        }
      }

      // 2. Lọc theo Loại quản lý (HIGH_VALUE / CONSUMABLE / REUSABLE)
      if (typeFilter) {
        const cType = String(component.trackingType || '').toUpperCase()
        if (cType !== typeFilter.toUpperCase()) return false
      }

      // 2b. Lọc theo Phòng lab
      if (roomFilter && !(component.roomCodes || []).includes(roomFilter)) {
        return false
      }

      // 3. Tìm kiếm không dấu theo tên, mã hệ thống, mã viết tắt kiểu thuốc y tế, danh mục, hãng SX
      if (normQuery) {
        const shortCode = getComponentShortCode(component)
        const searchTarget = normalizeSearchText(
          `${component.componentName || ''} ${component.componentCode || ''} ${shortCode} ${component.categoryName || ''} ${component.manufacturer || ''} ${component.trackingType || ''}`
        )
        if (!searchTarget.includes(normQuery)) return false
      }

      return true
    })
  }, [scopedComponents, categoryFilter, typeFilter, roomFilter, query, receivedFilter, receiptId, receiptDetail, createdIds, stockCardFilter])

  const componentSortAccessors = useMemo(() => ({
    name: (c) => c.componentName || '',
    category: (c) => c.categoryName || '',
    trackingType: (c) => c.trackingType || '',
    room: (c) => (Array.isArray(c.roomCodes) && c.roomCodes[0]) || c.roomCode || '',
    total: { get: (c) => getComponentStockSummary(c).total, type: 'number' },
    borrowed: { get: (c) => getComponentStockSummary(c).borrowed, type: 'number' },
    damaged: { get: (c) => getComponentStockSummary(c).damaged, type: 'number' },
    lost: { get: (c) => getComponentStockSummary(c).lost, type: 'number' },
    reserved: { get: (c) => getComponentStockSummary(c).reserved, type: 'number' },
    borrowable: { get: (c) => getComponentStockSummary(c).borrowable, type: 'number' },
    minStock: { get: (c) => c.minStockLevel ?? c.minStock ?? 0, type: 'number' },
    status: (c) => (getComponentStockSummary(c).borrowable > 0 ? 'available' : 'out'),
  }), [])

  const { sortedRows: sortedFiltered, getSortProps } = useTableSort(
    filtered,
    componentSortAccessors,
    { defaultBy: null, onSortChange: () => setPage(0) }
  )

  const currentPage = Math.min(page, Math.max(0, Math.ceil(sortedFiltered.length / rowsPerPage) - 1))
  const paginatedRows = useMemo(() => {
    const start = currentPage * rowsPerPage
    return sortedFiltered.slice(start, start + rowsPerPage)
  }, [sortedFiltered, currentPage, rowsPerPage])

  const shownReceipts = showsReceipt ? filtered.map((component) => component.shownReceipt).filter(Boolean) : []
  const loadingReceiptSummary = showsReceipt && loading && (receivedFilter !== 'receipt' || Boolean(receiptId))

  const stockTotals = scopedComponents.reduce((totals, component) => {
    const stock = getComponentStockSummary(component)
    totals.total += stock.total
    totals.borrowable += stock.borrowable
    totals.reserved += stock.reserved
    if (component.trackingType !== 'CONSUMABLE') {
      totals.borrowed += stock.borrowed
      totals.damaged += stock.damaged
      totals.lost += stock.lost
    }
    return totals
  }, { total: 0, borrowable: 0, reserved: 0, borrowed: 0, damaged: 0, lost: 0 })

  return (
    <PortalLayout
      headerTitle="Quản lý linh kiện"
      headerSubtitle={
        canManage
          ? 'Danh mục linh kiện, mã viết tắt tra cứu nhanh và tồn kho hiện tại'
          : 'Tra cứu thông tin linh kiện phục vụ môn học và đồ án'
      }
    >
      <>
        {(error || inventoryError) && <Alert severity="error" sx={{ mb: 2 }}>{error || inventoryError}</Alert>}
        {notice && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>
            {notice}
          </Alert>
        )}

        <SummaryStatCards
          size="medium"
          columns={6}
          items={[
            {
              label: 'Tổng linh kiện',
              value: scopedComponents.length,
              color: '#245B8E',
              active: stockCardFilter === '',
              onClick: () => {
                setStockCardFilter('')
                setPage(0)
              },
            },
            { label: 'Tổng tồn kho', value: stockTotals.total.toLocaleString('vi-VN'), color: '#245B8E' },
            {
              label: 'Có thể mượn',
              value: stockTotals.borrowable.toLocaleString('vi-VN'),
              color: '#15803d',
              active: stockCardFilter === 'borrowable',
              onClick: () => {
                setStockCardFilter((prev) => (prev === 'borrowable' ? '' : 'borrowable'))
                setPage(0)
              },
            },
            {
              label: 'Đang giữ chỗ',
              value: stockTotals.reserved.toLocaleString('vi-VN'),
              color: stockTotals.reserved > 0 ? '#B45309' : undefined,
              active: stockCardFilter === 'reserved',
              onClick: () => {
                setStockCardFilter((prev) => (prev === 'reserved' ? '' : 'reserved'))
                setPage(0)
              },
            },
            {
              label: 'Đang được mượn',
              value: stockTotals.borrowed.toLocaleString('vi-VN'),
              color: stockTotals.borrowed > 0 ? '#1F3A5F' : undefined,
              active: stockCardFilter === 'borrowed',
              onClick: () => {
                setStockCardFilter((prev) => (prev === 'borrowed' ? '' : 'borrowed'))
                setPage(0)
              },
            },
            {
              label: 'Hỏng / Mất',
              value: `${stockTotals.damaged.toLocaleString('vi-VN')} / ${stockTotals.lost.toLocaleString('vi-VN')}`,
              color: stockTotals.lost > 0 ? '#9C3434' : stockTotals.damaged > 0 ? '#B45309' : undefined,
              active: stockCardFilter === 'damagedOrLost',
              onClick: () => {
                setStockCardFilter((prev) => (prev === 'damagedOrLost' ? '' : 'damagedOrLost'))
                setPage(0)
              },
            },
          ]}
        />

        <Box
          sx={{
            p: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            flexWrap: 'wrap',
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '6px 6px 0 0',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
            <Typography sx={{ fontWeight: 800, color: 'text.primary' }}>Danh sách linh kiện</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'nowrap' }}>
              <ViewModeToggle
                value={viewMode}
                onChange={setViewMode}
                firstMode="table"
                gridLabel="Dạng thẻ"
                tableLabel="Dạng bảng"
                ariaLabel="Kiểu hiển thị linh kiện"
                height={38}
              />
              {canManage && (
                <>
                  <Button
                    startIcon={<ExcelIcon />}
                    variant="outlined"
                    onClick={() => navigate('/class-setup/admin/components/import')}
                    sx={{
                      textTransform: 'none',
                      fontWeight: 700,
                      borderColor: '#16a34a',
                      color: '#15803d',
                      whiteSpace: 'nowrap',
                      '&:hover': { bgcolor: '#f0fdf4', borderColor: '#15803d' },
                    }}
                  >
                    Nhập từ tệp mẫu
                  </Button>
                  <Button
                    startIcon={<AddIcon />}
                    variant="contained"
                    onClick={() => navigate('/class-setup/admin/components/new')}
                    sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}
                  >
                    Tạo linh kiện
                  </Button>
                </>
              )}
            </Box>
          </Box>

          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            {canManage && (
              <TextField
                select
                size="small"
                label="Mới nhập"
                value={receivedFilter}
                onChange={(e) => setReceivedFilter(e.target.value)}
                slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                sx={{ minWidth: 185 }}
              >
                {receivedOptions.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {receivedFilter === 'receipt' && (
              <Autocomplete
                size="small"
                options={receipts}
                value={receipts.find((r) => r.receiptId === receiptId) || null}
                onChange={(_event, receipt) => setReceivedFilter('receipt', receipt?.receiptId)}
                getOptionKey={(receipt) => receipt.receiptId}
                getOptionLabel={(receipt) =>
                  `${receipt.receiptCode} · ${receipt.supplierName} · ${formatVietnamDateTime(receipt.createdAt)}`
                }
                isOptionEqualToValue={(a, b) => a.receiptId === b.receiptId}
                noOptionsText="Không có phiếu nhập"
                renderInput={(params) => <TextField {...params} label="Phiếu nhập" placeholder="Chọn phiếu" />}
                sx={{ minWidth: { xs: 260, sm: 340 } }}
              />
            )}
            <TextField
              select
              size="small"
              label="Phân loại danh mục"
              value={categoryFilter}
              onChange={(e) => handleCategoryFilterChange(e.target.value)}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
              sx={{ minWidth: 185 }}
            >
              <MenuItem value="">Tất cả danh mục</MenuItem>
              {categoryOptions.map((cat) => (
                <MenuItem key={cat.id} value={cat.id}>
                  {cat.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Lọc theo loại"
              value={typeFilter}
              onChange={(e) => handleTypeFilterChange(e.target.value)}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
              sx={{ minWidth: 185 }}
            >
              {TRACKING_TYPE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </TextField>
            {isLabStaff && waitingForRooms ? (
              <Skeleton variant="rounded" width={150} height={36} />
            ) : isLabStaff && assignedRoomCodes.length === 1 ? (
              <Chip
                size="small"
                variant="outlined"
                label={`Phòng lab: ${assignedRoomCodes[0]}`}
                sx={{ fontWeight: 700, height: 36, px: 0.75, borderColor: 'divider' }}
              />
            ) : (
              <TextField
                select
                size="small"
                label="Phòng lab"
                value={roomFilter}
                onChange={(e) => handleRoomFilterChange(e.target.value)}
                slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                sx={{ minWidth: 150 }}
              >
                <MenuItem value="">{isLabStaff ? 'Các lab phụ trách' : 'Tất cả phòng lab'}</MenuItem>
                {roomOptions.map((code) => (
                  <MenuItem key={code} value={code}>
                    {code}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <TextField
              size="small"
              value={query}
              onChange={handleQueryChange}
              placeholder="Tìm tên, mã, viết tắt..."
              sx={{ minWidth: { xs: '100%', sm: 220 }, flex: { sm: 1 } }}
            />
          </Box>
        </Box>

        {(loadingReceiptSummary || shownReceipts.length > 0) && (
          <Alert severity="info" sx={{ borderRadius: 0, border: '1px solid #d8dced', borderTop: 0 }}>
            {loadingReceiptSummary ? 'Đang tải số liệu nhập kho...' : (
              <>
                <strong>{shownReceipts.length}</strong> linh kiện · nhập{' '}
                <strong>{shownReceipts.reduce((sum, r) => sum + receivedQuantity(r), 0).toLocaleString('vi-VN')}</strong> đơn vị · thành tiền{' '}
                <strong>{shownReceipts.reduce((sum, r) => sum + receivedAmount(r), 0).toLocaleString('vi-VN')} ₫</strong>
                {receivedFilter !== 'receipt' && ' (tính phiếu gần nhất của mỗi linh kiện)'}
              </>
            )}
          </Alert>
        )}

        {viewMode === 'grid' ? (
          <Box sx={{ p: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderTop: 0 }}>
            {loading ? (
              <Grid container spacing={2}>
                {Array.from({ length: rowsPerPage }).map((_, idx) => (
                  <Grid key={`comp-sk-${idx}`} size={COMPONENT_CARD_SIZE}>
                    <Card variant="outlined" sx={{ borderColor: 'divider', overflow: 'hidden' }}>
                      <Skeleton variant="rectangular" height={155} animation="wave" />
                      <CardContent sx={{ p: 1.75, minHeight: canManage ? 158 : 126 }}>
                        <Skeleton variant="text" width="80%" animation="wave" />
                        <Skeleton variant="text" width="50%" animation="wave" />
                        <Skeleton variant="text" width="65%" animation="wave" />
                      </CardContent>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            ) : filtered.length === 0 ? (
              <Box sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>
                {receivedFilter === 'receipt' && !receiptId
                  ? 'Chọn phiếu nhập để xem linh kiện của phiếu.'
                  : 'Không có linh kiện phù hợp với bộ lọc.'}
              </Box>
            ) : (
              <Grid container spacing={2}>
                {paginatedRows.map((component) => {
                  const imgUrl = getComponentImage(component)
                  const stock = getComponentStockSummary(component)
                  const unit = String(component.unit || 'cái').trim().toLowerCase()
                  const labs = (component.roomCodes || []).join(', ')
                  return (
                    <Grid key={component.componentId} size={COMPONENT_CARD_SIZE}>
                      <Card
                        variant="outlined"
                        onClick={() => navigate(`/components/${component.componentId}`, { state: { component } })}
                        sx={{
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          cursor: 'pointer',
                          borderColor: 'divider',
                          overflow: 'hidden',
                          viewTransitionName: toViewTransitionId('comp-item', component.componentId),
                          transition: 'border-color 0.16s, transform 0.16s',
                          '&:hover': { borderColor: 'primary.main', transform: 'translateY(-2px)' },
                        }}
                      >
                        <Box
                          sx={{
                            height: 155,
                            bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#121215' : '#F8FAFC'),
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            p: 1.5,
                            borderBottom: '1px solid',
                            borderColor: 'divider',
                            position: 'relative',
                          }}
                        >
                          {imgUrl ? (
                            <Box
                              component="img"
                              src={imgUrl}
                              alt={component.componentName}
                              loading="lazy"
                              sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                            />
                          ) : (
                            <InventoryIcon sx={{ fontSize: 44, color: 'text.disabled' }} />
                          )}
                        </Box>
                        <CardContent sx={{ p: 1.75, flex: 1, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 0.75 }}>
                            <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 700 }}>
                              {getDisplayCode(component)}
                            </Typography>
                            <TrackingTypeBadge type={component.trackingType} />
                          </Box>
                          <Typography sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary', lineHeight: 1.35 }}>
                            {component.componentName}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {[component.categoryName, labs].filter(Boolean).join(' · ') || '—'}
                          </Typography>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mt: 'auto', pt: 1, borderTop: '1px dashed', borderColor: 'divider' }}>
                            <Chip
                              size="small"
                              color={stock.borrowable > 0 ? 'success' : 'default'}
                              label={`Khả dụng: ${stock.borrowable.toLocaleString('vi-VN')} ${unit}`}
                              sx={{ fontSize: 11 }}
                            />
                            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                              Tổng: {stock.total.toLocaleString('vi-VN')}
                            </Typography>
                          </Box>
                          {canManage && (
                            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5, pt: 0.25 }} onClick={(e) => e.stopPropagation()}>
                              <Button
                                size="small"
                                color="inherit"
                                onClick={() => navigate(`/class-setup/admin/components/${component.componentId}/edit`)}
                                sx={{ textTransform: 'none', fontWeight: 600, minWidth: 0, px: 1, color: 'text.secondary' }}
                              >
                                Sửa
                              </Button>
                            </Box>
                          )}
                        </CardContent>
                      </Card>
                    </Grid>
                  )
                })}
              </Grid>
            )}
          </Box>
        ) : (
        <TableContainer sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderTop: 0, ...(loading && { overflowY: 'hidden' }) }}>
          <Table
            size="small"
            sx={{
              '& th, & td': { px: 0.75, py: 0.85, fontSize: 12.5 },
              ...(loading && { '& tbody td': { height: 50.5 } }),
              '& .MuiTableSortLabel-icon': { fontSize: 14, ml: 0.2 },
              '& .MuiTableCell-head.MuiTableCell-alignCenter .MuiTableSortLabel-root': {
                position: 'relative',
                px: '18px',
                '& .MuiTableSortLabel-icon': {
                  position: 'absolute',
                  insetBlock: 0,
                  insetInlineEnd: 0,
                  m: 0,
                  marginBlock: 'auto',
                },
              },
            }}
          >
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell sx={{ fontWeight: 700, color: 'text.secondary', width: 32 }}>#</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>
                  <TableSortLabel {...getSortProps('name')}>Linh kiện</TableSortLabel>
                </TableCell>
                {showsReceipt && (
                  <TableCell sx={{ fontWeight: 700 }}>
                    {receivedFilter === 'receipt' ? 'Nhập theo phiếu' : 'Nhập gần nhất'}
                  </TableCell>
                )}
                {showsCreatedAt && <TableCell sx={{ fontWeight: 700 }}>Ngày khai báo</TableCell>}
                <TableCell sx={{ fontWeight: 700 }}>
                  <TableSortLabel {...getSortProps('category')}>Danh mục</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('trackingType')}>Loại</TableSortLabel>
                </TableCell>
                {showRoomColumn && (
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getSortProps('room')}>Phòng lab</TableSortLabel>
                  </TableCell>
                )}
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('total', 'desc')}>Tồn</TableSortLabel>
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('borrowed', 'desc')}>Mượn</TableSortLabel>
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('damaged', 'desc')}>Hỏng</TableSortLabel>
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('lost', 'desc')}>Mất</TableSortLabel>
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('reserved', 'desc')}>Giữ chỗ</TableSortLabel>
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('borrowable', 'desc')}>Khả dụng</TableSortLabel>
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('minStock', 'desc')}>Tối thiểu</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getSortProps('status')}>Trạng thái</TableSortLabel>
                </TableCell>
                {canManage && (
                  <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Thao tác
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableSkeletonRows columns={columnCount} rows={rowsPerPage} />
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columnCount} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    {receivedFilter === 'receipt' && !receiptId
                      ? 'Chọn phiếu nhập để xem linh kiện của phiếu.'
                      : 'Không có linh kiện phù hợp với bộ lọc.'}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRows.map((component, rowIndex) => {
                  return (
                    <TableRow
                      key={component.componentId}
                      hover
                      onClick={() => navigate(`/components/${component.componentId}`, { state: { component } })}
                      sx={{
                        cursor: 'pointer',
                        animation: 'none !important',
                        viewTransitionName: toViewTransitionId('comp-item', component.componentId),
                      }}
                    >
                      <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>
                        {currentPage * rowsPerPage + rowIndex + 1}
                      </TableCell>
                      <TableCell sx={{ minWidth: 130, maxWidth: 180 }}>
                        <Typography sx={{ fontWeight: 600, fontSize: 13, color: 'text.primary', lineHeight: 1.3 }}>
                          {component.componentName}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 700, fontSize: 11 }}>
                          {getDisplayCode(component)}
                        </Typography>
                      </TableCell>
                      {showsReceipt && (
                        <TableCell>
                          <ComponentReceiptCell receipt={component.shownReceipt} unit={component.unit} />
                        </TableCell>
                      )}
                      {showsCreatedAt && <TableCell>{formatVietnamDateTime(component.createdAt)}</TableCell>}
                      <TableCell
                        title={component.categoryName || ''}
                        sx={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'text.secondary', fontSize: 12.5 }}
                      >
                        {component.categoryName || '—'}
                      </TableCell>
                      <TableCell>
                        <TrackingTypeBadge type={component.trackingType} />
                      </TableCell>
                      {showRoomColumn && (
                        <TableCell>
                          {component.roomCodes?.length > 0 ? (() => {
                            const orderedCodes = roomFilter
                              ? [...component.roomCodes].sort((a, b) => (a === roomFilter ? -1 : b === roomFilter ? 1 : 0))
                              : component.roomCodes
                            const visibleCodes = orderedCodes.slice(0, 1)
                            const extraCount = orderedCodes.length - visibleCodes.length
                            return (
                              <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="nowrap">
                                {visibleCodes.map((code) => (
                                  <Chip key={code} label={code} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                                ))}
                                {extraCount > 0 && (
                                  <Tooltip title={orderedCodes.join(', ')} arrow>
                                    <Chip
                                      label={`+${extraCount}`}
                                      size="small"
                                      color="primary"
                                      variant="outlined"
                                      sx={{ fontSize: 11, height: 22, fontWeight: 700, cursor: 'default' }}
                                    />
                                  </Tooltip>
                                )}
                              </Stack>
                            )
                          })() : '—'}
                        </TableCell>
                      )}
                      {(() => {
                        const stock = getComponentStockSummary(component)
                        return (
                          <>
                            <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                              {stock.total.toLocaleString('vi-VN')}
                              {component.unit ? ` ${String(component.unit).trim().toLowerCase()}` : ''}
                            </TableCell>
                            <TableCell align="center" sx={{ color: 'text.secondary' }}>
                              {component.trackingType === 'CONSUMABLE'
                                ? '—'
                                : stock.borrowed.toLocaleString('vi-VN')}
                            </TableCell>
                            <TableCell
                              align="center"
                              sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: stock.damaged > 0 ? 'error.main' : 'text.secondary' }}
                            >
                              {component.trackingType === 'CONSUMABLE'
                                ? '—'
                                : stock.damaged.toLocaleString('vi-VN')}
                            </TableCell>
                            <TableCell
                              align="center"
                              sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: stock.lost > 0 ? 'error.main' : 'text.secondary' }}
                            >
                              {component.trackingType === 'CONSUMABLE' ? (
                                '—'
                              ) : stock.lost > 0 ? (
                                <Tooltip title="Mất (chờ xuất hủy)" arrow>
                                  <span>{stock.lost.toLocaleString('vi-VN')}</span>
                                </Tooltip>
                              ) : (
                                '0'
                              )}
                            </TableCell>
                            <TableCell align="center" sx={{ fontWeight: 700, color: stock.reserved > 0 ? 'warning.main' : 'text.secondary' }}>
                              {stock.reserved.toLocaleString('vi-VN')}
                            </TableCell>
                            <TableCell align="center" sx={{ fontWeight: 700, color: stock.borrowable > 0 ? 'success.main' : 'text.secondary' }}>
                              {stock.borrowable.toLocaleString('vi-VN')}
                            </TableCell>
                          </>
                        )
                      })()}
                      <TableCell align="center" sx={{ color: '#64748b' }}>
                        {component.minStock == null ? '—' : Number(component.minStock).toLocaleString('vi-VN')}
                      </TableCell>
                      <TableCell>
                        {(() => {
                          if (component.isActive === false) {
                            return <DotStatus color="default" label="Ngừng hoạt động" />
                          }
                          const { total: totalQty, available: availQty, borrowable: borrowQty, reserved: reservedQty } =
                            getComponentStockSummary(component)
                          if (availQty > 0 && borrowQty === 0 && reservedQty > 0) {
                            return <DotStatus color="warning" label="Đã giữ chỗ hết" />
                          }
                          if (totalQty > 0 && availQty === 0) {
                            return <DotStatus color="info" label="Cho mượn hết" />
                          }
                          if (availQty === 0) {
                            return <DotStatus color="error" label="Hết hàng" />
                          }
                          if (component.isLowStock) {
                            return <DotStatus color="warning" label="Sắp hết" />
                          }
                          return <DotStatus color="success" label="Còn hàng" />
                        })()}
                      </TableCell>
                      {canManage && (
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                          <Button
                            size="small"
                            onClick={() => navigate(`/class-setup/admin/components/${component.componentId}/edit`)}
                            sx={{ textTransform: 'none', fontWeight: 600, minWidth: 0, px: 1 }}
                          >
                            Sửa
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
        )}

        <TablePagination
          component="div"
          count={filtered.length}
          page={currentPage}
          onPageChange={handleChangePage}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          rowsPerPageOptions={[10, 20, 50, 100]}
          labelRowsPerPage="Số dòng mỗi trang:"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} trên ${count}`}
          sx={{
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderTop: 0,
            borderRadius: '0 0 6px 6px',
          }}
        />
      </>
    </PortalLayout>
  )
}
