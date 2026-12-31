import { useCallback, useEffect, useMemo, useState } from 'react'
import OriginDialog from '../../components/common/OriginDialog'
import { useTableSort } from '../../hooks/useTableSort'
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Alert,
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
  Avatar,
  CircularProgress,
  Checkbox,
  useTheme,
} from '@mui/material'
import {
  Add as AddIcon,
  Search as SearchIcon,
  Close as CloseIcon,
  Security as SecurityIcon,
  Person as PersonIcon,
  School as SchoolIcon,
  Engineering as StaffIcon,
  Inventory as InventoryIcon,
  AdminPanelSettings as AdminIcon,
  CheckCircle as ActiveIcon,
  Block as BlockIcon,
  Edit as EditIcon,
  LockReset as LockResetIcon,
  ContentCopy as ContentCopyIcon,
  HowToReg as ActivateIcon,
} from '@mui/icons-material'
import PortalLayout from '../../components/layout/PortalLayout'
import TableSkeletonRows from '../../components/common/TableSkeletonRows'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import StableColumnTable from '../../components/common/StableColumnTable'
import useStableTableColumns from '../../hooks/useStableTableColumns'
import AccountStatusChip from '../../components/common/AccountStatusChip'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { userService } from '../../services/userService'
import { academicService } from '../../services/academicService'
import { PASSWORD_HINT, passwordError } from '../../utils/passwordRules'
import PasswordField from '../../components/common/PasswordField'

// Danh sách vai trò hệ thống
const SYSTEM_ROLES = [
  { value: 'Admin', short: 'Quản trị viên', label: 'Quản trị viên', color: '#1F3A5F', icon: <AdminIcon fontSize="small" /> },
  { value: 'LabStaff', short: 'Nhân viên lab', label: 'Nhân viên lab', color: '#7c3aed', icon: <StaffIcon fontSize="small" /> },
  { value: 'InventoryManager', short: 'Quản lý kho', label: 'Quản lý kho', color: '#0d9488', icon: <InventoryIcon fontSize="small" /> },
  { value: 'Lecturer', short: 'Giảng viên', label: 'Giảng viên', color: '#0284c7', icon: <SchoolIcon fontSize="small" /> },
  { value: 'Student', short: 'Sinh viên', label: 'Sinh viên', color: '#059669', icon: <PersonIcon fontSize="small" /> },
]

const ASSIGNABLE_ROLES = SYSTEM_ROLES.filter((role) => role.value !== 'Admin')

