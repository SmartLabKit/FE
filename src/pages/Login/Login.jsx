import { useEffect, useRef, useState } from 'react'
import { keyframes } from '@mui/system'
import {
  ArrowForward,
  CheckCircleOutlined,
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
  FormControlLabel,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

const loginFadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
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

  const identifierRef = useRef(null)
  const passwordRef = useRef(null)
  const enterTimerRef = useRef(null)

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
    <>
      <Typography
        variant="h4"
        sx={{
          mb: 4.5,
          color: '#0F172A',
          fontSize: 30,
          fontWeight: 600,
          letterSpacing: '-0.025em',
          lineHeight: 1.2,
          animation: `${loginFadeIn} 380ms cubic-bezier(0.22, 1, 0.36, 1) 50ms both`,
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
          animation: `${loginFadeIn} 420ms cubic-bezier(0.22, 1, 0.36, 1) 120ms both`,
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
    </>
  )
}

export default Login
