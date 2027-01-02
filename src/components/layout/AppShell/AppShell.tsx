import { useEffect, useState } from 'react'
import { Box, Drawer } from '@mui/material'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { useLabTodoCount } from '../../../hooks/useLabTodoCount'
import { useApprovalCounts } from '../../../hooks/useApprovalCounts'
import ForcePasswordChangeDialog from '../../common/ForcePasswordChangeDialog'
import LogoutConfirmDialog from '../../common/LogoutConfirmDialog'
import { shouldBlockLeave } from '../../../utils/leaveGuard'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { NAV_ITEMS, filterNavItems, getUserRoles, isNavActive } from './navConfig'
import { useSidebarCollapsed } from './useSidebarCollapsed'
import { useSidebarGroups } from './useSidebarGroups'
import type { AppShellProps, NavCounts, NavItem, ShellUser } from './types'
import { SHELL_COLORS, SIDEBAR_WIDTH_COLLAPSED, SIDEBAR_WIDTH_EXPANDED } from './types'

/**
 * AppShell: khung chung (Sidebar + Topbar + vùng nội dung).
 * Menu lọc theo roles/permissions của user từ AuthContext (/api/auth/me).
 */
export default function AppShell({ children, currentRole, currentUser: propUser, activeMenuKey, headerActions, breadcrumbParent, contentMaxWidth = 1440 }: AppShellProps) {
  const { user, logout, hasPermission } = useAuth() as {
    user?: (ShellUser & { mustChangePassword?: boolean }) | null
    logout: () => Promise<void>
    hasPermission: (code: string) => boolean
  }
  const navigate = useNavigate()
  const location = useLocation()
  const { collapsed, setCollapsed } = useSidebarCollapsed()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  // Hỗ trợ override user từ props để demo đúng vai trò trên UI
  const currentUser: ShellUser = propUser || user || ({ roles: [], permissions: [] } as ShellUser)

  const userRoles = getUserRoles(currentUser)
  const labNewOrders = useLabTodoCount(userRoles.includes('LABSTAFF')) as number
  const approvalCounts = useApprovalCounts({
    lecturer: userRoles.includes('LECTURER'),
    inventoryManager: userRoles.includes('INVENTORYMANAGER'),
    student: userRoles.includes('STUDENT'),
  }) as Omit<NavCounts, 'labNewOrders'>
  const counts: NavCounts = { labNewOrders, ...approvalCounts }
  const items = filterNavItems(NAV_ITEMS, currentUser, hasPermission)
  const isActive = (item: NavItem) => isNavActive(item, location.pathname, activeMenuKey)
  const activeGroupPaths = items.filter((item) => item.children?.length && isActive(item)).map((item) => item.path)
  const { openGroups, toggleGroup } = useSidebarGroups(currentUser.userId, activeGroupPaths)

  // Điều hướng, tôn trọng guard rời trang (form chưa lưu)
  const handleNavigate = (item: NavItem) => {
    setMobileOpen(false)
    if (item.path === '#' || shouldBlockLeave(item.path)) return
    navigate(item.path)
  }

  const handleRequestLogout = () => {
    setLogoutConfirmOpen(true)
  }

  const handleCancelLogout = () => {
    if (loggingOut) return
    setLogoutConfirmOpen(false)
  }

  const handleConfirmLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await logout()
    } finally {
      setLoggingOut(false)
      setLogoutConfirmOpen(false)
      navigate('/login', { replace: true })
    }
  }

  // Trang chủ: mục điều hướng đầu tiên mà user được phép thấy (mặc định /dashboard)
  const homePath = items[0]?.path && items[0].path !== '#' ? items[0].path : '/dashboard'
  const handleGoHome = () => {
    setMobileOpen(false)
    if (shouldBlockLeave(homePath)) return
    navigate(homePath)
  }
  const [loginSweepActive, setLoginSweepActive] = useState(() => {
    try {
      if (sessionStorage.getItem('sk_login_sweep') === '1') {
        sessionStorage.removeItem('sk_login_sweep')
        return true
      }
    } catch {
      // ignore storage errors
    }
    return false
  })

  useEffect(() => {
    if (!loginSweepActive) return
    const timer = window.setTimeout(() => setLoginSweepActive(false), 620)
    return () => window.clearTimeout(timer)
  }, [loginSweepActive])

  const sidebarWidth = collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {loginSweepActive && (
        <Box
          aria-hidden="true"
          sx={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            pointerEvents: 'none',
            background: 'linear-gradient(90deg, #09090B 0%, #121215 88%, #18181B 100%)',
            borderLeft: '2px solid rgba(96, 165, 250, 0.7)',
            willChange: 'transform',
            '@keyframes skLoginSweepOut': {
              from: { transform: 'translate3d(0%, 0, 0)' },
              to: { transform: 'translate3d(100%, 0, 0)' },
            },
            animation: 'skLoginSweepOut 560ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
          }}
        />
      )}
      {/* Mobile: drawer luôn mở rộng */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': { width: SIDEBAR_WIDTH_EXPANDED, boxSizing: 'border-box', overflow: 'hidden' },
        }}
      >
        <Sidebar
          variant="mobile"
          collapsed={false}
          items={items}
          counts={counts}
          isActive={isActive}
          openGroups={openGroups}
          onToggleGroup={toggleGroup}
          onNavigate={handleNavigate}
          onToggleCollapsed={() => setMobileOpen(false)}
          homePath={homePath}
          onGoHome={handleGoHome}
          onCloseMobile={() => setMobileOpen(false)}
        />
      </Drawer>

      {/* Desktop: sidebar cố định; wrapper giữ chỗ để nội dung co giãn theo */}
      <Box
        component="aside"
        sx={{
          width: sidebarWidth,
          flexShrink: 0,
          display: { xs: 'none', md: 'block' },
          transition: 'width 0.2s ease',
        }}
      >
        <Box sx={{ position: 'fixed', top: 0, bottom: 0, zIndex: 20 }}>
          <Sidebar
            variant="desktop"
            collapsed={collapsed}
            items={items}
            counts={counts}
            isActive={isActive}
            openGroups={openGroups}
            onToggleGroup={toggleGroup}
            onNavigate={handleNavigate}
            onToggleCollapsed={() => setCollapsed(!collapsed)}
            homePath={homePath}
            onGoHome={handleGoHome}
          />
        </Box>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: '100vh', overflowX: 'clip' }}>
        <Topbar
          user={currentUser}
          currentRole={currentRole}
          navItems={items}
          headerActions={headerActions}
          breadcrumbParent={breadcrumbParent}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onGoProfile={() => navigate('/profile')}
          onLogout={handleRequestLogout}
        />
        <Box
          key={location.pathname}
          sx={{
            bgcolor: 'background.default',
            px: { xs: 1.5, sm: 2.5 },
            py: { xs: 2, sm: 2.5, md: 3 },
            flexGrow: 1,
            width: '100%',
            minWidth: 0,
            boxSizing: 'border-box',
            animation: 'skPageEnter 180ms ease-out',
            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
          }}
        >
          <Box sx={{ display: 'flow-root', width: '100%', maxWidth: contentMaxWidth, minWidth: 0, mx: 'auto' }}>
            {children}
          </Box>
        </Box>
      </Box>

      {user?.mustChangePassword && <ForcePasswordChangeDialog onLogout={handleRequestLogout} />}
      <LogoutConfirmDialog
        open={logoutConfirmOpen}
        loading={loggingOut}
        onCancel={handleCancelLogout}
        onConfirm={handleConfirmLogout}
      />
    </Box>
  )
}
