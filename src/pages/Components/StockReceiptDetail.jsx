import { useCallback, useEffect, useRef, useState } from 'react'
import { exportStockReceiptDocumentPdf } from '../../utils/officialDocumentPdf'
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
  TablePagination,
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
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { downloadExcelFile } from '../../services/reportService'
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
  const { hasRole } = useAuth()
  const canManageReceipt = hasRole('InventoryManager')
  const backTarget = {
    path: location.state?.fromPath || (canManageReceipt ? '/class-setup/admin/stock-receipts' : '/reports?tab=movements'),
    label: location.state?.fromLabel || (canManageReceipt ? 'Nhập kho' : 'Thẻ kho'),
  }
  const [receipt, setReceipt] = useState(null)
  const [confirmRequest, setConfirmRequest] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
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
  const [linesPage, setLinesPage] = useState(0)
  const [linesRowsPerPage, setLinesRowsPerPage] = useState(10)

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

  const printReceipt = async () => {
    if (!receipt || pdfBusy) return
    setPdfBusy(true)
    setError('')
    try {
      await exportStockReceiptDocumentPdf(receipt, lines)
    } catch (e) {
      setError(e?.message || 'Không thể xuất file PDF.')
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <PortalLayout headerTitle="Chi tiết phiếu nhập" headerSubtitle="Thông tin chứng từ, hàng hóa và hóa đơn" breadcrumbParent={backTarget}>
      <>
        <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Button
              startIcon={<BackIcon />}
              onClick={() => navigate(backTarget.path)}
              sx={{ textTransform: 'none' }}
            >
              {backTarget.label}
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
            {receipt && (
              <>
                <Button
                  variant="outlined"
                  startIcon={<DownloadIcon />}
                  onClick={printReceipt}
                  disabled={pdfBusy}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  {pdfBusy ? 'Đang xuất PDF...' : 'Xuất phiếu (PDF)'}
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<DownloadIcon />}
                  onClick={() =>
                    downloadExcelFile(
                      `/api/stock-receipts/${receiptId}/export`,
                      undefined,
                      `PhieuNhapKho_${receipt.receiptCode || receiptId}.xlsx`,
                    ).catch((e) => setError(e.message || 'Không thể xuất file Excel.'))
                  }
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  Xuất Excel
                </Button>
              </>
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
            {canManageReceipt && receipt && !isCancelled && (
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
        {canManageReceipt && location.state?.invoiceError && receipt && !receipt.invoiceUrl && (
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
          const labsSummary =
            [...new Set(lines.map((l) => l.roomCode || (l.cabinetCode ? l.cabinetCode.replace(/-T\d+$/i, '') : '')).filter(Boolean))].join(', ') || '—'
          const totalQty = lines.reduce((sum, l) => sum + Number(l.quantity || 0), 0)

          return (
            <>
              {isCancelled && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  Đã hủy{receipt.cancelledAt ? ` lúc ${formatDateTime(receipt.cancelledAt)}` : ''}
                  {receipt.cancelledByName ? ` bởi ${receipt.cancelledByName}` : ''}
                  {receipt.cancelReason ? `. Lý do: ${receipt.cancelReason}` : ''}
                </Alert>
              )}

              {/* Thẻ thông tin chung phiếu nhập */}
              <Paper
                variant="outlined"
                sx={{
                  p: { xs: 2, md: 2.5 },
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  borderRadius: 2.5,
                  mb: 2,
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2, pb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block' }}>
                      Mã phiếu nhập
                    </Typography>
                    <Typography sx={{ fontWeight: 800, fontSize: 20, color: 'text.primary' }}>
                      {receipt.receiptCode || receipt.receiptId}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
                      Nhà cung cấp: <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{receipt.supplierName || '—'}</Box>
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block' }}>
                      Giá trị đơn
                    </Typography>
                    <Typography sx={{ fontWeight: 800, fontSize: 22, color: 'primary.main' }}>
                      {money(receipt.totalAmount)} ₫
                    </Typography>
                    <Chip
                      size="small"
                      color="info"
                      label={`Tổng nhập: ${totalQty.toLocaleString('vi-VN')} món (${lines.length} dòng)`}
                      sx={{ mt: 0.5, fontSize: 11.5 }}
                    />
                  </Box>
                </Box>

                <Grid container spacing={2} sx={{ pt: 2 }}>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Ngày nhập kho</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatDate(receipt.receivedAt)}</Typography>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Phòng Lab</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{labsSummary}</Typography>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Số hóa đơn</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{receipt.invoiceNumber || '—'}</Typography>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Ngày hóa đơn</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{currentInvoiceDate ? formatDate(currentInvoiceDate) : '—'}</Typography>
                  </Grid>
                  {receipt.createdByName && (
                    <Grid size={{ xs: 6, sm: 3 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Người lập phiếu</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{receipt.createdByName}</Typography>
                    </Grid>
                  )}
                  {showsCreatedAt && (
                    <Grid size={{ xs: 6, sm: 3 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Ngày tạo phiếu</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatDateTime(receipt.createdAt)}</Typography>
                    </Grid>
                  )}
                  {currentNote && (
                    <Grid size={{ xs: 12 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Ghi chú</Typography>
                      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', color: 'text.primary' }}>{currentNote}</Typography>
                    </Grid>
                  )}
                </Grid>
              </Paper>

              {/* Bảng danh sách linh kiện trong phiếu */}
              <Paper
                variant="outlined"
                sx={{
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  borderRadius: 2.5,
                  overflow: 'hidden',
                  mb: 3,
                }}
              >
                <Box sx={{ px: 2.5, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 15, color: 'text.primary' }}>
                    Danh sách linh kiện nhập ({lines.length})
                  </Typography>
                </Box>
                <TableContainer>
                  <Table size="small" sx={{ '& th, & td': { px: 1.5, py: 1.1 } }}>
                    <TableHead>
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell sx={{ fontWeight: 700, color: 'text.secondary', width: 44 }}>#</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Linh kiện</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>ĐVT</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Tủ lưu trữ</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="right">Số lượng nhập</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="right">Đơn giá</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="right">Thành tiền</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(() => {
                        const safePage = Math.min(linesPage, Math.max(0, Math.ceil(lines.length / linesRowsPerPage) - 1))
                        const pagedLines = lines.slice(safePage * linesRowsPerPage, safePage * linesRowsPerPage + linesRowsPerPage)
                        return pagedLines.map((line, idx) => {
                          const actualQty = Number(line.quantity || 0)
                          const unitPrice = Number(line.unitPrice || 0)
                          const lineTotal = actualQty * unitPrice
                          return (
                            <TableRow key={line.receiptItemId || line.id || (safePage * linesRowsPerPage + idx)} hover>
                              <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{line.lineNo || (safePage * linesRowsPerPage + idx + 1)}</TableCell>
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
                                      bgcolor: '#16a34a18',
                                      color: '#16a34a',
                                      flexShrink: 0,
                                    }}
                                  >
                                    <ComponentsIcon sx={{ fontSize: 16 }} />
                                  </Box>
                                  <Box sx={{ minWidth: 0 }}>
                                    <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary', lineHeight: 1.3 }}>
                                      {line.componentName || '—'}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 600 }}>
                                      {line.componentCode || '—'}
                                    </Typography>
                                  </Box>
                                </Box>
                              </TableCell>
                              <TableCell>{line.unit || 'Cái'}</TableCell>
                              <TableCell sx={{ whiteSpace: 'nowrap' }}>{line.cabinetName || line.cabinetCode || '—'}</TableCell>
                              <TableCell align="right">
                                <Chip size="small" color="info" label={actualQty.toLocaleString('vi-VN')} sx={{ fontSize: 11.5 }} />
                              </TableCell>
                              <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                {unitPrice === 0 ? (
                                  <Chip size="small" color="success" label="0 ₫ (Tặng)" sx={{ fontSize: 11 }} />
                                ) : (
                                  `${money(unitPrice)} ₫`
                                )}
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                                {money(lineTotal)} ₫
                              </TableCell>
                            </TableRow>
                          )
                        })
                      })()}
                      {lines.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                            Không có dòng hàng nào.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
                {lines.length > 0 && (
                  <TablePagination
                    component="div"
                    count={lines.length}
                    page={Math.min(linesPage, Math.max(0, Math.ceil(lines.length / linesRowsPerPage) - 1))}
                    onPageChange={(_, nextPage) => setLinesPage(nextPage)}
                    rowsPerPage={linesRowsPerPage}
                    onRowsPerPageChange={(e) => {
                      setLinesRowsPerPage(parseInt(e.target.value, 10))
                      setLinesPage(0)
                    }}
                    rowsPerPageOptions={[10, 25, 50]}
                    labelRowsPerPage="Số dòng/trang"
                    labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
                    sx={{ borderTop: '1px solid', borderColor: 'divider' }}
                  />
                )}
                <Box sx={{ px: 2.5, py: 1.75, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'action.hover', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    Bằng chữ: <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{receipt.totalAmountInWords || '—'}</Box>
                  </Typography>
                  <Typography sx={{ fontWeight: 800, fontSize: 16, color: 'primary.main' }}>
                    Tổng cộng: {money(receipt.totalAmount)} ₫
                  </Typography>
                </Box>
              </Paper>
            </>
          )
        })()}

        {/* MODAL SỬA PHIẾU NHẬP (Thiết kế đúng theo hình thứ 2) */}
        <Dialog
          open={canManageReceipt && editOpen}
          onClose={() => !editBusy && setEditOpen(false)}
          maxWidth="xs"
          fullWidth
          PaperProps={{
            sx: {
              borderRadius: '16px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.default',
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
              bgcolor: 'background.paper',
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}
          >
            <IconButton
              size="small"
              onClick={() => setEditOpen(false)}
              disabled={editBusy}
              sx={{ color: 'primary.main', p: 0.5 }}
            >
              <CloseIcon sx={{ fontSize: 20 }} />
            </IconButton>

            <Typography sx={{ fontWeight: 700, fontSize: 16, color: 'text.primary' }}>
              Sửa phiếu nhập
            </Typography>

            <Button
              onClick={handleSaveEdit}
              disabled={editBusy}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                fontSize: 16,
                color: '#1F3A5F',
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
                  bgcolor: 'background.paper',
                  borderRadius: 2.5,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2.5,
                    bgcolor: 'background.paper',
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
                  bgcolor: 'background.paper',
                  borderRadius: 2.5,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2.5,
                    bgcolor: 'background.paper',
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
                  bgcolor: 'background.paper',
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
                  bgcolor: 'background.paper',
                  borderRadius: 2.5,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2.5,
                    bgcolor: 'background.paper',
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
      </>
      <ConfirmDialog request={canManageReceipt ? confirmRequest : null} onClose={() => setConfirmRequest(null)} />
    </PortalLayout>
  )
}
