import { useCallback, useEffect, useMemo, useState } from 'react'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, InputAdornment, MenuItem, Tab, Tabs, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TableSortLabel, TextField, Tooltip, Typography,
} from '@mui/material'
import { useTableSort } from '../../hooks/useTableSort'
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Inventory2 as ComponentsIcon,
  PersonAdd as StaffAddIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import { useLocation, useNavigate } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import InventoryAudits from './InventoryAudits'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import DotStatus from '../../components/common/DotStatus'
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import StableColumnTable from '../../components/common/StableColumnTable'
import useStableTableColumns from '../../hooks/useStableTableColumns'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import FieldGuideToggle from '../../components/common/FieldGuideToggle'
import ViewModeToggle, { runViewModeTransition, toViewTransitionId, usePersistedViewMode } from '../../components/common/ViewModeToggle'
import { inventoryService } from '../../services/inventoryService'
import { userService } from '../../services/userService'
import { extractErrorMessage } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { labCode, labLabel, labName } from '../../utils/labLabel'
import LabComponentsDialog from './LabComponentsDialog'

const CABINET_TYPES = [
  ['CONSUMABLE', 'Tiêu hao (vật tư đếm số lượng)'],
  ['REUSABLE', 'Tái sử dụng (từng thiết bị có mã)'],
  ['HIGH_VALUE', 'Giá trị cao (có serial)'],
]

const fields = {
  categories: {
    title: 'Danh mục linh kiện',
    singular: 'danh mục',
    name: 'categoryName',
    id: 'categoryId',
    columns: ['Tên danh mục', 'Số loại linh kiện'],
  },
  rooms: {
    title: 'Phòng lab',
    singular: 'phòng lab',
    name: 'roomName',
    id: 'roomId',
    columns: ['Mã phòng', 'Tên phòng', 'Trạng thái', 'Số tủ', 'Linh kiện'],
  },
  cabinets: {
    title: 'Tủ lưu trữ',
    singular: 'tủ',
    name: 'cabinetName',
    id: 'cabinetId',
    columns: ['Mã tủ', 'Tên tủ', 'Nhóm hàng gợi ý', 'Phòng lab', 'Trạng thái'],
  },
}

const getId = (row, kind) => {
  if (!row) return ''
  if (kind === 'rooms') {
    return row.roomId || row.labRoomId || row.id || row.RoomId || row.LabRoomId || ''
  }
  if (kind === 'cabinets') {
    return row.cabinetId || row.id || row.CabinetId || ''
  }
  if (kind === 'categories') {
    return row.categoryId || row.id || row.CategoryId || ''
  }
  return row[fields[kind]?.id] || row.id || ''
}

const getName = (row, kind) => {
  if (!row) return ''
  if (kind === 'rooms') {
    return row.roomName || row.labRoomName || row.name || row.RoomName || row.LabRoomName || ''
  }
  if (kind === 'cabinets') {
    return row.cabinetName || row.name || row.CabinetName || ''
  }
  if (kind === 'categories') {
    return row.categoryName || row.name || row.CategoryName || row.title || ''
  }
  return row[fields[kind]?.name] || row.name || ''
}

const getActive = (row) => {
  if (!row) return false
  if (row.isActive !== undefined) return Boolean(row.isActive)
  if (row.active !== undefined) return Boolean(row.active)
  if (row.status) return String(row.status).toLowerCase() === 'active'
  return true
}

const sanitizeRows = (items, targetKind) => {
  if (!Array.isArray(items)) return []
  return items.filter((row) => {
    if (!row) return false
    if (targetKind === 'categories') {
      const catName = row.categoryName || row.name || row.CategoryName || row.title
      return Boolean(catName && String(catName).trim().length > 0)
    }
    if (targetKind === 'rooms') {
      const roomName = row.roomName || row.labRoomName || row.name || row.RoomName
      const roomCode = row.labRoomCode || row.roomCode || row.code
      return Boolean(
        (roomName && String(roomName).trim().length > 0) ||
        (roomCode && String(roomCode).trim().length > 0)
      )
    }
    if (targetKind === 'cabinets') {
      const cabName = row.cabinetName || row.name || row.CabinetName
      const cabCode = row.cabinetCode || row.code
      return Boolean(
        (cabName && String(cabName).trim().length > 0) ||
        (cabCode && String(cabCode).trim().length > 0)
      )
    }
    return true
  })
}

const cabinetHasGoods = (cabinet) => (cabinet.unitCount || 0) + (cabinet.consumableQuantity || 0) > 0

