import { useState } from 'react'
import {
  ArrowForward,
  Check,
  HelpOutlined,
  InfoOutlined,
  Language,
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
  Tooltip,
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
        gridTemplateColumns: { xs: '1fr', md: '1.03fr 0.97fr' },
        minHeight: '100vh',
        bgcolor: '#fff',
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
          p: { md: '40px 5.2vw', lg: '44px 5.2vw' },
          color: '#fff',
          background:
            'radial-gradient(ellipse at 78% 78%, rgba(0, 91, 177, 0.22), transparent 45%), linear-gradient(135deg, #124b89 0%, #0756a7 55%, #064b91 100%)',
          '&::before': {
            content: '""',
            position: 'absolute',
            inset: 0,
            opacity: 0.12,
            backgroundImage:
              'linear-gradient(115deg, transparent 42%, rgba(255,255,255,0.2) 42.2%, transparent 42.6%), linear-gradient(25deg, transparent 58%, rgba(255,255,255,0.16) 58.2%, transparent 58.6%)',
            pointerEvents: 'none',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.6,
            position: 'relative',
          }}
        >
          <Box sx={{ bgcolor: '#ffffff', borderRadius: 1.5, p: 0.5, display: 'flex' }}>
            <BrandLogo collapsed size={36} />
          </Box>
          <Typography variant="h5" sx={{ fontWeight: 700, letterSpacing: 0.1 }}>
            SmartLabKit
          </Typography>
        </Box>

        <Box sx={{ position: 'relative', maxWidth: 520, my: 5 }}>
          <Paper
            elevation={0}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.8,
              mb: 2.2,
              px: 1.2,
              py: 0.6,
              color: '#fff',
              bgcolor: 'rgba(255,255,255,0.12)',
              border: '1px solid rgba(255,255,255,0.35)',
              borderRadius: 1,
            }}
          >
            <ShieldOutlined sx={{ fontSize: 16 }} />
            <Typography variant="caption" sx={{ fontWeight: 600 }}>
              Cổng truy cập SmartLabKit
            </Typography>
          </Paper>
          <Typography
            variant="h3"
            sx={{
              mb: 2,
              fontSize: { md: '2.15rem', lg: '2.45rem' },
              lineHeight: 1.13,
              fontWeight: 750,
              letterSpacing: -0.6,
            }}
          >
            Mỗi thiết bị đúng chỗ.
            <br />
            Mỗi yêu cầu đúng quy trình trên SmartLabKit.
          </Typography>
          <Typography
            sx={{
              mb: 2,
              maxWidth: 500,
              color: 'rgba(255,255,255,0.82)',
              fontSize: 14,
              lineHeight: 1.8,
            }}
          >
            Truy cập không gian làm việc của bạn trên SmartLabKit để quản lý tồn
            kho, phê duyệt yêu cầu hoặc theo dõi lịch mượn trả.
          </Typography>
          <Box sx={{ display: 'grid', gap: 1 }}>
            {[
              'Phân quyền theo vai trò và đơn vị',
              'Lịch sử thao tác được lưu đầy đủ',
              'Dữ liệu SmartLabKit đồng bộ theo thời gian thực',
            ].map((item) => (
              <Box key={item} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Check
                  sx={{
                    p: 0.25,
                    fontSize: 20,
                    bgcolor: 'rgba(255,255,255,0.2)',
                    borderRadius: 0.5,
                  }}
                />
                <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.92)' }}>
                  {item}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        <Paper
          elevation={0}
          sx={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 1.2,
            px: 1.5,
            py: 1.3,
            color: '#fff',
            bgcolor: 'rgba(4,43,87,0.2)',
            border: '1px solid rgba(255,255,255,0.28)',
            borderRadius: 1,
          }}
        >
          <LockOutlined sx={{ fontSize: 20 }} />
          <Box>
            <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>
              Kết nối an toàn
            </Typography>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.76)' }}>
              Phiên đăng nhập được bảo vệ qua JWT và tự động kết thúc khi hết hạn.
            </Typography>
          </Box>
        </Paper>
      </Box>

      <Box
        component="main"
        sx={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          minHeight: '100vh',
          px: { xs: 3, sm: 6, md: '6.5vw', lg: '6.5vw' },
          py: { xs: 3, sm: 4 },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: { xs: 'space-between', md: 'flex-end' },
            alignItems: 'center',
            gap: { xs: 1.5, sm: 2.5 },
            color: 'text.secondary',
          }}
        >
          {/* Hiển thị logo gọn ở mobile vì panel giới thiệu bên trái bị ẩn */}
          <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center' }}>
            <BrandLogo size={28} />
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 } }}>
            <Typography
              variant="caption"
              sx={{ display: { xs: 'none', lg: 'block' }, whiteSpace: 'nowrap' }}
            >
              SmartLabKit - Hệ thống quản lý phòng lab
            </Typography>
            <Button
              size="small"
              color="inherit"
              onClick={() => setInfoModal('support')}
              startIcon={<HelpOutlined />}
              sx={{ minWidth: 0, whiteSpace: 'nowrap', fontSize: 11 }}
            >
              Cần hỗ trợ?
            </Button>
            <Tooltip title="Ngôn ngữ hiện tại: Tiếng Việt">
              <Button
                size="small"
                color="inherit"
                startIcon={<Language />}
                sx={{ minWidth: 0, whiteSpace: 'nowrap', fontSize: 11 }}
              >
                Tiếng Việt
              </Button>
            </Tooltip>
          </Box>
        </Box>

        <Box sx={{ width: '100%', maxWidth: 440, mx: 'auto', my: { xs: 3, md: 5 } }}>
          <Typography
            variant="h4"
            sx={{ mb: 0.8, color: '#172033', fontSize: 24, fontWeight: 750, lineHeight: 1.3 }}
          >
            Đăng nhập vào{' '}
            <br />
            SmartLabKit
          </Typography>
          <Typography variant="caption" sx={{ color: '#6b7280', display: 'block', mb: 2 }}>
            Nhập email hoặc tên đăng nhập của tài khoản đơn vị
          </Typography>

          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: 1.5, fontSize: 12 }}>
              {errorMessage}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Typography
              component="label"
              htmlFor="login-email"
              variant="caption"
              sx={{ display: 'block', mb: 0.6, color: '#263247', fontWeight: 700 }}
            >
              Email hoặc Username
            </Typography>
            <TextField
              id="login-email"
              fullWidth
              required
              placeholder="Nhập email hoặc tên đăng nhập"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              sx={{
                mb: 1.5,
                '& .MuiOutlinedInput-root': { height: 40, borderRadius: 1 },
                '& input': { py: 1, fontSize: 12 },
              }}
              slotProps={{
                htmlInput: { 'aria-label': 'Email hoặc Username' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <PersonOutlined sx={{ color: '#778195', fontSize: 20 }} />
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Typography
              component="label"
              htmlFor="login-password"
              variant="caption"
              sx={{ display: 'block', mb: 0.6, color: '#263247', fontWeight: 700 }}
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
                '& .MuiOutlinedInput-root': { height: 40, borderRadius: 1 },
                '& input': { py: 1, fontSize: 12 },
              }}
              slotProps={{
                htmlInput: { 'aria-label': 'Mật khẩu' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlined sx={{ color: '#778195', fontSize: 16 }} />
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
                          <VisibilityOff sx={{ fontSize: 16 }} />
                        ) : (
                          <Visibility sx={{ fontSize: 16 }} />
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
                mt: 1,
                mb: 1.8,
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
                  '& .MuiFormControlLabel-label': { color: 'text.secondary', fontSize: 11 },
                }}
              />
              <Button
                type="button"
                size="small"
                onClick={() => navigate('/forgot-password')}
                sx={{ p: 0, minWidth: 0, textTransform: 'none', fontSize: 11, fontWeight: 700, color: '#0058be' }}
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
                minHeight: 39,
                borderRadius: 1,
                textTransform: 'none',
                fontSize: 12,
                fontWeight: 700,
                boxShadow: 'none',
                bgcolor: '#0058be',
                '&:hover': { bgcolor: '#0049a3' },
              }}
            >
              {loading ? 'Đang xác thực...' : 'Đăng nhập'}
            </Button>

            <Paper
              elevation={0}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                mt: 2.5,
                p: 1.5,
                bgcolor: '#faf9ff',
                border: '1px solid #e5e5f2',
                borderRadius: 1.5,
              }}
            >
              <InfoOutlined sx={{ color: 'primary.main', fontSize: 20, flexShrink: 0 }} />
              <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: 11, lineHeight: 1.6 }}>
                Tài khoản SmartLabKit được cấp và phân quyền bởi Quản trị viên đơn vị. Liên hệ Lab Staff hoặc quản trị viên nếu bạn chưa có tài khoản.
              </Typography>
            </Paper>
          </Box>
        </Box>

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
