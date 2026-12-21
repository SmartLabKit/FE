import { useMemo, useState } from 'react'
import { Search as SearchIcon } from '@mui/icons-material'
import {
  Box,
  Button,
  Chip,
  InputAdornment,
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
import { useNavigate } from 'react-router-dom'
import DotStatus from '../../components/common/DotStatus'
import { formatVietnamDate } from '../../utils/dateFormatting'
import { borrowProgressOf } from './borrowHelpers'

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'preparing', label: 'Lab đang chuẩn bị' },
  { key: 'ready', label: 'Chờ nhận linh kiện' },
  { key: 'borrowing', label: 'Đang mượn' },
  { key: 'overdue', label: 'Quá hạn' },
  { key: 'returned', label: 'Đã trả' },
]

const headCellSx = { fontWeight: 800, fontSize: 11, color: '#6b7280' }

function getDaysOverdue(dueDate) {
  if (!dueDate) return 0
  const due = new Date(dueDate)
  if (Number.isNaN(due.getTime())) return 0
  return Math.max(0, Math.floor((Date.now() - (due.getTime() + 86400000)) / 86400000) + 1)
}

/**
 * Giảng viên theo dõi đơn mượn của các lớp mình dạy (chỉ xem): đơn đang ở bước nào, nhóm nào quá hạn.
 * Bấm một dòng để mở chi tiết đơn (món nào đã trả, hỏng hay mất).
 */
