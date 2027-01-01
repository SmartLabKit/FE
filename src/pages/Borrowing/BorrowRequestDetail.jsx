import { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Paper, Snackbar, Stack, Typography } from '@mui/material'
import { ArrowBack as ArrowBackIcon, AssignmentReturn as AssignmentReturnIcon, Cancel as CancelIcon } from '@mui/icons-material'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import { useAuth } from '../../context/AuthContext'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { borrowService } from '../../services/borrowService'
import { formatVietnamDate, formatVietnamDateTime } from '../../utils/dateFormatting'
import { getBorrowRequestStatusMeta, getShownPurpose } from './borrowHelpers'
import { labLabel } from '../../utils/labLabel'
import ReturnRow, { RowGroup, StatusPill } from './ReturnRow'
import HandoverPhotos from '../../components/borrowing/HandoverPhotos'
import ReturnSlipDialog from './ReturnSlipDialog'
import { COLORS, daysUntil, isConsumable, itemSubtitle, returnResult, shortDate, slipStatusText } from './returnSlipHelpers'

const isBorrowed = (request) => ['Borrowing', 'Overdue'].includes(request?.status)
const detailCardSx = { border: '1px solid #e4e6ef', borderRadius: 2.5 }
const listHeight = (count) => count > 5 ? 340 : undefined

/** Chữ trạng thái của một món trong đơn; món đang mượn để trống, trạng thái phiếu trả xem ở mục Phiếu trả. */
function itemStatus(item, request) {
  const result = returnResult(item, item.status, item.quantity)
  if (result) {
    const day = item.returnedAt ? ` ${shortDate(item.returnedAt)}` : ''
    const disposal = item.disposalCode ? ` · Phiếu hủy ${item.disposalCode}` : ''
    return { ...result, text: `${result.text}${day}${disposal}` }
  }
  if (item.status === 'Issued') return null
  if (isBorrowed(request)) return { text: 'Thiết bị thay thế, chờ giao', color: COLORS.blue }
  if (['Approved', 'Ready'].includes(request.status)) return { text: 'Chờ giao', color: COLORS.grey }
  if (['Cancelled', 'Rejected'].includes(request.status)) return { text: 'Không giao', color: COLORS.grey }
  return null
}

function dueText(dueDate) {
  const days = daysUntil(dueDate)
  if (days < 0) return { text: `quá hạn ${-days} ngày`, color: COLORS.red }
  if (days === 0) return { text: 'hôm nay', color: COLORS.red }
  return { text: `còn ${days} ngày`, color: days <= 7 ? COLORS.amber : COLORS.grey }
}

