import api, { extractErrorMessage } from './api'
import { inventoryService } from './inventoryService'
import { issueReportService } from './issueReportService'
import { downloadExcelFile } from './reportService'
import { getAllPages } from '../utils/pagination'

export const PENDING_DISPOSAL_ISSUE = 'PENDING_ISSUE'

function unwrap(response) {
  return response.data?.data ?? response.data
}

export const stockDisposalService = {
  /** Thiết bị còn hỏng hoặc mất, gồm cả các mã phát hiện qua kiểm kê. */
  async getPendingItems() {
    const [issues, damagedItems, lostItems, pendingDisposals] = await Promise.all([
      getAllPages(issueReportService.getIssueReports),
      getAllPages(inventoryService.getComponentItems, { status: 'Damaged' }),
      getAllPages(inventoryService.getComponentItems, { status: 'Lost' }),
      getAllPages(stockDisposalService.getDisposals, { status: 'Pending' }),
    ])
    const itemsById = new Map([...damagedItems, ...lostItems].map((item) => [item.itemId, item]))
    if (itemsById.size === 0) return []

    const reportsByItemId = new Map()
    for (const issue of issues) {
      const itemId = issue.componentItemId
      if (!itemsById.has(itemId)) continue
      if (!reportsByItemId.has(itemId)) reportsByItemId.set(itemId, [])
      reportsByItemId.get(itemId).push(issue)
    }

    const [disposalDetails, retireTransactions] = await Promise.all([
      Promise.all(pendingDisposals.map(({ disposalId }) => stockDisposalService.getDisposal(disposalId))),
      lostItems.length > 0 ? getAllPages(inventoryService.getInventoryTransactions, { type: 'Retire' }) : [],
    ])
    // Phiếu hoàn tất chuyển thiết bị sang Retired. Phiếu đang chờ duyệt vẫn giữ trạng thái cũ.
    for (const disposal of disposalDetails) {
      if (disposal.status !== 'Pending' && disposal.status !== 'Completed') continue
      for (const { itemId } of disposal.items) itemsById.delete(itemId)
    }

    const latestAuditByItemId = new Map()
    for (const transaction of retireTransactions) {
      if (transaction.auditId && itemsById.has(transaction.itemId) && !latestAuditByItemId.has(transaction.itemId)) {
        latestAuditByItemId.set(transaction.itemId, transaction)
      }
    }

    const items = Array.from(itemsById.values())
    // Danh sách thiết bị chỉ trả mã tủ. Với mã chưa có báo cáo sự cố, lấy phòng từ chi tiết tủ.
    const cabinetIds = new Set(items
      .filter((item) => !reportsByItemId.get(item.itemId)?.[0]?.roomId)
      .map((item) => item.cabinetId))
    const cabinets = await Promise.all(Array.from(cabinetIds, (id) => inventoryService.getCabinet(id)))
    const cabinetsById = new Map(cabinets.map((cabinet) => [cabinet.cabinetId, cabinet]))

    return items.map((item) => {
      const isLost = item.status === 'Lost'
      const reports = reportsByItemId.get(item.itemId) ?? []
      const issue = reports.find((report) =>
        (report.status === 'Open' || report.status === 'Confirmed')
        && (isLost ? report.issueType === 'Lost' : report.issueType === 'Damaged' || report.issueType === 'Burnt'),
      )
      const audit = isLost ? latestAuditByItemId.get(item.itemId) : undefined
      const fromAudit = audit && (!issue || Date.parse(audit.createdAt) >= Date.parse(issue.createdAt))
      const cabinet = cabinetsById.get(item.cabinetId)
      const lastLossReport = isLost ? reports.find((report) => report.issueType === 'Lost' && report.status !== 'Rejected') : undefined
      return {
        itemId: item.itemId,
        itemCode: item.itemCode,
        componentId: item.componentId,
        componentName: item.componentName,
        cabinetId: item.cabinetId,
        roomId: cabinet?.roomId ?? reports[0]?.roomId,
        roomCode: cabinet?.roomCode ?? reports[0]?.roomCode,
        serialNumber: item.serialNumber,
        purchasePrice: item.purchasePrice,
        itemStatus: item.status,
        issueType: issue?.issueType ?? item.status,
        description: fromAudit ? audit.reason : issue?.description,
        reportedBy: fromAudit ? undefined : issue?.reportedBy,
        auditId: fromAudit ? audit.auditId : undefined,
        recordedAt: (fromAudit ? audit.createdAt : issue?.createdAt) ?? item.updatedAt,
        // Theo thứ tự mốc thời gian BE dùng để kiểm tra thời hạn tìm kiếm.
        lostAt: isLost ? audit?.createdAt ?? lastLossReport?.createdAt ?? item.updatedAt : undefined,
      }
    }).sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))
  },

  /** Lấy số ngày chờ tìm kiếm trước khi được lập phiếu xuất hủy hàng thất lạc */
  async getLostWaitDays() {
    try {
      const res = unwrap(await api.get('/api/stock-disposals/lost-wait-days'))
      return Number(res?.waitDays ?? 7)
    } catch {
      return 7
    }
  },

  /** Lấy danh sách phiếu xuất hủy có phân trang & bộ lọc */
  async getDisposals(params) {
    try {
      return unwrap(await api.get('/api/stock-disposals', { params }))
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải danh sách phiếu xuất hủy'), { cause: error })
    }
  },

  /** Lấy chi tiết một phiếu xuất hủy */
  async getDisposal(id) {
    try {
      return unwrap(await api.get(`/api/stock-disposals/${id}`))
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải chi tiết phiếu xuất hủy'), { cause: error })
    }
  },

  /** Lập phiếu xuất hủy mới (trạng thái Pending) */
  async createDisposal(data) {
    try {
      return unwrap(await api.post('/api/stock-disposals', data))
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tạo phiếu xuất hủy'), { cause: error })
    }
  },

  /** Duyệt phiếu xuất hủy (Pending -> Completed, trừ tồn kho) */
  async approveDisposal(id, note) {
    try {
      return unwrap(await api.post(`/api/stock-disposals/${id}/approve`, { note: note || null }))
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể duyệt phiếu xuất hủy'), { cause: error })
    }
  },

  /** Từ chối phiếu xuất hủy (Pending -> Rejected) */
  async rejectDisposal(id, note) {
    try {
      return unwrap(await api.post(`/api/stock-disposals/${id}/reject`, { note }))
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể từ chối phiếu xuất hủy'), { cause: error })
    }
  },

  /** Hủy phiếu xuất hủy và hoàn trả tồn kho */
  async cancelDisposal(id, note) {
    try {
      return unwrap(await api.post(`/api/stock-disposals/${id}/cancel`, { note }))
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể hủy phiếu xuất hủy'), { cause: error })
    }
  },

  /** Xuất biên bản xuất hủy ra file Excel */
  async exportDisposal(id, disposalCode) {
    return downloadExcelFile(
      `/api/stock-disposals/${id}/export`,
      undefined,
      `BienBan_XuatHuy_${disposalCode || id}.xlsx`,
    )
  },
}
