import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTableSort } from '../../hooks/useTableSort'
import { FactCheck as AuditIcon } from '@mui/icons-material'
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
  MenuItem,
  Paper,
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

const TRACKING_TYPE_OPTIONS = [
  { value: '', label: 'Tất cả nhóm hàng trong phòng' },
  { value: 'CONSUMABLE', label: 'Tiêu hao (vật tư đếm số lượng)' },
  { value: 'REUSABLE', label: 'Tái sử dụng (linh kiện có mã)' },
  { value: 'HIGH_VALUE', label: 'Giá trị cao (có serial)' },
]

const SHORT_TRACKING_LABELS = {
  '': 'Tất cả nhóm',
  CONSUMABLE: 'Tiêu hao',
  REUSABLE: 'Tái sử dụng',
  HIGH_VALUE: 'Giá trị cao',
}

function scopeLabel(audit) {
  if (audit.cabinetCode) return `Tủ ${audit.cabinetCode}${audit.cabinetName ? ` · ${audit.cabinetName}` : ''}`
  return SHORT_TRACKING_LABELS[audit.trackingType || ''] || audit.trackingType || 'Tất cả nhóm'
}

function StartAuditDialog({ onClose, onStarted }) {
  const [rooms, setRooms] = useState([])
  const [roomId, setRoomId] = useState('')
  const [trackingType, setTrackingType] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    inventoryService.getLabRooms()
      .then((labRooms) => {
        if (!active) return
        const shownRooms = labRooms.filter((room) => room.isMine)
        setRooms(shownRooms)
        if (shownRooms.length === 1) setRoomId(shownRooms[0].roomId)
      })
      .catch((loadError) => { if (active) setError(extractErrorMessage(loadError, 'Không thể tải danh sách phòng lab.')) })
    return () => { active = false }
  }, [])

  const start = async () => {
    setSaving(true)
    setError('')
    try {
      const audit = await inventoryService.startInventoryAudit({
        roomId,
        trackingType: trackingType || null,
        note: note.trim() || null,
      })
      onStarted(audit)
    } catch (startError) {
      setError(extractErrorMessage(startError, 'Không thể bắt đầu kiểm kê.'))
      setSaving(false)
    }
  }

  return (
    <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>Bắt đầu kiểm kê theo phòng lab</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            select
            label="Phòng lab"
            value={roomId}
            onChange={(event) => setRoomId(event.target.value)}
            required
            fullWidth
          >
            {rooms.map((room) => (
              <MenuItem key={room.roomId} value={room.roomId}>{labLabel(room)}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Nhóm hàng kiểm kê"
            value={trackingType}
            onChange={(event) => setTrackingType(event.target.value)}
            fullWidth
          >
            {TRACKING_TYPE_OPTIONS.map((option) => (
              <MenuItem key={option.value || 'all'} value={option.value}>{option.label}</MenuItem>
            ))}
          </TextField>
          <TextField label="Ghi chú (không bắt buộc)" value={note} onChange={(event) => setNote(event.target.value)} fullWidth />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Đóng</Button>
        <Button variant="contained" onClick={start} disabled={saving || !roomId} sx={{ bgcolor: '#0058be' }}>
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
  const { sortedRows: sortedAudits, getSortProps: getAuditSortProps } = useTableSort(audits, auditSortAccessors)

  const content = (
    <>
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <SummaryStatCards
          items={[
            { label: 'Phiên kiểm kê', value: (result?.totalCount ?? audits.length).toLocaleString('vi-VN') },
            {
              label: 'Chờ duyệt',
              value: audits.filter((a) => a.status === 'Submitted').length.toLocaleString('vi-VN'),
              color: '#245B8E',
            },
            {
              label: 'Chờ xử lý thừa',
              value: audits.filter((a) => a.status === 'Completed' && Number(a.unresolvedExtrasCount || 0) > 0).length.toLocaleString('vi-VN'),
              color: '#8F5212',
            },
            {
              label: 'Hoàn tất',
              value: audits.filter((a) => a.status === 'Completed' && Number(a.unresolvedExtrasCount || 0) === 0).length.toLocaleString('vi-VN'),
              color: '#1F5E40',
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
              setPage(1)
            }}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="">Tất cả</MenuItem>
            {Object.entries(AUDIT_STATUSES).map(([value, item]) => <MenuItem key={value} value={value}>{item.label}</MenuItem>)}
          </TextField>
          {canCount && (
            <Button variant="contained" startIcon={<AuditIcon />} onClick={() => setStartOpen(true)} sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#16a34a', '&:hover': { bgcolor: '#15803d' } }}>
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
