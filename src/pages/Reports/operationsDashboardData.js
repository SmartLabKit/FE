import { formatNumber } from './reportFormat'

export function reportValue(report, value, format = formatNumber) {
  if (report.loading) return '…'
  return report.error || value == null ? '—' : format(value)
}

export function replenishmentCount(data) {
  const { outOfStockCount, belowMinStockCount } = data ?? {}
  // belowMinStockCount chỉ tính các mã vẫn còn hàng sẵn sàng.
  return outOfStockCount != null && belowMinStockCount != null ? outOfStockCount + belowMinStockCount : null
}

