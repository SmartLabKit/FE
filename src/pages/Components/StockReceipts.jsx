import { useEffect, useLayoutEffect, useMemo, useState, useCallback } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useTableSort } from '../../hooks/useTableSort'
import {
  Add as AddIcon,
  ArrowBack as BackIcon,
  Download as DownloadIcon,
  ReceiptLong as ReceiptIcon,
  Search as SearchIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  MenuItem,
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
import { useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import DotStatus from '../../components/common/DotStatus'
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import StableColumnTable from '../../components/common/StableColumnTable'
import useStableTableColumns from '../../hooks/useStableTableColumns'
import { inventoryService } from '../../services/inventoryService'
import { downloadExcelFile } from '../../services/reportService'
import { extractErrorMessage } from '../../services/api'
import { formatVietnamDate, getVietnamDateInputValue, isValidYmdDate } from '../../utils/dateFormatting'
import { receiptStatusOf } from './inventoryLabels'

// Format hiển thị ngày theo chuẩn vi-VN: dd/mm/yyyy
const formatDate = (value) => formatVietnamDate(value)

// Chuyển đổi giá trị ngày sang YYYY-MM-DD theo giờ địa phương để so sánh chính xác
const toYMD = (val) => getVietnamDateInputValue(val)

const formatMoney = (value) => Number(value || 0).toLocaleString('vi-VN')

export default function StockReceipts() {
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const [params] = useSearchParams()
  const requestedFrom = params.get('fromDate')?.trim()
  const requestedTo = params.get('toDate')?.trim()
  const hasDateRange = isValidYmdDate(requestedFrom) && isValidYmdDate(requestedTo) && requestedFrom <= requestedTo
  const [receipts, setReceipts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Các state tìm kiếm và lọc
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [fromDate, setFromDate] = useState(hasDateRange ? requestedFrom : '')
  const [toDate, setToDate] = useState(hasDateRange ? requestedTo : '')

  // State phân trang: mặc định 10 phiếu 1 trang, cho phép đổi 10, 20, 30
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const { tableProps, capture } = useStableTableColumns(JSON.stringify([keyword, supplierFilter, fromDate, toDate, rowsPerPage]))

  useLayoutEffect(() => {
    if (navigationType === 'PUSH') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [navigationType])

  // Dữ liệu đổi ở nơi khác (người khác thao tác) thì tự tải lại, không cần F5
  const [liveKey, setLiveKey] = useState(0)
  const bumpLive = useCallback(() => setLiveKey((key) => key + 1), [])
  useEntityChanged(bumpLive)

  useEffect(() => {
    let active = true
    inventoryService
      .getStockReceipts()
      .then((items) => {
        if (active) setReceipts(items)
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải danh sách phiếu nhập.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [liveKey])

  // Trích xuất danh sách nhà cung cấp duy nhất từ dữ liệu thực tế
  const suppliers = useMemo(() => {
    const set = new Set()
    receipts.forEach((r) => {
      if (r.supplierName?.trim()) {
        set.add(r.supplierName.trim())
      }
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'))
  }, [receipts])

  // Trích xuất danh sách trạng thái thực tế có trong danh sách
  const statuses = useMemo(() => {
    const set = new Set(['Completed', 'Cancelled'])
    receipts.forEach((r) => {
      if (r.status?.trim()) {
        set.add(r.status.trim())
      }
    })
    return Array.from(set)
  }, [receipts])

  // Lọc dữ liệu theo từ khóa tìm kiếm, trạng thái, nhà cung cấp và khoảng ngày nhận
  const filteredReceipts = useMemo(() => {
    return receipts.filter((receipt) => {
      // 1. Tìm theo từ khóa: mã phiếu, số hóa đơn / số chứng từ, nhà cung cấp
      if (keyword.trim()) {
        const query = keyword.trim().toLowerCase()
        const code = String(receipt.receiptCode || receipt.receiptId || '').toLowerCase()
        const supplier = String(receipt.supplierName || '').toLowerCase()
        const invoice = String(receipt.invoiceNumber || receipt.InvoiceNumber || '').toLowerCase()
        if (!code.includes(query) && !supplier.includes(query) && !invoice.includes(query)) {
          return false
        }
      }

      // 2. Lọc theo trạng thái
      if (statusFilter && receipt.status !== statusFilter) {
        return false
      }

      // 3. Lọc theo nhà cung cấp
      if (supplierFilter && receipt.supplierName !== supplierFilter) {
        return false
      }

      // 4. Lọc từ ngày nhận
      const receiptDateYMD = toYMD(receipt.receivedAt)
      if (fromDate) {
        if (!receiptDateYMD || receiptDateYMD < fromDate) {
          return false
        }
      }

      // 5. Lọc đến ngày nhận
      if (toDate) {
        if (!receiptDateYMD || receiptDateYMD > toDate) {
          return false
        }
      }

      return true
    })
  }, [receipts, keyword, statusFilter, supplierFilter, fromDate, toDate])

  const receiptSortAccessors = useMemo(() => ({
    receiptCode: (r) => r.receiptCode || r.receiptId || '',
    supplierName: (r) => r.supplierName || '',
    receivedAt: { get: (r) => r.receivedAt || r.createdAt, type: 'date' },
    totalAmount: { get: (r) => r.totalAmount ?? r.totalValue ?? 0, type: 'number' },
    totalQuantity: {
      get: (r) => r.totalQuantity ?? (r.items ? r.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0) : 0),
      type: 'number',
    },
    status: (r) => r.status || '',
  }), [])

  const { sortedRows: sortedReceipts, getSortProps: getReceiptSortProps } = useTableSort(
    filteredReceipts,
    receiptSortAccessors,
    { defaultBy: 'receivedAt', defaultDir: 'desc', onSortChange: () => setPage(0) }
  )

  // Dữ liệu cắt theo trang hiện tại
  const paginatedReceipts = useMemo(() => {
    const start = page * rowsPerPage
    return sortedReceipts.slice(start, start + rowsPerPage)
  }, [sortedReceipts, page, rowsPerPage])

  // Xử lý chuyển trang
  const handleChangePage = (_, newPage) => {
    setPage(newPage)
  }

  // Xử lý thay đổi số lượng dòng hiển thị trên mỗi trang (10, 20, 30)
  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10))
    setPage(0)
  }

  // Reset về trang 0 khi thay đổi bất kỳ bộ lọc nào
  const handleKeywordChange = (e) => {
    setKeyword(e.target.value)
    setPage(0)
  }

  const handleStatusChange = (e) => {
    if (!loading) capture()
    setStatusFilter(e.target.value)
    setPage(0)
  }

  const handleSupplierChange = (e) => {
    setSupplierFilter(e.target.value)
    setPage(0)
  }

  const handleFromDateChange = (e) => {
    const val = e.target.value
    setFromDate(val)
    // Nếu ngày bắt đầu vượt quá ngày kết thúc, tự động đồng bộ ngày kết thúc để tránh khoảng ngày vô nghĩa
    if (val && toDate && val > toDate) {
      setToDate(val)
    }
    setPage(0)
  }

  const handleToDateChange = (e) => {
    const val = e.target.value
    setToDate(val)
    if (val && fromDate && val < fromDate) {
      setFromDate(val)
    }
    setPage(0)
  }

  // Đặt lại toàn bộ bộ lọc
  const handleResetFilters = () => {
    setKeyword('')
    setStatusFilter('')
    setSupplierFilter('')
    setFromDate('')
    setToDate('')
    setPage(0)
  }

  return (
    <PortalLayout headerTitle="Nhập kho" headerSubtitle="Các lần nhập hàng và trạng thái phiếu">
      <>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {/* Nút điều hướng đầu trang */}
        <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Button
            startIcon={<BackIcon />}
            onClick={() => navigate('/class-setup/admin/components')}
            sx={{ textTransform: 'none', color: '#1976d2', fontWeight: 500 }}
          >
            Linh kiện
          </Button>
          <Button
            startIcon={<AddIcon />}
            variant="contained"
            onClick={() => navigate('/class-setup/admin/stock-inwards')}
            sx={{ textTransform: 'none', borderRadius: 1.5, px: 2 }}
          >
            Nhập hàng mới
          </Button>
        </Box>

        {/* Thẻ tổng quan nhập kho */}
        <SummaryStatCards
          size="medium"
          items={[
            {
              label: 'Tổng phiếu nhập',
              value: receipts.length.toLocaleString('vi-VN'),
              active: statusFilter === '',
              onClick: () => {
                if (!loading) capture()
                setStatusFilter('')
                setPage(0)
              },
            },
            {
              label: 'Đã nhập kho',
              value: receipts.filter((r) => r.status === 'Completed').length.toLocaleString('vi-VN'),
              color: '#1F5E40',
              active: statusFilter === 'Completed',
              onClick: () => {
                if (!loading) capture()
                setStatusFilter((prev) => (prev === 'Completed' ? '' : 'Completed'))
                setPage(0)
              },
            },
            {
              label: 'Đã hủy',
              value: receipts.filter((r) => r.status === 'Cancelled').length.toLocaleString('vi-VN'),
              color: '#64748B',
              active: statusFilter === 'Cancelled',
              onClick: () => {
                if (!loading) capture()
                setStatusFilter((prev) => (prev === 'Cancelled' ? '' : 'Cancelled'))
                setPage(0)
              },
            },
            {
              label: 'Tổng giá trị đã nhập',
              value: `${receipts
                .filter((r) => r.status === 'Completed')
                .reduce((sum, r) => sum + Number(r.totalAmount || 0), 0)
                .toLocaleString('vi-VN')} ₫`,
              color: '#245B8E',
            },
          ]}
        />

        {/* Thanh bộ lọc gọn gàng trên 1 hàng */}
        <Card
          component="form"
          onSubmit={(e) => {
            e.preventDefault()
            setPage(0)
          }}
          variant="outlined"
          sx={{ borderColor: 'divider', boxShadow: 'none', mb: 2, bgcolor: 'background.paper' }}
        >
          <CardContent sx={{ p: 1.75, '&:last-child': { pb: 1.75 } }}>
            <Grid container spacing={1.5} alignItems="center">
              <Grid size={{ xs: 12, sm: 6, lg: 2.75 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Mã phiếu / Số hóa đơn"
                  placeholder="Tìm mã phiếu, số hóa đơn..."
                  value={keyword}
                  onChange={handleKeywordChange}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, lg: 2.25 }}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Nhà cung cấp"
                  value={supplierFilter}
                  onChange={handleSupplierChange}
                  slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                >
                  <MenuItem value="">Tất cả nhà cung cấp</MenuItem>
                  {suppliers.map((sup) => (
                    <MenuItem key={sup} value={sup}>
                      {sup}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 6, sm: 4, lg: 1.75 }}>
                <VietnameseDateField
                  fullWidth
                  size="small"
                  label="Từ ngày nhận"
                  value={fromDate}
                  onChange={handleFromDateChange}
                  slotProps={{
                    htmlInput: { max: toDate || getVietnamDateInputValue() },
                  }}
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 4, lg: 1.75 }}>
                <VietnameseDateField
                  fullWidth
                  size="small"
                  label="Đến ngày nhận"
                  value={toDate}
                  onChange={handleToDateChange}
                  slotProps={{
                    htmlInput: {
                      min: fromDate || undefined,
                      max: getVietnamDateInputValue(),
                    },
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4, lg: 1.75 }}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Trạng thái"
                  value={statusFilter}
                  onChange={handleStatusChange}
                  slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                >
                  <MenuItem value="">Tất cả trạng thái</MenuItem>
                  {statuses.map((st) => (
                    <MenuItem key={st} value={st}>
                      {receiptStatusOf(st).label}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, lg: 1.75 }}>
                <Box sx={{ display: 'flex', gap: 1, justifyContent: { xs: 'flex-end', lg: 'flex-end' } }}>
                  {(keyword || statusFilter || supplierFilter || fromDate || toDate) && (
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={handleResetFilters}
                      sx={{ textTransform: 'none', height: 40, whiteSpace: 'nowrap' }}
                    >
                      Xóa lọc
                    </Button>
                  )}
                  <Button
                    type="submit"
                    size="small"
                    variant="contained"
                    startIcon={<SearchIcon />}
                    sx={{ textTransform: 'none', height: 40, px: 2, whiteSpace: 'nowrap', fontWeight: 600 }}
                  >
                    Tìm
                  </Button>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Danh sách phiếu nhập kho: dạng thẻ ở mobile, dạng bảng ở desktop */}
        <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25 }}>
          {paginatedReceipts.length === 0 ? (
            <Box sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: '8px 8px 0 0', py: 3, px: 2, textAlign: 'center', color: 'text.secondary' }}>
              {loading
                ? 'Đang tải danh sách phiếu nhập...'
                : receipts.length === 0
                  ? 'Chưa có phiếu nhập.'
                  : 'Không tìm thấy phiếu nhập nào phù hợp với bộ lọc.'}
            </Box>
          ) : paginatedReceipts.map((receipt) => (
              <Card key={receipt.receiptId} variant="outlined" sx={{ borderColor: 'divider', boxShadow: 'none' }}>
                <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.75 }}>
                    <Typography sx={{ fontWeight: 700, color: '#1F3A5F', fontSize: 13, whiteSpace: 'nowrap' }}>
                      {receipt.receiptCode || receipt.receiptId}
                    </Typography>
                    <DotStatus color={receiptStatusOf(receipt.status).color} label={receiptStatusOf(receipt.status).label} />
                  </Box>
                  <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary', mb: 0.5 }}>
                    {receipt.supplierName || '—'}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mb: 0.75 }}>
                    Nhập: {formatDate(receipt.receivedAt)} · SL nhập: {receipt.totalQuantity ?? (receipt.items ? receipt.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0) : '—')}
                  </Typography>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography sx={{ fontWeight: 700, color: '#1F3A5F', fontSize: 13, whiteSpace: 'nowrap' }}>
                      {formatMoney(receipt.totalAmount)} ₫
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                      <IconButton
                        size="small"
                        onClick={() => navigate(`/class-setup/admin/stock-receipts/${receipt.receiptId}`)}
                        title="Xem chi tiết"
                      >
                        <ViewIcon fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() =>
                          downloadExcelFile(
                            `/api/stock-receipts/${receipt.receiptId}/export`,
                            undefined,
                            `PhieuNhapKho_${receipt.receiptCode || receipt.receiptId}.xlsx`,
                          ).catch((e) => setError(e.message || 'Không thể xuất file Excel.'))
                        }
                        title="Xuất Excel"
                      >
                        <DownloadIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
          ))}
        </Box>

        <TableContainer sx={{ display: { xs: 'none', md: 'block' }, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: '10px 10px 0 0' }}>
          <StableColumnTable {...tableProps} size="small" sx={{ '& th, & td': { px: 1.25 } }}>
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell sx={{ fontWeight: 700, color: 'text.secondary', width: 44, whiteSpace: 'nowrap' }}>#</TableCell>
                <TableCell sx={{ fontWeight: 700, color: 'text.primary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getReceiptSortProps('receiptCode')}>Mã phiếu</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: 'text.primary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getReceiptSortProps('supplierName')}>Nhà cung cấp</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: 'text.primary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getReceiptSortProps('receivedAt', 'desc')}>Ngày nhập kho</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: 'text.primary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getReceiptSortProps('totalAmount', 'desc')}>Giá trị đơn</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: 'text.primary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getReceiptSortProps('totalQuantity', 'desc')}>Số lượng nhập</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: 'text.primary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getReceiptSortProps('status')}>Trạng thái</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: 'text.primary', whiteSpace: 'nowrap' }} />
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableSkeletonRows columns={8} rows={rowsPerPage} withIconColumn={1} />
              ) : paginatedReceipts.map((receipt, rowIndex) => {
                const qty = receipt.totalQuantity ?? (receipt.items ? receipt.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0) : null)
                const iconColor = receipt.status === 'Cancelled' ? '#64748b' : '#16a34a'
                return (
                  <TableRow
                    key={receipt.receiptId}
                    hover
                    onClick={() => navigate(`/class-setup/admin/stock-receipts/${receipt.receiptId}`)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>
                      {page * rowsPerPage + rowIndex + 1}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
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
                          <ReceiptIcon sx={{ fontSize: 16 }} />
                        </Box>
                        <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                          {receipt.receiptCode || receipt.receiptId}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>{receipt.supplierName || '—'}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(receipt.receivedAt)}</TableCell>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(receipt.totalAmount)} ₫</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {qty !== null ? <Chip size="small" color="info" label={`${Number(qty).toLocaleString('vi-VN')} món`} sx={{ fontSize: 11 }} /> : '—'}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <DotStatus
                        color={receiptStatusOf(receipt.status).color}
                        label={receiptStatusOf(receipt.status).label}
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      <IconButton
                        size="small"
                        onClick={() => navigate(`/class-setup/admin/stock-receipts/${receipt.receiptId}`)}
                        title="Xem chi tiết"
                      >
                        <ViewIcon fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() =>
                          downloadExcelFile(
                            `/api/stock-receipts/${receipt.receiptId}/export`,
                            undefined,
                            `PhieuNhapKho_${receipt.receiptCode || receipt.receiptId}.xlsx`,
                          ).catch((e) => setError(e.message || 'Không thể xuất file Excel.'))
                        }
                        title="Xuất Excel"
                      >
                        <DownloadIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                )
              })}
              {!loading && filteredReceipts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                    {receipts.length === 0
                      ? 'Chưa có phiếu nhập.'
                      : 'Không tìm thấy phiếu nhập nào phù hợp với bộ lọc.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </StableColumnTable>
        </TableContainer>

        {/* Thanh phân trang: Mặc định 10 phiếu/trang, cho phép chọn 10, 20, 30 */}
        <TablePagination
          component="div"
          count={filteredReceipts.length}
          page={page}
          onPageChange={handleChangePage}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          rowsPerPageOptions={[10, 20, 30]}
          labelRowsPerPage="Số phiếu mỗi trang:"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} trên ${count}`}
          sx={{
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderTop: 0,
            borderRadius: '0 0 8px 8px',
          }}
        />

        <Typography sx={{ mt: 1, color: '#697386', fontSize: 12 }}>
          Phiếu nhập được ghi nhận vào tồn kho ngay sau khi lưu thành công.
        </Typography>
      </>
    </PortalLayout>
  )
}
