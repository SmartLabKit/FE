import { useCallback, useEffect, useState } from 'react'
import { borrowService } from '../services/borrowService'
import { returnSlipService } from '../services/returnSlipService'
import { daysUntil } from '../pages/Borrowing/returnSlipHelpers'
import { useEntityChanged } from './useEntityChanged'

const EMPTY = { toAccept: 0, toHandOver: 0, slips: 0, overdue: 0, total: 0 }

/**
 * Việc lab cần xử lý: toAccept = đơn GV đã duyệt chờ lab nhận, toHandOver = đơn tới ngày giao (hoặc đã qua),
 * slips = phiếu trả chờ duyệt cộng phiếu hẹn hôm nay hoặc trễ hẹn, overdue = đơn đang quá hạn. Tự tải lại khi BE báo có thay đổi.
 * enabled = false (không phải LabStaff) thì luôn là 0.
 */
export function useLabTodo(enabled) {
  const [todo, setTodo] = useState(EMPTY)

  const load = useCallback(() => {
    if (!enabled) return
    Promise.all([
      borrowService.getLabBorrowRequests({ status: 'Approved', page: 1, size: 1 }),
      borrowService.getLabBorrowRequests({ status: 'Ready', page: 1, size: 100 }),
      returnSlipService.getAll({ status: 'Pending' }),
      returnSlipService.getAll({ status: 'Approved' }),
      borrowService.getLabBorrowRequests({ overdue: true, page: 1, size: 1 }),
    ])
      .then(([approved, ready, pendingSlips, approvedSlips, overdueRes]) => {
        const toAccept = Number(approved?.totalCount) || 0
        const readyRows = ready?.items || []
        const toHandOver = readyRows.filter((request) => request.borrowDate && daysUntil(request.borrowDate) <= 0).length
        const slipsDue = approvedSlips.filter((slip) => daysUntil(slip.appointmentDate) <= 0).length
        const slips = pendingSlips.length + slipsDue
        const overdue = Number(overdueRes?.totalCount ?? overdueRes?.total ?? 0) || 0
        setTodo({ toAccept, toHandOver, slips, overdue, total: toAccept + toHandOver + slips })
      })
      .catch(() => {})
  }, [enabled])

  useEffect(() => {
    const timer = window.setTimeout(load, 0)
    return () => window.clearTimeout(timer)
  }, [load])
  useEntityChanged(load)

  if (!enabled) return EMPTY
  return todo
}

/** Tổng số việc lab cần xử lý, hiện số đỏ trên menu "Xử lý đơn mượn". */
export function useLabTodoCount(enabled) {
  return useLabTodo(enabled).total
}
