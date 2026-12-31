import { useEffect, useMemo, useState } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import {
  Alert, Autocomplete, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  MenuItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TableSortLabel,
  TextField, Typography,
} from '@mui/material'
import PortalLayout from '../../components/layout/PortalLayout'
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import { useReport } from '../../hooks/useReport'
import { auditLogService } from '../../services/auditLogService'
import { userService } from '../../services/userService'

const PAGE_SIZE = 20
const HEADER_BG = '#1f3a5f'

const ACTIONS = [
  { value: 'LOGIN', label: 'Đăng nhập' },
  { value: 'CHANGE_PASSWORD', label: 'Đổi mật khẩu' },
  { value: 'RESET_PASSWORD', label: 'Đặt lại mật khẩu' },
  { value: 'ACTIVATE_USER', label: 'Kích hoạt thủ công' },
  { value: 'CREATE_USER', label: 'Tạo tài khoản' },
  { value: 'UPDATE_USER', label: 'Sửa tài khoản' },
  { value: 'ASSIGN_ROLES', label: 'Gán vai trò' },
  { value: 'ADD_PERMISSION', label: 'Thêm quyền' },
  { value: 'REMOVE_PERMISSION', label: 'Bỏ quyền' },
  { value: 'UPDATE_SETTING', label: 'Đổi cài đặt' },
  { value: 'CREATE_SEMESTER', label: 'Tạo học kỳ' },
  { value: 'UPDATE_SEMESTER', label: 'Cập nhật học kỳ' },
  { value: 'CREATE_CLASS', label: 'Tạo lớp học' },
  { value: 'UPDATE_CLASS', label: 'Cập nhật lớp học' },
  { value: 'IMPORT_ROSTER', label: 'Nhập danh sách SV' },
  { value: 'APPROVE_PROJECT', label: 'Duyệt đề tài' },
  { value: 'REJECT_PROJECT', label: 'Từ chối đề tài' },
  { value: 'APPROVE_FINAL', label: 'Xác nhận bài cuối' },
  { value: 'REJECT_FINAL', label: 'Trả lại bài cuối' },
  { value: 'LAB_ACCEPT_BORROW', label: 'Lab nhận đơn mượn' },
  { value: 'ISSUE_BORROW', label: 'Bàn giao linh kiện' },
  { value: 'RETURN_BORROW', label: 'Thu hồi linh kiện' },
  { value: 'CANCEL_BORROW', label: 'Hủy đơn mượn' },
  { value: 'CLOSE_BORROW_LOST', label: 'Chốt mất đơn quá hạn' },
  { value: 'CREATE_STOCK_RECEIPT', label: 'Tạo phiếu nhập kho' },
  { value: 'CANCEL_STOCK_RECEIPT', label: 'Hủy phiếu nhập kho' },
  { value: 'CREATE_STOCK_DISPOSAL', label: 'Tạo phiếu xuất hủy' },
  { value: 'APPROVE_STOCK_DISPOSAL', label: 'Duyệt phiếu xuất hủy' },
  { value: 'REJECT_STOCK_DISPOSAL', label: 'Từ chối phiếu xuất hủy' },
  { value: 'CANCEL_STOCK_DISPOSAL', label: 'Hủy phiếu xuất hủy' },
  { value: 'SUBMIT_AUDIT', label: 'Gửi kiểm kê' },
  { value: 'APPROVE_AUDIT', label: 'Duyệt kiểm kê' },
  { value: 'RECOUNT_AUDIT', label: 'Yêu cầu đếm lại' },
  { value: 'CONFIRM_ISSUE_REPORT', label: 'Xác nhận sự cố' },
  { value: 'REJECT_ISSUE_REPORT', label: 'Từ chối sự cố' },
]
const ACTION_LABELS = Object.fromEntries(ACTIONS.map((item) => [item.value, item.label]))

