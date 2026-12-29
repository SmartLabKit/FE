import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTableSort } from '../../hooks/useTableSort'
import { Close as CloseIcon, FactCheck as AuditIcon } from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Select,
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
  Typography,
  useTheme,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import DotStatus from '../../components/common/DotStatus'
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import { AUDIT_STATUSES, auditStatusOf, formatDateTime, rowsOf } from './inventoryLabels'
import { labLabel } from '../../utils/labLabel'
import { useEntityChanged } from '../../hooks/useEntityChanged'

const PAGE_SIZE = 10
const headCellSx = { fontWeight: 700, color: 'text.primary' }

const TRACKING_CARDS = [
  { value: 'CONSUMABLE', label: 'Tiêu hao', desc: 'Đếm và nhập số lượng còn lại' },
  { value: 'REUSABLE', label: 'Tái sử dụng', desc: 'Đối chiếu từng thiết bị theo mã' },
  { value: 'HIGH_VALUE', label: 'Giá trị cao', desc: 'Đối chiếu từng thiết bị theo mã' },
]

const SHORT_TRACKING_LABELS = {
  '': 'Tất cả nhóm',
  CONSUMABLE: 'Tiêu hao',
  REUSABLE: 'Tái sử dụng',
  HIGH_VALUE: 'Giá trị cao',
}

function scopeLabel(audit) {
  const parts = []
  if (audit.cabinetCode) {
    parts.push(`Tủ ${audit.cabinetCode}${audit.cabinetName ? ` · ${audit.cabinetName}` : ''}`)
  } else if (audit.categoryName) {
    parts.push(`Danh mục: ${audit.categoryName}`)
    if (audit.trackingType) parts.push(SHORT_TRACKING_LABELS[audit.trackingType] || audit.trackingType)
  } else {
    parts.push(SHORT_TRACKING_LABELS[audit.trackingType || ''] || audit.trackingType || 'Tất cả danh mục')
  }
  return parts.join(' · ')
}

function RadioDot({ checked, inverted = false }) {
  return (
    <Box
      sx={{
        width: 17,
        height: 17,
        borderRadius: '50%',
        border: '1.75px solid',
        borderColor: inverted
          ? checked
            ? '#93C5FD'
            : 'rgba(255,255,255,0.45)'
          : checked
            ? '#1F3A5F'
            : '#94A3B8',
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
        transition: 'border-color 140ms ease',
      }}
    >
      {checked && (
        <Box
          sx={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            bgcolor: inverted ? '#93C5FD' : '#1F3A5F',
          }}
        />
      )}
    </Box>
  )
}

