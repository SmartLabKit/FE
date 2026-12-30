import { useCallback, useEffect, useState } from 'react'
import { borrowService } from '../services/borrowService'
import { returnSlipService } from '../services/returnSlipService'
import { daysUntil } from '../pages/Borrowing/returnSlipHelpers'
import { useEntityChanged } from './useEntityChanged'

const EMPTY = { toAccept: 0, toHandOver: 0, borrowing: 0, slips: 0, overdue: 0, total: 0 }

/**
 * Việc lab cần xử lý: toAccept = đơn GV đã duyệt chờ lab nhận, toHandOver = đơn tới ngày giao (hoặc đã qua),
 * slips gồm phiếu trả chờ duyệt và đã hẹn. Số đỏ trên menu chỉ tính phiếu chờ duyệt hoặc đã đến hẹn.
 * overdue = đơn đang quá hạn. Tự tải lại khi BE báo có thay đổi.
 * borrowing là số đơn theo bộ lọc Đang mượn, chỉ tải khi màn hình cần số này.
 */
export function useLabTodo(enabled, { includeBorrowing = false } = {}) {
  const [todo, setTodo] = useState(EMPTY)

  const load = useCallback(() => {
    if (!enabled) return
    Promise.all([
      borrowService.getLabBorrowRequests({ status: 'Approved', page: 1, size: 1 }),
      borrowService.getLabBorrowRequests({ status: 'Ready', page: 1, size: 100 }),
      returnSlipService.getAll({ status: 'Pending' }),
      returnSlipService.getAll({ status: 'Approved' }),
      borrowService.getLabBorrowRequests({ overdue: true, page: 1, size: 1 }),
      includeBorrowing ? borrowService.getLabBorrowRequests({ status: 'Borrowing', page: 1, size: 1 }).catch(() => null) : null,
    ])
      .then(([approved, ready, pendingSlips, approvedSlips, overdueRes, borrowingRes]) => {
        const toAccept = Number(approved?.totalCount) || 0
        const readyRows = ready?.items || []
        const toHandOver = readyRows.filter((request) => request.borrowDate && daysUntil(request.borrowDate) <= 0).length
        const slipsDue = approvedSlips.filter((slip) => daysUntil(slip.appointmentDate) <= 0).length
        const slips = pendingSlips.length + approvedSlips.length
        const overdue = Number(overdueRes?.totalCount ?? overdueRes?.total ?? 0) || 0
        const borrowing = Number(borrowingRes?.totalCount ?? borrowingRes?.total ?? 0) || 0
        setTodo({ toAccept, toHandOver, borrowing, slips, overdue, total: toAccept + toHandOver + pendingSlips.length + slipsDue })
      })
      .catch(() => {})
  }, [enabled, includeBorrowing])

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
