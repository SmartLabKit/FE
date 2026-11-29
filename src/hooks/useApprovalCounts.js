import { useCallback, useEffect, useState } from 'react'
import { inventoryService } from '../services/inventoryService'
import { projectService } from '../services/projectService'
import { teamService } from '../services/teamService'
import { useEntityChanged } from './useEntityChanged'

const totalOf = (result) => Number(result?.totalCount) || 0

/**
 * Số đỏ trên menu cho các mục cần duyệt hoặc trả lời: đề tài và đơn mượn thêm chờ GV duyệt, bài nộp cuối kỳ chờ GV xác nhận,
 * phiên kiểm kê chờ kho duyệt, lời mời vào nhóm chờ sinh viên trả lời. Mỗi số chỉ tải khi tài khoản có vai trò tương ứng.
 */
export function useApprovalCounts({ lecturer, inventoryManager, student }) {
  const [counts, setCounts] = useState({ projectApprovals: 0, finalSubmissions: 0, auditApprovals: 0, teamInvitations: 0 })

  const load = useCallback(() => {
    if (lecturer) {
      projectService.getPendingApprovalProjects({ page: 1, size: 1 })
        .then((result) => setCounts((current) => ({ ...current, projectApprovals: totalOf(result) })))
        .catch(() => {})
      projectService.getFinalSubmissions({ page: 1, size: 1 })
        .then((result) => setCounts((current) => ({ ...current, finalSubmissions: totalOf(result) })))
        .catch(() => {})
    }
    if (inventoryManager) {
      inventoryService.getInventoryAudits({ status: 'Submitted', page: 1, size: 1 })
        .then((result) => setCounts((current) => ({ ...current, auditApprovals: totalOf(result) })))
        .catch(() => {})
    }
    if (student) {
      teamService.getMyInvitations()
        .then((result) => {
          const invitations = Array.isArray(result) ? result : []
          setCounts((current) => ({ ...current, teamInvitations: invitations.length }))
        })
        .catch(() => {})
    }
  }, [lecturer, inventoryManager, student])

  useEffect(() => {
    const timer = window.setTimeout(load, 0)
    return () => window.clearTimeout(timer)
  }, [load])
  useEntityChanged(load)

  return counts
}