const SECTIONS = [
  { value: 'User', label: 'Tài khoản' },
  { value: 'Role', label: 'Vai trò & quyền' },
  { value: 'SystemSetting', label: 'Cài đặt hệ thống' },
  { value: 'Semester', label: 'Học kỳ' },
  { value: 'Class', label: 'Lớp học' },
  { value: 'Project', label: 'Đề tài & bài cuối' },
  { value: 'BorrowRequest', label: 'Mượn & trả' },
  { value: 'StockReceipt', label: 'Nhập kho' },
  { value: 'StockDisposal', label: 'Xuất hủy' },
  { value: 'InventoryAudit', label: 'Kiểm kê' },
  { value: 'IssueReport', label: 'Sự cố' },
]
const SECTION_LABELS = Object.fromEntries(SECTIONS.map((item) => [item.value, item.label]))

const PERIODS = [
  { value: '1', label: 'Hôm nay' },
  { value: '7', label: '7 ngày qua' },
  { value: '30', label: '30 ngày qua' },
  { value: '90', label: '90 ngày qua' },
  { value: 'all', label: 'Toàn bộ' },
  { value: 'custom', label: 'Tự chọn ngày' },
]

const FIELD_LABELS = {
  FullName: 'Họ tên',
  Email: 'Email',
  PhoneNumber: 'Số điện thoại',
  Username: 'Tên đăng nhập',
  Role: 'Vai trò',
  Roles: 'Vai trò',
  RoleName: 'Vai trò',
  Permission: 'Quyền',
  InstructorCode: 'Mã giảng viên',
  Value: 'Giá trị',
  Identifier: 'Tên đăng nhập / email',
  Reason: 'Lý do',
}

const EMPTY_FILTERS = { section: '', action: '', user: null, period: '7', fromDate: '', toDate: '', result: '' }

