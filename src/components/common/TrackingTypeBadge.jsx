import { Chip } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { TRACKING_TYPE_LABELS } from '../../utils/trackingTypeLabel'

const TYPE_COLORS = {
  CONSUMABLE: { accent: '#d99b26', light: '#92400e', dark: '#fcd34d' },
  REUSABLE: { accent: '#3b82f6', light: '#1d4ed8', dark: '#93c5fd' },
  HIGH_VALUE: { accent: '#8b5cf6', light: '#6d28d9', dark: '#c4b5fd' },
}

export default function TrackingTypeBadge({ type }) {
  const normalizedType = String(type || '').trim().toUpperCase()
  const label = TRACKING_TYPE_LABELS[normalizedType] || normalizedType || '—'
  const colors = TYPE_COLORS[normalizedType]

  return (
    <Chip
      label={label}
      size="small"
      variant="outlined"
      sx={(theme) => ({
        height: 22,
        fontSize: 11.5,
        fontWeight: 600,
        color: colors?.[theme.palette.mode] ?? 'text.secondary',
        bgcolor: colors ? alpha(colors.accent, theme.palette.mode === 'dark' ? 0.18 : 0.12) : 'action.hover',
        borderColor: colors ? alpha(colors.accent, 0.35) : 'divider',
        '& .MuiChip-label': { px: 0.875 },
      })}
    />
  )
}
