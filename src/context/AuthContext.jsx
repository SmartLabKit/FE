/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { authService } from '../services/authService'

// Hàm chuẩn hóa thông tin người dùng từ Backend DTO sang Frontend User Object
export function normalizeUser(rawUser) {
  if (!rawUser) return null

  const roles = Array.isArray(rawUser.roles) ? rawUser.roles : []
  const primaryRole = roles[0] || ''
  const roleUpper = primaryRole.toUpperCase()

  let defaultRoute = '/class-setup'
  let avatarBg = '#0058be'
  let badgeColor = '#0058be'

  if (roleUpper === 'ADMIN') {
    defaultRoute = '/class-setup/admin/semesters'
    avatarBg = '#0058be'
    badgeColor = '#0058be'
  } else if (roleUpper === 'LECTURER') {
    defaultRoute = '/class-setup/lecturer/classes'
    avatarBg = '#0284c7'
    badgeColor = '#0284c7'
  } else if (roleUpper === 'STUDENT') {
    defaultRoute = '/class-setup/student/groups'
    avatarBg = '#059669'
    badgeColor = '#059669'
  } else if (roleUpper === 'LABSTAFF') {
    defaultRoute = '/class-setup/admin/components'
    avatarBg = '#7c3aed'
    badgeColor = '#7c3aed'
  } else if (roleUpper === 'INVENTORYMANAGER') {
    defaultRoute = '/class-setup/admin/stock-receipts'
    avatarBg = '#0d9488'
    badgeColor = '#0d9488'
  }

  return {
    ...rawUser,
    userId: rawUser.userId || rawUser.id,
    name: rawUser.fullName || rawUser.name || rawUser.username || 'Người dùng',
    fullName: rawUser.fullName || rawUser.name || 'Người dùng',
    email: rawUser.email || '',
    username: rawUser.username || '',
    roleLabel: roleUpper,
    roles,
    permissions: Array.isArray(rawUser.permissions) ? rawUser.permissions : [],
    avatarBg,
    badgeColor,
    defaultRoute,
  }
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('smartlabkit_user')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        return normalizeUser(parsed)
      } catch (e) {
        console.error('Failed to parse saved user', e)
      }
    }
    return null
  })

  const [loading, setLoading] = useState(false)

  // Đồng bộ user vào localStorage
  useEffect(() => {
    if (user) {
      localStorage.setItem('smartlabkit_user', JSON.stringify(user))
    } else {
      localStorage.removeItem('smartlabkit_user')
      localStorage.removeItem('smartlabkit_token')
    }
  }, [user])

  // Lấy thông tin user hiện tại nếu có token trên máy
  useEffect(() => {
    const token = localStorage.getItem('smartlabkit_token')
    if (token && !user) {
      authService
        .getMe()
        .then((fetchedUser) => {
          if (fetchedUser) {
            setUser(normalizeUser(fetchedUser))
          }
        })
        .catch(() => {
          // Nếu không lấy được, giữ nguyên tài khoản hiện tại
        })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Đăng nhập kết nối API
  const login = async (identifier, password) => {
    setLoading(true)
    try {
      const result = await authService.login({ identifier, password })
      if (result && result.user) {
        const normalized = normalizeUser(result.user)
        setUser(normalized)
        return { success: true, user: normalized }
      }
      return { success: false, error: 'Không nhận được dữ liệu người dùng' }
    } catch (err) {
      return { success: false, error: err.message || 'Đăng nhập không thành công' }
    } finally {
      setLoading(false)
    }
  }

  // Cập nhật thông tin người dùng trong state
  const updateUser = useCallback((updatedData) => {
    setUser((prev) => {
      const merged = { ...prev, ...updatedData }
      return normalizeUser(merged)
    })
  }, [])

  // Kiểm tra quyền (Permission)
  const hasPermission = useCallback(
    (permissionCode) => {
      if (!user) return false
      // Admin luôn có toàn quyền
      if (user.roles?.includes('Admin') || user.roleLabel === 'ADMIN') return true
      return user.permissions?.includes(permissionCode) || false
    },
    [user]
  )

  // Kiểm tra vai trò (Role)
  const hasRole = useCallback(
    (roleName) => {
      if (!user) return false
      return user.roles?.some((r) => r.toLowerCase() === roleName.toLowerCase()) || false
    },
    [user]
  )

  // Đăng xuất gọi POST /api/auth/logout và giải phóng phiên
  const logout = async () => {
    try {
      await authService.logout()
    } catch (e) {
      console.warn('Lỗi khi đăng xuất:', e)
    } finally {
      setUser(null)
      localStorage.removeItem('smartlabkit_user')
      localStorage.removeItem('smartlabkit_token')
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        updateUser,
        hasPermission,
        hasRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
