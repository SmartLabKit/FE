import { useState, useEffect, useMemo } from 'react'
import {
  Box,
  Chip,
  Container,
  Divider,
  InputAdornment,
  Paper,
  Switch,
  TextField,
  Typography,
  CircularProgress,
  Snackbar,
  Alert,
  Tooltip,
  useTheme,
} from '@mui/material'
import {
  Search as SearchIcon,
  Shield as ShieldIcon,
  LockOutlined as LockIcon,
  Group as GroupIcon,
  Key as KeyIcon,
} from '@mui/icons-material'
import PortalLayout from '../../components/layout/PortalLayout'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import { rolePermissionService } from '../../services/rolePermissionService'

// Màu & tên tiếng Việt cho các vai trò
const ROLE_COLORS = {
  Admin: '#1F3A5F',
  LabStaff: '#7c3aed',
  InventoryManager: '#0d9488',
  Lecturer: '#0284c7',
  Student: '#059669',
}

const ROLE_LABELS = {
  Admin: 'Quản trị viên',
  LabStaff: 'Nhân viên Lab',
  InventoryManager: 'Quản lý kho',
  Lecturer: 'Giảng viên',
  Student: 'Sinh viên',
}

const getRoleLabel = (name) => ROLE_LABELS[name] || name

// Nhãn tiếng Việt cho từng phân hệ quyền hạn
const MODULE_LABELS = {
  Academic: 'Học vụ & Lớp học',
  Audit: 'Nhật ký hệ thống',
  Identity: 'Tài khoản & Phân quyền',
  Borrowing: 'Mượn trả thiết bị',
  Inventory: 'Kho & Linh kiện',
  Issue: 'Báo cáo sự cố',
  IssueReport: 'Báo cáo sự cố',
  Project: 'Đề tài & Nhóm',
  Report: 'Báo cáo & Thống kê',
  Role: 'Vai trò & Quyền',
  Setting: 'Cài đặt hệ thống',
  SystemSetting: 'Cài đặt hệ thống',
  System: 'Hệ thống',
  User: 'Người dùng',
}

const getModuleLabel = (mod) => MODULE_LABELS[mod] || mod

