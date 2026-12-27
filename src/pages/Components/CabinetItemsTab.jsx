import { useEffect, useMemo, useState, useCallback } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useTableSort } from '../../hooks/useTableSort'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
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
  Tooltip,
  Typography,
} from '@mui/material'
import { ErrorOutlineOutlined as GuideIcon, SwapHoriz as MoveIcon } from '@mui/icons-material'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import CreateIssueReportDialog from '../IssueReports/CreateIssueReportDialog'
import DotStatus from '../../components/common/DotStatus'
import { cabinetAccepts, cabinetLabel, formatDate, itemStatusOf, rowsOf, toDateInput } from './inventoryLabels'

const PAGE_SIZE = 20
const headCellSx = { fontWeight: 700, color: '#334155' }
const SELECT_MENU_PROPS = {
  disableScrollLock: true,
  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
  transformOrigin: { vertical: 'top', horizontal: 'left' },
  PaperProps: { sx: { mt: 0.5, maxHeight: 280 } },
}

function EditItemDialog({ itemId, onClose, onSaved }) {
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    inventoryService.getComponentItem(itemId)
      .then((item) => {
        if (!active) return
        setForm({
          itemCode: item.itemCode,
          componentName: item.componentName,
          serialNumber: item.serialNumber || '',
          hardwareVersion: item.hardwareVersion || '',
          warrantyExpiresAt: toDateInput(item.warrantyExpiresAt),
          condition: item.condition || '',
          note: item.note || '',
        })
      })
      .catch((loadError) => { if (active) setError(extractErrorMessage(loadError, 'Không thể tải thông tin thiết bị.')) })
    return () => { active = false }
  }, [itemId])

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await inventoryService.updateComponentItem(itemId, {
        serialNumber: form.serialNumber.trim() || null,
        hardwareVersion: form.hardwareVersion.trim() || null,
        warrantyExpiresAt: form.warrantyExpiresAt || null,
        condition: form.condition.trim() || null,
        note: form.note.trim() || null,
      })
      onSaved('Đã cập nhật thông tin thiết bị.')
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể cập nhật thiết bị.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>
        Sửa thiết bị {form ? `${form.itemCode} · ${form.componentName}` : ''}
      </DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!form ? (
          !error && <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}><CircularProgress size={24} /></Box>
        ) : (
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField label="Số sê-ri" value={form.serialNumber} onChange={(event) => update('serialNumber', event.target.value)} fullWidth />
            <TextField label="Phiên bản phần cứng" value={form.hardwareVersion} onChange={(event) => update('hardwareVersion', event.target.value)} fullWidth />
            <VietnameseDateField
              label="Hết hạn bảo hành"
              value={form.warrantyExpiresAt}
              onChange={(event) => update('warrantyExpiresAt', event.target.value)}
              fullWidth
            />
            <TextField label="Tình trạng" value={form.condition} onChange={(event) => update('condition', event.target.value)} fullWidth />
            <TextField label="Ghi chú" value={form.note} onChange={(event) => update('note', event.target.value)} multiline minRows={2} fullWidth />
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Đóng</Button>
        <Button variant="contained" onClick={save} disabled={saving || !form} sx={{ bgcolor: '#1F3A5F' }}>
          {saving ? 'Đang lưu...' : 'Lưu'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export function BulkMovePickerDialog({ cabinet, cabinets, onClose, onSaved }) {
  const [availableItems, setAvailableItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [toCabinetId, setToCabinetId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    inventoryService
      .getComponentItems({ cabinetId: cabinet.cabinetId, status: 'Available', page: 1, size: 500 })
      .then((data) => {
        if (active) setAvailableItems(rowsOf(data))
      })
      .catch((err) => {
        if (active) setLoadError(extractErrorMessage(err, 'Không thể tải danh sách thiết bị sẵn sàng.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [cabinet.cabinetId])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return availableItems
    return availableItems.filter(
      (item) =>
        (item.itemCode || '').toLowerCase().includes(q) ||
        (item.componentName || '').toLowerCase().includes(q) ||
        (item.serialNumber || '').toLowerCase().includes(q),
    )
  }, [availableItems, search])

  const selectedItems = useMemo(
    () => availableItems.filter((item) => selectedIds.includes(item.itemId)),
    [availableItems, selectedIds],
  )

  const trackingTypes = useMemo(() => {
    const source = selectedItems.length > 0 ? selectedItems : availableItems
    const types = [...new Set(source.map((item) => item.trackingType).filter(Boolean))]
    if (types.length === 0 && cabinet.trackingType) return [cabinet.trackingType]
    return types
  }, [selectedItems, availableItems, cabinet.trackingType])

  const targets = useMemo(
    () =>
      cabinets.filter(
        (c) =>
          c.cabinetId !== cabinet.cabinetId &&
          c.status !== 'Inactive' &&
          trackingTypes.every((type) => cabinetAccepts(c, type)),
      ),
    [cabinets, cabinet.cabinetId, trackingTypes],
  )

  const filteredIds = filteredItems.map((i) => i.itemId)
  const allFilteredChecked = filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id))
  const someFilteredChecked = filteredIds.some((id) => selectedIds.includes(id)) && !allFilteredChecked

  const toggleAllFiltered = () => {
    if (allFilteredChecked) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)))
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...filteredIds])])
    }
  }

  const toggleOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const save = async () => {
    setSaving(true)
    setError('')
    const byComponent = new Map()
    for (const item of selectedItems) {
      if (!byComponent.has(item.componentId)) byComponent.set(item.componentId, [])
      byComponent.get(item.componentId).push(item)
    }

    const failed = []
    let movedCount = 0
    for (const [, group] of byComponent.entries()) {
      try {
        await inventoryService.moveComponentItems({
          componentId: group[0].componentId,
          fromCabinetId: cabinet.cabinetId,
          fromStatus: 'Available',
          itemIds: group.map((i) => i.itemId),
          toCabinetId,
          reason: reason.trim() || null,
        })
        movedCount += group.length
      } catch (saveError) {
        failed.push(`${group[0].componentName || group[0].itemCode}: ${extractErrorMessage(saveError, 'không chuyển được')}`)
      }
    }
    setSaving(false)
    const target = targets.find((c) => c.cabinetId === toCabinetId)
    const targetName = target?.cabinetCode || 'tủ mới'
    if (failed.length === 0) {
      onSaved(`Đã chuyển ${movedCount} thiết bị sang tủ ${targetName}.`)
      return
    }
    setError(
      movedCount > 0
        ? `Đã chuyển ${movedCount}/${selectedItems.length} thiết bị. Chưa chuyển được:\n${failed.join('\n')}`
        : failed.join('\n'),
    )
  }

  return (
    <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="md">
      <DialogTitle sx={{ fontWeight: 800 }}>Chuyển tủ · {cabinet.cabinetCode}</DialogTitle>
      <DialogContent>
        {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2, whiteSpace: 'pre-line' }}>{error}</Alert>}
        <Stack spacing={2} sx={{ pt: 1 }}>
          {targets.length === 0 && (
            <Alert severity="info">
              Phòng lab này chưa có tủ cùng loại khác đang hoạt động để chuyển sang.
            </Alert>
          )}
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <TextField
              select
              size="small"
              label="Chuyển đến tủ"
              value={toCabinetId}
              onChange={(event) => setToCabinetId(event.target.value)}
              disabled={targets.length === 0 || saving}
              slotProps={{ select: { MenuProps: SELECT_MENU_PROPS } }}
              required
              sx={{ flex: '1 1 240px' }}
            >
              {targets.map((c) => (
                <MenuItem key={c.cabinetId} value={c.cabinetId}>{cabinetLabel(c)}</MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              label="Lý do (không bắt buộc)"
              placeholder="VD: Sắp xếp lại tủ..."
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={saving}
              sx={{ flex: '1 1 220px' }}
            />
          </Box>

          <Box sx={{ border: '1px solid #e2e8f0', borderRadius: 1.5, overflow: 'hidden' }}>
            <Box
              sx={{
                px: 1.5,
                py: 1,
                bgcolor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
                flexWrap: 'wrap',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Checkbox
                  size="small"
                  checked={allFilteredChecked}
                  indeterminate={someFilteredChecked}
                  disabled={filteredItems.length === 0 || loading}
                  onChange={toggleAllFiltered}
                />
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  Chọn thiết bị sẵn sàng ({selectedItems.length}/{availableItems.length})
                </Typography>
              </Box>
              <TextField
                size="small"
                placeholder="Tìm mã thiết bị hoặc tên linh kiện..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ minWidth: 230, bgcolor: 'background.paper' }}
              />
            </Box>

            {loading ? (
              <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={24} />
              </Box>
            ) : filteredItems.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>
                {availableItems.length === 0
                  ? 'Tủ hiện không có thiết bị nào ở trạng thái Sẵn sàng để chuyển.'
                  : 'Không tìm thấy thiết bị phù hợp.'}
              </Typography>
            ) : (
              <TableContainer sx={{ maxHeight: 300 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox" sx={{ bgcolor: '#faf9ff' }} />
                      <TableCell sx={{ ...headCellSx, bgcolor: '#faf9ff' }}>Mã thiết bị</TableCell>
                      <TableCell sx={{ ...headCellSx, bgcolor: '#faf9ff' }}>Linh kiện</TableCell>
                      <TableCell sx={{ ...headCellSx, bgcolor: '#faf9ff' }}>Tình trạng</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredItems.map((item) => {
                      const checked = selectedIds.includes(item.itemId)
                      return (
                        <TableRow
                          key={item.itemId}
                          hover
                          selected={checked}
                          onClick={() => toggleOne(item.itemId)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell padding="checkbox">
                            <Checkbox size="small" checked={checked} />
                          </TableCell>
                          <TableCell sx={{ color: '#1F3A5F', fontWeight: 600 }}>{item.itemCode}</TableCell>
                          <TableCell>{item.componentName}</TableCell>
                          <TableCell>{item.condition || 'Tốt'}</TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Đóng</Button>
        <Button
          variant="contained"
          startIcon={<MoveIcon fontSize="small" />}
          onClick={save}
          disabled={saving || !toCabinetId || selectedItems.length === 0 || targets.length === 0}
          sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700 }}
        >
          {saving ? 'Đang chuyển...' : `Chuyển ${selectedItems.length} thiết bị`}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function MoveItemsDialog({ cabinet, items, cabinets, onClose, onSaved }) {
  const [toCabinetId, setToCabinetId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const trackingTypes = [...new Set(items.map((item) => item.trackingType).filter(Boolean))]
  const targets = cabinets.filter(
    (c) =>
      c.cabinetId !== cabinet.cabinetId &&
      c.status !== 'Inactive' &&
      trackingTypes.every((type) => cabinetAccepts(c, type)),
  )
  const isSingle = items.length === 1
  const title = isSingle ? `Chuyển tủ · ${items[0].itemCode}` : `Chuyển tủ · ${items.length} thiết bị`

  const save = async () => {
    setSaving(true)
    setError('')
    const byComponent = new Map()
    for (const item of items) {
      const key = item.componentId
      if (!byComponent.has(key)) byComponent.set(key, [])
      byComponent.get(key).push(item)
    }

    const failed = []
    let movedCount = 0
    for (const [, group] of byComponent.entries()) {
      try {
        await inventoryService.moveComponentItems({
          componentId: group[0].componentId,
          fromCabinetId: cabinet.cabinetId,
          fromStatus: group[0].status,
          itemIds: group.map((i) => i.itemId),
          toCabinetId,
          reason: reason.trim() || null,
        })
        movedCount += group.length
      } catch (saveError) {
        failed.push(`${group[0].componentName || group[0].itemCode}: ${extractErrorMessage(saveError, 'không chuyển được')}`)
      }
    }
    setSaving(false)
    const target = targets.find((c) => c.cabinetId === toCabinetId)
    const targetName = target?.cabinetCode || 'tủ mới'
    if (failed.length === 0) {
      onSaved(
        isSingle
          ? `Đã chuyển ${items[0].itemCode} sang tủ ${targetName}.`
          : `Đã chuyển ${movedCount} thiết bị sang tủ ${targetName}.`,
      )
      return
    }
    if (movedCount > 0) {
      setError(`Đã chuyển ${movedCount}/${items.length} thiết bị. Chưa chuyển được:\n${failed.join('\n')}`)
    } else {
      setError(failed.join('\n'))
    }
  }

  return (
    <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{title}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2, whiteSpace: 'pre-line' }}>{error}</Alert>}
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Từ tủ <b>{cabinet.cabinetCode}</b> → chọn tủ đích cùng phòng lab
            {!isSingle ? ` (${items.length} thiết bị đang Sẵn sàng)` : ` (${items[0].componentName})`}.
          </Typography>
          {targets.length === 0 && (
            <Alert severity="info">
              Phòng lab này chưa có tủ cùng loại khác đang hoạt động để chuyển sang.
            </Alert>
          )}
          <TextField
            select
            label="Chuyển đến tủ"
            value={toCabinetId}
            onChange={(event) => setToCabinetId(event.target.value)}
            helperText="Chỉ hiện tủ đang hoạt động cùng loại trong cùng phòng lab"
            disabled={targets.length === 0 || saving}
            slotProps={{ select: { MenuProps: SELECT_MENU_PROPS } }}
            required
            fullWidth
          >
            {targets.map((c) => (
              <MenuItem key={c.cabinetId} value={c.cabinetId}>{cabinetLabel(c)}</MenuItem>
            ))}
          </TextField>
          <TextField
            label="Lý do (không bắt buộc)"
            placeholder="VD: Sắp xếp lại tủ, tách thiết bị theo nhóm..."
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={saving}
            fullWidth
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Đóng</Button>
        <Button variant="contained" onClick={save} disabled={saving || !toCabinetId || targets.length === 0} sx={{ bgcolor: '#1F3A5F' }}>
          {saving ? 'Đang chuyển...' : isSingle ? 'Chuyển tủ' : `Chuyển ${items.length} thiết bị`}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function RetireItemDialog({ item, onClose, onSaved }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const result = await inventoryService.retireComponentItem(item.itemId, { status: 'Retired', reason: reason.trim() })
      const shortages = result?.reservationShortages || []
      onSaved(
        shortages.length
          ? `Đã ghi nhận. Lưu ý: lab đang thiếu hàng cho các đơn ${shortages.flatMap((line) => line.requestCodes || []).join(', ')}.`
          : `Đã thanh lý ${item.itemCode}.`,
        shortages.length ? 'warning' : 'success',
      )
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể cập nhật trạng thái thiết bị.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>Thanh lý · {item.itemCode}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="info">
            Dùng cho thiết bị cũ, hết hạn dùng hoặc nhập nhầm. Thiết bị hỏng, cháy hoặc mất do nhân viên lab ghi nhận ở Xử lý sự cố.
          </Alert>
          <TextField label="Lý do (bắt buộc)" value={reason} onChange={(event) => setReason(event.target.value)} multiline minRows={2} required fullWidth />
          <Alert severity="warning">Thiết bị thanh lý sẽ ra khỏi hệ thống, muốn dùng lại phải nhập phiếu mới.</Alert>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Đóng</Button>
        <Button variant="contained" color="error" onClick={save} disabled={saving || !reason.trim()}>
          {saving ? 'Đang lưu...' : 'Xác nhận'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

/**
 * Tab "Từng thiết bị" của trang Chi tiết tủ: các thiết bị quản lý theo từng chiếc (REUSABLE / HIGH_VALUE) trong tủ.
 * - canManage (COMPONENT_MANAGE): sửa thông tin, thanh lý thiết bị cũ.
 * - canReport (LabStaff của lab chứa tủ): ghi nhận thiết bị hỏng / cháy / mất qua báo cáo sự cố.
 * - canMove (LabStaff của lab chứa tủ, hoặc Admin): chuyển tủ; chỉ chuyển giữa các tủ cùng lab.
 * - Thiết bị bị mất (Lost) tìm lại được thì dùng "Đưa về kho" để chuyển về trạng thái Sẵn sàng.
 */
export default function CabinetItemsTab({ cabinet, cabinets, canManage, canMove, canReport, onChanged, showToast }) {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  // Dữ liệu đổi ở nơi khác thì tự tải lại
  const bumpReload = useCallback(() => setReloadKey((key) => key + 1), [])
  useEntityChanged(bumpReload)
  const [dialog, setDialog] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const data = await inventoryService.getComponentItems({
          cabinetId: cabinet.cabinetId,
          status: status || undefined,
          page,
          size: PAGE_SIZE,
        })
        if (active) {
          setResult(data)
          setSelectedIds([])
        }
      } catch (loadError) {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải danh sách thiết bị.'))
      } finally {
        if (active) setLoading(false)
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [cabinet.cabinetId, status, page, reloadKey])

  const items = useMemo(() => rowsOf(result), [result])
  const movableItems = useMemo(() => items.filter((item) => item.status === 'Available'), [items])
  const selectedItems = useMemo(
    () => movableItems.filter((item) => selectedIds.includes(item.itemId)),
    [movableItems, selectedIds],
  )
  const allMovableSelected = movableItems.length > 0 && selectedItems.length === movableItems.length
  const someMovableSelected = selectedItems.length > 0 && selectedItems.length < movableItems.length
  const toggleSelectAll = () => {
    setSelectedIds(allMovableSelected ? [] : movableItems.map((item) => item.itemId))
  }
  const toggleSelectOne = (itemId) => {
    setSelectedIds((prev) => (prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]))
  }

  const hasSerial = items.some((item) => item.serialNumber)
  const colCount = (hasSerial ? 7 : 6) + (canMove ? 1 : 0)
  const itemSortAccessors = useMemo(() => ({
    itemCode: (i) => i.itemCode || '',
    componentName: (i) => i.componentName || '',
    serialNumber: (i) => i.serialNumber || '',
    warranty: { get: (i) => i.warrantyExpiresAt, type: 'date' },
    condition: (i) => i.condition || '',
    status: (i) => i.status || '',
  }), [])
  const { sortedRows: sortedItems, getSortProps: getItemSortProps } = useTableSort(items, itemSortAccessors)

  const handleSaved = (message, severity = 'success') => {
    setDialog(null)
    setSelectedIds([])
    showToast(message, severity)
    setReloadKey((key) => key + 1)
    onChanged()
  }

  const restoreLostItem = async (item) => {
    try {
      await inventoryService.moveComponentItems({
        componentId: item.componentId,
        fromCabinetId: item.cabinetId,
        fromStatus: 'Lost',
        itemIds: [item.itemId],
        toStatus: 'Available',
        reason: 'Tìm lại được thiết bị',
      })
      handleSaved(`Đã đưa ${item.itemCode} về kho.`)
    } catch (restoreError) {
      showToast(extractErrorMessage(restoreError, 'Không thể đưa thiết bị về kho.'), 'error')
    }
  }

  return (
    <>
      <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #eef0f6' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TextField
            select
            size="small"
            label="Trạng thái"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
            slotProps={{ select: { MenuProps: SELECT_MENU_PROPS } }}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="">Tất cả trạng thái</MenuItem>
            {['Available', 'Borrowed', 'Lost'].map((value) => <MenuItem key={value} value={value}>{itemStatusOf(value).label}</MenuItem>)}
          </TextField>
          {canMove && (
            <Tooltip
              arrow
              placement="right"
              title={
                <Box sx={{ fontSize: 12.5, lineHeight: 1.55, py: 0.25 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 12.5, mb: 0.5 }}>Hướng dẫn chuyển tủ</Typography>
                  <div>• <b>Chuyển lẻ:</b> bấm <i>Chuyển tủ</i> ở cuối dòng thiết bị đang <i>Sẵn sàng</i>.</div>
                  <div>• <b>Chuyển hàng loạt:</b> tích ô vuông nhiều thiết bị đang <i>Sẵn sàng</i> rồi bấm <i>Chuyển tủ</i>.</div>
                  <div>• <b>Lưu ý:</b> chỉ chuyển giữa các tủ cùng loại đang hoạt động trong cùng phòng lab.</div>
                </Box>
              }
            >
              <IconButton size="small" aria-label="Hướng dẫn chuyển tủ" sx={{ color: 'warning.main', p: 0.4 }}>
                <GuideIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>

        {canMove && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {selectedItems.length > 0 ? (
              <>
                <Button size="small" onClick={() => setSelectedIds([])} sx={{ textTransform: 'none' }}>
                  Bỏ chọn
                </Button>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<MoveIcon fontSize="small" />}
                  onClick={() => setDialog({ type: 'move', items: selectedItems })}
                  sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700 }}
                >
                  Chuyển tủ ({selectedItems.length} thiết bị)
                </Button>
              </>
            ) : (
              <Button
                variant="outlined"
                size="small"
                startIcon={<MoveIcon fontSize="small" />}
                onClick={() => setDialog({ type: 'picker' })}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                Chuyển tủ
              </Button>
            )}
          </Box>
        )}
      </Box>
      {error && <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>}
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: '#faf9ff' }}>
              {canMove && (
                <TableCell padding="checkbox" sx={headCellSx}>
                  <Tooltip title="Chọn tất cả thiết bị đang Sẵn sàng trên trang này">
                    <span>
                      <Checkbox
                        size="small"
                        checked={allMovableSelected}
                        indeterminate={someMovableSelected}
                        disabled={movableItems.length === 0}
                        onChange={toggleSelectAll}
                      />
                    </span>
                  </Tooltip>
                </TableCell>
              )}
              <TableCell sx={headCellSx}><TableSortLabel {...getItemSortProps('itemCode')}>Mã thiết bị</TableSortLabel></TableCell>
              <TableCell sx={headCellSx}><TableSortLabel {...getItemSortProps('componentName')}>Linh kiện</TableSortLabel></TableCell>
              {hasSerial && <TableCell sx={headCellSx}><TableSortLabel {...getItemSortProps('serialNumber')}>Số sê-ri</TableSortLabel></TableCell>}
              <TableCell sx={headCellSx}><TableSortLabel {...getItemSortProps('warranty', 'asc')}>Bảo hành đến</TableSortLabel></TableCell>
              <TableCell sx={headCellSx}><TableSortLabel {...getItemSortProps('condition')}>Tình trạng</TableSortLabel></TableCell>
              <TableCell sx={headCellSx}><TableSortLabel {...getItemSortProps('status')}>Trạng thái</TableSortLabel></TableCell>
              <TableCell sx={headCellSx} />
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={colCount} align="center" sx={{ py: 4 }}><CircularProgress size={24} /></TableCell></TableRow>
            ) : sortedItems.map((item) => {
              const itemStatus = itemStatusOf(item.status)
              const isMovable = item.status === 'Available'
              const isChecked = selectedIds.includes(item.itemId)
              return (
                <TableRow key={item.itemId} hover selected={isChecked}>
                  {canMove && (
                    <TableCell padding="checkbox">
                      <Tooltip title={isMovable ? 'Chọn để chuyển tủ hàng loạt' : 'Chỉ chuyển được thiết bị đang Sẵn sàng'}>
                        <span>
                          <Checkbox
                            size="small"
                            checked={isChecked}
                            disabled={!isMovable}
                            onChange={() => toggleSelectOne(item.itemId)}
                          />
                        </span>
                      </Tooltip>
                    </TableCell>
                  )}
                  <TableCell sx={{ color: '#1F3A5F', fontWeight: 600 }}>{item.itemCode}</TableCell>
                  <TableCell>{item.componentName}</TableCell>
                  {hasSerial && <TableCell>{item.serialNumber || '—'}</TableCell>}
                  <TableCell>{formatDate(item.warrantyExpiresAt)}</TableCell>
                  <TableCell>{item.condition || '—'}</TableCell>
                  <TableCell>
                    <DotStatus color={itemStatus.color} label={itemStatus.label} />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {canMove && isMovable && (
                      <Button
                        size="small"
                        onClick={() => setDialog({ type: 'move', items: [item] })}
                        sx={{ textTransform: 'none', fontWeight: 600 }}
                      >
                        Chuyển tủ
                      </Button>
                    )}
                    {canManage && (
                      <Button size="small" onClick={() => setDialog({ type: 'edit', item })} sx={{ textTransform: 'none' }}>Sửa</Button>
                    )}
                    {canManage && item.status === 'Lost' && (
                      <Button size="small" onClick={() => restoreLostItem(item)} sx={{ textTransform: 'none' }}>Đưa về kho</Button>
                    )}
                    {canReport && item.status === 'Available' && (
                      <Button size="small" color="warning" onClick={() => setDialog({ type: 'issue', item })} sx={{ textTransform: 'none' }}>
                        Báo hỏng / mất
                      </Button>
                    )}
                    {canManage && item.status === 'Available' && (
                      <Button size="small" color="error" onClick={() => setDialog({ type: 'retire', item })} sx={{ textTransform: 'none' }}>
                        Thanh lý
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
            {!loading && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={colCount} align="center" sx={{ py: 4, color: 'text.secondary' }}>Tủ không có thiết bị quản lý theo từng chiếc.</TableCell>
              </TableRow>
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

      {dialog?.type === 'edit' && <EditItemDialog itemId={dialog.item.itemId} onClose={() => setDialog(null)} onSaved={handleSaved} />}
      {dialog?.type === 'picker' && (
        <BulkMovePickerDialog cabinet={cabinet} cabinets={cabinets} onClose={() => setDialog(null)} onSaved={handleSaved} />
      )}
      {dialog?.type === 'move' && (
        <MoveItemsDialog cabinet={cabinet} items={dialog.items} cabinets={cabinets} onClose={() => setDialog(null)} onSaved={handleSaved} />
      )}
      {dialog?.type === 'issue' && (
        <CreateIssueReportDialog
          initialCode={dialog.item.itemCode}
          onClose={() => setDialog(null)}
          onCreated={() => {
            setReloadKey((key) => key + 1)
            onChanged()
          }}
        />
      )}
      {dialog?.type === 'retire' && <RetireItemDialog item={dialog.item} onClose={() => setDialog(null)} onSaved={handleSaved} />}
    </>
  )
}