/** Ô tóm tắt nhỏ trong thẻ đầu: nhãn xám, giá trị đậm, dòng chú thích màu. */
function SummaryBox({ label, value, note, noteColor }) {
  return (
    <Box sx={{ bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', borderRadius: 2, px: 1.75, py: 1.25 }}>
      <Typography sx={{ fontSize: 12, color: COLORS.grey, fontWeight: 600 }}>{label}</Typography>
      <Typography sx={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{value}</Typography>
      {note && <Typography sx={{ fontSize: 12, fontWeight: 600, color: noteColor || COLORS.grey }}>{note}</Typography>}
    </Box>
  )
}

export default function BorrowRequestDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, hasRole } = useAuth()
  const [request, setRequest] = useState(null)
  const [loading, setLoading] = useState(true)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })
  const [returnOpen, setReturnOpen] = useState(Boolean(location.state?.returnItemIds))
  const isStudent = user?.roleLabel === 'STUDENT' || user?.roles?.some((role) => role.toLowerCase() === 'student')
  const isStaff = hasRole?.('LabStaff')
  const isLecturer = hasRole?.('Lecturer')
  const fromTracking = isLecturer && location.state?.fromLecturerBorrowTracking === true
  const fromPath = location.state?.fromPath
  const fromLabel = location.state?.fromLabel
  const hasMyRequests = isStudent || isLecturer
  const backLabel = fromLabel || (isStaff ? 'Xử lý đơn' : isStudent ? 'Đơn mượn của tôi' : 'Quay lại')
  const returnToAudit = (() => {
    try {
      return window.sessionStorage.getItem('smartlab:returnToAudit') || ''
    } catch {
      return ''
    }
  })()

  const goBack = () => {
    if (returnToAudit) {
      try { window.sessionStorage.removeItem('smartlab:returnToAudit') } catch { /* ignore */ }
      navigate(returnToAudit)
    } else if (fromPath) navigate(fromPath)
    else if (fromTracking) navigate(-1)
    else if (isStaff) navigate('/borrow/lab-orders')
    else if (hasMyRequests) navigate('/borrow/my-requests')
    else navigate(-1)
  }
  const canCancel = isStudent && ['Approved', 'Ready'].includes(request?.status)

  useEffect(() => {
    let active = true
    borrowService.getBorrowRequestById(id)
      .then((result) => {
        if (active) setRequest(result)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Không thể tải chi tiết đơn mượn.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  const reload = useCallback(() => {
    borrowService.getBorrowRequestById(id).then(setRequest).catch(() => {})
  }, [id])
  useEntityChanged(reload)

  const borrowed = isBorrowed(request)
  const items = request?.items || []
  const stillOut = items.filter((item) => item.status === 'Issued')
  const mustReturn = stillOut.filter((item) => !isConsumable(item))
  const consumableOut = stillOut.filter((item) => isConsumable(item))
  const others = items.filter((item) => item.status !== 'Issued')
  const displayedItems = borrowed ? mustReturn : items
  const slips = request?.returnSlips || []
  const photos = request?.photos || []
  const returnable = stillOut.filter((item) => !item.returnSlipId)
  const canReturn = Boolean(request?.canCreateReturnSlip) && returnable.length > 0
  const due = request?.dueDate ? dueText(request.dueDate) : null

  const handleCancel = async () => {
    setCancelling(true)
    setError('')
    try {
      const result = await borrowService.cancelBorrowRequest(id, {})
      setRequest(result)
      setToast({ open: true, message: 'Đã hủy đơn mượn và hoàn trả hàng đã giữ về kho.', severity: 'success' })
    } catch (requestError) {
      setError(requestError.message || 'Không thể hủy đơn mượn.')
    } finally {
      setCancelling(false)
    }
  }

  return (
    <PortalLayout headerTitle="Chi tiết đơn mượn" headerSubtitle={request?.requestCode || 'Đơn mượn của tôi'}>
      <>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={goBack}
          sx={{ mb: 2, textTransform: 'none', fontWeight: 700 }}
        >
          {backLabel}
        </Button>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
        ) : error && !request ? (
          <Alert severity="error">{error}</Alert>
        ) : request && (
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}

            {/* Thẻ đầu: mã đơn, trạng thái, đề tài · lab và các ô tóm tắt */}
            <Paper elevation={0} sx={{ ...detailCardSx, p: { xs: 2, sm: 3 } }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 2, alignItems: 'center' }}>
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                    <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: 20, sm: 24 }, color: '#0f172a', overflowWrap: 'anywhere' }}>
                      {request.requestCode}
                    </Typography>
                    <StatusPill
                      status={{
                        text: getBorrowRequestStatusMeta(request.status, request).label,
                        color: getBorrowRequestStatusMeta(request.status, request).sx?.color || COLORS.grey,
                      }}
                    />
                  </Box>
                  <Typography sx={{ fontSize: 14, color: COLORS.grey, mt: 0.5, overflowWrap: 'anywhere' }}>
                    {[request.isSupplementary && 'Mượn bổ sung', request.projectTitle, labLabel(request)].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>

                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}>
                  {request.dueDate && (
                    <SummaryBox
                      label="Hạn trả"
                      value={formatVietnamDate(request.dueDate)}
                      note={borrowed ? due.text : ''}
                      noteColor={due?.color}
                    />
                  )}
                  {request.status === 'Ready' && request.borrowDate && (
                    <SummaryBox label="Ngày nhận" value={formatVietnamDate(request.borrowDate)} note="mang thẻ sinh viên" noteColor={COLORS.blue} />
                  )}
                  {borrowed && (
                    <SummaryBox
                      label="Phải trả"
                      value={`${mustReturn.length} món`}
                      note={consumableOut.length > 0 ? `+${consumableOut.length} tiêu hao (tùy chọn)` : ''}
                    />
                  )}
                  {borrowed && <SummaryBox label="Phiếu trả" value={slips.length} />}
                </Box>
              </Box>
              {request.rejectReason && <Alert severity="warning" sx={{ mt: 2 }}>{request.rejectReason}</Alert>}
            </Paper>

            {canCancel && (
              <Alert
                severity="warning"
                action={
                  <Button
                    color="error"
                    startIcon={cancelling ? <CircularProgress size={16} /> : <CancelIcon />}
                    disabled={cancelling}
                    onClick={handleCancel}
                  >
                    {cancelling ? 'Đang hủy...' : 'Hủy đơn'}
                  </Button>
                }
              >
                Bạn có thể hủy đơn đã duyệt trước khi Lab giao linh kiện.
              </Alert>
            )}

            {borrowed && !canReturn && (
              <Alert severity={request.status === 'Overdue' || Boolean(request.isOverdue) ? 'error' : 'info'} sx={{ borderRadius: 2 }}>
                {request.status === 'Overdue' || Boolean(request.isOverdue)
                  ? `Đơn này đã quá hạn trả. Chỉ người tạo đơn (${request.requesterName || 'trưởng nhóm'}) mới tạo được phiếu trả — vui lòng liên hệ trưởng nhóm hoặc mang thiết bị tới phòng Lab để hoàn trả.`
                  : `Chỉ người tạo đơn (${request.requesterName || 'trưởng nhóm'}) mới có thể tạo phiếu trả linh kiện cho đơn này.`}
              </Alert>
            )}

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 3fr) minmax(0, 2fr)' },
                gap: 2,
                alignItems: 'start',
              }}
            >
              <Stack spacing={2} sx={{ minWidth: 0 }}>
                <RowGroup
                  title={borrowed ? 'Phải trả' : 'Linh kiện'}
                  count={displayedItems.length}
                  maxBodyHeight={listHeight(displayedItems.length)}
                  footer={canReturn && (
                    <Button
                      fullWidth
                      variant="contained"
                      startIcon={<AssignmentReturnIcon />}
                      onClick={() => setReturnOpen(true)}
                      sx={{ mt: 1.5, py: 1.25, textTransform: 'none', fontWeight: 700, borderRadius: 2, bgcolor: '#1F3A5F', boxShadow: 'none' }}
                    >
                      Trả linh kiện
                    </Button>
                  )}
                >
                  {displayedItems.map((item) => (
                    <ReturnRow key={item.borrowItemId} title={item.componentName} subtitle={itemSubtitle(item)} status={itemStatus(item, request)} />
                  ))}
                  {displayedItems.length === 0 && (
                    <Typography sx={{ py: 2, color: COLORS.grey, fontSize: 14 }}>
                      {items.length === 0
                        ? 'Đơn chưa có linh kiện.'
                        : consumableOut.length > 0
                          ? 'Không còn thiết bị bắt buộc trả.'
                          : request?.status === 'ClosedWithLoss'
                            ? 'Đơn đã đóng (có linh kiện mất mát).'
                            : 'Đã trả hết linh kiện.'}
                    </Typography>
                  )}
                </RowGroup>

                {borrowed && consumableOut.length > 0 && (
                  <RowGroup
                    title="Vật tư tiêu hao (không bắt buộc trả)"
                    count={consumableOut.length}
                    maxBodyHeight={listHeight(consumableOut.length)}
                  >
                    {consumableOut.map((item) => (
                      <ReturnRow
                        key={item.borrowItemId}
                        title={item.componentName}
                        subtitle={itemSubtitle(item)}
                        status={{ text: 'Trả phần dư nếu có', color: COLORS.grey }}
                      />
                    ))}
                  </RowGroup>
                )}

                {borrowed && others.length > 0 && (
                  <RowGroup title="Đã xử lý" count={others.length} maxBodyHeight={listHeight(others.length)}>
                    {others.map((item) => (
                      <ReturnRow key={item.borrowItemId} title={item.componentName} subtitle={itemSubtitle(item)} status={itemStatus(item, request)} />
                    ))}
                  </RowGroup>
                )}
              </Stack>

              <Stack spacing={2} sx={{ minWidth: 0 }}>
                {slips.length > 0 && (
                  <RowGroup title="Phiếu trả" count={slips.length} maxBodyHeight={listHeight(slips.length)}>
                    {slips.map((slip) => (
                      <ReturnRow
                        key={slip.returnSlipId}
                        title={slip.slipCode}
                        subtitle={`${slip.itemCount} món`}
                        status={slipStatusText(slip)}
                        onClick={() =>
                          navigate(`/borrow/return-slips/${slip.returnSlipId}`, {
                            state: {
                              fromPath: `/borrow/requests/${id}`,
                              fromLabel: request?.requestCode ? `Đơn ${request.requestCode}` : 'Chi tiết đơn mượn',
                            },
                          })
                        }
                      />
                    ))}
                  </RowGroup>
                )}

                {photos.length > 0 && (
                  <RowGroup title="Ảnh giao nhận" count={photos.length} maxBodyHeight={listHeight(photos.length)}>
                    <HandoverPhotos photos={photos} sx={{ pt: 2 }} />
                  </RowGroup>
                )}

                <RowGroup title="Thông tin đơn">
                  <Typography sx={{ py: 1.5, fontSize: 13, color: COLORS.grey, lineHeight: 1.7, overflowWrap: 'anywhere' }}>
                    {request.requesterName} ({request.studentCode}) · {request.classCode}
                    <br />
                    Gửi {formatVietnamDateTime(request.requestDate)}
                    {getShownPurpose(request.purpose) && (
                      <>
                        <br />
                        {getShownPurpose(request.purpose)}
                      </>
                    )}
                  </Typography>
                </RowGroup>
              </Stack>
            </Box>
          </Stack>
        )}
      </>

      {returnOpen && canReturn && (
        <ReturnSlipDialog
          borrowRequestId={id}
          items={returnable}
          preselected={location.state?.returnItemIds}
          onClose={() => setReturnOpen(false)}
          onCreated={(slip) => navigate(`/borrow/return-slips/${slip.returnSlipId}`)}
        />
      )}
      <Snackbar
        open={toast.open}
        autoHideDuration={5000}
        onClose={() => setToast((current) => ({ ...current, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity={toast.severity} onClose={() => setToast((current) => ({ ...current, open: false }))}>
          {toast.message}
        </Alert>
      </Snackbar>
    </PortalLayout>
  )
}