export default function LecturerBorrowTracking({ requests, status, search, onStatusChange, onSearchChange }) {
  const navigate = useNavigate()
  const [selectedClass, setSelectedClass] = useState('ALL')
  const filter = FILTERS.some((item) => item.key === status) ? status : 'all'

  const rows = useMemo(
    () =>
      requests
        .map((request) => ({ request, progress: borrowProgressOf(request) }))
        .filter((row) => row.progress && row.progress.key !== 'closed' && row.progress.key !== 'pending'),
    [requests]
  )

  // Thống kê nhanh theo từng lớp để giảng viên thấy ngay lớp nào đang giữ đồ / quá hạn
  const classSummaries = useMemo(() => {
    const map = new Map()
    rows.forEach(({ request, progress }) => {
      const code = request.classCode || 'Khác'
      if (!map.has(code)) {
        map.set(code, { classCode: code, total: 0, borrowing: 0, overdue: 0 })
      }
      const entry = map.get(code)
      entry.total += 1
      if (progress.key === 'borrowing') entry.borrowing += 1
      if (progress.key === 'overdue') entry.overdue += 1
    })
    return Array.from(map.values()).sort((a, b) => b.overdue - a.overdue || a.classCode.localeCompare(b.classCode))
  }, [rows])

  const activeClass = classSummaries.some((c) => c.classCode === selectedClass) ? selectedClass : 'ALL'

  const classScopedRows = useMemo(
    () => (activeClass === 'ALL' ? rows : rows.filter((row) => (row.request.classCode || 'Khác') === activeClass)),
    [rows, activeClass]
  )

  const counts = useMemo(() => {
    const result = { all: classScopedRows.length }
    classScopedRows.forEach((row) => {
      result[row.progress.key] = (result[row.progress.key] || 0) + 1
    })
    return result
  }, [classScopedRows])

  const shown = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return classScopedRows
      .filter((row) => filter === 'all' || row.progress.key === filter)
      .filter((row) => {
        if (!keyword) return true
        const r = row.request
        return [r.requestCode, r.teamName, r.projectTitle, r.classCode, r.requesterName]
          .some((text) => String(text || '').toLowerCase().includes(keyword))
      })
      .sort((a, b) => {
        if (a.progress.key === 'overdue' && b.progress.key !== 'overdue') return -1
        if (b.progress.key === 'overdue' && a.progress.key !== 'overdue') return 1
        return new Date(a.request.dueDate) - new Date(b.request.dueDate)
      })
  }, [classScopedRows, filter, search])

  return (
    <Box>
      {classSummaries.length > 0 && (
        <Paper
          elevation={0}
          sx={{
            p: 1.5,
            mb: 2,
            borderRadius: 2,
            bgcolor: 'action.hover',
            border: '1px solid #e2e8f0',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1 }}>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>
              Theo lớp học phần
            </Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              Đang mượn: <strong style={{ color: 'text.primary' }}>{counts.borrowing || 0}</strong> · Quá hạn:{' '}
              <strong style={{ color: (counts.overdue || 0) > 0 ? '#dc2626' : '#0f172a' }}>{counts.overdue || 0}</strong>
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              size="small"
              variant={activeClass === 'ALL' ? 'contained' : 'outlined'}
              onClick={() => setSelectedClass('ALL')}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                fontWeight: 700,
                fontSize: 12,
                px: 1.5,
                py: 0.4,
                boxShadow: 'none',
                bgcolor: activeClass === 'ALL' ? '#0f172a' : '#fff',
                color: activeClass === 'ALL' ? '#fff' : '#334155',
                borderColor: activeClass === 'ALL' ? '#0f172a' : '#cbd5e1',
              }}
            >
              Tất cả lớp ({rows.length})
            </Button>
            {classSummaries.map((item) => {
              const selected = activeClass === item.classCode
              const hasOverdue = item.overdue > 0
              return (
                <Button
                  key={item.classCode}
                  size="small"
                  variant={selected ? 'contained' : 'outlined'}
                  onClick={() => setSelectedClass(item.classCode)}
                  sx={{
                    borderRadius: 2,
                    textTransform: 'none',
                    fontWeight: 700,
                    fontSize: 12,
                    px: 1.5,
                    py: 0.4,
                    boxShadow: 'none',
                    bgcolor: selected ? (hasOverdue ? '#dc2626' : '#0058be') : '#fff',
                    color: selected ? '#fff' : (hasOverdue ? '#b91c1c' : '#334155'),
                    borderColor: selected ? (hasOverdue ? '#dc2626' : '#0058be') : (hasOverdue ? '#fecaca' : '#cbd5e1'),
                  }}
                >
                  {item.classCode} · {item.borrowing} mượn{hasOverdue ? ` · ${item.overdue} quá hạn` : ''}
                </Button>
              )
            })}
          </Box>
        </Paper>
      )}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2.5 }}>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {FILTERS.map((item) => {
            const active = filter === item.key
            const isOverdue = item.key === 'overdue' && (counts.overdue || 0) > 0
            let color = '#475569'
            if (active) color = '#fff'
            else if (isOverdue) color = '#dc2626'
            let bgcolor = 'transparent'
            if (active && isOverdue) bgcolor = '#dc2626'
            else if (active) bgcolor = '#0058be'
            let borderColor = '#e2e8f0'
            if (active) borderColor = bgcolor
            else if (isOverdue) borderColor = '#fecaca'
            return (
              <Button
                key={item.key}
                size="small"
                variant={active ? 'contained' : 'outlined'}
                aria-pressed={active}
                onClick={() => onStatusChange(item.key)}
                sx={{
                  borderRadius: 2,
                  textTransform: 'none',
                  fontWeight: 700,
                  fontSize: 12,
                  px: 1.8,
                  py: 0.6,
                  bgcolor,
                  color,
                  borderColor,
                  boxShadow: 'none',
                }}
              >
                {item.label} ({counts[item.key] || 0})
              </Button>
            )
          })}
        </Box>
        <TextField
          size="small"
          placeholder="Tìm nhóm, đề tài, mã đơn..."
          // Restore the input on mount while letting typing stay immediate during URL updates.
          defaultValue={search}
          onChange={(event) => onSearchChange(event.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ color: '#94a3b8', fontSize: 19 }} />
                </InputAdornment>
              ),
            },
          }}
          sx={{ width: { xs: '100%', sm: 300 }, '& .MuiOutlinedInput-root': { borderRadius: 2, fontSize: 12, bgcolor: 'action.hover' } }}
        />
      </Box>

      <TableContainer sx={{ border: '1px solid #f0f2f5', borderRadius: 1.5 }}>
        <Table size="small">
          <TableHead sx={{ bgcolor: '#fafbff' }}>
            <TableRow>
              <TableCell sx={{ ...headCellSx, py: 1.2 }}>MÃ ĐƠN</TableCell>
              <TableCell sx={headCellSx}>NHÓM</TableCell>
              <TableCell sx={headCellSx}>ĐỀ TÀI</TableCell>
              <TableCell sx={headCellSx}>LỚP</TableCell>
              <TableCell sx={headCellSx}>HẠN TRẢ</TableCell>
              <TableCell sx={headCellSx}>TÌNH TRẠNG</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                  Không có đơn mượn nào.
                </TableCell>
              </TableRow>
            ) : (
              shown.map(({ request, progress }) => (
                <TableRow
                  key={request.borrowRequestId}
                  hover
                  onClick={() => navigate(`/borrow/requests/${request.borrowRequestId}`, { state: { fromLecturerBorrowTracking: true } })}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell sx={{ fontSize: 12, fontWeight: 700, color: '#0058be', whiteSpace: 'nowrap' }}>{request.requestCode}</TableCell>
                  <TableCell sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>{request.teamName || request.requesterName}</TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontSize: 13, fontWeight: 600, color: 'text.primary' }}>
                      {request.projectTitle || '—'}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>{request.classCode || '—'}</TableCell>
                  <TableCell sx={{ fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                    {formatVietnamDate(request.dueDate)}
                    {progress.key === 'overdue' && getDaysOverdue(request.dueDate) > 0 && (
                      <Typography component="span" sx={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#dc2626' }}>
                        Trễ {getDaysOverdue(request.dueDate)} ngày
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <DotStatus color={progress.sx?.color || 'default'} label={progress.label} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  )
}
