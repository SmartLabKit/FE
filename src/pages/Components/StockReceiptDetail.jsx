import { useCallback, useEffect, useRef, useState } from 'react'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import {
  ArrowBack as BackIcon,
  CancelOutlined as CancelIcon,
  ChevronRight as ChevronRightIcon,
  Close as CloseIcon,
  DownloadOutlined as DownloadIcon,
  Edit as EditIcon,
  Inventory2Outlined as ComponentsIcon,
} from '@mui/icons-material'
import PortalLayout from '../../components/layout/PortalLayout'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import {
  formatVietnamDate,
  formatVietnamDateTime,
  getVietnamDateInputValue,
  isValidYmdDate,
  toReceiptReceivedAtIso,
  toSafeInvoiceDateIso,
} from '../../utils/dateFormatting'
import { INVOICE_ACCEPT, invoiceFileError } from './invoiceFile'
import { receiptStatusOf } from './inventoryLabels'

const getLines = (receipt) => receipt?.items || receipt?.lines || receipt?.receiptLines || []
const getUnits = (line) => (Array.isArray(line.units) ? line.units : [])
const money = (value) => Number(value || 0).toLocaleString('vi-VN')
const formatDateTime = (value) => formatVietnamDateTime(value)
const formatDate = (value) => formatVietnamDate(value)

// Chuyển chuỗi YYYY-MM-DD sang dd/mm/yyyy
const formatDateDisplay = (dateStr) => (!dateStr ? '—' : formatVietnamDate(dateStr))

