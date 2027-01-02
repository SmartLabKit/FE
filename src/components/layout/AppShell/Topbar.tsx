import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Avatar, Box, Chip, Divider, IconButton, Menu, MenuItem, Tooltip, Typography } from '@mui/material'
import {
  AccountCircle as AccountCircleIcon,
  DarkModeOutlined as DarkModeIcon,
  LightModeOutlined as LightModeIcon,
  Logout as LogoutIcon,
  Menu as MenuIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import { useBreadcrumb } from '../../../context/BreadcrumbContext'
import { useColorMode } from '../../../context/ColorModeContext.jsx'
import { shouldBlockLeave } from '../../../utils/leaveGuard'
import NotificationMenu from '../NotificationMenu'
import CommandSearchDialog from './CommandSearchDialog'
import { resolveBreadcrumb, type BreadcrumbItem } from './breadcrumbConfig'
import { getRoleLabel } from './roleLabels'
import type { NavItem, ShellUser } from './types'
import { SHELL_COLORS, TOPBAR_HEIGHT } from './types'

interface TopbarProps {
  user: ShellUser
  currentRole?: string
  navItems?: NavItem[]
  headerActions?: ReactNode
  breadcrumbParent?: BreadcrumbItem
  onOpenMobileMenu: () => void
  onGoProfile: () => void
  onLogout: () => void
}

/** Style chung cho các mục trong menu tài khoản. */
const menuItemSx = { minHeight: 40, px: 1.5, gap: 1.5, borderRadius: '8px', fontSize: 14, fontWeight: 500 } as const

/** Topbar: hiển thị Breadcrumb ngữ cảnh động bên trái và thông báo + tài khoản bên phải. */
export default function Topbar({ user, currentRole, navItems = [], headerActions, breadcrumbParent, onOpenMobileMenu, onGoProfile, onLogout }: TopbarProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { subLabel, meta } = useBreadcrumb()
  const { mode, toggleColorMode } = useColorMode()
  const closeMenu = () => setAnchor(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
  const isDark = mode === 'dark'
  const initial = user.name ? user.name.charAt(0).toUpperCase() : 'U'
  const rawBadgeColor = user.badgeColor || SHELL_COLORS.primary
  const isBrandBadge = rawBadgeColor.toUpperCase() === '#0B4F96' || rawBadgeColor.toUpperCase() === '#1F3A5F'
  const badgeColor = isDark && isBrandBadge ? '#60A5FA' : rawBadgeColor
  const isBrandAvatar = (user.avatarBg || '').toUpperCase() === '#0B4F96' || (user.avatarBg || '').toUpperCase() === '#1F3A5F'
  const avatarBg = user.avatarBg
    ? (isDark && isBrandAvatar ? '#2563EB' : user.avatarBg)
    : (isDark ? '#2563EB' : SHELL_COLORS.primary)
  const roleText = getRoleLabel(user.roleLabel || user.roles?.[0])
  const currentRoleText = getRoleLabel(currentRole)
  const effectiveRole = currentRole || user.roleLabel || user.roles?.[0]
  const routeBreadcrumb = resolveBreadcrumb(location.pathname, subLabel, effectiveRole)
  const breadcrumb = routeBreadcrumb && breadcrumbParent
    ? { ...routeBreadcrumb, parent: breadcrumbParent }
    : routeBreadcrumb

  const handleBreadcrumbParentClick = (path: string) => {
    if (path === location.pathname || shouldBlockLeave(path)) return
    navigate(path)
  }

  return (
    <Box
      component="header"
      sx={{
        height: headerActions ? { xs: 'auto', sm: TOPBAR_HEIGHT } : TOPBAR_HEIGHT,
        minHeight: headerActions ? TOPBAR_HEIGHT : undefined,
        px: { xs: 1.5, sm: 3 },
        py: headerActions ? { xs: 1, sm: 0 } : 0,
        display: headerActions ? { xs: 'grid', sm: 'flex' } : 'flex',
        gridTemplateColumns: headerActions ? { xs: 'minmax(0, 1fr) auto' } : undefined,
        gridTemplateRows: headerActions ? { xs: 'auto auto' } : undefined,
        gridTemplateAreas: headerActions
          ? { xs: '"breadcrumb controls" "breadcrumb controls"' }
          : undefined,
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1.5,
        bgcolor: 'background.paper',
        borderBottom: '1px solid',
        borderColor: 'divider',
        boxShadow: scrolled
          ? (mode === 'dark' ? '0 4px 16px rgba(0, 0, 0, 0.35)' : '0 4px 14px rgba(15, 23, 42, 0.06)')
          : 'none',
        transition: 'box-shadow 180ms ease',
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}
    >
      {/* Cụm bên trái: nút menu mobile + Dynamic Breadcrumb */}
      <Box
        sx={{
          display: headerActions ? { xs: 'grid', sm: 'flex' } : 'flex',
          gridTemplateColumns: headerActions ? { xs: '36px minmax(0, 1fr)' } : undefined,
          gridTemplateRows: headerActions ? { xs: 'auto auto' } : undefined,
          gridTemplateAreas: headerActions ? { xs: '"menu breadcrumb" "menu actions"' } : undefined,
          alignItems: 'center',
          columnGap: 1,
          rowGap: headerActions ? { xs: 0.5, sm: 0 } : 0,
          minWidth: 0,
          flex: 1,
          gridArea: headerActions ? 'breadcrumb' : undefined,
        }}
      >
        <IconButton
          edge="start"
          onClick={onOpenMobileMenu}
          aria-label="Mở menu"
          sx={{
            display: { md: 'none' },
            width: 36,
            height: 36,
            borderRadius: '50%',
            color: 'text.primary',
            flexShrink: 0,
            gridArea: headerActions ? { xs: 'menu', sm: undefined } : undefined,
          }}
        >
          <MenuIcon />
        </IconButton>

        {breadcrumb && (
          <Box
            component="nav"
            aria-label="Breadcrumb"
            sx={{
              display: 'flex',
              alignItems: 'center',
              minWidth: 0,
              maxWidth: { xs: 200, sm: 448, md: 'none' },
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              gridArea: headerActions ? { xs: 'breadcrumb', sm: undefined } : undefined,
            }}
          >
            {breadcrumb.parent && (
              <>
                <Typography
                  component={breadcrumb.parent.path !== location.pathname ? 'button' : 'span'}
                  type={breadcrumb.parent.path !== location.pathname ? 'button' : undefined}
                  onClick={
                    breadcrumb.parent.path !== location.pathname
                      ? () => handleBreadcrumbParentClick(breadcrumb.parent!.path)
                      : undefined
                  }
                  sx={{
                    border: 0,
                    p: 0,
                    bgcolor: 'transparent',
                    font: 'inherit',
                    fontSize: { xs: 14, sm: 16 },
                    fontWeight: 500,
                    color: 'text.secondary',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    flexShrink: 1,
                    minWidth: 0,
                    cursor: breadcrumb.parent.path !== location.pathname ? 'pointer' : 'default',
                    '&:hover': breadcrumb.parent.path !== location.pathname ? { color: 'primary.main' } : undefined,
                  }}
                >
                  {breadcrumb.parent.label}
                </Typography>
                <Typography
                  component="span"
                  aria-hidden="true"
                  sx={{ mx: 0.75, color: 'text.disabled', fontSize: { xs: 14, sm: 16 }, flexShrink: 0, userSelect: 'none' }}
                >
                  /
                </Typography>
              </>
            )}

            <Typography
              component="span"
              sx={{
                fontSize: { xs: 15, sm: 17 },
                fontWeight: 600,
                color: isDark ? 'text.primary' : '#0B4F96',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                minWidth: 0,
              }}
            >
              {breadcrumb.current}
            </Typography>
            {meta && (
              <Typography
                component="span"
                sx={{
                  ml: 1.25,
                  fontSize: { xs: 12, sm: 13 },
                  fontWeight: 400,
                  color: isDark ? '#A1A1AA' : '#64748B',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  display: { xs: 'none', sm: 'inline-flex' },
                  alignItems: 'center',
                  px: 1,
                  py: 0.25,
                  borderRadius: '9999px',
                  border: '1px solid',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#E2E8F0',
                  bgcolor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
                  lineHeight: 1.4,
                }}
              >
                {meta}
              </Typography>
            )}
          </Box>
        )}
        {headerActions && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              minWidth: 0,
              ml: { xs: 0, sm: 0.5 },
              gridArea: { xs: 'actions', sm: undefined },
            }}
          >
            <Typography
              component="span"
              aria-hidden="true"
              sx={{
                mx: 1,
                color: isDark ? 'rgba(255,255,255,0.28)' : '#94A3B8',
                fontSize: { xs: 14, sm: 16 },
                fontWeight: 400,
                userSelect: 'none',
                display: { xs: 'none', sm: 'inline' },
              }}
            >
              /
            </Typography>
            {headerActions}
          </Box>
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0, gridArea: headerActions ? 'controls' : undefined, gridRow: headerActions ? { xs: '1 / span 2', sm: undefined } : undefined }}>
        <Box
          component="button"
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Tìm nhanh"
          sx={{
            display: { xs: 'none', lg: 'flex' },
            alignItems: 'center',
            gap: 1,
            px: 1.5,
            py: 0.6,
            borderRadius: '10px',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: isDark ? '#121215' : '#F8FAFC',
            color: 'text.secondary',
            cursor: 'pointer',
            font: 'inherit',
            fontSize: 13,
            transition: 'border-color 160ms ease, background-color 160ms ease, color 160ms ease',
            '&:hover': { borderColor: 'primary.main', color: 'text.primary' },
          }}
        >
          <SearchIcon sx={{ fontSize: 17 }} />
          <span>Tìm nhanh...</span>
          <Box
            component="kbd"
            sx={{
              ml: 1,
              px: 0.75,
              py: 0.15,
              borderRadius: '5px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              color: 'text.secondary',
              fontSize: 11,
              fontWeight: 700,
              fontFamily: 'inherit',
            }}
          >
            Ctrl K
          </Box>
        </Box>
        <IconButton
          onClick={() => setSearchOpen(true)}
          aria-label="Tìm nhanh"
          size="small"
          sx={{
            display: { xs: 'inline-flex', lg: 'none' },
            bgcolor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F8FAFC',
            color: isDark ? '#FAFAFA' : '#0F172A',
            border: '1px solid',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#CBD5E1',
            width: 34,
            height: 34,
            '&:hover': {
              borderColor: 'primary.main',
              color: 'primary.main',
              bgcolor: 'primary.light',
            },
          }}
        >
          <SearchIcon fontSize="small" />
        </IconButton>

        <Tooltip
          title={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          slotProps={{
            popper: {
              modifiers: [{ name: 'offset', options: { offset: [0, 8] } }],
            },
          }}
        >
          <IconButton
            onClick={(e) => toggleColorMode(e)}
            aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            size="small"
            sx={{
              bgcolor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F8FAFC',
              color: isDark ? '#FAFAFA' : '#0F172A',
              border: '1px solid',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#CBD5E1',
              width: 34,
              height: 34,
              transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease, color 160ms ease, background-color 160ms ease',
              '&:hover': {
                borderColor: 'primary.main',
                color: 'primary.main',
                bgcolor: 'primary.light',
                transform: 'rotate(15deg)',
              },
            }}
          >
            {isDark ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
          </IconButton>
        </Tooltip>

        <NotificationMenu />

        {currentRole && (
          <Chip
            label={currentRoleText}
            size="small"
            sx={{
              display: { xs: 'none', sm: 'inline-flex' },
              bgcolor: 'primary.light',
              color: 'primary.main',
              fontWeight: 700,
              fontSize: 12,
              borderRadius: '8px',
            }}
          />
        )}

        <Divider orientation="vertical" flexItem sx={{ my: 1.5 }} />

        {/* Cụm tài khoản: chỉ hiện icon Avatar (rê chuột xem tên + vai trò), bấm để xổ menu */}
        <Tooltip title={`${user.name} · ${roleText}`} arrow>
          <Box
            component="button"
            type="button"
            onClick={(e) => setAnchor(e.currentTarget)}
            aria-haspopup="menu"
            aria-expanded={Boolean(anchor)}
            aria-label="Menu tài khoản"
            sx={{
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
              border: 0,
              bgcolor: 'transparent',
              font: 'inherit',
              borderRadius: '999px',
              p: 0.4,
              '&:hover': { bgcolor: 'action.hover' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
            }}
          >
            <Avatar
              src={user.avatarUrl}
              sx={{ width: 32, height: 32, bgcolor: avatarBg, color: '#FFFFFF', fontSize: 13, fontWeight: 700 }}
            >
              {initial}
            </Avatar>
          </Box>
        </Tooltip>
      </Box>

      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={closeMenu}
        disableScrollLock
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            elevation: 0,
            sx: {
              minWidth: 240,
              mt: 1,
              borderRadius: '12px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              boxShadow: isDark ? '0 16px 40px rgba(0, 0, 0, 0.5)' : '0 4px 20px rgba(15, 23, 42, 0.08)',
            },
          },
          list: { sx: { p: 0 } },
        }}
      >
        {/* Header: avatar | tên + badge role cùng hàng; email bên dưới */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.75 }}>
          <Avatar
            src={user.avatarUrl}
            sx={{ width: 40, height: 40, bgcolor: avatarBg, color: '#FFFFFF', fontSize: 16, fontWeight: 700 }}
          >
            {initial}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Typography noWrap sx={{ fontWeight: 700, color: 'text.primary', fontSize: 14, lineHeight: 1.3 }}>
                {user.name}
              </Typography>
              {roleText && (
                <Chip
                  label={roleText}
                  size="small"
                  sx={{
                    height: 20,
                    flexShrink: 0,
                    fontSize: 11,
                    fontWeight: 700,
                    bgcolor: isDark && isBrandBadge ? 'rgba(59, 130, 246, 0.14)' : `${badgeColor}1A`,
                    color: badgeColor,
                    border: 'none',
                    '& .MuiChip-label': { px: 0.9 },
                  }}
                />
              )}
            </Box>
            <Typography noWrap sx={{ color: 'text.secondary', fontSize: 12, lineHeight: 1.4 }}>
              {user.email}
            </Typography>
          </Box>
        </Box>

        <Divider sx={{ m: 0, borderColor: 'divider' }} />

        {/* Hai mục dùng chung kích thước/padding/hover để đồng đều */}
        <Box sx={{ p: 0.75 }}>
          <MenuItem
            onClick={() => {
              closeMenu()
              onGoProfile()
            }}
            sx={{ ...menuItemSx, color: 'text.primary', '&:hover': { bgcolor: 'action.hover' } }}
          >
            <AccountCircleIcon sx={{ fontSize: 20, color: 'primary.main' }} />
            Hồ sơ cá nhân
          </MenuItem>
          <MenuItem
            onClick={() => {
              closeMenu()
              onLogout()
            }}
            sx={{
              ...menuItemSx,
              color: isDark ? '#F87171' : '#DC2626',
              '&:hover': { bgcolor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEF2F2' },
            }}
          >
            <LogoutIcon sx={{ fontSize: 20 }} />
            Đăng xuất
          </MenuItem>
        </Box>
      </Menu>
      <CommandSearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        navItems={navItems}
        canSearchCabinets={Boolean(effectiveRole && ['InventoryManager', 'LabStaff', 'Admin'].includes(effectiveRole))}
        canManageComponents={Boolean(effectiveRole && ['InventoryManager', 'LabStaff'].includes(effectiveRole))}
      />
    </Box>
  )
}
