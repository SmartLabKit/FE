import { useEffect, useMemo, useState, useCallback } from 'react'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import {
  Alert,
  Box,
  Button,
  Checkbox,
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
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { ErrorOutlineOutlined as GuideIcon, SwapHoriz as MoveIcon } from '@mui/icons-material'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import { cabinetAccepts, cabinetLabel, formatDateTime, rowsOf } from './inventoryLabels'

const headCellSx = { fontWeight: 700, color: '#334155' }
const SELECT_MENU_PROPS = {
  disableScrollLock: true,
  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
  transformOrigin: { vertical: 'top', horizontal: 'left' },
  PaperProps: { sx: { mt: 0.5, maxHeight: 280 } },
}

const consumableTargets = (cabinets, fromCabinetId) =>
  cabinets.filter(
    (cabinet) => cabinet.cabinetId !== fromCabinetId && cabinet.status !== 'Inactive' && cabinetAccepts(cabinet, 'CONSUMABLE'),
  )

function MoveBatchDialog({ cabinet, stocks, cabinets, title, description, onClose, onDone }) {
  const [toCabinetId, setToCabinetId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const [saving, setSaving] = useState(false)

  const targets = consumableTargets(cabinets, cabinet.cabinetId)
  const lines = stocks.filter((stock) => stock.quantity > 0)

  const save = async () => {
    setSaving(true)
    setError('')
    setProgress(0)
    const failed = []
    for (const stock of lines) {
      try {
        await inventoryService.moveConsumableStock({
          componentId: stock.componentId,
          fromCabinetId: stock.cabinetId,
          toCabinetId,
          quantity: stock.quantity,
          reason: reason.trim() || null,
        })
      } catch (moveError) {
        failed.push(`${stock.componentName}: ${extractErrorMessage(moveError, 'không chuyển được')}`)
      }
      setProgress((count) => count + 1)
    }
    setSaving(false)
    const target = targets.find((item) => item.cabinetId === toCabinetId)
    const moved = lines.length - failed.length
    if (failed.length === 0) {
      onDone(`Đã chuyển ${moved} loại vật tư sang tủ ${target?.cabinetCode || 'mới'}.`, 'success')
      return
    }
    setError(`Đã chuyển ${moved}/${lines.length} vật tư. Chưa chuyển được:\n${failed.join('\n')}`)
  }

  return (
    <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{title}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="warning" sx={{ mb: 2, whiteSpace: 'pre-line' }}>{error}</Alert>}
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
          {targets.length === 0 && (
            <Alert severity="info">Lab này chưa có tủ Tiêu hao nào khác để chuyển sang.</Alert>
          )}
          <TextField
            select
            label="Chuyển đến tủ"
            value={toCabinetId}
            onChange={(event) => setToCabinetId(event.target.value)}
            helperText="Chỉ hiện tủ Tiêu hao đang hoạt động trong cùng lab"
            disabled={targets.length === 0 || saving}
            slotProps={{ select: { MenuProps: SELECT_MENU_PROPS } }}
            required
            fullWidth
          >
            {targets.map((item) => (
              <MenuItem key={item.cabinetId} value={item.cabinetId}>{cabinetLabel(item)}</MenuItem>
            ))}
          </TextField>
          <TextField label="Lý do (không bắt buộc)" value={reason} onChange={(event) => setReason(event.target.value)} disabled={saving} fullWidth />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => (error ? onDone(null) : onClose())} disabled={saving}>Đóng</Button>
        <Button variant="contained" onClick={save} disabled={saving || !toCabinetId || lines.length === 0 || Boolean(error)} sx={{ bgcolor: '#1F3A5F' }}>
          {saving ? `Đang chuyển ${progress}/${lines.length}...` : `Chuyển ${lines.length} loại`}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function MoveStockDialog({ stock, cabinets, onClose, onSaved }) {
  const [toCabinetId, setToCabinetId] = useState('')
  const [quantity, setQuantity] = useState(String(stock.quantity))
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const targets = consumableTargets(cabinets, stock.cabinetId)
  const amount = Number(quantity)
  const validAmount = Number.isInteger(amount) && amount >= 1 && amount <= stock.quantity

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await inventoryService.moveConsumableStock({
        componentId: stock.componentId,
        fromCabinetId: stock.cabinetId,
        toCabinetId,
        quantity: amount,
        reason: reason.trim() || null,
      })
      const target = targets.find((cabinet) => cabinet.cabinetId === toCabinetId)
      onSaved(`Đã chuyển ${amount} ${stock.componentName} sang tủ ${target?.cabinetCode || 'mới'}.`)
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể chuyển vật tư.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>Chuyển tủ · {stock.componentName}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2} sx={{ pt: 1 }}>
          {targets.length === 0 && (
            <Alert severity="info">Lab này chưa có tủ Tiêu hao nào khác để chuyển sang.</Alert>
          )}
          <TextField
            select
            label="Chuyển đến tủ"
            value={toCabinetId}
            onChange={(event) => setToCabinetId(event.target.value)}
            helperText="Chỉ hiện tủ Tiêu hao đang hoạt động trong cùng lab"
            disabled={targets.length === 0}
            slotProps={{ select: { MenuProps: SELECT_MENU_PROPS } }}
            required
            fullWidth
          >
            {targets.map((cabinet) => (
              <MenuItem key={cabinet.cabinetId} value={cabinet.cabinetId}>{cabinetLabel(cabinet)}</MenuItem>
            ))}
          </TextField>
          <TextField
            type="number"
            label="Số lượng chuyển"
            value={quantity}
            onKeyDown={(e) => {
              if (['-', '+', 'e', 'E', '.', ','].includes(e.key)) e.preventDefault()
            }}
            onChange={(event) => setQuantity(event.target.value)}
            error={quantity !== '' && !validAmount}
            helperText={`Trong tủ đang có ${stock.quantity} ${stock.unit || ''}`.trim()}
            slotProps={{ htmlInput: { min: 1, max: stock.quantity, step: 1 } }}
            required
            fullWidth
          />
          <TextField label="Lý do (không bắt buộc)" value={reason} onChange={(event) => setReason(event.target.value)} fullWidth />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Đóng</Button>
        <Button variant="contained" onClick={save} disabled={saving || !toCabinetId || !validAmount} sx={{ bgcolor: '#1F3A5F' }}>
          {saving ? 'Đang chuyển...' : 'Chuyển tủ'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

/**
 * Tab "Vật tư tiêu hao" của trang Chi tiết tủ: tồn vật tư tiêu hao trong tủ. Lệch số thì kiểm kê tủ.
 * - canMove (staff của lab chứa tủ, hoặc Admin): chuyển vật tư sang tủ Tiêu hao khác trong cùng lab.
 */
export default function CabinetConsumablesTab({ cabinet, cabinets, canMove, onChanged, showToast }) {
  const [stocks, setStocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  // Dữ liệu đổi ở nơi khác thì tự tải lại
  const bumpReload = useCallback(() => setReloadKey((key) => key + 1), [])
  useEntityChanged(bumpReload)
  const [moving, setMoving] = useState(null)
  const [batchModal, setBatchModal] = useState(null) // 'selected' | 'all' | null
  const [selectedIds, setSelectedIds] = useState([])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const data = await inventoryService.getConsumableStocks({ cabinetId: cabinet.cabinetId, page: 1, size: 100 })
        if (active) {
          setStocks(rowsOf(data))
          setSelectedIds([])
        }
      } catch (loadError) {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải tồn vật tư tiêu hao.'))
      } finally {
        if (active) setLoading(false)
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [cabinet.cabinetId, reloadKey])

  const handleMoved = (message, severity = 'success') => {
    setMoving(null)
    setBatchModal(null)
    setSelectedIds([])
    if (message) showToast(message, severity)
    setReloadKey((key) => key + 1)
    onChanged()
  }

  const movableStocks = useMemo(() => stocks.filter((stock) => stock.quantity > 0), [stocks])
  const selectedStocks = useMemo(
    () => movableStocks.filter((stock) => selectedIds.includes(stock.componentId)),
    [movableStocks, selectedIds],
  )
  const hasStock = movableStocks.length > 0
  const allSelected = hasStock && selectedStocks.length === movableStocks.length
  const someSelected = selectedStocks.length > 0 && selectedStocks.length < movableStocks.length
  const toggleAll = () => setSelectedIds(allSelected ? [] : movableStocks.map((s) => s.componentId))
  const toggleOne = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  const colCount = canMove ? 6 : 5

  return (
    <>
      {error && <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>}
      {!loading && (
        <Box
          sx={{
            px: 2,
            py: 1.5,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1.5,
            borderBottom: '1px solid #eef0f6',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.3 }}>
              Hàng trong tủ ({stocks.length} loại vật tư tiêu hao)
            </Typography>
            {canMove && (
              <Tooltip
                arrow
                placement="right"
                title={
                  <Box sx={{ fontSize: 12.5, lineHeight: 1.55, py: 0.25 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 12.5, mb: 0.5 }}>Hướng dẫn chuyển tủ</Typography>
                    <div>• <b>Chuyển lẻ:</b> bấm <i>Chuyển tủ</i> ở cuối dòng để nhập số lượng cần chuyển.</div>
                    <div>• <b>Chuyển hàng loạt:</b> tích ô vuông nhiều dòng rồi bấm <i>Chuyển tủ</i>, hoặc bấm <i>Chuyển hết sang tủ khác</i>.</div>
                    <div>• <b>Lưu ý:</b> chỉ chuyển giữa các tủ Tiêu hao đang hoạt động trong cùng phòng lab.</div>
                  </Box>
                }
              >
                <IconButton size="small" aria-label="Hướng dẫn chuyển tủ" sx={{ color: 'warning.main', p: 0.4 }}>
                  <GuideIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
          {canMove && hasStock && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {selectedStocks.length > 0 ? (
                <>
                  <Button size="small" onClick={() => setSelectedIds([])} sx={{ textTransform: 'none' }}>
                    Bỏ chọn
                  </Button>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<MoveIcon fontSize="small" />}
                    onClick={() => setBatchModal('selected')}
                    sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700 }}
                  >
                    Chuyển tủ ({selectedStocks.length} loại)
                  </Button>
                </>
              ) : (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<MoveIcon fontSize="small" />}
                  onClick={() => setBatchModal('all')}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  Chuyển hết sang tủ khác
                </Button>
              )}
            </Box>
          )}
        </Box>
      )}
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: '#faf9ff' }}>
              {canMove && (
                <TableCell padding="checkbox" sx={headCellSx}>
                  <Tooltip title="Chọn tất cả vật tư còn tồn">
                    <span>
                      <Checkbox
                        size="small"
                        checked={allSelected}
                        indeterminate={someSelected}
                        disabled={!hasStock}
                        onChange={toggleAll}
                      />
                    </span>
                  </Tooltip>
                </TableCell>
              )}
              {['Linh kiện', 'Mã', 'Số lượng', 'Cập nhật lúc', ''].map((head) => (
                <TableCell key={head} sx={headCellSx}>{head}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={colCount} align="center" sx={{ py: 4 }}><CircularProgress size={24} /></TableCell></TableRow>
            ) : stocks.map((stock) => {
              const canPick = stock.quantity > 0
              const checked = selectedIds.includes(stock.componentId)
              return (
                <TableRow key={stock.componentId} hover selected={checked}>
                  {canMove && (
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={checked}
                        disabled={!canPick}
                        onChange={() => toggleOne(stock.componentId)}
                      />
                    </TableCell>
                  )}
                  <TableCell sx={{ fontWeight: 600 }}>{stock.componentName}</TableCell>
                  <TableCell sx={{ color: '#1F3A5F', fontWeight: 600 }}>{stock.componentCode}</TableCell>
                  <TableCell><Typography component="span" sx={{ fontWeight: 800 }}>{stock.quantity}</Typography></TableCell>
                  <TableCell>{formatDateTime(stock.updatedAt)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {canMove && canPick && (
                      <Button size="small" onClick={() => setMoving(stock)} sx={{ textTransform: 'none', fontWeight: 600 }}>Chuyển tủ</Button>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
            {!loading && stocks.length === 0 && (
              <TableRow>
                <TableCell colSpan={colCount} align="center" sx={{ py: 4, color: 'text.secondary' }}>Tủ không có vật tư tiêu hao.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {batchModal === 'all' && (
        <MoveBatchDialog
          cabinet={cabinet}
          stocks={movableStocks}
          cabinets={cabinets}
          title={`Chuyển hết sang tủ khác · ${cabinet.cabinetCode}`}
          description={`Chuyển toàn bộ ${movableStocks.length} loại vật tư đang có trong tủ ${cabinet.cabinetCode} sang tủ mới.`}
          onClose={() => setBatchModal(null)}
          onDone={handleMoved}
        />
      )}
      {batchModal === 'selected' && (
        <MoveBatchDialog
          cabinet={cabinet}
          stocks={selectedStocks}
          cabinets={cabinets}
          title={`Chuyển tủ · ${selectedStocks.length} loại vật tư`}
          description={`Chuyển toàn bộ số lượng của ${selectedStocks.length} loại vật tư đã chọn từ tủ ${cabinet.cabinetCode} sang tủ mới.`}
          onClose={() => setBatchModal(null)}
          onDone={handleMoved}
        />
      )}
      {moving && <MoveStockDialog stock={moving} cabinets={cabinets} onClose={() => setMoving(null)} onSaved={handleMoved} />}
    </>
  )
}
