import { useEffect, useState } from 'react'
import { ArrowForward as ArrowForwardIcon, DeleteOutlined as DeleteIcon } from '@mui/icons-material'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import DotStatus from '../../components/common/DotStatus'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import { locationLabel } from '../../utils/locationLabel'

const headCellSx = { fontWeight: 700, color: 'text.secondary', fontSize: 13 }

/**
 * Nhân viên lab ghi thiết bị thừa khi kiểm: con có trong tủ mà danh sách không có.
 * Nhập mã trên nhãn, hoặc (không có nhãn) chọn linh kiện; quản lý kho xử lý từng con khi duyệt.
 */
export function AuditExtrasEditor({ auditId, extras, components, onChange, onBeforeOpenBorrow }) {
  const navigate = useNavigate()
  const { hasRole, hasPermission } = useAuth()
  const canViewBorrow =
    hasRole?.('LabStaff') ||
    hasRole?.('Admin') ||
    hasPermission?.('BORROW_REQUEST_APPROVE') ||
    hasPermission?.('BORROW_REQUEST_RETURN')
  const [code, setCode] = useState('')
  const [noLabel, setNoLabel] = useState(false)
  const [component, setComponent] = useState(null)
  const [note, setNote] = useState('')
  const [lookupByCode, setLookupByCode] = useState({})
  const [addError, setAddError] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    if (!auditId) return
    const missing = extras
      .map((e) => e.itemCode)
      .filter((c) => c && lookupByCode[c] === undefined)
    if (missing.length === 0) return
    let active = true
    missing.forEach((itemCode) => {
      inventoryService.lookupAuditExtra(auditId, itemCode)
        .then((info) => {
          if (active) setLookupByCode((prev) => ({ ...prev, [itemCode]: info }))
        })
        .catch(() => {
          if (active) setLookupByCode((prev) => ({ ...prev, [itemCode]: null }))
        })
    })
    return () => { active = false }
  }, [auditId, extras, lookupByCode])

  const nameOf = (componentId) => components.find((c) => c.componentId === componentId)?.componentName || ''
  const canAdd = noLabel ? Boolean(component) : code.trim() !== ''

  const add = async () => {
    if (!canAdd || adding) return
    setAddError('')
    const itemCode = noLabel ? null : code.trim().toUpperCase()
    if (itemCode && extras.some((extra) => extra.itemCode === itemCode)) {
      setCode('')
      return
    }
    if (itemCode && auditId) {
      setAdding(true)
      try {
        const info = lookupByCode[itemCode] !== undefined
          ? lookupByCode[itemCode]
          : await inventoryService.lookupAuditExtra(auditId, itemCode)
        if (info !== undefined) {
          setLookupByCode((prev) => ({ ...prev, [itemCode]: info }))
        }
        if (info?.resolution === 'Borrowed' && !info?.returnSlipId) {
          setAddError(`Mã ${itemCode} đang được sinh viên mượn (đơn ${info.borrowRequestCode || '—'}) và chưa có phiếu trả, không thể nằm trong kho.`)
          return
        }
      } catch {
        // Bỏ qua nếu tra cứu lỗi, vẫn cho ghi nhận mã
      } finally {
        setAdding(false)
      }
    }
    onChange([
      ...extras,
      {
        key: `x-${Date.now()}`,
        itemCode,
        componentId: noLabel ? component.componentId : null,
        note: note.trim() || null,
      },
    ])
    setCode('')
    setComponent(null)
    setNote('')
  }

  return (
    <Box sx={{ px: 2, py: 1.5, borderTop: '1px solid #eef0f6' }}>
      <Typography sx={{ fontWeight: 700, fontSize: 14 }}>Linh kiện thừa ({extras.length})</Typography>
      <Typography sx={{ fontSize: 13, color: '#64748b', mb: 1 }}>
        Có trong tủ mà danh sách không có. Ghi lại để quản lý kho xử lý, tồn kho không tự cộng thêm.
      </Typography>
      {addError && (
        <Alert severity="warning" sx={{ mb: 1 }} onClose={() => setAddError('')}>
          {addError}
        </Alert>
      )}

      {extras.length > 0 && (
        <Stack spacing={0.75} sx={{ mb: 1.25 }}>
          {extras.map((extra) => {
            const info = extra.itemCode ? lookupByCode[extra.itemCode] : null
            const res = info?.resolution
            const chip = res === 'Borrowed'
              ? { label: 'Đang mượn', color: 'error' }
              : res === 'Lost'
                ? { label: 'Thất lạc', color: 'warning' }
                : res === 'OtherCabinet'
                  ? { label: 'Nhầm tủ khác', color: 'info' }
                  : res === 'Retired'
                    ? { label: 'Đã ngừng dùng', color: 'default' }
                    : res === 'InThisCabinet'
                      ? { label: 'Thuộc lab này', color: 'success' }
                      : res === 'Unknown'
                        ? { label: 'Chưa có trong sổ', color: 'default' }
                        : null
            return (
              <Box
                key={extra.key}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  flexWrap: 'wrap',
                  px: 1.25,
                  py: 0.75,
                  borderRadius: 1.5,
                  bgcolor: res === 'Borrowed' ? 'rgba(239, 68, 68, 0.06)' : 'action.hover',
                  border: '1px solid',
                  borderColor: res === 'Borrowed' ? 'error.light' : 'divider',
                }}
              >
                <Box sx={{ flex: 1, minWidth: 200 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>
                      {extra.itemCode || `Không có nhãn · ${nameOf(extra.componentId)}`}
                    </Typography>
                    {info?.componentName && (
                      <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                        — {info.componentName}
                      </Typography>
                    )}
                    {chip && <Chip size="small" color={chip.color} label={chip.label} sx={{ fontSize: 11, height: 20 }} />}
                  </Box>
                  {info && res !== 'Borrowed' && (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
                      {describe(info)}
                    </Typography>
                  )}
                  {info && res === 'Borrowed' && (
                    <Typography sx={{ fontSize: 12, color: 'error.main', mt: 0.25 }}>
                      {!info.sameLab
                        ? `Thuộc ${info.itemRoomCode || 'lab khác'} · Đang cho mượn`
                        : info.returnSlipId
                          ? `Phiếu trả ${info.returnSlipCode || ''} (Đơn ${info.borrowRequestCode || ''}) · Chờ nhận trả`
                          : `Đang cho SV mượn (chưa có phiếu trả) — hãy bỏ khỏi danh sách thừa`}
                    </Typography>
                  )}
                  {extra.note && (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      Ghi chú: {extra.note}
                    </Typography>
                  )}
                </Box>
                {res === 'Borrowed' && info?.sameLab && info?.returnSlipId && canViewBorrow && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    endIcon={<ArrowForwardIcon sx={{ fontSize: 15 }} />}
                    onClick={async () => {
                      if (onBeforeOpenBorrow) {
                        const ok = await onBeforeOpenBorrow()
                        if (ok === false) return
                      }
                      try {
                        window.sessionStorage.setItem('smartlab:returnToAudit', `/class-setup/admin/inventory-audits/${auditId}`)
                        if (extra.itemCode) {
                          window.sessionStorage.setItem('smartlab:returnedExtraCode', extra.itemCode)
                        }
                      } catch {
                        // ignore
                      }
                      navigate(`/borrow/return-slips/${info.returnSlipId}`)
                    }}
                    sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}
                  >
                    Mở phiếu trả
                  </Button>
                )}
                <IconButton size="small" title="Bỏ" onClick={() => onChange(extras.filter((item) => item.key !== extra.key))}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            )
          })}
        </Stack>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        {noLabel ? (
          <Autocomplete
            size="small"
            options={components}
            value={component}
            onChange={(_event, value) => setComponent(value)}
            getOptionLabel={(option) => option.componentName || ''}
            isOptionEqualToValue={(option, value) => option.componentId === value.componentId}
            renderInput={(params) => <TextField {...params} placeholder="Linh kiện" />}
            sx={{ width: 260 }}
          />
        ) : (
          <TextField
            size="small"
            placeholder="Mã trên nhãn"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') add()
            }}
            sx={{ width: 180 }}
          />
        )}
        <TextField size="small" placeholder="Ghi chú (không bắt buộc)" value={note} onChange={(event) => setNote(event.target.value)} sx={{ width: 220 }} />
        <FormControlLabel
          control={<Checkbox size="small" checked={noLabel} onChange={(event) => setNoLabel(event.target.checked)} />}
          label={<Typography sx={{ fontSize: 13 }}>Không có nhãn</Typography>}
        />
        <Button size="small" variant="outlined" onClick={add} disabled={!canAdd} sx={{ textTransform: 'none', fontWeight: 700 }}>
          Thêm
        </Button>
      </Box>
    </Box>
  )
}

