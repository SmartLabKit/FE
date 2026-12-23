import { Box, Typography, useTheme } from '@mui/material'

const DOT_COLORS = {
  success: '#16a34a',
  info: '#3b82f6',
  primary: '#3b82f6',
  warning: '#d99b26',
  error: '#ef4444',
  secondary: '#8b5cf6',
  purple: '#8b5cf6',
  default: '#94a3b8',
}

export default function DotStatus({ color = 'default', label, sx }) {
  const { palette } = useTheme()
  const dotColor = color?.[palette.mode] ?? DOT_COLORS[color] ?? color

  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, whiteSpace: 'nowrap', ...sx }}>
      <Box
        component="span"
        sx={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          bgcolor: dotColor,
          flexShrink: 0,
        }}
      />
      <Typography component="span" sx={{ fontSize: 13.5, fontWeight: 500, color: 'text.primary' }}>
        {label}
      </Typography>
    </Box>
  )
}
