import { formatNumber } from './reportFormat'

export function reportValue(report, value, format = formatNumber) {
  if (report.loading) return '…'
  return report.error || value == null ? '—' : format(value)
}

