import { formatVietnamDate, getVietnamDateInputValue } from '../../utils/dateFormatting'

export const formatDate = formatVietnamDate
export const formatNumber = (value) => Number(value || 0).toLocaleString('vi-VN')
// Chuẩn hóa đơn vị về chữ thường để hiển thị đồng nhất sau số lượng (VD: "10 cái")
export const formatQuantityUnit = (value, unit) =>
  unit ? `${formatNumber(value)} ${String(unit).trim().toLowerCase()}` : formatNumber(value)
export const formatMoney = (value) => `${Number(value || 0).toLocaleString('vi-VN')} ₫`
export function formatDuration(hours) {
  if (hours == null) return '—'
  const totalMinutes = Math.max(0, Math.round(Number(hours) * 60))
  if (totalMinutes < 60) return `${totalMinutes} phút`
  const totalHours = Math.floor(totalMinutes / 60)
  if (totalHours < 24) {
    const minutes = totalMinutes % 60
    return minutes ? `${totalHours} giờ ${minutes} phút` : `${totalHours} giờ`
  }
  const days = Math.floor(totalHours / 24)
  const restHours = totalHours % 24
  return restHours ? `${days} ngày ${restHours} giờ` : `${days} ngày`
}
export const formatPercent = (value) =>
  value == null ? '—' : `${Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`

const LABELS = {
  Pending: 'Chờ GV duyệt',
  Approved: 'Chờ lab xác nhận',
  Ready: 'Sẵn sàng nhận linh kiện',
  Rejected: 'Từ chối',
  Borrowing: 'Đang mượn',
  Returned: 'Đã trả',
  ClosedWithLoss: 'Đã đóng',
  Overdue: 'Quá hạn',
  Cancelled: 'Đã hủy',
  Open: 'Đang mở',
  Confirmed: 'Đã xác nhận',
  Damaged: 'Hư hỏng',
  Lost: 'Mất',
  Good: 'Tốt',
  Available: 'Sẵn sàng',
  Borrowed: 'Đang mượn',
  Retired: 'Thanh lý',
  Receipt: 'Nhập kho',
  ReceiptCancel: 'Hủy phiếu nhập',
  Adjust: 'Điều chỉnh',
  Move: 'Chuyển tủ',
  Retire: 'Thanh lý',
  Borrow: 'Cho mượn',
  Return: 'Nhận trả',
}
const MOVEMENT_LABELS = {
  Adjust: 'Điều chỉnh, kiểm kê',
  Move: 'Chuyển với lab khác',
  Retire: 'Mất, thanh lý, tìm lại được',
}
export const movementLabel = (key) => MOVEMENT_LABELS[key] || toLabel(key)

/** 2026-11 → 11/2026 */
export const formatMonth = (key) => (/^\d{4}-\d{2}$/.test(key || '') ? `${key.slice(5)}/${key.slice(0, 4)}` : key)

export const toLabel = (key) => LABELS[key] || key || '—'

export const CHART_COLORS = ['#0B4F96', '#2e7d32', '#ef6c00', '#5856d6', '#30b0c7', '#71717A']
export const DARK_CHART_COLORS = ['#3B82F6', '#22C55E', '#F59E0B', '#818CF8', '#22D3EE', '#A1A1AA']
export const getChartColors = (isDark) => (isDark ? DARK_CHART_COLORS : CHART_COLORS)
export const resolveChartColor = (color, isDark) => {
  if (!isDark) return color
  const upper = String(color || '').toUpperCase()
  if (upper === '#0B4F96' || upper === '#1F3A5F' || upper === '#245B8E') return '#3B82F6'
  if (upper === '#16A34A' || upper === '#2E7D32') return '#22C55E'
  if (upper === '#C62828' || upper === '#DC2626') return '#EF4444'
  return color
}
export const CHART_DANGER = '#c62828'

export function niceStep(raw, minimum = 1) {
  if (raw <= 0) return minimum
  let magnitude = 1
  while (magnitude * 10 <= raw) magnitude *= 10
  while (magnitude > raw) magnitude /= 10
  for (const factor of [1, 2, 2.5, 3, 4, 5, 10]) {
    if (magnitude * factor >= raw) return magnitude * factor
  }
  return magnitude * 10
}

export function formatMoneyAxis(value) {
  const trim = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ','))
  if (value === 0) return '0'
  if (value >= 1e9) return `${trim(value / 1e9)}tỷ`
  if (value >= 1e6) return `${trim(value / 1e6)}tr`
  return `${trim(value / 1e3)}k`
}

export const stockCardPath = (componentId) => `/reports?tab=movements&componentId=${componentId}`
export const inventoryReportPath = (status) => '/reports?tab=inventory' + (status ? '&status=' + status : '')

export const getRows = (result) => (Array.isArray(result) ? result : result?.items || [])

export function summarizePeriodAudits(audits, { fromDate, toDate }) {
  const counts = { completed: 0, pending: 0, unresolved: 0 }
  for (const audit of audits) {
    const day = getVietnamDateInputValue(audit.auditDate)
    if (!day || (fromDate && day < fromDate) || (toDate && day > toDate)) continue

    if (audit.status === 'Completed') {
      if (Number(audit.unresolvedExtrasCount) > 0) counts.unresolved += 1
      else counts.completed += 1
    } else if (audit.status === 'InProgress' || audit.status === 'Submitted') {
      counts.pending += 1
    }
  }
  return counts
}

export function compareBorrowedComponents(first, second, metric = 'totalQuantity') {
  const secondary = metric === 'totalQuantity' ? 'timesBorrowed' : 'totalQuantity'
  return second[metric] - first[metric] || second[secondary] - first[secondary] ||
    (first.componentName || first.componentCode || '').localeCompare(second.componentName || second.componentCode || '', 'vi')
}

export const PERIOD_PRESETS = [
  { days: 7, label: '7 ngày' },
  { days: 30, label: '30 ngày' },
  { days: 90, label: '90 ngày' },
  { days: 365, label: '1 năm' },
]

/**
 * Kỳ báo cáo gồm `days` ngày, kết thúc hôm nay theo giờ Việt Nam. BE nhận ngày lịch Việt Nam dạng yyyy-MM-dd
 * và tính cả 2 đầu, nên fromDate = hôm nay trừ (days - 1). Tối đa 366 ngày.
 */
export function defaultPeriod(days = 30) {
  const to = new Date()
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000)
  return {
    fromDate: getVietnamDateInputValue(from),
    toDate: getVietnamDateInputValue(to),
    days,
  }
}

export const formatDayString = (value) => {
  if (!value) return '—'
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}
