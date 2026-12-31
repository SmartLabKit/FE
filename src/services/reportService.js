import api, { extractErrorMessage } from './api'
import { inventoryService } from './inventoryService'

const BORROWED_COMPONENTS_LIMIT = 50

function unwrap(response) {
  return response.data?.data ?? response.data
}

async function getReport(url, params, defaultMsg) {
  try {
    return unwrap(await api.get(url, { params }))
  } catch (error) {
    if (error.response?.status === 403) {
      throw new Error('Bạn không có quyền xem báo cáo này.', { cause: error })
    }
    throw new Error(extractErrorMessage(error, defaultMsg), { cause: error })
  }
}

export async function downloadExcelFile(url, params, fallbackFilename) {
  try {
    const response = await api.get(url, { params, responseType: 'blob' })
    const disposition = response.headers?.['content-disposition'] || ''
    const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)
    const filename = match ? match[1].replace(/['"]/g, '') : fallbackFilename
    const blobUrl = window.URL.createObjectURL(new Blob([response.data]))
    const link = document.createElement('a')
    link.href = blobUrl
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(blobUrl)
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Không thể xuất file Excel'), { cause: error })
  }
}

export const reportService = {
  /**
   * Các ô số liệu trang tổng quan theo role (ô nào role không được xem thì null)
   * GET /api/reports/dashboard
   * Trả về (200): DashboardResponse { totalComponents, stockedComponents, outOfStockCount, belowMinStockCount, lowStockCount, stockValue, receiptsThisMonth,
   *   receiptAmountThisMonth, pendingApprovals, readyToIssue, borrowingCount, overdueCount }
   */
  async getDashboard() {
    return getReport('/api/reports/dashboard', undefined, 'Không thể tải số liệu tổng quan')
  },


  /**
   * Tồn kho theo linh kiện: sẵn sàng, đang mượn, mất/thanh lý
   * GET /api/reports/inventory/stock-summary
   * Query: { roomId?, categoryId?, trackingType?, search?, status?: 'Stocked' | 'OutOfStock' | 'LowStock', page?, size? }
   * Trả về (200): PagedResult<StockSummaryResponse>
   */
  async getStockSummary(params) {
    return getReport('/api/reports/inventory/stock-summary', params, 'Không thể tải báo cáo tồn kho')
  },

  /**
   * Linh kiện dưới mức tồn tối thiểu (thiếu nhiều nhất trước)
   * GET /api/reports/inventory/low-stock
   * Query: { roomId?, categoryId?, trackingType?, search?, page?, size? }
   * Trả về (200): PagedResult<LowStockResponse>
   */
  async getLowStock(params) {
    return getReport('/api/reports/inventory/low-stock', params, 'Không thể tải danh sách linh kiện sắp hết')
  },

  /**
   * Thẻ kho của 1 linh kiện trong kỳ: tồn đầu, nhập/xuất theo loại, tồn cuối
   * GET /api/reports/inventory/movements
   * Query: { componentId (bắt buộc), roomId?, fromDate?, toDate? } (tối đa 366 ngày)
   * Trả về (200): StockMovementResponse
   */
  async getStockMovements(params) {
    return getReport('/api/reports/inventory/movements', params, 'Không thể tải thẻ kho')
  },

  /**
   * Báo cáo Xuất - Nhập - Tồn kho theo kỳ
   * GET /api/reports/inventory/in-out-balance
   */
  async getInOutBalance(params) {
    return getReport('/api/reports/inventory/in-out-balance', params, 'Không thể tải báo cáo xuất nhập tồn')
  },

  /**
   * Giá trị kho hiện tại, gom theo danh mục và theo lab
   * GET /api/reports/inventory/stock-value
   * Quyền: Admin, InventoryManager
   * Query: { roomId? }
   * Trả về (200): StockValueResponse { totalValue, unitValue, consumableValue, unpricedComponents, byCategory[], byRoom[] }
   */
  async getStockValue(params) {
    return getReport('/api/reports/inventory/stock-value', params, 'Không thể tải giá trị kho')
  },

  /**
   * Nhập kho theo kỳ (phiếu Completed)
   * GET /api/reports/inventory/receipts
   * Quyền: Admin, InventoryManager
   * Query: { fromDate?, toDate?, roomId?, groupBy?: 'month' | 'supplier' | 'category' }
   * Trả về (200): ReceiptReportResponse { receiptCount, totalAmount, groups[] }
   */
  async getReceiptReport(params) {
    return getReport('/api/reports/inventory/receipts', params, 'Không thể tải báo cáo nhập kho')
  },

  /**
   * Hao hụt trong kỳ: mất, thanh lý, điều chỉnh giảm
   * GET /api/reports/inventory/losses
   * Quyền: Admin, InventoryManager
   * Query: { fromDate?, toDate?, roomId? }
   * Trả về (200): LossReportResponse { lostUnits, retiredUnits, adjustedOutQuantity, totalValue, items[] }
   */
  async getLosses(params) {
    return getReport('/api/reports/inventory/losses', params, 'Không thể tải báo cáo hao hụt')
  },

  /**
   * Thiết bị giá trị cao sắp hết bảo hành
   * GET /api/reports/inventory/warranty-expiring
   * Query: { days? (mặc định 30), roomId?, page?, size? }
   * Trả về (200): PagedResult<WarrantyExpiringResponse>
   */
  async getWarrantyExpiring(params) {
    return getReport('/api/reports/inventory/warranty-expiring', params, 'Không thể tải danh sách sắp hết bảo hành')
  },


  /**
   * Thống kê đơn mượn tạo trong kỳ
   * GET /api/reports/borrowing/summary
   * Query: { fromDate?, toDate?, roomId?, classId? }
   * Trả về (200): BorrowSummaryResponse { totalRequests, byStatus[], byRoom[], byClass[], rejectionRate, averageApprovalHours }
   */
  async getBorrowSummary(params) {
    return getReport('/api/reports/borrowing/summary', params, 'Không thể tải thống kê mượn trả')
  },

  /**
   * Mức mượn theo lớp
   * GET /api/reports/borrowing/by-class
   * Query: { fromDate?, toDate?, roomId?, classId? }
   * Trả về (200): ClassUsageResponse[]
   */
  async getClassUsage(params) {
    return getReport('/api/reports/borrowing/by-class', params, 'Không thể tải báo cáo mượn theo lớp')
  },

  /**
   * Linh kiện trả về bị hỏng hoặc mất trong kỳ
   * GET /api/reports/borrowing/damages
   * Query: { fromDate?, toDate?, roomId?, classId?, page?, size? }
   * Trả về (200): PagedResult<DamageResponse>
   */
  async getDamages(params) {
    return getReport('/api/reports/borrowing/damages', params, 'Không thể tải báo cáo hư hỏng')
  },

  /**
   * Đơn mượn quá hạn (trễ lâu nhất trước; GV chỉ thấy lớp mình, LabStaff chỉ lab mình)
   * GET /api/reports/borrowing/overdue
   * Query: { roomId?, classId?, page?, size? }
   * Trả về (200): PagedResult<OverdueBorrowResponse>
   */
  async getOverdueBorrows(params) {
    return getReport('/api/reports/borrowing/overdue', params, 'Không thể tải danh sách đơn quá hạn')
  },

  /**
   * Linh kiện được mượn nhiều nhất trong kỳ
   * GET /api/reports/borrowing/top-components
   * Query: { fromDate?, toDate?, roomId?, classId?, top? (mặc định 10) }
   * Trả về (200): TopComponentResponse[]
   */
  async getTopComponents(params) {
    return getReport('/api/reports/borrowing/top-components', params, 'Không thể tải linh kiện mượn nhiều nhất')
  },

  /** Số lượng đã giao trong kỳ. Nếu toàn hệ thống chạm giới hạn, thử tổng hợp theo lab. */
  async getBorrowedComponents(params) {
    const top = BORROWED_COMPONENTS_LIMIT
    const items = await reportService.getTopComponents({ ...params, top })
    if (items.length < top) return { items }
    const limitedResult = { items, limit: top }
    if (params.roomId) return limitedResult

    const rooms = await inventoryService.getLabRooms().catch(() => [])
    if (rooms.length < 2) return limitedResult

    // Một đơn chỉ thuộc một lab nhận đồ, nên cả số lượng và số đơn đều cộng được theo lab.
    const results = await Promise.allSettled(rooms.map(({ roomId }) =>
      reportService.getTopComponents({ ...params, roomId, top }),
    ))
    if (results.some((result) => result.status !== 'fulfilled' || result.value.length >= top)) return limitedResult

    const totals = new Map()
    for (const row of results.flatMap((result) => result.value)) {
      const total = totals.get(row.componentId)
      if (total) {
        total.totalQuantity += row.totalQuantity
        total.timesBorrowed += row.timesBorrowed
      } else {
        totals.set(row.componentId, { ...row })
      }
    }

    // Giữ số liệu gốc nếu một lab bị thiếu trong danh sách hoặc dữ liệu đổi giữa các lượt tải.
    const matchesOverall = items.every((row) => {
      const total = totals.get(row.componentId)
      return total?.totalQuantity === row.totalQuantity && total.timesBorrowed === row.timesBorrowed
    })
    return matchesOverall ? { items: [...totals.values()] } : limitedResult
  },


  /**
   * Thống kê sự cố tạo trong kỳ
   * GET /api/reports/issues
   * Query: { fromDate?, toDate?, roomId? }
   * Trả về (200): IssueSummaryResponse { totalIssues, byStatus[], byType[], topComponents[{ key, name, count }], averageResolveHours }
   */
  async getIssueSummary(params) {
    return getReport('/api/reports/issues', params, 'Không thể tải thống kê sự cố')
  },

  async exportStockSummary(params) {
    return downloadExcelFile('/api/reports/inventory/stock-summary/export', params, 'BaoCao_TonKho.xlsx')
  },

  async exportInOutBalance(params) {
    return downloadExcelFile('/api/reports/inventory/in-out-balance/export', params, 'BaoCao_XuatNhapTon.xlsx')
  },

  async exportLosses(params) {
    return downloadExcelFile('/api/reports/inventory/losses/export', params, 'BaoCao_HaoHut.xlsx')
  },

  async exportOverdueBorrows(params) {
    return downloadExcelFile('/api/reports/borrowing/overdue/export', params, 'BaoCao_QuaHan.xlsx')
  },
}