/** Tình trạng của con thừa theo mã nhãn, kèm việc cần làm. */
function describe(extra) {
  switch (extra.resolution) {
    case 'OtherCabinet':
      return `Thuộc tủ ${extra.itemCabinetCode} (${extra.itemRoomCode}), để nhầm tủ.`
    case 'Lost':
      return `Đã báo thất lạc trước đây (tủ ${extra.itemCabinetCode}), nay tìm lại.`
    case 'Borrowed':
      return extra.sameLab
        ? `Còn ghi đang cho mượn trong đơn ${extra.borrowRequestCode || ''}: sinh viên đã trả mà lab chưa nhận trả.`
        : `Thuộc tủ ${extra.itemCabinetCode} (${extra.itemRoomCode}), đang cho mượn ở lab khác.`
    case 'InThisCabinet':
      return 'Đã thuộc lab này.'
    case 'Retired':
      return extra.retiredDueToDamage
        ? 'Đã xuất hủy do hư hỏng: không nhập lại kho, hãy loại khỏi tủ.'
        : 'Đã xuất hủy do mất/thiếu: lập phiếu nhập kho để cấp hồ sơ/mã mới.'
    case 'Unknown':
      return 'Mã không có trong hệ thống: hàng chưa từng nhập kho.'
    default:
      return 'Không có nhãn: hàng chưa từng nhập kho.'
  }
}

