import { useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  TextField,
  Typography,
} from '@mui/material'
import {
  ArrowBack,
  ArrowForward,
  EmailOutlined,
} from '@mui/icons-material'
import { useNavigate } from 'react-router-dom'
import { authService } from '../../services/authService'

export default function ForgotPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [hasFieldError, setHasFieldError] = useState(false)
  const emailRef = useRef(null)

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
    <>
      <Typography
        variant="h4"
        sx={{ mb: 1, color: '#0F172A', fontSize: 30, fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.2 }}
      >
        Quên mật khẩu
      </Typography>
      <Typography variant="body2" sx={{ color: '#475569', display: 'block', mb: 3, fontSize: 13.5 }}>
        Nhập email tài khoản để nhận mã đặt lại mật khẩu
      </Typography>

      {errorMsg && (
        <Alert severity="error" sx={{ mb: 2.25, borderRadius: '8px', fontSize: 13 }}>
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
              borderRadius: '8px',
              bgcolor: '#FFFFFF',
              '& fieldset': { borderColor: hasFieldError ? undefined : '#CBD5E1' },
              '&:hover fieldset': { borderColor: hasFieldError ? undefined : '#94A3B8' },
            },
            '& input': {
              py: 1,
              color: '#0F172A',
                fontSize: { xs: 16, lg: 13 },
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
            borderRadius: '8px',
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
              minHeight: { xs: 44, lg: 32 },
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
    </>
  )
}
