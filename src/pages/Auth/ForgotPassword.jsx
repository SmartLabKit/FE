import { useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  Paper,
  TextField,
  Typography,
  useMediaQuery,
} from '@mui/material'
import {
  ArrowBack,
  ArrowForward,
  EmailOutlined,
} from '@mui/icons-material'
import { useNavigate } from 'react-router-dom'
import { authService } from '../../services/authService'
import BrandLogo from '../../components/common/BrandLogo'
import loginHeroVideo from '../../assets/login-hero.mp4'

export default function ForgotPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [hasFieldError, setHasFieldError] = useState(false)
  const emailRef = useRef(null)
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('md'))

  // Gửi yêu cầu đặt lại mật khẩu POST /api/auth/forgot-password
  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setHasFieldError(false)

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setErrorMsg('Vui lòng nhập địa chỉ email')
      setHasFieldError(true)
      emailRef.current?.focus()
      return
    }
    if (trimmedEmail.length > 255) {
      setErrorMsg('Email tối đa 255 ký tự')
      setHasFieldError(true)
      emailRef.current?.focus()
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Địa chỉ email không hợp lệ')
      setHasFieldError(true)
      emailRef.current?.focus()
      return
    }

    setLoading(true)
    try {
      await authService.forgotPassword({ email: trimmedEmail })
      navigate(`/reset-password?email=${encodeURIComponent(trimmedEmail)}`)
    } catch (err) {
      setErrorMsg(err.message || 'Không thể gửi yêu cầu đặt lại mật khẩu')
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
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, position: 'relative' }}>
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
        <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center' }}>
          <BrandLogo size={28} />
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
            Quên mật khẩu
          </Typography>
          <Typography variant="body2" sx={{ color: '#475569', display: 'block', mb: 3, fontSize: 13.5 }}>
            Nhập email tài khoản để nhận mã đặt lại mật khẩu
          </Typography>

          {errorMsg && (
            <Alert severity="error" sx={{ mb: 2.25, borderRadius: 2, fontSize: 13 }}>
              {errorMsg}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Typography
              component="label"
              htmlFor="forgot-email"
              variant="caption"
              sx={{ display: 'block', mb: 0.75, color: '#1E293B', fontWeight: 600, fontSize: 12.5 }}
            >
              Địa chỉ Email
            </Typography>
            <TextField
              id="forgot-email"
              inputRef={emailRef}
              fullWidth
              required
              error={hasFieldError}
              type="email"
              placeholder="VD: ten@smartlabkit.vn"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (errorMsg) setErrorMsg('')
                if (hasFieldError) setHasFieldError(false)
              }}
              autoComplete="email"
              slotProps={{
                htmlInput: { maxLength: 255, 'aria-label': 'Địa chỉ Email' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <EmailOutlined sx={{ color: '#64748B', fontSize: 19 }} />
                    </InputAdornment>
                  ),
                },
              }}
              sx={{
                mb: 2.5,
                '& .MuiOutlinedInput-root': {
                  minHeight: 44,
                  borderRadius: 2,
                  bgcolor: '#FFFFFF',
                  '& fieldset': { borderColor: hasFieldError ? undefined : '#CBD5E1' },
                  '&:hover fieldset': { borderColor: hasFieldError ? undefined : '#94A3B8' },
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
            />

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
                color: '#FFFFFF',
                boxShadow: 'none',
                bgcolor: '#0B4F96',
                '&:hover': { bgcolor: '#083D75', boxShadow: 'none' },
                '&:active': { bgcolor: '#062F5C', boxShadow: 'none' },
                '&.Mui-disabled': { bgcolor: '#94A3B8', color: 'rgba(255, 255, 255, 0.85)' },
              }}
            >
              {loading ? 'Đang gửi mã...' : 'Gửi mã xác thực'}
            </Button>

            <Box sx={{ mt: 2, textAlign: 'center' }}>
              <Button
                type="button"
                size="small"
                startIcon={<ArrowBack sx={{ fontSize: 16 }} />}
                onClick={() => navigate('/login')}
                sx={{
                  minHeight: { xs: 44, md: 32 },
                  px: 1,
                  whiteSpace: 'nowrap',
                  textTransform: 'none',
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#475569',
                }}
              >
                Quay lại Đăng nhập
              </Button>
            </Box>
          </Box>
        </Paper>

        <Box component="footer" sx={{ color: '#475569', fontSize: 12 }}>
          <Typography variant="caption" sx={{ fontSize: 12, color: '#475569', whiteSpace: 'nowrap' }}>
            © 2026 SmartLabKit
          </Typography>
        </Box>
      </Box>
    </Box>
  )
}
