import api, { extractErrorMessage } from './api'
import { downloadExcelFile } from './reportService'

function unwrap(response) {
  return response.data?.data ?? response.data
}

export const stockDisposalService = {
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
