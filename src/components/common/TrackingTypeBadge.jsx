import { TRACKING_TYPE_LABELS } from '../../utils/trackingTypeLabel'
import DotStatus from './DotStatus'

const TYPE_DOT_COLORS = {
  CONSUMABLE: '#d99b26',
  REUSABLE: '#3b82f6',
  HIGH_VALUE: '#8b5cf6',
}

export default function TrackingTypeBadge({ type }) {
  const normalizedType = String(type || '').trim().toUpperCase()
  const label = TRACKING_TYPE_LABELS[normalizedType] || normalizedType || '—'
  const color = TYPE_DOT_COLORS[normalizedType] || '#94a3b8'

  return <DotStatus color={color} label={label} />
}
