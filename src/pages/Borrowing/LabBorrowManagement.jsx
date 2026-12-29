import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Snackbar,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import SearchIcon from '@mui/icons-material/Search'
import CloseIcon from '@mui/icons-material/Close'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import PortalLayout from '../../components/layout/PortalLayout'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import DotStatus from '../../components/common/DotStatus'
import OriginDialog, { getClickOrigin } from '../../components/common/OriginDialog'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import { useTableSort } from '../../hooks/useTableSort'
import IssueBorrowModal from '../../components/borrowing/IssueBorrowModal'
import CreateIssueReportDialog from '../IssueReports/CreateIssueReportDialog'
import { useLabBorrowRequests } from '../../hooks/useLabBorrowRequests'
import { useLabTodo } from '../../hooks/useLabTodoCount'
import { borrowService } from '../../services/borrowService'
import { academicService } from '../../services/academicService'
import { inventoryService } from '../../services/inventoryService'
import { useAuth } from '../../context/AuthContext'
import { extractErrorMessage } from '../../services/api'
import { formatVietnamDate, formatVietnamDateTime } from '../../utils/dateFormatting'
import { getBorrowRequestStatusMeta, getShownPurpose } from './borrowHelpers'
import { labCode, labLabel, labName } from '../../utils/labLabel'
import LabReturnSlips from './LabReturnSlips'
import PickupDateDialog from './PickupDateDialog'
import HandoverPhotos from '../../components/borrowing/HandoverPhotos'
import { IMAGE_ACCEPT, IMAGE_LABEL, isAllowedImage } from '../../utils/imageFile'

const PAGE_SIZE = 20

const ORDER_STATUS_FILTERS = [
  { key: 'ALL', label: 'Tất cả', status: '', overdue: false },
  { key: 'Pending', label: 'Chờ GV duyệt', status: 'Pending', overdue: false },
  { key: 'Approved', label: 'Chờ lab xác nhận', status: 'Approved', overdue: false },
  { key: 'Ready', label: 'Sẵn sàng', status: 'Ready', overdue: false },
  { key: 'Borrowing', label: 'Đang mượn', status: 'Borrowing', overdue: false },
  { key: 'Overdue', label: 'Quá hạn', status: '', overdue: true },
  { key: 'Returned', label: 'Đã trả', status: 'Returned', overdue: false },
  { key: 'ClosedWithLoss', label: 'Đã đóng', status: 'ClosedWithLoss', overdue: false },
  { key: 'Rejected', label: 'Từ chối', status: 'Rejected', overdue: false },
  { key: 'Cancelled', label: 'Đã hủy', status: 'Cancelled', overdue: false },
]

const RETURN_DESK_FILTERS = [
  { key: 'Borrowing', label: 'Đang mượn', status: 'Borrowing', overdue: false },
  { key: 'Overdue', label: 'Quá hạn', status: '', overdue: true },
]

const LEGACY_TABS = { 4: 0, 5: 3 }

function getId(row) {
  return row?.borrowRequestId || row?.id
}

// Ngày hẹn nhận là đầu ngày theo giờ VN (BE lưu dạng UTC); trước thời điểm đó chưa được giao đồ
function isBeforePickupDay(borrowDate) {
  if (!borrowDate) return false
  return new Date() < new Date(borrowDate)
}

function getDaysOverdue(dueDate) {
  if (!dueDate) return 0
  const dateOnly = formatVietnamDate(dueDate)
  if (dateOnly === '—') return 0
  const [day, month, year] = dateOnly.split('/').map(Number)
  if (!year || !month || !day) return 0
  const due = new Date(year, month - 1, day)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.max(0, Math.floor((today - due) / 86400000))
}

function isOverdue(request) {
  return Boolean(request?.isOverdue) || request?.status === 'Overdue'
}

function isPendingReplacement(item, requestStatus) {
  return ['Borrowing', 'Overdue'].includes(requestStatus) && item.status === 'Pending'
}

function isLentUnit(item, requestStatus) {
  return ['Borrowing', 'Overdue'].includes(requestStatus) && item.status === 'Issued' && Boolean(item.itemCode)
}

function getItemStatusInfo(item, requestStatus) {
  const isConsum = String(item.trackingType || '').toLowerCase() === 'consumable'
  const isReturned = Boolean(item.returnedAt) ||
    ['returned', 'đã trả'].includes(String(item.status || '').toLowerCase())

  // 1. Nếu đã trả
  if (isReturned) {
    const condition = String(item.condition || item.returnCondition || '').toLowerCase()
    if (condition === 'damaged' || condition === 'hỏng hóc') {
      return {
        label: 'Hư hỏng',
        bgcolor: '#fee2e2',
        textColor: '#dc2626',
      }
    }
    if (condition === 'lost' || condition === 'bị mất') {
      return {
        label: 'Bị mất',
        bgcolor: '#fee2e2',
        textColor: '#dc2626',
      }
    }
    if (isConsum && Number(item.returnedQuantity || 0) < Number(item.quantity || 0)) {
      return {
        label: `Đã trả ${Number(item.returnedQuantity || 0)}/${item.quantity}, còn lại đã dùng`,
        bgcolor: '#dcfce7',
        textColor: '#15803d',
      }
    }
    return {
      label: 'Đã trả',
      bgcolor: '#dcfce7',
      textColor: '#15803d',
    }
  }

  // 2. Vật tư tiêu hao (consumable)
  if (isConsum) {
    const returnedQty = Number(item.returnedQuantity || 0)
    const totalQty = Number(item.quantity || 0)
    if (totalQty > 0 && returnedQty >= totalQty) {
      return {
        label: 'Đã trả',
        bgcolor: '#dcfce7',
        textColor: '#15803d',
      }
    }
    if (returnedQty > 0) {
      return {
        label: `Đã trả ${returnedQty}/${totalQty}`,
        bgcolor: '#e0f2fe',
        textColor: '#0369a1',
      }
    }
  }

  // 3. Con thay thế thêm vào đơn đang mượn, chưa giao
  if (isPendingReplacement(item, requestStatus)) {
    return {
      label: 'Thiết bị thay thế, chờ giao',
      bgcolor: '#e0f2fe',
      textColor: '#0369a1',
    }
  }

  // Đơn đang mượn hoặc quá hạn mà chưa trả
  if (['Borrowing', 'Overdue'].includes(requestStatus)) {
    return {
      label: 'Đang mượn',
      bgcolor: '#fffbeb',
      textColor: '#b45309',
    }
  }

  // 4. Toàn bộ đơn đã trả
  if (requestStatus === 'Returned') {
    return {
      label: 'Đã trả',
      bgcolor: '#dcfce7',
      textColor: '#15803d',
    }
  }

  // 5. Đơn sẵn sàng nhận linh kiện
  if (requestStatus === 'Ready') {
    return {
      label: 'Sẵn sàng',
      bgcolor: '#dcfce7',
      textColor: '#15803d',
    }
  }

  // 6. Đơn đã duyệt nhưng chưa giao
  if (requestStatus === 'Approved') {
    return {
      label: 'Chờ giao',
      bgcolor: '#f1f5f9',
      textColor: '#475569',
    }
  }

  // 7. Theo item.status hoặc mặc định Chờ giao
  const normStatus = String(item.status || '').toLowerCase()
  if (['damaged', 'hỏng hóc'].includes(normStatus)) {
    return { label: 'Hỏng hóc', bgcolor: '#fee2e2', textColor: '#dc2626' }
  }
  if (['lost', 'bị mất'].includes(normStatus)) {
    return { label: 'Bị mất', bgcolor: '#fee2e2', textColor: '#dc2626' }
  }
  if (['chưa trả', 'notreturned', 'borrowing', 'đang mượn', 'issued', 'đã giao'].includes(normStatus)) {
    return { label: 'Đang mượn', bgcolor: '#fffbeb', textColor: '#b45309' }
  }
  if (['pending', 'chờ giao'].includes(normStatus)) {
    return { label: 'Chờ giao', bgcolor: '#f1f5f9', textColor: '#475569' }
  }

  return {
    label: item.status || 'Chờ giao',
    bgcolor: '#f1f5f9',
    textColor: '#475569',
  }
}

