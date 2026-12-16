import { Chip, useTheme } from '@mui/material'
import { TRACKING_TYPE_LABELS } from '../../utils/trackingTypeLabel'

const LIGHT_TYPE_STYLES = {
  CONSUMABLE: { bgcolor: '#F1F5F9', borderColor: '#CBD5E1', color: '#475569' },
  REUSABLE: { bgcolor: '#EDF3F8', borderColor: '#C5D6E8', color: '#2B5B84' },
  HIGH_VALUE: { bgcolor: '#F3F1F8', borderColor: '#D6CFE8', color: '#5B4B7A' },
}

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
  const style = palette[normalizedType] || palette.CONSUMABLE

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
        fontWeight: 500,
        '& .MuiChip-label': { px: 0 },
      }}
    />
  )
}
