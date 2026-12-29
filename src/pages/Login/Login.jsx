import { useEffect, useRef, useState } from 'react'
import { keyframes } from '@mui/system'
import {
  ArrowForward,
  CheckCircleOutlined,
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
  TextField,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import BrandLogo from '../../components/common/BrandLogo'
import LiquidLogo from '../../components/common/LiquidLogo'
import loginHeroVideo from '../../assets/login-hero.mp4'

const laserReveal = keyframes`
  0% { clip-path: inset(0 100% 0 0); opacity: 0.4; }
  15% { opacity: 1; }
  100% { clip-path: inset(0 0% 0 0); opacity: 1; }
`;

const laserScan = keyframes`
  0% { left: 0%; opacity: 0; }
  15% { opacity: 1; }
  85% { opacity: 1; }
  100% { left: 100%; opacity: 0; }
`;

const loginFadeUp = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

const loginShake = keyframes`
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-7px); }
  40% { transform: translateX(6px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(3px); }
`;

function Login() {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberLogin, setRememberLogin] = useState(true)
  const [loading, setLoading] = useState(false)
  const [enteringPortal, setEnteringPortal] = useState(false)
  const [shakeCount, setShakeCount] = useState(0)
  const [errorMessage, setErrorMessage] = useState('')
  const [fieldError, setFieldError] = useState(null) // 'identifier' | 'password' | null
  const [infoModal, setInfoModal] = useState(null) // 'support' | 'privacy' | 'terms' | null

  const identifierRef = useRef(null)
  const passwordRef = useRef(null)
  const enterTimerRef = useRef(null)
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('lg'))

  const navigate = useNavigate()
  const { login } = useAuth()

  useEffect(() => () => {
    if (enterTimerRef.current) clearTimeout(enterTimerRef.current)
  }, [])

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
        const targetRoute = result.user.defaultRoute || '/class-setup'
        try {
          sessionStorage.setItem('sk_login_sweep', '1')
        } catch {
          // ignore storage errors
        }
        setEnteringPortal(true)
        navigate(targetRoute, { replace: true })
        return
      } else {
        setErrorMessage(result.error || 'Email/username hoặc mật khẩu không chính xác')
        setShakeCount((c) => c + 1)
      }
    } catch (err) {
      setErrorMessage(err.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại.')
      setShakeCount((c) => c + 1)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box
      sx={{
        position: 'relative',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', lg: '45% 55%' },
        minHeight: '100vh',
        bgcolor: '#FFFFFF',
        overflow: 'hidden',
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
            p: { lg: 5, xl: 5.5 },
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
            <LiquidLogo size={42} variant="white" />
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, letterSpacing: -0.2, lineHeight: 1.2 }}>
                SmartLabKit
              </Typography>
              
            </Box>
          </Box>

          <Box
            sx={{
              position: 'relative',
              zIndex: 1,
              maxWidth: 420,
              mt: 'auto',
              pb: 3,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <Box
              sx={{
                position: 'relative',
                display: 'inline-block',
                width: 'fit-content',
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  top: '8%',
                  bottom: '8%',
                  width: '2px',
                  borderRadius: '1px',
                  background: 'linear-gradient(180deg, transparent 0%, #38BDF8 50%, transparent 100%)',
                  boxShadow: '0 0 10px 1.5px rgba(56, 189, 248, 0.85)',
                  pointerEvents: 'none',
                  animation: `${laserScan} 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both`,
                  
                },
              }}
            >
              <Typography
                sx={{
                  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                  fontSize: { lg: 30, xl: 36 },
                  fontWeight: 400,
                  lineHeight: 1.2,
                  letterSpacing: '-0.02em',
                  color: '#FFFFFF',
                  textShadow: '0 2px 24px rgba(4, 9, 21, 0.45)',
                  animation: `${laserReveal} 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both`,
                  
                }}
              >
                Mượn nhanh,
              </Typography>
            </Box>
            <Box
              sx={{
                position: 'relative',
                display: 'inline-block',
                width: 'fit-content',
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  top: '8%',
                  bottom: '8%',
                  width: '2px',
                  borderRadius: '1px',
                  background: 'linear-gradient(180deg, transparent 0%, #38BDF8 50%, transparent 100%)',
                  boxShadow: '0 0 10px 1.5px rgba(56, 189, 248, 0.85)',
                  pointerEvents: 'none',
                  animation: `${laserScan} 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.22s both`,
                  
                },
              }}
            >
              <Typography
                sx={{
                  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                  fontSize: { lg: 30, xl: 36 },
                  fontWeight: 400,
                  lineHeight: 1.2,
                  letterSpacing: '-0.02em',
                  color: '#5CB3FF',
                  textShadow: '0 2px 24px rgba(4, 9, 21, 0.45)',
                  animation: `${laserReveal} 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.22s both`,
                  
                }}
              >
                Trả gọn
              </Typography>
            </Box>
          </Box>
        </Box>
      )}

      <Box
        component="main"
        sx={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          minHeight: '100vh',
          bgcolor: '#FFFFFF',
          px: { xs: 3, sm: 5, lg: 6 },
          py: { xs: 2.5, sm: 3.5 },
        }}
      >
        <Box
          aria-hidden="true"
          sx={{
            display: { xs: 'none', lg: 'block' },
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: 96,
            pointerEvents: 'none',
            backgroundImage: 'radial-gradient(#94A3B8 1.5px, transparent 1.5px)',
            backgroundSize: '16px 16px',
            maskImage: 'linear-gradient(to right, rgba(0,0,0,0.45), transparent)',
            WebkitMaskImage: 'linear-gradient(to right, rgba(0,0,0,0.45), transparent)',
          }}
        />

        <Box
          sx={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 1.5,
            color: '#475569',
          }}
        >
          <Button
            size="small"
            color="inherit"
            onClick={() => setInfoModal('support')}
            startIcon={<HelpOutlined sx={{ fontSize: 16 }} />}
            sx={{
              minWidth: 0,
              minHeight: { xs: 44, lg: 32 },
              px: 1,
              whiteSpace: 'nowrap',
              fontSize: 12.5,
              textTransform: 'none',
              fontWeight: 600,
              '&:hover': { color: '#0F172A', bgcolor: 'transparent' },
            }}
          >
            Cần hỗ trợ?
          </Button>
        </Box>

        <Box
          sx={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            maxWidth: 400,
            mx: 'auto',
            my: 'auto',
            py: 3,
          }}
        >
          <Box
            sx={{
              display: { xs: 'flex', lg: 'none' },
              alignItems: 'center',
              mb: 3,
              animation: `${loginFadeUp} 360ms cubic-bezier(0.22, 1, 0.36, 1) both`,
            }}
          >
            <BrandLogo size={32} />
          </Box>

          <Typography
            variant="h4"
            sx={{
              mb: 4.5,
              color: '#0F172A',
              fontSize: 30,
              fontWeight: 600,
              letterSpacing: '-0.025em',
              lineHeight: 1.2,
              animation: `${loginFadeUp} 380ms cubic-bezier(0.22, 1, 0.36, 1) 50ms both`,
            }}
          >
            Đăng nhập
          </Typography>
          

          {errorMessage && (
            <Alert
              key={`err-${shakeCount}`}
              severity="error"
              sx={{
                mb: 2.25,
                borderRadius: '8px',
                fontSize: 13,
                animation: `${loginShake} 360ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both`,
              }}
            >
              {errorMessage}
            </Alert>
          )}

          <Box
            component="form"
            onSubmit={handleSubmit}
            noValidate
            sx={{
              animation: `${loginFadeUp} 420ms cubic-bezier(0.22, 1, 0.36, 1) 120ms both`,
            }}
          >
            <Typography
              component="label"
              htmlFor="login-email"
              variant="caption"
              sx={{ display: 'block', mb: 0.75, color: '#1E293B', fontWeight: 600, fontSize: 12.5 }}
            >
              Email hoặc tên đăng nhập
            </Typography>
            <TextField
              id="login-email"
              inputRef={identifierRef}
              fullWidth
              required
              error={fieldError === 'identifier'}
              placeholder="Nhập email hoặc tên đăng nhập"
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
                  borderRadius: '8px',
                  bgcolor: '#FFFFFF',
                  transition: 'box-shadow 0.15s ease',
                  '& fieldset': { borderColor: fieldError === 'identifier' ? undefined : '#CBD5E1' },
                  '&:hover fieldset': { borderColor: fieldError === 'identifier' ? undefined : '#94A3B8' },
                  '&.Mui-focused': {
                    boxShadow: fieldError === 'identifier' ? undefined : '0 0 0 3px rgba(11, 79, 150, 0.2)',
                    '& fieldset': {
                      borderColor: fieldError === 'identifier' ? undefined : '#0B4F96',
                      borderWidth: '1.5px',
                    },
                  },
                },
                '& input': {
                  py: 1,
                  color: '#0F172A',
                  fontSize: { xs: 16, md: 13.5 },
                  '&::placeholder': { color: '#64748B', opacity: 1 },
                },
                '& input:-webkit-autofill, & input:-webkit-autofill:hover, & input:-webkit-autofill:focus, & input:-webkit-autofill:active': {
                  WebkitBoxShadow: '0 0 0 1000px #FFFFFF inset',
                  WebkitTextFillColor: '#0F172A',
                  caretColor: '#0F172A',
                },
              }}
              slotProps={{
                htmlInput: { 'aria-label': 'Email hoặc tên đăng nhập' },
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
                  borderRadius: '8px',
                  bgcolor: '#FFFFFF',
                  transition: 'box-shadow 0.15s ease',
                  '& fieldset': { borderColor: fieldError === 'password' ? undefined : '#CBD5E1' },
                  '&:hover fieldset': { borderColor: fieldError === 'password' ? undefined : '#94A3B8' },
                  '&.Mui-focused': {
                    boxShadow: fieldError === 'password' ? undefined : '0 0 0 3px rgba(11, 79, 150, 0.2)',
                    '& fieldset': {
                      borderColor: fieldError === 'password' ? undefined : '#0B4F96',
                      borderWidth: '1.5px',
                    },
                  },
                },
                '& input': {
                  py: 1,
                  color: '#0F172A',
                  fontSize: { xs: 16, md: 13.5 },
                  '&::placeholder': { color: '#64748B', opacity: 1 },
                },
                '& input:-webkit-autofill, & input:-webkit-autofill:hover, & input:-webkit-autofill:focus, & input:-webkit-autofill:active': {
                  WebkitBoxShadow: '0 0 0 1000px #FFFFFF inset',
                  WebkitTextFillColor: '#0F172A',
                  caretColor: '#0F172A',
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
                        type="button"
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        onClick={() => setShowPassword((visible) => !visible)}
                        edge="end"
                        sx={{
                          width: { xs: 44, md: 36 },
                          height: { xs: 44, md: 36 },
                          color: '#64748B',
                          '&:hover': { color: '#0F172A', bgcolor: 'rgba(15, 23, 42, 0.04)' },
                        }}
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
                mt: 1.25,
                mb: 2.5,
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={rememberLogin}
                    onChange={(event) => setRememberLogin(event.target.checked)}
                    size="small"
                    sx={{
                      p: { xs: 1, md: 0.5 },
                      mr: 0.25,
                      color: '#CBD5E1',
                      '&.Mui-checked': {
                        color: '#0B4F96',
                      },
                      '&:hover': {
                        bgcolor: 'rgba(11, 79, 150, 0.06)',
                      },
                    }}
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
                  color: '#0B4F96',
                  '&:hover': {
                    color: '#083D75',
                    textDecoration: 'underline',
                    bgcolor: 'transparent',
                  },
                }}
              >
                Quên mật khẩu?
              </Button>
            </Box>

            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={loading || enteringPortal}
              endIcon={
                enteringPortal ? (
                  <CheckCircleOutlined />
                ) : loading ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <ArrowForward />
                )
              }
              sx={{
                minHeight: 44,
                borderRadius: '8px',
                textTransform: 'none',
                fontSize: 14,
                fontWeight: 600,
                color: '#FFFFFF',
                bgcolor: enteringPortal ? '#15803D' : '#0B4F96',
                boxShadow: 'none',
                transition: 'background-color 0.2s ease, transform 0.15s ease',
                '&:hover': {
                  bgcolor: enteringPortal ? '#15803D' : '#083D75',
                  boxShadow: 'none',
                },
                '&:active': {
                  bgcolor: '#062F5C',
                  boxShadow: 'none',
                },
                '&.Mui-disabled': {
                  bgcolor: enteringPortal ? '#15803D' : '#94A3B8',
                  color: enteringPortal ? '#FFFFFF' : 'rgba(255, 255, 255, 0.85)',
                },
              }}
            >
              {enteringPortal ? 'Đang vào hệ thống...' : loading ? 'Đang xác thực...' : 'Đăng nhập'}
            </Button>
          </Box>
        </Box>

        <Box
          component="footer"
          sx={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
            pt: 2,
            borderTop: '1px solid #E2E8F0',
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
                '&:hover': {
                  color: '#0F172A',
                  textDecoration: 'underline',
                  bgcolor: 'transparent',
                },
              }}
            >
              Chính sách bảo mật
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
                '&:hover': {
                  color: '#0F172A',
                  textDecoration: 'underline',
                  bgcolor: 'transparent',
                },
              }}
            >
              Điều khoản sử dụng
            </Button>
          </Box>
        </Box>
      </Box>

      {/* Dialog thông tin hỗ trợ / Chính sách bảo mật / điều khoản */}
      <Dialog open={Boolean(infoModal)} onClose={() => setInfoModal(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: 16, fontWeight: 700 }}>
          {infoModal === 'support' && 'Hỗ trợ đăng nhập SmartLabKit'}
          {infoModal === 'privacy' && 'Chính sách bảo mật'}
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
