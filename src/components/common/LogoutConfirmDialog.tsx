import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography, useTheme } from '@mui/material'

interface LogoutConfirmDialogProps {
  open: boolean
  loading?: boolean
  onCancel: () => void
  onConfirm: () => void
}

/**
 * Hộp thoại xác nhận đăng xuất dùng chung cho tất cả vai trò trong AppShell.
 */
export default function LogoutConfirmDialog({ open, loading = false, onCancel, onConfirm }: LogoutConfirmDialogProps) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'

  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      aria-labelledby="logout-confirm-dialog-title"
      slotProps={{
        paper: {
          sx: {
            border: isDark ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid #E2E8F0',
            borderRadius: '14px',
            backgroundImage: 'none',
          },
        },
      }}
    >
      <DialogTitle
        id="logout-confirm-dialog-title"
        sx={{
          fontWeight: 700,
          fontSize: 16,
          color: 'text.primary',
          px: 3,
          pt: 2.5,
          pb: 1,
        }}
      >
        Xác nhận đăng xuất
      </DialogTitle>
      <DialogContent sx={{ px: 3, pt: 0, pb: 2.5 }}>
        <Typography sx={{ fontSize: 14, color: 'text.secondary', lineHeight: 1.6 }}>
          Bạn có chắc chắn muốn đăng xuất?
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pt: 1, pb: 2.5, gap: 1 }}>
        <Button
          variant="outlined"
          onClick={onCancel}
          disabled={loading}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            px: 2,
            color: isDark ? '#D4D4D8' : '#475569',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
            '&:hover': {
              borderColor: isDark ? 'rgba(255, 255, 255, 0.2)' : '#CBD5E1',
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.04)',
            },
          }}
        >
          Hủy
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={loading}
          startIcon={loading ? <CircularProgress size={16} color="inherit" /> : undefined}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            px: 2,
            backgroundColor: '#DC2626',
            color: '#FFFFFF',
            '&:hover': {
              backgroundColor: '#B91C1C',
            },
          }}
        >
          {loading ? 'Đang đăng xuất...' : 'Đăng xuất'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
