import api, { extractErrorMessage } from './api'

export const userService = {
  /**
   * Lấy danh sách người dùng (phân trang, tìm kiếm, lọc theo role/trạng thái)
   * GET /api/users
   * Query: search, role, isActive, page, size
   * Trả về (200): PagedResult
   */
  async getUsers({ search = '', role = '', isActive, page = 1, size = 10, signal } = {}) {
    try {
      const params = {}
      if (search) params.Search = search
      if (role) params.Role = role
      if (isActive !== undefined && isActive !== '') params.IsActive = isActive
      if (page) params.Page = page
      if (size) params.Size = size

      const response = await api.get('/api/users', { params, signal })
      return response.data?.data || response.data
    } catch (error) {
      if (error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || error?.name === 'AbortError') {
        throw error
      }
      throw new Error(extractErrorMessage(error, 'Không thể tải danh sách người dùng'), { cause: error })
    }
  },

  /**
   * Tìm chính xác một tài khoản sinh viên theo MSSV (không phân biệt hoa thường)
   */
  async findStudentByCode(studentCode, { signal } = {}) {
    const trimmed = String(studentCode || '').trim()
    if (!trimmed) return null
    const normalized = trimmed.toLowerCase()
    const data = await this.getUsers({
      search: trimmed,
      role: 'Student',
      page: 1,
      size: 20,
      signal,
    })
    const items = Array.isArray(data) ? data : data?.items || []
    return (
      items.find((item) => {
        const code = String(
          item.studentCode || item.StudentCode || item.studentProfile?.studentCode || ''
        )
          .trim()
          .toLowerCase()
        return code === normalized
      }) || null
    )
  },

  /**
   * Tìm chính xác một tài khoản sinh viên theo Email (không phân biệt hoa thường)
   */
  async findStudentByEmail(email, { signal } = {}) {
    const normalized = String(email || '').trim().toLowerCase()
    if (!normalized) return null
    const data = await this.getUsers({
      search: normalized,
      role: 'Student',
      page: 1,
      size: 20,
      signal,
    })
    const items = Array.isArray(data) ? data : data?.items || []
    return (
      items.find((item) => {
        const itemEmail = String(item.email || item.Email || '').trim().toLowerCase()
        return itemEmail === normalized
      }) || null
    )
  },

  /**
   * Lấy thông tin chi tiết người dùng
   * GET /api/users/{id}
   * Quyền: USER_MANAGE (Admin)
   * Trả về (200): UserDetailResponse
   */
  async getUserById(id) {
    try {
      const response = await api.get(`/api/users/${id}`)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải chi tiết người dùng'), { cause: error })
    }
  },

  /** Danh sách phân công dùng mã/học hàm thật từ hồ sơ, không tạo mã từ userId. */
  async getInstructors() {
    const users = []
    let page = 1
    let data
    do {
      data = await this.getUsers({ role: 'Lecturer', page, size: 100 })
      users.push(...(Array.isArray(data) ? data : data?.items || []))
      page += 1
    } while (!Array.isArray(data) && data?.hasNext)

    const instructors = []
    // Giới hạn số request đồng thời vì API danh sách không chứa InstructorProfile.
    for (let start = 0; start < users.length; start += 10) {
      const details = await Promise.all(
        users.slice(start, start + 10).map((user) => this.getUserById(user.userId))
      )
      for (const user of details) {
        if (!user.instructorProfile?.instructorCode) continue
        instructors.push({
          code: user.instructorProfile.instructorCode,
          name: user.fullName || user.username,
          email: user.email,
          title: user.instructorProfile.academicTitle || 'Giảng viên',
        })
      }
    }
    return instructors
  },

  /**
   * Tạo tài khoản mới (LabStaff, InventoryManager, Lecturer)
   * POST /api/users
   * Quyền: USER_MANAGE (Admin)
   * Body: CreateUserRequest { username, email, password, fullName, phoneNumber, role, instructorCode, academicTitle }
   * Trả về (201): UserDetailResponse
   */
  async createUser(data) {
    try {
      const response = await api.post('/api/users', data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Tạo tài khoản không thành công'), { cause: error })
    }
  },

  /**
   * Gán vai trò cho người dùng (thay thế toàn bộ vai trò hiện tại)
   * PUT /api/users/{id}/roles
   * Quyền: USER_MANAGE (Admin)
   * Body: AssignRolesRequest { roles: string[] }
   * Trả về (200): UserDetailResponse
   */
  async assignRoles(id, roles) {
    try {
      const response = await api.put(`/api/users/${id}/roles`, { roles })
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Gán vai trò không thành công'), { cause: error })
    }
  },

  /**
   * Cập nhật thông tin người dùng
   * PUT /api/users/{id}
   * Quyền: USER_MANAGE (Admin)
   * Body: UpdateUserRequest { fullName, phoneNumber, isActive, username, email, password, role }
   * Trả về (200): UserDetailResponse
   */
  async updateUser(id, data) {
    try {
      const response = await api.put(`/api/users/${id}`, data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Cập nhật người dùng thất bại'), { cause: error })
    }
  },

  /**
   * Gửi lại email kích hoạt cho tài khoản đang chờ kích hoạt
   * POST /api/users/{id}/resend-activation
   */
  async resendActivation(id) {
    try {
      await api.post(`/api/users/${id}/resend-activation`)
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể gửi lại email kích hoạt'), { cause: error })
    }
  },

  /**
   * Kích hoạt thủ công tài khoản đang chờ kích hoạt, Admin đặt mật khẩu tạm (người dùng phải đổi ở lần đăng nhập đầu)
   * POST /api/users/{id}/activate
   * Body: { temporaryPassword }
   */
  /**
   * Kích hoạt cùng lúc mọi sinh viên đang chờ kích hoạt của lớp, chung một mật khẩu tạm (phải đổi ở lần đăng nhập đầu)
   * POST /api/users/activate-class/{classId}
   * Body: { temporaryPassword } → { activated }
   */
  async activateClass(classId, temporaryPassword) {
    try {
      const response = await api.post(`/api/users/activate-class/${classId}`, { temporaryPassword })
      return response.data?.data || { activated: 0 }
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể kích hoạt các tài khoản của lớp'), { cause: error })
    }
  },

  async activateUser(id, temporaryPassword) {
    try {
      await api.post(`/api/users/${id}/activate`, { temporaryPassword })
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể kích hoạt tài khoản'), { cause: error })
    }
  },

  /**
   * Đặt lại mật khẩu người dùng (trả về mật khẩu tạm một lần duy nhất)
   * POST /api/users/{id}/reset-password
   * Quyền: USER_MANAGE (Admin)
   * Trả về (200): ResetPasswordResponse { temporaryPassword }
   */
  async resetPassword(id) {
    try {
      const response = await api.post(`/api/users/${id}/reset-password`)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Đặt lại mật khẩu thất bại'), { cause: error })
    }
  },
}