/**
 * Quản lý kho xem thiết bị thừa của phiên kiểm và xử lý từng con: nhắc mang về đúng tủ, khôi phục,
 * nhắc nhận trả, hoặc lập phiếu nhập kho.
 */
export function AuditExtrasReview({ audit, canResolve, receipts, onResolved, onError }) {
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const canViewBorrow = hasRole?.('LabStaff') || hasRole?.('Admin')
  const [busyId, setBusyId] = useState('')
  const extras = audit?.extras || []
  if (extras.length === 0) return null

  const run = async (extra, request, done) => {
    setBusyId(extra.extraId)
    try {
      await inventoryService.moveComponentItems(request)
      await onResolved(done)
    } catch (actionError) {
      onError(extractErrorMessage(actionError, 'Không xử lý được thiết bị này.'))
    } finally {
      setBusyId('')
    }
  }

  const restore = (extra) => {
    const request = {
      componentId: extra.componentId,
      fromCabinetId: extra.itemCabinetId,
      fromStatus: 'Lost',
      itemIds: [extra.itemId],
      toStatus: 'Available',
      reason: 'Kiểm kê: tìm thấy lại thiết bị thất lạc',
    }
    let done = `Đã khôi phục ${extra.itemCode} về tủ ${extra.itemCabinetCode}, nhớ mang về tủ đó.`
    if (audit.cabinetId && extra.sameLab && extra.fitsThisCabinet) {
      request.toCabinetId = audit.cabinetId
      done = `Đã khôi phục ${extra.itemCode} về lab này.`
    }
    return run(extra, request, done)
  }

  // Phiếu nhập điền sẵn: lab của tủ đã kiểm, đúng linh kiện, 1 cái, hàng cho tặng, ghi chú nguồn gốc
  const openReceipt = (extra) => {
    let origin = 'không có nhãn'
    if (extra.itemCode) origin = `nhãn ${extra.itemCode} không có trong hệ thống`
    const parts = [`Phát hiện khi kiểm kê tủ ${locationLabel(audit.roomCode, audit.cabinetCode)}, ${origin}`]
    if (extra.note) parts.push(extra.note)
    navigate('/class-setup/admin/stock-inwards', {
      state: {
        fromAudit: {
          auditId: audit.auditId,
          extraId: extra.extraId,
          roomId: audit.roomId,
          cabinetId: audit.cabinetId,
          componentId: extra.componentId || '',
          note: parts.join('. '),
        },
      },
    })
  }

  const actionOf = (extra) => {
    const busy = busyId === extra.extraId
    const button = (label, onClick) => (
      <Button size="small" variant="outlined" disabled={busy} onClick={onClick} sx={{ textTransform: 'none', fontWeight: 700 }}>
        {label}
      </Button>
    )
    if (extra.resolution === 'InThisCabinet') return <Typography sx={{ fontSize: 13, color: '#16a34a' }}>Đã xong</Typography>
    const done = extra.receiptId
      ? { receiptId: extra.receiptId, receiptCode: extra.receiptCode }
      : receipts?.[extra.extraId]
    if (done) {
      return (
        <Button
          size="small"
          color="success"
          onClick={() =>
            navigate(`/class-setup/admin/stock-receipts/${done.receiptId}`, {
              state: {
                fromPath: `/class-setup/admin/inventory-audits/${audit.auditId}`,
                fromLabel: 'Phiếu kiểm kê',
              },
            })
          }
          sx={{ textTransform: 'none', fontWeight: 700 }}
        >
          Đã lập phiếu {done.receiptCode}
        </Button>
      )
    }
    if (extra.resolution === 'Borrowed' && (audit?.status === 'Submitted' || audit?.status === 'Completed')) {
      if (!extra.sameLab) {
        return <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Mang trả về {extra.itemRoomCode || 'lab gốc'}</Typography>
      }
      if (extra.borrowRequestId) {
        if (!canViewBorrow) {
          return <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Chờ Lab Staff nhận trả đơn {extra.borrowRequestCode || ''}</Typography>
        }
        return button('Mở đơn mượn', () => navigate(`/borrow/requests/${extra.borrowRequestId}`))
      }
    }
    if (!canResolve) {
      if (audit?.status === 'Submitted') {
        return <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Chờ duyệt kết quả để xử lý</Typography>
      }
      if (audit?.status === 'Completed') {
        return <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Chờ quản lý kho xử lý</Typography>
      }
      return null
    }
    const canMoveHere = extra.sameLab && extra.fitsThisCabinet
    if (extra.resolution === 'OtherCabinet') {
      return <Typography sx={{ fontSize: 13 }}>Mang trả về tủ {extra.itemCabinetCode} ({extra.itemRoomCode})</Typography>
    }
    if (extra.resolution === 'Lost' && canMoveHere) return button('Khôi phục về lab này', () => restore(extra))
    if (extra.resolution === 'Lost') return button(`Khôi phục về tủ ${extra.itemCabinetCode}`, () => restore(extra))
    if (extra.resolution === 'Retired' && extra.retiredDueToDamage) {
      return <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Loại khỏi tủ</Typography>
    }
    if (extra.resolution === 'Unknown' || extra.resolution === 'NoLabel' || extra.resolution === 'Retired') {
      return (
        <Button
          size="small"
          variant="outlined"
          disabled={busy}
          endIcon={<ArrowForwardIcon sx={{ fontSize: 15 }} />}
          onClick={() => openReceipt(extra)}
          sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}
        >
          Lập phiếu nhập
        </Button>
      )
    }
    return null
  }

  const extraStatusChip = (extra) => {
    switch (extra.resolution) {
      case 'InThisCabinet':
        return <DotStatus color="success" label="Đã xử lý" />
      case 'Lost':
        return <DotStatus color="warning" label="Thất lạc" />
      case 'OtherCabinet':
        return <DotStatus color="info" label="Nhầm tủ khác" />
      case 'Borrowed':
        return <DotStatus color="error" label="Đang mượn" />
      default:
        return <DotStatus color="default" label="Chưa có trong sổ" />
    }
  }

  return (
    <Box sx={{ p: 2 }}>
      <Table size="small">
        <TableHead>
          <TableRow sx={{ bgcolor: 'action.hover' }}>
            <TableCell sx={headCellSx}>Mã / linh kiện</TableCell>
            <TableCell sx={headCellSx}>Tình trạng</TableCell>
            <TableCell sx={headCellSx} align="right">Xử lý</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {extras.map((extra) => (
            <TableRow key={extra.extraId}>
              <TableCell>
                <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{extra.itemCode || 'Không có nhãn'}</Typography>
                <Typography sx={{ fontSize: 13, color: '#64748b' }}>
                  {[extra.componentName, extra.serialNumber && `S/N ${extra.serialNumber}`, extra.note].filter(Boolean).join(' · ')}
                </Typography>
              </TableCell>
              <TableCell sx={{ fontSize: 13 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  {extraStatusChip(extra)}
                  <Box component="span">{describe(extra)}</Box>
                </Stack>
              </TableCell>
              <TableCell align="right">{actionOf(extra)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  )
}
