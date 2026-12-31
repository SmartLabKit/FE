import { Suspense, useState } from 'react'
import { keyframes } from '@mui/system'
import { HelpOutlined } from '@mui/icons-material'
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { Outlet } from 'react-router-dom'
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

export default function AuthLayout() {
  const [infoModal, setInfoModal] = useState(null)
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('lg'))

  return (
    <Box
      sx={{
        position: 'relative',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', lg: '60% 40%' },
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
            minHeight: { lg: 384 },
          }}
        >
          <Box
            sx={{
              display: { xs: 'flex', lg: 'none' },
              alignItems: 'center',
              mb: 3,
            }}
          >
            <BrandLogo size={32} />
          </Box>

          <Suspense fallback={
            <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 320 }}>
              <CircularProgress size={24} aria-label="Đang tải" />
            </Box>
          }>
            <Outlet />
          </Suspense>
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
