import { useEffect, useMemo, useState, useCallback } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { useSearchParams } from 'react-router-dom'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { ReportProblem as ReportIcon, Search as SearchIcon } from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  MenuItem,
  Paper,
  Snackbar,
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
import DotStatus from '../../components/common/DotStatus'
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import StableColumnTable from '../../components/common/StableColumnTable'
import useStableTableColumns from '../../hooks/useStableTableColumns'
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { issueReportService } from '../../services/issueReportService'
import { getAllPages } from '../../utils/pagination'
import CreateIssueReportDialog from './CreateIssueReportDialog'
import IssueReportDetailDialog from './IssueReportDetailDialog'
import { ISSUE_STATUSES, ISSUE_TYPES, formatDateTime, issueStatusOf, issueTypeLabel, normalizeIssueType } from './issueReportLabels'

const PAGE_SIZE = 20
const headCellSx = { fontWeight: 700 }
const DISPOSAL_LABELS = { pending: 'Chờ xuất hủy', disposed: 'Đã xuất hủy' }

/**
 * Danh sách báo cáo sự cố thiết bị theo phạm vi role (BE tự giới hạn):
 * Student thấy sự cố trong đơn mượn của nhóm mình, LabStaff thấy lab mình phụ trách, InventoryManager thấy tất cả.
 * Chỉ LabStaff ghi nhận: sinh viên mang thiết bị tới lab, nhân viên lab kiểm tra rồi ghi nhận sự cố là xong.
 */
