import { Box, Typography } from '@mui/material'
import logoUrl from '../../assets/logo.svg'
import logoWhiteUrl from '../../assets/logo-white.svg'

interface BrandLogoProps {
  /** true: chỉ hiển thị icon logo vuông; false: logo + tên "SmartLabKit". */
  collapsed?: boolean
  /** Kích thước cạnh icon (px). */
  size?: number
  /** Dòng phụ dưới tên thương hiệu (chỉ hiện khi mở rộng). */
  subtitle?: string
  /** Màu chữ tên thương hiệu. */
  color?: string
  /** Biến thể logo: 'default' cho nền sáng, 'white' cho nền tối. */
  variant?: 'default' | 'white'
}

/** Logo SmartLabKit dùng chung (Sidebar, Đăng nhập, Quên mật khẩu...). */
export default function BrandLogo({
  collapsed = false,
  size = 36,
  subtitle,
  color = '#0B4F96',
  variant = 'default',
}: BrandLogoProps) {
  const src = variant === 'white' ? logoWhiteUrl : logoUrl

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      <Box
        component="img"
        src={src}
        alt="SmartLabKit"
        draggable={false}
        sx={{ width: size, height: size, flexShrink: 0, display: 'block', objectFit: 'contain' }}
      />
      {!collapsed && (
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 800, color, lineHeight: 1.1, fontSize: 16 }}>
            SmartLabKit
          </Typography>
          {subtitle && (
            <Typography noWrap sx={{ color: '#808999', fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>
              {subtitle}
            </Typography>
          )}
        </Box>
      )}
    </Box>
  )
}
