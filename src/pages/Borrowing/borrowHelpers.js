// Màu chấm theo nền bảng. Giữ màu chữ của các Chip độc lập để đảm bảo độ tương phản.
export const BORROW_DOT_COLORS = {
  Pending:   { light: '#FFD600', dark: '#FFFA00' },
  Approved:  { light: '#B49000', dark: '#FDE047' },
  Ready:     { light: '#0891B2', dark: '#22D3EE' },
  Borrowing: { light: '#2563EB', dark: '#60A5FA' },
  Returned:  { light: '#15803D', dark: '#4ADE80' },
  Overdue:   { light: '#DC2626', dark: '#F87171' },
  Closed:    { light: '#C2410C', dark: '#FB923C' },
  Rejected:  { light: '#BE185D', dark: '#F472B6' },
  Cancelled: { light: '#64748B', dark: '#94A3B8' },
}

/**
 * Định nghĩa chuẩn nhãn và style hiển thị cho các trạng thái đơn mượn (Borrow Requests)
 */
export function getBorrowRequestStatusMeta(statusOrRequest, extra) {
  const req = typeof statusOrRequest === 'object' && statusOrRequest !== null ? statusOrRequest : extra
  const rawStatus = typeof statusOrRequest === 'object' && statusOrRequest !== null ? statusOrRequest.status : statusOrRequest
  const norm = String(rawStatus || '').trim()
  switch (norm) {
    case 'ClosedWithLoss':
      return {
        label: 'Đã đóng (có mất mát)',
        dotColor: BORROW_DOT_COLORS.Closed,
        color: 'error',
        sx: { bgcolor: '#fee2e2', color: '#dc2626', fontWeight: 700 },
      }
    case 'Returned':
    case 'Return':
    case 'đã trả':
    case 'Đã trả':
      if (req?.allItemsLost || req?.hasLostItems) {
        return {
          label: 'Đã đóng (có mất mát)',
          dotColor: BORROW_DOT_COLORS.Closed,
          color: 'error',
          sx: { bgcolor: '#fee2e2', color: '#dc2626', fontWeight: 700 },
        }
      }
      return {
        label: 'Đã trả',
        dotColor: BORROW_DOT_COLORS.Returned,
        color: 'success',
        sx: { bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700 },
      }
    case 'Borrowing':
    case 'đang mượn':
    case 'Đang mượn':
      return {
        label: 'Đang mượn',
        dotColor: BORROW_DOT_COLORS.Borrowing,
        color: 'primary',
        sx: { bgcolor: '#eff6ff', color: '#1F3A5F', fontWeight: 700 },
      }
    case 'Ready':
    case 'sẵn sàng':
    case 'Sẵn sàng':
      return {
        label: 'Sẵn sàng giao',
        dotColor: BORROW_DOT_COLORS.Ready,
        color: 'success',
        sx: { bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700 },
      }
    case 'Approved':
    case 'đã duyệt':
    case 'Đã duyệt':
      return {
        label: 'Chờ lab xác nhận',
        color: 'warning',
        dotColor: BORROW_DOT_COLORS.Approved,
        sx: { bgcolor: '#fef3c7', color: '#b45309', fontWeight: 700 },
      }
    case 'Overdue':
    case 'quá hạn':
    case 'Quá hạn':
      return {
        label: 'Quá hạn',
        dotColor: BORROW_DOT_COLORS.Overdue,
        color: 'error',
        sx: { bgcolor: '#fee2e2', color: '#dc2626', fontWeight: 700 },
      }
    case 'Cancelled':
    case 'đã hủy':
    case 'Đã hủy':
      return {
        label: 'Đã hủy',
        dotColor: BORROW_DOT_COLORS.Cancelled,
        color: 'default',
        sx: { bgcolor: '#f1f5f9', color: '#64748b', fontWeight: 700 },
      }
    case 'Rejected':
    case 'từ chối':
    case 'Từ chối':
      return {
        label: 'Từ chối',
        dotColor: BORROW_DOT_COLORS.Rejected,
        color: 'error',
        sx: { bgcolor: '#fee2e2', color: '#dc2626', fontWeight: 700 },
      }
    case 'PendingLecturer':
    case 'PendingApproval':
    case 'Pending':
      return {
        label: 'Chờ GV duyệt',
        dotColor: BORROW_DOT_COLORS.Pending,
        color: 'warning',
        sx: { bgcolor: '#fffbeb', color: '#b45309', fontWeight: 700 },
      }
    default:
      return {
        label: norm || '—',
        color: 'default',
        sx: { fontWeight: 700 },
      }
  }
}

