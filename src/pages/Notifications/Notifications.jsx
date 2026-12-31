import { useState, useCallback } from 'react'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useReport } from '../../hooks/useReport'
import { DoneAll as DoneAllIcon } from '@mui/icons-material'
import {
  Alert, Box, Button, Chip, CircularProgress, List, ListItemButton, Paper, Tab,
  TablePagination, Tabs, Typography,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import { formatRelativeTime, getNotificationPath } from '../../components/layout/notificationUtils'
import { useAuth } from '../../context/AuthContext'
import { notificationService } from '../../services/notificationService'
import { NOTIFICATIONS_CHANGED_EVENT } from '../../hooks/useNotifications'

const notifyBell = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT))

const PAGE_SIZE = 20

export default function Notifications() {
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [actionError, setActionError] = useState('')
  const [dismissedErrorKey, setDismissedErrorKey] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  // Dữ liệu đổi ở nơi khác thì tự tải lại
  const bumpReload = useCallback(() => setReloadKey((key) => key + 1), [])
  useEntityChanged(bumpReload)

  const { data: result, loading, error: loadError } = useReport(
    () => notificationService.getMyNotifications({
      isRead: filter === 'unread' ? false : undefined,
      page,
      size: PAGE_SIZE,
    }),
    [filter, page],
    true,
    { revision: reloadKey, retainData: 'scope' },
  )
  const errorKey = JSON.stringify([filter, page, reloadKey])
  const error = actionError || (dismissedErrorKey === errorKey ? '' : loadError)

  const items = Array.isArray(result) ? result : result?.items || []

  const handleClickItem = async (notification) => {
    setActionError('')
    try {
      if (!notification.isRead) {
        await notificationService.markAsRead(notification.notificationId)
        notifyBell()
      }
    } catch (markError) {
      setActionError(markError.message)
      return
    }
    const path = getNotificationPath(notification, hasRole)
    if (path) navigate(path)
    else setReloadKey((key) => key + 1)
  }

  const handleMarkAll = async () => {
    setActionError('')
    try {
      await notificationService.markAllAsRead()
      notifyBell()
      setReloadKey((key) => key + 1)
    } catch (markError) {
      setActionError(markError.message)
    }
  }

  return (
    <PortalLayout headerTitle="Thông báo" headerSubtitle="Tất cả thông báo gửi tới tài khoản của bạn">
      <>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => {
          if (actionError) setActionError('')
          else setDismissedErrorKey(errorKey)
        }}>{error}</Alert>}
        <Paper variant="outlined" sx={{ borderColor: '#d8dced', overflow: 'hidden' }}>
          <Box sx={{ px: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', borderBottom: '1px solid #eef0f6' }}>
            <Tabs
              value={filter}
              onChange={(_, value) => {
                setFilter(value)
                setPage(1)
                setActionError('')
                setDismissedErrorKey(null)
              }}
            >
              <Tab value="all" label="Tất cả" sx={{ textTransform: 'none', fontWeight: 600 }} />
              <Tab value="unread" label="Chưa đọc" sx={{ textTransform: 'none', fontWeight: 600 }} />
            </Tabs>
            <Button size="small" startIcon={<DoneAllIcon fontSize="small" />} onClick={handleMarkAll} sx={{ textTransform: 'none', fontWeight: 600 }}>
              Đánh dấu tất cả đã đọc
            </Button>
          </Box>

          {loading ? (
            <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}><CircularProgress size={28} /></Box>
          ) : items.length === 0 ? (
            <Typography sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>
              {filter === 'unread' ? 'Không có thông báo chưa đọc.' : 'Bạn chưa có thông báo nào.'}
            </Typography>
          ) : (
            <List disablePadding>
              {items.map((notification) => (
                <ListItemButton
                  key={notification.notificationId}
                  onClick={() => handleClickItem(notification)}
                  sx={{
                    gap: 1.5,
                    py: 1.5,
                    bgcolor: notification.isRead ? 'transparent' : '#f3f6ff',
                    borderBottom: '1px solid #f0f2f5',
                  }}
                >
                  <Box sx={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, bgcolor: notification.isRead ? 'transparent' : '#1F3A5F' }} />
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 14, color: 'text.primary', fontWeight: notification.isRead ? 400 : 700 }}>
                      {String(notification.title || '')
                        .replace(/\bREUSABLE\b/g, 'Tái sử dụng')
                        .replace(/\bHIGH_VALUE\b/g, 'Giá trị cao')
                        .replace(/\bCONSUMABLE\b/g, 'Tiêu hao')}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
                      {formatRelativeTime(notification.createdAt)}
                    </Typography>
                  </Box>
                  {!notification.isRead && <Chip size="small" label="Mới" color="primary" sx={{ fontWeight: 600, fontSize: 11 }} />}
                </ListItemButton>
              ))}
            </List>
          )}

          <TablePagination
            component="div"
            count={result?.totalCount || 0}
            page={result ? page - 1 : 0}
            onPageChange={(_, nextPage) => {
              setPage(nextPage + 1)
              setActionError('')
              setDismissedErrorKey(null)
            }}
            rowsPerPage={PAGE_SIZE}
            rowsPerPageOptions={[PAGE_SIZE]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </Paper>
      </>
    </PortalLayout>
  )
}
