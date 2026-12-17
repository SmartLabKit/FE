import { useEffect, useRef, useState } from 'react'
import { BadgeOutlined as CardIcon, Search as SearchIcon } from '@mui/icons-material'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { formatVietnamDate } from '../../utils/dateFormatting'

function extractRows(result) {
  return Array.isArray(result) ? result : result?.items || []
}

/**
 * Bước 1: tìm đơn đang mượn (MSSV, tên, mã đơn, mã thiết bị hoặc quét thẻ sinh viên),
 * hoặc nhập/chọn thiết bị đang nằm trong tủ (không có đơn mượn).
 */
export default function IssueFindStep({
  mode,
  onModeChange,
  code,
  onCodeChange,
  onSearch,
  onScanCard,
  orders,
  onPickOrder,
  busy,
}) {
  const cardInput = useRef(null)
  const { hasRole } = useAuth()
  const isAdmin = hasRole?.('Admin')
  const fromLoan = mode === 'loan'

  const [rooms, setRooms] = useState([])
  const [selectedRoomId, setSelectedRoomId] = useState('')
  const [cabinets, setCabinets] = useState([])
  const [selectedCabinetId, setSelectedCabinetId] = useState('')
  const [itemSearch, setItemSearch] = useState('')
  const [cabinetItems, setCabinetItems] = useState([])
  const [loadingCabinetItems, setLoadingCabinetItems] = useState(false)

  useEffect(() => {
    if (fromLoan || rooms.length > 0) return undefined
    let active = true
    inventoryService.getLabRooms()
      .then((data) => {
        if (!active) return
        const allRooms = extractRows(data)
        const scoped = isAdmin ? allRooms : allRooms.filter((r) => r.isMine)
        const usable = scoped.length > 0 ? scoped : allRooms
        setRooms(usable)
        if (usable.length > 0) setSelectedRoomId(usable[0].roomId)
      })
      .catch(() => {
        if (active) setRooms([])
      })
    return () => { active = false }
  }, [fromLoan, isAdmin, rooms.length])

  useEffect(() => {
    if (fromLoan || !selectedRoomId) {
      setCabinets([])
      setSelectedCabinetId('')
      return undefined
    }
    let active = true
    inventoryService.getCabinets({ roomId: selectedRoomId })
      .then((data) => {
        if (!active) return
        setCabinets(extractRows(data).filter((cab) => String(cab.trackingType || '').toUpperCase() !== 'CONSUMABLE'))
        setSelectedCabinetId('')
      })
      .catch(() => {
        if (active) setCabinets([])
      })
    return () => { active = false }
  }, [fromLoan, selectedRoomId])

  useEffect(() => {
    if (fromLoan || !selectedRoomId) {
      setCabinetItems([])
      return undefined
    }
    let active = true
    const timer = window.setTimeout(async () => {
      setLoadingCabinetItems(true)
      try {
        const res = await inventoryService.getComponentItems({
          roomId: selectedRoomId,
          cabinetId: selectedCabinetId || undefined,
          status: 'Available',
          search: itemSearch.trim() || undefined,
          page: 1,
          size: 30,
        })
        if (active) setCabinetItems(extractRows(res))
      } catch {
        if (active) setCabinetItems([])
      } finally {
        if (active) setLoadingCabinetItems(false)
      }
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [fromLoan, selectedRoomId, selectedCabinetId, itemSearch])

  return (
    <>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        color="primary"
        value={mode}
        disabled={busy}
        onChange={(_, value) => value && onModeChange(value)}
      >
        <ToggleButton value="loan" sx={{ textTransform: 'none', fontWeight: 700 }}>Từ đơn mượn</ToggleButton>
        <ToggleButton value="cabinet" sx={{ textTransform: 'none', fontWeight: 700 }}>Thiết bị trong tủ</ToggleButton>
      </ToggleButtonGroup>

      <Box
        component="form"
        onSubmit={(event) => {
          event.preventDefault()
          onSearch(code)
        }}
        sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}
      >
        <TextField
          key={mode}
          label={fromLoan ? 'MSSV, tên, mã đơn hoặc mã thiết bị' : 'Mã thiết bị hoặc số sê-ri (nếu biết)'}
          placeholder="Nhập hoặc quét mã rồi Enter"
          value={code}
          onChange={(event) => onCodeChange(event.target.value)}
          autoFocus
          fullWidth
        />
        <Button
          type="submit"
          variant="outlined"
          disabled={!code.trim() || busy}
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <SearchIcon />}
          sx={{ textTransform: 'none', fontWeight: 700, height: 56, flexShrink: 0 }}
        >
          Tìm
        </Button>
      </Box>

      {fromLoan && (
        <Box>
          <Button
            variant="text"
            startIcon={<CardIcon />}
            disabled={busy}
            onClick={() => cardInput.current?.click()}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Quét thẻ sinh viên
          </Button>
          <input
            ref={cardInput}
            hidden
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onScanCard(file)
            }}
          />
        </Box>
      )}

      {fromLoan && orders.length > 0 && (
        <Paper variant="outlined" sx={{ borderColor: 'divider' }}>
          <Typography variant="body2" sx={{ fontWeight: 700, px: 2, pt: 1.5 }}>Chọn đơn đang mượn</Typography>
          <List dense>
            {orders.map((order) => (
              <ListItemButton key={order.borrowRequestId} disabled={busy} onClick={() => onPickOrder(order.borrowRequestId)}>
                <ListItemText
                  primary={`${order.requestCode} · ${order.requesterName}`}
                  secondary={[order.classCode, order.projectTitle, `hạn trả ${formatVietnamDate(order.dueDate)}`]
                    .filter(Boolean)
                    .join(' · ')}
                />
                {order.isOverdue && <Chip size="small" color="error" label="Quá hạn" />}
              </ListItemButton>
            ))}
          </List>
        </Paper>
      )}

      {!fromLoan && (
        <Paper variant="outlined" sx={{ p: 1.5, borderColor: 'divider' }}>
          <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
            Hoặc chọn nhanh thiết bị trong tủ (khi không nhớ mã / sê-ri)
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 1 }}>
            <TextField
              select
              size="small"
              label="Phòng lab"
              value={selectedRoomId}
              disabled={rooms.length <= 1 || busy}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              sx={{ minWidth: 130 }}
            >
              {rooms.map((room) => (
                <MenuItem key={room.roomId} value={room.roomId}>{room.roomCode}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Tủ lưu trữ"
              value={selectedCabinetId}
              disabled={!selectedRoomId || busy}
              onChange={(e) => setSelectedCabinetId(e.target.value)}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="">Tất cả tủ</MenuItem>
              {cabinets.map((cab) => (
                <MenuItem key={cab.cabinetId} value={cab.cabinetId}>{cab.cabinetCode}</MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              label="Tên linh kiện / mã"
              placeholder="VD: ESP32, đồng hồ..."
              value={itemSearch}
              disabled={!selectedRoomId || busy}
              onChange={(e) => setItemSearch(e.target.value)}
              fullWidth
            />
          </Stack>
          {loadingCabinetItems ? (
            <Box sx={{ py: 2, display: 'flex', justifyContent: 'center' }}><CircularProgress size={22} /></Box>
          ) : cabinetItems.length === 0 ? (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', py: 1, textAlign: 'center' }}>
              Không có thiết bị khả dụng nào khớp bộ lọc trong tủ.
            </Typography>
          ) : (
            <List dense sx={{ maxHeight: 200, overflowY: 'auto', borderTop: '1px solid', borderColor: 'divider' }}>
              {cabinetItems.map((it) => (
                <ListItemButton key={it.itemId} disabled={busy} onClick={() => onSearch(it.itemCode)}>
                  <ListItemText
                    primary={`${it.componentName || 'Thiết bị'} · ${it.itemCode}`}
                  />
                </ListItemButton>
              ))}
            </List>
          )}
        </Paper>
      )}

      <Typography variant="body2" color="text.secondary">
        {fromLoan
          ? 'Chỉ tìm trong các đơn đang mượn ở lab bạn phụ trách.'
          : 'Dùng cho thiết bị phát hiện hỏng hoặc mất trong tủ, không gắn với đơn mượn nào.'}
      </Typography>
    </>
  )
}