const DAY_MS = 24 * 60 * 60 * 1000
const BORROWED = ['Borrowing', 'Overdue']

/** Số ngày đã quá hạn trả (0 khi chưa quá hạn hoặc không đang mượn). */
export function overdueDays(request) {
  if (!request || !BORROWED.includes(request.status) || !request.dueDate) return 0
  const late = Date.now() - new Date(request.dueDate).getTime()
  if (late <= 0) return 0
  return Math.max(1, Math.floor(late / DAY_MS))
}

/**
 * Tình trạng đơn mượn theo cách giảng viên dễ đọc: đơn đang ở bước nào (lab chuẩn bị, chờ nhận, đang mượn, quá hạn, đã trả).
 * Trả về { key, label, dotColor } với key dùng để lọc: preparing | ready | borrowing | overdue | returned | pending | closed.
 */
export function borrowProgressOf(request) {
  if (!request) return null
  const late = overdueDays(request)
  if (late > 0 || request.isOverdue) {
    return { key: 'overdue', label: `Quá hạn ${Math.max(late, 1)} ngày`, dotColor: BORROW_DOT_COLORS.Overdue }
  }
  switch (request.status) {
    case 'Pending':
      return { key: 'pending', label: 'Chờ GV duyệt', dotColor: BORROW_DOT_COLORS.Pending }
    case 'Approved':
      return { key: 'preparing', label: 'Lab đang chuẩn bị', dotColor: BORROW_DOT_COLORS.Approved }
    case 'Ready':
      return { key: 'ready', label: 'Chờ nhận linh kiện', dotColor: BORROW_DOT_COLORS.Ready }
    case 'Borrowing':
      return { key: 'borrowing', label: `Đang mượn - hạn ${formatShortDate(request.dueDate)}`, dotColor: BORROW_DOT_COLORS.Borrowing }
    case 'ClosedWithLoss':
      return { key: 'closedWithLoss', label: 'Đã đóng (có mất mát)', dotColor: BORROW_DOT_COLORS.Closed }
    case 'Returned':
      if (request.allItemsLost || request.hasLostItems) {
        return { key: 'closedWithLoss', label: 'Đã đóng (có mất mát)', dotColor: BORROW_DOT_COLORS.Closed }
      }
      return { key: 'returned', label: 'Đã trả', dotColor: BORROW_DOT_COLORS.Returned }
    case 'Rejected':
      return { key: 'closed', label: 'Bị từ chối', dotColor: BORROW_DOT_COLORS.Rejected }
    default:
      return { key: 'closed', label: 'Đã hủy', dotColor: BORROW_DOT_COLORS.Cancelled }
  }
}

function formatShortDate(value) {
  if (!value) return '—'
  const formatted = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' }).format(new Date(value))
  return formatted
}

/** Đơn đại diện cho tình trạng mượn của một đề tài: đơn đang mở (hạn trả gần nhất) trước, không có thì đơn mới nhất. */
export function currentRequestOfProject(requests, projectId) {
  const own = requests.filter((r) => r.projectId === projectId && r.status !== 'Cancelled' && r.status !== 'Rejected')
  const open = own.filter((r) => r.status !== 'Returned' && r.status !== 'ClosedWithLoss')
  if (open.length > 0) {
    return [...open].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0]
  }
  return [...own].sort((a, b) => new Date(b.requestDate) - new Date(a.requestDate))[0] || null
}

/** Đơn mượn thêm: BE ghi mục đích "Mượn bổ sung cho project: ...". */
export function isSupplementaryPurpose(purpose) {
  return String(purpose || '').trim().toLowerCase().startsWith('mượn bổ sung')
}

/** Đơn mượn đầu của đề tài có mục đích tự sinh, chỉ lặp lại tên đề tài nên không hiện. */
export function getShownPurpose(purpose) {
  const text = String(purpose || '').trim()
  return text.startsWith('Mượn linh kiện cho project:') ? '' : text
}