export default function Roles() {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'

  const [roles, setRoles] = useState([])
  const [permissions, setPermissions] = useState([])
  const [selectedRoleId, setSelectedRoleId] = useState(null)
  const [roleDetail, setRoleDetail] = useState(null)

  const [loadingRoles, setLoadingRoles] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [togglingCode, setTogglingCode] = useState(null)

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedModule, setSelectedModule] = useState('ALL')

  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })

  const showToast = (message, severity = 'success') => {
    setToast({ open: true, message, severity })
  }

  useEffect(() => {
    let ignore = false
    Promise.all([
      rolePermissionService.getRoles(),
      rolePermissionService.getPermissions(),
    ])
      .then(([rolesData, permsData]) => {
        if (!ignore) {
          setRoles(rolesData || [])
          setPermissions(permsData || [])
          if (rolesData && rolesData.length > 0) {
            setSelectedRoleId((prev) => prev || rolesData[0].roleId)
          }
        }
      })
      .catch((err) => {
        if (!ignore) showToast(err.message, 'error')
      })
      .finally(() => {
        if (!ignore) setLoadingRoles(false)
      })

    return () => {
      ignore = true
    }
  }, [])

  // Tải chi tiết role khi thay đổi vai trò được chọn
  useEffect(() => {
    if (!selectedRoleId) return

    let isMounted = true

    rolePermissionService
      .getRoleById(selectedRoleId)
      .then((detail) => {
        if (isMounted) setRoleDetail(detail)
      })
      .catch((err) => {
        if (isMounted) showToast(err.message, 'error')
      })
      .finally(() => {
        if (isMounted) setLoadingDetail(false)
      })

    return () => {
      isMounted = false
    }
  }, [selectedRoleId])

  // Xử lý bật / tắt permission cho vai trò
  const handleTogglePermission = async (permCode, currentAssigned) => {
    if (!selectedRoleId || togglingCode) return

    // Quy định: Role Admin bị khóa, không sửa được
    if (selectedRole?.roleName === 'Admin') {
      showToast('Vai trò Admin được khóa cố định nhằm đảm bảo an toàn hệ thống, không thể chỉnh sửa quyền.', 'warning')
      return
    }

    setTogglingCode(permCode)
    try {
      let updatedRole
      if (currentAssigned) {
        // Gỡ bỏ quyền: DELETE /api/roles/{id}/permissions/{code}
        updatedRole = await rolePermissionService.removePermission(selectedRoleId, permCode)
        showToast(`Đã gỡ quyền ${permCode} khỏi vai trò`, 'info')
      } else {
        // Thêm quyền: POST /api/roles/{id}/permissions/{code}
        updatedRole = await rolePermissionService.addPermission(selectedRoleId, permCode)
        showToast(`Đã cấp quyền ${permCode} cho vai trò`, 'success')
      }

      setRoleDetail(updatedRole)

      // Cập nhật lại số lượng permission ở danh sách roles bên trái
      setRoles((prev) =>
        prev.map((r) =>
          r.roleId === selectedRoleId
            ? { ...r, permissionCount: updatedRole.permissions?.length || r.permissionCount }
            : r
        )
      )
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setTogglingCode(null)
    }
  }

  // Danh sách các Module duy nhất
  const modules = useMemo(() => {
    const set = new Set(permissions.map((p) => p.module || 'Khác'))
    return ['ALL', ...Array.from(set)]
  }, [permissions])

  // Lọc quyền theo từ khóa tìm kiếm và module
  const filteredPermissions = useMemo(() => {
    return permissions.filter((p) => {
      const matchModule = selectedModule === 'ALL' || p.module === selectedModule
      const matchSearch =
        !searchTerm ||
        p.permissionCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.permissionName.toLowerCase().includes(searchTerm.toLowerCase())
      return matchModule && matchSearch
    })
  }, [permissions, selectedModule, searchTerm])

  // Gom nhóm quyền theo Module
  const groupedPermissions = useMemo(() => {
    const groups = {}
    filteredPermissions.forEach((p) => {
      const m = p.module || 'Hệ thống'
      if (!groups[m]) groups[m] = []
      groups[m].push(p)
    })
    return groups
  }, [filteredPermissions])

  const selectedRole = roles.find((r) => r.roleId === selectedRoleId) || roleDetail

  // Tập hợp mã quyền đã gán cho role hiện tại, đúng như backend trả về
  const assignedCodes = useMemo(() => {
    if (!roleDetail || !roleDetail.permissions) return new Set()
    return new Set(roleDetail.permissions.map((p) => p.permissionCode))
  }, [roleDetail])

  const activeColor = isDark
    ? '#60A5FA'
    : selectedRole ? ROLE_COLORS[selectedRole.roleName] || '#1F3A5F' : '#1F3A5F'
  const activeTint = isDark ? 'rgba(59,130,246,0.14)' : `${activeColor}14`

  return (
    <PortalLayout
      headerTitle="Phân quyền & Vai trò hệ thống"
      headerSubtitle="Cấu hình danh mục quyền hạn chi tiết cho từng nhóm vai trò trong SmartLabKit"
    >
      <Container maxWidth="xl" disableGutters sx={{ py: 1 }}>
        <SummaryStatCards
          variant="flush"
          columns={3}
          showActiveIndicator={false}
          flushValueSize="clamp(20px, 1.8vw, 24px)"
          items={[
            { label: 'Tổng vai trò', value: roles.length.toLocaleString('vi-VN') },
            { label: 'Tổng quyền hệ thống', value: permissions.length.toLocaleString('vi-VN'), color: '#245B8E' },
            {
              label: 'Quyền của vai trò đang chọn',
              value: Number(roleDetail?.permissions?.length ?? 0).toLocaleString('vi-VN'),
              color: '#1F5E40',
            },
          ]}
        />

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '290px minmax(0, 1fr)' }, gap: 2.5, alignItems: 'start' }}>
          {/* CỘT BÊN TRÁI: DANH SÁCH CÁC VAI TRÒ */}
          <Paper
            elevation={0}
            sx={{
              p: 1.5,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2,
              position: { lg: 'sticky' },
              top: { lg: 76 },
              maxHeight: { lg: 'calc(100vh - 92px)' },
              overflowY: { lg: 'auto' },
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.25 }}>
              <ShieldIcon sx={{ color: isDark ? '#60A5FA' : '#1F3A5F', fontSize: 19 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 800, color: 'text.primary', fontSize: 14.5 }}>
                Nhóm vai trò ({roles.length})
              </Typography>
            </Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1.25 }}>
              Chọn vai trò để xem và bật/tắt quyền hạn
            </Typography>

            {loadingRoles ? (
              <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={26} />
              </Box>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                {roles.map((role) => {
                  const isSelected = role.roleId === selectedRoleId
                  const color = ROLE_COLORS[role.roleName] || '#1F3A5F'
                  const displayColor = isSelected && isDark ? '#60A5FA' : color
                  const displayCount = role.permissionCount ?? (role.permissions ? role.permissions.length : 0)

                  return (
                    <Box
                      key={role.roleId}
                      onClick={() => setSelectedRoleId(role.roleId)}
                      sx={{
                        px: 1.25,
                        py: 1,
                        cursor: 'pointer',
                        borderRadius: 1.5,
                        border: '1.5px solid',
                        borderColor: isSelected ? displayColor : 'divider',
                        bgcolor: isSelected ? (isDark ? activeTint : `${color}14`) : 'background.paper',
                        transition: 'all 0.15s ease',
                        '&:hover': {
                          borderColor: displayColor,
                          bgcolor: isSelected ? (isDark ? 'rgba(59,130,246,0.20)' : `${color}1c`) : 'action.hover',
                        },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.25 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85, minWidth: 0 }}>
                          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: displayColor, flexShrink: 0 }} />
                          <Typography
                            variant="subtitle2"
                            noWrap
                            sx={{ fontWeight: 700, color: isSelected && isDark ? '#FAFAFA' : isSelected ? color : 'text.primary', fontSize: 13 }}
                          >
                            {getRoleLabel(role.roleName)}
                          </Typography>
                        </Box>
                        {role.roleName === 'Admin' && (
                          <LockIcon sx={{ fontSize: 14, color: 'text.secondary', flexShrink: 0 }} />
                        )}
                      </Box>

                      <Typography
                        variant="caption"
                        title={role.description || ''}
                        sx={{
                          color: 'text.secondary',
                          fontSize: 11.5,
                          lineHeight: 1.35,
                          display: '-webkit-box',
                          WebkitLineClamp: 1,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          mb: 0.65,
                        }}
                      >
                        {role.description || 'Chưa có mô tả chi tiết'}
                      </Typography>

                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pt: 0.5, borderTop: '1px dashed', borderColor: 'divider' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <GroupIcon sx={{ fontSize: 13, color: 'text.secondary' }} />
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: 11.5 }}>
                            {role.userCount || 0} tài khoản
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <KeyIcon sx={{ fontSize: 13, color: displayColor }} />
                          <Typography variant="caption" sx={{ color: displayColor, fontWeight: 700, fontSize: 11.5 }}>
                            {displayCount} quyền
                          </Typography>
                        </Box>
                      </Box>
                    </Box>
                  )
                })}
              </Box>
            )}
          </Paper>

          {/* CỘT BÊN PHẢI: MA TRẬN QUYỀN HẠN CỦA VAI TRÒ ĐƯỢC CHỌN */}
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2,
              minHeight: 520,
              minWidth: 0,
            }}
          >
            {selectedRole && (
              <Box
                sx={{
                  pb: 2,
                  mb: 2,
                  borderBottom: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9'}`,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 2,
                }}
              >
                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: 'text.primary', fontSize: 18 }}>
                      {getRoleLabel(selectedRole.roleName)}
                    </Typography>
                    <Chip
                      label={`${assignedCodes.size}/${permissions.length} quyền đang bật`}
                      size="small"
                      sx={{
                        fontWeight: 700,
                        fontSize: 11.5,
                        height: 22,
                        bgcolor: activeTint,
                        color: isDark ? '#60A5FA' : activeColor,
                      }}
                    />
                    {selectedRole.roleName === 'Admin' && (
                      <Chip
                        icon={<LockIcon sx={{ fontSize: 13 }} />}
                        label="Mặc định toàn quyền"
                        size="small"
                        variant="outlined"
                        sx={{
                          fontSize: 11,
                          height: 22,
                          color: isDark ? '#E4E4E7' : '#64748b',
                          borderColor: isDark ? 'rgba(255,255,255,0.16)' : '#cbd5e1',
                        }}
                      />
                    )}
                  </Box>
                  <Typography variant="body2" sx={{ color: isDark ? 'text.secondary' : '#64748b', fontSize: 12.5, mt: 0.4 }}>
                    {selectedRole.description}
                  </Typography>
                </Box>

                <TextField
                  size="small"
                  placeholder="Tìm tên hoặc mã quyền..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  sx={{
                    width: { xs: '100%', sm: 240 },
                    '& .MuiOutlinedInput-root': { borderRadius: 1.5, fontSize: 12.5 },
                  }}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon sx={{ color: '#94a3b8', fontSize: 18 }} />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Box>
            )}

            {/* Bộ lọc phân hệ */}
            <Box
              sx={{
                display: 'flex',
                flexWrap: isDark ? 'wrap' : 'nowrap',
                gap: isDark ? 1 : 0.75,
                mb: 2.5,
                pb: isDark ? 0 : 0.5,
                overflowX: isDark ? 'visible' : 'auto',
                '&::-webkit-scrollbar': { height: 4 },
              }}
            >
              {modules.map((mod) => {
                const isModActive = selectedModule === mod
                const count = mod === 'ALL' ? permissions.length : permissions.filter((p) => (p.module || 'Khác') === mod).length
                return (
                  <Chip
                    key={mod}
                    size="small"
                    label={`${mod === 'ALL' ? 'Tất cả' : getModuleLabel(mod)} (${count})`}
                    onClick={() => setSelectedModule(mod)}
                    clickable
                    sx={{
                      flexShrink: 0,
                      fontSize: 12,
                      fontWeight: isModActive ? 700 : 500,
                      bgcolor: isModActive
                        ? (isDark ? '#2563EB' : activeColor)
                        : (isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9'),
                      color: isModActive ? '#FFFFFF' : (isDark ? '#E4E4E7' : '#475569'),
                      border: isModActive
                        ? 'none'
                        : `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'transparent'}`,
                      '&:hover': {
                        bgcolor: isModActive
                          ? (isDark ? '#1D4ED8' : activeColor)
                          : (isDark ? 'rgba(255,255,255,0.10)' : '#e2e8f0'),
                      },
                    }}
                  />
                )
              })}
            </Box>

            {/* Danh sách quyền gom nhóm gọn gàng theo phân hệ */}
            {loadingDetail ? (
              <Box sx={{ py: 8, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <CircularProgress size={30} sx={{ color: activeColor }} />
                <Typography variant="body2" sx={{ mt: 1.5, color: '#64748b' }}>
                  Đang tải danh sách quyền...
                </Typography>
              </Box>
            ) : Object.keys(groupedPermissions).length === 0 ? (
              <Box sx={{ py: 8, textAlign: 'center' }}>
                <Typography variant="subtitle2" sx={{ color: 'text.primary', fontWeight: 700 }}>
                  Không tìm thấy quyền nào phù hợp
                </Typography>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {Object.entries(groupedPermissions).map(([modName, perms]) => {
                  const enabledInModule = perms.filter((p) => assignedCodes.has(p.permissionCode)).length
                  return (
                    <Paper
                      key={modName}
                      elevation={0}
                      sx={{
                        border: '1px solid #e2e8f0',
                        borderRadius: 2,
                        overflow: 'hidden',
                      }}
                    >
                      <Box
                        sx={{
                          px: 2,
                          py: 1.1,
                          bgcolor: 'action.hover',
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Typography sx={{ fontWeight: 700, fontSize: 12.5, color: 'text.primary' }}>
                          {getModuleLabel(modName)}
                        </Typography>
                        <Typography
                          sx={{
                            px: isDark ? 0.75 : 0,
                            py: isDark ? 0.25 : 0,
                            borderRadius: isDark ? 1 : 0,
                            fontSize: 11.5,
                            fontWeight: 600,
                            color: enabledInModule > 0 ? (isDark ? '#60A5FA' : activeColor) : '#94a3b8',
                            bgcolor: isDark && enabledInModule > 0 ? activeTint : 'transparent',
                          }}
                        >
                          {enabledInModule}/{perms.length} đang bật
                        </Typography>
                      </Box>

                      <Box>
                        {perms.map((p, idx) => {
                          const isAssigned = assignedCodes.has(p.permissionCode)
                          const isProcessing = togglingCode === p.permissionCode
                          const isAdminRole = selectedRole?.roleName === 'Admin'

                          return (
                            <Box key={p.permissionId || p.permissionCode}>
                              {idx > 0 && <Divider />}
                              <Box
                                onClick={() => {
                                  if (!isAdminRole && !togglingCode) {
                                    handleTogglePermission(p.permissionCode, isAssigned)
                                  }
                                }}
                                sx={{
                                  px: 2,
                                  py: 1.25,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 2,
                                  cursor: isAdminRole ? 'default' : 'pointer',
                                  bgcolor: isAssigned ? `${activeColor}0c` : 'background.paper',
                                  transition: 'background-color 0.12s ease',
                                  '&:hover': isAdminRole ? {} : { bgcolor: 'action.hover' },
                                }}
                              >
                                <Box sx={{ minWidth: 0 }}>
                                  <Typography sx={{ fontWeight: 600, fontSize: 13.5, color: 'text.primary' }}>
                                    {p.permissionName}
                                  </Typography>
                                  <Typography sx={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8', mt: 0.15 }}>
                                    {p.permissionCode}
                                  </Typography>
                                </Box>

                                <Box sx={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                                  {isProcessing ? (
                                    <CircularProgress size={18} sx={{ color: activeColor }} />
                                  ) : (
                                    <Tooltip title={isAdminRole ? 'Vai trò Admin mặc định toàn quyền' : (isAssigned ? 'Nhấn để tắt quyền' : 'Nhấn để bật quyền')}>
                                      <span>
                                        <Switch
                                          size="small"
                                          checked={isAssigned}
                                          disabled={isAdminRole || Boolean(togglingCode)}
                                          onChange={() => handleTogglePermission(p.permissionCode, isAssigned)}
                                          sx={{
                                            '& .MuiSwitch-switchBase.Mui-checked': {
                                              color: activeColor,
                                            },
                                            '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                              backgroundColor: activeColor,
                                            },
                                          }}
                                        />
                                      </span>
                                    </Tooltip>
                                  )}
                                </Box>
                              </Box>
                            </Box>
                          )
                        })}
                      </Box>
                    </Paper>
                  )
                })}
              </Box>
            )}
          </Paper>
        </Box>

        {/* Thông báo Toast */}
        <Snackbar
          open={toast.open}
          autoHideDuration={3500}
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
      </Container>
    </PortalLayout>
  )
}
