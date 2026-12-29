import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import {
  Badge,
  Box,
  Collapse,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Popover,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material'
import {
  Close as CloseIcon,
  ExpandLess as ExpandLessIcon,
  ExpandMore as ExpandMoreIcon,
  ViewSidebarOutlined as OpenSidebarIcon,
} from '@mui/icons-material'
import BrandLogo from '../../common/BrandLogo'
import type { NavCounts, NavItem } from './types'
import { SHELL_COLORS, SIDEBAR_WIDTH_COLLAPSED, SIDEBAR_WIDTH_EXPANDED, TOOLTIP_Z_INDEX, TOPBAR_HEIGHT } from './types'

interface SidebarProps {
  items: NavItem[]
  counts: NavCounts
  /** true: chỉ icon (chỉ áp dụng desktop). Drawer mobile luôn mở rộng. */
  collapsed: boolean
  variant: 'desktop' | 'mobile'
  isActive: (item: NavItem) => boolean
  onNavigate: (item: NavItem) => void
  onToggleCollapsed: () => void
  /** Đường dẫn trang chủ (dùng cho href) và handler điều hướng về đó. */
  homePath: string
  onGoHome: () => void
  /** Chỉ dùng cho mobile: đóng drawer. */
  onCloseMobile?: () => void
}

/** Pill tooltip nổi, z-index cao để không bị vùng nội dung/overflow che. */
const pillTooltipSlotProps = {
  popper: { sx: { zIndex: TOOLTIP_Z_INDEX } },
  tooltip: {
    sx: {
      bgcolor: SHELL_COLORS.primary,
      color: SHELL_COLORS.white,
      fontSize: 12,
      fontWeight: 600,
      px: 1.5,
      py: 0.75,
      borderRadius: 999,
      boxShadow: '0 4px 14px rgba(11, 79, 150, 0.3)',
    },
  },
}

const navTooltipSlotProps = {
  popper: { sx: { zIndex: TOOLTIP_Z_INDEX } },
  tooltip: {
    sx: { bgcolor: SHELL_COLORS.text, fontSize: 12, fontWeight: 500, borderRadius: 1.5 },
  },
}

const SIDEBAR_LIGHT_THEME = {
  bg: '#FFFFFF',
  border: '#E2E8F0',
  subLine: '#E2E8F0',
  text: '#475569',
  textActive: '#0B4F96',
  muted: '#64748B',
  hoverBg: '#F1F5F9',
  activeBg: '#EFF6FF',
  activeIndicator: '#0B4F96',
}

const SIDEBAR_DARK_THEME = {
  bg: '#09090B',
  border: 'rgba(255, 255, 255, 0.08)',
  subLine: 'rgba(255, 255, 255, 0.16)',
  text: '#A1A1AA',
  textActive: '#FAFAFA',
  muted: '#71717A',
  hoverBg: 'rgba(255, 255, 255, 0.05)',
  activeBg: 'rgba(59, 130, 246, 0.12)',
  activeIndicator: '#60A5FA',
}

const focusRing = { outline: '2px solid rgba(96, 165, 250, 0.5)', outlineOffset: 2 }

export default function Sidebar({
  items,
  counts,
  collapsed,
  variant,
  isActive,
  onNavigate,
  onToggleCollapsed,
  homePath,
  onGoHome,
  onCloseMobile,
}: SidebarProps) {
  const theme = useTheme()
  const SIDEBAR_THEME = theme.palette.mode === 'dark' ? SIDEBAR_DARK_THEME : SIDEBAR_LIGHT_THEME
  const logoVariant = theme.palette.mode === 'dark' ? 'white' : 'default'
  const collapseIconColor = theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.72)' : '#64748B'
  const hoverText = theme.palette.mode === 'dark' ? '#FAFAFA' : '#0F172A'
  // Mobile luôn hiển thị dạng mở rộng
  const isCollapsed = variant === 'desktop' && collapsed
  const width = isCollapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED

  // Trạng thái mở/đóng từng nhóm menu (nhóm có mục đang active mặc định mở)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    items.forEach((item) => {
      if (item.children?.some((child) => isActive(child))) {
        initial[item.path] = true
      }
    })
    return initial
  })

  // Popover cho nhóm menu khi thanh bên đang thu gọn (chỉ icon)
  const [flyout, setFlyout] = useState<{ anchorEl: HTMLElement; item: NavItem } | null>(null)

  // Thanh đánh dấu mục đang chọn trượt mượt (Sliding Active Pill kiểu Linear / Raycast)
  const navListRef = useRef<HTMLUListElement | null>(null)
  const [pillRect, setPillRect] = useState<{ top: number; left: number; width: number; height: number; radius: string } | null>(null)

  const measureActivePill = useCallback(() => {
    const container = navListRef.current
    if (!container) return
    const activeEl = container.querySelector<HTMLElement>('[aria-current="page"]')
    if (!activeEl) {
      setPillRect(null)
      return
    }
    const collapseParent = activeEl.closest<HTMLElement>('.MuiCollapse-root')
    if (collapseParent && collapseParent.getBoundingClientRect().height < activeEl.getBoundingClientRect().height - 2) {
      setPillRect(null)
      return
    }
    const cRect = container.getBoundingClientRect()
    const aRect = activeEl.getBoundingClientRect()
    if (aRect.width === 0 || aRect.height === 0) {
      setPillRect(null)
      return
    }
    const nextRect = {
      top: Math.round(aRect.top - cRect.top + container.scrollTop),
      left: Math.round(aRect.left - cRect.left + container.scrollLeft),
      width: Math.round(aRect.width),
      height: Math.round(aRect.height),
      radius: isCollapsed ? '50%' : getComputedStyle(activeEl).borderRadius || '10px',
    }
    setPillRect((prev) =>
      prev &&
      prev.top === nextRect.top &&
      prev.left === nextRect.left &&
      prev.width === nextRect.width &&
      prev.height === nextRect.height &&
      prev.radius === nextRect.radius
        ? prev
        : nextRect
    )
  }, [isCollapsed])

  useLayoutEffect(() => {
    measureActivePill()
  }, [measureActivePill, items, openGroups, isActive])

  useEffect(() => {
    const container = navListRef.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => measureActivePill())
    observer.observe(container)
    return () => observer.disconnect()
  }, [measureActivePill])

  const toggleGroup = (path: string) => {
    setOpenGroups((prev) => ({ ...prev, [path]: !prev[path] }))
  }

  const getGroupCount = (item: NavItem): number => {
    if (!item.children) return item.countKey ? counts[item.countKey] || 0 : 0
    return item.children.reduce((sum, child) => sum + (child.countKey ? counts[child.countKey] || 0 : 0), 0)
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width,
        boxSizing: 'border-box',
        bgcolor: SIDEBAR_THEME.bg,
        color: SIDEBAR_THEME.text,
        borderRight: '1px solid',
        borderColor: SIDEBAR_THEME.border,
        transition: 'width 0.2s ease',
        overflow: 'hidden',
      }}
    >
      {/* Đầu thanh: chiều cao cố định nên hover/đổi trạng thái không làm giật layout */}
      <Box
        sx={{
          // Cùng chiều cao + viền dưới với Topbar để đường kẻ ngang liền mạch qua Sidebar
          height: TOPBAR_HEIGHT,
          boxSizing: 'border-box',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCollapsed ? 'center' : 'space-between',
          px: isCollapsed ? 0 : 2,
        }}
      >
        {isCollapsed ? (
          <Tooltip title="Mở thanh bên" placement="right" arrow slotProps={pillTooltipSlotProps}>
            <IconButton
              onClick={onToggleCollapsed}
              aria-label="Mở thanh bên"
              sx={{
                width: 44,
                height: 44,
                position: 'relative',
                borderRadius: '50%',
                '&:hover': { bgcolor: SIDEBAR_THEME.hoverBg },
                '&.Mui-focusVisible': focusRing,
                // Hover/focus: ẩn logo, hiện icon mở thanh bên (xếp chồng, không đổi kích thước)
                '& .sk-logo, & .sk-open': { position: 'absolute', transition: 'opacity 0.15s ease' },
                '& .sk-open': { opacity: 0, color: SIDEBAR_THEME.textActive },
                '&:hover .sk-logo, &.Mui-focusVisible .sk-logo': { opacity: 0 },
                '&:hover .sk-open, &.Mui-focusVisible .sk-open': { opacity: 1 },
              }}
            >
              <Box className="sk-logo" sx={{ display: 'flex' }}>
                <BrandLogo collapsed variant={logoVariant} />
              </Box>
              <OpenSidebarIcon className="sk-open" />
            </IconButton>
          </Tooltip>
        ) : (
          <>
            {/* Logo + tên app: điều hướng về trang chủ */}
            <Box
              component="a"
              href={homePath}
              onClick={(e: MouseEvent<HTMLElement>) => {
                e.preventDefault()
                onGoHome()
              }}
              aria-label="Về trang chủ SmartLabKit"
              sx={{
                display: 'flex',
                alignItems: 'center',
                minWidth: 0,
                py: 0.5,
                cursor: 'pointer',
                textDecoration: 'none',
                '&:focus-visible': focusRing,
              }}
            >
              <BrandLogo color={theme.palette.mode === 'dark' ? '#FFFFFF' : '#0B4F96'} variant={logoVariant} />
            </Box>
            {variant === 'desktop' ? (
              <Tooltip title="Thu gọn thanh bên" arrow slotProps={navTooltipSlotProps}>
                <IconButton
                  size="small"
                  onClick={onToggleCollapsed}
                  aria-label="Thu gọn thanh bên"
                  sx={{
                    width: 34,
                    height: 34,
                    color: SIDEBAR_THEME.muted,
                    borderRadius: '50%',
                    '&:hover': { bgcolor: SIDEBAR_THEME.hoverBg, color: SIDEBAR_THEME.textActive },
                    '&.Mui-focusVisible': focusRing,
                  }}
                >
                  <Typography component="span" aria-hidden="true" sx={{ fontSize: 24, lineHeight: 1, color: collapseIconColor }}>
                    «
                  </Typography>
                </IconButton>
              </Tooltip>
            ) : (
              <IconButton
                size="small"
                onClick={onCloseMobile}
                aria-label="Đóng menu"
                sx={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  color: SIDEBAR_THEME.muted,
                  '&:hover': { bgcolor: SIDEBAR_THEME.hoverBg, color: SIDEBAR_THEME.textActive },
                }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            )}
          </>
        )}
      </Box>

      {/* Danh sách điều hướng */}
      <List
        ref={navListRef}
        component="nav"
        sx={{
          position: 'relative',
          px: isCollapsed ? 1 : 1.5,
          py: 1,
          flexGrow: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          scrollbarWidth: 'thin',
          scrollbarColor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.14) transparent' : 'rgba(15, 23, 42, 0.2) transparent',
        }}
      >
        {pillRect && (
          <Box
            aria-hidden="true"
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: pillRect.width,
              height: pillRect.height,
              borderRadius: pillRect.radius,
              bgcolor: SIDEBAR_THEME.activeBg,
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
              pointerEvents: 'none',
              zIndex: 0,
              transform: `translate3d(${pillRect.left}px, ${pillRect.top}px, 0)`,
              transition:
                'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1), height 260ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 240ms ease',
              ...(!isCollapsed && {
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: 3,
                  borderRadius: '3px 0 0 3px',
                  bgcolor: SIDEBAR_THEME.activeIndicator,
                },
              }),
            }}
          />
        )}
        {items.map((item) => {
          const active = isActive(item)
          const hasChildren = Boolean(item.children?.length)
          const count = hasChildren ? getGroupCount(item) : (item.countKey ? counts[item.countKey] : 0)
          const groupOpen = hasChildren && (openGroups[item.path] ?? active)

          const button = (
            <ListItemButton
              onClick={(e) => {
                if (hasChildren) {
                  if (isCollapsed) {
                    setFlyout({ anchorEl: e.currentTarget, item })
                  } else {
                    toggleGroup(item.path)
                  }
                  return
                }
                onNavigate(item)
              }}
              onMouseEnter={(e) => {
                if (hasChildren && isCollapsed) {
                  setFlyout({ anchorEl: e.currentTarget, item })
                }
              }}
              aria-label={item.label}
              aria-current={!hasChildren && active ? 'page' : undefined}
              aria-expanded={hasChildren && !isCollapsed ? groupOpen : undefined}
              sx={{
                // Thu gọn: nút tròn 44x44; mở rộng: bo góc 10px gọn mắt
                ...(isCollapsed
                  ? { width: 44, height: 44, minHeight: 44, flexGrow: 0, p: 0, mx: 'auto', borderRadius: '50%' }
                  : { borderRadius: '10px', py: 0.75, px: 1.5, minHeight: 40 }),
                justifyContent: isCollapsed ? 'center' : 'flex-start',
                position: 'relative',
                zIndex: 1,
                bgcolor: active && (hasChildren || !pillRect) ? SIDEBAR_THEME.activeBg : 'transparent',
                color: active ? SIDEBAR_THEME.textActive : SIDEBAR_THEME.text,
                transition: 'background-color 0.15s ease, color 0.15s ease',
                '&:hover': {
                  bgcolor: active ? (hasChildren ? SIDEBAR_THEME.activeBg : 'transparent') : SIDEBAR_THEME.hoverBg,
                  color: active ? SIDEBAR_THEME.textActive : hoverText,
                },
                '&.Mui-focusVisible': { bgcolor: SIDEBAR_THEME.hoverBg, ...focusRing },
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: isCollapsed ? 0 : 34,
                  justifyContent: 'center',
                  color: 'inherit',
                }}
              >
                <Badge
                  color="error"
                  badgeContent={hasChildren && !isCollapsed && groupOpen ? 0 : count}
                  max={99}
                  sx={{ '& .MuiBadge-badge': { fontSize: 10, height: 16, minWidth: 16 } }}
                >
                  {item.icon}
                </Badge>
              </ListItemIcon>
              {!isCollapsed && (
                <>
                  <ListItemText
                    primary={item.label}
                    slotProps={{ primary: { fontSize: 13, fontWeight: active ? 600 : 500, noWrap: true } }}
                  />
                  {hasChildren && (
                    groupOpen
                      ? <ExpandLessIcon sx={{ fontSize: 18, color: 'inherit', opacity: 0.75 }} />
                      : <ExpandMoreIcon sx={{ fontSize: 18, color: 'inherit', opacity: 0.75 }} />
                  )}
                </>
              )}
            </ListItemButton>
          )

          return (
            <Box key={`${item.path}-${item.label}`} sx={{ mb: 0.35 }}>
              <ListItem disablePadding>
                {isCollapsed && !hasChildren ? (
                  <Tooltip title={item.label} placement="right" arrow slotProps={navTooltipSlotProps}>
                    {button}
                  </Tooltip>
                ) : (
                  button
                )}
              </ListItem>

              {hasChildren && !isCollapsed && (
                <Collapse
                  in={groupOpen}
                  timeout="auto"
                  unmountOnExit
                  onEntered={measureActivePill}
                  onExited={measureActivePill}
                >
                  <List
                    disablePadding
                    sx={{
                      mt: 0.25,
                      ml: 2.25,
                      pl: 1.25,
                      borderLeft: `1px solid ${SIDEBAR_THEME.subLine}`,
                    }}
                  >
                    {item.children!.map((child) => {
                      const childActive = isActive(child)
                      const childCount = child.countKey ? counts[child.countKey] : 0
                      return (
                        <ListItem key={`${child.path}-${child.label}`} disablePadding sx={{ mb: 0.2 }}>
                          <ListItemButton
                            onClick={() => onNavigate(child)}
                            aria-current={childActive && groupOpen ? 'page' : undefined}
                            sx={{
                              borderRadius: '8px',
                              py: 0.6,
                              px: 1.25,
                              minHeight: 36,
                              position: 'relative',
                              zIndex: 1,
                              bgcolor: childActive && !pillRect ? SIDEBAR_THEME.activeBg : 'transparent',
                              color: childActive ? SIDEBAR_THEME.textActive : SIDEBAR_THEME.text,
                              '&:hover': {
                                bgcolor: childActive ? 'transparent' : SIDEBAR_THEME.hoverBg,
                                color: childActive ? SIDEBAR_THEME.textActive : hoverText,
                              },
                            }}
                          >
                            <ListItemText
                              primary={child.label}
                              slotProps={{ primary: { fontSize: 13, fontWeight: childActive ? 600 : 500, noWrap: true } }}
                            />
                            {childCount > 0 && (
                              <Badge
                                color="error"
                                badgeContent={childCount}
                                max={99}
                                sx={{ mr: 0.75, '& .MuiBadge-badge': { fontSize: 10, height: 16, minWidth: 16 } }}
                              />
                            )}
                          </ListItemButton>
                        </ListItem>
                      )
                    })}
                  </List>
                </Collapse>
              )}
            </Box>
          )
        })}
      </List>

      {/* Menu nổi bên phải khi sidebar thu gọn và di chuột / bấm vào nhóm */}
      <Popover
        open={Boolean(flyout)}
        anchorEl={flyout?.anchorEl}
        onClose={() => setFlyout(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            onMouseLeave: () => setFlyout(null),
            sx: {
              ml: 1,
              minWidth: 210,
              py: 0.75,
              px: 0.75,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: theme.palette.mode === 'dark' ? '0 12px 32px rgba(0, 0, 0, 0.5)' : '0 8px 24px rgba(15, 23, 42, 0.1)',
            },
          },
        }}
      >
        {flyout && (
          <Box>
            <Typography sx={{ px: 1.25, py: 0.5, fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {flyout.item.label}
            </Typography>
            <List disablePadding>
              {flyout.item.children?.map((child) => {
                const childActive = isActive(child)
                const childCount = child.countKey ? counts[child.countKey] : 0
                return (
                  <ListItemButton
                    key={`${child.path}-${child.label}`}
                    onClick={() => {
                      setFlyout(null)
                      onNavigate(child)
                    }}
                    sx={{
                      borderRadius: '8px',
                      py: 0.65,
                      px: 1.25,
                      mb: 0.2,
                      bgcolor: childActive ? SIDEBAR_THEME.activeBg : 'transparent',
                      color: childActive ? SIDEBAR_THEME.textActive : SIDEBAR_THEME.text,
                      '&:hover': {
                        bgcolor: childActive ? SIDEBAR_THEME.activeBg : SIDEBAR_THEME.hoverBg,
                        color: childActive ? SIDEBAR_THEME.textActive : hoverText,
                      },
                    }}
                  >
                    <ListItemText
                      primary={child.label}
                      slotProps={{ primary: { fontSize: 13, fontWeight: childActive ? 600 : 500 } }}
                    />
                    {childCount > 0 && (
                      <Badge
                        color="error"
                        badgeContent={childCount}
                        max={99}
                        sx={{ mr: 0.5, '& .MuiBadge-badge': { fontSize: 10, height: 16, minWidth: 16 } }}
                      />
                    )}
                  </ListItemButton>
                )
              })}
            </List>
          </Box>
        )}
      </Popover>
    </Box>
  )
}
