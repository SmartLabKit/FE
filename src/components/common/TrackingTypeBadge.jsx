import { Chip } from '@mui/material'
import { TRACKING_TYPE_LABELS } from '../../utils/trackingTypeLabel'

const TYPE_STYLES = {
  CONSUMABLE: { bgcolor: '#F1F5F9', borderColor: '#CBD5E1', color: '#475569' },
  REUSABLE: { bgcolor: '#EDF3F8', borderColor: '#C5D6E8', color: '#2B5B84' },
  HIGH_VALUE: { bgcolor: '#F3F1F8', borderColor: '#D6CFE8', color: '#5B4B7A' },
}

export default function TrackingTypeBadge({ type }) {
  const normalizedType = String(type || '').trim().toUpperCase()
  const label = TRACKING_TYPE_LABELS[normalizedType] || normalizedType || '—'
  const style = TYPE_STYLES[normalizedType] || { bgcolor: '#F1F5F9', borderColor: '#CBD5E1', color: '#475569' }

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
