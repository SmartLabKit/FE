import { useState } from 'react'
import {
  ArrowForward,
  Check,
  HelpOutlined,
  LockOutlined,
  PersonOutlined,
  ShieldOutlined,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material'
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Paper,
  TextField,
  Typography,
  Alert,
  CircularProgress,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import BrandLogo from '../../components/common/BrandLogo'

function Login() {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberLogin, setRememberLogin] = useState(true)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [infoModal, setInfoModal] = useState(null) // 'support' | 'privacy' | 'terms' | null

  const navigate = useNavigate()
  const { login } = useAuth()

  // Xử lý đăng nhập thông qua API POST /api/auth/login
  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')

    if (!identifier.trim()) {
      setErrorMessage('Vui lòng nhập email hoặc tên đăng nhập')
      return
    }
    if (identifier.trim().length > 255) {
      setErrorMessage('Email hoặc tên đăng nhập tối đa 255 ký tự')
      return
    }
    if (!password.trim()) {
      setErrorMessage('Vui lòng nhập mật khẩu')
      return
    }
    if (password.length > 128) {
      setErrorMessage('Mật khẩu tối đa 128 ký tự')
      return
    }

    setLoading(true)
    try {
      const result = await login(identifier.trim(), password)
      if (result.success && result.user) {
        navigate(result.user.defaultRoute || '/class-setup')
      } else {
        setErrorMessage(result.error || 'Email/username hoặc mật khẩu không chính xác')
      }
    } catch (err) {
      setErrorMessage(err.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
        minHeight: '100vh',
        bgcolor: '#F8FAFC',
      }}
    >
      <Box
        component="section"
        aria-label="Giới thiệu SmartLabKit"
        sx={{
          display: { xs: 'none', md: 'flex' },
          position: 'relative',
          overflow: 'hidden',
          flexDirection: 'column',
          justifyContent: 'space-between',
          p: { md: 4, lg: 5.5 },
          color: '#fff',
          background:
            'radial-gradient(circle at 85% 15%, rgba(56, 189, 248, 0.14), transparent 42%), radial-gradient(circle at 15% 85%, rgba(22, 163, 74, 0.14), transparent 45%), linear-gradient(155deg, #161B2E 0%, #0F172A 100%)',
          '&::before': {
            content: '""',
            position: 'absolute',
            inset: 0,
            opacity: 0.06,
            backgroundImage:
              'radial-gradient(#ffffff 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            pointerEvents: 'none',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            position: 'relative',
          }}
        >
          <Box sx={{ bgcolor: '#ffffff', borderRadius: 2, p: 0.55, display: 'flex', boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }}>
            <BrandLogo collapsed size={34} />
          </Box>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700, letterSpacing: -0.2, lineHeight: 1.2 }}>
              SmartLabKit
            </Typography>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)', display: 'block' }}>
              Hệ thống quản lý thiết bị
            </Typography>
          </Box>
        </Box>

        <Box sx={{ position: 'relative', maxWidth: 480, my: 'auto', py: 3 }}>
          <Paper
            elevation={0}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.8,
              mb: 2.5,
              px: 1.4,
              py: 0.55,
              color: '#93C5FD',
              bgcolor: 'rgba(59, 130, 246, 0.12)',
              border: '1px solid rgba(147, 197, 253, 0.28)',
              borderRadius: 999,
            }}
          >
            <ShieldOutlined sx={{ fontSize: 15 }} />
            <Typography variant="caption" sx={{ fontWeight: 600 }}>
              Cổng truy cập nội bộ
            </Typography>
          </Paper>
          <Typography
            variant="h3"
            sx={{
              mb: 2,
              fontSize: { md: '2rem', lg: '2.35rem' },
              lineHeight: 1.18,
              fontWeight: 700,
              letterSpacing: -0.5,
            }}
          >
            Mỗi thiết bị đúng chỗ.
            <br />
            Mỗi yêu cầu đúng quy trình.
          </Typography>
          <Typography
            sx={{
              mb: 3,
              maxWidth: 440,
              color: 'rgba(226, 232, 240, 0.78)',
              fontSize: 14,
              lineHeight: 1.7,
            }}
          >
            Không gian làm việc thống nhất cho Quản lý kho, Nhân viên Lab, Giảng viên và Sinh viên.
          </Typography>
          <Box sx={{ display: 'grid', gap: 1.25 }}>
            {[
              'Phân quyền chặt chẽ theo vai trò và phòng lab',
              'Theo dõi tồn kho, mượn trả & kiểm kê minh bạch',
              'Đồng bộ dữ liệu & cảnh báo theo thời gian thực',
            ].map((item) => (
              <Box key={item} sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <Box
                  sx={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: 'rgba(34, 197, 94, 0.18)',
                    color: '#4ADE80',
                    flexShrink: 0,
                  }}
                >
                  <Check sx={{ fontSize: 14 }} />
                </Box>
                <Typography variant="body2" sx={{ color: 'rgba(241, 245, 249, 0.9)', fontSize: 13.5 }}>
                  {item}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        <Typography variant="caption" sx={{ position: 'relative', color: 'rgba(203, 213, 225, 0.55)', fontSize: 12 }}>
          Bảo mật phiên đăng nhập theo vai trò · SmartLabKit
        </Typography>
      </Box>

      <Box
        component="main"
        sx={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          minHeight: '100vh',
          px: { xs: 2.5, sm: 5, md: 6 },
          py: { xs: 2.5, sm: 3.5 },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: { xs: 'space-between', md: 'flex-end' },
            alignItems: 'center',
            gap: 1.5,
            color: 'text.secondary',
          }}
        >
          <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center' }}>
            <BrandLogo size={28} />
          </Box>
          <Button
            size="small"
            color="inherit"
            onClick={() => setInfoModal('support')}
            startIcon={<HelpOutlined sx={{ fontSize: 16 }} />}
            sx={{ minWidth: 0, whiteSpace: 'nowrap', fontSize: 12, textTransform: 'none', fontWeight: 600 }}
          >
            Cần hỗ trợ?
          </Button>
        </Box>

        <Paper
          elevation={0}
          sx={{
            width: '100%',
            maxWidth: 420,
            mx: 'auto',
            my: 'auto',
            p: { xs: 3, sm: 4 },
            borderRadius: 3,
            bgcolor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            boxShadow: '0 12px 32px -12px rgba(15, 23, 42, 0.1)',
          }}
        >
          <Typography
            variant="h4"
            sx={{ mb: 0.75, color: '#0F172A', fontSize: 24, fontWeight: 700, lineHeight: 1.25 }}
          >
            Đăng nhập
          </Typography>
          <Typography variant="body2" sx={{ color: '#64748B', display: 'block', mb: 3, fontSize: 13.5 }}>
            Nhập email hoặc tên đăng nhập SmartLabKit của bạn
          </Typography>

          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2.25, borderRadius: 2, fontSize: 12.5 }}>
              {errorMessage}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Typography
              component="label"
              htmlFor="login-email"
              variant="caption"
              sx={{ display: 'block', mb: 0.75, color: '#1E293B', fontWeight: 600, fontSize: 12.5 }}
            >
              Email hoặc Tên đăng nhập
            </Typography>
            <TextField
              id="login-email"
              fullWidth
              required
              placeholder="VD: kho01 hoặc ten@fpt.edu.vn"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              sx={{
                mb: 2,
                '& .MuiOutlinedInput-root': {
                  height: 44,
                  borderRadius: 2,
                  bgcolor: '#FFFFFF',
                  '& fieldset': { borderColor: '#CBD5E1' },
                  '&:hover fieldset': { borderColor: '#94A3B8' },
                },
                '& input': { py: 1, fontSize: 13.5 },
                '& input:-webkit-autofill': {
                  WebkitBoxShadow: '0 0 0 100px #FFFFFF inset',
                  WebkitTextFillColor: '#0F172A',
                },
              }}
              slotProps={{
                htmlInput: { 'aria-label': 'Email hoặc Username' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <PersonOutlined sx={{ color: '#64748B', fontSize: 19 }} />
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Typography
              component="label"
              htmlFor="login-password"
              variant="caption"
              sx={{ display: 'block', mb: 0.75, color: '#1E293B', fontWeight: 600, fontSize: 12.5 }}
            >
              Mật khẩu
            </Typography>
            <TextField
              id="login-password"
              fullWidth
              required
              type={showPassword ? 'text' : 'password'}
              placeholder="Nhập mật khẩu"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              sx={{
                '& .MuiOutlinedInput-root': {
                  height: 44,
                  borderRadius: 2,
                  bgcolor: '#FFFFFF',
                  '& fieldset': { borderColor: '#CBD5E1' },
                  '&:hover fieldset': { borderColor: '#94A3B8' },
                },
                '& input': { py: 1, fontSize: 13.5 },
                '& input:-webkit-autofill': {
                  WebkitBoxShadow: '0 0 0 100px #FFFFFF inset',
                  WebkitTextFillColor: '#0F172A',
                },
              }}
              slotProps={{
                htmlInput: { 'aria-label': 'Mật khẩu' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlined sx={{ color: '#64748B', fontSize: 18 }} />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        onClick={() => setShowPassword((visible) => !visible)}
                        edge="end"
                        size="small"
                      >
                        {showPassword ? (
                          <VisibilityOff sx={{ fontSize: 18 }} />
                        ) : (
                          <Visibility sx={{ fontSize: 18 }} />
                        )}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                mt: 1.5,
                mb: 2.5,
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={rememberLogin}
                    onChange={(event) => setRememberLogin(event.target.checked)}
                    size="small"
                    sx={{ p: 0.5, mr: 0.4 }}
                  />
                }
                label="Ghi nhớ đăng nhập"
                sx={{
                  m: 0,
                  '& .MuiFormControlLabel-label': { color: '#475569', fontSize: 12.5 },
                }}
              />
              <Button
                type="button"
                size="small"
                onClick={() => navigate('/forgot-password')}
                sx={{ p: 0, minWidth: 0, textTransform: 'none', fontSize: 12.5, fontWeight: 600, color: '#0058be' }}
              >
                Quên mật khẩu?
              </Button>
            </Box>

            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={loading}
              endIcon={loading ? <CircularProgress size={16} color="inherit" /> : <ArrowForward />}
              sx={{
                minHeight: 44,
                borderRadius: 2,
                textTransform: 'none',
                fontSize: 14,
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(22, 27, 46, 0.18)',
                bgcolor: '#161B2E',
                '&:hover': { bgcolor: '#0F172A', boxShadow: '0 6px 16px rgba(22, 27, 46, 0.24)' },
              }}
            >
              {loading ? 'Đang xác thực...' : 'Đăng nhập'}
            </Button>
          </Box>
        </Paper>

        <Box
          component="footer"
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
            color: '#81899a',
            fontSize: 11,
          }}
        >
          <Typography variant="caption" sx={{ fontSize: 11 }}>
            © 2026 SmartLabKit
          </Typography>
          <Box sx={{ display: 'flex', gap: { xs: 1, sm: 2 } }}>
            <Button
              size="small"
              color="inherit"
              onClick={() => setInfoModal('privacy')}
              sx={{ p: 0, minWidth: 0, textTransform: 'none', fontSize: 11 }}
            >
              Quyền riêng tư
            </Button>
            <Button
              size="small"
              color="inherit"
              onClick={() => setInfoModal('terms')}
              sx={{ p: 0, minWidth: 0, textTransform: 'none', fontSize: 11 }}
            >
              Điều khoản sử dụng
            </Button>
          </Box>
        </Box>
      </Box>

      {/* Dialog thông tin hỗ trợ / quyền riêng tư / điều khoản */}
      <Dialog open={Boolean(infoModal)} onClose={() => setInfoModal(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: 16, fontWeight: 700 }}>
          {infoModal === 'support' && 'Hỗ trợ đăng nhập SmartLabKit'}
          {infoModal === 'privacy' && 'Quyền riêng tư'}
          {infoModal === 'terms' && 'Điều khoản sử dụng'}
        </DialogTitle>
        <DialogContent dividers>
          {infoModal === 'support' && (
            <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
              Nếu bạn chưa có tài khoản hoặc gặp sự cố đăng nhập, vui lòng liên hệ Quản trị viên đơn vị hoặc Lab Staff qua email <strong>hello@smartlabkit.vn</strong> (028 7300 2026). Nếu quên mật khẩu, bạn có thể dùng chức năng <strong>Quên mật khẩu?</strong> ngay tại màn hình đăng nhập.
            </Typography>
          )}
          {infoModal === 'privacy' && (
            <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
              SmartLabKit chỉ thu thập và lưu trữ thông tin tài khoản, lịch sử mượn trả và nhật ký thao tác phục vụ vận hành phòng lab nội bộ của đơn vị giáo dục.
            </Typography>
          )}
          {infoModal === 'terms' && (
            <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
              Người dùng có trách nhiệm bảo mật thông tin đăng nhập cá nhân, tuân thủ quy định mượn - trả thiết bị và báo cáo kịp thời khi phát sinh hư hỏng hoặc mất mát.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInfoModal(null)} size="small">
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default Login