function StartAuditDialog({ onClose, onStarted }) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const [rooms, setRooms] = useState([])
  const [categories, setCategories] = useState([])
  const [roomId, setRoomId] = useState('')
  const [auditMode, setAuditMode] = useState('category')
  const [categoryId, setCategoryId] = useState('')
  const [trackingType, setTrackingType] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      inventoryService.getLabRooms(),
      inventoryService.getCategories().catch(() => []),
    ])
      .then(([labRooms, categoryList]) => {
        if (!active) return
        const shownRooms = labRooms.filter((room) => room.isMine)
        setRooms(shownRooms)
        if (shownRooms.length === 1) setRoomId(shownRooms[0].roomId)
        setCategories(Array.isArray(categoryList) ? categoryList : [])
      })
      .catch((loadError) => { if (active) setError(extractErrorMessage(loadError, 'Không thể tải danh sách phòng lab.')) })
    return () => { active = false }
  }, [])

  const canStart = Boolean(roomId) && (auditMode === 'category' || Boolean(trackingType))

  const start = async () => {
    setSaving(true)
    setError('')
    try {
      const audit = await inventoryService.startInventoryAudit({
        roomId,
        trackingType: auditMode === 'tracking' ? trackingType || null : null,
        categoryId: auditMode === 'category' ? categoryId || null : null,
        note: note.trim() || null,
      })
      onStarted(audit)
    } catch (startError) {
      setError(extractErrorMessage(startError, 'Không thể bắt đầu kiểm kê.'))
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onClose={() => !saving && onClose()}
      fullWidth
      maxWidth="sm"
      slotProps={{ paper: { sx: { borderRadius: '18px', p: 0.5 } } }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', pb: 1.5, pt: 2.25, px: 3 }}>
        <Box>
          <Typography sx={{ fontWeight: 800, fontSize: 18, color: 'text.primary', lineHeight: 1.3 }}>
            Bắt đầu kiểm kê
          </Typography>
          {rooms.length === 1 && (
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: 'text.secondary', mt: 0.3 }}>
              {labLabel(rooms[0])}
            </Typography>
          )}
        </Box>
        <IconButton size="small" onClick={() => !saving && onClose()} aria-label="Đóng" sx={{ color: 'text.secondary' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ px: 3, pt: 0.5, pb: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <Stack spacing={2.25}>
          {/* Chỉ hiện ô chọn nếu nhân viên phụ trách nhiều hơn 1 phòng lab */}
          {rooms.length > 1 && (
            <Select
              fullWidth
              size="small"
              value={roomId}
              displayEmpty
              onChange={(event) => setRoomId(event.target.value)}
              sx={{
                borderRadius: '10px',
                fontSize: 13.5,
                bgcolor: 'background.paper',
                '& .MuiSelect-select': { py: 1.1 },
              }}
            >
              {rooms.map((room) => (
                <MenuItem key={room.roomId} value={room.roomId} sx={{ fontSize: 13.5 }}>
                  {labLabel(room)}
                </MenuItem>
              ))}
            </Select>
          )}

          {/* Kiểm kê theo */}
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'text.primary', mb: 0.85 }}>
              Kiểm kê theo
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25 }}>
              {[
                {
                  key: 'category',
                  title: 'Danh mục linh kiện',
                  desc: 'Cảm biến, động cơ, vi điều khiển...',
                },
                {
                  key: 'tracking',
                  title: 'Loại quản lý',
                  desc: 'Tiêu hao, tái sử dụng, giá trị cao',
                },
              ].map((option) => {
                const active = auditMode === option.key
                return (
                  <Box
                    key={option.key}
                    onClick={() => setAuditMode(option.key)}
                    sx={{
                      p: 1.5,
                      borderRadius: '12px',
                      border: '1.5px solid',
                      borderColor: active ? 'primary.main' : 'divider',
                      bgcolor: active ? (isDark ? '#2563EB' : '#0B4F96') : 'background.paper',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 1,
                      transition: 'all 140ms ease',
                      '&:hover': { borderColor: 'primary.main' },
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontSize: 13.5,
                          fontWeight: 700,
                          color: active ? '#FFFFFF' : 'text.primary',
                          lineHeight: 1.3,
                        }}
                      >
                        {option.title}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: 11.5,
                          color: active ? 'rgba(255,255,255,0.78)' : 'text.secondary',
                          mt: 0.35,
                          lineHeight: 1.35,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {option.desc}
                      </Typography>
                    </Box>
                    <Box sx={{ pt: 0.2 }}>
                      <RadioDot checked={active} inverted={active} />
                    </Box>
                  </Box>
                )
              })}
            </Box>
          </Box>

          {/* Chọn danh mục HOẶC Chọn loại quản lý */}
          {auditMode === 'category' ? (
            <Box>
              <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'text.primary', mb: 0.85 }}>
                Chọn danh mục
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                {[{ categoryId: '', categoryName: 'Tất cả danh mục' }, ...categories].map((cat) => {
                  const selected = categoryId === cat.categoryId
                  return (
                    <Box
                      key={cat.categoryId || 'all'}
                      onClick={() => setCategoryId(cat.categoryId)}
                      sx={{
                        px: 1.5,
                        py: 1.1,
                        borderRadius: '10px',
                        border: '1px solid',
                        borderColor: selected ? 'primary.main' : 'divider',
                        bgcolor: selected
                          ? isDark
                            ? 'rgba(59, 130, 246, 0.12)'
                            : 'rgba(11, 79, 150, 0.08)'
                          : 'background.paper',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.1,
                        transition: 'all 140ms ease',
                        '&:hover': { borderColor: 'primary.main' },
                      }}
                    >
                      <RadioDot checked={selected} />
                      <Typography
                        sx={{
                          fontSize: 13,
                          fontWeight: selected ? 700 : 500,
                          color: selected ? 'primary.main' : 'text.primary',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {cat.categoryName}
                      </Typography>
                    </Box>
                  )
                })}
              </Box>
            </Box>
          ) : (
            <Box>
              <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'text.primary', mb: 0.85 }}>
                Chọn loại quản lý
              </Typography>
              <Stack spacing={1}>
                {TRACKING_CARDS.map((item) => {
                  const selected = trackingType === item.value
                  return (
                    <Box
                      key={item.value}
                      onClick={() => setTrackingType(item.value)}
                      sx={{
                        px: 1.75,
                        py: 1.25,
                        borderRadius: '10px',
                        border: '1px solid',
                        borderColor: selected ? 'primary.main' : 'divider',
                        bgcolor: selected
                          ? isDark
                            ? 'rgba(59, 130, 246, 0.12)'
                            : 'rgba(11, 79, 150, 0.08)'
                          : 'background.paper',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                        transition: 'all 140ms ease',
                        '&:hover': { borderColor: 'primary.main' },
                      }}
                    >
                      <RadioDot checked={selected} />
                      <Box>
                        <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: 'text.primary', lineHeight: 1.3 }}>
                          {item.label}
                        </Typography>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.35 }}>
                          {item.desc}
                        </Typography>
                      </Box>
                    </Box>
                  )
                })}
              </Stack>
            </Box>
          )}

          {/* Ghi chú */}
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'text.primary', mb: 0.75 }}>
              Ghi chú{' '}
              <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}>
                (không bắt buộc)
              </Box>
            </Typography>
            <TextField
              fullWidth
              multiline
              rows={2}
              placeholder="Ví dụ: kiểm kê cuối kỳ FA26"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px', fontSize: 13 } }}
            />
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          py: 2,
          borderTop: '1px solid',
          borderColor: 'divider',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: 1,
        }}
      >
        <Button
          onClick={onClose}
          disabled={saving}
          sx={{ textTransform: 'none', fontWeight: 700, color: 'text.primary', px: 1.75 }}
        >
          Đóng
        </Button>
        <Button
          variant="contained"
          onClick={start}
          disabled={saving || !canStart}
          sx={{
            textTransform: 'none',
            fontWeight: 700,
            borderRadius: '10px',
            px: 2.5,
            bgcolor: '#1F3A5F',
            '&:hover': { bgcolor: '#162B47' },
          }}
        >
          {saving ? 'Đang tạo...' : 'Bắt đầu'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

/**
 * Danh sách phiên kiểm kê tủ (mới nhất trước), lọc theo trạng thái, bắt đầu phiên mới.
 * embedded: hiện bên trong tab "Kiểm kê" của trang Tủ & kiểm kê, không tự bọc PortalLayout.
 */
export default function InventoryAudits({ embedded = false }) {
  const navigate = useNavigate()
  const { hasRole, hasPermission } = useAuth()
  const canCount = hasRole('LabStaff')
  const isLabStaffOnly = hasRole('LabStaff') && !hasRole('Admin') && !hasRole('InventoryManager')
  const canApprove = hasPermission('INVENTORY_AUDIT_APPROVE')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [startOpen, setStartOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const quietReload = useRef(false)

  const reloadQuietly = useCallback(() => {
    quietReload.current = true
    setReloadKey((key) => key + 1)
  }, [])
  useEntityChanged(reloadQuietly)

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      if (!quietReload.current) setLoading(true)
      quietReload.current = false
      setError('')
      try {
        const data = await inventoryService.getInventoryAudits({ status: status || undefined, page, size: PAGE_SIZE })
        if (active) setResult(data)
      } catch (loadError) {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải danh sách kiểm kê.'))
      } finally {
        if (active) setLoading(false)
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [status, page, reloadKey])

  const audits = useMemo(() => rowsOf(result), [result])
  const distinctRoomCount = useMemo(
    () => new Set(audits.map((a) => a.roomCode).filter(Boolean)).size,
    [audits]
  )
  const showLabColumn = !isLabStaffOnly || distinctRoomCount > 1
  const auditSortAccessors = useMemo(() => ({
    auditDate: { get: (a) => a.auditDate, type: 'date' },
    roomCode: (a) => a.roomCode || '',
    scope: (a) => a.cabinetName || a.scope || a.trackingType || '',
    auditor: (a) => a.createdByName || a.auditorName || '',
    discrepancy: { get: (a) => a.discrepancyCount ?? a.discrepancies ?? 0, type: 'number' },
    status: (a) => a.status || '',
  }), [])
  const [extraFilter, setExtraFilter] = useState('') // '' | 'unresolved' | 'clean'
  const visibleAudits = useMemo(() => {
    if (extraFilter === 'unresolved') {
      return audits.filter((a) => a.status === 'Completed' && Number(a.unresolvedExtrasCount || 0) > 0)
    }
    if (extraFilter === 'clean') {
      return audits.filter((a) => a.status === 'Completed' && Number(a.unresolvedExtrasCount || 0) === 0)
    }
    return audits
  }, [audits, extraFilter])
  const { sortedRows: sortedAudits, getSortProps: getAuditSortProps } = useTableSort(visibleAudits, auditSortAccessors)

  const content = (
    <>
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <SummaryStatCards
          items={[
            {
              label: 'Phiên kiểm kê',
              value: (result?.totalCount ?? audits.length).toLocaleString('vi-VN'),
              active: status === '' && extraFilter === '',
              onClick: () => {
                setStatus('')
                setExtraFilter('')
                setPage(1)
              },
            },
            {
              label: 'Chờ duyệt',
              value: audits.filter((a) => a.status === 'Submitted').length.toLocaleString('vi-VN'),
              color: '#245B8E',
              active: status === 'Submitted' && extraFilter === '',
              onClick: () => {
                setExtraFilter('')
                setStatus((prev) => (prev === 'Submitted' ? '' : 'Submitted'))
                setPage(1)
              },
            },
            {
              label: 'Chờ xử lý thừa',
              value: audits.filter((a) => a.status === 'Completed' && Number(a.unresolvedExtrasCount || 0) > 0).length.toLocaleString('vi-VN'),
              color: '#8F5212',
              active: extraFilter === 'unresolved',
              onClick: () => {
                setStatus('Completed')
                setExtraFilter((prev) => (prev === 'unresolved' ? '' : 'unresolved'))
                setPage(1)
              },
            },
            {
              label: 'Hoàn tất',
              value: audits.filter((a) => a.status === 'Completed' && Number(a.unresolvedExtrasCount || 0) === 0).length.toLocaleString('vi-VN'),
              color: '#1F5E40',
              active: extraFilter === 'clean',
              onClick: () => {
                setStatus('Completed')
                setExtraFilter((prev) => (prev === 'clean' ? '' : 'clean'))
                setPage(1)
              },
            },
          ]}
        />
        <Box
          sx={{
            p: 2,
            display: 'flex',
            justifyContent: 'space-between',
            gap: 1.5,
            flexWrap: 'wrap',
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '6px 6px 0 0',
          }}
        >
          <TextField
            select
            size="small"
            label="Trạng thái"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setExtraFilter('')
              setPage(1)
            }}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="">Tất cả</MenuItem>
            {Object.entries(AUDIT_STATUSES).map(([value, item]) => <MenuItem key={value} value={value}>{item.label}</MenuItem>)}
          </TextField>
          {canCount && (
            <Button variant="contained" startIcon={<AuditIcon />} onClick={() => setStartOpen(true)} sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F', '&:hover': { bgcolor: '#004ca6' } }}>
              Bắt đầu kiểm kê
            </Button>
          )}
        </Box>
        <Paper variant="outlined" sx={{ borderColor: 'divider', borderTop: 0, borderRadius: '0 0 10px 10px' }}>
          <TableContainer>
            <Table size="small" sx={{ '& th, & td': { px: 1 } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap', width: 36, color: 'text.secondary' }}>#</TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap', width: 96 }}>
                    <TableSortLabel {...getAuditSortProps('auditDate', 'desc')}>Ngày kiểm</TableSortLabel>
                  </TableCell>
                  {showLabColumn && (
                    <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap', width: 76 }}>
                      <TableSortLabel {...getAuditSortProps('roomCode')}>Lab</TableSortLabel>
                    </TableCell>
                  )}
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getAuditSortProps('scope')}>Phạm vi / Nhóm hàng</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap', width: 130 }}>
                    <TableSortLabel {...getAuditSortProps('auditor')}>Người kiểm</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap', width: 90 }}>
                    <TableSortLabel {...getAuditSortProps('discrepancy', 'desc')}>Chênh lệch</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap', width: 110 }}>Ghi chú</TableCell>
                  <TableCell sx={{ ...headCellSx, whiteSpace: 'nowrap', width: 145 }}>
                    <TableSortLabel {...getAuditSortProps('status')}>Trạng thái</TableSortLabel>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows columns={showLabColumn ? 8 : 7} rows={6} withIconColumn={showLabColumn ? 3 : 2} />
                ) : sortedAudits.map((audit, rowIndex) => {
                  const auditStatus = auditStatusOf(audit.status)
                  const iconColor = audit.status === 'Completed' ? '#16a34a' : audit.status === 'Submitted' ? '#d97706' : '#2563eb'
                  return (
                    <TableRow
                      key={audit.auditId}
                      hover
                      onClick={() => navigate(`/class-setup/admin/inventory-audits/${audit.auditId}`)}
                      sx={{ cursor: 'pointer' }}
                    >
                      <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{(page - 1) * PAGE_SIZE + rowIndex + 1}</TableCell>
                      <TableCell sx={{ fontSize: 12.5, lineHeight: 1.35 }}>{formatDateTime(audit.auditDate)}</TableCell>
                      {showLabColumn && <TableCell sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{audit.roomCode}</TableCell>}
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
                              bgcolor: `${iconColor}18`,
                              color: iconColor,
                              flexShrink: 0,
                            }}
                          >
                            <AuditIcon sx={{ fontSize: 16 }} />
                          </Box>
                          <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary', whiteSpace: 'nowrap' }}>
                            {scopeLabel(audit)}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>{audit.auditorName}</TableCell>
                      <TableCell>
                        {audit.status === 'InProgress' ? '—' : (
                          <DotStatus
                            color={audit.differenceCount > 0 ? 'warning' : 'success'}
                            label={audit.differenceCount > 0 ? `${audit.differenceCount} dòng` : 'Khớp'}
                          />
                        )}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{audit.note || '—'}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <DotStatus
                          color={audit.status === 'Completed' && (audit.unresolvedExtrasCount || 0) > 0 ? 'warning' : auditStatus.color}
                          label={
                            audit.status === 'Completed' && (audit.unresolvedExtrasCount || 0) > 0
                              ? `Chờ xử lý thừa (${audit.unresolvedExtrasCount})`
                              : auditStatus.label
                          }
                        />
                      </TableCell>
                    </TableRow>
                  )
                })}
                {!loading && audits.length === 0 && (
                  <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>Chưa có phiên kiểm kê nào.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={result?.totalCount || 0}
            page={page - 1}
            onPageChange={(_, nextPage) => setPage(nextPage + 1)}
            rowsPerPage={PAGE_SIZE}
            rowsPerPageOptions={[PAGE_SIZE]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </Paper>
      </Box>

      {startOpen && (
        <StartAuditDialog
          onClose={() => setStartOpen(false)}
          onStarted={(audit) => navigate(`/class-setup/admin/inventory-audits/${audit.auditId}`)}
        />
      )}
    </>
  )

  if (embedded) return content

  return (
    <PortalLayout headerTitle="Kiểm kê kho" headerSubtitle="Kiểm đếm linh kiện theo phòng lab và ghi nhận chênh lệch vào sổ kho">
      {content}
    </PortalLayout>
  )
}
