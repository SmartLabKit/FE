import { useCallback, useEffect, useRef, useState } from 'react'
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
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import SearchIcon from '@mui/icons-material/Search'
import CloseIcon from '@mui/icons-material/Close'
import PortalLayout from '../../components/layout/PortalLayout'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import IssueBorrowModal from '../../components/borrowing/IssueBorrowModal'
import CreateIssueReportDialog from '../IssueReports/CreateIssueReportDialog'
import { useLabBorrowRequests } from '../../hooks/useLabBorrowRequests'
import { useLabTodo } from '../../hooks/useLabTodoCount'
import { borrowService } from '../../services/borrowService'
import { academicService } from '../../services/academicService'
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

const STATUS_BY_TAB = { 0: 'Approved', 2: 'Ready', 3: 'Borrowing' }

export default function LabBorrowManagement() {
  const location = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(location.search)
  const initialFilter = ORDER_STATUS_FILTERS.find((option) => option.key === params.get('status'))
  const initialTab = LEGACY_TABS[location.state?.tab] ?? location.state?.tab ?? (initialFilter?.key === 'Ready' ? 2 : 0)
  const [status, setStatus] = useState(initialFilter?.status ?? STATUS_BY_TAB[initialTab] ?? '')
  const [overdueFilter, setOverdueFilter] = useState(initialFilter?.overdue ?? false)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [semesters, setSemesters] = useState([])
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState(initialTab)

  useEffect(() => {
    academicService
      .getSemesters()
      .then((list) => setSemesters(Array.isArray(list) ? list : list?.items || []))
      .catch(() => setSemesters([]))
  }, [])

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
    // Tìm theo MSSV / mã đơn thì tìm trên mọi trạng thái của tab Đơn mượn
    if (tab === 0 && searchInput.trim()) {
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
      setTab(2)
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


  return (
    <PortalLayout
      headerTitle="Xử lý đơn mượn"
      headerSubtitle="Xử lý đơn đã duyệt: giao linh kiện, nhận trả và theo dõi đơn của lab mình"
      activeMenuKey="handover"
    >
      <Container maxWidth="xl" sx={{ py: 3 }}>
        
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {realtimeUnavailable && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Kết nối cập nhật tự động đang không khả dụng.
          </Alert>
        )}
        {actionError && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setActionError('')}>{actionError}</Alert>}

        <SummaryStatCards
          items={[
            { label: 'Chờ lab xác nhận', value: Number(todo?.toAccept || 0).toLocaleString('vi-VN'), color: '#245B8E' },
            { label: 'Chờ giao linh kiện', value: Number(todo?.toHandOver || 0).toLocaleString('vi-VN'), color: '#8F5212' },
            { label: 'Phiếu trả chờ xử lý', value: Number(todo?.slips || 0).toLocaleString('vi-VN'), color: '#1F5E40' },
            { label: 'Tổng đơn theo bộ lọc', value: Number(totalCount || requests.length || 0).toLocaleString('vi-VN') },
          ]}
        />

        <Paper variant="outlined" sx={{ mb: 2 }}>
          <Tabs
            value={tab}
            variant="scrollable"
            scrollButtons="auto"
            onChange={(_, value) => {
              setTab(value)
              setPage(1)
              setOverdueFilter(false)
              if (value === 2) setStatus('Ready')
              else if (value === 3) setStatus('Borrowing')
              else if (value === 0) setStatus('Approved')
            }}
            aria-label="Danh sách đơn Lab"
          >
            <Tab value={0} label={<TabLabel text="Đơn mượn" count={todo.toAccept} />} />
            <Tab value={2} label={<TabLabel text="Giao linh kiện" count={todo.toHandOver} />} />
            <Tab value={3} label={<TabLabel text="Nhận trả" count={todo.slips} />} />
          </Tabs>

          <>
          {tab === 3 && (
            <Box sx={{ borderBottom: '1px solid #eef0f6' }}>
              <Typography sx={{ fontWeight: 800, px: { xs: 2, sm: 3 }, pt: 2 }}>Phiếu trả</Typography>
              <LabReturnSlips />
              <Typography sx={{ fontWeight: 800, px: { xs: 2, sm: 3 }, pb: 0.5 }}>Đơn đang mượn</Typography>
            </Box>
          )}
          {/* Thanh tìm kiếm & bộ lọc trạng thái đơn mượn */}
          <Box component="form" onSubmit={handleSearch} sx={{ p: 2 }}>
            <Grid container spacing={1.5} alignItems="center">
              <Grid size={{ xs: 12, sm: 7, md: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label={
                    tab === 2
                      ? 'Tìm đơn theo MSSV, mã đơn...'
                      : 'Tìm mã đơn, sinh viên, MSSV, đề tài...'
                  }
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  slotProps={
                    tab === 2
                      ? {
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
                        }
                      : undefined
                  }
                />
                {tab === 2 && (
                  <input
                    ref={cardInputRef}
                    hidden
                    type="file"
                    accept={IMAGE_ACCEPT}
                    capture="environment"
                    onChange={handleStudentCardPhoto}
                  />
                )}
              </Grid>
              <Grid size={{ xs: 'auto' }}>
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
                  sx={{ minWidth: 185 }}
                >
                  <MenuItem value="">Tất cả học kỳ</MenuItem>
                  {semesters.map((s) => (
                    <MenuItem key={s.semesterId} value={s.semesterId}>
                      {s.term} {s.year} ({s.semesterCode})
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 'auto' }}>
                <Button type="submit" variant="contained" startIcon={<SearchIcon />} sx={{ textTransform: 'none', height: 40 }}>
                  Tìm kiếm
                </Button>
              </Grid>
              {search && (
                <Grid size={{ xs: 'auto' }}>
                  <Button
                    variant="outlined"
                    onClick={() => {
                      setSearchInput('')
                      setSearch('')
                      setPage(1)
                    }}
                    sx={{ textTransform: 'none', height: 40 }}
                  >
                    Xóa tìm
                  </Button>
                </Grid>
              )}
            </Grid>

            {/* Dải nút lọc trạng thái 1 chạm */}
            {(tab === 0 || tab === 3) && (() => {
              let filterOptions = ORDER_STATUS_FILTERS
              if (tab === 3) filterOptions = RETURN_DESK_FILTERS
              return (
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 1.75 }}>
                  {filterOptions.map((opt) => {
                    const active = overdueFilter === opt.overdue && status === opt.status
                    return (
                      <Button
                        key={opt.key}
                        type="button"
                        size="small"
                        variant={active ? 'contained' : 'outlined'}
                        onClick={() => {
                          setPage(1)
                          setStatus(opt.status)
                          setOverdueFilter(opt.overdue)
                        }}
                        sx={{
                          textTransform: 'none',
                          borderRadius: '999px',
                          fontWeight: 700,
                          fontSize: 12,
                          px: 1.75,
                          py: 0.35,
                          boxShadow: 'none',
                          bgcolor: active ? (opt.overdue ? '#dc2626' : '#0058be') : 'background.paper',
                          borderColor: active ? (opt.overdue ? '#dc2626' : '#0058be') : 'divider',
                          color: active ? '#ffffff' : 'text.primary',
                          '&:hover': {
                            bgcolor: active ? (opt.overdue ? '#b91c1c' : '#0049a3') : 'action.hover',
                            borderColor: active ? (opt.overdue ? '#b91c1c' : '#0049a3') : 'text.secondary',
                          },
                        }}
                      >
                        {opt.label}
                        {opt.key === 'Approved' && newOrderCount > 0 ? ` (${newOrderCount})` : ''}
                      </Button>
                    )
                  })}
                </Box>
              )
            })()}

            {tab === 2 && cardMessage && (
              <Alert severity={cardMessage.severity} sx={{ mt: 1.5 }}>{cardMessage.text}</Alert>
            )}
          </Box>

          <Divider />

          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress /></Box>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell sx={{ fontWeight: 700 }}>Mã đơn</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Sinh viên</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Lớp</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Đề tài</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>Số món</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Lab nhận</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Hạn trả</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Số ngày trễ</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Trạng thái</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Thao tác</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {requests.map((request) => (
                    <TableRow
                      hover
                      key={getId(request)}
                      selected={getId(request) === selectedRequestId}
                      onClick={() => {
                        const requestId = getId(request)
                        setSelectedRequestId(requestId)
                        loadDetail(requestId)
                      }}
                      sx={{ cursor: 'pointer' }}
                    >
                      <TableCell sx={{ fontWeight: 700, color: 'primary.main', whiteSpace: 'nowrap' }}>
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
                      <TableCell sx={{ fontWeight: 700 }}>{request.requesterName || '—'}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{request.classCode || '—'}</TableCell>
                      <TableCell sx={{ minWidth: 180, maxWidth: 260 }}>{request.projectTitle || '—'}</TableCell>
                      <TableCell align="right">{typeof request.itemCount === 'number' ? request.itemCount : '—'}</TableCell>
                      <TableCell title={labName(request)} sx={{ whiteSpace: 'nowrap' }}>{labCode(request)}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600, color: isOverdue(request) ? '#dc2626' : 'inherit' }}>
                        {formatVietnamDate(request.dueDate)}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: isOverdue(request) && getDaysOverdue(request.dueDate) > 0 ? '#dc2626' : 'text.secondary' }}>
                        {isOverdue(request) && getDaysOverdue(request.dueDate) > 0
                          ? `${getDaysOverdue(request.dueDate)} ngày`
                          : '—'}
                      </TableCell>
                      <TableCell>
                        {isOverdue(request) ? (
                          <Chip size="small" color="error" label="Quá hạn" />
                        ) : (
                          (() => {
                            const meta = getBorrowRequestStatusMeta(request.status, request)
                            return <Chip size="small" label={meta.label} sx={meta.sx} />
                          })()
                        )}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {isOverdue(request) ? (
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
                        ) : (
                          <Button
                            size="small"
                            variant="text"
                            onClick={(e) => {
                              e.stopPropagation()
                              const requestId = getId(request)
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
                  ))}
                  {!requests.length && (
                    <TableRow>
                      <TableCell colSpan={10} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                        {tab === 2
                          ? 'Không tìm thấy đơn sẵn sàng giao.'
                          : tab === 3
                            ? 'Không có đơn đang mượn cần nhận trả.'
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
          </>
        </Paper>

        <Drawer
          anchor="right"
          open={(tab === 0 || tab === 2 || tab === 3) && Boolean(selectedRequestId)}
          onClose={closeDetail}
        >
          <Box sx={{ width: { xs: '100vw', sm: 560, md: 720 }, p: { xs: 2, md: 3 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Typography sx={{ fontWeight: 800, color: '#64748b', fontSize: 13 }}>Chi tiết đơn mượn</Typography>
              <IconButton onClick={closeDetail} aria-label="Đóng">
                <CloseIcon />
              </IconButton>
            </Box>
            {detailLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
            ) : detailError ? (
              <Alert severity="error">{detailError}</Alert>
            ) : requestDetail ? (
              <Stack spacing={2}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                  <Box>
                    <Typography variant="h6" fontWeight={700}>{requestDetail.requestCode}</Typography>
                  </Box>
                  {(() => {
                    const meta = getBorrowRequestStatusMeta(requestDetail.status, requestDetail)
                    return <Chip label={meta.label} sx={meta.sx} />
                  })()}
                </Box>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">Sinh viên</Typography>
                    <Typography fontWeight={600}>{requestDetail.requesterName || '—'}</Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">MSSV</Typography>
                    <Typography fontWeight={600}>{requestDetail.studentCode || '—'}</Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">Lớp</Typography>
                    <Typography fontWeight={600}>{requestDetail.classCode || '—'}</Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">Đề tài</Typography>
                    <Typography fontWeight={600}>{requestDetail.projectTitle || '—'}</Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">Lab nhận linh kiện</Typography>
                    <Typography fontWeight={600}>{labLabel(requestDetail)}</Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">Ngày gửi đơn</Typography>
                    <Typography fontWeight={600}>{formatVietnamDate(requestDetail.requestDate)}</Typography>
                  </Grid>
                  {requestDetail.status === 'Ready' && requestDetail.borrowDate && (
                    <Grid size={{ xs: 12, sm: 3 }}>
                      <Typography variant="caption" color="text.secondary">Ngày hẹn nhận</Typography>
                      <Typography fontWeight={600}>{formatVietnamDate(requestDetail.borrowDate)}</Typography>
                    </Grid>
                  )}
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">Hạn trả</Typography>
                    <Typography fontWeight={600} color={isOverdue(requestDetail) ? 'error.main' : 'inherit'}>
                      {formatVietnamDate(requestDetail.dueDate)}
                    </Typography>
                  </Grid>
                  {lecturerDecision && (
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <Typography variant="caption" color="text.secondary">
                        {lecturerDecision.rejected ? 'GV từ chối' : 'GV duyệt'}
                      </Typography>
                      <Typography fontWeight={600}>
                        {lecturerDecision.reviewerName || '—'} · {formatVietnamDateTime(lecturerDecision.reviewedAt)}
                      </Typography>
                    </Grid>
                  )}
                </Grid>
                {lecturerDecision?.comment && (
                  <Alert severity="warning" icon={false}>
                    <strong>Nhận xét của GV:</strong> {lecturerDecision.comment}
                  </Alert>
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
                <Divider />
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                  <Typography fontWeight={600}>Danh sách linh kiện yêu cầu ({detailItems.length}):</Typography>
                  {['Borrowing', 'Overdue'].includes(requestDetail.status) && detailItems.length > 0 && (
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <Chip
                        size="small"
                        label={`Đã trả: ${detailItems.filter((i) => Boolean(i.returnedAt) || String(i.status || '').toLowerCase() === 'returned').length}/${detailItems.length}`}
                        sx={{ bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700, fontSize: 11 }}
                      />
                    </Box>
                  )}
                </Box>
                <TableContainer>
                  <Table size="small">
                    <TableHead><TableRow><TableCell>Linh kiện</TableCell><TableCell>Loại quản lý</TableCell><TableCell>Số lượng</TableCell><TableCell>Trạng thái dòng</TableCell>{showLineActions && <TableCell align="right">Thao tác</TableCell>}</TableRow></TableHead>
                    <TableBody>
                      {detailItems.map((item) => {
                        const statusInfo = getItemStatusInfo(item, requestDetail.status)
                        return (
                          <TableRow key={item.borrowItemId}>
                            <TableCell>{item.componentName}</TableCell>
                            <TableCell><TrackingTypeBadge type={item.trackingType} /></TableCell>
                            <TableCell>{item.quantity} {item.unit || ''}</TableCell>
                            <TableCell>
                              <Chip
                                size="small"
                                label={statusInfo.label}
                                sx={{
                                  bgcolor: statusInfo.bgcolor,
                                  color: statusInfo.textColor,
                                  fontWeight: 700,
                                  fontSize: 11,
                                }}
                              />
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
        </Drawer>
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
