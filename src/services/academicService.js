import api, { extractErrorMessage } from './api'

export const academicService = {
  // ===================== KỲ HỌC (SEMESTERS) =====================

  /**
   * Lấy danh sách tất cả kỳ học
   * GET /api/semesters
   * Quyền: Đăng nhập
   * Trả về (200): SemesterResponse[]
   */
  async getSemesters() {
    try {
      const response = await api.get('/api/semesters')
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải danh sách kỳ học'), { cause: error })
    }
  },

  /**
   * Lấy chi tiết một kỳ học
   * GET /api/semesters/{id}
   * Quyền: Đăng nhập
   * Path: id (guid)
   * Trả về (200): SemesterResponse
   */
  async getSemesterById(id) {
    try {
      const response = await api.get(`/api/semesters/${id}`)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải chi tiết kỳ học'), { cause: error })
    }
  },

  /**
   * Tạo kỳ học mới
   * POST /api/semesters
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Body (JSON): CreateSemesterRequest { semesterCode, term, year, startDate, endDate, isActive }
   * Trả về (201): SemesterResponse
   */
  async createSemester(data) {
    try {
      const response = await api.post('/api/semesters', data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Tạo kỳ học không thành công'), { cause: error })
    }
  },

  /**
   * Cập nhật kỳ học
   * PUT /api/semesters/{id}
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Path: id (guid)
   * Body (JSON): UpdateSemesterRequest { semesterCode, term, year, startDate, endDate, isActive }
   * Trả về (200): SemesterResponse
   */
  async updateSemester(id, data) {
    try {
      const response = await api.put(`/api/semesters/${id}`, data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Cập nhật kỳ học không thành công'), { cause: error })
    }
  },

  /**
   * Xóa kỳ học (chỉ khi không có lớp)
   * DELETE /api/semesters/{id}
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Path: id (guid)
   * Trả về (204): không có nội dung
   */
  async deleteSemester(id) {
    try {
      const response = await api.delete(`/api/semesters/${id}`)
      return response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Xóa kỳ học không thành công'), { cause: error })
    }
  },

  // ===================== MÔN HỌC (COURSES) =====================

  /**
   * Danh sách môn học
   * GET /api/courses
   * Quyền: Đăng nhập
   * Trả về (200): CourseResponse[]
   */
  async getCourses() {
    try {
      const response = await api.get('/api/courses')
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải danh sách môn học'), { cause: error })
    }
  },

  /**
   * Chi tiết môn học
   * GET /api/courses/{id}
   * Quyền: Đăng nhập
   * Path: id (guid)
   * Trả về (200): CourseResponse
   */
  async getCourseById(id) {
    try {
      const response = await api.get(`/api/courses/${id}`)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải chi tiết môn học'), { cause: error })
    }
  },

  /**
   * Tạo môn học. Mã môn không được trùng (409)
   * POST /api/courses
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Body (JSON): CreateCourseRequest { courseCode, courseName, credits, description, isActive }
   * Trả về (201): CourseResponse
   */
  async createCourse(data) {
    try {
      const response = await api.post('/api/courses', data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Tạo môn học không thành công'), { cause: error })
    }
  },

  /**
   * Sửa môn học
   * PUT /api/courses/{id}
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Path: id (guid)
   * Body (JSON): UpdateCourseRequest { courseName, credits, description, isActive }
   * Trả về (200): CourseResponse
   */
  async updateCourse(id, data) {
    try {
      const response = await api.put(`/api/courses/${id}`, data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Cập nhật môn học không thành công'), { cause: error })
    }
  },

  /**
   * Xóa môn học (không xóa được khi môn đang có lớp sử dụng - 409)
   * DELETE /api/courses/{id}
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Path: id (guid)
   * Trả về (204): không có nội dung
   */
  async deleteCourse(id) {
    try {
      const response = await api.delete(`/api/courses/${id}`)
      return response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Xóa môn học không thành công'), { cause: error })
    }
  },

  // ===================== LỚP HỌC (CLASSES) =====================

  /**
   * Danh sách tất cả lớp (dùng cho Admin), có thể lọc theo semesterId
   * GET /api/classes
   * Quyền: Đăng nhập
   * Query: semesterId (guid)
   * Trả về (200): ClassResponse[]
   */
  async getClasses(semesterId) {
    try {
      const params = {}
      if (semesterId) params.semesterId = semesterId
      const response = await api.get('/api/classes', { params })
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải danh sách lớp học'), { cause: error })
    }
  },

  /**
   * Lớp của người đang đăng nhập (Sinh viên / Giảng viên)
   * GET /api/classes/my
   * Quyền: Đăng nhập
   * Query: semesterId (guid)
   * Trả về (200): ClassResponse[]
   */
  async getMyClasses(semesterId) {
    try {
      const params = {}
      if (semesterId) {
        params.semesterId = semesterId
        params.SemesterId = semesterId
      }
      const response = await api.get('/api/classes/my', { params })
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải danh sách lớp học của bạn'), { cause: error })
    }
  },

  /**
   * Chi tiết lớp
   * GET /api/classes/{id}
   * Quyền: Đăng nhập
   * Path: id (guid)
   * Trả về (200): ClassResponse
   */
  async getClassById(id) {
    try {
      const response = await api.get(`/api/classes/${id}`)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải chi tiết lớp học'), { cause: error })
    }
  },

  /**
   * Tạo lớp thuộc môn học và học kỳ
   * POST /api/classes
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Body (JSON): CreateClassRequest { classCode, courseId, semesterId, instructorId, maxStudents }
   * Trả về (201): ClassResponse
   */
  async createClass(data) {
    try {
      const response = await api.post('/api/classes', data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Tạo lớp học không thành công'), { cause: error })
    }
  },

  /**
   * Sửa mã lớp, môn học, sĩ số tối đa, giảng viên
   * PUT /api/classes/{id}
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Path: id (guid)
   * Body (JSON): UpdateClassRequest { classCode, courseId, maxStudents, instructorId }
   * Trả về (200): ClassResponse
   */
  async updateClass(id, data) {
    try {
      const response = await api.put(`/api/classes/${id}`, data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Cập nhật lớp học không thành công'), { cause: error })
    }
  },

  /**
   * Xóa lớp
   * DELETE /api/classes/{id}
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Path: id (guid)
   * Trả về (204): không có nội dung
   */
  async deleteClass(id) {
    try {
      const response = await api.delete(`/api/classes/${id}`)
      return response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Xóa lớp học không thành công'), { cause: error })
    }
  },

  /**
   * Import danh sách sinh viên từ file Excel
   * POST /api/classes/{id}/roster
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Path: id (guid)
   * Body (form): File (file)
   * Trả về (200): ImportRosterResult
   */
  async importRoster(classId, file) {
    try {
      const formData = new FormData()
      formData.append('File', file)
      const response = await api.post(`/api/classes/${classId}/roster`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      })
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Import danh sách sinh viên thất bại'), { cause: error })
    }
  },

  /**
   * Danh sách sinh viên đã ghi danh trong lớp
   * GET /api/classes/{id}/students
   * Quyền: Đăng nhập
   * Path: id (guid)
   * Trả về (200): ClassStudentResponse[]
   */
  async getClassStudents(classId) {
    if (!classId) return []
    try {
      const response = await api.get(`/api/classes/${classId}/students`)
      const resData = response.data?.data ?? response.data
      if (!resData) return []
      if (Array.isArray(resData)) return resData
      if (resData?.items && Array.isArray(resData.items)) return resData.items
      if (resData?.students && Array.isArray(resData.students)) return resData.students
      return []
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể tải danh sách sinh viên của lớp'), { cause: error })
    }
  },

  /**
   * Thêm 1 sinh viên trực tiếp vào lớp (tự tạo tài khoản + gửi email kích hoạt nếu chưa có)
   * POST /api/classes/{classId}/students
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Body (JSON): AddClassStudentRequest { email, studentCode, fullName }
   * Trả về (201): ClassStudentResponse
   */
  async addClassStudent(classId, data) {
    try {
      const response = await api.post(`/api/classes/${classId}/students`, data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể thêm sinh viên vào lớp'), { cause: error })
    }
  },

  /**
   * Đổi trạng thái sinh viên trong lớp: Studying (đang học) hoặc Dropped (thôi học)
   * PUT /api/classes/{classId}/students/{studentProfileId}/status
   * Quyền: ACADEMIC_MANAGE (Admin). 409 khi sinh viên còn ở trong nhóm.
   */
  async updateClassStudentStatus(classId, studentProfileId, status) {
    try {
      const response = await api.put(`/api/classes/${classId}/students/${studentProfileId}/status`, { status })
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể đổi trạng thái sinh viên'), { cause: error })
    }
  },

  /**
   * Xóa sinh viên khỏi lớp (nhập nhầm). 409 khi sinh viên đã có dữ liệu nhóm, khi đó chuyển sang thôi học.
   * DELETE /api/classes/{classId}/students/{studentProfileId}
   * Quyền: ACADEMIC_MANAGE (Admin)
   */
  async removeClassStudent(classId, studentProfileId) {
    try {
      await api.delete(`/api/classes/${classId}/students/${studentProfileId}`)
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Không thể xóa sinh viên khỏi lớp'), { cause: error })
    }
  },

  /**
   * Phân công giảng viên vào lớp
   * POST /api/classes/assign-instructor
   * Quyền: ACADEMIC_MANAGE (Admin)
   * Body (JSON): AssignInstructorRequest { classId, instructorCode, fullName, email, academicTitle }
   * Trả về (200): AssignInstructorResponse
   */
  async assignInstructor(data) {
    try {
      const response = await api.post('/api/classes/assign-instructor', data)
      return response.data?.data || response.data
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Phân công giảng viên thất bại'), { cause: error })
    }
  },
}
