export const ISSUE_TYPES = [
  { value: 'Damaged', label: 'Hư hỏng' },
  { value: 'Lost', label: 'Mất' },
]

export const ISSUE_STATUSES = [
  { value: 'Open', label: 'Chờ xử lý', color: 'warning' },
  { value: 'Confirmed', label: 'Đã xác nhận', color: 'success' },
  { value: 'Rejected', label: 'Đã từ chối', color: 'error' },
  { value: 'Cancelled', label: 'Đã hủy', color: 'default' },
]

export const normalizeIssueType = (value) => value === 'Burnt' ? 'Damaged' : value

export const issueTypeLabel = (value) => {
  const key = normalizeIssueType(value)
  return ISSUE_TYPES.find((type) => type.value === key)?.label || key || '—'
}

export function groupIssueTypeCounts(groups) {
  const counts = new Map()
  for (const group of groups ?? []) {
    const key = normalizeIssueType(group.key)
    counts.set(key, (counts.get(key) || 0) + Number(group.count || 0))
  }
  return Array.from(counts, ([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count)
}

export const issueStatusOf = (statusOrReport, extra) => {
  const report = typeof statusOrReport === 'object' && statusOrReport !== null ? statusOrReport : extra
  const value = typeof statusOrReport === 'object' && statusOrReport !== null ? statusOrReport.status : statusOrReport

  if (value === 'Confirmed' && report) {
    const itemStatus = report.itemStatus || report.item?.status
    if (report.issueType === 'Lost' || report.issueType === 'Damaged' || report.issueType === 'Burnt') {
      if (itemStatus === 'Retired' || itemStatus === 'Disposed') {
        return { value, label: 'Đã xuất hủy', color: 'success' }
      }
      if (itemStatus === 'Available' || itemStatus === 'Borrowed') {
        return { value, label: 'Đã khôi phục', color: 'info' }
      }
      return { value, label: 'Chờ xuất hủy', color: 'warning' }
    }
  }

  return ISSUE_STATUSES.find((status) => status.value === value) || { value, label: value || '—', color: 'default' }
}

export const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

/** Câu thông báo sau khi ghi nhận sự cố (POST /api/issue-reports). */
export function issueCreatedMessage(report, { replaceRequested }) {
  if (!replaceRequested) return 'Đã ghi nhận sự cố.'
  if (report.replacementBorrowItemId) return 'Đã ghi nhận sự cố. Đơn có thêm thiết bị thay thế chờ giao.'
  return 'Đã ghi nhận sự cố, nhưng lab vừa hết thiết bị để đổi.'
}