export default function InventorySetup() {
  const location = useLocation()
  const navigate = useNavigate()
  const { hasRole, hasPermission } = useAuth()

  // Phân quyền theo vai trò
  const isLabStaff = hasRole('LabStaff') && !hasRole('Admin') && !hasRole('InventoryManager')
  const canManageCategories = hasRole('Admin') || hasRole('InventoryManager') || hasPermission('COMPONENT_MANAGE')
  const canManageStaff = hasRole('Admin') || hasPermission('USER_MANAGE')
  const canManageStorage = hasRole('Admin') || hasRole('InventoryManager') || hasPermission('COMPONENT_MANAGE')
  const canEditInventory = canManageStorage

  const canApproveAudits = hasPermission('INVENTORY_AUDIT_APPROVE')
  const [pendingAudits, setPendingAudits] = useState(0)
  // Có phiếu kiểm kê mới gửi lên thì số "chờ duyệt" trên tab tự đổi
  const [auditCountKey, setAuditCountKey] = useState(0)
  const bumpAuditCount = useCallback(() => setAuditCountKey((key) => key + 1), [])
  useEntityChanged(bumpAuditCount)

  useEffect(() => {
    if (!canApproveAudits) return undefined
    let active = true
    inventoryService
      .getInventoryAudits({ status: 'Submitted', page: 1, size: 1 })
      .then((data) => { if (active) setPendingAudits(Number(data?.totalCount || 0)) })
      .catch(() => { if (active) setPendingAudits(0) })
    return () => { active = false }
  }, [canApproveAudits, location.pathname, auditCountKey])

  let auditTabLabel = 'Kiểm kê'
  if (pendingAudits > 0) auditTabLabel = `Kiểm kê (${pendingAudits} chờ duyệt)`

  const tabs = useMemo(() => [], [])

  // Người không có quyền quản lý rời khỏi mục danh mục.
  useEffect(() => {
    if ((isLabStaff || !canManageStorage) && location.pathname.endsWith('/categories')) {
      navigate('/class-setup/admin/cabinets', { replace: true })
    }
  }, [canManageStorage, isLabStaff, location.pathname, navigate])

  let kind = 'cabinets'
  if (location.pathname.endsWith('/categories')) kind = 'categories'
  if (location.pathname.endsWith('/lab-rooms')) kind = 'rooms'
  if (location.pathname.endsWith('/inventory-audits')) kind = 'audits'

  const [rows, setRows] = useState([])
  const [rooms, setRooms] = useState([])
  const [roomFilter, setRoomFilter] = useState('')
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [cabinetSearch, setCabinetSearch] = useState('')
  const [cabinetTypeFilter, setCabinetTypeFilter] = useState('')
  const [cabinetSort, setCabinetSort] = useState('code')
  const [cabinetView, setCabinetView] = usePersistedViewMode('sk_view_cabinets', 'table')
  const { tableProps, capture } = useStableTableColumns(JSON.stringify([kind, roomFilter, cabinetSearch, cabinetView, rowsPerPage]))
  const [dialogOpen, setDialogOpen] = useState(false)
  const [showFieldHints, setShowFieldHints] = useState(false)
  const [editing, setEditing] = useState(null)
  const [name, setName] = useState('')
  const [selectedRoom, setSelectedRoom] = useState('')
  const [trackingType, setTrackingType] = useState('')
  const [active, setActive] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // State Modal Phân công Staff cho phòng lab (POST /api/lab-rooms/{id}/staff)
  const [assignStaffOpen, setAssignStaffOpen] = useState(false)
  const [componentsRoom, setComponentsRoom] = useState(null)
  const [selectedRoomForStaff, setSelectedRoomForStaff] = useState(null)
  const [confirmRequest, setConfirmRequest] = useState(null)
  const [staffList, setStaffList] = useState([])
  const [assignedStaff, setAssignedStaff] = useState([])
  const [staffAssignedElsewhere, setStaffAssignedElsewhere] = useState({})
  const [selectedStaffId, setSelectedStaffId] = useState('')
  const [assigningStaff, setAssigningStaff] = useState(false)

  // State Modal Xác nhận xóa danh mục
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [categoryToDelete, setCategoryToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async (isSubscribed = () => true, resetView = false, silent = false) => {
    if (kind === 'audits') return
    if (!silent) setLoading(true)
    setError('')
    if (resetView) {
      setRows([])
      setNotice('')
    }
    try {
      let result
      if (kind === 'categories') {
        if (!canManageCategories) {
          setRows([])
          setLoading(false)
          return
        }
        result = { rows: sanitizeRows(await inventoryService.getCategories(), 'categories') }
      } else if (kind === 'rooms') {
        result = { rows: sanitizeRows(await inventoryService.getLabRooms(), 'rooms') }
      } else {
        const allRooms = sanitizeRows(await inventoryService.getLabRooms(), 'rooms')
        const visibleRooms = isLabStaff ? allRooms.filter((room) => room.isMine) : allRooms
        const visibleRoomIds = new Set(visibleRooms.map((room) => String(getId(room, 'rooms'))))
        const cabinets = await inventoryService.getCabinets(
          roomFilter ? { roomId: roomFilter, labRoomId: roomFilter } : undefined
        )
        result = {
          rows: sanitizeRows(cabinets, 'cabinets').filter(
            (cabinet) => !isLabStaff || visibleRoomIds.has(String(cabinet.roomId || cabinet.labRoomId))
          ),
          rooms: visibleRooms,
        }
      }

      if (isSubscribed()) {
        setRows(result.rows || [])
        setRooms(result.rooms || [])
        setLoading(false)
      }
    } catch (loadError) {
      if (isSubscribed()) {
        setError(extractErrorMessage(loadError, `Không thể tải dữ liệu ${fields[kind].title.toLowerCase()}.`))
        setRows([])
        setRooms([])
        setLoading(false)
      }
    }
  }, [canManageCategories, isLabStaff, kind, roomFilter, setRows, setRooms])

  // Dữ liệu đổi ở nơi khác thì tải lại lặng lẽ, giữ nguyên bộ lọc và trang đang xem
  const reloadQuietly = useCallback(() => load(() => true, false, true), [load])
  useEntityChanged(reloadQuietly)

  // Reset state và tải dữ liệu mới khi chuyển tab hoặc đổi bộ lọc
  useEffect(() => {
    let isSubscribed = true

    Promise.resolve().then(() => load(() => isSubscribed, true))

    return () => {
      isSubscribed = false
    }
  }, [canManageCategories, kind, load])

  const tabIndex = Math.max(tabs.findIndex(([path]) => path === location.pathname), 0)

  const openCreate = () => {
    setEditing(null)
    setName('')
    setSelectedRoom('')
    setTrackingType('')
    setActive(true)
    setError('')
    setDialogOpen(true)
  }

  const openEdit = (row) => {
    setEditing(row)
    setName(getName(row, kind))
    setSelectedRoom(row.roomId || row.labRoomId || '')
    setTrackingType(row.trackingType || '')
    setActive(getActive(row))
    setError('')
    setDialogOpen(true)
  }

  const handleSave = async (event) => {
    event.preventDefault()
    setError('')

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError(`Vui lòng nhập tên ${fields[kind].singular}.`)
      return
    }
    if (trimmedName.length > 100) {
      setError(`Tên ${fields[kind].singular} tối đa 100 ký tự.`)
      return
    }

    if (kind === 'cabinets' && !selectedRoom) {
      setError('Vui lòng chọn phòng lab chứa tủ.')
      return
    }

    if (kind === 'cabinets' && !editing && !trackingType) {
      setError('Vui lòng chọn nhóm hàng gợi ý sắp xếp trong tủ.')
      return
    }

    const id = editing && getId(editing, kind)

    try {
      const body = kind === 'categories'
        ? { categoryName: trimmedName }
        : kind === 'rooms'
          ? {
              roomName: trimmedName,
              status: active ? 'Active' : 'Inactive',
              isActive: active,
            }
          : {
              cabinetName: trimmedName,
              roomId: selectedRoom,
              labRoomId: selectedRoom,
              trackingType: trackingType || null,
              location: editing?.location ?? null,
              status: active ? 'Active' : 'Inactive',
              isActive: active,
            }
      if (editing) {
        if (kind === 'categories') await inventoryService.updateCategory(id, body)
        else if (kind === 'rooms') await inventoryService.updateLabRoom(id, body)
        else await inventoryService.updateCabinet(id, body)
      } else if (kind === 'categories') await inventoryService.createCategory(body)
      else if (kind === 'rooms') await inventoryService.createLabRoom(body)
      else await inventoryService.createCabinet(body)
      setDialogOpen(false)
      setNotice(editing ? 'Đã cập nhật thành công.' : `Đã tạo ${fields[kind].singular} thành công.`)
      await load()
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể lưu dữ liệu.'))
    }
  }

  const handleDeleteClick = (row) => {
    setCategoryToDelete(row)
    setDeleteConfirmOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!categoryToDelete) return
    const itemName = getName(categoryToDelete, kind)
    const id = getId(categoryToDelete, kind)
    setDeleting(true)
    setError('')
    try {
      await inventoryService.deleteCategory(id)
      setNotice(`Đã xóa danh mục “${itemName}”.`)
      setDeleteConfirmOpen(false)
      setCategoryToDelete(null)
      await load()
    } catch (deleteError) {
      setError(extractErrorMessage(deleteError, 'Không thể xóa. Hãy kiểm tra xem danh mục có linh kiện trực thuộc không.'))
      setDeleteConfirmOpen(false)
    } finally {
      setDeleting(false)
    }
  }

  const openAssignStaff = async (room) => {
    setSelectedRoomForStaff(room)
    setSelectedStaffId('')
    setError('')
    setAssignStaffOpen(true)
    const roomId = getId(room, 'rooms')
    try {
      const [data, roomStaffLists] = await Promise.all([
        userService.getUsers({ role: 'LabStaff', isActive: true, size: 100 }),
        Promise.all(rows.map(async (listedRoom) => ({
          room: listedRoom,
          staff: await inventoryService.getLabStaff(getId(listedRoom, 'rooms')),
        }))),
      ])
      const currentStaff = roomStaffLists.find(
        ({ room: listedRoom }) => String(getId(listedRoom, 'rooms')) === String(roomId)
      )?.staff || []
      const alreadyAssigned = {}
      roomStaffLists.forEach(({ room: listedRoom, staff }) => {
        if (String(getId(listedRoom, 'rooms')) === String(roomId)) return
        staff.forEach((member) => {
          const staffUserId = member.userId || member.staffUserId || member.user?.userId || member.user?.id || member.id
          if (staffUserId) alreadyAssigned[String(staffUserId)] = getName(listedRoom, 'rooms')
        })
      })
      setStaffList(data?.items || data?.users || [])
      setAssignedStaff(currentStaff)
      setStaffAssignedElsewhere(alreadyAssigned)
    } catch (loadError) {
      setError(extractErrorMessage(loadError, 'Không thể tải dữ liệu phân công nhân viên.'))
      setStaffList([])
      setAssignedStaff([])
      setStaffAssignedElsewhere({})
    }
  }

  const confirmRemoveStaff = (staff) =>
    setConfirmRequest({
      title: 'Gỡ nhân viên khỏi lab?',
      message: `${staff.fullName || staff.username || staff.name} sẽ không còn giao, nhận trả, ghi nhận sự cố và kiểm kê ở lab này.`,
      confirmText: 'Gỡ',
      onConfirm: () => handleRemoveStaff(staff.userId || staff.id),
    })

  const handleRemoveStaff = async (staffUserId) => {
    if (!selectedRoomForStaff) return
    const roomId = getId(selectedRoomForStaff, 'rooms')
    try {
      await inventoryService.removeLabStaff(roomId, staffUserId)
      setNotice('Đã gỡ nhân viên khỏi phòng.')
      const currentStaff = await inventoryService.getLabStaff(roomId)
      setAssignedStaff(Array.isArray(currentStaff) ? currentStaff : [])
      await load()
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể gỡ nhân viên.'))
    }
  }

  const handleAssignStaffSubmit = async (e) => {
    e.preventDefault()
    if (!selectedRoomForStaff || !selectedStaffId) return
    const roomId = getId(selectedRoomForStaff, 'rooms')
    setAssigningStaff(true)
    setError('')
    try {
      const roomStaffLists = await Promise.all(rows.map(async (room) => ({
        room,
        staff: await inventoryService.getLabStaff(getId(room, 'rooms')),
      })))
      const conflictingRoom = roomStaffLists.find(({ staff }) =>
        staff.some((member) => {
          const assignedUserId = member.userId || member.staffUserId || member.user?.userId || member.user?.id || member.id
          return assignedUserId != null && String(assignedUserId) === String(selectedStaffId)
        })
      )?.room
      if (conflictingRoom) {
        const alreadyInThisRoom = String(getId(conflictingRoom, 'rooms')) === String(roomId)
        setError(alreadyInThisRoom
          ? 'Nhân viên này đã được phân công cho phòng hiện tại.'
          : `${getName(conflictingRoom, 'rooms')} đã có nhân viên này. Mỗi nhân viên chỉ được phụ trách một phòng.`)
        return
      }

      await inventoryService.assignLabStaff(roomId, { userId: selectedStaffId })
      setNotice(`Đã phân công nhân viên cho phòng ${getName(selectedRoomForStaff, 'rooms')}!`)
      const currentStaff = await inventoryService.getLabStaff(roomId)
      setAssignedStaff(Array.isArray(currentStaff) ? currentStaff : [])
      setSelectedStaffId('')
      await load()
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể phân công nhân viên.'))
    } finally {
      setAssigningStaff(false)
    }
  }

  const tabBar = tabs.length > 1 && (
    <Tabs
      value={tabIndex}
      onChange={(_, index) => navigate(tabs[index][0])}
      variant="scrollable"
      allowScrollButtonsMobile
      sx={{
        mb: 2,
        '& .MuiTab-root': { px: { xs: 1.5, sm: 2 }, fontWeight: 700 },
      }}
    >
      {tabs.map(([, label]) => <Tab key={label} label={label} />)}
    </Tabs>
  )

  if (kind === 'audits') {
    return (
      <PortalLayout headerTitle="Tủ & kiểm kê" headerSubtitle="Tủ lưu trữ và các phiên kiểm kê">
        {tabBar}
        <InventoryAudits embedded />
      </PortalLayout>
    )
  }

  useEffect(() => {
    setPage(0)
  }, [kind, roomFilter, cabinetSearch, cabinetTypeFilter, cabinetSort])

  const filteredRows = useMemo(() => {
    if (kind !== 'cabinets') return rows
    const keyword = cabinetSearch.trim().toLowerCase()
    const matched = rows.filter((row) => {
      if (cabinetTypeFilter && row.trackingType !== cabinetTypeFilter) return false
      if (keyword) {
        const hay = `${row.cabinetCode || ''} ${row.cabinetName || ''} ${row.name || ''} ${labCode(row)} ${labName(row)}`.toLowerCase()
        if (!hay.includes(keyword)) return false
      }
      return true
    })
    return [...matched].sort((a, b) => {
      if (cabinetSort === 'name') {
        return getName(a, 'cabinets').localeCompare(getName(b, 'cabinets'), 'vi')
      }
      if (cabinetSort === 'stock') {
        const countA = a.trackingType === 'CONSUMABLE' ? Number(a.consumableQuantity || 0) : Number(a.unitCount || 0)
        const countB = b.trackingType === 'CONSUMABLE' ? Number(b.consumableQuantity || 0) : Number(b.unitCount || 0)
        return countB - countA
      }
      return String(a.cabinetCode || '').localeCompare(String(b.cabinetCode || ''), 'vi')
    })
  }, [rows, kind, cabinetSearch, cabinetTypeFilter, cabinetSort])

  const cabinetColAccessors = useMemo(() => ({
    name: (r) => `${r.cabinetCode || ''} ${getName(r, 'cabinets')}`.trim(),
    room: (r) => labCode(r, ''),
    trackingType: (r) => r.trackingType || '',
    status: (r) => (r.isActive === false ? '0' : '1'),
    stock: {
      get: (r) => (r.trackingType === 'CONSUMABLE' ? Number(r.consumableQuantity || 0) : Number(r.unitCount || 0)),
      type: 'number',
    },
  }), [])

  const { sortedRows: sortedFilteredRows, getSortProps: getCabinetSortProps } = useTableSort(
    filteredRows,
    cabinetColAccessors,
    { defaultBy: null, onSortChange: () => setPage(0) }
  )

  const pagedRows = useMemo(
    () => sortedFilteredRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [sortedFilteredRows, page, rowsPerPage],
  )

  return (
    <PortalLayout
      headerTitle="Tủ & kiểm kê"
      headerSubtitle="Tủ lưu trữ và các phiên kiểm kê"
    >
      <>
        {tabBar}

        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
        {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

        {kind === 'cabinets' && (
          <SummaryStatCards
            size="medium"
            items={[
              { label: 'Tổng số tủ', value: rows.length.toLocaleString('vi-VN') },
              {
                label: 'Đang hoạt động',
                value: rows.filter((r) => getActive(r)).length.toLocaleString('vi-VN'),
                color: '#1F5E40',
              },
              {
                label: 'Số phòng có tủ',
                value: new Set(rows.map((r) => String(r.roomId || r.labRoomId || '')).filter(Boolean)).size.toLocaleString('vi-VN'),
                color: '#245B8E',
              },
            ]}
          />
        )}
        {kind === 'categories' && (
          <SummaryStatCards
            size="medium"
            items={[
              { label: 'Tổng danh mục', value: rows.length.toLocaleString('vi-VN') },
              {
                label: 'Có mô tả',
                value: rows.filter((r) => Boolean(r.description?.trim())).length.toLocaleString('vi-VN'),
                color: '#1F5E40',
              },
            ]}
          />
        )}

        <Box sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: '10px 10px 0 0' }}>
          {kind === 'cabinets' && (
            <Box sx={{ px: 2, pt: 1.5, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <Tabs
                value={cabinetTypeFilter}
                onChange={(_, val) => { if (!loading) capture(); setCabinetTypeFilter(val) }}
                sx={{
                  minHeight: 38,
                  '& .MuiTabs-indicator': { bgcolor: '#16a34a', height: 2.5 },
                  '& .MuiTab-root': { minHeight: 38, py: 0.75, px: 1.5, textTransform: 'none', fontWeight: 600, fontSize: 13.5 },
                  '& .MuiTab-root.Mui-selected': { color: '#15803d' },
                }}
              >
                <Tab value="" label={`Tất cả tủ (${rows.length})`} />
                {CABINET_TYPES.map(([val, label]) => (
                  <Tab key={val} value={val} label={label.split(' (')[0]} />
                ))}
              </Tabs>
              {isLabStaff && rooms.length === 1 && (
                <Chip size="small" color="primary" label={`Phụ trách: ${labLabel(rooms[0])}`} sx={{ mb: 1 }} />
              )}
            </Box>
          )}
          <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
            {kind === 'cabinets' ? (
              <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
                <TextField
                  size="small"
                  placeholder="Tìm mã hoặc tên tủ..."
                  value={cabinetSearch}
                  onChange={(event) => setCabinetSearch(event.target.value)}
                  sx={{ minWidth: 220 }}
                  slotProps={{
                    input: {
                      startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
                    },
                  }}
                />
                {!isLabStaff && (
                  <TextField
                    select
                    size="small"
                    label="Phòng lab"
                    value={roomFilter}
                    onChange={(event) => {
                      const val = event.target.value
                      runViewModeTransition(() => setRoomFilter(val))
                    }}
                    slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                    sx={{ minWidth: 185 }}
                  >
                    <MenuItem value="">Tất cả phòng lab</MenuItem>
                    {rooms.map((room) => (
                      <MenuItem key={getId(room, 'rooms')} value={getId(room, 'rooms')}>
                        {labLabel(room)}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                <TextField
                  select
                  size="small"
                  label="Sắp xếp"
                  value={cabinetSort}
                  onChange={(event) => {
                    const val = event.target.value
                    runViewModeTransition(() => setCabinetSort(val))
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ minWidth: 150 }}
                >
                  <MenuItem value="code">Theo mã tủ</MenuItem>
                  <MenuItem value="name">Theo tên tủ</MenuItem>
                  <MenuItem value="stock">Nhiều món nhất</MenuItem>
                </TextField>
              </Box>
            ) : (
              <Typography sx={{ fontWeight: 800, color: 'text.primary', fontSize: 16 }}>{fields[kind].title}</Typography>
            )}
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              {kind === 'cabinets' && (
                <ViewModeToggle
                  value={cabinetView}
                  onChange={setCabinetView}
                  firstMode="table"
                  gridLabel="Dạng thẻ"
                  tableLabel="Dạng bảng"
                  ariaLabel="Kiểu hiển thị tủ"
                  height={38}
                />
              )}
              {canEditInventory && (
                <Button
                  startIcon={<AddIcon />}
                  variant="contained"
                  onClick={openCreate}
                  sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F', '&:hover': { bgcolor: '#004ca6' } }}
                >
                  Thêm
                </Button>
              )}
            </Box>
          </Box>
        </Box>

        {kind === 'cabinets' && cabinetView === 'grid' ? (
          <Box sx={{ p: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderTop: 0 }}>
            {loading ? (
              <Box sx={{ py: 5, textAlign: 'center' }}>
                <CircularProgress size={24} sx={{ mr: 1, verticalAlign: 'middle' }} />
                <Typography variant="body2" component="span" sx={{ color: 'text.secondary' }}>
                  Đang tải danh sách tủ lưu trữ...
                </Typography>
              </Box>
            ) : pagedRows.length === 0 ? (
              <Box sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>
                {isLabStaff && rooms.length === 0 && !error
                  ? (
                    <Box sx={{ maxWidth: 620, mx: 'auto', p: 3, borderRadius: 2, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                      <Typography sx={{ fontWeight: 700, color: 'text.primary' }}>
                        Tài khoản của bạn chưa được phân công phụ trách phòng lab nào. Vui lòng liên hệ Quản trị viên để được bổ sung.
                      </Typography>
                    </Box>
                  )
                  : 'Không có tủ lưu trữ nào phù hợp.'}
              </Box>
            ) : (
              <Grid container spacing={2}>
                {pagedRows.map((row) => {
                  const id = getId(row, kind)
                  const isActive = getActive(row)
                  const isConsumable = row.trackingType === 'CONSUMABLE'
                  const stockCount = isConsumable
                    ? Number(row.consumableQuantity || 0)
                    : Number(row.unitCount || 0)
                  const stockLabel = isConsumable ? 'Vật tư trong tủ' : 'Thiết bị trong tủ'
                  return (
                    <Grid key={id} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
                      <Card
                        variant="outlined"
                        onClick={() => navigate(`/class-setup/admin/cabinets/${id}`)}
                        sx={{
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          cursor: 'pointer',
                          borderColor: 'divider',
                          viewTransitionName: toViewTransitionId('cab-item', id),
                          transition: 'border-color 0.15s, transform 0.15s',
                          '&:hover': { borderColor: 'primary.main', transform: 'translateY(-1px)' },
                        }}
                      >
                        <CardContent sx={{ p: 2, flex: 1, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                              <ComponentsIcon fontSize="small" sx={{ color: 'primary.main', flexShrink: 0 }} />
                              <Typography sx={{ fontWeight: 800, fontSize: 14, color: 'text.primary', whiteSpace: 'nowrap' }}>
                                {row.cabinetCode || '—'}
                              </Typography>
                            </Box>
                            <DotStatus
                              color={isActive ? 'success' : 'default'}
                              label={isActive ? 'Hoạt động' : 'Ngừng'}
                            />
                          </Box>

                          <Box>
                            <Typography sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary', mb: 0.25 }}>
                              {getName(row, kind) || '—'}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                              {labCode(row)}{labName(row) ? ` · ${labName(row)}` : ''}
                            </Typography>
                          </Box>

                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mt: 'auto', pt: 1, borderTop: '1px dashed', borderColor: 'divider' }}>
                            {row.trackingType ? <TrackingTypeBadge type={row.trackingType} /> : <DotStatus color="default" label="Chưa gắn loại" />}
                            <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: stockCount > 0 ? 'primary.main' : 'text.secondary' }}>
                              {stockCount.toLocaleString('vi-VN')} <Box component="span" sx={{ fontWeight: 500, fontSize: 11.5 }}>{isConsumable ? 'vật tư' : 'món'}</Box>
                            </Typography>
                          </Box>

                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pt: 0.5 }}>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              {stockLabel}
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 0.5 }} onClick={(e) => e.stopPropagation()}>
                              <Button
                                size="small"
                                onClick={() => navigate(`/class-setup/admin/cabinets/${id}`)}
                                sx={{ textTransform: 'none', fontWeight: 600, minWidth: 0, px: 1 }}
                              >
                                Chi tiết
                              </Button>
                              {canEditInventory && (
                                <Button
                                  size="small"
                                  color="inherit"
                                  onClick={() => openEdit(row)}
                                  sx={{ textTransform: 'none', fontWeight: 600, minWidth: 0, px: 1, color: 'text.secondary' }}
                                >
                                  Sửa
                                </Button>
                              )}
                            </Box>
                          </Box>
                        </CardContent>
                      </Card>
                    </Grid>
                  )
                })}
              </Grid>
            )}
          </Box>
        ) : (
        <TableContainer sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderTop: 0 }}>
          <StableColumnTable {...tableProps} size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                {kind === 'cabinets' ? (
                  <>
                    <TableCell sx={{ fontWeight: 700, color: 'text.secondary', width: 48 }}>#</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: 'text.primary' }}>
                      <TableSortLabel {...getCabinetSortProps('name')}>Tủ lưu trữ</TableSortLabel>
                    </TableCell>
                    {!(isLabStaff && rooms.length === 1) && (
                      <TableCell sx={{ fontWeight: 700, color: 'text.primary' }}>
                        <TableSortLabel {...getCabinetSortProps('room')}>Phòng lab</TableSortLabel>
                      </TableCell>
                    )}
                    <TableCell sx={{ fontWeight: 700, color: 'text.primary' }}>
                      <TableSortLabel {...getCabinetSortProps('trackingType')}>Nhóm hàng</TableSortLabel>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, color: 'text.primary' }}>
                      <TableSortLabel {...getCabinetSortProps('status')}>Trạng thái</TableSortLabel>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, color: 'text.primary' }}>
                      <TableSortLabel {...getCabinetSortProps('stock', 'desc')}>Hiện có</TableSortLabel>
                    </TableCell>
                  </>
                ) : (
                  <>
                    <TableCell sx={{ fontWeight: 700, color: 'text.secondary', width: 48 }}>#</TableCell>
                    {fields[kind].columns.map((column) => (
                      <TableCell key={column} sx={{ fontWeight: 700, color: 'text.primary' }}>
                        {column}
                      </TableCell>
                    ))}
                  </>
                )}
                {(canEditInventory || (kind === 'cabinets' && hasPermission('COMPONENT_VIEW'))) && (
                  <TableCell align="right" sx={{ fontWeight: 700, color: 'text.primary' }}>
                    Thao tác
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading && (
                <TableSkeletonRows
                  columns={(kind === 'cabinets' ? (isLabStaff && rooms.length === 1 ? 5 : 6) : fields[kind].columns.length + 1) + ((canEditInventory || (kind === 'cabinets' && hasPermission('COMPONENT_VIEW'))) ? 1 : 0)}
                  rows={6}
                  withIconColumn={1}
                />
              )}

              {!loading && pagedRows.map((row, rowIndex) => {
                const id = getId(row, kind)
                const isActive = getActive(row)
                const isCab = kind === 'cabinets'
                const isConsumable = row.trackingType === 'CONSUMABLE'
                const cabStockCount = isConsumable ? Number(row.consumableQuantity || 0) : Number(row.unitCount || 0)
                const cabIconColor = row.trackingType === 'HIGH_VALUE'
                  ? '#7c3aed'
                  : row.trackingType === 'REUSABLE'
                    ? '#0284c7'
                    : '#16a34a'
                const isCat = kind === 'categories'
                return (
                  <TableRow
                    key={id}
                    hover
                    onClick={
                      isCab
                        ? () => navigate(`/class-setup/admin/cabinets/${id}`)
                        : isCat
                          ? () => navigate(`/class-setup/admin/components?category=${encodeURIComponent(id)}`)
                          : undefined
                    }
                    sx={
                      isCab
                        ? { cursor: 'pointer', animation: 'none !important', viewTransitionName: toViewTransitionId('cab-item', id) }
                        : isCat
                          ? { cursor: 'pointer' }
                          : undefined
                    }
                  >
                    {kind === 'categories' && (
                      <>
                        <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{page * rowsPerPage + rowIndex + 1}</TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                            <Box sx={{ width: 30, height: 30, borderRadius: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#0284c718', color: '#0284c7', flexShrink: 0 }}>
                              <ComponentsIcon sx={{ fontSize: 16 }} />
                            </Box>
                            <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                              {getName(row, kind) || '—'}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Tooltip title="Bấm để xem các linh kiện trong danh mục này" arrow>
                            <Chip
                              size="small"
                              color="info"
                              clickable
                              label={`${row.componentCount ?? row.componentsCount ?? 0} loại`}
                              sx={{ fontSize: 11, fontWeight: 600 }}
                            />
                          </Tooltip>
                        </TableCell>
                      </>
                    )}
                    {kind === 'rooms' && (
                      <>
                        <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>{page * rowsPerPage + rowIndex + 1}</TableCell>
                        <TableCell sx={{ fontWeight: 600, color: 'text.primary' }}>
                          {row.labRoomCode || row.roomCode || '—'}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{getName(row, kind) || '—'}</TableCell>
                        <TableCell>
                          <DotStatus
                            color={isActive ? 'success' : 'default'}
                            label={isActive ? 'Hoạt động' : 'Ngừng'}
                          />
                        </TableCell>
                        <TableCell>
                          <Chip size="small" color="info" label={`${row.cabinetCount ?? row.activeCabinetCount ?? row.cabinetsCount ?? 0} tủ`} sx={{ fontSize: 11 }} />
                        </TableCell>
                        <TableCell>
                          <Chip size="small" color="default" label={`${row.componentCount ?? 0} loại`} sx={{ fontSize: 11 }} />
                        </TableCell>
                      </>
                    )}
                    {kind === 'cabinets' && (
                      <>
                        <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>
                          {page * rowsPerPage + rowIndex + 1}
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                            <Box
                              sx={{
                                width: 32,
                                height: 32,
                                borderRadius: 1.5,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                bgcolor: `${cabIconColor}18`,
                                color: cabIconColor,
                                flexShrink: 0,
                              }}
                            >
                              <ComponentsIcon sx={{ fontSize: 17 }} />
                            </Box>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary', lineHeight: 1.3 }}>
                                {getName(row, kind) || '—'}
                              </Typography>
                              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                                {row.cabinetCode || '—'}
                              </Typography>
                            </Box>
                          </Box>
                        </TableCell>
                        {!(isLabStaff && rooms.length === 1) && (
                          <TableCell title={labName(row)} sx={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                            {labCode(row)}
                          </TableCell>
                        )}
                        <TableCell>
                          {row.trackingType ? <TrackingTypeBadge type={row.trackingType} /> : <DotStatus color="default" label="Chưa gắn loại" />}
                        </TableCell>
                        <TableCell>
                          <DotStatus
                            color={isActive ? 'success' : 'default'}
                            label={isActive ? 'Hoạt động' : 'Ngừng'}
                          />
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            color={cabStockCount > 0 ? 'info' : 'default'}
                            label={`${cabStockCount.toLocaleString('vi-VN')} ${isConsumable ? 'vật tư' : 'món'}`}
                            sx={{ fontSize: 11 }}
                          />
                        </TableCell>
                      </>
                    )}
                    {(canEditInventory || (kind === 'cabinets' && hasPermission('COMPONENT_VIEW'))) && (
                      <TableCell align="right" onClick={(isCab || isCat) ? (e) => e.stopPropagation() : undefined}>
                        {kind === 'cabinets' && (canEditInventory || hasPermission('COMPONENT_VIEW')) && (
                          <Button
                            size="small"
                            onClick={() => navigate(`/class-setup/admin/cabinets/${id}`)}
                            sx={{ textTransform: 'none', mr: 0.5, fontWeight: 600 }}
                          >
                            Chi tiết
                          </Button>
                        )}
                        {kind === 'rooms' && (
                          <Button
                            size="small"
                            startIcon={<ComponentsIcon fontSize="small" />}
                            onClick={() => setComponentsRoom({ roomId: id, roomCode: row.roomCode || row.labRoomCode || '', roomName: getName(row, kind) })}
                            sx={{ textTransform: 'none', mr: 0.5, fontWeight: 600 }}
                          >
                            Linh kiện
                          </Button>
                        )}
                        {kind === 'rooms' && canManageStaff && (
                          <Button
                            size="small"
                            startIcon={<StaffAddIcon fontSize="small" />}
                            onClick={() => openAssignStaff(row)}
                            sx={{ textTransform: 'none', mr: 0.5, fontWeight: 600 }}
                          >
                            Phân công
                          </Button>
                        )}
                        {canEditInventory && (
                          <Button
                            size="small"
                            onClick={() => openEdit(row)}
                            sx={{ textTransform: 'none', mr: 0.5, fontWeight: 600 }}
                          >
                            Sửa
                          </Button>
                        )}
                        {kind === 'categories' && canManageCategories && (
                          <Button
                            size="small"
                            color="error"
                            onClick={() => handleDeleteClick(row)}
                            title="Xóa danh mục"
                          >
                            <DeleteIcon fontSize="small" />
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                )
              })}

              {!loading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={fields[kind].columns.length + ((canEditInventory || (kind === 'cabinets' && hasPermission('COMPONENT_VIEW'))) ? 1 : 0)} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                    {isLabStaff && kind === 'cabinets' && rooms.length === 0
                      ? !error && (
                        <Box sx={{ maxWidth: 620, mx: 'auto', p: 3, borderRadius: 2, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                          <Typography sx={{ fontWeight: 700, color: 'text.primary' }}>
                            Tài khoản của bạn chưa được phân công phụ trách phòng lab nào. Vui lòng liên hệ Quản trị viên để được bổ sung.
                          </Typography>
                        </Box>
                      )
                      : `Chưa có dữ liệu ${fields[kind].singular}.`}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </StableColumnTable>
        </TableContainer>
        )}
        {filteredRows.length > 0 && (
          <TablePagination
            component="div"
            count={filteredRows.length}
            page={page}
            onPageChange={(_, nextPage) => setPage(nextPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(event) => {
              setRowsPerPage(parseInt(event.target.value, 10))
              setPage(0)
            }}
            rowsPerPageOptions={[10, 20, 50]}
            labelRowsPerPage="Số dòng/trang"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
            sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderTop: 0 }}
          />
        )}

        {/* Modal Thêm / Cập nhật Danh mục, Phòng Lab, Tủ */}
        <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="sm">
          <Box component="form" noValidate onSubmit={handleSave}>
            <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
              <span>{editing ? `Cập nhật ${fields[kind].singular}` : `Thêm ${fields[kind].singular} mới`}</span>
              {kind === 'cabinets' && (
                <FieldGuideToggle show={showFieldHints} onToggle={() => setShowFieldHints((v) => !v)} />
              )}
            </DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
              {error && <Alert severity="error">{error}</Alert>}
              <TextField
                required
                autoFocus
                label={kind === 'rooms' ? 'Tên phòng lab' : kind === 'cabinets' ? 'Tên tủ' : 'Tên danh mục'}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              {kind === 'cabinets' && (
                <TextField
                  required
                  select
                  label="Phòng lab chứa tủ"
                  value={selectedRoom}
                  onChange={(event) => setSelectedRoom(event.target.value)}
                  disabled={Boolean(editing && cabinetHasGoods(editing))}
                  helperText={showFieldHints && editing && cabinetHasGoods(editing) ? 'Tủ còn linh kiện nên không đổi sang lab khác được.' : ''}
                >
                  {rooms
                    .filter((room) => getActive(room) || getId(room, 'rooms') === selectedRoom)
                    .map((room) => {
                      const rId = getId(room, 'rooms')
                      return (
                        <MenuItem key={rId} value={rId}>
                          {labLabel(room)}
                        </MenuItem>
                      )
                    })}
                </TextField>
              )}
              {kind === 'cabinets' && (
                <TextField
                  required={!editing}
                  select
                  label="Nhóm hàng gợi ý sắp xếp"
                  value={trackingType}
                  onChange={(event) => setTrackingType(event.target.value)}
                  helperText={showFieldHints ? 'Chỉ dùng để gợi ý vị trí cất hàng; phiếu nhập tự chọn tủ cùng loại với linh kiện.' : undefined}
                >
                  {editing && !editing.trackingType && <MenuItem value="">Chưa gắn loại</MenuItem>}
                  {CABINET_TYPES.map(([value, label]) => (
                    <MenuItem key={value} value={value}>{label}</MenuItem>
                  ))}
                </TextField>
              )}
              {kind !== 'categories' && (
                <TextField
                  select
                  label="Trạng thái"
                  value={active ? 'true' : 'false'}
                  onChange={(event) => setActive(event.target.value === 'true')}
                >
                  <MenuItem value="true">Đang hoạt động</MenuItem>
                  <MenuItem value="false">Ngừng hoạt động</MenuItem>
                </TextField>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setDialogOpen(false)} sx={{ textTransform: 'none' }}>
                Hủy
              </Button>
              <Button type="submit" variant="contained" sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F' }}>
                {editing ? 'Cập nhật' : 'Tạo mới'}
              </Button>
            </DialogActions>
          </Box>
        </Dialog>

        {componentsRoom && (
          <LabComponentsDialog
            room={componentsRoom}
            canEdit={canManageStorage}
            onClose={() => setComponentsRoom(null)}
            onSaved={(message) => {
              setComponentsRoom(null)
              setNotice(message)
              load()
            }}
          />
        )}

        {/* Modal Phân công Staff cho phòng lab (POST /api/lab-rooms/{id}/staff & GET/DELETE) */}
        <Dialog open={assignStaffOpen} onClose={() => !assigningStaff && setAssignStaffOpen(false)} fullWidth maxWidth="sm">
          <Box component="form" onSubmit={handleAssignStaffSubmit}>
            <DialogTitle sx={{ fontWeight: 800 }}>Phân công cán bộ phụ trách phòng Lab</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
              {error && <Alert severity="error">{error}</Alert>}
              <Typography variant="body2" sx={{ color: '#6b7280' }}>
                Phòng lab: <strong>{getName(selectedRoomForStaff, 'rooms')}</strong> ({selectedRoomForStaff?.labRoomCode || ''})
              </Typography>

              {/* Danh sách cán bộ hiện đang phụ trách (GET /api/lab-rooms/{id}/staff) */}
              <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', display: 'block', mb: 1 }}>
                  Cán bộ hiện đang phụ trách ({assignedStaff.length}):
                </Typography>
                {assignedStaff.length === 0 ? (
                  <Typography variant="body2" sx={{ color: '#94a3b8', fontStyle: 'italic', fontSize: 13 }}>
                    Chưa có cán bộ nào được gán cho phòng này.
                  </Typography>
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {assignedStaff.map((staff) => (
                      <Box
                        key={staff.userId || staff.id}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          p: 1,
                          bgcolor: 'background.paper',
                          borderRadius: 1,
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: '#1e293b' }}>
                            {staff.fullName || staff.username || staff.name}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#64748b' }}>
                            {staff.email || staff.username}
                          </Typography>
                        </Box>
                        <Button
                          size="small"
                          color="error"
                          variant="outlined"
                          onClick={() => confirmRemoveStaff(staff)}
                          sx={{ textTransform: 'none', fontSize: 11, fontWeight: 700, py: 0.2 }}
                        >
                          Gỡ
                        </Button>
                      </Box>
                    ))}
                  </Box>
                )}
              </Box>

              <TextField
                select
                size="small"
                label="Chọn thêm Nhân viên lab"
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                helperText="Chọn nhân viên để phân công phụ trách phòng lab này"
              >
                {staffList.map((staff) => (
                  <MenuItem
                    key={staff.userId || staff.id}
                    value={staff.userId || staff.id}
                    disabled={Boolean(staffAssignedElsewhere[String(staff.userId || staff.id)]) ||
                      assignedStaff.some((member) => String(member.userId || member.staffUserId || member.user?.userId || member.user?.id || member.id) === String(staff.userId || staff.id))}
                  >
                    {staff.fullName || staff.username} ({staff.email || staff.username})
                    {staffAssignedElsewhere[String(staff.userId || staff.id)] ? ` — đã phân công: ${staffAssignedElsewhere[String(staff.userId || staff.id)]}` : ''}
                  </MenuItem>
                ))}
              </TextField>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setAssignStaffOpen(false)} disabled={assigningStaff} sx={{ textTransform: 'none' }}>
                Đóng
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={assigningStaff || !selectedStaffId}
                sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F' }}
              >
                {assigningStaff ? 'Đang lưu...' : 'Thêm phân công'}
              </Button>
            </DialogActions>
          </Box>
        </Dialog>

        {/* Modal Xác nhận xóa danh mục */}
        <Dialog
          open={deleteConfirmOpen}
          onClose={() => !deleting && setDeleteConfirmOpen(false)}
          maxWidth="xs"
          fullWidth
          PaperProps={{
            sx: { borderRadius: 2, p: 0.5 },
          }}
        >
          <DialogTitle sx={{ fontWeight: 800, color: 'text.primary', pb: 1, fontSize: 20 }}>
            Xác nhận xóa danh mục
          </DialogTitle>
          <DialogContent sx={{ pt: '4px !important', pb: 2 }}>
            <Typography variant="body1" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
              Bạn có chắc chắn muốn xóa danh mục “<strong>{categoryToDelete ? getName(categoryToDelete, kind) : ''}</strong>”? Hành động này không thể hoàn tác.
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, pt: 0, gap: 1 }}>
            <Button
              variant="outlined"
              onClick={() => setDeleteConfirmOpen(false)}
              disabled={deleting}
              sx={{ textTransform: 'none', fontWeight: 600, borderColor: 'divider', color: 'text.secondary' }}
            >
              Hủy
            </Button>
            <Button
              variant="contained"
              color="error"
              onClick={handleConfirmDelete}
              disabled={deleting}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            >
              {deleting ? 'Đang xóa...' : 'Xóa'}
            </Button>
          </DialogActions>
        </Dialog>
      </>
      <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />
    </PortalLayout>
  )
}