export default function IssueReports() {
  const { hasRole } = useAuth()
  const canCreate = hasRole?.('LabStaff')
  const isInventoryManager = hasRole?.('InventoryManager') || hasRole?.('Admin')
  const showFilters = canCreate || isInventoryManager
  const [searchParams] = useSearchParams()

  const [issueType, setIssueType] = useState('')
  const [statusFilter, setStatusFilter] = useState(() => showFilters && searchParams.get('status') === 'Open' ? 'Open' : '')
  const [disposalCardFilter, setDisposalCardFilter] = useState('')
  const [roomId, setRoomId] = useState('')
  const [labRooms, setLabRooms] = useState([])
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [itemCodeInput, setItemCodeInput] = useState('')
  const [itemCode, setItemCode] = useState('')
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [list, setList] = useState(null)
  const [summaryItems, setSummaryItems] = useState([])
  const [reloadKey, setReloadKey] = useState(0)
  // Dữ liệu đổi ở nơi khác thì tự tải lại
  const bumpReload = useCallback(() => setReloadKey((key) => key + 1), [])
  useEntityChanged(bumpReload)

  const [createOpen, setCreateOpen] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })

  useEffect(() => {
    if (!showFilters) return undefined
    let active = true
    inventoryService
      .getLabRooms()
      .then((rooms) => {
        if (!active) return
        const list = Array.isArray(rooms) ? rooms : rooms?.items || []
        setLabRooms(isInventoryManager ? list : list.filter((r) => r.isMine))
      })
      .catch(() => {
        if (active) setLabRooms([])
      })
    return () => {
      active = false
    }
  }, [showFilters, isInventoryManager])

  const isDisposalView = Boolean(disposalCardFilter)
  const isDamagedFilter = issueType === 'Damaged'
  const paginateLocally = isDisposalView || isDamagedFilter
  const serverPage = paginateLocally ? 1 : page
  const queryKey = JSON.stringify([issueType, statusFilter, roomId, fromDate, toDate, itemCode, paginateLocally, serverPage, sortBy, sortOrder])
  const loading = list?.key !== queryKey
  const result = loading ? null : list.data
  const error = loading ? '' : list.error
  const { tableProps, capture } = useStableTableColumns(JSON.stringify([roomId, fromDate, toDate, itemCode, isInventoryManager || labRooms.length !== 1]))

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const filters = {
          issueType: isDamagedFilter ? undefined : issueType || undefined,
          status: statusFilter || undefined,
          roomId: roomId || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          itemCode: itemCode || undefined,
          sortBy,
          sortOrder,
        }
        // API lọc từng mã sự cố. Lọc nhóm Hư hỏng và trạng thái xuất hủy ở FE trước khi chia trang.
        const data = paginateLocally
          ? await getAllPages(issueReportService.getIssueReports, filters)
          : await issueReportService.getIssueReports({ ...filters, page: serverPage, size: PAGE_SIZE })
        if (active) setList({ key: queryKey, data, error: '' })
      } catch (loadError) {
        if (active) setList((previous) => ({
          key: queryKey,
          data: previous?.key === queryKey ? previous.data : null,
          error: loadError.message,
        }))
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [issueType, isDamagedFilter, statusFilter, roomId, fromDate, toDate, itemCode, paginateLocally, serverPage, sortBy, sortOrder, reloadKey, queryKey])

  // Các thẻ thống kê dùng cùng phạm vi lab, ngày và mã tìm kiếm, không dùng trạng thái/loại đang lọc bảng.
  useEffect(() => {
    let active = true
    getAllPages(issueReportService.getIssueReports, {
      roomId: roomId || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      itemCode: itemCode || undefined,
    })
      .then((rows) => {
        if (active) setSummaryItems(rows)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [roomId, fromDate, toDate, itemCode, reloadKey])

  const rawItems = useMemo(() => (Array.isArray(result) ? result : result?.items || []), [result])
  const matchingItems = useMemo(() => {
    const label = DISPOSAL_LABELS[disposalCardFilter]
    if (!paginateLocally) return rawItems
    return rawItems.filter((report) =>
      (!isDamagedFilter || normalizeIssueType(report.issueType) === 'Damaged') &&
      (!label || issueStatusOf(report.status, report).label === label),
    )
  }, [rawItems, disposalCardFilter, isDamagedFilter, paginateLocally])
  const totalRows = paginateLocally ? matchingItems.length : (result?.totalCount ?? rawItems.length)
  const currentPage = Math.min(page, Math.max(1, Math.ceil(totalRows / PAGE_SIZE)))
  const items = paginateLocally ? matchingItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE) : matchingItems
  const isLostCardActive = issueType === 'Lost' && !statusFilter && !isDisposalView
  const handleIssueSort = (field, defaultDir = 'asc') => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortOrder(defaultDir)
    }
    setPage(1)
  }
  const getIssueSortProps = (field, defaultDir = 'asc') => ({
    active: sortBy === field,
    direction: sortBy === field ? sortOrder : defaultDir,
    onClick: () => handleIssueSort(field, defaultDir),
  })
  const reload = () => setReloadKey((key) => key + 1)
  const showToast = (message, severity = 'success') => setToast({ open: true, message, severity })

  const ACTION_MESSAGES = {
    Confirmed: 'Đã xác nhận sự cố.',
    Rejected: 'Đã từ chối báo cáo sự cố.',
    cancel: 'Đã hủy báo cáo sự cố.',
  }

  return (
    <PortalLayout headerTitle={canCreate ? 'Xử lý sự cố' : 'Sự cố linh kiện'} headerSubtitle={canCreate
        ? 'Tổng hợp sự cố từ đơn mượn, chốt mất quá hạn và thiết bị trong tủ · Xuất biên bản PDF'
        : showFilters
          ? 'Linh kiện hư hỏng hoặc mất do nhân viên lab ghi nhận'
          : 'Linh kiện hỏng hoặc mất trong đơn mượn của bạn'}>
      <>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {hasRole?.('Student') && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Linh kiện hỏng hoặc mất: hãy mang tới lab đã mượn (hoặc báo nhân viên nếu mất) để nhân viên kiểm tra, ghi nhận và đổi linh kiện khác nếu còn.
          </Alert>
        )}

        <SummaryStatCards
          size="medium"
          items={[
            {
              label: 'Tổng sự cố',
              value: summaryItems.length.toLocaleString('vi-VN'),
              active: !statusFilter && !issueType && !disposalCardFilter,
              onClick: () => {
                if (!loading) capture()
                setStatusFilter('')
                setIssueType('')
                setDisposalCardFilter('')
                setPage(1)
              },
            },
            {
              label: DISPOSAL_LABELS.pending,
              value: summaryItems.filter((r) => issueStatusOf(r.status, r).label === DISPOSAL_LABELS.pending).length.toLocaleString('vi-VN'),
              color: '#8F5212',
              active: disposalCardFilter === 'pending',
              onClick: () => {
                const next = disposalCardFilter === 'pending' ? '' : 'pending'
                if (!loading) capture()
                setDisposalCardFilter(next)
                setStatusFilter(next ? 'Confirmed' : '')
                setIssueType('')
                setPage(1)
              },
            },
            {
              label: DISPOSAL_LABELS.disposed,
              value: summaryItems.filter((r) => issueStatusOf(r.status, r).label === DISPOSAL_LABELS.disposed).length.toLocaleString('vi-VN'),
              color: '#1F5E40',
              active: disposalCardFilter === 'disposed',
              onClick: () => {
                const next = disposalCardFilter === 'disposed' ? '' : 'disposed'
                if (!loading) capture()
                setDisposalCardFilter(next)
                setStatusFilter(next ? 'Confirmed' : '')
                setIssueType('')
                setPage(1)
              },
            },
            {
              label: 'Mất linh kiện',
              value: summaryItems.filter((r) => r.issueType === 'Lost').length.toLocaleString('vi-VN'),
              color: '#9C3434',
              active: isLostCardActive,
              onClick: () => {
                if (!loading) capture()
                setDisposalCardFilter('')
                setStatusFilter('')
                setIssueType(isLostCardActive ? '' : 'Lost')
                setPage(1)
              },
            },
          ]}
        />

        <Box
          sx={{
            p: 2,
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '6px 6px 0 0',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
              flexWrap: 'wrap',
            }}
          >
            {showFilters && (
              <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                {labRooms.length > 1 && (
                  <TextField
                    select
                    size="small"
                    label="Phòng Lab"
                    value={roomId}
                    onChange={(event) => {
                      setRoomId(event.target.value)
                      setPage(1)
                    }}
                    slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                    sx={{ minWidth: 165 }}
                  >
                    <MenuItem value="">Tất cả phòng Lab</MenuItem>
                    {labRooms.map((room) => (
                      <MenuItem key={room.roomId} value={room.roomId}>
                        {room.roomCode}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                <TextField
                  select
                  size="small"
                  label="Loại sự cố"
                  value={issueType}
                  onChange={(event) => {
                    setIssueType(event.target.value)
                    setPage(1)
                  }}
                  slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                  sx={{ minWidth: 140 }}
                >
                  <MenuItem value="">Tất cả loại</MenuItem>
                  {ISSUE_TYPES.map((item) => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Trạng thái"
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value)
                    setDisposalCardFilter('')
                    setPage(1)
                  }}
                  slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                  sx={{ minWidth: 155 }}
                >
                  <MenuItem value="">Tất cả trạng thái</MenuItem>
                  {ISSUE_STATUSES.map((item) => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
                </TextField>
                <VietnameseDateField
                  size="small"
                  label="Từ ngày"
                  value={fromDate}
                  onChange={(event) => {
                    setFromDate(event.target.value)
                    setPage(1)
                  }}
                  sx={{ width: 158 }}
                />
                <VietnameseDateField
                  size="small"
                  label="Đến ngày"
                  value={toDate}
                  onChange={(event) => {
                    setToDate(event.target.value)
                    setPage(1)
                  }}
                  sx={{ width: 158 }}
                />
                <Box
                  component="form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    setItemCode(itemCodeInput.trim())
                    setPage(1)
                  }}
                >
                  <TextField
                    size="small"
                    placeholder="Mã linh kiện (Enter để tìm)"
                    value={itemCodeInput}
                    onChange={(event) => setItemCodeInput(event.target.value)}
                    sx={{ minWidth: 215 }}
                    slotProps={{
                      input: {
                        startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
                      },
                      htmlInput: { maxLength: 60 },
                    }}
                  />
                </Box>
                {(issueType || statusFilter || isDisposalView || roomId || fromDate || toDate || itemCode || itemCodeInput) && (
                  <Button
                    size="small"
                    onClick={() => {
                      setIssueType('')
                      setStatusFilter('')
                      setDisposalCardFilter('')
                      setRoomId('')
                      setFromDate('')
                      setToDate('')
                      setItemCodeInput('')
                      setItemCode('')
                      setPage(1)
                    }}
                    sx={{ textTransform: 'none' }}
                  >
                    Đặt lại
                  </Button>
                )}
              </Box>
            )}
            {canCreate && (
              <Button
                variant="contained"
                startIcon={<ReportIcon />}
                onClick={() => setCreateOpen(true)}
                sx={{ ml: 'auto', textTransform: 'none', fontWeight: 700 }}
              >
                Ghi nhận sự cố
              </Button>
            )}
          </Box>
        </Box>

        <Paper variant="outlined" sx={{ borderColor: 'divider', borderTop: 0, borderRadius: '0 0 10px 10px' }}>
          {/* Mobile card list cho Sự cố thiết bị để tránh ép cột Thiết bị và tràn ngang 390px */}
          <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25, p: 1.5 }}>
            {loading ? (
              <Box sx={{ py: 5, textAlign: 'center' }}><CircularProgress size={26} /></Box>
            ) : items.length === 0 ? (
              <Typography align="center" sx={{ py: 4, color: 'text.secondary' }}>Không có báo cáo sự cố nào.</Typography>
            ) : items.map((report) => {
              const reportStatus = issueStatusOf(report.status, report)
              return (
                <Paper
                  key={report.issueReportId}
                  variant="outlined"
                  onClick={() => setSelectedId(report.issueReportId)}
                  sx={{ p: 1.5, borderColor: 'divider', borderRadius: 1.5, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>
                      {issueTypeLabel(report.issueType)} · {report.roomCode || '—'}
                    </Typography>
                    <DotStatus color={reportStatus.color} label={reportStatus.label} />
                  </Box>
                  <Typography sx={{ color: 'text.primary', fontWeight: 700, fontSize: 13.5, mb: 0.5 }}>
                    {report.componentName || '—'}
                    {(report.itemCode || report.componentCode) && (
                      <Box component="span" sx={{ ml: 1, fontSize: 12, fontWeight: 600, color: 'text.secondary' }}>
                        ({report.itemCode || report.componentCode})
                      </Box>
                    )}
                  </Typography>
                  {report.description && (
                    <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: 12.5, mb: 0.5 }}>
                      {report.description}
                    </Typography>
                  )}
                  <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                    {report.borrowRequestCode || 'Trong tủ'} · {report.reportedBy?.fullName || '—'} · {formatDateTime(report.createdAt)}
                  </Typography>
                </Paper>
              )
            })}
          </Box>

          <TableContainer sx={{ display: { xs: 'none', md: 'block' } }}>
            <StableColumnTable {...tableProps} size="small" sx={{ '& th, & td': { px: 1 } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap', width: 44, color: 'text.secondary' }}>#</TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getIssueSortProps('createdAt', 'desc')}>Thời gian</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getIssueSortProps('itemCode')}>Mã linh kiện</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getIssueSortProps('componentName')}>Linh kiện</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getIssueSortProps('reportedByName')}>Người ghi nhận</TableSortLabel>
                  </TableCell>
                  {(isInventoryManager || labRooms.length !== 1) && (
                    <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>
                      <TableSortLabel {...getIssueSortProps('roomCode')}>Lab</TableSortLabel>
                    </TableCell>
                  )}
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getIssueSortProps('issueType')}>Loại</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getIssueSortProps('status')}>Trạng thái</TableSortLabel>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows columns={(isInventoryManager || labRooms.length !== 1) ? 8 : 7} rows={6} />
                ) : items.map((report, rowIndex) => {
                  const reportStatus = issueStatusOf(report.status, report)
                  return (
                    <TableRow key={report.issueReportId} hover onClick={() => setSelectedId(report.issueReportId)} sx={{ cursor: 'pointer' }}>
                      <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{(currentPage - 1) * PAGE_SIZE + rowIndex + 1}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(report.createdAt)}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600, color: 'text.secondary' }}>
                        {report.itemCode || report.componentCode || '—'}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 220 }}>
                        <Typography variant="body2" sx={{ color: 'text.primary', fontWeight: 600 }}>
                          {report.componentName || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell>{report.reportedBy?.fullName || '—'}</TableCell>
                      {(isInventoryManager || labRooms.length !== 1) && (
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{report.roomCode || '—'}</TableCell>
                      )}
                      <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 500, color: 'text.primary' }}>
                        {issueTypeLabel(report.issueType)}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <DotStatus color={reportStatus.color} label={reportStatus.label} />
                      </TableCell>
                    </TableRow>
                  )
                })}
                {!loading && items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>Không có báo cáo sự cố nào.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </StableColumnTable>
          </TableContainer>
          <TablePagination
            component="div"
            count={totalRows}
            page={currentPage - 1}
            onPageChange={(_, nextPage) => setPage(nextPage + 1)}
            rowsPerPage={PAGE_SIZE}
            rowsPerPageOptions={[PAGE_SIZE]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </Paper>
      </>

      {createOpen && (
        <CreateIssueReportDialog
          onClose={() => setCreateOpen(false)}
          onCreated={reload}
        />
      )}

      {selectedId && (
        <IssueReportDetailDialog
          issueReportId={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={(kind) => {
            showToast(ACTION_MESSAGES[kind])
            reload()
          }}
        />
      )}

      <Snackbar
        open={toast.open}
        autoHideDuration={5000}
        onClose={() => setToast((current) => ({ ...current, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity={toast.severity} onClose={() => setToast((current) => ({ ...current, open: false }))} sx={{ width: '100%' }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </PortalLayout>
  )
}
