import { useRef, useState } from 'react'
import {
  ArrowForward,
  HelpOutlined,
  LockOutlined,
  PersonOutlined,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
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
  useMediaQuery,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import BrandLogo from '../../components/common/BrandLogo'
import loginHeroVideo from '../../assets/login-hero.mp4'

function Login() {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberLogin, setRememberLogin] = useState(true)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [fieldError, setFieldError] = useState(null) // 'identifier' | 'password' | null
  const [infoModal, setInfoModal] = useState(null) // 'support' | 'privacy' | 'terms' | null

  const identifierRef = useRef(null)
  const passwordRef = useRef(null)
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('md'))

  const navigate = useNavigate()
  const { login } = useAuth()

  const clearError = () => {
    if (errorMessage) setErrorMessage('')
    if (fieldError) setFieldError(null)
  }

  // Xử lý đăng nhập thông qua API POST /api/auth/login
  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')
    setFieldError(null)

    if (!identifier.trim()) {
      setErrorMessage('Vui lòng nhập email hoặc tên đăng nhập')
      setFieldError('identifier')
      identifierRef.current?.focus()
      return
    }
    if (identifier.trim().length > 255) {
      setErrorMessage('Email hoặc tên đăng nhập tối đa 255 ký tự')
      setFieldError('identifier')
      identifierRef.current?.focus()
      return
    }
    if (!password.trim()) {
      setErrorMessage('Vui lòng nhập mật khẩu')
      setFieldError('password')
      passwordRef.current?.focus()
      return
    }
    if (password.length > 128) {
      setErrorMessage('Mật khẩu tối đa 128 ký tự')
      setFieldError('password')
      passwordRef.current?.focus()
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
      {isDesktop && (
        <Box
          component="section"
          aria-label="Giới thiệu SmartLabKit"
          sx={{
            display: 'flex',
            position: 'relative',
            overflow: 'hidden',
            flexDirection: 'column',
            justifyContent: 'space-between',
            p: { md: 4, lg: 5.5 },
            color: '#fff',
            background: '#0F172A',
          }}
        >
          <Box
            component="video"
            src={loginHeroVideo}
            autoPlay
            loop
            muted
            playsInline
            sx={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              pointerEvents: 'none',
            }}
          />
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.62) 0%, rgba(15, 23, 42, 0.22) 45%, rgba(15, 23, 42, 0.90) 100%)',
              pointerEvents: 'none',
            }}
          />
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
              <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.72)', display: 'block' }}>
                Hệ thống quản lý thiết bị
              </Typography>
            </Box>
          </Box>

          <Box sx={{ position: 'relative', maxWidth: 420, mt: 'auto', pb: 2 }}>
            <Typography
              sx={{
                color: 'rgba(241, 245, 249, 0.9)',
                fontSize: 13.5,
                lineHeight: 1.6,
                textShadow: '0 1px 8px rgba(0, 0, 0, 0.45)',
              }}
            >
              Quản lý kho linh kiện, mượn trả và kiểm kê phòng lab trên một nền tảng thống nhất.
            </Typography>
          </Box>

          <Typography variant="caption" sx={{ position: 'relative', color: 'rgba(203, 213, 225, 0.72)', fontSize: 12 }}>
            Bảo mật phiên đăng nhập theo vai trò · SmartLabKit
          </Typography>
        </Box>
      )}

      <Box
        component="main"
        sx={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          minHeight: '100vh',
          px: { xs: 2, sm: 5, md: 6 },
          py: { xs: 2, sm: 3.5 },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: { xs: 'space-between', md: 'flex-end' },
            alignItems: 'center',
            gap: 1.5,
            color: '#475569',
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
            sx={{
              minWidth: 0,
              minHeight: { xs: 44, md: 32 },
              px: 1,
              whiteSpace: 'nowrap',
              fontSize: 12.5,
              textTransform: 'none',
              fontWeight: 600,
            }}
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
            p: { xs: 2.5, sm: 4 },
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
          <Typography variant="body2" sx={{ color: '#475569', display: 'block', mb: 3, fontSize: 13.5 }}>
            Dùng email hoặc tài khoản SmartLabKit
          </Typography>

          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2.25, borderRadius: 2, fontSize: 13 }}>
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
              inputRef={identifierRef}
              fullWidth
              required
              error={fieldError === 'identifier'}
              placeholder="VD: kho01 hoặc email"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value)
                clearError()
              }}
              autoComplete="username"
              sx={{
                mb: 2,
                '& .MuiOutlinedInput-root': {
                  minHeight: 44,
                  borderRadius: 2,
                  bgcolor: '#FFFFFF',
                  '& fieldset': { borderColor: fieldError === 'identifier' ? undefined : '#CBD5E1' },
                  '&:hover fieldset': { borderColor: fieldError === 'identifier' ? undefined : '#94A3B8' },
                },
                '& input': {
                  py: 1,
                  fontSize: { xs: 16, md: 13.5 },
                  '&::placeholder': { color: '#64748B', opacity: 1 },
                },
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
              inputRef={passwordRef}
              fullWidth
              required
              error={fieldError === 'password'}
              type={showPassword ? 'text' : 'password'}
              placeholder="Nhập mật khẩu"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                clearError()
              }}
              autoComplete="current-password"
              sx={{
                '& .MuiOutlinedInput-root': {
                  minHeight: 44,
                  borderRadius: 2,
                  bgcolor: '#FFFFFF',
                  '& fieldset': { borderColor: fieldError === 'password' ? undefined : '#CBD5E1' },
                  '&:hover fieldset': { borderColor: fieldError === 'password' ? undefined : '#94A3B8' },
                },
                '& input': {
                  py: 1,
                  fontSize: { xs: 16, md: 13.5 },
                  '&::placeholder': { color: '#64748B', opacity: 1 },
                },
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
                        sx={{ width: { xs: 44, md: 36 }, height: { xs: 44, md: 36 } }}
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
                gap: 1,
                mt: 1,
                mb: 2,
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={rememberLogin}
                    onChange={(event) => setRememberLogin(event.target.checked)}
                    size="small"
                    sx={{ p: { xs: 1, md: 0.5 }, mr: 0.25 }}
                  />
                }
                label="Ghi nhớ đăng nhập"
                sx={{
                  m: 0,
                  '& .MuiFormControlLabel-label': { color: '#475569', fontSize: 12.5, whiteSpace: 'nowrap' },
                }}
              />
              <Button
                type="button"
                size="small"
                onClick={() => navigate('/forgot-password')}
                sx={{
                  px: 0.5,
                  minWidth: 0,
                  minHeight: { xs: 44, md: 32 },
                  whiteSpace: 'nowrap',
                  textTransform: 'none',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#0058be',
                }}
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
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
            color: '#475569',
            fontSize: 12,
          }}
        >
          <Typography variant="caption" sx={{ fontSize: 12, color: '#475569', whiteSpace: 'nowrap' }}>
            © 2026 SmartLabKit
          </Typography>
          <Box sx={{ display: 'flex', gap: { xs: 1, sm: 2 }, alignItems: 'center' }}>
            <Button
              size="small"
              color="inherit"
              onClick={() => setInfoModal('privacy')}
              sx={{
                px: 0.5,
                minWidth: 0,
                minHeight: { xs: 44, md: 28 },
                whiteSpace: 'nowrap',
                textTransform: 'none',
                fontSize: 12,
                color: '#475569',
              }}
            >
              Quyền riêng tư
            </Button>
            <Button
              size="small"
              color="inherit"
              onClick={() => setInfoModal('terms')}
              sx={{
                px: 0.5,
                minWidth: 0,
                minHeight: { xs: 44, md: 28 },
                whiteSpace: 'nowrap',
                textTransform: 'none',
                fontSize: 12,
                color: '#475569',
              }}
            >
              Điều khoản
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
