import { Chip, useTheme } from '@mui/material'
import { TRACKING_TYPE_LABELS } from '../../utils/trackingTypeLabel'

const LIGHT_TYPE_STYLES = {
  CONSUMABLE: { bgcolor: '#FFF1D6', borderColor: '#CCA155', color: '#6B470A' },
  REUSABLE: { bgcolor: '#DDEDFC', borderColor: '#89AFD1', color: '#1E4F78' },
  HIGH_VALUE: { bgcolor: '#EDE4F8', borderColor: '#B69ACF', color: '#54347B' },
}

const LIGHT_FALLBACK_STYLE = { bgcolor: '#F1F5F9', borderColor: '#CBD5E1', color: '#475569' }

const DARK_TYPE_STYLES = {
  CONSUMABLE: { bgcolor: 'rgba(148, 163, 184, 0.14)', borderColor: 'rgba(148, 163, 184, 0.35)', color: '#CBD5E1' },
  REUSABLE: { bgcolor: 'rgba(98, 159, 235, 0.16)', borderColor: 'rgba(98, 159, 235, 0.4)', color: '#93C5FD' },
  HIGH_VALUE: { bgcolor: 'rgba(167, 139, 250, 0.16)', borderColor: 'rgba(167, 139, 250, 0.4)', color: '#C4B5FD' },
}

export default function TrackingTypeBadge({ type }) {
  const isDark = useTheme().palette.mode === 'dark'
  const normalizedType = String(type || '').trim().toUpperCase()
  const label = TRACKING_TYPE_LABELS[normalizedType] || normalizedType || '—'
  const palette = isDark ? DARK_TYPE_STYLES : LIGHT_TYPE_STYLES
  const typeStyle = palette[normalizedType]
  const fallbackStyle = isDark ? DARK_TYPE_STYLES.CONSUMABLE : LIGHT_FALLBACK_STYLE
  const style = typeStyle || fallbackStyle

  return (
    <Chip
      size="small"
      variant="outlined"
      label={label}
      sx={{
        height: 22,
        px: 1.25,
        borderRadius: '9999px',
        bgcolor: style.bgcolor,
        borderColor: style.borderColor,
        color: style.color,
        fontSize: 12,
        fontWeight: !isDark && typeStyle ? 600 : 500,
        '& .MuiChip-label': { px: 0 },
      }}
    />
  )
}