export default function Users() {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'

  // State danh sách người dùng & phân trang
  const [users, setUsers] = useState([])
  const [totalItems, setTotalItems] = useState(0)
  const [page, setPage] = useState(0) // 0-indexed cho MUI
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(true)

  // State bộ lọc tìm kiếm
  const [search, setSearch] = useState('')
  const [selectedRole, setSelectedRole] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')

  // State Modal Tạo người dùng
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createSubmitting, setCreateSubmitting] = useState(false)
  const [createClasses, setCreateClasses] = useState([])
  const [loadingCreateClasses, setLoadingCreateClasses] = useState(false)
  const [createForm, setCreateForm] = useState({
    username: '',
    email: '',
    password: '',
    fullName: '',
    phoneNumber: '',
    role: 'LabStaff',
    instructorCode: '',
    academicTitle: 'Giảng viên',
    studentCode: '',
    major: '',
    cohort: '',
    classId: '',
  })
  const [createErrors, setCreateErrors] = useState({})

  // State Modal Chi tiết & Gán Role
  const [roleDialogOpen, setRoleDialogOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState(null)
  const [assignedRoles, setAssignedRoles] = useState([])
  const [roleSubmitting, setRoleSubmitting] = useState(false)

  // State Modal Sửa thông tin user (PUT /api/users/{id})
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [editForm, setEditForm] = useState({
    username: '',
    email: '',
    password: '',
    fullName: '',
    phoneNumber: '',
    studentCode: '',
    isStudent: false,
    role: 'LabStaff',
    isActive: true,
  })
  const [editErrors, setEditErrors] = useState({})
  const [editApiError, setEditApiError] = useState('')
  const [editSubmitting, setEditSubmitting] = useState(false)

  // State Modal Reset mật khẩu tạm (POST /api/users/{id}/reset-password)
  const [resetDialogOpen, setResetDialogOpen] = useState(false)
  const [resetUserTarget, setResetUserTarget] = useState(null)
  const [tempPassword, setTempPassword] = useState('')
  const [resetSubmitting, setResetSubmitting] = useState(false)
  const [resetConfirmUser, setResetConfirmUser] = useState(null)

  // Kích hoạt thủ công (POST /api/users/{id}/activate): Admin đặt mật khẩu tạm, người dùng phải đổi ở lần đăng nhập đầu
  const [activateTarget, setActivateTarget] = useState(null)
  const [activatePassword, setActivatePassword] = useState('')
  const [activateError, setActivateError] = useState('')
  const [activateSubmitting, setActivateSubmitting] = useState(false)

  // Notification Toast
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })

  const showToast = (message, severity = 'success') => {
    setToast({ open: true, message, severity })
  }

  // Tải danh sách người dùng từ API
  const fetchUsers = () => {
    setLoading(true)
    userService
      .getUsers({
        search,
        role: selectedRole,
        page: 1,
        size: 500,
      })
      .then((data) => {
        if (data) {
          setUsers(data.items || [])
          setTotalItems(data.totalCount ?? data.totalItems ?? 0)
        }
      })
      .catch((err) => {
        showToast(err.message, 'error')
      })
      .finally(() => {
        setLoading(false)
      })
  }

  useEffect(() => {
    let ignore = false
    userService
      .getUsers({
        search,
        role: selectedRole,
        page: 1,
        size: 500,
      })
      .then((data) => {
        if (!ignore && data) {
          setUsers(data.items || [])
          setTotalItems(data.totalCount ?? data.totalItems ?? (data.items?.length || 0))
        }
      })
      .catch((err) => {
        if (!ignore) showToast(err.message, 'error')
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [search, selectedRole])

  // Tài khoản vừa được kích hoạt thì cập nhật ngay, không cần tải lại trang
  const reloadQuietly = useCallback(() => {
    userService
      .getUsers({
        search,
        role: selectedRole,
        isActive: selectedStatus === '' ? undefined : selectedStatus === 'active',
        page: 1,
        size: 500,
      })
      .then((data) => {
        if (data) {
          setUsers(data.items || [])
          setTotalItems(data.totalCount ?? data.totalItems ?? (data.items?.length || 0))
        }
      })
      .catch(() => {})
  }, [search, selectedRole, selectedStatus])
  useEntityChanged(reloadQuietly)

  // Xử lý thay đổi trang
  const handleChangePage = (event, newPage) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = (event) => {
    setPageSize(parseInt(event.target.value, 10))
    setPage(0)
  }

  // Mở modal tạo người dùng
  const handleOpenCreateDialog = () => {
    setCreateForm({
      username: '',
      email: '',
      password: '',
      fullName: '',
      phoneNumber: '',
      role: 'LabStaff',
      instructorCode: '',
      academicTitle: 'Giảng viên',
      studentCode: '',
      major: '',
      cohort: '',
      classId: '',
    })
    setCreateErrors({})
    setCreateDialogOpen(true)
    setLoadingCreateClasses(true)
    academicService
      .getClasses()
      .then((list) => setCreateClasses(Array.isArray(list) ? list : []))
      .catch(() => setCreateClasses([]))
      .finally(() => setLoadingCreateClasses(false))
  }

  // Validate form tạo tài khoản
  const validateCreateForm = () => {
    const errors = {}
    const username = createForm.username.trim()
    const email = createForm.email.trim()
    const fullName = createForm.fullName.trim()
    const phone = createForm.phoneNumber.trim()

    if (!username) errors.username = 'Tên đăng nhập không được để trống'
    else if (username.length < 3 || username.length > 50) errors.username = 'Tên đăng nhập phải từ 3 đến 50 ký tự'
    else if (!/^[a-zA-Z0-9._]+$/.test(username)) errors.username = 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm và gạch dưới'

    if (!email) errors.email = 'Email không được để trống'
    else if (email.length > 255) errors.email = 'Email tối đa 255 ký tự'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Email không đúng định dạng'

    if (!createForm.password) errors.password = 'Mật khẩu không được để trống'
    else if (passwordError(createForm.password)) errors.password = passwordError(createForm.password)

    if (!fullName) errors.fullName = 'Họ và tên không được để trống'
    else if (fullName.length > 100) errors.fullName = 'Họ và tên tối đa 100 ký tự'

    if (phone && (phone.length > 15 || !/^\+?[0-9]{8,14}$/.test(phone))) {
      errors.phoneNumber = 'Số điện thoại gồm 8–14 chữ số (có thể bắt đầu bằng +)'
    }

    if (createForm.role === 'Lecturer') {
      const code = createForm.instructorCode.trim()
      if (!code) errors.instructorCode = 'Mã giảng viên không được để trống'
      else if (code.length > 20) errors.instructorCode = 'Mã giảng viên tối đa 20 ký tự'
    }
    if (createForm.role === 'Student') {
      const code = createForm.studentCode.trim()
      if (!code) errors.studentCode = 'Mã sinh viên không được để trống'
      else if (code.length > 20) errors.studentCode = 'Mã sinh viên tối đa 20 ký tự'
      else if (!/^[A-Za-z0-9]+$/.test(code)) errors.studentCode = 'Mã sinh viên chỉ gồm chữ và số'
      if (createForm.cohort.trim().length > 20) errors.cohort = 'Khóa tối đa 20 ký tự'
      if (createForm.major.trim().length > 100) errors.major = 'Chuyên ngành tối đa 100 ký tự'
    }

    setCreateErrors(errors)
    return Object.keys(errors).length === 0
  }

  // Gửi tạo tài khoản
  const handleCreateSubmit = async (e) => {
    e.preventDefault()
    if (!validateCreateForm()) return

    setCreateSubmitting(true)
    try {
      const payload = {
        username: createForm.username.trim(),
        email: createForm.email.trim(),
        password: createForm.password,
        fullName: createForm.fullName.trim(),
        phoneNumber: createForm.phoneNumber.trim() || null,
        role: createForm.role,
        ...(createForm.role === 'Lecturer'
          ? {
              instructorCode: createForm.instructorCode.trim(),
              academicTitle: createForm.academicTitle || null,
            }
          : {}),
        ...(createForm.role === 'Student'
          ? {
              studentCode: createForm.studentCode.trim().toUpperCase(),
              major: createForm.major.trim() || null,
              cohort: createForm.cohort.trim() || null,
              classId: createForm.classId || null,
            }
          : {}),
      }
      await userService.createUser(payload)
      showToast(
        createForm.role === 'Student' && createForm.classId
          ? 'Tạo tài khoản sinh viên và gán vào lớp thành công!'
          : 'Tạo tài khoản mới thành công!',
        'success'
      )
      setCreateDialogOpen(false)
      fetchUsers()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setCreateSubmitting(false)
    }
  }

  // Mở modal xem chi tiết & gán vai trò
  const handleOpenRoleDialog = (user) => {
    setSelectedUser(user)
    setAssignedRoles(user.roles || [])
    setRoleDialogOpen(true)
  }

  // Lưu phân quyền vai trò
  const handleSaveRoles = async () => {
    if (!selectedUser) return
    if (assignedRoles.length === 0) {
      showToast('Người dùng phải có ít nhất 1 vai trò', 'warning')
      return
    }

    setRoleSubmitting(true)
    try {
      await userService.assignRoles(selectedUser.userId, assignedRoles)
      showToast(`Đã cập nhật vai trò cho ${selectedUser.fullName || selectedUser.username}`, 'success')
      setRoleDialogOpen(false)
      fetchUsers()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setRoleSubmitting(false)
    }
  }

  // Validate form sửa người dùng
  const validateEditForm = () => {
    const errors = {}
    const email = editForm.email.trim()
    const fullName = editForm.fullName.trim()
    const phone = editForm.phoneNumber.trim()

    if (!editForm.username.trim()) errors.username = 'Tên đăng nhập không được để trống'
    if (!email) errors.email = 'Email không được để trống'
    else if (email.length > 255) errors.email = 'Email tối đa 255 ký tự'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Email không đúng định dạng'
    if (editForm.password && passwordError(editForm.password)) {
      errors.password = passwordError(editForm.password)
    }
    if (!fullName) errors.fullName = 'Họ và tên không được để trống'
    else if (fullName.length > 100) errors.fullName = 'Họ và tên tối đa 100 ký tự'
    if (phone && (phone.length > 15 || !/^\+?[0-9]{8,14}$/.test(phone))) {
      errors.phoneNumber = 'Số điện thoại gồm 8–14 chữ số (có thể bắt đầu bằng +)'
    }
    if (editForm.isStudent) {
      const code = editForm.studentCode.trim()
      if (!code) errors.studentCode = 'Mã sinh viên không được để trống'
      else if (code.length > 20) errors.studentCode = 'Mã sinh viên tối đa 20 ký tự'
      else if (!/^[A-Za-z0-9]+$/.test(code)) errors.studentCode = 'Mã sinh viên chỉ gồm chữ và số'
    }

    setEditErrors(errors)
    return Object.keys(errors).length === 0
  }

  // Mở modal sửa thông tin người dùng (GET /api/users/{id})
  const handleOpenEditDialog = async (user) => {
    setEditingUser(user)
    setEditErrors({})
    setEditApiError('')
    let target = user
    try {
      const detail = await userService.getUserById(user.userId)
      if (detail) target = detail
    } catch {
      // fallback
    }

    const resolvedRole = (target.roles && target.roles[0]) || (user.roles && user.roles[0]) || 'LabStaff'

    setEditForm({
      username: target.username || user.username || '',
      email: target.email || user.email || '',
      password: '',
      fullName: target.fullName || user.fullName || '',
      phoneNumber: target.phoneNumber || user.phoneNumber || '',
      studentCode: target.studentProfile?.studentCode || user.studentCode || '',
      isStudent: Boolean(target.studentProfile || user.studentCode),
      role: resolvedRole,
      isActive: (target.isActive !== undefined ? target.isActive : user.isActive) !== false,
    })
    setEditDialogOpen(true)
  }

  // Lưu thông tin người dùng cập nhật (PUT /api/users/{id})
  const handleSaveEditUser = async (e) => {
    e.preventDefault()
    if (!editingUser) return
    if (!validateEditForm()) return

    setEditSubmitting(true)
    setEditApiError('')

    const payload = {
      email: editForm.email.trim(),
      fullName: editForm.fullName.trim(),
      phoneNumber: editForm.phoneNumber ? editForm.phoneNumber.trim() : '',
      studentCode: editForm.isStudent ? editForm.studentCode.trim().toUpperCase() : undefined,
      isActive: Boolean(editForm.isActive),
    }

    try {
      await userService.updateUser(editingUser.userId, payload)
      showToast(`Đã cập nhật thông tin người dùng ${editForm.fullName || editingUser.username}!`, 'success')
      setEditDialogOpen(false)
      fetchUsers()
    } catch (err) {
      setEditApiError(err.message || 'Cập nhật người dùng thất bại')
      showToast(err.message, 'error')
    } finally {
      setEditSubmitting(false)
    }
  }

  // Xử lý Admin reset mật khẩu cho người dùng (POST /api/users/{id}/reset-password)
  const handleRequestResetPassword = async (user) => {
    setResetConfirmUser(null)
    setResetUserTarget(user)
    setResetSubmitting(true)
    try {
      const res = await userService.resetPassword(user.userId)
      if (!res?.temporaryPassword) {
        showToast('Không nhận được mật khẩu tạm từ máy chủ, vui lòng thử lại.', 'error')
        return
      }
      setTempPassword(res.temporaryPassword)
      setResetDialogOpen(true)
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setResetSubmitting(false)
    }
  }

  const openActivateDialog = (user) => {
    setActivateTarget(user)
    setActivatePassword(generateTemporaryPassword())
    setActivateError('')
  }

  const handleActivate = async () => {
    const error = passwordError(activatePassword)
    if (error) {
      setActivateError(error)
      return
    }
    setActivateSubmitting(true)
    try {
      await userService.activateUser(activateTarget.userId, activatePassword)
      showToast(`Đã kích hoạt ${activateTarget.fullName || activateTarget.username}. Hãy đưa mật khẩu tạm cho người dùng.`)
      setActivateTarget(null)
      fetchUsers()
    } catch (err) {
      setActivateError(err.message)
    } finally {
      setActivateSubmitting(false)
    }
  }

  // Sao chép mật khẩu tạm vào clipboard
  const handleCopyTempPassword = () => {
    if (tempPassword) {
      navigator.clipboard.writeText(tempPassword)
      showToast('Đã sao chép mật khẩu tạm vào clipboard!', 'success')
    }
  }

  const getRoleShortName = (roleName) => {
    const found = SYSTEM_ROLES.find((r) => r.value.toLowerCase() === (roleName || '').toLowerCase())
    return found ? found.short : roleName
  }

  // Lấy màu badge cho role
  const getRoleBadge = (roleName) => {
    const found = SYSTEM_ROLES.find((r) => r.value.toLowerCase() === (roleName || '').toLowerCase())
    return found ? found.color : '#1F3A5F'
  }
  const getRoleChipColor = (roleName) =>
    isDark && (roleName || '').toLowerCase() === 'student' ? '#4ADE80' : getRoleBadge(roleName)

  const filteredUsers = useMemo(() => {
    if (selectedStatus === 'active') return users.filter((u) => u.isActive)
    if (selectedStatus === 'pending') return users.filter((u) => !u.isActive && u.activationPending)
    if (selectedStatus === 'inactive') return users.filter((u) => !u.isActive && !u.activationPending)
    return users
  }, [users, selectedStatus])

  const userSortAccessors = useMemo(() => ({
    fullName: (u) => u.fullName || u.username || '',
    email: (u) => u.email || '',
    role: (u) => (Array.isArray(u.roles) ? u.roles[0] : u.role) || '',
    status: (u) => (u.isActive ? '2' : u.activationPending ? '1' : '0'),
    lastLoginAt: { get: (u) => u.lastLoginAt || u.lastLogin, type: 'date' },
  }), [])
  const { sortedRows: sortedUsers, getSortProps: getUserSortProps } = useTableSort(filteredUsers, userSortAccessors, {
    defaultBy: null,
    onSortChange: () => setPage(0),
  })
  const safeUserPage = Math.min(page, Math.max(0, Math.ceil(sortedUsers.length / pageSize) - 1))
  const pagedUsers = useMemo(
    () => sortedUsers.slice(safeUserPage * pageSize, (safeUserPage + 1) * pageSize),
    [sortedUsers, safeUserPage, pageSize],
  )
  const activeUserCount = useMemo(() => users.filter((u) => u.isActive).length, [users])
  const pendingActivationCount = useMemo(() => users.filter((u) => !u.isActive && u.activationPending).length, [users])
  const lockedUserCount = useMemo(() => users.filter((u) => !u.isActive && !u.activationPending).length, [users])
  const { tableProps, capture } = useStableTableColumns(pageSize)

  const toggleStatusCard = (nextStatus) => {
    if (!loading) capture()
    setSelectedStatus((prev) => (prev === nextStatus ? '' : nextStatus))
    setPage(0)
  }

  return (
    <PortalLayout
      headerTitle="Quản lý Người dùng & Tài khoản"
      headerSubtitle="Quản lý danh sách tài khoản, trạng thái hoạt động và phân bổ vai trò hệ thống"
    >
      <>
        <SummaryStatCards
          variant="flush"
          showActiveIndicator={false}
          flushValueSize="clamp(20px, 1.8vw, 24px)"
          items={[
            {
              label: 'Tổng tài khoản',
              value: Number(totalItems || users.length).toLocaleString('vi-VN'),
              active: selectedStatus === '',
              onClick: () => {
                if (!loading) capture()
                setSelectedStatus('')
                setPage(0)
              },
            },
            {
              label: 'Đang hoạt động',
              value: activeUserCount.toLocaleString('vi-VN'),
              color: '#1F5E40',
              active: selectedStatus === 'active',
              onClick: () => toggleStatusCard('active'),
            },
            {
              label: 'Chờ kích hoạt',
              value: pendingActivationCount.toLocaleString('vi-VN'),
              color: '#8F5212',
              active: selectedStatus === 'pending',
              onClick: () => toggleStatusCard('pending'),
            },
            {
              label: 'Đã khóa',
              value: lockedUserCount.toLocaleString('vi-VN'),
              color: '#9C3434',
              active: selectedStatus === 'inactive',
              onClick: () => toggleStatusCard('inactive'),
            },
          ]}
        />

        {/* Thanh công cụ tìm kiếm và bộ lọc */}
        <Paper
          elevation={0}
          sx={{
            p: 2.5,
            mb: 3,
            bgcolor: 'background.paper',
            border: '1px solid #e4e6ef',
            borderRadius: 2,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 2,
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            {/* Bộ lọc bên trái */}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, flexGrow: 1, minWidth: 0 }}>
              <TextField
                size="small"
                placeholder="Tìm theo họ tên, email, tên đăng nhập..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(0)
                }}
                sx={{
                  flex: { xs: '1 1 100%', sm: '1 1 200px' },
                  minWidth: { xs: '100%', sm: 180 },
                  maxWidth: { md: 320 },
                  '& .MuiOutlinedInput-root': { borderRadius: 1.5, fontSize: 13 },
                }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ color: '#81899a', fontSize: 20 }} />
                      </InputAdornment>
                    ),
                    endAdornment: search ? (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setSearch('')}>
                          <CloseIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />

              <FormControl size="small" sx={{ minWidth: { xs: 'calc(50% - 6px)', sm: 155 } }}>
                <InputLabel sx={{ fontSize: 13 }}>Vai trò</InputLabel>
                <Select
                  value={selectedRole}
                  label="Vai trò"
                  onChange={(e) => {
                    setSelectedRole(e.target.value)
                    setPage(0)
                  }}
                  sx={{ borderRadius: 1.5, fontSize: 13 }}
                >
                  <MenuItem value="">
                    <em>Tất cả vai trò</em>
                  </MenuItem>
                  {SYSTEM_ROLES.map((r) => (
                    <MenuItem key={r.value} value={r.value} sx={{ fontSize: 13 }}>
                      {r.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <FormControl size="small" sx={{ minWidth: { xs: 'calc(50% - 6px)', sm: 145 } }}>
                <InputLabel sx={{ fontSize: 13 }}>Trạng thái</InputLabel>
                <Select
                  value={selectedStatus}
                  label="Trạng thái"
                  onChange={(e) => {
                    if (!loading) capture()
                    setSelectedStatus(e.target.value)
                    setPage(0)
                  }}
                  sx={{ borderRadius: 1.5, fontSize: 13 }}
                >
                  <MenuItem value="">
                    <em>Tất cả trạng thái</em>
                  </MenuItem>
                  <MenuItem value="active" sx={{ fontSize: 13 }}>
                    Đang hoạt động
                  </MenuItem>
                  <MenuItem value="pending" sx={{ fontSize: 13 }}>
                    Chờ kích hoạt
                  </MenuItem>
                  <MenuItem value="inactive" sx={{ fontSize: 13 }}>
                    Đã khóa
                  </MenuItem>
                </Select>
              </FormControl>

            </Box>

            {/* Nút thêm mới bên phải */}
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={handleOpenCreateDialog}
              sx={{
                bgcolor: isDark ? '#2563EB' : '#1F3A5F',
                border: 'none',
                borderRadius: isDark ? '8px' : 1.5,
                textTransform: 'none',
                fontWeight: 700,
                fontSize: 13,
                px: 2,
                py: 1,
                whiteSpace: 'nowrap',
                flexShrink: 0,
                width: { xs: '100%', sm: 'auto' },
                boxShadow: isDark ? 'none' : undefined,
                '&:hover': {
                  bgcolor: isDark ? '#1D4ED8' : '#004aa6',
                  boxShadow: isDark ? 'none' : undefined,
                },
              }}
            >
              Thêm tài khoản
            </Button>
          </Box>
        </Paper>

        {/* Bảng danh sách người dùng */}
        <Paper
          elevation={0}
          sx={{
            bgcolor: 'background.paper',
            border: '1px solid #e4e6ef',
            borderRadius: 2,
            overflow: 'hidden',
          }}
        >
          {/* Mobile card list để tránh tràn ngang email và cột thao tác trên màn hình nhỏ */}
          <Box sx={{ display: { xs: 'block', md: 'none' } }}>
            {loading ? (
              <Box sx={{ py: 6, textAlign: 'center' }}>
                <CircularProgress size={32} sx={{ color: '#1F3A5F' }} />
                <Typography variant="body2" sx={{ mt: 1.5, color: '#6b7280' }}>
                  Đang tải danh sách người dùng...
                </Typography>
              </Box>
            ) : users.length === 0 ? (
              <Box sx={{ py: 6, textAlign: 'center', px: 2 }}>
                <PersonIcon sx={{ fontSize: 44, color: '#c2c6d6', mb: 1 }} />
                <Typography variant="subtitle2" sx={{ color: 'text.primary', fontWeight: 700 }}>
                  Không tìm thấy người dùng phù hợp
                </Typography>
                <Typography variant="caption" sx={{ color: '#6b7280' }}>
                  Thử điều chỉnh từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc
                </Typography>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                {pagedUsers.map((item, idx) => (
                  <Box
                    key={item.userId}
                    sx={{
                      p: 2,
                      borderBottom: idx < users.length - 1 ? '1px solid #eef0f6' : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 1.25,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                        <Avatar
                          sx={{
                            width: 34,
                            height: 34,
                            bgcolor: getRoleBadge(item.roles?.[0]),
                            fontSize: 13,
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          {(item.fullName || item.username || 'U').charAt(0).toUpperCase()}
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary', fontSize: 13, wordBreak: 'break-word' }}>
                            {item.fullName || 'Chưa cập nhật tên'}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#6b7280', fontSize: 11, display: 'block' }}>
                            @{item.username}{item.studentCode ? ` • MSSV: ${item.studentCode}` : ''}
                          </Typography>
                        </Box>
                      </Box>
                      {item.activationPending ? (
                        <AccountStatusChip account={item} />
                      ) : (
                        <Chip
                          label={item.isActive ? 'Hoạt động' : 'Đã khóa'}
                          size="small"
                          sx={{
                            fontSize: 11,
                            fontWeight: 700,
                            height: 22,
                            flexShrink: 0,
                            bgcolor: item.isActive ? (isDark ? 'rgba(34,197,94,0.14)' : '#ecfdf5') : '#fef2f2',
                            color: item.isActive ? (isDark ? '#4ADE80' : '#059669') : '#ef4444',
                          }}
                        />
                      )}
                    </Box>

                    <Box sx={{ fontSize: 12, color: '#424754', overflowWrap: 'anywhere' }}>
                      <Typography variant="body2" sx={{ fontSize: 12.5, color: 'text.primary', overflowWrap: 'anywhere' }}>
                        {item.email}
                      </Typography>
                      {item.phoneNumber && (
                        <Typography variant="caption" sx={{ color: '#6b7280', fontSize: 11, display: 'block' }}>
                          {item.phoneNumber}
                        </Typography>
                      )}
                    </Box>

                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6 }}>
                      {(item.roles || []).map((r) => {
                        const badgeColor = getRoleChipColor(r)
                        return (
                          <Chip
                            key={r}
                            label={getRoleShortName(r)}
                            size="small"
                            sx={{
                              fontSize: 11,
                              fontWeight: 700,
                              height: 22,
                              bgcolor: `${badgeColor}15`,
                              color: badgeColor,
                              border: `1px solid ${badgeColor}30`,
                            }}
                          />
                        )
                      })}
                    </Box>

                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, pt: 0.25 }}>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<EditIcon sx={{ fontSize: 14 }} />}
                        onClick={() => handleOpenEditDialog(item)}
                        sx={{ borderRadius: 1.5, textTransform: 'none', fontWeight: 700, fontSize: 11, px: 1, minWidth: 0, borderColor: '#e4e6ef', color: 'text.primary' }}
                      >
                        Sửa
                      </Button>
                      {item.activationPending && (
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<ActivateIcon sx={{ fontSize: 14 }} />}
                          onClick={() => openActivateDialog(item)}
                          sx={{ borderRadius: 1.5, textTransform: 'none', fontWeight: 700, fontSize: 11, px: 1, minWidth: 0, borderColor: '#05966940', color: '#059669', bgcolor: '#ecfdf5' }}
                        >
                          Kích hoạt
                        </Button>
                      )}
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<LockResetIcon sx={{ fontSize: 14 }} />}
                        disabled={resetSubmitting && resetUserTarget?.userId === item.userId}
                        onClick={() => setResetConfirmUser(item)}
                        sx={{ borderRadius: 1.5, textTransform: 'none', fontWeight: 700, fontSize: 11, px: 1, minWidth: 0, borderColor: '#f59e0b40', color: '#b45309', bgcolor: '#fffbeb' }}
                      >
                        Đặt lại MK
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<SecurityIcon sx={{ fontSize: 14 }} />}
                        onClick={() => handleOpenRoleDialog(item)}
                        sx={{ borderRadius: 1.5, textTransform: 'none', fontWeight: 700, fontSize: 11, px: 1, minWidth: 0, borderColor: '#1F3A5F30', color: '#1F3A5F', bgcolor: '#1F3A5F08' }}
                      >
                        Vai trò
                      </Button>
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
          </Box>

          <TableContainer sx={{ display: { xs: 'none', md: 'block' }, overflowX: 'auto' }}>
            <StableColumnTable {...tableProps} size="small" sx={{ '& th, & td': { px: { md: 0.9, lg: 1.1 }, py: 1.1 } }}>
              <TableHead sx={{ bgcolor: 'action.hover' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5, color: 'text.secondary', width: 34 }}>#</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5, color: 'text.primary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getUserSortProps('fullName')}>NGƯỜI DÙNG</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5, color: 'text.primary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getUserSortProps('email')}>EMAIL & LIÊN HỆ</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5, color: 'text.primary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getUserSortProps('role')}>VAI TRÒ</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5, color: 'text.primary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getUserSortProps('status')}>TRẠNG THÁI</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5, color: 'text.primary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getUserSortProps('lastLoginAt', 'desc')}>ĐĂNG NHẬP CUỐI</TableSortLabel>
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11.5, color: 'text.primary', whiteSpace: 'nowrap' }}>
                    THAO TÁC
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows columns={7} rows={6} withIconColumn={1} />
                ) : sortedUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                      <PersonIcon sx={{ fontSize: 44, color: 'text.disabled', mb: 1 }} />
                      <Typography variant="subtitle2" sx={{ color: 'text.primary', fontWeight: 700 }}>
                        Không tìm thấy người dùng phù hợp
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        Thử điều chỉnh từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedUsers.map((item, rowIndex) => (
                    <TableRow
                      key={item.userId}
                      hover
                    >
                      <TableCell sx={{ color: 'text.secondary', fontSize: 12.5 }}>
                        {page * pageSize + rowIndex + 1}
                      </TableCell>
                      {/* Cột User Info */}
                      <TableCell sx={{ maxWidth: { md: 165, xl: 220 } }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                          <Avatar
                            sx={{
                              width: 30,
                              height: 30,
                              bgcolor: getRoleBadge(item.roles?.[0]),
                              fontSize: 12,
                              fontWeight: 700,
                              flexShrink: 0,
                            }}
                          >
                            {(item.fullName || item.username || 'U').charAt(0).toUpperCase()}
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Tooltip title={item.fullName || item.username || ''} arrow>
                              <Typography
                                variant="body2"
                                noWrap
                                sx={{ fontWeight: 700, color: 'text.primary', fontSize: 13, lineHeight: 1.35 }}
                              >
                                {item.fullName || item.username || 'Chưa cập nhật tên'}
                              </Typography>
                            </Tooltip>
                          </Box>
                        </Box>
                      </TableCell>

                      {/* Cột Email & SĐT */}
                      <TableCell sx={{ maxWidth: { md: 175, xl: 230 } }}>
                        <Tooltip title={item.email || ''} arrow>
                          <Typography variant="body2" noWrap sx={{ fontSize: 12.5, color: 'text.primary' }}>
                            {item.email}
                          </Typography>
                        </Tooltip>
                        {item.phoneNumber && (
                          <Typography variant="caption" noWrap sx={{ display: 'block', color: '#6b7280', fontSize: 11.5 }}>
                            {item.phoneNumber}
                          </Typography>
                        )}
                      </TableCell>

                      {/* Cột Roles */}
                      <TableCell>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6 }}>
                          {(item.roles || []).map((r) => {
                            const badgeColor = getRoleChipColor(r)
                            return (
                              <Chip
                                key={r}
                                label={getRoleShortName(r)}
                                size="small"
                                sx={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  height: 22,
                                  bgcolor: `${badgeColor}15`,
                                  color: badgeColor,
                                  border: `1px solid ${badgeColor}30`,
                                }}
                              />
                            )
                          })}
                        </Box>
                      </TableCell>

                      {/* Cột Trạng thái */}
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {item.activationPending ? (
                          <AccountStatusChip account={item} />
                        ) : item.isActive ? (
                          <Chip
                            icon={<ActiveIcon sx={{ '&&': { color: isDark ? '#4ADE80' : '#059669', fontSize: 14 } }} />}
                            label="Hoạt động"
                            size="small"
                            sx={{
                              fontSize: 11,
                              fontWeight: 700,
                              height: 22,
                              bgcolor: isDark ? 'rgba(34,197,94,0.14)' : '#ecfdf5',
                              color: isDark ? '#4ADE80' : '#059669',
                            }}
                          />
                        ) : (
                          <Chip
                            icon={<BlockIcon sx={{ '&&': { color: '#ef4444', fontSize: 14 } }} />}
                            label="Đã khóa"
                            size="small"
                            sx={{
                              fontSize: 11,
                              fontWeight: 700,
                              height: 22,
                              bgcolor: '#fef2f2',
                              color: '#ef4444',
                            }}
                          />
                        )}
                      </TableCell>

                      {/* Cột Đăng nhập lần cuối */}
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: 11.5 }}>
                          {item.lastLoginAt
                            ? new Date(item.lastLoginAt).toLocaleString('vi-VN', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Chưa đăng nhập'}
                        </Typography>
                      </TableCell>

                      {/* Cột Thao tác */}
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Box sx={{ display: 'inline-flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.35, '& .MuiIconButton-root': { p: 0.5 } }}>
                          <Tooltip title="Sửa thông tin" arrow>
                            <IconButton
                              size="small"
                              onClick={() => handleOpenEditDialog(item)}
                              sx={{
                                color: isDark ? '#A1A1AA' : '#334155',
                                bgcolor: isDark ? 'transparent' : '#f8fafc',
                                border: isDark ? 'none' : '1px solid #e2e8f0',
                                borderRadius: isDark ? 1 : 1.5,
                                '&:hover': {
                                  bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#eff6ff',
                                  color: isDark ? '#FAFAFA' : '#1F3A5F',
                                  borderColor: isDark ? 'transparent' : '#bfdbfe',
                                },
                              }}
                            >
                              <EditIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                          {item.activationPending && (
                            <Tooltip title="Kích hoạt tài khoản" arrow>
                              <IconButton
                                size="small"
                                onClick={() => openActivateDialog(item)}
                                sx={{
                                  color: isDark ? '#A1A1AA' : '#059669',
                                  bgcolor: isDark ? 'transparent' : '#ecfdf5',
                                  border: isDark ? 'none' : '1px solid #a7f3d0',
                                  borderRadius: isDark ? 1 : 1.5,
                                  '&:hover': {
                                    bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#d1fae5',
                                    color: isDark ? '#FAFAFA' : '#059669',
                                    borderColor: isDark ? 'transparent' : '#059669',
                                  },
                                }}
                              >
                                <ActivateIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="Đặt lại mật khẩu" arrow>
                            <span>
                              <IconButton
                                size="small"
                                disabled={resetSubmitting && resetUserTarget?.userId === item.userId}
                                onClick={() => setResetConfirmUser(item)}
                                sx={{
                                  color: isDark ? '#A1A1AA' : '#b45309',
                                  bgcolor: isDark ? 'transparent' : '#fffbeb',
                                  border: isDark ? 'none' : '1px solid #fde68a',
                                  borderRadius: isDark ? 1 : 1.5,
                                  '&:hover': {
                                    bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#fef3c7',
                                    color: isDark ? '#FAFAFA' : '#b45309',
                                    borderColor: isDark ? 'transparent' : '#d97706',
                                  },
                                }}
                              >
                                <LockResetIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Phân vai trò" arrow>
                            <IconButton
                              size="small"
                              onClick={() => handleOpenRoleDialog(item)}
                              sx={{
                                color: isDark ? '#A1A1AA' : '#1F3A5F',
                                bgcolor: isDark ? 'transparent' : '#eff6ff',
                                border: isDark ? 'none' : '1px solid #bfdbfe',
                                borderRadius: isDark ? 1 : 1.5,
                                '&:hover': {
                                  bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#dbeafe',
                                  color: isDark ? '#FAFAFA' : '#1F3A5F',
                                  borderColor: isDark ? 'transparent' : '#1F3A5F',
                                },
                              }}
                            >
                              <SecurityIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </StableColumnTable>
          </TableContainer>

          {/* Phân trang */}
          <TablePagination
            component="div"
            count={totalItems}
            page={page}
            onPageChange={handleChangePage}
            rowsPerPage={pageSize}
            onRowsPerPageChange={handleChangeRowsPerPage}
            rowsPerPageOptions={[5, 10, 20, 50]}
            labelRowsPerPage="Số dòng mỗi trang:"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} trên ${count !== -1 ? count : `hơn ${to}`}`}
            sx={{ borderTop: '1px solid #f0f2f5' }}
          />
        </Paper>

        {/* Dialog 1: Tạo tài khoản mới */}
        <Dialog
          open={createDialogOpen}
          onClose={() => !createSubmitting && setCreateDialogOpen(false)}
          maxWidth="sm"
          fullWidth
          PaperProps={{ sx: { borderRadius: 2.5 } }}
        >
          <DialogTitle sx={{ fontWeight: 800, fontSize: 16, color: 'text.primary', pb: 1 }}>
            Tạo tài khoản người dùng mới
          </DialogTitle>
          <Divider />
          <Box component="form" onSubmit={handleCreateSubmit} noValidate>
            <DialogContent sx={{ py: 2.5 }}>
              <Typography variant="caption" sx={{ color: '#6b7280', mb: 2, display: 'block' }}>
                Cấp tài khoản cho Cán bộ Lab, Cán bộ kho, Giảng viên hoặc Sinh viên.
              </Typography>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Vai trò gán ban đầu *</InputLabel>
                  <Select
                    value={createForm.role}
                    label="Vai trò gán ban đầu *"
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                  >
                    <MenuItem value="LabStaff">Cán bộ phòng lab</MenuItem>
                    <MenuItem value="InventoryManager">Quản lý kho linh kiện</MenuItem>
                    <MenuItem value="Lecturer">Giảng viên bộ môn</MenuItem>
                    <MenuItem value="Student">Sinh viên</MenuItem>
                  </Select>
                </FormControl>

                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                  <TextField
                    label="Tên đăng nhập *"
                    size="small"
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    error={Boolean(createErrors.username)}
                    helperText={createErrors.username}
                  />
                  <TextField
                    label="Email liên kết *"
                    size="small"
                    type="email"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    error={Boolean(createErrors.email)}
                    helperText={createErrors.email}
                  />
                </Box>

                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                  <TextField
                    label="Họ và tên *"
                    size="small"
                    value={createForm.fullName}
                    onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                    error={Boolean(createErrors.fullName)}
                    helperText={createErrors.fullName}
                  />
                  <TextField
                    label="Số điện thoại"
                    size="small"
                    value={createForm.phoneNumber}
                    onChange={(e) => setCreateForm({ ...createForm, phoneNumber: e.target.value })}
                    error={Boolean(createErrors.phoneNumber)}
                    helperText={createErrors.phoneNumber}
                    slotProps={{ htmlInput: { maxLength: 15 } }}
                  />
                </Box>

                <PasswordField
                  label="Mật khẩu khởi tạo *"
                  size="small"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  error={Boolean(createErrors.password)}
                  helperText={createErrors.password || `Mật khẩu tạm thời để người dùng đăng nhập lần đầu. ${PASSWORD_HINT}`}
                />

                {/* Nếu chọn Giảng viên, bổ sung trường Mã giảng viên & Học hàm */}
                {createForm.role === 'Lecturer' && (
                  <Box
                    sx={{
                      p: 2,
                      bgcolor: '#f0f9ff',
                      borderRadius: 1.5,
                      border: '1px solid #bae6fd',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 1.5,
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: '#0369a1' }}>
                      THÔNG TIN GIẢNG VIÊN (INSTRUCTOR PROFILE)
                    </Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                      <TextField
                        label="Mã giảng viên *"
                        size="small"
                        placeholder="VD: INS089"
                        value={createForm.instructorCode}
                        onChange={(e) => setCreateForm({ ...createForm, instructorCode: e.target.value })}
                        error={Boolean(createErrors.instructorCode)}
                        helperText={createErrors.instructorCode}
                      />
                      <FormControl size="small">
                        <InputLabel>Học hàm / Học vị</InputLabel>
                        <Select
                          value={createForm.academicTitle}
                          label="Học hàm / Học vị"
                          onChange={(e) => setCreateForm({ ...createForm, academicTitle: e.target.value })}
                        >
                          <MenuItem value="Giảng viên">Giảng viên</MenuItem>
                          <MenuItem value="Thạc sĩ">Thạc sĩ</MenuItem>
                          <MenuItem value="Tiến sĩ">Tiến sĩ</MenuItem>
                          <MenuItem value="Phó Giáo sư">Phó Giáo sư</MenuItem>
                          <MenuItem value="Giáo sư">Giáo sư</MenuItem>
                        </Select>
                      </FormControl>
                    </Box>
                  </Box>
                )}

                {/* Nếu chọn Sinh viên, bổ sung MSSV, thông tin tùy chọn & gán lớp */}
                {createForm.role === 'Student' && (
                  <Box
                    sx={{
                      p: 2,
                      bgcolor: '#ecfdf5',
                      borderRadius: 1.5,
                      border: '1px solid #a7f3d0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 1.5,
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: '#047857' }}>
                      THÔNG TIN SINH VIÊN & GÁN LỚP (STUDENT PROFILE)
                    </Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                      <TextField
                        label="Mã sinh viên (MSSV) *"
                        size="small"
                        placeholder="VD: SE180123"
                        value={createForm.studentCode}
                        onChange={(e) => setCreateForm({ ...createForm, studentCode: e.target.value.toUpperCase() })}
                        error={Boolean(createErrors.studentCode)}
                        helperText={createErrors.studentCode}
                      />
                      <TextField
                        label="Khóa (tùy chọn)"
                        size="small"
                        placeholder="VD: K18"
                        value={createForm.cohort}
                        onChange={(e) => setCreateForm({ ...createForm, cohort: e.target.value })}
                        error={Boolean(createErrors.cohort)}
                        helperText={createErrors.cohort}
                        slotProps={{ htmlInput: { maxLength: 20 } }}
                      />
                    </Box>
                    <TextField
                      label="Chuyên ngành (tùy chọn)"
                      size="small"
                      placeholder="VD: Kỹ thuật phần mềm"
                      value={createForm.major}
                      onChange={(e) => setCreateForm({ ...createForm, major: e.target.value })}
                      error={Boolean(createErrors.major)}
                      helperText={createErrors.major}
                      slotProps={{ htmlInput: { maxLength: 100 } }}
                    />
                    <FormControl size="small" fullWidth>
                      <InputLabel>Gán vào lớp (tùy chọn)</InputLabel>
                      <Select
                        value={createForm.classId}
                        label="Gán vào lớp (tùy chọn)"
                        disabled={loadingCreateClasses}
                        onChange={(e) => setCreateForm({ ...createForm, classId: e.target.value })}
                      >
                        <MenuItem value="">
                          <em>Chưa gán lớp ngay (có thể gán sau ở mục Danh sách lớp)</em>
                        </MenuItem>
                        {createClasses.map((cls) => (
                          <MenuItem key={cls.classId} value={cls.classId}>
                            {cls.classCode} — {cls.courseName} ({cls.semesterCode}) · {cls.currentStudents}/{cls.maxStudents} SV
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Box>
                )}
              </Box>
            </DialogContent>

            <Divider />
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button
                onClick={() => setCreateDialogOpen(false)}
                disabled={createSubmitting}
                sx={{ textTransform: 'none', color: '#6b7280' }}
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={createSubmitting}
                startIcon={createSubmitting && <CircularProgress size={16} color="inherit" />}
                sx={{
                  bgcolor: '#1F3A5F',
                  textTransform: 'none',
                  fontWeight: 700,
                  boxShadow: 'none',
                  '&:hover': { bgcolor: '#004aa6' },
                }}
              >
                {createSubmitting ? 'Đang tạo...' : 'Tạo tài khoản'}
              </Button>
            </DialogActions>
          </Box>
        </Dialog>

        {/* Dialog 2: Chi tiết người dùng & Phân vai trò */}
        <OriginDialog
          open={roleDialogOpen}
          onClose={() => !roleSubmitting && setRoleDialogOpen(false)}
          maxWidth="sm"
        >
          <DialogTitle sx={{ fontWeight: 800, fontSize: 16, color: 'text.primary', pb: 1 }}>
            Phân vai trò người dùng
          </DialogTitle>
          <Divider />
          <DialogContent sx={{ py: 2.5 }}>
            {selectedUser && (
              <Box>
                {/* User Info Header */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    p: 2,
                    bgcolor: '#fafbff',
                    borderRadius: 2,
                    border: '1px solid #e4e6ef',
                    mb: 2.5,
                  }}
                >
                  <Avatar
                    sx={{
                      width: 44,
                      height: 44,
                      bgcolor: getRoleBadge(selectedUser.roles?.[0]),
                      fontSize: 16,
                      fontWeight: 700,
                    }}
                  >
                    {(selectedUser.fullName || selectedUser.username || 'U').charAt(0).toUpperCase()}
                  </Avatar>
                  <Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'text.primary' }}>
                      {selectedUser.fullName || selectedUser.username}
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#6b7280', fontSize: 12 }}>
                      {selectedUser.email} • @{selectedUser.username}
                    </Typography>
                  </Box>
                </Box>

                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: '#263247' }}>
                  Chọn các vai trò áp dụng cho tài khoản:
                </Typography>
                <Typography variant="caption" sx={{ color: '#6b7280', mb: 2, display: 'block' }}>
                  Lưu ý: Thao tác này sẽ cập nhật toàn bộ quyền tương ứng của vai trò cho người dùng.
                </Typography>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {ASSIGNABLE_ROLES.map((role) => {
                    const isChecked = assignedRoles.includes(role.value)
                    return (
                      <Paper
                        key={role.value}
                        elevation={0}
                        onClick={() => {
                          if (isChecked) {
                            setAssignedRoles(assignedRoles.filter((r) => r !== role.value))
                          } else {
                            setAssignedRoles([...assignedRoles, role.value])
                          }
                        }}
                        sx={{
                          p: 1.5,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          border: `1.5px solid ${isChecked ? role.color : '#e4e6ef'}`,
                          bgcolor: isChecked ? `${role.color}08` : '#ffffff',
                          borderRadius: 2,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          '&:hover': { borderColor: role.color },
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                          <Checkbox
                            checked={isChecked}
                            size="small"
                            sx={{ color: '#c2c6d6', '&.Mui-checked': { color: role.color } }}
                          />
                          <Box>
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 700,
                                fontSize: 13,
                                color: isChecked ? role.color : 'text.primary',
                              }}
                            >
                              {role.label}
                            </Typography>
                          </Box>
                        </Box>
                        <Chip
                          label={role.value}
                          size="small"
                          sx={{
                            height: 20,
                            fontSize: 11,
                            fontWeight: 800,
                            bgcolor: `${role.color}18`,
                            color: role.color,
                          }}
                        />
                      </Paper>
                    )
                  })}
                </Box>
              </Box>
            )}
          </DialogContent>
          <Divider />
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button
              onClick={() => setRoleDialogOpen(false)}
              disabled={roleSubmitting}
              sx={{ textTransform: 'none', color: '#6b7280' }}
            >
              Hủy bỏ
            </Button>
            <Button
              variant="contained"
              onClick={handleSaveRoles}
              disabled={roleSubmitting}
              startIcon={roleSubmitting && <CircularProgress size={16} color="inherit" />}
              sx={{
                bgcolor: '#1F3A5F',
                textTransform: 'none',
                fontWeight: 700,
                boxShadow: 'none',
                '&:hover': { bgcolor: '#004aa6' },
              }}
            >
              {roleSubmitting ? 'Đang lưu...' : 'Lưu vai trò'}
            </Button>
          </DialogActions>
        </OriginDialog>

        {/* Dialog 3: Sửa thông tin người dùng (PUT /api/users/{id}) */}
        <Dialog
          open={editDialogOpen}
          onClose={() => !editSubmitting && setEditDialogOpen(false)}
          maxWidth="sm"
          fullWidth
          PaperProps={{ sx: { borderRadius: 2.5 } }}
        >
          <DialogTitle sx={{ fontWeight: 800, fontSize: 16, color: 'text.primary', pb: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'text.primary' }}>
                Cập nhật thông tin người dùng
              </Typography>
              <Typography variant="caption" sx={{ color: '#6b7280' }}>
                Tài khoản: <strong>{editingUser?.username}</strong> ({editingUser?.email})
              </Typography>
            </Box>
            <IconButton size="small" onClick={() => setEditDialogOpen(false)} disabled={editSubmitting}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <Divider />
          <Box component="form" onSubmit={handleSaveEditUser} noValidate>
            <DialogContent sx={{ py: 2.5 }}>
              {editApiError && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: 1.5, fontSize: 13 }}>
                  {editApiError}
                </Alert>
              )}

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {/* Vai trò (chỉ đọc — đổi vai trò bằng nút Gán vai trò) */}
                <TextField
                  label="Vai trò hệ thống"
                  size="small"
                  fullWidth
                  disabled
                  value={SYSTEM_ROLES.find((r) => r.value === editForm.role)?.label || editForm.role || '—'}
                  helperText="Để thay đổi vai trò, hãy dùng chức năng Gán vai trò."
                />

                {/* Hàng 2: Grid 2 cột - Username & Email */}
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                  <TextField
                    label="Tên đăng nhập"
                    size="small"
                    value={editForm.username}
                    disabled
                    helperText="Tên đăng nhập không thể thay đổi."
                  />
                  <TextField
                    label="Email liên kết *"
                    size="small"
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    error={Boolean(editErrors.email)}
                    helperText={editErrors.email}
                  />
                </Box>

                {/* Hàng 3: Grid 2 cột - Full Name & Phone Number */}
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                  <TextField
                    label="Họ và tên *"
                    size="small"
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    error={Boolean(editErrors.fullName)}
                    helperText={editErrors.fullName}
                  />
                  <TextField
                    label="Số điện thoại"
                    size="small"
                    value={editForm.phoneNumber}
                    onChange={(e) => setEditForm({ ...editForm, phoneNumber: e.target.value })}
                    error={Boolean(editErrors.phoneNumber)}
                    helperText={editErrors.phoneNumber}
                    slotProps={{ htmlInput: { maxLength: 15 } }}
                  />
                </Box>

                {editForm.isStudent && (
                  <TextField
                    label="Mã sinh viên (MSSV) *"
                    size="small"
                    value={editForm.studentCode}
                    onChange={(e) => setEditForm({ ...editForm, studentCode: e.target.value.toUpperCase() })}
                    error={Boolean(editErrors.studentCode)}
                    helperText={editErrors.studentCode || 'Đổi MSSV không đổi tên đăng nhập.'}
                  />
                )}

                {/* Trạng thái hoạt động */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    p: 1.5,
                    border: '1px solid #e4e6ef',
                    borderRadius: 1.5,
                  }}
                >
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                      Trạng thái hoạt động
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#6b7280' }}>
                      Cho phép người dùng đăng nhập vào hệ thống
                    </Typography>
                  </Box>
                  <Checkbox
                    checked={editForm.isActive}
                    onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                    color="primary"
                  />
                </Box>
              </Box>
            </DialogContent>
            <Divider />
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={() => setEditDialogOpen(false)} disabled={editSubmitting} sx={{ textTransform: 'none', color: '#6b7280' }}>
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={editSubmitting}
                startIcon={editSubmitting && <CircularProgress size={16} color="inherit" />}
                sx={{
                  bgcolor: '#1F3A5F',
                  textTransform: 'none',
                  fontWeight: 700,
                  boxShadow: 'none',
                  '&:hover': { bgcolor: '#004aa6' },
                }}
              >
                {editSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </DialogActions>
          </Box>
        </Dialog>

        {/* Dialog 4: Hiển thị mật khẩu tạm khi Reset mật khẩu (POST /api/users/{id}/reset-password) */}
        <Dialog
          open={resetDialogOpen}
          onClose={() => setResetDialogOpen(false)}
          maxWidth="xs"
          fullWidth
          PaperProps={{ sx: { borderRadius: 2 } }}
        >
          <DialogTitle sx={{ px: 3, pt: 3, pb: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <LockResetIcon sx={{ color: '#f59e0b', fontSize: 24 }} />
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'text.primary' }}>
                Mật khẩu tạm thời
              </Typography>
            </Box>
            <IconButton size="small" onClick={() => setResetDialogOpen(false)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <Divider />
          <DialogContent sx={{ p: 3 }}>
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 1.5, fontSize: 12 }}>
              Mật khẩu tạm chỉ hiển thị <strong>một lần duy nhất</strong>. Admin vui lòng copy và gửi cho người dùng.
            </Alert>
            <Typography variant="caption" sx={{ color: '#6b7280', display: 'block', mb: 0.5 }}>
              Tài khoản được reset: <strong>{resetUserTarget?.fullName || resetUserTarget?.username}</strong>
            </Typography>
            <Paper
              elevation={0}
              sx={{
                p: 2,
                mt: 1.5,
                bgcolor: '#fafbff',
                border: '1.5px dashed #1F3A5F',
                borderRadius: 1.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Typography
                sx={{
                  fontFamily: 'monospace',
                  fontSize: 16,
                  fontWeight: 800,
                  color: '#1F3A5F',
                  letterSpacing: 1.2,
                }}
              >
                {tempPassword}
              </Typography>
              <Button
                size="small"
                variant="outlined"
                startIcon={<ContentCopyIcon fontSize="small" />}
                onClick={handleCopyTempPassword}
                sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 1 }}
              >
                Sao chép
              </Button>
            </Paper>
          </DialogContent>
          <Divider />
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button
              variant="contained"
              onClick={() => setResetDialogOpen(false)}
              sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700 }}
            >
              Đã hiểu &amp; Đóng
            </Button>
          </DialogActions>
        </Dialog>

        {/* Toast thông báo */}
        <Snackbar
          open={toast.open}
          autoHideDuration={4000}
          onClose={() => setToast({ ...toast, open: false })}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        >
          <Alert
            onClose={() => setToast({ ...toast, open: false })}
            severity={toast.severity}
            sx={{ width: '100%', borderRadius: 2 }}
          >
            {toast.message}
          </Alert>
        </Snackbar>
      </>
      <Dialog open={Boolean(resetConfirmUser)} onClose={() => setResetConfirmUser(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>Đặt lại mật khẩu?</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 14, color: '#3d4556', lineHeight: 1.6 }}>
            Mật khẩu hiện tại của <strong>{resetConfirmUser?.fullName || resetConfirmUser?.username}</strong> sẽ
            không dùng được nữa. Hệ thống tạo mật khẩu tạm, bạn cần gửi lại cho người dùng.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => setResetConfirmUser(null)} sx={{ textTransform: 'none' }}>Hủy</Button>
          <Button
            variant="contained"
            color="warning"
            disabled={resetSubmitting}
            onClick={() => handleRequestResetPassword(resetConfirmUser)}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Reset mật khẩu
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(activateTarget)} onClose={() => setActivateTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>Kích hoạt thủ công</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 14, color: '#3d4556', lineHeight: 1.6, mb: 2 }}>
            Kích hoạt <strong>{activateTarget?.fullName || activateTarget?.username}</strong> không cần email.
            Đưa mật khẩu tạm này cho người dùng, họ phải đổi mật khẩu ở lần đăng nhập đầu. Link trong email cũ sẽ hết hiệu lực.
          </Typography>
          <TextField
            fullWidth
            size="small"
            label="Mật khẩu tạm"
            value={activatePassword}
            onChange={(event) => {
              setActivatePassword(event.target.value)
              setActivateError('')
            }}
            error={Boolean(activateError)}
            helperText={activateError || PASSWORD_HINT}
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Sao chép"
                      onClick={() => {
                        navigator.clipboard.writeText(activatePassword)
                        showToast('Đã sao chép mật khẩu tạm.')
                      }}
                    >
                      <ContentCopyIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
          <Button size="small" onClick={() => setActivatePassword(generateTemporaryPassword())} sx={{ mt: 1, textTransform: 'none' }}>
            Tạo mật khẩu khác
          </Button>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => setActivateTarget(null)} sx={{ textTransform: 'none' }}>Hủy</Button>
          <Button
            variant="contained"
            color="success"
            disabled={activateSubmitting}
            onClick={handleActivate}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Kích hoạt
          </Button>
        </DialogActions>
      </Dialog>
    </PortalLayout>
  )
}

/** Mật khẩu tạm dễ đọc: chữ hoa + chữ thường + số, bỏ các ký tự dễ nhầm (0/O, 1/l/I). */
function generateTemporaryPassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnpqrstuvwxyz'
  const digits = '23456789'
  const random = (chars) => {
    const values = new Uint32Array(1)
    window.crypto.getRandomValues(values)
    return chars[values[0] % chars.length]
  }
  let password = random(upper)
  for (let i = 0; i < 5; i += 1) password += random(lower)
  for (let i = 0; i < 4; i += 1) password += random(digits)
  return password
}
