import { useCallback, useEffect, useState } from 'react'
import { borrowService } from '../services/borrowService'
import { returnSlipService } from '../services/returnSlipService'
import { daysUntil } from '../pages/Borrowing/returnSlipHelpers'
import { useEntityChanged } from './useEntityChanged'

/**
 * Số việc lab cần xử lý, hiện số đỏ trên menu "Xử lý đơn mượn": đơn chờ lab nhận, đơn tới ngày giao,
 * phiếu trả chờ duyệt, phiếu trả hẹn hôm nay hoặc trễ hẹn. Tự tải lại khi BE báo có thay đổi.
 * enabled = false (không phải LabStaff) thì luôn là 0.
 */
export function useLabTodoCount(enabled) {
  const [count, setCount] = useState(0)

  const load = useCallback(() => {
    if (!enabled) return
    Promise.all([
      borrowService.getLabBorrowRequests({ status: 'Approved', page: 1, size: 1 }),
      borrowService.getLabBorrowRequests({ status: 'Ready', page: 1, size: 100 }),
      returnSlipService.getAll({ status: 'Pending' }),
      returnSlipService.getAll({ status: 'Approved' }),
    ])
      .then(([approved, ready, pendingSlips, approvedSlips]) => {
        const toAccept = Number(approved?.totalCount) || 0
        const readyRows = ready?.items || []
        const toHandOver = readyRows.filter((request) => request.borrowDate && daysUntil(request.borrowDate) <= 0).length
        const slipsDue = approvedSlips.filter((slip) => daysUntil(slip.appointmentDate) <= 0).length
        setCount(toAccept + toHandOver + pendingSlips.length + slipsDue)
      })
      .catch(() => {})
  }, [enabled])

  useEffect(() => {
    const timer = window.setTimeout(load, 0)
    return () => window.clearTimeout(timer)
  }, [load])
  useEntityChanged(load)

  if (!enabled) return 0
  return count
}