export default function StockReceiptDetail() {
  const { receiptId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [receipt, setReceipt] = useState(null)
  const [confirmRequest, setConfirmRequest] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [checkOpen, setCheckOpen] = useState(false)

  // Edit dialog state (Thiết kế đúng theo hình 2: Nhà cung cấp, Số hóa đơn, Ngày nhận, Ngày xuất hóa đơn, Ghi chú)
  const [editOpen, setEditOpen] = useState(false)
  const [editSupplier, setEditSupplier] = useState('')
  const [editInvoiceNumber, setEditInvoiceNumber] = useState('')
  const [editReceivedAt, setEditReceivedAt] = useState('')
  const [editInvoiceDate, setEditInvoiceDate] = useState('')
  const [editNote, setEditNote] = useState('')
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState('')

  // Ref cho date input ẩn
  const receivedAtInputRef = useRef(null)
  const invoiceDateInputRef = useRef(null)

  const load = useCallback(async () => {
    try {
      setReceipt(await inventoryService.getStockReceipt(receiptId))
    } catch (loadError) {
      setError(extractErrorMessage(loadError, 'Không thể tải chi tiết phiếu nhập.'))
    }
  }, [receiptId])
  useEntityChanged(load)

  useEffect(() => {
    let active = true
    inventoryService
      .getStockReceipt(receiptId)
      .then((data) => {
        if (active) setReceipt(data)
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải chi tiết phiếu nhập.'))
      })
    return () => {
      active = false
    }
  }, [receiptId])

  const handleOpenEdit = () => {
    setEditSupplier(receipt?.supplierName || '')
    setEditInvoiceNumber(receipt?.invoiceNumber || '')
    setEditReceivedAt(getVietnamDateInputValue(receipt?.receivedAt))
    setEditInvoiceDate(receipt?.invoiceDate ? getVietnamDateInputValue(receipt.invoiceDate) : '')
    setEditNote(receipt?.note || '')
    setEditError('')
    setEditOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!editSupplier.trim()) {
      setEditError('Vui lòng nhập tên nhà cung cấp.')
      return
    }
    const todayVn = getVietnamDateInputValue()
    if (!editReceivedAt || !isValidYmdDate(editReceivedAt)) {
      setEditError('Ngày nhập kho không hợp lệ.')
      return
    }
    if (editReceivedAt > todayVn) {
      setEditError('Ngày nhập kho không được ở tương lai.')
      return
    }
    if (editInvoiceDate) {
      if (!isValidYmdDate(editInvoiceDate)) {
        setEditError('Ngày xuất hóa đơn không hợp lệ.')
        return
      }
      if (editInvoiceDate > todayVn) {
        setEditError('Ngày xuất hóa đơn không được ở tương lai.')
        return
      }
      if (editInvoiceDate > editReceivedAt) {
        setEditError('Ngày xuất hóa đơn không được sau ngày nhập kho thực tế.')
        return
      }
    }
    setEditBusy(true)
    setEditError('')

    const receivedDateUnchanged = editReceivedAt === getVietnamDateInputValue(receipt?.receivedAt)
    const isoReceivedAt =
      editReceivedAt && !receivedDateUnchanged ? toReceiptReceivedAtIso(editReceivedAt) : receipt?.receivedAt
    const isoInvoiceDate = editInvoiceDate ? toSafeInvoiceDateIso(editInvoiceDate) : null
    const noteVal = editNote.trim() || null

    // Chỉ cập nhật các trường được phép: Nhà cung cấp, Số hóa đơn, Ngày nhận, Ngày xuất hóa đơn, Ghi chú
    const payload = {
      supplierName: editSupplier.trim(),
      invoiceNumber: editInvoiceNumber.trim() || null,
      receivedAt: isoReceivedAt,
      invoiceDate: isoInvoiceDate,
      note: noteVal,
    }

    try {
      await inventoryService.updateStockReceipt(receiptId, payload)
      setNotice('Cập nhật thông tin phiếu nhập thành công.')
      setEditOpen(false)
      await load()
    } catch (saveError) {
      setEditError(extractErrorMessage(saveError, 'Không thể cập nhật phiếu nhập.'))
    } finally {
      setEditBusy(false)
    }
  }

  const uploadInvoice = async (file) => {
    if (!file) return
    const invalid = invoiceFileError(file)
    if (invalid) return setError(invalid)
    setBusy(true)
    setError('')
    try {
      await inventoryService.uploadReceiptInvoice(receiptId, file)
      setNotice('Đã đính kèm hóa đơn.')
      await load()
    } catch (uploadError) {
      setError(extractErrorMessage(uploadError, 'Không thể tải lên hóa đơn.'))
    } finally {
      setBusy(false)
    }
  }

  const cancelReceipt = () =>
    setConfirmRequest({
      title: 'Hủy phiếu nhập?',
      message: 'Số hàng của phiếu sẽ bị trừ khỏi tồn kho. Không hoàn tác được; nếu sai mặt hàng, hãy tạo phiếu mới sau khi hủy.',
      confirmText: 'Hủy phiếu',
      reasonLabel: 'Lý do hủy phiếu',
      onConfirm: doCancelReceipt,
    })

  const doCancelReceipt = async (reason) => {
    setBusy(true)
    setError('')
    try {
      await inventoryService.cancelStockReceipt(receiptId, reason)
      setNotice('Đã hủy phiếu nhập thành công. Bạn có thể tạo phiếu mới.')
      await load()
    } catch (cancelError) {
      setError(extractErrorMessage(cancelError, 'Không thể hủy phiếu nhập.'))
    } finally {
      setBusy(false)
    }
  }

  const lines = getLines(receipt)
  const isCancelled = receipt?.status === 'Cancelled'
  const currentNote = receipt?.note || ''
  const currentInvoiceDate = receipt?.invoiceDate || ''
  const showsCreatedAt = Boolean(receipt?.createdAt) && formatDate(receipt.createdAt) !== formatDate(receipt.receivedAt)

  const printReceipt = () => {
    const sheet = document.getElementById('receipt-print-sheet')
    if (!sheet) return
    const win = window.open('', '_blank', 'width=1100,height=800')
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
    <title>Phiếu nhập kho ${receipt?.receiptCode || ''}</title>
    ${styles}
    <style>
      @page { size: A4 landscape; margin: 10mm; }
      body { background: #fff !important; margin: 0; padding: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      #receipt-print-sheet { border: none !important; box-shadow: none !important; padding: 0 !important; }
    </style>
  </head>
  <body>
    ${sheet.outerHTML}
  </body>
</html>`)
    win.document.close()
    win.focus()
    window.setTimeout(() => {
      win.print()
    }, 300)
  }

  return (
    <PortalLayout headerTitle="Chi tiết phiếu nhập" headerSubtitle="Thông tin chứng từ, hàng hóa và hóa đơn">
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Button startIcon={<BackIcon />} onClick={() => navigate('/class-setup/admin/stock-receipts')} sx={{ textTransform: 'none' }}>
              Nhập kho
            </Button>
            {receipt && (
              <Chip
                size="small"
                label={receiptStatusOf(receipt.status).label}
                color={isCancelled ? 'default' : 'success'}
                sx={{ fontWeight: 700 }}
              />
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {receipt && !isCancelled && (
              <Button
                variant="outlined"
                startIcon={<ComponentsIcon />}
                onClick={() => navigate(`/class-setup/admin/components?received=receipt&receipt=${receiptId}`)}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                Xem linh kiện của phiếu
              </Button>
            )}
            {receipt && (
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={printReceipt}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                Xuất phiếu (PDF)
              </Button>
            )}
            {receipt?.invoiceUrl && (
              <Button
                variant="outlined"
                href={receipt.invoiceUrl}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                Xem hóa đơn
              </Button>
            )}
            {receipt && !isCancelled && (
              <>
                <Button
                  variant="outlined"
                  startIcon={<EditIcon />}
                  onClick={handleOpenEdit}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  Sửa phiếu
                </Button>
                <Button
                  disabled={busy}
                  color="error"
                  variant="outlined"
                  startIcon={<CancelIcon />}
                  onClick={cancelReceipt}
                  sx={{ textTransform: 'none' }}
                >
                  Hủy phiếu
                </Button>
              </>
            )}
          </Box>
        </Box>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {location.state?.invoiceError && receipt && !receipt.invoiceUrl && (
          <Alert
            severity="warning"
            sx={{ mb: 2 }}
            action={
              <Button color="inherit" component="label" size="small" disabled={busy} sx={{ textTransform: 'none', fontWeight: 700 }}>
                Tải lại hóa đơn
                <input
                  type="file"
                  hidden
                  accept={INVOICE_ACCEPT}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    uploadInvoice(file)
                  }}
                />
              </Button>
            }
          >
            Phiếu đã lưu và nhập kho, nhưng chưa tải lên được tệp hóa đơn: {location.state.invoiceError}
          </Alert>
        )}
        {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

        {receipt && (() => {
          const receivedDate = receipt.receivedAt ? new Date(receipt.receivedAt) : null
          const vnParts = receivedDate && !Number.isNaN(receivedDate.getTime())
            ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })
                .formatToParts(receivedDate)
                .reduce((acc, p) => ({ ...acc, [p.type]: p.value }), {})
            : null
          const dateText = vnParts ? `Ngày ${vnParts.day} tháng ${vnParts.month} năm ${vnParts.year}` : 'Ngày ..... tháng ..... năm ........'
          const labsSummary =
            [...new Set(lines.map((l) => l.roomCode || (l.cabinetCode ? l.cabinetCode.replace(/-T\d+$/i, '') : '')).filter(Boolean))].join(', ') || '—'
          const cellBorder = '1px solid #475569'
          const formCellSx = { border: cellBorder, px: 1.25, py: 0.75, fontSize: 13.5, verticalAlign: 'middle' }
          const formHeadSx = { ...formCellSx, fontWeight: 700, textAlign: 'center', bgcolor: '#f8fafc', color: '#0f172a' }

          return (
            <>
              {isCancelled && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  Đã hủy{receipt.cancelledAt ? ` lúc ${formatDateTime(receipt.cancelledAt)}` : ''}
                  {receipt.cancelledByName ? ` bởi ${receipt.cancelledByName}` : ''}
                  {receipt.cancelReason ? `. Lý do: ${receipt.cancelReason}` : ''}
                </Alert>
              )}
              <Paper
                id="receipt-print-sheet"
                variant="outlined"
                sx={{
                  p: { xs: 2, md: 4 },
                  borderColor: '#cbd5e1',
                  bgcolor: '#fff',
                  borderRadius: 2,
                  mb: 3,
                }}
              >
                {/* Phần đầu phiếu */}
                <Box sx={{ mb: 2 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>
                    Đơn vị: SmartLabKit
                  </Typography>
                </Box>

                {/* Tiêu đề giữa */}
                <Box sx={{ textAlign: 'center', mb: 2.5 }}>
                  <Typography sx={{ fontWeight: 800, fontSize: 22, letterSpacing: 0.5, color: '#0f172a' }}>
                    PHIẾU NHẬP KHO
                  </Typography>
                  <Typography sx={{ fontStyle: 'italic', fontWeight: 600, fontSize: 14, mt: 0.25 }}>
                    {dateText}
                  </Typography>
                  <Typography sx={{ fontSize: 14, mt: 0.25 }}>
                    Số: <strong>{receipt.receiptCode || receipt.receiptId}</strong>
                  </Typography>
                </Box>

              {/* Thông tin chứng từ theo field của hệ thống */}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.6, mb: 2.5, fontSize: 14 }}>
                <Typography fontSize={14}>
                  - Nhà cung cấp / Người giao: <strong>{receipt.supplierName || '—'}</strong>
                </Typography>
                <Typography fontSize={14}>
                  - Số hóa đơn: <strong>{receipt.invoiceNumber || '—'}</strong>
                  {'   ·   '}
                  Ngày xuất hóa đơn: <strong>{currentInvoiceDate ? formatDate(currentInvoiceDate) : '—'}</strong>
                </Typography>
                <Typography fontSize={14}>
                  - Nhập tại lab: <strong>{labsSummary}</strong>
                  {showsCreatedAt && (
                    <>
                      {'   ·   '}
                      Ngày tạo phiếu: <strong>{formatDateTime(receipt.createdAt)}</strong>
                    </>
                  )}
                </Typography>
                {currentNote && (
                  <Typography fontSize={14} sx={{ whiteSpace: 'pre-wrap' }}>
                    - Ghi chú: {currentNote}
                  </Typography>
                )}
              </Box>

              {/* Bảng hàng hóa kẻ khung theo Mẫu 01-VT */}
              <TableContainer sx={{ mb: 2.5 }}>
                <Table size="small" sx={{ borderCollapse: 'collapse', border: cellBorder }}>
                  <TableHead>
                    <TableRow>
                      <TableCell rowSpan={2} sx={{ ...formHeadSx, width: 48 }}>STT</TableCell>
                      <TableCell rowSpan={2} sx={{ ...formHeadSx, minWidth: 210 }}>Tên, nhãn hiệu, quy cách linh kiện</TableCell>
                      <TableCell rowSpan={2} sx={{ ...formHeadSx, width: 95 }}>Mã số</TableCell>
                      <TableCell rowSpan={2} sx={{ ...formHeadSx, width: 85 }}>Đơn vị tính</TableCell>
                      <TableCell rowSpan={2} sx={{ ...formHeadSx, width: 115 }}>Tủ lưu trữ</TableCell>
                      <TableCell colSpan={2} sx={formHeadSx}>Số lượng</TableCell>
                      <TableCell rowSpan={2} sx={{ ...formHeadSx, width: 120 }}>Đơn giá</TableCell>
                      <TableCell rowSpan={2} sx={{ ...formHeadSx, width: 130 }}>Thành tiền</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell sx={{ ...formHeadSx, width: 95 }}>Theo chứng từ</TableCell>
                      <TableCell sx={{ ...formHeadSx, width: 90 }}>Thực nhập</TableCell>
                    </TableRow>
                    <TableRow>
                      {['A', 'B', 'C', 'D', 'E', '1', '2', '3', '4'].map((code) => (
                        <TableCell key={code} sx={{ ...formHeadSx, py: 0.4, fontSize: 12.5 }}>{code}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {lines.map((line, idx) => {
                      const docQty = Number(line.documentQuantity ?? line.quantity ?? 0)
                      const actualQty = Number(line.quantity || 0)
                      const lineTotal = actualQty * Number(line.unitPrice || 0)
                      return (
                        <TableRow key={line.receiptItemId || line.id || idx} hover>
                          <TableCell align="center" sx={formCellSx}>{line.lineNo || idx + 1}</TableCell>
                          <TableCell sx={{ ...formCellSx, fontWeight: 600 }}>{line.componentName || '—'}</TableCell>
                          <TableCell align="center" sx={{ ...formCellSx, color: '#0058be', fontWeight: 600 }}>{line.componentCode || '—'}</TableCell>
                          <TableCell align="center" sx={formCellSx}>{line.unit || 'Cái'}</TableCell>
                          <TableCell align="center" sx={formCellSx}>{line.cabinetName || line.cabinetCode || '—'}</TableCell>
                          <TableCell align="right" sx={formCellSx}>{docQty.toLocaleString('vi-VN')}</TableCell>
                          <TableCell align="right" sx={{ ...formCellSx, fontWeight: 600 }}>{actualQty.toLocaleString('vi-VN')}</TableCell>
                          <TableCell align="right" sx={{ ...formCellSx, whiteSpace: 'nowrap' }}>
                            {Number(line.unitPrice || 0) === 0 ? '0 ₫ (Tặng)' : `${money(line.unitPrice)} ₫`}
                          </TableCell>
                          <TableCell align="right" sx={{ ...formCellSx, fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {money(lineTotal)} ₫
                          </TableCell>
                        </TableRow>
                      )
                    })}
                    {lines.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={9} align="center" sx={{ ...formCellSx, py: 3, color: 'text.secondary' }}>
                          Không có dòng hàng nào.
                        </TableCell>
                      </TableRow>
                    )}
                    <TableRow sx={{ bgcolor: '#f8fafc' }}>
                      <TableCell sx={formCellSx} />
                      <TableCell align="center" sx={{ ...formCellSx, fontWeight: 700 }}>Cộng</TableCell>
                      <TableCell sx={formCellSx} />
                      <TableCell sx={formCellSx} />
                      <TableCell sx={formCellSx} />
                      <TableCell sx={formCellSx} />
                      <TableCell sx={formCellSx} />
                      <TableCell sx={formCellSx} />
                      <TableCell align="right" sx={{ ...formCellSx, fontWeight: 800, color: '#0058be', whiteSpace: 'nowrap' }}>
                        {money(receipt.totalAmount)} ₫
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>

              {/* Tổng tiền bằng chữ */}
              <Box sx={{ mt: 0.5 }}>
                <Typography fontSize={14}>
                  - Tổng số tiền (Viết bằng chữ): <strong>{receipt.totalAmountInWords || '—'}</strong>
                </Typography>
              </Box>
            </Paper>
            </>
          )
        })()}

        {/* MODAL SỬA PHIẾU NHẬP (Thiết kế đúng theo hình thứ 2) */}
        <Dialog
          open={editOpen}
          onClose={() => !editBusy && setEditOpen(false)}
          maxWidth="xs"
          fullWidth
          PaperProps={{
            sx: {
              borderRadius: '16px',
              border: '1px solid #E2E8F0',
              bgcolor: '#f4f5f7',
              boxShadow: '0 4px 20px rgba(15, 23, 42, 0.08)',
              overflow: 'hidden',
            },
          }}
        >
          {/* Thanh tiêu đề: X | Sửa phiếu nhập | Lưu */}
          <DialogTitle
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              px: 2,
              py: 1.5,
              bgcolor: '#ffffff',
              borderBottom: '1px solid #eef0f4',
            }}
          >
            <IconButton
              size="small"
              onClick={() => setEditOpen(false)}
              disabled={editBusy}
              sx={{ color: '#0058be', p: 0.5 }}
            >
              <CloseIcon sx={{ fontSize: 20 }} />
            </IconButton>

            <Typography sx={{ fontWeight: 700, fontSize: 16, color: '#1e293b' }}>
              Sửa phiếu nhập
            </Typography>

            <Button
              onClick={handleSaveEdit}
              disabled={editBusy}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                fontSize: 16,
                color: '#0058be',
                minWidth: 'auto',
                p: 0.5,
                '&:hover': { bgcolor: 'transparent', textDecoration: 'underline' },
              }}
            >
              {editBusy ? 'Đang lưu…' : 'Lưu'}
            </Button>
          </DialogTitle>

          <DialogContent sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {editError && <Alert severity="error" sx={{ mb: 1 }}>{editError}</Alert>}

            {/* NHÀ CUNG CẤP */}
            <Box>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b', letterSpacing: 0.6, mb: 0.75 }}>
                NHÀ CUNG CẤP
              </Typography>
              <TextField
                fullWidth
                size="small"
                placeholder="Nhập nhà cung cấp..."
                value={editSupplier}
                onChange={(e) => setEditSupplier(e.target.value)}
                disabled={editBusy}
                sx={{
                  bgcolor: '#ffffff',
                  borderRadius: 2.5,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2.5,
                    bgcolor: '#ffffff',
                  },
                }}
              />
            </Box>

            {/* SỐ HÓA ĐƠN */}
            <Box>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b', letterSpacing: 0.6, mb: 0.75 }}>
                SỐ HÓA ĐƠN
              </Typography>
              <TextField
                fullWidth
                size="small"
                placeholder="Nhập số hóa đơn..."
                value={editInvoiceNumber}
                onChange={(e) => setEditInvoiceNumber(e.target.value)}
                disabled={editBusy}
                sx={{
                  bgcolor: '#ffffff',
                  borderRadius: 2.5,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2.5,
                    bgcolor: '#ffffff',
                  },
                }}
              />
            </Box>

            {/* NGÀY THÁNG (Gồm Ngày nhận và Ngày xuất hóa đơn) */}
            <Box>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b', letterSpacing: 0.6, mb: 0.75 }}>
                NGÀY THÁNG
              </Typography>
              <Box
                sx={{
                  bgcolor: '#ffffff',
                  borderRadius: 2.5,
                  border: '1px solid #e2e8f0',
                  overflow: 'hidden',
                }}
              >
                {/* Dòng Ngày nhận */}
                <Box
                  onClick={() => receivedAtInputRef.current?.showPicker?.()}
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    px: 2,
                    py: 1.5,
                    cursor: 'pointer',
                    position: 'relative',
                    '&:hover': { bgcolor: '#f8fafc' },
                  }}
                >
                  <Typography sx={{ fontSize: 14, fontWeight: 500, color: '#1e293b' }}>
                    Ngày nhập kho (thực tế)
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Typography sx={{ fontSize: 14, color: editReceivedAt ? '#1e293b' : '#94a3b8' }}>
                      {editReceivedAt ? formatDateDisplay(editReceivedAt) : '—'}
                    </Typography>
                    <ChevronRightIcon sx={{ color: '#94a3b8', fontSize: 18 }} />
                  </Box>
                  <input
                    ref={receivedAtInputRef}
                    type="date"
                    max={getVietnamDateInputValue()}
                    value={editReceivedAt}
                    onChange={(e) => setEditReceivedAt(e.target.value)}
                    onClick={(e) => e.target.showPicker?.()}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      opacity: 0,
                      width: '100%',
                      height: '100%',
                      cursor: 'pointer',
                    }}
                  />
                </Box>

                <Divider sx={{ borderColor: '#f1f5f9' }} />

                {/* Dòng Ngày xuất hóa đơn */}
                <Box
                  onClick={() => invoiceDateInputRef.current?.showPicker?.()}
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    px: 2,
                    py: 1.5,
                    cursor: 'pointer',
                    position: 'relative',
                    '&:hover': { bgcolor: '#f8fafc' },
                  }}
                >
                  <Typography sx={{ fontSize: 14, fontWeight: 500, color: '#1e293b' }}>
                    Ngày xuất hóa đơn
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Typography sx={{ fontSize: 14, color: editInvoiceDate ? '#1e293b' : '#94a3b8' }}>
                      {editInvoiceDate ? formatDateDisplay(editInvoiceDate) : '—'}
                    </Typography>
                    {editInvoiceDate && (
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation()
                          setEditInvoiceDate('')
                        }}
                        sx={{ p: 0.25, zIndex: 2, color: '#94a3b8' }}
                        title="Xóa ngày xuất hóa đơn"
                      >
                        <CloseIcon sx={{ fontSize: 15 }} />
                      </IconButton>
                    )}
                    <ChevronRightIcon sx={{ color: '#94a3b8', fontSize: 18 }} />
                  </Box>
                  <input
                    ref={invoiceDateInputRef}
                    type="date"
                    max={editReceivedAt || getVietnamDateInputValue()}
                    value={editInvoiceDate}
                    onChange={(e) => setEditInvoiceDate(e.target.value)}
                    onClick={(e) => e.target.showPicker?.()}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      opacity: 0,
                      width: '100%',
                      height: '100%',
                      cursor: 'pointer',
                    }}
                  />
                </Box>
              </Box>
            </Box>

            {/* GHI CHÚ */}
            <Box>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b', letterSpacing: 0.6, mb: 0.75 }}>
                GHI CHÚ
              </Typography>
              <TextField
                fullWidth
                multiline
                minRows={3}
                placeholder="Không bắt buộc"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                disabled={editBusy}
                sx={{
                  bgcolor: '#ffffff',
                  borderRadius: 2.5,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2.5,
                    bgcolor: '#ffffff',
                  },
                }}
              />
            </Box>

            {/* Chú thích quy định không sửa mặt hàng (Đúng theo hình thứ 2) */}
            <Typography sx={{ color: '#94a3b8', fontSize: 13, lineHeight: 1.5 }}>
              Không sửa được mặt hàng. Hãy hủy phiếu và tạo phiếu mới.
            </Typography>
          </DialogContent>
        </Dialog>
      </Box>
      <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />
    </PortalLayout>
  )
}
