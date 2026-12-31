import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControl, IconButton, InputAdornment, MenuItem, Paper, Select, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel, TextField, Tooltip, Typography,
} from '@mui/material'
import { useTableSort } from '../../hooks/useTableSort'
import { Add as AddIcon, Edit as EditIcon, Inventory2 as ComponentsIcon, PersonAdd as PersonAddIcon, Search as SearchIcon } from '@mui/icons-material'
import { useSearchParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import DotStatus from '../../components/common/DotStatus'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import StableColumnTable from '../../components/common/StableColumnTable'
import useStableTableColumns from '../../hooks/useStableTableColumns'
import { useAuth } from '../../context/AuthContext'
import { extractErrorMessage } from '../../services/api'
import { inventoryService } from '../../services/inventoryService'
import { userService } from '../../services/userService'
import { isLabRoomActive } from '../../utils/labLabel'
import LabComponentsDialog from './LabComponentsDialog'

const getRoomId = (room) => room?.roomId || room?.labRoomId || room?.id || room?.RoomId || room?.LabRoomId || ''
const getRoomName = (room) => room?.roomName || room?.labRoomName || room?.name || room?.RoomName || ''
const getRoomCode = (room) => room?.roomCode || room?.labRoomCode || room?.code || ''
const getStaffId = (staff) => staff?.userId || staff?.staffUserId || staff?.user?.userId || staff?.user?.id || staff?.id || ''
const getStaffName = (staff) => staff?.fullName || staff?.user?.fullName || staff?.name || staff?.username || 'Nhân viên Lab'
const getStaffUsername = (staff) => staff?.username || staff?.user?.username || staff?.email || staff?.user?.email || ''
const getList = (value, keys = []) => {
  if (Array.isArray(value)) return value
  for (const key of keys) {
    if (Array.isArray(value?.[key])) return value[key]
  }
  return []
}
const getAllActiveLabStaff = async () => {
  const pageSize = 100
  const firstPage = await userService.getUsers({ role: 'LabStaff', isActive: true, page: 1, size: pageSize })
  const firstUsers = getList(firstPage, ['items', 'users'])
  const totalCount = Number(firstPage?.totalCount ?? firstPage?.totalItems ?? firstUsers.length)
  const pageCount = Number(
    firstPage?.totalPages ??
    firstPage?.pageCount ??
    Math.ceil(totalCount / (Number(firstPage?.pageSize ?? firstPage?.size ?? firstUsers.length) || pageSize))
  )
  if (pageCount <= 1) return firstUsers

  const remaining = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) =>
      userService.getUsers({ role: 'LabStaff', isActive: true, page: index + 2, size: pageSize })
        .then((page) => getList(page, ['items', 'users']))
    )
  )
  return firstUsers.concat(...remaining)
}
export default function LabRoomManagement() {
  const { hasRole, hasPermission } = useAuth()
  const canManageRooms = hasRole('Admin') || hasPermission('COMPONENT_MANAGE') || hasPermission('USER_MANAGE')
  const canEditRooms = hasRole('Admin') || hasPermission('COMPONENT_MANAGE')
  const canManageStaff = hasRole('Admin') || hasPermission('USER_MANAGE')
  const [params, setParams] = useSearchParams()
  const roomFilter = params.get('roomId')

  const [rooms, setRooms] = useState([])
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'active' | 'inactive' | 'unassigned'
  const { tableProps, capture } = useStableTableColumns()
  const [roomSearch, setRoomSearch] = useState('')
  const hasAssignedStaff = (room) => {
    const list = Array.isArray(room.assignedStaff) ? room.assignedStaff : (Array.isArray(room.staff) ? room.staff : [])
    return list.length > 0 || Number(room.staffCount || 0) > 0
  }
  const statRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase()
    let list = roomFilter ? rooms.filter((room) => String(getRoomId(room)) === roomFilter) : rooms
    if (q) {
      list = list.filter((room) => {
        const staffList = Array.isArray(room.assignedStaff) ? room.assignedStaff : (Array.isArray(room.staff) ? room.staff : [])
        const staffText = staffList.map((s) => `${getStaffUsername(s)} ${getStaffName(s)}`).join(' ')
        return `${getRoomCode(room)} ${getRoomName(room)} ${staffText}`.toLowerCase().includes(q)
      })
    }
    return list
  }, [rooms, roomFilter, roomSearch])
  const visibleRooms = useMemo(() => {
    if (statusFilter === 'active') return statRooms.filter(isLabRoomActive)
    if (statusFilter === 'inactive') return statRooms.filter((r) => !isLabRoomActive(r))
    if (statusFilter === 'unassigned') return statRooms.filter((r) => !hasAssignedStaff(r))
    return statRooms
  }, [statRooms, statusFilter])
  const roomSortAccessors = useMemo(() => ({
    code: (r) => getRoomCode(r),
    name: (r) => getRoomName(r),
    cabinets: { get: (r) => r.cabinetCount ?? r.activeCabinetCount ?? r.cabinetsCount ?? 0, type: 'number' },
    components: { get: (r) => r.componentCount ?? 0, type: 'number' },
    status: (r) => (isLabRoomActive(r) ? '1' : '0'),
  }), [])
  const { sortedRows: sortedRooms, getSortProps: getRoomSortProps } = useTableSort(visibleRooms, roomSortAccessors)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [roomDialogOpen, setRoomDialogOpen] = useState(false)
  const [editingRoom, setEditingRoom] = useState(null)
  const [roomName, setRoomName] = useState('')
  const [roomActive, setRoomActive] = useState(true)
  const [savingRoom, setSavingRoom] = useState(false)

  const [componentsRoom, setComponentsRoom] = useState(null)
  const [assignmentDialogOpen, setAssignmentDialogOpen] = useState(false)
  const [assignmentRoom, setAssignmentRoom] = useState(null)
  const [confirmRequest, setConfirmRequest] = useState(null)
  const [assignedStaff, setAssignedStaff] = useState([])
  const [staffOptions, setStaffOptions] = useState([])
  const [staffAssignedElsewhere, setStaffAssignedElsewhere] = useState({})
  const [selectedStaffId, setSelectedStaffId] = useState('')
  const [assignmentLoading, setAssignmentLoading] = useState(false)
  const [savingAssignment, setSavingAssignment] = useState(false)
  const [assignmentError, setAssignmentError] = useState('')

  const loadRooms = useCallback(async (isSubscribed = () => true) => {
    setError('')
    try {
      const data = await inventoryService.getLabRooms()
      const roomItems = getList(data, ['items', 'labRooms'])
      const roomsWithStaffCounts = canManageStaff
        ? await Promise.all(roomItems.map(async (room) => {
            const staff = await inventoryService.getLabStaff(getRoomId(room))
            return {
              ...room,
              assignedStaff: Array.isArray(staff) ? staff : [],
            }
          }))
        : roomItems
      if (isSubscribed()) setRooms(roomsWithStaffCounts)
    } catch (loadError) {
      if (isSubscribed()) {
        setError(extractErrorMessage(loadError, 'Không thể tải danh sách phòng lab.'))
      }
    } finally {
      if (isSubscribed()) setLoading(false)
    }
  }, [canManageStaff])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => loadRooms(() => active))
    return () => {
      active = false
    }
  }, [loadRooms])

  const loadAssignmentData = useCallback(async (room, isSubscribed = () => true) => {
    setAssignmentLoading(true)
    setAssignmentError('')
    try {
      const currentRoomId = getRoomId(room)
      const [roomStaffLists, usersResult] = await Promise.all([
        Promise.all(rooms.map(async (listedRoom) => ({
          room: listedRoom,
          staff: await inventoryService.getLabStaff(getRoomId(listedRoom)),
        }))),
        getAllActiveLabStaff(),
      ])
      if (!isSubscribed()) return

      const currentRoomStaff = roomStaffLists.find(
        ({ room: listedRoom }) => String(getRoomId(listedRoom)) === String(currentRoomId)
      )?.staff || []
      const alreadyAssigned = {}
      roomStaffLists.forEach(({ room: listedRoom, staff }) => {
        if (String(getRoomId(listedRoom)) === String(currentRoomId)) return
        staff.forEach((member) => {
          const staffId = getStaffId(member)
          if (staffId) alreadyAssigned[String(staffId)] = getRoomName(listedRoom) || getRoomCode(listedRoom)
        })
      })

      setAssignedStaff(currentRoomStaff)
      setStaffOptions(usersResult)
      setStaffAssignedElsewhere(alreadyAssigned)
    } catch (loadError) {
      if (isSubscribed()) {
        setAssignmentError(extractErrorMessage(loadError, 'Không thể tải danh sách phân công nhân viên.'))
        setAssignedStaff([])
        setStaffOptions([])
        setStaffAssignedElsewhere({})
      }
    } finally {
      if (isSubscribed()) setAssignmentLoading(false)
    }
  }, [rooms])

  const openCreateRoom = () => {
    setEditingRoom(null)
    setRoomName('')
    setRoomActive(true)
    setError('')
    setRoomDialogOpen(true)
  }

  const openEditRoom = (room) => {
    setEditingRoom(room)
    setRoomName(getRoomName(room))
    setRoomActive(isLabRoomActive(room))
    setError('')
    setRoomDialogOpen(true)
  }

  const handleSaveRoom = async (event) => {
    event.preventDefault()
    const trimmedName = roomName.trim()
    if (!trimmedName) {
      setError('Vui lòng nhập tên phòng lab.')
      return
    }
    if (trimmedName.length > 100) {
      setError('Tên phòng lab không được vượt quá 100 ký tự.')
      return
    }

    setSavingRoom(true)
    setError('')
    try {
      if (editingRoom) {
        await inventoryService.updateLabRoom(getRoomId(editingRoom), {
          roomName: trimmedName,
          status: roomActive ? 'Active' : 'Inactive',
          isActive: roomActive,
        })
      } else {
        await inventoryService.createLabRoom({ roomName: trimmedName })
      }
      setRoomDialogOpen(false)
      setNotice(editingRoom ? 'Đã cập nhật thông tin.' : 'Tạo phòng thành công.')
      await loadRooms()
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể lưu thông tin phòng.'))
    } finally {
      setSavingRoom(false)
    }
  }

  const openAssignmentDialog = async (room) => {
    setAssignmentRoom(room)
    setSelectedStaffId('')
    setAssignmentError('')
    setAssignmentDialogOpen(true)
    await loadAssignmentData(room)
  }

  const handleAddStaff = async (event) => {
    event.preventDefault()
    if (!assignmentRoom || !selectedStaffId) return

    setSavingAssignment(true)
    setAssignmentError('')
    try {
      const currentRoomId = getRoomId(assignmentRoom)
      const assignments = await Promise.all(
        rooms.map(async (room) => ({
          room,
          staff: await inventoryService.getLabStaff(getRoomId(room)),
        }))
      )
      const conflictingRoom = assignments.find(({ staff }) =>
        staff.some((member) => String(getStaffId(member)) === String(selectedStaffId))
      )?.room
      if (conflictingRoom) {
        const staffName = staffOptions.find((staff) => String(getStaffId(staff)) === String(selectedStaffId))
        const alreadyInThisRoom = String(getRoomId(conflictingRoom)) === String(currentRoomId)
        const conflictMessage = alreadyInThisRoom
          ? `${getStaffName(staffName)} đã được phân công cho phòng này.`
          : `${getStaffName(staffName)} đã được phân công cho phòng ${getRoomName(conflictingRoom) || getRoomCode(conflictingRoom)}. Mỗi LabStaff chỉ được phụ trách một phòng lab.`
        if (!alreadyInThisRoom) {
          setStaffAssignedElsewhere((previous) => ({
            ...previous,
            [String(selectedStaffId)]: getRoomName(conflictingRoom) || getRoomCode(conflictingRoom),
          }))
        }
        setSelectedStaffId('')
        setAssignmentError(conflictMessage)
        return
      }

      await inventoryService.assignLabStaff(currentRoomId, { userId: selectedStaffId })
      setSelectedStaffId('')
      setNotice(`Đã phân công nhân viên cho phòng ${getRoomName(assignmentRoom)}.`)
      await Promise.all([loadAssignmentData(assignmentRoom), loadRooms()])
    } catch (saveError) {
      setAssignmentError(extractErrorMessage(saveError, 'Không thể phân công nhân viên.'))
    } finally {
      setSavingAssignment(false)
    }
  }

  const confirmRemoveStaff = (staff) =>
    setConfirmRequest({
      title: 'Gỡ nhân viên khỏi lab?',
      message: `${getStaffName(staff)} sẽ không còn giao, nhận trả, ghi nhận sự cố và kiểm kê ở lab này.`,
      confirmText: 'Gỡ',
      onConfirm: () => handleRemoveStaff(staff),
    })

  const handleRemoveStaff = async (staff) => {
    if (!assignmentRoom) return
    const staffId = getStaffId(staff)
    setAssignmentError('')
    setSavingAssignment(true)
    try {
      await inventoryService.removeLabStaff(getRoomId(assignmentRoom), staffId)
      setNotice(`Đã gỡ ${getStaffName(staff)} khỏi phòng lab.`)
      await Promise.all([loadAssignmentData(assignmentRoom), loadRooms()])
    } catch (removeError) {
      setAssignmentError(extractErrorMessage(removeError, 'Không thể gỡ nhân viên khỏi phòng lab.'))
    } finally {
      setSavingAssignment(false)
    }
  }

  if (!canManageRooms) {
    return (
      <PortalLayout headerTitle="Quản lý phòng lab">
        <Alert severity="error">Bạn không có quyền quản lý phòng lab.</Alert>
      </PortalLayout>
    )
  }

  return (
    <PortalLayout
      headerTitle="Quản lý phòng lab"
      headerSubtitle="Quản lý thông tin phòng và phân công nhân viên phụ trách"
    >
      <>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
        {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

        <SummaryStatCards
          size="medium"
          items={[
            {
              label: 'Tổng phòng lab',
              value: statRooms.length.toLocaleString('vi-VN'),
              active: statusFilter === 'all',
              onClick: () => { if (!loading) capture(); setStatusFilter('all') },
            },
            {
              label: 'Đang hoạt động',
              value: statRooms.filter(isLabRoomActive).length.toLocaleString('vi-VN'),
              color: '#1F5E40',
              active: statusFilter === 'active',
              onClick: () => { if (!loading) capture(); setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active')) },
            },
            {
              label: 'Tổng số tủ',
              value: visibleRooms
                .reduce((sum, r) => sum + Number(r.cabinetCount ?? r.activeCabinetCount ?? r.cabinetsCount ?? 0), 0)
                .toLocaleString('vi-VN'),
              color: '#245B8E',
            },
            {
              label: 'Loại linh kiện theo lab',
              value: visibleRooms.reduce((sum, r) => sum + Number(r.componentCount ?? 0), 0).toLocaleString('vi-VN'),
            },
          ]}
        />

        <Paper variant="outlined" sx={{ borderColor: 'divider', overflow: 'hidden' }}>
          <Box sx={{ p: 2, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography sx={{ fontWeight: 800, color: 'text.primary', fontSize: 16 }}>Danh sách phòng lab</Typography>
              {roomFilter && (
                <Button
                  size="small"
                  onClick={() => {
                    const next = new URLSearchParams(params)
                    next.delete('roomId')
                    setParams(next, { replace: true })
                  }}
                >
                  Xem tất cả
                </Button>
              )}
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
              <FormControl size="small" sx={{ minWidth: 165, bgcolor: 'background.paper' }}>
                <Select
                  value={statusFilter}
                  displayEmpty
                  onChange={(e) => { if (!loading) capture(); setStatusFilter(e.target.value) }}
                  MenuProps={{
                    disableScrollLock: true,
                    anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
                    transformOrigin: { vertical: 'top', horizontal: 'left' },
                    PaperProps: { sx: { mt: 0.5, maxHeight: 280 } },
                  }}
                  sx={{
                    borderRadius: 2,
                    fontSize: 12.5,
                    height: 36,
                    fontWeight: statusFilter === 'all' ? 500 : 600,
                  }}
                >
                  <MenuItem value="all" sx={{ fontSize: 13, fontWeight: 600 }}>Tất cả trạng thái</MenuItem>
                  <MenuItem value="active" sx={{ fontSize: 13 }}>Hoạt động</MenuItem>
                  <MenuItem value="inactive" sx={{ fontSize: 13 }}>Ngừng hoạt động</MenuItem>
                  <MenuItem value="unassigned" sx={{ fontSize: 13 }}>Chưa phân công</MenuItem>
                </Select>
              </FormControl>

              <TextField
                size="small"
                placeholder="Tìm mã phòng, tên lab, nhân viên..."
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                sx={{
                  width: { xs: '100%', sm: 235 },
                  bgcolor: 'background.paper',
                  '& .MuiOutlinedInput-root': { borderRadius: 2, fontSize: 12.5, height: 36 },
                }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ color: 'text.secondary', fontSize: 17 }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />

              {canEditRooms && (
                <Button
                  startIcon={<AddIcon />}
                  variant="contained"
                  onClick={openCreateRoom}
                  sx={(theme) => ({
                    textTransform: 'none',
                    fontWeight: theme.palette.mode === 'dark' ? 600 : 700,
                    bgcolor: theme.palette.mode === 'dark' ? '#2563EB' : '#1F3A5F',
                    whiteSpace: 'nowrap',
                    height: 36,
                    borderRadius: theme.palette.mode === 'dark' ? '8px' : 2,
                    ...(theme.palette.mode === 'dark' && {
                      color: '#FFFFFF',
                      border: 'none',
                      boxShadow: 'none',
                      '&:hover': { bgcolor: '#1D4ED8', boxShadow: 'none' },
                      '&:active': { bgcolor: '#1E40AF' },
                      '&.Mui-disabled': {
                        bgcolor: 'rgba(255,255,255,0.08)',
                        color: 'rgba(255,255,255,0.38)',
                      },
                    }),
                  })}
                >
                  Tạo phòng
                </Button>
              )}
            </Box>
          </Box>

          <TableContainer>
            <StableColumnTable {...tableProps} size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getRoomSortProps('code')}>Mã phòng</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getRoomSortProps('name')}>Tên phòng</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getRoomSortProps('cabinets', 'desc')}>Số tủ</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getRoomSortProps('components', 'desc')}>Linh kiện</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>Nhân viên phụ trách</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getRoomSortProps('status')}>Trạng thái</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>Thao tác</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading && (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                      <CircularProgress size={24} sx={{ mr: 1, verticalAlign: 'middle' }} />
                      <Typography variant="body2" component="span" color="text.secondary">Đang tải danh sách phòng lab...</Typography>
                    </TableCell>
                  </TableRow>
                )}
                {!loading && sortedRooms.map((room) => {
                  const active = isLabRoomActive(room)
                  const assignedStaffList = Array.isArray(room.assignedStaff)
                    ? room.assignedStaff
                    : (Array.isArray(room.staff) ? room.staff : [])
                  const staffLabels = assignedStaffList
                    .map((staff) => getStaffUsername(staff) || getStaffName(staff))
                    .filter(Boolean)
                  return (
                    <TableRow key={getRoomId(room)} hover>
                      <TableCell sx={{ fontWeight: 600, color: '#1F3A5F', whiteSpace: 'nowrap' }}>{getRoomCode(room) || '—'}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{getRoomName(room) || '—'}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{room.cabinetCount ?? room.activeCabinetCount ?? room.cabinetsCount ?? 0}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{room.componentCount ?? 0}</TableCell>
                      <TableCell>
                        {staffLabels.length > 0 && staffLabels.join(', ')}
                        {staffLabels.length === 0 && !canManageStaff && (room.staffCount ?? 0) > 0 && `${room.staffCount} nhân viên`}
                        {staffLabels.length === 0 && (canManageStaff || !(room.staffCount > 0)) && (
                          <Chip
                            size="small"
                            label="Chưa phân công"
                            onClick={canManageStaff ? () => openAssignmentDialog(room) : undefined}
                            sx={{
                              fontWeight: 700,
                              fontSize: 12,
                              bgcolor: '#fef3c7',
                              color: '#92400e',
                              border: '1px solid #fde68a',
                              cursor: canManageStaff ? 'pointer' : 'default',
                              '&:hover': canManageStaff ? { bgcolor: '#fde68a' } : undefined,
                            }}
                          />
                        )}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <DotStatus
                          color={active ? 'success' : 'default'}
                          label={active ? 'Hoạt động' : 'Ngừng'}
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap' }}>
                          {canEditRooms && (
                            <Tooltip title="Sửa phòng lab" arrow>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => openEditRoom(room)}
                                aria-label="Sửa"
                                sx={(theme) => ({
                                  ...(theme.palette.mode === 'dark' && {
                                    color: '#A1A1AA',
                                    bgcolor: 'transparent',
                                    '&:hover': { color: '#FAFAFA', bgcolor: 'rgba(255,255,255,0.08)' },
                                  }),
                                })}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="Xem linh kiện trong lab" arrow>
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => setComponentsRoom({ roomId: getRoomId(room), roomCode: getRoomCode(room), roomName: getRoomName(room) })}
                              aria-label="Linh kiện"
                              sx={(theme) => ({
                                ...(theme.palette.mode === 'dark' && {
                                  color: '#A1A1AA',
                                  bgcolor: 'transparent',
                                  '&:hover': { color: '#FAFAFA', bgcolor: 'rgba(255,255,255,0.08)' },
                                }),
                              })}
                            >
                              <ComponentsIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {canManageStaff && (
                            <Tooltip title="Phân công nhân viên" arrow>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => openAssignmentDialog(room)}
                                aria-label="Phân công"
                                sx={(theme) => ({
                                  ...(theme.palette.mode === 'dark' && {
                                    color: '#A1A1AA',
                                    bgcolor: 'transparent',
                                    '&:hover': { color: '#FAFAFA', bgcolor: 'rgba(255,255,255,0.08)' },
                                  }),
                                })}
                              >
                                <PersonAddIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {!loading && visibleRooms.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                      {roomFilter ? 'Không tìm thấy phòng lab.' : 'Chưa có phòng lab.'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </StableColumnTable>
          </TableContainer>
        </Paper>

        {componentsRoom && (
          <LabComponentsDialog
            room={componentsRoom}
            canEdit={canEditRooms}
            onClose={() => setComponentsRoom(null)}
            onSaved={(message) => {
              setComponentsRoom(null)
              setNotice(message)
              loadRooms()
            }}
          />
        )}

        <Dialog open={roomDialogOpen} onClose={() => !savingRoom && setRoomDialogOpen(false)} fullWidth maxWidth="sm">
          <Box component="form" onSubmit={handleSaveRoom} noValidate>
            <DialogTitle sx={{ fontWeight: 800 }}>{editingRoom ? 'Điều chỉnh' : 'Tạo phòng'}</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
              {error && <Alert severity="error">{error}</Alert>}
              <TextField
                required
                autoFocus
                label="Tên phòng lab"
                value={roomName}
                onChange={(event) => setRoomName(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                helperText={`${roomName.length}/100`}
              />
              {editingRoom && (
                <TextField
                  select
                  label="Trạng thái"
                  value={roomActive ? 'Active' : 'Inactive'}
                  onChange={(event) => setRoomActive(event.target.value === 'Active')}
                  helperText="Không thể ngừng hoạt động nếu phòng còn tủ đang hoạt động."
                >
                  <MenuItem value="Active">Đang hoạt động</MenuItem>
                  <MenuItem value="Inactive">Ngừng hoạt động</MenuItem>
                </TextField>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setRoomDialogOpen(false)} disabled={savingRoom} sx={{ textTransform: 'none' }}>Hủy</Button>
              <Button type="submit" variant="contained" disabled={savingRoom} sx={{ textTransform: 'none', fontWeight: 700 }}>
                {savingRoom ? 'Đang lưu...' : editingRoom ? 'Cập nhật' : 'Tạo'}
              </Button>
            </DialogActions>
          </Box>
        </Dialog>

        <Dialog
          open={assignmentDialogOpen}
          onClose={() => !savingAssignment && setAssignmentDialogOpen(false)}
          fullWidth
          maxWidth="md"
        >
          <DialogTitle sx={{ fontWeight: 800 }}>
            Phân công
            {assignmentRoom && ` — ${getRoomName(assignmentRoom)}`}
          </DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
            {assignmentError && <Alert severity="error" onClose={() => setAssignmentError('')}>{assignmentError}</Alert>}
            <Box sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 1.5, bgcolor: 'action.hover' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Nhân viên phụ trách:
              </Typography>
              {assignmentLoading ? (
                <CircularProgress size={22} />
              ) : assignedStaff.length === 0 ? (
                <Typography variant="body2" color="text.secondary">Chưa có nhân viên được phân công.</Typography>
              ) : (
                <Box sx={{ display: 'grid', gap: 1 }}>
                  {assignedStaff.map((staff) => (
                    <Box
                      key={getStaffId(staff)}
                      sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 1, bgcolor: '#fff', border: '1px solid #e2e8f0', borderRadius: 1 }}
                    >
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{getStaffName(staff)}</Typography>
                        <Typography variant="caption" color="text.secondary">{staff.email || staff.user?.email || staff.username || ''}</Typography>
                      </Box>
                      <Button
                        size="small"
                        color="error"
                        onClick={() => confirmRemoveStaff(staff)}
                        disabled={savingAssignment}
                        sx={{ textTransform: 'none' }}
                      >
                        Gỡ
                      </Button>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>

            <Box component="form" onSubmit={handleAddStaff} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              <TextField
                select
                fullWidth
                size="small"
                label="Chọn nhân viên"
                value={selectedStaffId}
                onChange={(event) => setSelectedStaffId(event.target.value)}
                helperText="Mỗi nhân viên chỉ được phân công 1 phòng."
                disabled={assignmentLoading || staffOptions.length === 0}
              >
                {staffOptions.map((staff) => {
                  const staffId = getStaffId(staff)
                  const assignedRoom = staffAssignedElsewhere[String(staffId)]
                  const alreadyInThisRoom = assignedStaff.some(
                    (member) => String(getStaffId(member)) === String(staffId)
                  )
                  return (
                    <MenuItem
                      key={staffId}
                      value={staffId}
                      disabled={Boolean(assignedRoom) || alreadyInThisRoom}
                    >
                      {getStaffName(staff)}
                      {assignedRoom ? ` — đã phân công: ${assignedRoom}` : alreadyInThisRoom ? ' — đã có trong phòng' : ''}
                    </MenuItem>
                  )
                })}
                {staffOptions.length === 0 && <MenuItem disabled value="">Không có tài khoản Nhân viên lab đang hoạt động.</MenuItem>}
              </TextField>
              <Button
                type="submit"
                variant="contained"
                disabled={!selectedStaffId || assignmentLoading || savingAssignment}
                sx={{ whiteSpace: 'nowrap', textTransform: 'none', minHeight: 40 }}
              >
                {savingAssignment ? 'Đang phân công...' : 'Phân công'}
              </Button>
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setAssignmentDialogOpen(false)} disabled={savingAssignment} sx={{ textTransform: 'none' }}>Đóng</Button>
          </DialogActions>
        </Dialog>
      </>
      <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />
    </PortalLayout>
  )
}