function toDayString(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function periodRange(filters) {
  if (filters.period === 'all') return {}
  if (filters.period === 'custom') return { fromDate: filters.fromDate || undefined, toDate: filters.toDate || undefined }
  const days = Number(filters.period)
  const from = new Date()
  from.setDate(from.getDate() - (days - 1))
  return { fromDate: toDayString(from), toDate: toDayString(new Date()) }
}

function parseJson(value) {
  if (!value) return null
  try {
    return JSON.parse(value)
  } catch {
    return { Value: value }
  }
}

const showValue = (value) => {
  if (value == null || value === '') return '—'
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** Câu mô tả ngắn cho cột "Hành động", giống "Created policy - Ruleset 2" của các trang audit log. */
function describe(log) {
  const before = parseJson(log.oldValue) || {}
  const after = parseJson(log.newValue) || {}
  switch (log.action) {
    case 'LOGIN':
      return log.isSuccess ? 'Đăng nhập' : `Đăng nhập thất bại${after.Reason ? `: ${after.Reason}` : ''}`
    case 'CHANGE_PASSWORD':
      return 'Đổi mật khẩu của chính mình'
    case 'RESET_PASSWORD':
      return 'Đặt lại mật khẩu cho tài khoản'
    case 'ACTIVATE_USER':
      return 'Kích hoạt thủ công, đặt mật khẩu tạm'
    case 'CREATE_USER':
      return `Tạo tài khoản ${after.Username || ''}${after.Role ? ` (${after.Role})` : ''}`.trim()
    case 'UPDATE_USER': {
      const changed = Object.keys(after).filter((key) => showValue(before[key]) !== showValue(after[key]))
      return changed.length
        ? `Sửa ${changed.map((key) => (FIELD_LABELS[key] || key).toLowerCase()).join(', ')}`
        : 'Sửa tài khoản (không đổi gì)'
    }
    case 'ASSIGN_ROLES':
      return `Gán vai trò: ${showValue(before.Roles)} → ${showValue(after.Roles)}`
    case 'ADD_PERMISSION':
      return `Thêm quyền ${after.Permission || ''} cho ${after.RoleName || 'vai trò'}`
    case 'REMOVE_PERMISSION':
      return `Bỏ quyền ${before.Permission || ''} khỏi ${before.RoleName || 'vai trò'}`
    case 'UPDATE_SETTING':
      return `Đổi ${log.entityId}: ${showValue(before.Value)} → ${showValue(after.Value)}`
    case 'CREATE_SEMESTER':
      return `Tạo học kỳ ${after.SemesterCode || ''}`.trim()
    case 'UPDATE_SEMESTER':
      return `Cập nhật học kỳ ${after.SemesterCode || ''}`.trim()
    case 'CREATE_CLASS':
      return `Tạo lớp ${after.ClassCode || ''}`.trim()
    case 'UPDATE_CLASS':
      return `Cập nhật lớp ${after.ClassCode || ''}`.trim()
    case 'IMPORT_ROSTER':
      return `Nhập danh sách lớp ${after.ClassCode || ''} (${after.EnrolledStudents ?? 0} SV)`.trim()
    case 'APPROVE_PROJECT':
      return after.IsSupplementary ? 'Duyệt đơn mượn thêm' : 'Duyệt đề tài'
    case 'REJECT_PROJECT':
      return `${after.IsSupplementary ? 'Từ chối đơn mượn thêm' : 'Từ chối đề tài'}${after.Reason ? `: ${after.Reason}` : ''}`
    case 'APPROVE_FINAL':
      return 'Xác nhận bài nộp cuối kỳ'
    case 'REJECT_FINAL':
      return `Trả lại bài cuối kỳ${after.Comment ? `: ${after.Comment}` : ''}`
    case 'LAB_ACCEPT_BORROW':
      return `Lab nhận đơn ${after.RequestCode || ''}`.trim()
    case 'ISSUE_BORROW':
      return `Bàn giao đơn ${after.RequestCode || ''}`.trim()
    case 'RETURN_BORROW':
      return `Thu hồi linh kiện (${after.LineCount ?? 0} dòng)`
    case 'CANCEL_BORROW':
      return `Hủy đơn mượn${after.Reason ? `: ${after.Reason}` : ''}`
    case 'CREATE_STOCK_RECEIPT':
      return `Tạo phiếu nhập ${after.ReceiptCode || ''} (${after.LineCount ?? 0} dòng)`.trim()
    case 'CANCEL_STOCK_RECEIPT':
      return `Hủy phiếu nhập${after.Reason ? `: ${after.Reason}` : ''}`
    case 'SUBMIT_AUDIT':
      return 'Gửi kết quả kiểm kê'
    case 'APPROVE_AUDIT':
      return 'Duyệt phiên kiểm kê'
    case 'RECOUNT_AUDIT':
      return `Yêu cầu kiểm kê lại${after.Reason ? `: ${after.Reason}` : ''}`
    case 'CONFIRM_ISSUE_REPORT':
      return `Xác nhận sự cố (${after.IssueType || ''})`.trim()
    case 'REJECT_ISSUE_REPORT':
      return `Từ chối báo cáo sự cố (${after.IssueType || ''})`.trim()
    default:
      return ACTION_LABELS[log.action] || log.action
  }
}

const formatDay = (value) => new Date(value).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
const formatTime = (value) => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
// Bỏ tiền tố ::ffff: của IPv4-mapped IPv6 để hiển thị địa chỉ IP gọn hơn
const formatIp = (ip) => (ip ? String(ip).replace(/^::ffff:/i, '') : '—')

function FilterLabel({ children }) {
  return <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.primary', mb: 0.5, mt: 1.5 }}>{children}</Typography>
}

/** Ô chọn người thực hiện, tìm theo tên / username (gọi GET /api/users, debounce 300ms). */
function UserPicker({ value, onChange }) {
  const [input, setInput] = useState('')
  const [options, setOptions] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        const result = await userService.getUsers({ search: input.trim(), size: 20 })
        if (active) setOptions(result?.items || [])
      } catch {
        if (active) setOptions([])
      } finally {
        if (active) setLoading(false)
      }
    }, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [input])

  return (
    <Autocomplete
      size="small"
      value={value}
      options={value && !options.some((item) => item.userId === value.userId) ? [value, ...options] : options}
      loading={loading}
      filterOptions={(items) => items}
      onChange={(_, next) => onChange(next)}
      onInputChange={(_, next, reason) => { if (reason === 'input') setInput(next) }}
      getOptionLabel={(option) => `${option.fullName || option.username} (${option.username})`}
      isOptionEqualToValue={(option, selected) => option.userId === selected.userId}
      noOptionsText="Không tìm thấy người dùng"
      renderInput={(params) => <TextField {...params} placeholder="Chọn người dùng" />}
    />
  )
}

