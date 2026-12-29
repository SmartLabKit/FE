import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Avatar, Badge, Box, Button, CircularProgress, Divider, IconButton, List, ListItemButton,
  Popover, Tooltip, Typography, useTheme,
} from '@mui/material'
import {
  NotificationsOutlined as NotificationsIcon,
  DoneAll as DoneAllIcon,
  Inventory2Outlined as InventoryIcon,
  AssignmentOutlined as BorrowIcon,
  FactCheckOutlined as AuditIcon,
  ReportProblemOutlined as IssueIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../hooks/useNotifications'
import { formatRelativeTime, getNotificationPath } from './notificationUtils'

function notificationMeta(notification, isDark) {
  const key = `${notification.type || ''} ${notification.title || ''}`.toLowerCase()
  if (key.includes('kiểm kê') || key.includes('audit')) {
    return {
      icon: <AuditIcon sx={{ fontSize: 18 }} />,
      color: isDark ? '#60A5FA' : '#0B4F96',
      bg: isDark ? 'rgba(59, 130, 246, 0.12)' : 'rgba(11, 79, 150, 0.08)',
    }
  }
  if (key.includes('mượn') || key.includes('trả') || key.includes('borrow')) {
    return {
      icon: <BorrowIcon sx={{ fontSize: 18 }} />,
      color: isDark ? '#38BDF8' : '#0284c7',
      bg: isDark ? 'rgba(14, 165, 233, 0.16)' : '#f0f9ff',
    }
  }
  if (key.includes('sự cố') || key.includes('hỏng') || key.includes('mất') || key.includes('issue')) {
    return {
      icon: <IssueIcon sx={{ fontSize: 18 }} />,
      color: isDark ? '#F87171' : '#dc2626',
      bg: isDark ? 'rgba(239, 68, 68, 0.16)' : '#fef2f2',
    }
  }
  return {
    icon: <InventoryIcon sx={{ fontSize: 18 }} />,
    color: isDark ? '#34D399' : '#059669',
    bg: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ecfdf5',
  }
}

/**
 * Chuông thông báo trên thanh header: badge số chưa đọc (cập nhật realtime),
 * bấm vào mở danh sách thông báo theo phong cách Untitled UI.
 */
export default function NotificationMenu() {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const { unreadCount, totalCount, items, loading, error, loadPreview, markAsRead, markAllAsRead } = useNotifications()
  const [anchorEl, setAnchorEl] = useState(null)
  const [actionError, setActionError] = useState('')
  const [filter, setFilter] = useState('all')

  const visibleItems = useMemo(
    () => (filter === 'unread' ? items.filter((n) => !n.isRead) : items),
    [items, filter],
  )

  const handleOpen = (event) => {
    setAnchorEl(event.currentTarget)
    setActionError('')
    loadPreview()
  }

  const handleClickItem = async (notification) => {
    try {
      await markAsRead(notification)
    } catch (markError) {
      setActionError(markError.message)
      return
    }
    const path = getNotificationPath(notification, hasRole)
    if (path) {
      setAnchorEl(null)
      navigate(path)
    }
  }

  const handleMarkAll = async () => {
    try {
      await markAllAsRead()
    } catch (markError) {
      setActionError(markError.message)
    }
  }

  const [bellRinging, setBellRinging] = useState(false)
  const prevUnreadRef = useRef(unreadCount)

  useEffect(() => {
    if (unreadCount > prevUnreadRef.current) {
      setBellRinging(true)
      const timer = setTimeout(() => setBellRinging(false), 700)
      prevUnreadRef.current = unreadCount
      return () => clearTimeout(timer)
    }
    prevUnreadRef.current = unreadCount
    return undefined
  }, [unreadCount])

  return (
    <>
      <IconButton
        size="small"
        sx={{
          width: 34,
          height: 34,
          borderRadius: '50%',
          bgcolor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F8FAFC',
          color: isDark ? '#FAFAFA' : '#0F172A',
          border: '1px solid',
          borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#CBD5E1',
          transition: 'border-color 160ms ease, color 160ms ease, background-color 160ms ease',
          '&:hover': {
            borderColor: 'primary.main',
            color: 'primary.main',
            bgcolor: 'primary.light',
          },
          '&:hover .sk-bell-icon': {
            animation: 'skBellRing 520ms cubic-bezier(0.36, 0.07, 0.19, 0.97)',
          },
        }}
        onClick={handleOpen}
        aria-label="Thông báo"
      >
        <Badge
          badgeContent={unreadCount}
          max={99}
          color="primary"
          slotProps={{
            badge: {
              style: {
                fontSize: 10.5,
                height: 17,
                minWidth: 17,
                padding: '0 4px',
                top: -3,
                right: -3,
                backgroundColor: isDark ? '#2563EB' : '#0B4F96',
                color: '#FFFFFF',
                animation: bellRinging ? 'skBadgePop 420ms cubic-bezier(0.34, 1.56, 0.64, 1)' : undefined,
              },
            },
          }}
        >
          <NotificationsIcon
            className="sk-bell-icon"
            fontSize="small"
            sx={{
              transformOrigin: 'top center',
              animation: bellRinging ? 'skBellRing 620ms cubic-bezier(0.36, 0.07, 0.19, 0.97)' : undefined,
            }}
          />
        </Badge>
      </IconButton>

      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              width: 410,
              maxWidth: 'calc(100vw - 24px)',
              borderRadius: '14px',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: isDark ? '0 16px 40px rgba(0, 0, 0, 0.45)' : '0 12px 36px rgba(15, 23, 42, 0.12)',
              overflow: 'hidden',
            },
          },
        }}
      >
        {/* Header */}
        <Box sx={{ px: 2.25, pt: 2, pb: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography sx={{ fontWeight: 800, fontSize: 16, color: 'text.primary' }}>Thông báo</Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Tooltip title="Đánh dấu tất cả đã đọc" arrow>
              <span>
                <IconButton size="small" onClick={handleMarkAll} disabled={unreadCount === 0} sx={{ color: 'text.secondary' }}>
                  <DoneAllIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Mở trang thông báo" arrow>
              <IconButton
                size="small"
                onClick={() => {
                  setAnchorEl(null)
                  navigate('/notifications')
                }}
                sx={{ color: 'text.secondary' }}
              >
                <OpenInNewIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>

        {/* Segmented Filter Tabs */}
        <Box sx={{ px: 2.25, pb: 1.5 }}>
          <Box
            sx={{
              display: 'inline-flex',
              p: 0.4,
              bgcolor: isDark ? '#121215' : '#F1F5F9',
              borderRadius: '10px',
              gap: 0.5,
            }}
          >
            {[
              { key: 'all', label: 'Tất cả', count: Math.max(totalCount, items.length, unreadCount) },
              { key: 'unread', label: 'Chưa đọc', count: unreadCount },
            ].map((tabItem) => {
              const active = filter === tabItem.key
              return (
                <Box
                  key={tabItem.key}
                  component="button"
                  type="button"
                  onClick={() => setFilter(tabItem.key)}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.75,
                    px: 1.4,
                    py: 0.55,
                    border: 0,
                    borderRadius: '8px',
                    cursor: 'pointer',
                    font: 'inherit',
                    fontSize: 12.5,
                    fontWeight: active ? 700 : 500,
                    color: active ? (isDark ? '#FAFAFA' : '#0F172A') : 'text.secondary',
                    bgcolor: active ? (isDark ? '#27272A' : '#FFFFFF') : 'transparent',
                    boxShadow: active ? (isDark ? '0 1px 3px rgba(0,0,0,0.35)' : '0 1px 3px rgba(15, 23, 42, 0.08)') : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>{tabItem.label}</span>
                  <Box
                    component="span"
                    sx={{
                      px: 0.7,
                      py: 0.1,
                      borderRadius: '999px',
                      fontSize: 11,
                      fontWeight: 700,
                      bgcolor: active
                        ? isDark
                          ? 'rgba(59, 130, 246, 0.14)'
                          : 'rgba(11, 79, 150, 0.08)'
                        : isDark
                          ? 'rgba(255, 255, 255, 0.08)'
                          : '#E2E8F0',
                      color: active
                        ? isDark
                          ? '#60A5FA'
                          : '#0B4F96'
                        : 'text.secondary',
                    }}
                  >
                    {tabItem.count}
                  </Box>
                </Box>
              )
            })}
          </Box>
        </Box>
        <Divider sx={{ borderStyle: 'dashed', borderColor: 'divider' }} />

        {(error || actionError) && <Alert severity="error" sx={{ m: 1.5 }}>{actionError || error}</Alert>}

        {loading && items.length === 0 ? (
          <Box sx={{ py: 5, display: 'flex', justifyContent: 'center' }}><CircularProgress size={24} /></Box>
        ) : visibleItems.length === 0 ? (
          <Typography sx={{ py: 5, textAlign: 'center', color: 'text.secondary', fontSize: 13 }}>
            {filter === 'unread' ? 'Không có thông báo chưa đọc.' : 'Bạn chưa có thông báo nào.'}
          </Typography>
        ) : (
          <List disablePadding sx={{ maxHeight: 400, overflowY: 'auto' }}>
            {visibleItems.map((notification, index) => {
              const meta = notificationMeta(notification, isDark)
              const timeStr = notification.createdAt
                ? new Date(notification.createdAt).toLocaleString('vi-VN', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : ''
              return (
                <ListItemButton
                  key={notification.notificationId}
                  onClick={() => handleClickItem(notification)}
                  sx={{
                    alignItems: 'flex-start',
                    gap: 1.5,
                    px: 2.25,
                    py: 1.5,
                    bgcolor: notification.isRead
                      ? 'background.paper'
                      : isDark
                        ? 'rgba(59, 130, 246, 0.08)'
                        : '#F8FAFC',
                    borderTop: index > 0 ? '1px dashed' : 'none',
                    borderColor: 'divider',
                    '&:hover': { bgcolor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#F1F5F9' },
                  }}
                >
                  <Box sx={{ position: 'relative', flexShrink: 0 }}>
                    <Avatar
                      sx={{
                        width: 36,
                        height: 36,
                        bgcolor: meta.bg,
                        color: meta.color,
                        border: `1px solid ${meta.color}30`,
                      }}
                    >
                      {meta.icon}
                    </Avatar>
                    {!notification.isRead && (
                      <Box
                        sx={{
                          position: 'absolute',
                          right: -1,
                          bottom: -1,
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          bgcolor: '#10B981',
                          border: '2px solid',
                          borderColor: 'background.paper',
                        }}
                      />
                    )}
                  </Box>

                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
                      <Typography
                        sx={{
                          fontSize: 13,
                          color: isDark ? '#FAFAFA' : '#0F172A',
                          fontWeight: notification.isRead ? 500 : 700,
                          lineHeight: 1.4,
                        }}
                      >
                        {String(notification.title || '')
                          .replace(/\bREUSABLE\b/g, 'Tái sử dụng')
                          .replace(/\bHIGH_VALUE\b/g, 'Giá trị cao')
                          .replace(/\bCONSUMABLE\b/g, 'Tiêu hao')}
                      </Typography>
                      {!notification.isRead && (
                        <Box
                          sx={{
                            mt: 0.6,
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            flexShrink: 0,
                            bgcolor: '#10B981',
                          }}
                        />
                      )}
                    </Box>

                    <Typography title={timeStr} sx={{ fontSize: 11.5, color: 'text.secondary', mt: 0.5 }}>
                      {formatRelativeTime(notification.createdAt) || timeStr}
                    </Typography>
                  </Box>
                </ListItemButton>
              )
            })}
          </List>
        )}

        <Divider sx={{ borderColor: 'divider' }} />
        <Box sx={{ p: 1, textAlign: 'center', bgcolor: isDark ? '#121215' : '#FAFAFA' }}>
          <Button
            size="small"
            fullWidth
            onClick={() => {
              setAnchorEl(null)
              navigate('/notifications')
            }}
            sx={{ textTransform: 'none', fontWeight: 600, fontSize: 12.5, color: 'text.primary' }}
          >
            Xem tất cả thông báo
          </Button>
        </Box>
      </Popover>
    </>
  )
}
