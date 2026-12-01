import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'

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
  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      aria-labelledby="logout-confirm-dialog-title"
    >
      <DialogTitle id="logout-confirm-dialog-title" sx={{ fontWeight: 800, fontSize: 16 }}>
        Xác nhận đăng xuất
      </DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 14, color: '#3d4556', lineHeight: 1.6 }}>
          Bạn có chắc chắn muốn đăng xuất ?
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onCancel} disabled={loading} sx={{ textTransform: 'none' }}>
          Hủy
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={loading}
          startIcon={loading ? <CircularProgress size={16} color="inherit" /> : undefined}
          sx={{ textTransform: 'none', fontWeight: 700 }}
        >
          {loading ? 'Đang đăng xuất...' : 'Đăng xuất'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