function ValueDiff({ log }) {
  const before = parseJson(log.oldValue)
  const after = parseJson(log.newValue)
  if (!before && !after) {
    return <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Thao tác này không ghi giá trị cũ / mới.</Typography>
  }
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
  return (
    <Table size="small" sx={{ border: '1px solid #e4e6ef' }}>
      <TableHead>
        <TableRow sx={{ bgcolor: 'action.hover' }}>
          <TableCell sx={{ fontWeight: 700 }}>Trường</TableCell>
          {before && <TableCell sx={{ fontWeight: 700 }}>Giá trị cũ</TableCell>}
          {after && <TableCell sx={{ fontWeight: 700 }}>Giá trị mới</TableCell>}
        </TableRow>
      </TableHead>
      <TableBody>
        {keys.map((key) => {
          const changed = before && after && showValue(before[key]) !== showValue(after[key])
          return (
            <TableRow key={key} sx={changed ? { bgcolor: '#fff8e1' } : undefined}>
              <TableCell sx={{ color: '#424754' }}>{FIELD_LABELS[key] || key}</TableCell>
              {before && <TableCell sx={changed ? { color: '#c62828', textDecoration: 'line-through' } : undefined}>{showValue(before[key])}</TableCell>}
              {after && <TableCell sx={changed ? { color: '#2e7d32', fontWeight: 600 } : undefined}>{showValue(after[key])}</TableCell>}
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

function DetailRow({ label, children }) {
  return (
    <Box sx={{ display: 'flex', gap: 2, py: 0.75, borderBottom: '1px solid #eef0f6' }}>
      <Typography sx={{ width: 130, flexShrink: 0, fontSize: 13, color: '#697386' }}>{label}</Typography>
      <Typography component="div" sx={{ fontSize: 13, color: 'text.primary', wordBreak: 'break-word', minWidth: 0 }}>{children}</Typography>
    </Box>
  )
}

/** Trang Nhật ký thao tác (Admin): bộ lọc bên trái, bảng log bên phải, bấm dòng xem chi tiết giá trị cũ / mới. */
export default function AuditLogs() {
  const [showFilters, setShowFilters] = useState(true)
  const [draft, setDraft] = useState(EMPTY_FILTERS)
  const [applied, setApplied] = useState(EMPTY_FILTERS)
  const [pageRequest, setPageRequest] = useState({ page: 1, attempt: 0 })
  const setPage = (page) => setPageRequest(({ attempt }) => ({ page, attempt: attempt + 1 }))
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [selected, setSelected] = useState(null)

  const query = {
    entityName: applied.section || undefined,
    action: applied.action || undefined,
    userId: applied.user?.userId,
    isSuccess: applied.result === '' ? undefined : applied.result === 'success',
    ...periodRange(applied),
  }
  const logs = useReport(
    async () => {
      const params = { ...query, size: PAGE_SIZE, sortBy, sortOrder }
      const page = pageRequest.page
      const result = await auditLogService.getAuditLogs({ ...params, page })
      const lastPage = Math.max(1, Math.ceil((result?.totalCount ?? 0) / PAGE_SIZE))
      if (page > lastPage && result?.items?.length === 0) {
        const lastResult = await auditLogService.getAuditLogs({ ...params, page: lastPage })
        return { ...lastResult, pageNumber: lastPage }
      }
      return { ...result, pageNumber: page }
    },
    [query, sortBy, sortOrder],
    true,
    { revision: pageRequest, retainData: 'scope' },
  )
  const rows = useMemo(() => logs.data?.items || [], [logs.data])
  const handleLogSort = (field, defaultDir = 'asc') => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortOrder(defaultDir)
    }
    setPage(1)
  }
  const getLogSortProps = (field, defaultDir = 'asc') => ({
    active: sortBy === field,
    direction: sortBy === field ? sortOrder : defaultDir,
    onClick: () => handleLogSort(field, defaultDir),
  })

  const setField = (field) => (event) => setDraft((prev) => ({ ...prev, [field]: event.target.value }))
  const runFilter = () => {
    setApplied(draft)
    setPage(1)
  }
  const clearFilter = () => {
    setDraft(EMPTY_FILTERS)
    setApplied(EMPTY_FILTERS)
    setPage(1)
  }
  const customInvalid = draft.period === 'custom' && draft.fromDate && draft.toDate && draft.fromDate > draft.toDate

  return (
    <PortalLayout headerTitle="Nhật ký thao tác" headerSubtitle="Ai đã làm gì, lúc nào, từ đâu: đăng nhập, tài khoản, vai trò, quyền và cài đặt">
      {/* Trên màn hình < xl (gồm 1280px) xếp bộ lọc phía trên để bảng không bị bóp hẹp cắt cột; từ xl trở lên đặt bên trái */}
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', flexDirection: { xs: 'column', xl: 'row' } }}>
        <Paper
          variant="outlined"
          sx={{
            width: { xs: '100%', xl: showFilters ? 270 : 'auto' },
            flexShrink: 0,
            borderColor: '#d8dced',
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              bgcolor: (theme) => theme.palette.mode === 'dark' ? '#18181B' : HEADER_BG,
              color: (theme) => theme.palette.mode === 'dark' ? '#FAFAFA' : '#FFFFFF',
              px: 2,
              py: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              borderBottom: (theme) => theme.palette.mode === 'dark' ? '1px solid rgba(255,255,255,0.08)' : 'none',
            }}
          >
            <Typography sx={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', color: 'inherit' }}>Bộ lọc</Typography>
            <Button
              size="small"
              onClick={() => setShowFilters((prev) => !prev)}
              sx={{
                color: (theme) => theme.palette.mode === 'dark' ? '#60A5FA' : '#FFFFFF',
                textTransform: 'none',
                minWidth: 0,
                px: 0.75,
                py: 0.25,
                whiteSpace: 'nowrap',
                '&:hover': { bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.14)' },
              }}
            >
              {showFilters ? 'Ẩn' : 'Hiện'}
            </Button>
          </Box>
          {showFilters && (
            <Box sx={{ p: 2, pt: 1 }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', xl: '1fr' },
                  gap: { xs: 1.5, xl: 0 },
                  alignItems: 'end',
                }}
              >
                <Box>
                  <FilterLabel>Lọc theo nhóm</FilterLabel>
                  <TextField select fullWidth size="small" value={draft.section} onChange={setField('section')} slotProps={{ select: { displayEmpty: true } }}>
                    <MenuItem value="">Tất cả nhóm</MenuItem>
                    {SECTIONS.map((item) => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
                  </TextField>
                </Box>

                <Box>
                  <FilterLabel>Lọc theo hành động</FilterLabel>
                  <TextField select fullWidth size="small" value={draft.action} onChange={setField('action')} slotProps={{ select: { displayEmpty: true } }}>
                    <MenuItem value="">Tất cả hành động</MenuItem>
                    {ACTIONS.map((item) => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
                  </TextField>
                </Box>

                <Box>
                  <FilterLabel>Lọc theo người thực hiện</FilterLabel>
                  <UserPicker value={draft.user} onChange={(user) => setDraft((prev) => ({ ...prev, user }))} />
                </Box>

                <Box>
                  <FilterLabel>Lọc theo thời gian</FilterLabel>
                  <TextField select fullWidth size="small" value={draft.period} onChange={setField('period')}>
                    {PERIODS.map((item) => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
                  </TextField>
                </Box>

                {draft.period === 'custom' && (
                  <>
                    <Box>
                      <FilterLabel>Từ ngày</FilterLabel>
                      <VietnameseDateField fullWidth size="small" value={draft.fromDate} onChange={setField('fromDate')} />
                    </Box>
                    <Box>
                      <FilterLabel>Đến ngày</FilterLabel>
                      <VietnameseDateField fullWidth size="small" value={draft.toDate} onChange={setField('toDate')} />
                    </Box>
                  </>
                )}

                <Box>
                  <FilterLabel>Lọc theo kết quả</FilterLabel>
                  <TextField select fullWidth size="small" value={draft.result} onChange={setField('result')} slotProps={{ select: { displayEmpty: true } }}>
                    <MenuItem value="">Tất cả</MenuItem>
                    <MenuItem value="success">Thành công</MenuItem>
                    <MenuItem value="failed">Thất bại</MenuItem>
                  </TextField>
                </Box>
              </Box>

              {customInvalid && <Alert severity="warning" sx={{ mt: 1.5, py: 0 }}>Từ ngày phải trước đến ngày.</Alert>}
              <Box sx={{ display: 'flex', flexDirection: { xs: 'row', xl: 'column' }, gap: 1, mt: 2 }}>
                <Button
                  variant="contained"
                  disableElevation
                  onClick={runFilter}
                  disabled={customInvalid}
                  sx={{
                    flex: { xs: '0 0 auto', xl: 1 },
                    minWidth: 110,
                    textTransform: 'none',
                    fontWeight: 700,
                    bgcolor: (theme) => theme.palette.mode === 'dark' ? '#2563EB' : undefined,
                    color: (theme) => theme.palette.mode === 'dark' ? '#FFFFFF' : undefined,
                    borderRadius: (theme) => theme.palette.mode === 'dark' ? '8px' : undefined,
                    boxShadow: (theme) => theme.palette.mode === 'dark' ? 'none' : undefined,
                    '&:hover': {
                      bgcolor: (theme) => theme.palette.mode === 'dark' ? '#1D4ED8' : undefined,
                      boxShadow: (theme) => theme.palette.mode === 'dark' ? 'none' : undefined,
                    },
                  }}
                >
                  Lọc
                </Button>
                <Button size="small" onClick={clearFilter} sx={{ textTransform: 'none' }}>
                  Xóa bộ lọc
                </Button>
              </Box>
            </Box>
          )}
        </Paper>

        <Box sx={{ flex: 1, minWidth: 0, width: { xs: '100%', xl: 'auto' } }}>
          <SummaryStatCards
            variant="flush"
            columns={3}
            showActiveIndicator={false}
            flushValueSize="clamp(20px, 1.8vw, 24px)"
            items={[
              {
                label: 'Tổng nhật ký',
                value: Number(logs.data?.totalCount ?? logs.data?.items?.length ?? 0).toLocaleString('vi-VN'),
                active: applied.result === '',
                onClick: () => {
                  setDraft((prev) => ({ ...prev, result: '' }))
                  setApplied((prev) => ({ ...prev, result: '' }))
                  setPage(1)
                },
              },
              { label: 'Đang hiển thị', value: Number(logs.data?.items?.length ?? 0).toLocaleString('vi-VN') },
              {
                label: 'Thành công (trang này)',
                value: (logs.data?.items || []).filter((l) => l.status === 'Success' || l.isSuccess !== false).length.toLocaleString('vi-VN'),
                color: '#1F5E40',
                active: applied.result === 'success',
                onClick: () => {
                  const next = applied.result === 'success' ? '' : 'success'
                  setDraft((prev) => ({ ...prev, result: next }))
                  setApplied((prev) => ({ ...prev, result: next }))
                  setPage(1)
                },
              },
            ]}
          />
          <Paper variant="outlined" aria-busy={logs.fetching || undefined} sx={{ borderColor: '#d8dced', overflow: 'hidden' }}>
          {logs.error && <Alert severity="error" sx={{ m: 2 }}>{logs.error}</Alert>}
          {(!logs.error || logs.data) && (
            <>
              <TableContainer sx={{ position: 'relative' }}>
                <Table size="small" sx={{ '& th, & td': { px: 1.5, py: 1 } }}>
                  <TableHead>
                    <TableRow sx={{ bgcolor: 'action.hover' }}>
                      {[
                        { key: 'createdAt', label: 'Thời gian', dir: 'desc', sortable: true },
                        { key: 'ipAddress', label: 'Địa chỉ IP', dir: 'asc', sortable: false },
                        { key: 'fullName', label: 'Người thực hiện', dir: 'asc', sortable: true },
                        { key: 'entityName', label: 'Nhóm', dir: 'asc', sortable: true },
                        { key: 'action', label: 'Hành động', dir: 'asc', sortable: true },
                      ].map((col) => (
                        <TableCell key={col.key} sx={{ color: 'text.primary', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {col.sortable ? (
                            <TableSortLabel {...getLogSortProps(col.key, col.dir)}>
                              {col.label}
                            </TableSortLabel>
                          ) : (
                            col.label
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((log) => (
                      <TableRow key={log.auditLogId} hover onClick={() => setSelected(log)} sx={{ cursor: 'pointer', '&:nth-of-type(even)': { bgcolor: 'action.hover' } }}>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Box component="span" sx={{ display: 'block', fontWeight: 600 }}>{formatDay(log.createdAt)}</Box>
                          <Box component="span" sx={{ display: 'block', color: '#697386', fontSize: 12 }}>{formatTime(log.createdAt)}</Box>
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'Consolas, monospace', fontSize: 13, whiteSpace: 'nowrap' }}>{formatIp(log.ipAddress)}</TableCell>
                        <TableCell>
                          {log.fullName || log.username || <Box component="span" sx={{ color: 'text.secondary' }}>Không xác định</Box>}
                          {log.username && log.fullName && <Box component="span" sx={{ display: 'block', color: '#697386', fontSize: 12 }}>{log.username}</Box>}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{SECTION_LABELS[log.entityName] || log.entityName}</TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                            <Box
                              component="span"
                              sx={{
                                color: log.isSuccess
                                  ? (theme) => theme.palette.mode === 'dark'
                                    ? log.action === 'LOGIN' ? '#60A5FA' : 'text.primary'
                                    : '#1F3A5F'
                                  : '#c62828',
                                fontWeight: 600,
                                '&:hover': log.action === 'LOGIN' && log.isSuccess
                                  ? { color: (theme) => theme.palette.mode === 'dark' ? '#93C5FD' : '#1F3A5F' }
                                  : undefined,
                              }}
                            >
                              {describe(log)}
                            </Box>
                            {!log.isSuccess && <Chip size="small" color="error" label="Thất bại" sx={{ height: 20, fontSize: 11 }} />}
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}
                    {!logs.loading && rows.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} align="center" sx={{ py: 5, color: 'text.secondary' }}>Không có thao tác nào khớp bộ lọc.</TableCell>
                      </TableRow>
                    )}
                    {logs.loading && rows.length === 0 && (
                      <TableSkeletonRows columns={5} rows={6} withIconColumn={-1} />
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={logs.data?.totalCount || 0}
                page={(logs.data?.pageNumber ?? 1) - 1}
                disabled={logs.fetching}
                onPageChange={(_, next) => setPage(next + 1)}
                rowsPerPage={PAGE_SIZE}
                rowsPerPageOptions={[PAGE_SIZE]}
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
              />
            </>
          )}
        </Paper>
        </Box>
      </Box>

      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} fullWidth maxWidth="sm">
        {selected && (
          <>
            <DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
              {ACTION_LABELS[selected.action] || selected.action}
              <Chip
                size="small"
                color={selected.isSuccess ? 'success' : 'error'}
                label={selected.isSuccess ? 'Thành công' : 'Thất bại'}
                sx={{ ml: 1, verticalAlign: 'middle' }}
              />
            </DialogTitle>
            <DialogContent dividers>
              <DetailRow label="Thời gian">{formatDay(selected.createdAt)} {formatTime(selected.createdAt)}</DetailRow>
              <DetailRow label="Người thực hiện">
                {selected.fullName || selected.username || 'Không xác định'}
                {selected.username ? ` (${selected.username})` : ''}
              </DetailRow>
              <DetailRow label="Nhóm">{SECTION_LABELS[selected.entityName] || selected.entityName}</DetailRow>
              <DetailRow label="Mã đối tượng">
                <Box component="span" sx={{ fontFamily: 'Consolas, monospace', fontSize: 13 }}>{selected.entityId || '—'}</Box>
              </DetailRow>
              <DetailRow label="Địa chỉ IP">{formatIp(selected.ipAddress)}</DetailRow>
              <DetailRow label="Trình duyệt">
                <Box component="span" sx={{ fontSize: 12, color: '#424754' }}>{selected.userAgent || '—'}</Box>
              </DetailRow>
              <Typography sx={{ fontWeight: 700, fontSize: 13, mt: 2, mb: 1 }}>{describe(selected)}</Typography>
              <ValueDiff log={selected} />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setSelected(null)} sx={{ textTransform: 'none' }}>Đóng</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </PortalLayout>
  )
}