// Tab Đơn mượn mở sẵn "Chờ lab xác nhận": việc lab cần làm trước là nhận các đơn GV vừa duyệt
/** Tên tab kèm số đỏ: số việc lab cần làm ở tab đó. */
function TabLabel({ text, count }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      {text}
      {count > 0 && (
        <Box component="span" sx={{ bgcolor: '#dc2626', color: '#fff', borderRadius: '999px', fontSize: 11, fontWeight: 700, lineHeight: '18px', minWidth: 18, px: 0.5, textAlign: 'center' }}>
          {count > 99 ? '99+' : count}
        </Box>
      )}
    </Box>
  )
}

const STATUS_BY_TAB = { 0: '', 2: 'Ready', 3: 'Borrowing' }

export default function LabBorrowManagement() {
  const location = useLocation()
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const isLabStaff = hasRole?.('LabStaff') && !hasRole?.('Admin')
  const params = new URLSearchParams(location.search)
  const initialFilter = ORDER_STATUS_FILTERS.find((option) => option.key === params.get('status'))
  const initialTab = LEGACY_TABS[location.state?.tab] ?? location.state?.tab ?? (initialFilter?.key === 'Ready' ? 2 : 0)
  const [status, setStatus] = useState(initialFilter?.status ?? STATUS_BY_TAB[initialTab] ?? '')
  const [overdueFilter, setOverdueFilter] = useState(initialFilter?.overdue ?? false)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [semesters, setSemesters] = useState([])
  const [myRooms, setMyRooms] = useState([])
  const [page, setPage] = useState(1)
  const [showReturnSlipsOnly, setShowReturnSlipsOnly] = useState(initialTab === 3)

  useEffect(() => {
    academicService
      .getSemesters()
      .then((list) => setSemesters(Array.isArray(list) ? list : list?.items || []))
      .catch(() => setSemesters([]))
  }, [])

  useEffect(() => {
    if (!isLabStaff) return undefined
    let active = true
    inventoryService
      .getLabRooms()
      .then((rooms) => {
        if (!active) return
        const list = Array.isArray(rooms) ? rooms : rooms?.items || []
        setMyRooms(list.filter((r) => r.isMine))
      })
      .catch(() => {
        if (active) setMyRooms([])
      })
    return () => { active = false }
  }, [isLabStaff])

  const hideLabColumn = isLabStaff && myRooms.length === 1

  const {
    requests,
    requestResult,
    loading,
    error,
    realtimeUnavailable,
    refresh,
  } = useLabBorrowRequests({ status, overdue: overdueFilter, semesterId: semesterId || undefined, search, page, size: PAGE_SIZE })

  // Đơn mới tới lab = GV đã duyệt, lab chưa xác nhận: hiện số trên nút lọc và chữ "Mới" trên từng dòng
  const todo = useLabTodo(true)
  const newOrderCount = todo.toAccept

  // SV đến nhầm lab: tìm không ra ở lab mình thì xem đơn có ở lab khác không để hướng dẫn qua đúng lab
  const [otherLabMatches, setOtherLabMatches] = useState([])
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      if (!search || loading || requests.length > 0) {
        if (active) setOtherLabMatches([])
        return
      }
      borrowService.findInOtherLabs(search).then((matches) => {
        if (active) setOtherLabMatches(matches)
      })
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [search, loading, requests.length])

  const [selectedRequestId, setSelectedRequestId] = useState('')
  const [detailOrigin, setDetailOrigin] = useState(null)
  const [requestDetail, setRequestDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionLoading, setActionLoading] = useState('')
  const [issueRequest, setIssueRequest] = useState(null)
  const [pickupRequest, setPickupRequest] = useState(null)
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })
  const [cardLoading, setCardLoading] = useState(false)
  const [cardMessage, setCardMessage] = useState(null)
  const cardInputRef = useRef(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelLine, setCancelLine] = useState(null)
  const [closeLostOpen, setCloseLostOpen] = useState(false)
  const [closeLostTarget, setCloseLostTarget] = useState(null)
  const [closeLostReason, setCloseLostReason] = useState('')
  const [brokenItemCode, setBrokenItemCode] = useState('')

  const loadDetail = useCallback(async (id) => {
    if (!id) {
      setRequestDetail(null)
      return
    }
    setDetailLoading(true)
    setDetailError('')
    try {
      setRequestDetail(await borrowService.getBorrowRequestById(id))
    } catch (loadError) {
      setDetailError(loadError.message || 'Không thể tải chi tiết đơn mượn.')
      setRequestDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }, [])

  // Gỡ ảnh giao / nhận trả chưa dùng ngay trong chi tiết đơn; ảnh đã dùng để bàn giao thì BE từ chối
  const removeHandoverPhoto = async (photo) => {
    setActionError('')
    try {
      await borrowService.deleteHandoverPhoto(getId(requestDetail), photo.photoId)
      await loadDetail(getId(requestDetail))
    } catch (removeError) {
      setActionError(removeError.message || 'Không gỡ được ảnh.')
    }
  }

  const closeDetail = () => {
    setSelectedRequestId('')
    setRequestDetail(null)
    if (params.has('open')) {
      params.delete('open')
      navigate({ pathname: location.pathname, search: params.toString() }, { replace: true })
    }
  }

  // Mở từ thông báo (?open=<id>): hiện ngay chi tiết đơn đó
  const openFromLink = params.get('open')
  useEffect(() => {
    if (!openFromLink) return undefined
    const timer = window.setTimeout(() => {
      setSelectedRequestId(openFromLink)
      loadDetail(openFromLink)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [openFromLink, loadDetail])

  const reloadData = useCallback(async () => {
    await refresh()
    if (selectedRequestId) await loadDetail(selectedRequestId)
  }, [loadDetail, refresh, selectedRequestId])

  const handleSearch = (event) => {
    event.preventDefault()
    setPage(1)
    // Tìm theo MSSV / mã đơn thì tìm trên mọi trạng thái
    if (searchInput.trim()) {
      setStatus('')
      setOverdueFilter(false)
    }
    setSearch(searchInput.trim())
  }

  const handleStudentCardPhoto = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size === 0) {
      setCardMessage({ severity: 'error', text: 'File ảnh rỗng.' })
      return
    }
    if (!isAllowedImage(file)) {
      setCardMessage({ severity: 'error', text: `Chỉ nhận ảnh thẻ ${IMAGE_LABEL}.` })
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setCardMessage({ severity: 'error', text: 'Ảnh thẻ không được vượt quá 5 MB.' })
      return
    }

    setCardLoading(true)
    setCardMessage(null)
    try {
      const result = await borrowService.readStudentCard(file)
      setShowReturnSlipsOnly(false)
      setOverdueFilter(false)
      setStatus('Ready')
      setPage(1)
      if (result.aiAvailable && result.studentCode) {
        setSearchInput(result.studentCode)
        setSearch(result.studentCode)
        setCardMessage({
          severity: result.isStudentCard ? 'success' : 'warning',
          text: result.isStudentCard
            ? `Đã nhận diện MSSV ${result.studentCode}; đang tìm đơn sẵn sàng giao.`
            : `AI đọc được MSSV ${result.studentCode} nhưng chưa xác nhận đây là thẻ sinh viên. Đang tìm đơn; vui lòng đối chiếu thông tin.`,
        })
      } else {
        setCardMessage({
          severity: 'warning',
          text: result.aiAvailable
            ? 'Không đọc được MSSV từ ảnh. Vui lòng nhập MSSV để tìm thủ công.'
            : 'AI nhận diện thẻ hiện không khả dụng. Vui lòng nhập MSSV để tìm thủ công.',
        })
      }
    } catch (readError) {
      setCardMessage({ severity: 'error', text: extractErrorMessage(readError, 'Không thể nhận diện thẻ sinh viên.') })
    } finally {
      setCardLoading(false)
    }
  }

  const runAction = async (actionKey, operation, fallbackMessage) => {
    setActionLoading(actionKey)
    setActionError('')
    try {
      await operation()
      await reloadData()
      return true
    } catch (actionFailure) {
      setActionError(actionFailure.message || fallbackMessage)
      return false
    } finally {
      setActionLoading('')
    }
  }

  const totalCount = Number(requestResult?.totalCount ?? requestResult?.total ?? 0)
  const detailItems = requestDetail?.items || []
  // Chỉ một bước GV duyệt: hiện người duyệt, giờ duyệt và nhận xét ngay trong thông tin đơn thay cho khối lịch sử
  const lecturerDecision = requestDetail?.reviewedAt
    ? {
        rejected: requestDetail.status === 'Rejected',
        reviewerName: requestDetail.reviewedByName,
        reviewedAt: requestDetail.reviewedAt,
        comment: requestDetail.reviewComment,
      }
    : null
  // Cột Thao tác chỉ có khi đơn đang mượn: ghi nhận sự cố, giao hoặc hủy con thay thế
  const showLineActions = detailItems.some(
    (item) => isLentUnit(item, requestDetail?.status) || isPendingReplacement(item, requestDetail?.status),
  )
  const canCancel = ['Approved', 'Ready'].includes(requestDetail?.status)

  const closeCancel = () => {
    if (actionLoading) return
    setCancelOpen(false)
    setCancelLine(null)
    setCancelReason('')
  }

  const submitCancel = async () => {
    const reason = cancelReason.trim()
    if (!reason) return
    const success = await runAction(
      'cancel',
      () => (cancelLine
        ? borrowService.cancelReplacement(selectedRequestId, { borrowItemId: cancelLine.borrowItemId, reason })
        : borrowService.cancelBorrowRequest(selectedRequestId, { reason })),
      cancelLine ? 'Hủy thiết bị thay thế thất bại.' : 'Hủy đơn thất bại.',
    )
    if (success) {
      setCancelOpen(false)
      setCancelLine(null)
      setCancelReason('')
    }
  }

  const openCloseLost = (target) => {
    setCloseLostTarget(target)
    setCloseLostOpen(true)
  }

  const closeLostDialog = () => {
    setCloseLostOpen(false)
    setCloseLostTarget(null)
    setCloseLostReason('')
  }

  // Chốt mất toàn bộ linh kiện đang giữ của đơn quá hạn/đang mượn khi SV báo mất hoặc không liên lạc được
  const submitCloseLost = async () => {
    const reason = closeLostReason.trim()
    const targetId = closeLostTarget?.id || selectedRequestId
    if (!reason || !targetId) return
    const success = await runAction(
      'close-lost',
      () => borrowService.closeBorrowRequestAsLost(targetId, reason),
      'Chốt mất đơn mượn thất bại.',
    )
    if (success) closeLostDialog()
  }

  // Xác nhận sẵn sàng (chọn ngày hẹn) hoặc đổi ngày hẹn; trả về lỗi để hộp thoại hiện
  const savePickupDate = async (date) => {
    try {
      if (pickupRequest.status === 'Ready') await borrowService.changePickupDate(pickupRequest.borrowRequestId, date)
      else await borrowService.labAcceptBorrowRequest(pickupRequest.borrowRequestId, date)
    } catch (pickupError) {
      return pickupError.message
    }
    setPickupRequest(null)
    await reloadData()
    return ''
  }

  const issueBorrow = async (payload) => {
    const success = await runAction(
      'issue',
      () => (issueRequest.replacementLine
        ? borrowService.issueReplacement(issueRequest.borrowRequestId, {
          borrowItemId: issueRequest.replacementLine.borrowItemId,
          itemId: payload.units[0].itemIds[0],
          photoId: payload.photoId,
          overrideReason: payload.overrideReason,
        })
        : borrowService.issueBorrowRequest(issueRequest.borrowRequestId, payload)),
      'Bàn giao linh kiện thất bại.',
    )
    if (success) setIssueRequest(null)
    return success
  }


  const borrowSortAccessors = useMemo(() => ({
    requestCode: (r) => r.requestCode || '',
    requesterName: (r) => r.requesterName || '',
    classCode: (r) => r.classCode || '',
    lab: (r) => labCode(r, ''),
    requestDate: { get: (r) => r.requestDate, type: 'date' },
    dueDate: { get: (r) => r.dueDate, type: 'date' },
    status: (r) => (isOverdue(r) ? 'Overdue' : r.status || ''),
  }), [])

  const {
    sortedRows: sortedRequests,
    getSortProps: getRequestSortProps,
  } = useTableSort(requests, borrowSortAccessors, { defaultBy: 'requestDate', defaultDir: 'asc' })

  return (
    <PortalLayout
      headerTitle="Xử lý đơn"
      headerSubtitle="Xử lý đơn đã duyệt: giao linh kiện, nhận trả và theo dõi đơn của lab mình"
      activeMenuKey="handover"
    >
      <Container maxWidth="xl" disableGutters sx={{ py: 1 }}>
        
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {realtimeUnavailable && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Kết nối cập nhật tự động đang không khả dụng.
          </Alert>
        )}
        {actionError && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setActionError('')}>{actionError}</Alert>}

        {(() => {
          const resetToAll = () => {
            setOverdueFilter(false)
            setStatus('')
            setShowReturnSlipsOnly(false)
            setPage(1)
          }
          const isOverdueActive = !showReturnSlipsOnly && overdueFilter
          const isApprovedActive = !showReturnSlipsOnly && !overdueFilter && status === 'Approved'
          const isReadyActive = !showReturnSlipsOnly && !overdueFilter && status === 'Ready'
          const isSlipsActive = showReturnSlipsOnly

          return (
            <SummaryStatCards
              variant="flush"
              items={[
                {
                  label: 'Đơn quá hạn',
                  value: Number(todo?.overdue || 0).toLocaleString('vi-VN'),
                  color: Number(todo?.overdue || 0) > 0 ? '#dc2626' : undefined,
                  active: isOverdueActive,
                  onClick: () => {
                    if (isOverdueActive) {
                      resetToAll()
                      return
                    }
                    setShowReturnSlipsOnly(false)
                    setOverdueFilter(true)
                    setStatus('')
                    setPage(1)
                  },
                },
                {
                  label: 'Chờ lab xác nhận',
                  value: Number(todo?.toAccept || 0).toLocaleString('vi-VN'),
                  color: '#245B8E',
                  active: isApprovedActive,
                  onClick: () => {
                    if (isApprovedActive) {
                      resetToAll()
                      return
                    }
                    setShowReturnSlipsOnly(false)
                    setOverdueFilter(false)
                    setStatus('Approved')
                    setPage(1)
                  },
                },
                {
                  label: 'Chờ giao linh kiện',
                  value: Number(todo?.toHandOver || 0).toLocaleString('vi-VN'),
                  color: '#8F5212',
                  active: isReadyActive,
                  onClick: () => {
                    if (isReadyActive) {
                      resetToAll()
                      return
                    }
                    setShowReturnSlipsOnly(false)
                    setOverdueFilter(false)
                    setStatus('Ready')
                    setPage(1)
                  },
                },
                {
                  label: 'Phiếu trả chờ xử lý',
                  value: Number(todo?.slips || 0).toLocaleString('vi-VN'),
                  color: '#1F5E40',
                  active: isSlipsActive,
                  onClick: () => {
                    if (isSlipsActive) {
                      resetToAll()
                      return
                    }
                    setShowReturnSlipsOnly(true)
                    setPage(1)
                  },
                },
              ]}
            />
          )
        })()}

        {(showReturnSlipsOnly || todo.slips > 0) && (
          <Paper variant="outlined" sx={{ mb: 2, overflow: 'hidden' }}>
            <Box sx={{ px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary' }}>
                Phiếu trả chờ xử lý ({todo.slips})
              </Typography>
              {showReturnSlipsOnly && (
                <Button size="small" onClick={() => setShowReturnSlipsOnly(false)} sx={{ textTransform: 'none', fontWeight: 600 }}>
                  Xem lại danh sách đơn
                </Button>
              )}
            </Box>
            <LabReturnSlips />
          </Paper>
        )}

        {!showReturnSlipsOnly && (
        <Paper variant="outlined" sx={{ mb: 2 }}>
          {/* Thanh tìm kiếm & bộ lọc trạng thái đơn mượn */}
          <Box component="form" onSubmit={handleSearch} sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
              <Box sx={{ flex: '1 1 240px', minWidth: 200 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Tìm mã đơn, sinh viên, MSSV, đề tài..."
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title="Quét thẻ sinh viên bằng AI">
                            <IconButton
                              aria-label="Chụp thẻ sinh viên"
                              onClick={() => cardInputRef.current?.click()}
                              disabled={cardLoading}
                              edge="end"
                            >
                              {cardLoading ? <CircularProgress size={20} /> : <PhotoCameraIcon />}
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                <input
                  ref={cardInputRef}
                  hidden
                  type="file"
                  accept={IMAGE_ACCEPT}
                  capture="environment"
                  onChange={handleStudentCardPhoto}
                />
              </Box>
              <TextField
                select
                size="small"
                label="Học kỳ"
                value={semesterId}
                onChange={(event) => {
                  setSemesterId(event.target.value)
                  setPage(1)
                }}
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ minWidth: 165 }}
              >
                <MenuItem value="">Tất cả học kỳ</MenuItem>
                {semesters.map((s) => (
                  <MenuItem key={s.semesterId} value={s.semesterId}>
                    {s.term} {s.year} ({s.semesterCode})
                  </MenuItem>
                ))}
              </TextField>
              {(() => {
                const activeOption = ORDER_STATUS_FILTERS.find((opt) => opt.overdue === overdueFilter && opt.status === status) || ORDER_STATUS_FILTERS[0]
                return (
                  <TextField
                    select
                    size="small"
                    label="Trạng thái"
                    value={activeOption?.key || 'all'}
                    onChange={(event) => {
                      const chosen = ORDER_STATUS_FILTERS.find((opt) => opt.key === event.target.value)
                      if (!chosen) return
                      setPage(1)
                      setStatus(chosen.status)
                      setOverdueFilter(chosen.overdue)
                    }}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ minWidth: 175 }}
                  >
                    {ORDER_STATUS_FILTERS.map((opt) => (
                      <MenuItem key={opt.key} value={opt.key}>
                        {opt.label}
                        {opt.key === 'Approved' && newOrderCount > 0 ? ` (${newOrderCount})` : ''}
                        {opt.key === 'Ready' && todo.toHandOver > 0 ? ` (${todo.toHandOver})` : ''}
                      </MenuItem>
                    ))}
                  </TextField>
                )
              })()}
              <Button
                type="submit"
                variant="contained"
                startIcon={<SearchIcon />}
                sx={(theme) => ({
                  textTransform: 'none',
                  height: 40,
                  whiteSpace: 'nowrap',
                  ...(theme.palette.mode === 'dark' && {
                    bgcolor: '#2563EB',
                    color: '#FFFFFF',
                    fontWeight: 600,
                    border: 'none',
                    boxShadow: 'none',
                    borderRadius: '8px',
                    '&:hover': { bgcolor: '#1D4ED8', boxShadow: 'none' },
                    '&:active': { bgcolor: '#1E40AF' },
                    '&.Mui-disabled': {
                      bgcolor: 'rgba(255,255,255,0.08)',
                      color: 'rgba(255,255,255,0.38)',
                    },
                  }),
                })}
              >
                Tìm kiếm
              </Button>
              {search && (
                <Button
                  variant="outlined"
                  onClick={() => {
                    setSearchInput('')
                    setSearch('')
                    setPage(1)
                  }}
                  sx={(theme) => ({
                    textTransform: 'none',
                    height: 40,
                    whiteSpace: 'nowrap',
                    ...(theme.palette.mode === 'dark' && {
                      bgcolor: 'transparent',
                      color: '#FAFAFA',
                      fontWeight: 500,
                      border: '1px solid rgba(255,255,255,0.16)',
                      borderRadius: '8px',
                      '&:hover': {
                        bgcolor: 'rgba(255,255,255,0.06)',
                        borderColor: 'rgba(255,255,255,0.28)',
                      },
                    }),
                  })}
                >
                  Xóa tìm
                </Button>
              )}
            </Box>

            {cardMessage && (
              <Alert severity={cardMessage.severity} sx={{ mt: 1.5 }}>{cardMessage.text}</Alert>
            )}
          </Box>

          <Divider />

          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress /></Box>
          ) : (
            <>
            {/* Dạng thẻ gọn cho mobile để thấy ngay trạng thái và nút thao tác */}
            <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25, p: 1.5 }}>
              {sortedRequests.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                  Không có đơn mượn nào phù hợp.
                </Typography>
              ) : (
                sortedRequests.map((request) => {
                  const overdueRow = isOverdue(request)
                  const isMutedDueDate = ['Returned', 'ClosedWithLoss', 'Cancelled'].includes(request.status)
                  const meta = getBorrowRequestStatusMeta(overdueRow ? 'Overdue' : request.status, request)
                  return (
                    <Paper
                      key={`m-${getId(request)}`}
                      variant="outlined"
                      onClick={(e) => {
                        const requestId = getId(request)
                        setDetailOrigin(getClickOrigin(e))
                        setSelectedRequestId(requestId)
                        loadDetail(requestId)
                      }}
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        cursor: 'pointer',
                        ...(overdueRow && {
                          borderLeft: '3px solid #ef4444',
                          bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(254, 242, 242, 0.3)'),
                        }),
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                        <Typography className="tabular-nums" sx={{ fontWeight: 700, fontSize: 13.5, color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}>
                          {request.requestCode || '—'}
                        </Typography>
                        <DotStatus color={meta.dotColor} label={meta.label} />
                      </Box>
                      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.25 }}>
                        {request.requesterName || '—'}
                      </Typography>
                      <Typography variant="caption" color={isMutedDueDate ? '#94a3b8' : 'text.secondary'} className="tabular-nums" sx={{ display: 'block', mb: overdueRow ? 1 : 0, fontVariantNumeric: 'tabular-nums' }}>
                        {[request.classCode, `Hạn: ${formatVietnamDate(request.dueDate)}`].filter(Boolean).join(' · ')}
                      </Typography>
                      {overdueRow && (
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                          <Button
                            size="small"
                            color="error"
                            variant="outlined"
                            onClick={(e) => {
                              e.stopPropagation()
                              openCloseLost({ id: getId(request), requestCode: request.requestCode })
                            }}
                            sx={{ textTransform: 'none', fontWeight: 700 }}
                          >
                            Chốt mất
                          </Button>
                        </Box>
                      )}
                    </Paper>
                  )
                })
              )}
            </Box>
            <TableContainer sx={{ display: { xs: 'none', md: 'block' } }}>
              <Table size="small" sx={{ tableLayout: 'fixed', width: '100%' }}>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', width: hideLabColumn ? '19%' : '17%' }}>
                      <TableSortLabel {...getRequestSortProps('requestCode')}>Mã đơn</TableSortLabel>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', width: hideLabColumn ? '21%' : '19%' }}>
                      <TableSortLabel {...getRequestSortProps('requesterName')}>Sinh viên</TableSortLabel>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', width: hideLabColumn ? '12%' : '10%' }}>
                      <TableSortLabel {...getRequestSortProps('classCode')}>Lớp</TableSortLabel>
                    </TableCell>
                    {!hideLabColumn && (
                      <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', width: '8%' }}>
                        <TableSortLabel {...getRequestSortProps('lab')}>Lab</TableSortLabel>
                      </TableCell>
                    )}
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', width: hideLabColumn ? '12%' : '11%' }}>
                      <TableSortLabel {...getRequestSortProps('requestDate', 'asc')}>Ngày gửi</TableSortLabel>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', width: hideLabColumn ? '12%' : '12%' }}>
                      <TableSortLabel {...getRequestSortProps('dueDate', 'asc')}>Hạn trả</TableSortLabel>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', width: hideLabColumn ? '13%' : '13%' }}>
                      <TableSortLabel {...getRequestSortProps('status')}>Trạng thái</TableSortLabel>
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap', width: hideLabColumn ? '11%' : '10%' }}>
                      Thao tác
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sortedRequests.map((request) => {
                    const overdueRow = isOverdue(request)
                    const isMutedDueDate = ['Returned', 'ClosedWithLoss', 'Cancelled'].includes(request.status)
                    const meta = getBorrowRequestStatusMeta(overdueRow ? 'Overdue' : request.status, request)
                    return (
                    <TableRow
                      hover
                      key={getId(request)}
                      selected={getId(request) === selectedRequestId}
                      onClick={(e) => {
                        const requestId = getId(request)
                        setDetailOrigin(getClickOrigin(e))
                        setSelectedRequestId(requestId)
                        loadDetail(requestId)
                      }}
                      sx={{
                        cursor: 'pointer',
                        ...(overdueRow && {
                          bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(254, 242, 242, 0.3)'),
                          '&:hover': {
                            bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'rgba(239, 68, 68, 0.14)' : 'rgba(254, 242, 242, 0.55)'),
                          },
                        }),
                      }}
                    >
                      <TableCell
                        className="tabular-nums"
                        sx={{
                          fontWeight: 700,
                          color: 'primary.main',
                          whiteSpace: 'nowrap',
                          fontSize: 13,
                          fontVariantNumeric: 'tabular-nums',
                          borderLeft: overdueRow ? '2px solid #ef4444' : '2px solid transparent',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {request.requestCode || '—'}
                        {request.status === 'Approved' && (
                          <Chip
                            label="Mới"
                            size="small"
                            sx={{ ml: 0.75, height: 18, fontSize: 11, fontWeight: 800, bgcolor: '#dc2626', color: '#fff' }}
                          />
                        )}
                        {request.isSupplementary && (
                          <Chip
                            label="Mượn thêm"
                            size="small"
                            sx={{ ml: 0.75, height: 18, fontSize: 11, fontWeight: 700, bgcolor: '#fef3c7', color: '#b45309' }}
                          />
                        )}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600, fontSize: 13.5, color: 'text.primary', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {request.requesterName || '—'}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontSize: 13, color: 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {request.classCode || '—'}
                      </TableCell>
                      {!hideLabColumn && <TableCell title={labName(request)} sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{labCode(request)}</TableCell>}
                      <TableCell className="tabular-nums" sx={{ whiteSpace: 'nowrap', fontSize: 13, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                        {formatVietnamDate(request.requestDate)}
                      </TableCell>
                      <TableCell className="tabular-nums" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        <Typography
                          className="tabular-nums"
                          sx={{
                            fontSize: 13,
                            fontWeight: isMutedDueDate ? 500 : 600,
                            color: isMutedDueDate ? '#94a3b8' : overdueRow ? '#dc2626' : 'text.primary',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatVietnamDate(request.dueDate)}
                        </Typography>
                        {overdueRow && getDaysOverdue(request.dueDate) > 0 && (
                          <Typography variant="caption" className="tabular-nums" sx={{ color: '#dc2626', fontWeight: 700, display: 'block', fontVariantNumeric: 'tabular-nums' }}>
                            Trễ {getDaysOverdue(request.dueDate)} ngày
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <DotStatus color={meta.dotColor} label={meta.label} />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {overdueRow ? (
                          <Button
                            size="small"
                            color="error"
                            variant="outlined"
                            onClick={(e) => {
                              e.stopPropagation()
                              openCloseLost({ id: getId(request), requestCode: request.requestCode })
                            }}
                            sx={{ textTransform: 'none', fontWeight: 700, py: 0.25, px: 1.25, minHeight: 26, fontSize: 12.5, whiteSpace: 'nowrap' }}
                          >
                            Chốt mất
                          </Button>
                        ) : (
                          <Button
                            size="small"
                            variant="text"
                            onClick={(e) => {
                              e.stopPropagation()
                              const requestId = getId(request)
                              setDetailOrigin(getClickOrigin(e))
                              setSelectedRequestId(requestId)
                              loadDetail(requestId)
                            }}
                            sx={{ textTransform: 'none', fontWeight: 600 }}
                          >
                            Chi tiết
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                    )
                  })}
                  {!requests.length && (
                    <TableRow>
                      <TableCell colSpan={hideLabColumn ? 7 : 8} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                        {status === 'Ready' && !search
                          ? 'Không có đơn nào đang chờ giao linh kiện.'
                          : status === 'Approved' && !search
                            ? 'Không có đơn mới chờ lab xác nhận.'
                            : 'Không có đơn phù hợp.'}
                        {otherLabMatches.length > 0 && (
                          <Alert severity="warning" sx={{ mt: 2, textAlign: 'left' }}>
                            {otherLabMatches.map((match) => (
                              <div key={match.requestCode}>
                                Đơn <strong>{match.requestCode}</strong>
                                {match.studentCode ? ` của ${match.studentCode}` : ''} thuộc{' '}
                                <strong>{match.roomCode}</strong> · {match.roomName} ({getBorrowRequestStatusMeta(match.status).label}).
                                Hướng dẫn sinh viên qua {match.roomCode}.
                              </div>
                            ))}
                          </Alert>
                        )}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            </>
          )}
          <TablePagination
            component="div"
            count={totalCount}
            page={page - 1}
            onPageChange={(_, nextPage) => setPage(nextPage + 1)}
            rowsPerPage={PAGE_SIZE}
            rowsPerPageOptions={[PAGE_SIZE]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </Paper>
        )}

        <OriginDialog
          open={Boolean(selectedRequestId)}
          onClose={closeDetail}
          origin={detailOrigin}
          maxWidth={740}
        >
          {(() => {
            const currentIdx = requests.findIndex((r) => getId(r) === selectedRequestId)
            const prevReq = currentIdx > 0 ? requests[currentIdx - 1] : null
            const nextReq = currentIdx >= 0 && currentIdx < requests.length - 1 ? requests[currentIdx + 1] : null
            const openOrder = (req) => {
              if (!req) return
              const nextId = getId(req)
              setSelectedRequestId(nextId)
              loadDetail(nextId)
            }
            return (
          <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
            {/* Header kính mờ cố định + điều hướng đơn trước/sau kiểu Linear */}
            <Box
              sx={{
                flexShrink: 0,
                bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(24, 24, 27, 0.88)' : 'rgba(255, 255, 255, 0.88)',
                backdropFilter: 'blur(12px)',
                borderBottom: '1px solid',
                borderColor: 'divider',
                px: { xs: 2, md: 3 },
                py: 1.75,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, color: 'text.secondary', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.7 }}>
                  Chi tiết đơn mượn
                </Typography>
                {requestDetail && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 0.25, flexWrap: 'wrap' }}>
                    <Typography variant="h6" sx={{ fontWeight: 800, fontSize: 18, color: 'text.primary', lineHeight: 1.2 }}>
                      {requestDetail.requestCode}
                    </Typography>
                    {(() => {
                      const meta = getBorrowRequestStatusMeta(requestDetail.status, requestDetail)
                      return <DotStatus color={meta.dotColor} label={meta.label} />
                    })()}
                  </Box>
                )}
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                {requests.length > 1 && (
                  <Box
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 2,
                      overflow: 'hidden',
                    }}
                  >
                    <Tooltip title="Đơn trước">
                      <span>
                        <IconButton
                          size="small"
                          disabled={!prevReq}
                          onClick={() => openOrder(prevReq)}
                          sx={{ borderRadius: 0, p: 0.6 }}
                        >
                          <KeyboardArrowUpIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Divider orientation="vertical" flexItem />
                    <Tooltip title="Đơn tiếp theo">
                      <span>
                        <IconButton
                          size="small"
                          disabled={!nextReq}
                          onClick={() => openOrder(nextReq)}
                          sx={{ borderRadius: 0, p: 0.6 }}
                        >
                          <KeyboardArrowDownIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Box>
                )}
                <Tooltip title="Đóng (Esc)">
                  <IconButton
                    onClick={closeDetail}
                    aria-label="Đóng"
                    size="small"
                    sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 0.6 }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            </Box>

            <Box sx={{ p: { xs: 2, md: 3 }, flex: 1, overflowY: 'auto' }}>
            {detailLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
            ) : detailError ? (
              <Alert severity="error">{detailError}</Alert>
            ) : requestDetail ? (
              <Stack spacing={2.25}>
                {/* Thẻ thông tin chung gọn gàng */}
                <Box
                  sx={{
                    p: 2,
                    borderRadius: 2,
                    bgcolor: 'action.hover',
                    border: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Box sx={{ pb: 1.5, mb: 1.5, borderBottom: '1px dashed', borderColor: 'divider' }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block', mb: 0.25 }}>
                      Đề tài
                    </Typography>
                    <Typography sx={{ fontWeight: 700, fontSize: 14.5, color: 'text.primary', lineHeight: 1.45 }}>
                      {requestDetail.projectTitle || '—'}
                    </Typography>
                  </Box>

                  <Grid container spacing={1.75}>
                    <Grid size={{ xs: 12, sm: 4 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Sinh viên</Typography>
                      <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                        {requestDetail.requesterName || '—'}
                      </Typography>
                      {requestDetail.studentCode && (
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                          {requestDetail.studentCode}
                        </Typography>
                      )}
                    </Grid>
                    <Grid size={{ xs: 6, sm: 4 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Lớp</Typography>
                      <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                        {requestDetail.classCode || '—'}
                      </Typography>
                    </Grid>
                    <Grid size={{ xs: 6, sm: 4 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Phòng lab</Typography>
                      <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                        {labLabel(requestDetail)}
                      </Typography>
                    </Grid>
                    <Grid size={{ xs: 6, sm: 4 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Ngày gửi đơn</Typography>
                      <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                        {formatVietnamDate(requestDetail.requestDate)}
                      </Typography>
                    </Grid>
                    {requestDetail.status === 'Ready' && requestDetail.borrowDate && (
                      <Grid size={{ xs: 6, sm: 4 }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Ngày hẹn nhận</Typography>
                        <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                          {formatVietnamDate(requestDetail.borrowDate)}
                        </Typography>
                      </Grid>
                    )}
                    <Grid size={{ xs: 6, sm: 4 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Hạn trả</Typography>
                      <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: isOverdue(requestDetail) ? 'error.main' : 'text.primary' }}>
                        {formatVietnamDate(requestDetail.dueDate)}
                      </Typography>
                    </Grid>
                    {lecturerDecision && (
                      <Grid size={{ xs: 12, sm: 4 }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                          {lecturerDecision.rejected ? 'GV từ chối' : 'GV duyệt'}
                        </Typography>
                        <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                          {lecturerDecision.reviewerName || '—'}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {formatVietnamDateTime(lecturerDecision.reviewedAt)}
                        </Typography>
                      </Grid>
                    )}
                  </Grid>
                </Box>

                {lecturerDecision?.comment && (
                  <Box
                    sx={{
                      px: 2,
                      py: 1.25,
                      borderRadius: 1.5,
                      borderLeft: '3px solid #d99b26',
                      bgcolor: 'rgba(217, 155, 38, 0.08)',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: '#92400e', fontWeight: 700, display: 'block', mb: 0.25 }}>
                      Nhận xét của giảng viên
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, color: 'text.primary' }}>
                      {lecturerDecision.comment}
                    </Typography>
                  </Box>
                )}
                {requestDetail.rejectReason && (
                  <Alert severity="error" sx={{ py: 0.5 }}>
                    <strong>Lý do {requestDetail.status === 'Cancelled' ? 'hủy' : 'từ chối'}:</strong> {requestDetail.rejectReason}
                  </Alert>
                )}
                {isOverdue(requestDetail) && (
                  <Alert severity="warning" sx={{ py: 1 }}>
                    <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
                      Đơn đang quá hạn {getDaysOverdue(requestDetail.dueDate) > 0 ? `${getDaysOverdue(requestDetail.dueDate)} ngày` : ''} — Hướng dẫn xử lý
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      • <strong>Thu hồi được đồ:</strong> Nhắc sinh viên gửi phiếu trả trên hệ thống rồi bấm <em>Duyệt / Nhận trả theo phiếu</em>. Nếu linh kiện bị hỏng, báo sự cố ở từng dòng bên dưới.
                    </Typography>
                    <Typography variant="body2">
                      • <strong>Không liên lạc được / SV báo mất:</strong> Bấm <strong>Chốt mất đơn quá hạn</strong> ở thanh thao tác bên dưới để đánh dấu mất (<code>Lost</code>), trừ tổng tồn kho và làm hồ sơ gửi CTSV. Nếu SV mua đồ mới đền, lập <strong>Phiếu nhập kho</strong> để nhập lại kho.
                    </Typography>
                  </Alert>
                )}

                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1.25 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary' }}>
                      {`Danh sách linh kiện (${detailItems.length} loại · tổng ${detailItems.reduce((sum, i) => sum + Number(i.quantity || 1), 0)})`}
                    </Typography>
                    {['Borrowing', 'Overdue'].includes(requestDetail.status) && detailItems.length > 0 && (() => {
                      const returnedCount = detailItems.filter((i) => Boolean(i.returnedAt) || String(i.status || '').toLowerCase() === 'returned').length
                      return (
                        <DotStatus
                          color={returnedCount === 0 ? 'default' : returnedCount >= detailItems.length ? 'success' : 'info'}
                          label={`Đã trả ${returnedCount}/${detailItems.length}`}
                        />
                      )
                    })()}
                  </Box>
                  <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Linh kiện</TableCell>
                          <TableCell>Loại</TableCell>
                          <TableCell align="right">SL</TableCell>
                          <TableCell>Trạng thái</TableCell>
                          {showLineActions && <TableCell align="right">Thao tác</TableCell>}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {detailItems.map((item) => {
                          const statusInfo = getItemStatusInfo(item, requestDetail.status)
                          return (
                            <TableRow key={item.borrowItemId} hover>
                              <TableCell sx={{ fontWeight: 600, fontSize: 13.5 }}>{item.componentName}</TableCell>
                              <TableCell><TrackingTypeBadge type={item.trackingType} /></TableCell>
                              <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                                {item.quantity} {item.unit || ''}
                              </TableCell>
                              <TableCell>
                                <DotStatus color={statusInfo.textColor || 'default'} label={statusInfo.label} />
                                {item.disposalCode && (
                                  <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.25, fontWeight: 600 }}>
                                    Phiếu hủy: {item.disposalCode}
                                  </Typography>
                                )}
                              </TableCell>
                            {showLineActions && (
                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                              {isLentUnit(item, requestDetail.status) && (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color="warning"
                                  disabled={Boolean(actionLoading)}
                                  onClick={() => setBrokenItemCode(item.itemCode)}
                                  sx={{ textTransform: 'none', fontWeight: 700 }}
                                >
                                  Ghi nhận sự cố
                                </Button>
                              )}
                              {isPendingReplacement(item, requestDetail.status) && (
                                <>
                                  <Button
                                    size="small"
                                    variant="contained"
                                    disabled={Boolean(actionLoading)}
                                    onClick={() => setIssueRequest({ ...requestDetail, items: [item], replacementLine: item })}
                                    sx={{ textTransform: 'none', fontWeight: 700 }}
                                  >
                                    Giao
                                  </Button>
                                  <Button
                                    size="small"
                                    color="error"
                                    disabled={Boolean(actionLoading)}
                                    onClick={() => {
                                      setCancelLine(item)
                                      setCancelOpen(true)
                                    }}
                                    sx={{ textTransform: 'none', ml: 1 }}
                                  >
                                    Hủy
                                  </Button>
                                </>
                              )}
                            </TableCell>
                            )}
                          </TableRow>
                        )
                      })}
                      {!detailItems.length && <TableRow><TableCell colSpan={showLineActions ? 5 : 4} align="center">Đơn không có linh kiện mượn kho.</TableCell></TableRow>}
                    </TableBody>
                  </Table>
                </TableContainer>
                </Box>

                {actionError && <Alert severity="error" onClose={() => setActionError('')}>{actionError}</Alert>}
                <HandoverPhotos
                  photos={requestDetail.photos}
                  canRemove={(photo) =>
                    photo.photoType === 'Issue'
                      ? requestDetail.status === 'Ready'
                      : ['Borrowing', 'Overdue'].includes(requestDetail.status)}
                  onRemove={removeHandoverPhoto}
                />

                {getShownPurpose(requestDetail.purpose) && (
                  <Box sx={{ p: 1.75, borderRadius: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: '#64748b', display: 'block', mb: 0.4 }}>
                      MỤC ĐÍCH
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#1e293b', lineHeight: 1.6 }}>
                      {getShownPurpose(requestDetail.purpose)}
                    </Typography>
                  </Box>
                )}

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="flex-end">
                  {requestDetail.status === 'Approved' && (
                    <Button
                      variant="contained"
                      disabled={Boolean(actionLoading)}
                      onClick={() => setPickupRequest(requestDetail)}
                    >
                      Xác nhận sẵn sàng
                    </Button>
                  )}
                  {requestDetail.status === 'Ready' && (
                    <Button variant="outlined" disabled={Boolean(actionLoading)} onClick={() => setPickupRequest(requestDetail)}>
                      Đổi ngày hẹn
                    </Button>
                  )}
                  {requestDetail.status === 'Ready' && (() => {
                    // Chỉ giao đồ từ ngày hẹn trở đi; SV đến sớm thì đổi ngày hẹn sang hôm nay trước
                    const beforePickupDay = isBeforePickupDay(requestDetail.borrowDate)
                    return (
                      <Box sx={{ textAlign: 'right' }}>
                        <Button
                          variant="contained"
                          disabled={Boolean(actionLoading) || beforePickupDay}
                          onClick={() => setIssueRequest(requestDetail)}
                        >
                          Xác minh và bàn giao
                        </Button>
                        {beforePickupDay && (
                          <Typography variant="caption" sx={{ display: 'block', color: '#b45309', mt: 0.5 }}>
                            Hẹn nhận {formatVietnamDate(requestDetail.borrowDate)}
                          </Typography>
                        )}
                      </Box>
                    )
                  })()}
                  {['Borrowing', 'Overdue'].includes(requestDetail.status) && (() => {
                    // Chỉ nhận trả theo phiếu trả của SV: phiếu đã duyệt thì nhận đồ, phiếu chờ thì duyệt trước
                    const slips = requestDetail.returnSlips || []
                    const slip = slips.find((s) => s.status === 'Approved') || slips.find((s) => s.status === 'Pending')
                    const hasIssuedItems = detailItems.some((item) => item.status === 'Issued')
                    return (
                      <>
                        {slip ? (
                          <Button variant="contained" onClick={() => navigate(`/borrow/return-slips/${slip.returnSlipId}`)}>
                            {slip.status === 'Approved' ? `Nhận trả theo phiếu ${slip.slipCode}` : `Duyệt phiếu trả ${slip.slipCode}`}
                          </Button>
                        ) : (
                          <Button variant="contained" disabled>
                            Chờ SV gửi phiếu trả
                          </Button>
                        )}
                        {hasIssuedItems && isOverdue(requestDetail) && (
                          <Button
                            color="error"
                            variant="contained"
                            onClick={() => openCloseLost({ id: selectedRequestId, requestCode: requestDetail?.requestCode })}
                            disabled={Boolean(actionLoading)}
                          >
                            Chốt mất đơn quá hạn
                          </Button>
                        )}
                      </>
                    )
                  })()}
                  {canCancel && (
                    <Button color="error" variant="outlined" onClick={() => setCancelOpen(true)} disabled={Boolean(actionLoading)}>
                      Hủy đơn
                    </Button>
                  )}
                </Stack>
              </Stack>
            ) : null}
            </Box>
          </Box>
            )
          })()}
        </OriginDialog>
      </Container>

      {pickupRequest && (
        <PickupDateDialog request={pickupRequest} onClose={() => setPickupRequest(null)} onSave={savePickupDate} />
      )}

      <IssueBorrowModal
        key={issueRequest?.borrowRequestId || 'issue-modal'}
        open={Boolean(issueRequest)}
        request={issueRequest}
        submitting={actionLoading === 'issue'}
        onClose={() => setIssueRequest(null)}
        onIssue={issueBorrow}
      />

      {brokenItemCode && (
        <CreateIssueReportDialog
          initialCode={brokenItemCode}
          onClose={() => setBrokenItemCode('')}
          onCreated={reloadData}
        />
      )}

      <Dialog open={cancelOpen} onClose={closeCancel} fullWidth maxWidth="sm">
        <DialogTitle>{cancelLine ? `Hủy thiết bị thay thế: ${cancelLine.componentName}` : 'Hủy đơn mượn'}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            label="Lý do hủy (bắt buộc)"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 500 } }}
            helperText={`${cancelReason.length}/500 ký tự`}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeCancel} disabled={Boolean(actionLoading)}>Đóng</Button>
          <Button
            color="error"
            variant="contained"
            disabled={!cancelReason.trim() || Boolean(actionLoading)}
            onClick={submitCancel}
          >
            Xác nhận hủy
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={closeLostOpen} onClose={closeLostDialog} fullWidth maxWidth="sm">
        <DialogTitle>Chốt mất đơn mượn {closeLostTarget?.requestCode || requestDetail?.requestCode || ''}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Toàn bộ linh kiện đang giữ của đơn sẽ chuyển sang trạng thái <strong>Mất</strong>, trừ khỏi tồn khả dụng và đóng đơn (dùng khi sinh viên báo mất hoặc không liên lạc được).
          </Typography>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            label="Lý do chốt mất (bắt buộc)"
            placeholder="Ví dụ: Đã liên hệ sinh viên xác nhận làm mất, hoặc quá hạn không liên lạc được..."
            value={closeLostReason}
            onChange={(event) => setCloseLostReason(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 500 } }}
            helperText={`${closeLostReason.length}/500 ký tự`}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeLostDialog} disabled={Boolean(actionLoading)}>Đóng</Button>
          <Button
            color="error"
            variant="contained"
            disabled={!closeLostReason.trim() || Boolean(actionLoading)}
            onClick={submitCloseLost}
          >
            {actionLoading === 'close-lost' ? 'Đang xử lý...' : 'Xác nhận chốt mất'}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={toast.open}
        autoHideDuration={6000}
        onClose={() => setToast((current) => ({ ...current, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={toast.severity}
          variant="filled"
          onClose={() => setToast((current) => ({ ...current, open: false }))}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </PortalLayout>
  )
}
